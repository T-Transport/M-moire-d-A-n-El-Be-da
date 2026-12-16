import { CEMETERY_ALLEYS, CEMETERY_LANDMARKS } from '../data/cemeteryLandmarks.ts';
import { ORAN_MUSLIM_CEMETERIES } from '../data/oranCemeteries.ts';
import type { CemeteryAlley, CemeteryLandmark } from '../types.ts';

const TILE_SIZE = 256;

function tileXToLng(x: number, z: number): number {
  return (x / Math.pow(2, z)) * 360 - 180;
}

function tileYToLat(y: number, z: number): number {
  const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function lngToPixelX(lng: number, tileX: number, z: number): number {
  const worldTileX = ((lng + 180) / 360) * Math.pow(2, z);
  return (worldTileX - tileX) * TILE_SIZE;
}

function latToPixelY(lat: number, tileY: number, z: number): number {
  const latRad = (lat * Math.PI) / 180;
  const worldTileY =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * Math.pow(2, z);
  return (worldTileY - tileY) * TILE_SIZE;
}

function coordsToSvgPoints(
  coords: [number, number][],
  tileX: number,
  tileY: number,
  z: number,
): string {
  return coords
    .map(([lat, lng]) => {
      const px = lngToPixelX(lng, tileX, z).toFixed(1);
      const py = latToPixelY(lat, tileY, z).toFixed(1);
      return `${px},${py}`;
    })
    .join(' ');
}

function bboxIntersects(
  coords: [number, number][],
  south: number,
  north: number,
  west: number,
  east: number,
): boolean {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const [lat, lng] of coords) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }
  return !(maxLat < south || minLat > north || maxLng < west || minLng > east);
}

/**
 * Self-hosted, 100% policy-compliant vector-crisp SVG cartographic tile renderer
 * for all Muslim cemeteries in Oran (Wilaya 31). Avoids any bulk scraping of third-party
 * OpenStreetMap tile servers and caches cleanly offline in the PWA Service Worker.
 */
