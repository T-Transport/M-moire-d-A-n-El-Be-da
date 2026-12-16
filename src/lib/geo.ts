import {
  CEMETERY_CENTER,
  CEMETERY_PERIMETER,
  CEMETERY_ZONES,
  type CemeteryZone,
} from '../data/cemeteryZones.ts';

export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isPointInPolygon(
  lat: number,
  lng: number,
  polygon: [number, number][],
): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const yi = polygon[i][0];
    const xi = polygon[i][1];
    const yj = polygon[j][0];
    const xj = polygon[j][1];

    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isInsideCemeteryPerimeter(
  lat: number,
  lng: number,
  perimeter: [number, number][] = CEMETERY_PERIMETER,
  zones: CemeteryZone[] = CEMETERY_ZONES,
): boolean {
  if (isPointInPolygon(lat, lng, perimeter)) return true;
  return zones.some((zone) => isPointInPolygon(lat, lng, zone.coordinates));
}

export function extractBaseCarreName(carreLabel: string): string {
  const match = /(Carré\s+\d+)/i.exec(carreLabel);
  if (match) {
    const num = match[1].replace(/^Carré\s+/i, '');
    return `Carré ${num}`;
  }
  return carreLabel;
}

export interface DetectedCemeteryLocation {
  insideCemetery: boolean;
  insideCarre: boolean;
  nearestCarre: string;
  carre: string;
  secteur: string;
  allee: string;
  regionCarre: string;
  distanceToCemeteryMeters: number;
  zone: CemeteryZone;
}

export function detectCemeteryLocation(
  lat: number,
  lng: number,
  targetZones: CemeteryZone[] = CEMETERY_ZONES,
  targetPerimeter: [number, number][] = CEMETERY_PERIMETER,
  targetCenter: [number, number] = CEMETERY_CENTER,
): DetectedCemeteryLocation {
  const matchedZone = targetZones.find((zone) => isPointInPolygon(lat, lng, zone.coordinates));
  const insideCarre = Boolean(matchedZone);
  const insidePerimeter = isPointInPolygon(lat, lng, targetPerimeter) || insideCarre;

  let zone: CemeteryZone = matchedZone ?? targetZones[0];
  if (!matchedZone && targetZones.length > 0) {
    let bestDist = Infinity;
    for (const candidate of targetZones) {
      const d = haversineMeters(lat, lng, candidate.center[0], candidate.center[1]);
      if (d < bestDist) {
        bestDist = d;
        zone = candidate;
      }
    }
  }

  // Compute sub-zone (Nord / Sud / Est / Ouest / Centre) and alley (Allée 1..4) from normalized position inside zone
  const lats = zone.coordinates.map((c) => c[0]);
  const lons = zone.coordinates.map((c) => c[1]);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);

  const normY = maxLat > minLat ? Math.min(1, Math.max(0, (lat - minLat) / (maxLat - minLat))) : 0.5;
  const normX = maxLon > minLon ? Math.min(1, Math.max(0, (lng - minLon) / (maxLon - minLon))) : 0.5;

  let secteur = 'Secteur Centre';
  const dy = normY - 0.5;
  const dx = normX - 0.5;
  if (Math.hypot(dx, dy) >= 0.2) {
    if (Math.abs(dy) >= Math.abs(dx)) {
      secteur = dy >= 0 ? 'Secteur Nord' : 'Secteur Sud';
    } else {
      secteur = dx >= 0 ? 'Secteur Est' : 'Secteur Ouest';
    }
  }

  const alleyIndex = Math.min(4, Math.max(1, Math.floor(normX * 4) + 1));
  const allee = `Allée ${alleyIndex}`;
  const regionCarre = `${secteur} - ${allee}`;

  let distanceToCemeteryMeters = 0;
  if (!insidePerimeter) {
    distanceToCemeteryMeters = targetPerimeter.reduce(
      (min, pt) => Math.min(min, haversineMeters(lat, lng, pt[0], pt[1])),
      haversineMeters(lat, lng, targetCenter[0], targetCenter[1]),
    );
  }

  const carreLabel = insideCarre ? zone.name : `À côté du ${zone.name}`;

  return {
    insideCemetery: insidePerimeter,
    insideCarre,
    nearestCarre: zone.name,
    carre: carreLabel,
    secteur,
    allee,
    regionCarre,
    distanceToCemeteryMeters: Math.round(distanceToCemeteryMeters),
    zone,
  };
}

export function generateCarreCrescentSlots(
  zone: CemeteryZone,
  existingCoords: Array<{ latitude: number; longitude: number }>,
): Array<{ id: string; carre: string; lat: number; lng: number; row: number; col: number }> {
  const lats = zone.coordinates.map((c) => c[0]);
  const lons = zone.coordinates.map((c) => c[1]);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);

  const heightMeters = haversineMeters(minLat, (minLon + maxLon) / 2, maxLat, (minLon + maxLon) / 2);
  const widthMeters = haversineMeters((minLat + maxLat) / 2, minLon, (minLat + maxLat) / 2, maxLon);

  // Choose neat spacing (~7–14 m depending on carré size) so every carré shows ~18-45 clickable crescents
  const targetRows = Math.min(8, Math.max(4, Math.round(heightMeters / 10)));
  const targetCols = Math.min(8, Math.max(4, Math.round(widthMeters / 10)));

  const latStep = (maxLat - minLat) / (targetRows + 1);
  const lonStep = (maxLon - minLon) / (targetCols + 1);

  const slots: Array<{
    id: string;
    carre: string;
    lat: number;
    lng: number;
    row: number;
    col: number;
  }> = [];

  for (let r = 1; r <= targetRows; r++) {
    const lat = Number((maxLat - r * latStep).toFixed(6));
    for (let c = 1; c <= targetCols; c++) {
      const lng = Number((minLon + c * lonStep).toFixed(6));
      if (!isPointInPolygon(lat, lng, zone.coordinates)) continue;

      const overlapsExisting = existingCoords.some(
        (pt) => haversineMeters(lat, lng, pt.latitude, pt.longitude) < 4.5,
      );
      if (overlapsExisting) continue;

      slots.push({
        id: `${zone.code}-${r}-${c}`,
        carre: zone.name,
        lat,
        lng,
        row: r,
        col: c,
      });
    }
  }

  return slots;
}

