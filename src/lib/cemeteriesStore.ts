import fs from 'node:fs/promises';
import path from 'node:path';
import { ORAN_MUSLIM_CEMETERIES, type OranCemeteryConfig } from '../data/oranCemeteries.ts';
import { detectCemeteryLocation, type DetectedCemeteryLocation } from './geo.ts';
import { buildSupabaseRestHeaders, getSupabaseRestConfig } from './supabaseConfig.ts';
import type { CemeteryVisibilityItem } from '../types.ts';

const VISIBILITY_FILE_PATH = path.resolve(process.cwd(), 'data', 'cemeteries_visibility.json');

// Default: all 8 Oran Muslim cemeteries are visible ('actif')
let cachedVisibility: Record<string, boolean> = Object.fromEntries(
  ORAN_MUSLIM_CEMETERIES.map((c) => [c.id, true]),
);
let loadedFromStorage = false;

interface SupabaseCimetiereRow {
  id: string;
  nom_fr?: string | null;
  actif?: boolean | null;
  statut?: string | null;
}

function normalizeCemeteryName(value: string | null | undefined): string {
  return (value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, "'")
    .trim();
}

async function persistVisibilityToDisk(): Promise<void> {
  try {
    await fs.mkdir(path.dirname(VISIBILITY_FILE_PATH), { recursive: true });
    await fs.writeFile(
      VISIBILITY_FILE_PATH,
      JSON.stringify(cachedVisibility, null, 2),
      'utf8',
    );
  } catch (err) {
    console.warn('Could not persist cemeteries visibility locally:', err);
  }
}

async function syncVisibilityFromDisk(): Promise<void> {
  try {
    const raw = await fs.readFile(VISIBILITY_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const next: Record<string, boolean> = { ...cachedVisibility };
      for (const cem of ORAN_MUSLIM_CEMETERIES) {
        if (typeof (parsed as Record<string, unknown>)[cem.id] === 'boolean') {
          next[cem.id] = Boolean((parsed as Record<string, unknown>)[cem.id]);
        }
      }
      cachedVisibility = next;
    }
  } catch {
    // First boot: keep defaults
  }
}

async function fetchSupabaseVisibility(): Promise<Record<string, boolean> | null> {
  const cfg = getSupabaseRestConfig();
  if (!cfg) return null;
  const headers = buildSupabaseRestHeaders(cfg.secretKey);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(`${cfg.url}/rest/v1/cimetieres?select=id,nom_fr,actif`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as SupabaseCimetiereRow[];
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const map: Record<string, boolean> = {};
    for (const row of rows) {
      if (!row) continue;
      const isVisible =
        typeof row.actif === 'boolean'
          ? row.actif
          : row.statut !== 'cache' && row.statut !== 'inactif' && row.statut !== 'masque';
      const byId = ORAN_MUSLIM_CEMETERIES.find((c) => c.id === row.id);
      const byName =
        !byId && row.nom_fr
          ? ORAN_MUSLIM_CEMETERIES.find(
              (c) => normalizeCemeteryName(c.nomFr) === normalizeCemeteryName(row.nom_fr),
            )
          : undefined;
      const matched = byId ?? byName;
      if (matched) {
        map[matched.id] = isVisible;
      }
    }
    return map;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function upsertSupabaseCemeteryVisibility(
  cem: OranCemeteryConfig,
  visible: boolean,
): Promise<void> {
  const cfg = getSupabaseRestConfig();
  if (!cfg) return;
  const headers = buildSupabaseRestHeaders(cfg.secretKey, {
    Prefer: 'return=minimal',
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    // Find existing row in Supabase by nom_fr (table uses UUID id)
    const findRes = await fetch(
      `${cfg.url}/rest/v1/cimetieres?select=id&nom_fr=eq.${encodeURIComponent(cem.nomFr)}&limit=1`,
      {
        method: 'GET',
        headers: buildSupabaseRestHeaders(cfg.secretKey),
        signal: controller.signal,
      },
    );
    const existingRows = findRes.ok
      ? ((await findRes.json().catch(() => [])) as Array<{ id: string }>)
      : [];

    if (Array.isArray(existingRows) && existingRows.length > 0 && existingRows[0]?.id) {
      await fetch(
        `${cfg.url}/rest/v1/cimetieres?id=eq.${encodeURIComponent(existingRows[0].id)}`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify({
            actif: visible,
            latitude: cem.center[0],
            longitude: cem.center[1],
            zoom_defaut: cem.defaultZoom,
          }),
          signal: controller.signal,
        },
      );
    } else {
      await fetch(`${cfg.url}/rest/v1/cimetieres`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          wilaya_code: cem.wilayaCode,
          nom_fr: cem.nomFr,
          nom_ar: cem.nomAr,
          commune_fr: cem.communeFr,
          commune_ar: cem.communeAr,
          latitude: cem.center[0],
          longitude: cem.center[1],
          zoom_defaut: cem.defaultZoom,
          actif: visible,
        }),
        signal: controller.signal,
      });
    }
  } catch {
    // Non-fatal; local JSON remains authoritative fallback
  } finally {
    clearTimeout(timer);
  }
}