export function renderSelfHostedCemeteryTileSvg(
  z: number,
  x: number,
  y: number,
  landmarks: CemeteryLandmark[] = CEMETERY_LANDMARKS,
  alleys: CemeteryAlley[] = CEMETERY_ALLEYS,
): string {
  const west = tileXToLng(x, z);
  const east = tileXToLng(x + 1, z);
  const north = tileYToLat(y, z);
  const south = tileYToLat(y + 1, z);

  // Small margin so strokes crossing tile edges render seamlessly
  const padLat = (north - south) * 0.15;
  const padLng = (east - west) * 0.15;
  const bSouth = south - padLat;
  const bNorth = north + padLat;
  const bWest = west - padLng;
  const bEast = east + padLng;

  const parts: string[] = [];

  // Warm parchment-stone surrounding ground with subtle cartographic grid
  parts.push(`<rect width="256" height="256" fill="#EFECE4"/>`);
  parts.push(
    `<path d="M0 64H256M0 128H256M0 192H256M64 0V256M128 0V256M192 0V256" stroke="#E4DFD3" stroke-width="0.6"/>`,
  );

  for (const cemetery of ORAN_MUSLIM_CEMETERIES) {
    if (!bboxIntersects(cemetery.perimeter, bSouth, bNorth, bWest, bEast)) {
      continue;
    }

    // Cemetery perimeter ground fill
    const perimPts = coordsToSvgPoints(cemetery.perimeter, x, y, z);
    parts.push(
      `<polygon points="${perimPts}" fill="#E6EFE5" stroke="#14532D" stroke-width="2" stroke-linejoin="round"/>`,
    );

    // Delimited Carré parcels rendered directly inside the base map tile
    for (const zone of cemetery.zones) {
      if (!bboxIntersects(zone.coordinates, bSouth, bNorth, bWest, bEast)) continue;
      const pts = coordsToSvgPoints(zone.coordinates, x, y, z);
      parts.push(
        `<polygon points="${pts}" fill="#F6F9F4" stroke="#8FB39B" stroke-width="${z >= 17 ? 1.1 : 0.7}"/>`,
      );

      // Bake crisp Carré number labels at zoom >= 16 directly into the self-hosted map
      if (z >= 16) {
        const cx = lngToPixelX(zone.center[1], x, z);
        const cy = latToPixelY(zone.center[0], y, z);
        if (cx >= -24 && cx <= 280 && cy >= -16 && cy <= 272) {
          const fontSize = z >= 18 ? 11 : z === 17 ? 9.5 : 8;
          const label = z >= 18 ? `Carré ${zone.code}` : `C${zone.code}`;
          parts.push(
            `<text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="system-ui,sans-serif" font-size="${fontSize}" font-weight="600" fill="#14532D" fill-opacity="0.72">${label}</text>`,
          );
        }
      }
    }

    const cemAlleys = cemetery.id === 'ain-el-beida' ? alleys : cemetery.alleys;
    for (const alley of cemAlleys) {
      if (!bboxIntersects(alley.coordinates, bSouth, bNorth, bWest, bEast)) continue;
      const pts = coordsToSvgPoints(alley.coordinates, x, y, z);
      const outerW = z >= 18 ? 6.5 : z >= 16 ? 4.2 : 2.6;
      const innerW = z >= 18 ? 4.0 : z >= 16 ? 2.4 : 1.5;
      if (alley.estPraticable === false) {
        parts.push(
          `<polyline points="${pts}" fill="none" stroke="#FEE2E2" stroke-width="${outerW}" stroke-linecap="round" stroke-linejoin="round"/>`,
        );
        parts.push(
          `<polyline points="${pts}" fill="none" stroke="#DC2626" stroke-width="${innerW}" stroke-dasharray="5 4" stroke-linecap="round" stroke-linejoin="round"/>`,
        );
      } else {
        parts.push(
          `<polyline points="${pts}" fill="none" stroke="#C8C1B2" stroke-width="${outerW}" stroke-linecap="round" stroke-linejoin="round"/>`,
        );
        parts.push(
          `<polyline points="${pts}" fill="none" stroke="#FAF8F3" stroke-width="${innerW}" stroke-linecap="round" stroke-linejoin="round"/>`,
        );
      }
    }

    if (z >= 15) {
      const cemLandmarks = cemetery.id === 'ain-el-beida' ? landmarks : cemetery.landmarks;
      for (const lm of cemLandmarks) {
        if (lm.latitude < bSouth || lm.latitude > bNorth || lm.longitude < bWest || lm.longitude > bEast) {
          continue;
        }
        const lx = lngToPixelX(lm.longitude, x, z);
        const ly = latToPixelY(lm.latitude, y, z);
        const isClosed = lm.estPraticable === false;
        const color = isClosed
          ? '#DC2626'
          : lm.kind === 'gate'
            ? '#B45309'
            : lm.kind === 'mosque'
              ? '#14532D'
              : lm.kind === 'water'
                ? '#0284C7'
                : lm.kind === 'pedestrian_access'
                  ? '#0F766E'
                  : lm.kind === 'alley'
                    ? '#059669'
                    : '#334155';
        const glyph = isClosed
          ? '!'
          : lm.kind === 'gate'
            ? 'E'
            : lm.kind === 'mosque'
              ? 'M'
              : lm.kind === 'water'
                ? '•'
                : lm.kind === 'pedestrian_access'
                  ? 'A'
                  : lm.kind === 'alley'
                    ? 'L'
                    : 'P';
        const r = z >= 17 ? 6.5 : 4;
        parts.push(
          `<circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="${r}" fill="${color}" stroke="#FFFFFF" stroke-width="1.5"/>`,
        );
        if (z >= 17) {
          parts.push(
            `<text x="${lx.toFixed(1)}" y="${(ly + 0.4).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="system-ui,sans-serif" font-size="7.5" font-weight="700" fill="#FFFFFF">${glyph}</text>`,
          );
        }
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">${parts.join('')}</svg>`;
}
