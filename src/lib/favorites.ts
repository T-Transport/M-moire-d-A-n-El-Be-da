import type { Tombe } from '../types.ts';
import { preloadCemeteryMapTiles } from './tilePreloader.ts';

export const MAX_SAVED_PROCHES = 50;
const FAVORITES_STORAGE_KEY = 'ain_el_beida_mes_proches_v2';

export interface SavedProcheItem extends Tombe {
  groupe?: string;
  savedAt?: string;
}

function isValidStoredTombe(item: unknown): item is SavedProcheItem {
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
 * Works 100% offline with zero account and zero server tracking. Limit 50.
 */
export function readSavedProches(): SavedProcheItem[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) {
      // Fallback check for v1 storage key if v2 is empty
      const legacyRaw = window.localStorage.getItem('ain_el_beida_mes_proches_v1');
      if (legacyRaw) {
        const parsedLegacy = JSON.parse(legacyRaw);
        if (Array.isArray(parsedLegacy)) {
          const migrated = parsedLegacy.filter(isValidStoredTombe).map((t) => ({
            ...t,
            groupe: (t as SavedProcheItem).groupe || 'Famille',
            savedAt: (t as SavedProcheItem).savedAt || new Date().toISOString(),
            photoUrl: null,
          }));
          writeSavedProches(migrated);
          return migrated;
        }
      }
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidStoredTombe)
      .slice(0, MAX_SAVED_PROCHES)
      .map((t) => ({
        ...t,
        groupe: t.groupe?.trim() || 'Famille',
        savedAt: t.savedAt || new Date().toISOString(),
        photoUrl: null,
      }));
  } catch {
    return [];
  }
}

function writeSavedProches(list: SavedProcheItem[]): void {
  try {
    window.localStorage.setItem(
      FAVORITES_STORAGE_KEY,
      JSON.stringify(
        list.slice(0, MAX_SAVED_PROCHES).map((t) => ({
          ...t,
          groupe: t.groupe || 'Famille',
          savedAt: t.savedAt || new Date().toISOString(),
          photoUrl: null,
        })),
      ),
    );
  } catch {
    // Ignore private-mode storage quota errors
  }
}

export function isProcheSaved(id: string): boolean {
  return readSavedProches().some((item) => item.id === id);
}

export function saveProche(
  tombe: Tombe,
  groupe = 'Famille',
): {
  list: SavedProcheItem[];
  status: 'saved' | 'updated' | 'limit_reached';
} {
  const current = readSavedProches();
  const existsIdx = current.findIndex((item) => item.id === tombe.id);
  const cleanGroupe = groupe.trim() || 'Famille';
  const cleanTombe: SavedProcheItem = {
    ...tombe,
    groupe: existsIdx >= 0 ? current[existsIdx].groupe || cleanGroupe : cleanGroupe,
    savedAt: existsIdx >= 0 ? current[existsIdx].savedAt || new Date().toISOString() : new Date().toISOString(),
    photoUrl: null,
  };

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

  // Background lightweight map tile preloading around favorite coordinate
  try {
    void preloadCemeteryMapTiles({ zoomLevels: [17, 18], includeSatellite: false });
  } catch {
    // Ignore offline tile prefetch errors
  }

  return { list: next, status: 'saved' };
}

export function updateProcheGroup(id: string, groupe: string): SavedProcheItem[] {
  const current = readSavedProches();
  const next = current.map((item) => (item.id === id ? { ...item, groupe: groupe.trim() || 'Famille' } : item));
  writeSavedProches(next);
  return next;
}

export function removeProche(id: string): SavedProcheItem[] {
  const next = readSavedProches().filter((item) => item.id !== id);
  writeSavedProches(next);
  return next;
}

export function syncSavedProcheIfPresent(tombe: Tombe): SavedProcheItem[] {
  const current = readSavedProches();
  if (!current.some((item) => item.id === tombe.id)) {
    return current;
  }
  const next = current.map((item) =>
    item.id === tombe.id
      ? {
          ...tombe,
          groupe: item.groupe || 'Famille',
          savedAt: item.savedAt || new Date().toISOString(),
          photoUrl: null,
        }
      : item,
  );
  writeSavedProches(next);
  return next;
}

/**
 * Generates a JSON backup file of all favorites and custom groups for download on PC/Phone.
 */
export function exportFavoritesJson(): void {
  try {
    const items = readSavedProches();
    const dataStr =
      'data:text/json;charset=utf-8,' +
      encodeURIComponent(
        JSON.stringify(
          {
            version: '2.0',
            app: 'Memoire d Ain El Beida',
            exportedAt: new Date().toISOString(),
            totalFavorites: items.length,
            favorites: items,
          },
          null,
          2,
        ),
      );
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `mes_proches_favoris_ain_el_beida_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  } catch {
    // Ignore export errors
  }
}

/**
 * Restores favorites from an imported JSON backup string.
 */
export function importFavoritesJson(jsonContent: string): { success: boolean; count: number; error?: string } {
  try {
    const parsed = JSON.parse(jsonContent);
    const listRaw = Array.isArray(parsed) ? parsed : parsed?.favorites;
    if (!Array.isArray(listRaw)) {
      return { success: false, count: 0, error: 'Format de fichier JSON invalide.' };
    }
    const validItems = listRaw.filter(isValidStoredTombe).slice(0, MAX_SAVED_PROCHES).map((t) => ({
      ...t,
      groupe: (t as SavedProcheItem).groupe || 'Famille',
      savedAt: (t as SavedProcheItem).savedAt || new Date().toISOString(),
      photoUrl: null,
    }));
    writeSavedProches(validItems);
    return { success: true, count: validItems.length };
  } catch (err: unknown) {
    return { success: false, count: 0, error: err instanceof Error ? err.message : 'Erreur de lecture JSON.' };
  }
}