async function ensureLoaded(): Promise<void> {
  if (loadedFromStorage) return;
  await syncVisibilityFromDisk();
  const remoteMap = await fetchSupabaseVisibility();
  if (remoteMap) {
    let changed = false;
    for (const cem of ORAN_MUSLIM_CEMETERIES) {
      if (typeof remoteMap[cem.id] === 'boolean' && remoteMap[cem.id] !== cachedVisibility[cem.id]) {
        cachedVisibility[cem.id] = remoteMap[cem.id];
        changed = true;
      }
    }
    if (changed) {
      await persistVisibilityToDisk();
    }
  }
  loadedFromStorage = true;
}

function toVisibilityItem(cem: OranCemeteryConfig, visible: boolean): CemeteryVisibilityItem {
  return {
    id: cem.id,
    nom_fr: cem.nomFr,
    nom_ar: cem.nomAr,
    commune_fr: cem.communeFr,
    commune_ar: cem.communeAr,
    wilaya_code: cem.wilayaCode,
    latitude: cem.center[0],
    longitude: cem.center[1],
    zoom_defaut: cem.defaultZoom,
    description_fr: cem.descriptionFr,
    description_ar: cem.descriptionAr,
    zonesCount: cem.zones.length,
    statut: visible ? 'actif' : 'cache',
    visible,
  };
}

export async function listCemeteriesWithVisibility(options?: {
  includeHidden?: boolean;
}): Promise<CemeteryVisibilityItem[]> {
  await ensureLoaded();
  const includeHidden = options?.includeHidden ?? false;
  const items = ORAN_MUSLIM_CEMETERIES.map((cem) =>
    toVisibilityItem(cem, cachedVisibility[cem.id] !== false),
  );
  return includeHidden ? items : items.filter((item) => item.visible);
}

export async function setCemeteryVisibility(
  cemeteryId: string,
  visible: boolean,
): Promise<CemeteryVisibilityItem> {
  await ensureLoaded();
  const cem = ORAN_MUSLIM_CEMETERIES.find((c) => c.id === cemeteryId);
  if (!cem) {
    throw new Error('Cimetière introuvable.');
  }
  cachedVisibility[cem.id] = Boolean(visible);
  await persistVisibilityToDisk();
  await upsertSupabaseCemeteryVisibility(cem, Boolean(visible));
  return toVisibilityItem(cem, Boolean(visible));
}

export async function findCemeteryForCoordinates(
  lat: number,
  lng: number,
  options?: { includeHidden?: boolean; toleranceMeters?: number },
): Promise<{
  cemetery: OranCemeteryConfig;
  detectedGeo: DetectedCemeteryLocation;
  visible: boolean;
} | null> {
  await ensureLoaded();
  const includeHidden = options?.includeHidden ?? false;
  const toleranceMeters = options?.toleranceMeters ?? 25;

  let bestMatch: {
    cemetery: OranCemeteryConfig;
    detectedGeo: DetectedCemeteryLocation;
    visible: boolean;
  } | null = null;

  for (const cem of ORAN_MUSLIM_CEMETERIES) {
    const visible = cachedVisibility[cem.id] !== false;
    if (!includeHidden && !visible) continue;

    const detected = detectCemeteryLocation(lat, lng, cem.zones, cem.perimeter, cem.center);
    if (detected.insideCemetery) {
      return { cemetery: cem, detectedGeo: detected, visible };
    }
    if (detected.distanceToCemeteryMeters <= toleranceMeters) {
      if (
        !bestMatch ||
        detected.distanceToCemeteryMeters < bestMatch.detectedGeo.distanceToCemeteryMeters
      ) {
        bestMatch = { cemetery: cem, detectedGeo: detected, visible };
      }
    }
  }

  return bestMatch;
}

export async function isCoordinateInHiddenCemetery(lat: number, lng: number): Promise<boolean> {
  await ensureLoaded();
  const match = await findCemeteryForCoordinates(lat, lng, {
    includeHidden: true,
    toleranceMeters: 25,
  });
  if (!match) return false;
  return !match.visible;
}
