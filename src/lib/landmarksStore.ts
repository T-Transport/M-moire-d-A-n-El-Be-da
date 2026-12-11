import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { CEMETERY_LANDMARKS } from '../data/cemeteryLandmarks.ts';
import { detectCemeteryLocation } from './geo.ts';
import type { CemeteryLandmark, LandmarkKind } from '../types.ts';

const LANDMARKS_FILE_PATH = path.resolve(process.cwd(), 'data', 'landmarks.json');
const MAX_DISTANCE_FROM_PERIMETER_METERS = 300;
const ALLOWED_KINDS: ReadonlySet<LandmarkKind> = new Set(['gate', 'mosque', 'water', 'parking']);

let cachedLandmarks: CemeteryLandmark[] = [...CEMETERY_LANDMARKS];
let loadedFromDisk = false;

function cloneDefaults(): CemeteryLandmark[] {
  return CEMETERY_LANDMARKS.map((lm) => ({ ...lm }));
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
      }));
      if (valid.length > 0) {
        cachedLandmarks = valid;
        loadedFromDisk = true;
        return valid;
      }
    }
  } catch {
    // First boot or no override file yet: use authentic OSM defaults
  }
  const defaults = cloneDefaults();
  cachedLandmarks = defaults;
  loadedFromDisk = true;
  return defaults;
}

async function writeLandmarksToDisk(items: CemeteryLandmark[]): Promise<void> {
  await fs.mkdir(path.dirname(LANDMARKS_FILE_PATH), { recursive: true });
  await fs.writeFile(LANDMARKS_FILE_PATH, JSON.stringify(items, null, 2), 'utf8');
  cachedLandmarks = items.map((item) => ({ ...item }));
  loadedFromDisk = true;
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
 * Synchronous getter for low-latency SVG tile rendering (seeded from authentic OSM defaults
 * and updated immediately whenever an administrator calibrates any landmark).
 */
export function getCachedLandmarksSync(): CemeteryLandmark[] {
  return cachedLandmarks;
}

export async function listLandmarks(): Promise<CemeteryLandmark[]> {
  if (!loadedFromDisk) {
    return readLandmarksFromDisk();
  }
  return cachedLandmarks.map((item) => ({ ...item }));
}

export interface CreateLandmarkInput {
  kind: LandmarkKind;
  nameFr: string;
  nameAr?: string;
  descriptionFr?: string;
  descriptionAr?: string;
  latitude: number;
  longitude: number;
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
    nameAr: (input.nameAr?.trim() || input.nameFr.trim()),
    descriptionFr: (input.descriptionFr ?? '').trim(),
    descriptionAr: (input.descriptionAr ?? input.descriptionFr ?? '').trim(),
    latitude: lat,
    longitude: lng,
    nearCarre: check.nearestCarre,
  };

  await writeLandmarksToDisk([...current, created]);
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
  };

  const nextList = [...current];
  nextList[idx] = updated;
  await writeLandmarksToDisk(nextList);
  return updated;
}

export async function deleteLandmarkById(id: string): Promise<boolean> {
  const current = await listLandmarks();
  const nextList = current.filter((item) => item.id !== id);
  if (nextList.length === current.length) return false;
  await writeLandmarksToDisk(nextList);
  return true;
}

export async function resetLandmarksToDefaults(): Promise<CemeteryLandmark[]> {
  const defaults = cloneDefaults();
  await writeLandmarksToDisk(defaults);
  return defaults;
}
