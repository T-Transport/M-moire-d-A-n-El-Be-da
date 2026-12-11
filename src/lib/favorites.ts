import type { Tombe } from '../types.ts';

export const MAX_SAVED_PROCHES = 10;
const FAVORITES_STORAGE_KEY = 'ain_el_beida_mes_proches_v1';

function isValidStoredTombe(item: unknown): item is Tombe {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.nom === 'string' &&
    typeof candidate.prenom === 'string' &&
    typeof candidate.carre === 'string' &&
    typeof candidate.latitude === 'number' &&
    typeof candidate.longitude === 'number' &&
    Number.isFinite(candidate.latitude) &&
    Number.isFinite(candidate.longitude)
  );
}

/**
 * Reads privately saved loved ones stored strictly on this device (localStorage).
 * Works 100% offline with zero account and zero server tracking.
 */
export function readSavedProches(): Tombe[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidStoredTombe)
      .slice(0, MAX_SAVED_PROCHES)
      .map((t) => ({ ...t, photoUrl: null }));
  } catch {
    return [];
  }
}

function writeSavedProches(list: Tombe[]): void {
  try {
    window.localStorage.setItem(
      FAVORITES_STORAGE_KEY,
      JSON.stringify(list.slice(0, MAX_SAVED_PROCHES).map((t) => ({ ...t, photoUrl: null }))),
    );
  } catch {
    // Ignore private-mode storage quota errors
  }
}

export function isProcheSaved(id: string): boolean {
  return readSavedProches().some((item) => item.id === id);
}

export function saveProche(tombe: Tombe): {
  list: Tombe[];
  status: 'saved' | 'updated' | 'limit_reached';
} {
  const current = readSavedProches();
  const existsIdx = current.findIndex((item) => item.id === tombe.id);
  const cleanTombe: Tombe = { ...tombe, photoUrl: null };

  if (existsIdx >= 0) {
    const next = [...current];
    next[existsIdx] = cleanTombe;
    writeSavedProches(next);
    return { list: next, status: 'updated' };
  }

  if (current.length >= MAX_SAVED_PROCHES) {
    return { list: current, status: 'limit_reached' };
  }

  const next = [cleanTombe, ...current];
  writeSavedProches(next);
  return { list: next, status: 'saved' };
}

export function removeProche(id: string): Tombe[] {
  const next = readSavedProches().filter((item) => item.id !== id);
  writeSavedProches(next);
  return next;
}

export function syncSavedProcheIfPresent(tombe: Tombe): Tombe[] {
  const current = readSavedProches();
  if (!current.some((item) => item.id === tombe.id)) {
    return current;
  }
  const next = current.map((item) =>
    item.id === tombe.id ? { ...tombe, photoUrl: null } : item,
  );
  writeSavedProches(next);
  return next;
}
