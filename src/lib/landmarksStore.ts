import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { CEMETERY_ALLEYS, CEMETERY_LANDMARKS } from '../data/cemeteryLandmarks.ts';
import { detectCemeteryLocation } from './geo.ts';
import type { CemeteryAlley, CemeteryLandmark, LandmarkKind } from '../types.ts';

const LANDMARKS_FILE_PATH = path.resolve(process.cwd(), 'data', 'landmarks.json');
const ALLEYS_STATUS_FILE_PATH = path.resolve(process.cwd(), 'data', 'alleys_status.json');
const MAX_DISTANCE_FROM_PERIMETER_METERS = 300;
const ALLOWED_KINDS: ReadonlySet<LandmarkKind> = new Set([
  'gate',
  'mosque',
  'water',
  'parking',
  'pedestrian_access',
  'alley',
]);

const ALLEY_IDS = new Set(CEMETERY_ALLEYS.map((a) => a.id));

let cachedLandmarks: CemeteryLandmark[] = CEMETERY_LANDMARKS.map((lm) => ({
  ...lm,
  estPraticable: lm.estPraticable !== false,
}));
let cachedAlleyStatuses: Record<string, boolean> = {};
let loadedFromStorage = false;

interface SupabaseLandmarkRow {
  id: string;
  kind: string;
  name_fr: string;
  name_ar: string;
  description_fr?: string | null;
  description_ar?: string | null;
  latitude: number;
  longitude: number;
  near_carre?: string | null;
  est_praticable?: boolean | null;
}

