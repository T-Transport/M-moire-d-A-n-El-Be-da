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
  statut?: string | null;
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
    const res = await fetch(`${cfg.url}/rest/v1/cimetieres?select=id,statut`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as SupabaseCimetiereRow[];
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const map: Record<string, boolean> = {};
    for (const row of rows) {
      if (row && typeof row.id === 'string') {
        map[row.id] = row.statut !== 'cache' && row.statut !== 'inactif' && row.statut !== 'masque';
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
    Prefer: 'resolution=merge-duplicates,return=minimal',
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    await fetch(`${cfg.url}/rest/v1/cimetieres?on_conflict=id`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: cem.id,
        nom_fr: cem.nomFr,
        nom_ar: cem.nomAr,
        commune_fr: cem.communeFr,
        commune_ar: cem.communeAr,
        wilaya_code: cem.wilayaCode,
        latitude: cem.center[0],
        longitude: cem.center[1],
        zoom_defaut: cem.defaultZoom,
        statut: visible ? 'actif' : 'cache',
      }),
      signal: controller.signal,
    });
  } catch {
    // Non-fatal if Supabase cimetieres table is not provisioned yet; local JSON stays authoritative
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
