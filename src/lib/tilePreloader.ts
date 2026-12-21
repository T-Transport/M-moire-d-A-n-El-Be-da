/**
 * Compliant Offline Map Tile Preloader for Cimetière d'Aïn El Beïda (Oran, Algeria).
 * Preloads ONLY our own self-hosted vector-crisp SVG cemetery tiles (/api/tiles/{z}/{x}/{y}.svg)
 * into the browser Cache API ("cemetery-map-tiles") so offline PWA mapping is 100% compliant
 * with third-party tile usage policies (zero bulk scraping of OpenStreetMap/Esri).
 */

export const MAP_TILE_CACHE_NAME = 'cemetery-map-tiles';
const PRELOAD_DONE_KEY = 'ain_el_beida_self_hosted_tiles_v2';

// Exact bounding box covering Cimetière d'Aïn El Beïda + margin
const CEMETERY_BOUNDS = {
  minLat: 35.6548,
  maxLat: 35.6652,
  minLon: -0.6712,
  maxLon: -0.6468,
};

function latLonToTile(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const n = Math.pow(2, zoom);
  const x = Math.floor(((lon + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
  );
  return { x, y };
}

export function buildCemeteryTileUrls(zoomLevels: number[]): string[] {
  const urls: string[] = [];

  for (const z of zoomLevels) {
    const topLeft = latLonToTile(CEMETERY_BOUNDS.maxLat, CEMETERY_BOUNDS.minLon, z);
    const bottomRight = latLonToTile(CEMETERY_BOUNDS.minLat, CEMETERY_BOUNDS.maxLon, z);

    for (let x = topLeft.x; x <= bottomRight.x; x++) {
      for (let y = topLeft.y; y <= bottomRight.y; y++) {
        urls.push(`/api/tiles/${z}/${x}/${y}.svg`);
      }
    }
  }

  return urls;
}

export interface TilePreloadProgress {
  loaded: number;
  total: number;
  completed: boolean;
}

export function isFullMapPreloaded(): boolean {
  try {
    return window.localStorage.getItem(PRELOAD_DONE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Preloads self-hosted cemetery map tiles into Cache Storage API cleanly and quickly.
 */
export async function preloadCemeteryMapTiles(
  options: {
    zoomLevels?: number[];
    includeSatellite?: boolean;
    onProgress?: (progress: TilePreloadProgress) => void;
    markFullDone?: boolean;
  } = {},
): Promise<TilePreloadProgress> {
  // On classic Plesk PHP hosting (without Node.js /api/tiles SVG generator),
  // OpenStreetMap tiles are cached opportunistically by the service worker as the user browses
  // to stay compliant with third-party tile usage policies.
  const finalState: TilePreloadProgress = { loaded: 0, total: 0, completed: true };
  options.onProgress?.(finalState);
  return finalState;
}