function getSupabaseConfig() {
  const rawUrl =
    process.env['SUPABASE_URL'] ??
    process.env['VITE_SUPABASE_URL'] ??
    'https://zsbkvjljpmbcospfwkxy.supabase.co';
  const rawSec =
    process.env['SUPABASE_SECRET_KEY'] ??
    process.env['SUPABASE_SERVICE_ROLE_KEY'] ??
    process.env['VITE_SUPABASE_SECRET_KEY'] ??
    process.env['SUPABASE_PUBLISHABLE_KEY'] ??
    'sb_secret_dLmxxmp4Hi292jDEPsEZFQ_ZR0GMfiF';

  const url = rawUrl.trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '');
  const secretKey = rawSec.trim().replace(/^["']|["']$/g, '');
  if (!url.startsWith('https://') || !secretKey) return null;
  return { url, secretKey };
}

async function supabaseLandmarksFetch<T>(
  endpoint: string,
  options: { method?: string; body?: unknown; prefer?: string } = {},
): Promise<T> {
  const cfg = getSupabaseConfig();
  if (!cfg) throw new Error('Supabase non configuré.');
  const headers: Record<string, string> = {
    apikey: cfg.secretKey,
    'Content-Type': 'application/json',
  };
  if (cfg.secretKey.startsWith('eyJ')) {
    headers['Authorization'] = `Bearer ${cfg.secretKey}`;
  }
  if (options.prefer) headers['Prefer'] = options.prefer;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${endpoint}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Supabase landmarks (${res.status}): ${txt}`);
    }
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    if (!text.trim()) return undefined as T;
    return JSON.parse(text) as T;
  } finally {
    clearTimeout(timer);
  }
}

function toSupabaseLandmarkPayload(lm: CemeteryLandmark): SupabaseLandmarkRow {
  return {
    id: lm.id,
    kind: lm.kind,
    name_fr: lm.nameFr,
    name_ar: lm.nameAr,
    description_fr: lm.descriptionFr ?? '',
    description_ar: lm.descriptionAr ?? '',
    latitude: lm.latitude,
    longitude: lm.longitude,
    near_carre: lm.nearCarre,
    est_praticable: lm.estPraticable !== false,
  };
}

function mapSupabaseLandmarkRow(row: SupabaseLandmarkRow): CemeteryLandmark | null {
  if (!isAllowedLandmarkKind(row.kind)) return null;
  const lat = Number(row.latitude);
  const lng = Number(row.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    id: row.id,
    kind: row.kind,
    nameFr: row.name_fr,
    nameAr: row.name_ar?.trim() || row.name_fr,
    descriptionFr: row.description_fr ?? '',
    descriptionAr: row.description_ar ?? '',
    latitude: lat,
    longitude: lng,
    nearCarre: row.near_carre?.trim() || detectCemeteryLocation(lat, lng).nearestCarre,
    estPraticable: row.est_praticable !== false,
  };
}

function cloneDefaults(): CemeteryLandmark[] {
  return CEMETERY_LANDMARKS.map((lm) => ({
    ...lm,
    estPraticable: lm.estPraticable !== false,
  }));
}

function isValidLandmarkRecord(raw: unknown): raw is CemeteryLandmark {
  if (!raw || typeof raw !== 'object') return false;
  const item = raw as Partial<CemeteryLandmark>;
  return (
    typeof item.id === 'string' &&
    item.id.trim().length > 0 &&
    typeof item.kind === 'string' &&
    ALLOWED_KINDS.has(item.kind as LandmarkKind) &&
    typeof item.nameFr === 'string' &&
    item.nameFr.trim().length > 0 &&
    typeof item.latitude === 'number' &&
    Number.isFinite(item.latitude) &&
    typeof item.longitude === 'number' &&
    Number.isFinite(item.longitude)
  );
}

async function readAlleyStatusesFromDisk(): Promise<Record<string, boolean>> {
  try {
    const raw = await fs.readFile(ALLEYS_STATUS_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const cleaned: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (ALLEY_IDS.has(k) && typeof v === 'boolean') {
          cleaned[k] = v;
        }
      }
      cachedAlleyStatuses = cleaned;
      return cleaned;
    }
  } catch {
    // First boot: all alleys default to practicable
  }
  return cachedAlleyStatuses;
}

async function writeAlleyStatusesToDisk(statuses: Record<string, boolean>): Promise<void> {
  cachedAlleyStatuses = { ...statuses };
  await fs.mkdir(path.dirname(ALLEYS_STATUS_FILE_PATH), { recursive: true });
  await fs.writeFile(ALLEYS_STATUS_FILE_PATH, JSON.stringify(cachedAlleyStatuses, null, 2), 'utf8');
}

async function readLandmarksFromDisk(): Promise<CemeteryLandmark[]> {
  try {
    const raw = await fs.readFile(LANDMARKS_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const valid = parsed.filter(isValidLandmarkRecord).map((lm) => ({
        ...lm,
        nameAr: typeof lm.nameAr === 'string' && lm.nameAr.trim() ? lm.nameAr.trim() : lm.nameFr,
        descriptionFr: typeof lm.descriptionFr === 'string' ? lm.descriptionFr : '',
        descriptionAr: typeof lm.descriptionAr === 'string' ? lm.descriptionAr : '',
        nearCarre:
          typeof lm.nearCarre === 'string' && lm.nearCarre.trim()
            ? lm.nearCarre.trim()
            : detectCemeteryLocation(lm.latitude, lm.longitude).nearestCarre,
        estPraticable: lm.estPraticable !== false,
      }));
      if (valid.length > 0) {
        // Ensure new default pedestrian_access points exist if older landmarks.json didn't have them yet
        const existingIds = new Set(valid.map((v) => v.id));
        const missingDefaults = cloneDefaults().filter(
          (d) => d.kind === 'pedestrian_access' && !existingIds.has(d.id),
        );
        return [...valid, ...missingDefaults];
      }
    }
  } catch {
    // First boot or no override file yet: use authentic OSM defaults
  }
  return cloneDefaults();
}

async function writeLandmarksToDisk(items: CemeteryLandmark[]): Promise<void> {
  await fs.mkdir(path.dirname(LANDMARKS_FILE_PATH), { recursive: true });
  await fs.writeFile(LANDMARKS_FILE_PATH, JSON.stringify(items, null, 2), 'utf8');
  cachedLandmarks = items.map((item) => ({
    ...item,
    estPraticable: item.estPraticable !== false,
  }));
}

async function ensureLoadedFromStorage(): Promise<void> {
  if (loadedFromStorage) return;

  const localLandmarks = await readLandmarksFromDisk();
  const localAlleyStatuses = await readAlleyStatusesFromDisk();

  // Attempt Supabase sync (table `landmarks` if provisioned); seamlessly fall back to local JSON
  try {
    const remoteRows = await supabaseLandmarksFetch<SupabaseLandmarkRow[]>('landmarks?select=*');
    if (Array.isArray(remoteRows) && remoteRows.length > 0) {
      const remoteLandmarks: CemeteryLandmark[] = [];
      const remoteAlleyMap: Record<string, boolean> = { ...localAlleyStatuses };

      for (const row of remoteRows) {
        if (ALLEY_IDS.has(row.id)) {
          remoteAlleyMap[row.id] = row.est_praticable !== false;
        } else {
          const mapped = mapSupabaseLandmarkRow(row);
          if (mapped) remoteLandmarks.push(mapped);
        }
      }

      if (remoteLandmarks.length > 0) {
        await writeLandmarksToDisk(remoteLandmarks);
      } else {
        cachedLandmarks = localLandmarks;
      }
      await writeAlleyStatusesToDisk(remoteAlleyMap);
      loadedFromStorage = true;
      return;
    }
  } catch {
    // Table `landmarks` not yet created in Supabase or unreachable -> use local backup transparently
  }

  cachedLandmarks = localLandmarks;
  cachedAlleyStatuses = localAlleyStatuses;
  loadedFromStorage = true;
}

export function validateLandmarkCoords(lat: number, lng: number): {
  ok: boolean;
  error?: string;
  nearestCarre: string;
} {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { ok: false, error: 'Coordonnées GPS invalides.', nearestCarre: 'Carré 01' };
  }
  const geo = detectCemeteryLocation(lat, lng);
  if (!geo.insideCemetery && geo.distanceToCemeteryMeters > MAX_DISTANCE_FROM_PERIMETER_METERS) {
    return {
      ok: false,
      error: `Le repère doit se situer dans le cimetière ou à moins de ${MAX_DISTANCE_FROM_PERIMETER_METERS} m du périmètre (actuellement à ${geo.distanceToCemeteryMeters} m).`,
      nearestCarre: geo.nearestCarre,
    };
  }
  return { ok: true, nearestCarre: geo.nearestCarre };
}

export function isAllowedLandmarkKind(kind: unknown): kind is LandmarkKind {
  return typeof kind === 'string' && ALLOWED_KINDS.has(kind as LandmarkKind);
}

/**
 * Synchronous getters for low-latency SVG tile rendering.
 */
export function getCachedLandmarksSync(): CemeteryLandmark[] {
  return cachedLandmarks;
}

export function getCachedAlleysSync(): CemeteryAlley[] {
  return CEMETERY_ALLEYS.map((a) => ({
    ...a,
    estPraticable: cachedAlleyStatuses[a.id] !== undefined ? cachedAlleyStatuses[a.id] : a.estPraticable !== false,
  }));
}

export async function listLandmarks(): Promise<CemeteryLandmark[]> {
  await ensureLoadedFromStorage();
  return cachedLandmarks.map((item) => ({ ...item }));
}

export async function listAlleysWithStatus(): Promise<CemeteryAlley[]> {
  await ensureLoadedFromStorage();
  return getCachedAlleysSync();
}

export async function setAlleyPracticable(
  alleyId: string,
  estPraticable: boolean,
): Promise<CemeteryAlley | null> {
  await ensureLoadedFromStorage();
  const alley = CEMETERY_ALLEYS.find((a) => a.id === alleyId);
  if (!alley) return null;

  const nextStatuses = { ...cachedAlleyStatuses, [alleyId]: estPraticable };
  await writeAlleyStatusesToDisk(nextStatuses);

  const midIdx = Math.floor(alley.coordinates.length / 2);
  const [midLat, midLng] = alley.coordinates[midIdx] ?? alley.coordinates[0];

  // Mirror alley state to Supabase `landmarks` table (best effort; non-blocking if table missing)
  try {
    await supabaseLandmarksFetch('landmarks?on_conflict=id', {
      method: 'POST',
      body: [
        {
          id: alley.id,
          kind: 'alley',
          name_fr: alley.nameFr,
          name_ar: alley.nameAr,
          description_fr: estPraticable ? 'Allée praticable' : 'Allée fermée / Obstacle',
          description_ar: estPraticable ? 'ممر سالك' : 'ممر مغلق / عائق',
          latitude: midLat,
          longitude: midLng,
          near_carre: detectCemeteryLocation(midLat, midLng).nearestCarre,
          est_praticable: estPraticable,
        },
      ],
      prefer: 'resolution=merge-duplicates,return=minimal',
    });
  } catch {
    // Local fallback already saved cleanly
  }

  return {
    ...alley,
    estPraticable,
  };
}

export interface CreateLandmarkInput {
  kind: LandmarkKind;
  nameFr: string;
  nameAr?: string;
  descriptionFr?: string;
  descriptionAr?: string;
  latitude: number;
  longitude: number;
  estPraticable?: boolean;
}

export async function createLandmark(input: CreateLandmarkInput): Promise<CemeteryLandmark> {
  const current = await listLandmarks();
  const lat = Number(input.latitude.toFixed(6));
  const lng = Number(input.longitude.toFixed(6));
  const check = validateLandmarkCoords(lat, lng);
  if (!check.ok) {
    throw new Error(check.error || 'Coordonnées hors périmètre.');
  }

  const created: CemeteryLandmark = {
    id: `lm-${crypto.randomUUID().slice(0, 8)}`,
    kind: input.kind,
    nameFr: input.nameFr.trim(),
    nameAr: input.nameAr?.trim() || input.nameFr.trim(),
    descriptionFr: (input.descriptionFr ?? '').trim(),
    descriptionAr: (input.descriptionAr ?? input.descriptionFr ?? '').trim(),
    latitude: lat,
    longitude: lng,
    nearCarre: check.nearestCarre,
    estPraticable: input.estPraticable !== false,
  };

  await writeLandmarksToDisk([...current, created]);
  try {
    await supabaseLandmarksFetch('landmarks?on_conflict=id', {
      method: 'POST',
      body: [toSupabaseLandmarkPayload(created)],
      prefer: 'resolution=merge-duplicates,return=minimal',
    });
  } catch {
    // Local JSON mirror remains intact
  }
  return created;
}

export interface UpdateLandmarkPatch {
  kind?: LandmarkKind;
  nameFr?: string;
  nameAr?: string;
  descriptionFr?: string;
  descriptionAr?: string;
  latitude?: number;
  longitude?: number;
  estPraticable?: boolean;
}

export async function updateLandmarkById(
  id: string,
  patch: UpdateLandmarkPatch,
): Promise<CemeteryLandmark | null> {
  const current = await listLandmarks();
  const idx = current.findIndex((item) => item.id === id);
  if (idx === -1) return null;

  const existing = current[idx];
  const nextLat =
    patch.latitude !== undefined ? Number(patch.latitude.toFixed(6)) : existing.latitude;
  const nextLng =
    patch.longitude !== undefined ? Number(patch.longitude.toFixed(6)) : existing.longitude;

  const check = validateLandmarkCoords(nextLat, nextLng);
  if (!check.ok) {
    throw new Error(check.error || 'Coordonnées hors périmètre.');
  }

  const updated: CemeteryLandmark = {
    ...existing,
    kind: patch.kind ?? existing.kind,
    nameFr: patch.nameFr !== undefined ? patch.nameFr.trim() : existing.nameFr,
    nameAr: patch.nameAr !== undefined ? patch.nameAr.trim() : existing.nameAr,
    descriptionFr:
      patch.descriptionFr !== undefined ? patch.descriptionFr.trim() : existing.descriptionFr,
    descriptionAr:
      patch.descriptionAr !== undefined ? patch.descriptionAr.trim() : existing.descriptionAr,
    latitude: nextLat,
    longitude: nextLng,
    nearCarre: check.nearestCarre,
    estPraticable:
      patch.estPraticable !== undefined ? patch.estPraticable : existing.estPraticable !== false,
  };

  const nextList = [...current];
  nextList[idx] = updated;
  await writeLandmarksToDisk(nextList);

  try {
    await supabaseLandmarksFetch('landmarks?on_conflict=id', {
      method: 'POST',
      body: [toSupabaseLandmarkPayload(updated)],
      prefer: 'resolution=merge-duplicates,return=minimal',
    });
  } catch {
    // Local JSON mirror updated
  }
  return updated;
}

export async function deleteLandmarkById(id: string): Promise<boolean> {
  const current = await listLandmarks();
  const nextList = current.filter((item) => item.id !== id);
  if (nextList.length === current.length) return false;
  await writeLandmarksToDisk(nextList);

  try {
    await supabaseLandmarksFetch(`landmarks?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      prefer: 'return=minimal',
    });
  } catch {
    // Ignore if remote table unavailable
  }
  return true;
}

export async function resetLandmarksToDefaults(): Promise<CemeteryLandmark[]> {
  const defaults = cloneDefaults();
  await writeLandmarksToDisk(defaults);
  await writeAlleyStatusesToDisk({});
  try {
    await supabaseLandmarksFetch('landmarks?on_conflict=id', {
      method: 'POST',
      body: defaults.map(toSupabaseLandmarkPayload),
      prefer: 'resolution=merge-duplicates,return=minimal',
    });
  } catch {
    // Ignore if remote table unavailable
  }
  return defaults;
}