/**
 * Generates clickable crescent grave slots anywhere inside the cemetery perimeter
 * (including inter-carré zones and border areas outside the 103 delimited carrés)
 * within the currently visible map bounds when zoomed in.
 */
export function generatePerimeterCrescentSlots(
  bounds: { south: number; north: number; west: number; east: number },
  existingCoords: Array<{ latitude: number; longitude: number }>,
  maxSlots = 90,
  targetPerimeter: [number, number][] = CEMETERY_PERIMETER,
  targetZones: CemeteryZone[] = CEMETERY_ZONES,
  targetCenter: [number, number] = CEMETERY_CENTER,
): Array<{ id: string; carre: string; lat: number; lng: number; insideCarre: boolean }> {
  // ~11 m grid aligned deterministically to global coordinates so crescents stay anchored while panning
  const latStep = 0.0001;
  const lonStep = 0.00012;

  const startLat = Math.floor(bounds.south / latStep) * latStep;
  const startLon = Math.floor(bounds.west / lonStep) * lonStep;

  const slots: Array<{
    id: string;
    carre: string;
    lat: number;
    lng: number;
    insideCarre: boolean;
  }> = [];

  for (let lat = startLat; lat <= bounds.north; lat += latStep) {
    const roundedLat = Number(lat.toFixed(6));
    for (let lng = startLon; lng <= bounds.east; lng += lonStep) {
      if (slots.length >= maxSlots) return slots;
      const roundedLng = Number(lng.toFixed(6));

      if (!isPointInPolygon(roundedLat, roundedLng, targetPerimeter)) continue;

      const overlapsExisting = existingCoords.some(
        (pt) => haversineMeters(roundedLat, roundedLng, pt.latitude, pt.longitude) < 5,
      );
      if (overlapsExisting) continue;

      const detected = detectCemeteryLocation(roundedLat, roundedLng, targetZones, targetPerimeter, targetCenter);
      slots.push({
        id: `p-${Math.round(roundedLat * 1e5)}-${Math.round(roundedLng * 1e5)}`,
        carre: detected.carre,
        lat: roundedLat,
        lng: roundedLng,
        insideCarre: detected.insideCarre,
      });
    }
  }

  return slots;
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '—';
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(2).replace('.', ',')} km`;
}

export function estimateWalkMinutes(meters: number): string {
  const minutes = Math.max(1, Math.round(meters / 75));
  if (minutes < 60) {
    return `${minutes} min à pied`;
  }
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h} h ${m > 0 ? `${m} min` : ''} à pied`.trim();
}

export function normalizeAngle360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function computeBearingDegrees(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  return normalizeAngle360(toDeg(Math.atan2(y, x)));
}

export function computeRelativeCompassAngle(targetBearingDeg: number, headingDeg: number): number {
  return normalizeAngle360(targetBearingDeg - headingDeg);
}

export function computeBearingLabel(lat1: number, lon1: number, lat2: number, lon2: number): string {
  const bearing = computeBearingDegrees(lat1, lon1, lat2, lon2);
  const directions = [
    'Nord',
    'Nord-Est',
    'Est',
    'Sud-Est',
    'Sud',
    'Sud-Ouest',
    'Ouest',
    'Nord-Ouest',
  ];
  return directions[Math.round(bearing / 45) % 8];
}

export function buildGoogleMapsWalkingUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    `${latitude.toFixed(6)},${longitude.toFixed(6)}`,
  )}&travelmode=walking`;
}

const FRENCH_MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

export function formatFrenchDate(dateStr: string | null | undefined): string {
  if (!dateStr) return 'Non renseignée';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!match) return dateStr;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = FRENCH_MONTHS[monthIdx];
  if (!monthName) return dateStr;
  return `${day === 1 ? '1er' : day} ${monthName} ${year}`;
}

export function extractYear(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const isoMatch = /^(\d{4})(?:[-/]|$)/.exec(trimmed);
  if (isoMatch) return isoMatch[1];
  const dmyMatch = /^\d{1,2}[-/]\d{1,2}[-/](\d{4})$/.exec(trimmed);
  if (dmyMatch) return dmyMatch[1];
  const anyYear = /\b(1[89]\d{2}|20\d{2}|2100)\b/.exec(trimmed);
  return anyYear ? anyYear[1] : null;
}

export function formatLifespan(
  birth: string | null | undefined,
  death: string | null | undefined,
): string {
  const bYear = extractYear(birth);
  const dYear = extractYear(death);
  if (bYear && dYear) {
    const age = Number(dYear) - Number(bYear);
    if (age >= 0 && age <= 130) {
      return `${bYear} – ${dYear} (${age} ans)`;
    }
    return `${bYear} – ${dYear}`;
  }
  if (dYear) return `Décédé(e) en ${dYear}`;
  if (bYear) return `Né(e) en ${bYear}`;
  return 'Dates non renseignées';
}

export function compressImageToDataUrl(file: File, maxDimension = 960, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Veuillez sélectionner un fichier image (JPG, PNG ou WebP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image corrompue ou non prise en charge.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Impossible de traiter l’image sur cet appareil.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
