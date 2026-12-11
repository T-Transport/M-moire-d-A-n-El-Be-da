import type { CemeteryAlley, CemeteryLandmark, LandmarkKind, Tombe } from '../types.ts';
import {
  detectCemeteryLocation,
  estimateWalkMinutes,
  formatDistance,
  haversineMeters,
} from '../lib/geo.ts';

/**
 * Authentic OpenStreetMap-aligned landmarks for Cimetière d'Aïn El Beïda (Oran, way/71149848).
 * - Mosque & entrance buildings snapped directly to real OSM building footprints
 *   (way/1452808501, way/1452808452).
 * - Entrances snapped to exact road-to-perimeter junctions (functional labels only,
 *   no fabricated gate names).
 * - Parkings positioned along real external access roads outside the cemetery wall.
 * - Water/orientation points snapped to exact internal OSM alley intersections (never inside Carrés).
 *
 * Administrators can further calibrate any landmark to the meter on the Satellite map.
 */
export const CEMETERY_LANDMARKS: CemeteryLandmark[] = [
  {
    id: 'gate-main',
    kind: 'gate',
    nameFr: 'Entrée principale (Nord-Ouest)',
    nameAr: 'المدخل الرئيسي (الشمال الغربي)',
    descriptionFr: 'Accès principal côté route d’Aïn El Beïda, devant la mosquée (Carré 01)',
    descriptionAr: 'المدخل الرئيسي جهة طريق عين البيضاء أمام المسجد (المربع 01)',
    latitude: 35.6632,
    longitude: -0.66527,
    nearCarre: 'Carré 01',
  },
  {
    id: 'gate-north',
    kind: 'gate',
    nameFr: 'Accès Nord (Centre)',
    nameAr: 'المدخل الشمالي (الوسط)',
    descriptionFr: 'Jonction de la route Nord avec la grande allée centrale Nord–Sud',
    descriptionAr: 'تقاطع الطريق الشمالي مع الممر الرئيسي الأوسط (شمال–جنوب)',
    latitude: 35.663411,
    longitude: -0.661666,
    nearCarre: 'Carré 07',
  },
  {
    id: 'gate-east',
    kind: 'gate',
    nameFr: 'Accès Est',
    nameAr: 'المدخل الشرقي',
    descriptionFr: 'Entrée côté Est vers les carrés orientaux (Carrés 90 à 103)',
    descriptionAr: 'المدخل الشرقي نحو المربعات الشرقية (المربعات 90 إلى 103)',
    latitude: 35.66263,
    longitude: -0.64825,
    nearCarre: 'Carré 96',
  },
  {
    id: 'gate-southwest',
    kind: 'gate',
    nameFr: 'Accès Sud-Ouest',
    nameAr: 'المدخل الجنوبي الغربي',
    descriptionFr: 'Extrémité Sud de l’allée Ouest, vers les carrés du secteur Sud',
    descriptionAr: 'نهاية الممر الغربي جنوبًا نحو مربعات القطاع الجنوبي',
    latitude: 35.657141,
    longitude: -0.664221,
    nearCarre: 'Carré 19',
  },
  {
    id: 'mosque-main',
    kind: 'mosque',
    nameFr: 'Mosquée / Salle de prière (Salat al-Janaza)',
    nameAr: 'المسجد / قاعة صلاة الجنازة',
    descriptionFr: 'Bâtiment de prière funéraire à l’entrée principale Nord-Ouest',
    descriptionAr: 'مسجد صلاة الجنازة عند المدخل الرئيسي (الشمال الغربي)',
    latitude: 35.663085,
    longitude: -0.665304,
    nearCarre: 'Carré 01',
  },
  {
    id: 'parking-main',
    kind: 'parking',
    nameFr: 'Parking principal (Nord-Ouest)',
    nameAr: 'موقف السيارات الرئيسي (الشمال الغربي)',
    descriptionFr: 'Stationnement visiteurs le long de l’accès principal Nord-Ouest',
    descriptionAr: 'موقف سيارات الزوار بمحاذاة المدخل الرئيسي',
    latitude: 35.66346,
    longitude: -0.66562,
    nearCarre: 'Carré 01',
  },
  {
    id: 'parking-north',
    kind: 'parking',
    nameFr: 'Parking Nord (Centre)',
    nameAr: 'موقف السيارات الشمالي (الوسط)',
    descriptionFr: 'Stationnement le long de la voie d’accès Nord (extérieur du mur)',
    descriptionAr: 'موقف سيارات على طول الطريق الشمالي خارج السور',
    latitude: 35.66362,
    longitude: -0.66193,
    nearCarre: 'Carré 07',
  },
  {
    id: 'parking-east',
    kind: 'parking',
    nameFr: 'Parking Est',
    nameAr: 'موقف السيارات الشرقي',
    descriptionFr: 'Stationnement en bout de voie de desserte devant l’accès Est',
    descriptionAr: 'موقف سيارات أمام المدخل الشرقي',
    latitude: 35.66287,
    longitude: -0.64847,
    nearCarre: 'Carré 96',
  },
  {
    id: 'water-west',
    kind: 'water',
    nameFr: 'Point d’eau — Croisement Nord-Ouest',
    nameAr: 'نقطة ماء — تقاطع الشمال الغربي',
    descriptionFr: 'Carrefour de l’allée Nord et de l’allée Nord–Sud Ouest',
    descriptionAr: 'عند تقاطع الممر الشمالي والممر الغربي (شمال–جنوب)',
    latitude: 35.662791,
    longitude: -0.66347,
    nearCarre: 'Carré 03',
  },
  {
    id: 'water-center',
    kind: 'water',
    nameFr: 'Point d’eau — Carrefour central',
    nameAr: 'نقطة ماء — التقاطع المركزي',
    descriptionFr: 'Intersection centrale des grandes allées (Nord–Sud et Est–Ouest)',
    descriptionAr: 'عند التقاطع المركزي للممرات الرئيسية (شمال–جنوب وشرق–غرب)',
    latitude: 35.661763,
    longitude: -0.661923,
    nearCarre: 'Carré 34',
  },
  {
    id: 'water-center-east',
    kind: 'water',
    nameFr: 'Point d’eau — Carrefour Centre-Est',
    nameAr: 'نقطة ماء — تقاطع الوسط الشرقي',
    descriptionFr: 'Carrefour en trois branches sur l’allée Nord (secteur Centre-Est)',
    descriptionAr: 'تقاطع ثلاثي على الممر الشمالي (القطاع الأوسط الشرقي)',
    latitude: 35.662164,
    longitude: -0.657567,
    nearCarre: 'Carré 42',
  },
  {
    id: 'water-southwest',
    kind: 'water',
    nameFr: 'Point d’eau — Carrefour Sud-Ouest',
    nameAr: 'نقطة ماء — تقاطع الجنوب الغربي',
    descriptionFr: 'Croisement de l’allée Sud et de l’allée Nord–Sud Ouest',
    descriptionAr: 'تقاطع الممر الجنوبي والممر الغربي',
    latitude: 35.65804,
    longitude: -0.664127,
    nearCarre: 'Carré 19',
  },
  {
    id: 'water-east',
    kind: 'water',
    nameFr: 'Point d’eau — Secteur Est',
    nameAr: 'نقطة ماء — القطاع الشرقي',
    descriptionFr: 'Carrefour de l’allée transversale dans le secteur Est',
    descriptionAr: 'تقاطع الممر العرضي في القطاع الشرقي',
    latitude: 35.660905,
    longitude: -0.651882,
    nearCarre: 'Carré 93',
  },
];

/**
 * Authentic major internal pedestrian avenues extracted directly from OpenStreetMap
 * highway=footway geometry inside Cimetière d'Aïn El Beïda (follows real corridors between Carrés).
 */
export const CEMETERY_ALLEYS: CemeteryAlley[] = [
  {
    id: 'alley-north-wc',
    nameFr: 'Allée Nord (Entrée principale – Centre)',
    nameAr: 'الممر الشمالي (المدخل الرئيسي – الوسط)',
    coordinates: [
      [35.66301, -0.665528],
      [35.662978, -0.665228],
      [35.662917, -0.664658],
      [35.662854, -0.664059],
      [35.662791, -0.66347],
      [35.662716, -0.662762],
      [35.662613, -0.661796],
      [35.662542, -0.661119],
      [35.662467, -0.660423],
      [35.66239, -0.659693],
      [35.662314, -0.658974],
      [35.66224, -0.658277],
      [35.662164, -0.657567],
    ],
  },
  {
    id: 'alley-transverse-wc',
    nameFr: 'Grande allée transversale (Ouest–Centre)',
    nameAr: 'الممر العرضي الرئيسي (غرب–وسط)',
    coordinates: [
      [35.662077, -0.666086],
      [35.662009, -0.665366],
      [35.661953, -0.664777],
      [35.661896, -0.664177],
      [35.661836, -0.663556],
      [35.66177, -0.662858],
      [35.661671, -0.661937],
    ],
  },
  {
    id: 'alley-transverse-ce',
    nameFr: 'Grande allée transversale (Centre–Est)',
    nameAr: 'الممر العرضي الرئيسي (وسط–شرق)',
    coordinates: [
      [35.661763, -0.661923],
      [35.661696, -0.66125],
      [35.661626, -0.660561],
      [35.661554, -0.659842],
      [35.661481, -0.659113],
      [35.661408, -0.658393],
      [35.661311, -0.657658],
      [35.661306, -0.657602],
      [35.661252, -0.65692],
      [35.6612, -0.656277],
      [35.66115, -0.655648],
      [35.661097, -0.654984],
      [35.661047, -0.654355],
      [35.660993, -0.653679],
      [35.66087, -0.65214],
    ],
  },
  {
    id: 'alley-east-access',
    nameFr: 'Allée Nord-Est (vers Accès Est)',
    nameAr: 'الممر الشمالي الشرقي (نحو المدخل الشرقي)',
    coordinates: [
      [35.662853, -0.655535],
      [35.662637, -0.653487],
      [35.662558, -0.652742],
      [35.662498, -0.652177],
      [35.662439, -0.651619],
      [35.662371, -0.650977],
      [35.662304, -0.650338],
      [35.662199, -0.64935],
    ],
  },
  {
    id: 'alley-ns-west',
    nameFr: 'Allée Nord–Sud (Secteur Ouest)',
    nameAr: 'الممر الطولي (القطاع الغربي · شمال–جنوب)',
    coordinates: [
      [35.663507, -0.663393],
      [35.662791, -0.66347],
      [35.661836, -0.663556],
      [35.66087, -0.663716],
      [35.659934, -0.663856],
      [35.658991, -0.663983],
      [35.65804, -0.664127],
      [35.657141, -0.664221],
    ],
  },
  {
    id: 'alley-ns-center',
    nameFr: 'Allée Nord–Sud (Secteur Centre)',
    nameAr: 'الممر الطولي الأوسط (شمال–جنوب)',
    coordinates: [
      [35.663411, -0.661666],
      [35.662613, -0.661796],
      [35.661763, -0.661923],
      [35.661671, -0.661937],
      [35.660935, -0.662051],
      [35.66002, -0.662192],
      [35.659782, -0.662266],
      [35.65897, -0.662408],
      [35.658821, -0.662428],
      [35.657893, -0.662563],
      [35.65744, -0.662685],
    ],
  },
  {
    id: 'alley-south-wc',
    nameFr: 'Allée Sud (Ouest–Centre)',
    nameAr: 'الممر الجنوبي (غرب–وسط)',
    coordinates: [
      [35.658425, -0.667878],
      [35.658346, -0.667277],
      [35.658287, -0.666636],
      [35.658212, -0.665924],
      [35.658162, -0.665335],
      [35.658099, -0.664739],
      [35.65804, -0.664127],
      [35.65797, -0.663401],
      [35.657893, -0.662563],
      [35.657833, -0.661888],
      [35.657727, -0.661193],
      [35.657885, -0.660419],
      [35.658047, -0.659626],
      [35.65823, -0.658725],
      [35.658372, -0.658029],
    ],
  },
];

export const LANDMARK_KIND_META: Record<
  LandmarkKind,
  { labelFr: string; labelAr: string; shortFr: string; shortAr: string; color: string; badge: string }
> = {
  gate: {
    labelFr: 'Entrée / Accès',
    labelAr: 'مدخل',
    shortFr: 'Entrée',
    shortAr: 'مدخل',
    color: '#B45309',
    badge: 'E',
  },
  mosque: {
    labelFr: 'Mosquée / Prière',
    labelAr: 'مسجد / صلاة',
    shortFr: 'Mosquée',
    shortAr: 'مسجد',
    color: '#14532D',
    badge: 'M',
  },
  water: {
    labelFr: 'Point d’eau',
    labelAr: 'نقطة ماء',
    shortFr: 'Eau',
    shortAr: 'ماء',
    color: '#0284C7',
    badge: 'H',
  },
  parking: {
    labelFr: 'Parking',
    labelAr: 'موقف سيارات',
    shortFr: 'Parking',
    shortAr: 'موقف',
    color: '#334155',
    badge: 'P',
  },
};

export function getShortLandmarkLabel(lm: CemeteryLandmark, lang: 'fr' | 'ar'): string {
  const full = lang === 'ar' ? lm.nameAr : lm.nameFr;
  if (full.length <= 22) return full;
  if (lm.kind === 'mosque') return lang === 'ar' ? 'المسجد' : 'Mosquée';
  if (lm.kind === 'water') {
    const part = full.split('—')[1]?.trim();
    return part ? (lang === 'ar' ? `ماء · ${part}` : `Eau · ${part}`) : LANDMARK_KIND_META.water.shortFr;
  }
  return full.slice(0, 21).trimEnd() + '…';
}

/**
 * Computes exact point-to-segment distance in meters using local equirectangular projection
 * (sub-meter precision across the 1.6 km cemetery span).
 */
function distancePointToSegmentMeters(
  pLat: number,
  pLng: number,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number,
): number {
  const cosLat = Math.cos((pLat * Math.PI) / 180);
  const ax = (aLng - pLng) * cosLat;
  const ay = aLat - pLat;
  const bx = (bLng - pLng) * cosLat;
  const by = bLat - pLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-14) {
    return haversineMeters(pLat, pLng, aLat, aLng);
  }
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
  const projLat = aLat + t * (bLat - aLat);
  const projLng = aLng + t * (bLng - aLng);
  return haversineMeters(pLat, pLng, projLat, projLng);
}

function distancePointToPolylineMeters(
  lat: number,
  lng: number,
  coords: [number, number][],
): number {
  if (coords.length === 0) return Infinity;
  if (coords.length === 1) return haversineMeters(lat, lng, coords[0][0], coords[0][1]);
  let best = Infinity;
  for (let i = 0; i < coords.length - 1; i++) {
    const d = distancePointToSegmentMeters(
      lat,
      lng,
      coords[i][0],
      coords[i][1],
      coords[i + 1][0],
      coords[i + 1][1],
    );
    if (d < best) best = d;
  }
  return best;
}

export interface LandmarkGuidanceSummary {
  nearestGate: CemeteryLandmark;
  gateDistanceMeters: number;
  nearestWaterOrMosque: CemeteryLandmark;
  landmarkDistanceMeters: number;
  suggestedAlley: CemeteryAlley;
  alleyDistanceMeters: number;
  instructionText: string;
}

/**
 * Generates plain, senior-friendly step-by-step orientation instructions
 * combining the exact nearest entrance, closest real internal OSM avenue (segment distance),
 * target Carré, and closest water/mosque landmark.
 */
export function buildLandmarkGuidance(
  tombe: Pick<Tombe, 'latitude' | 'longitude' | 'carre'>,
  lang: 'fr' | 'ar',
  customLandmarks?: CemeteryLandmark[],
): LandmarkGuidanceSummary {
  const activeLandmarks =
    customLandmarks && customLandmarks.length > 0 ? customLandmarks : CEMETERY_LANDMARKS;
  const gates = activeLandmarks.filter((l) => l.kind === 'gate');
  const helpers = activeLandmarks.filter((l) => l.kind === 'water' || l.kind === 'mosque');

  const gatePool = gates.length > 0 ? gates : CEMETERY_LANDMARKS.filter((l) => l.kind === 'gate');
  const helperPool =
    helpers.length > 0
      ? helpers
      : CEMETERY_LANDMARKS.filter((l) => l.kind === 'water' || l.kind === 'mosque');

  let nearestGate = gatePool[0];
  let gateDistanceMeters = Infinity;
  for (const g of gatePool) {
    const d = haversineMeters(g.latitude, g.longitude, tombe.latitude, tombe.longitude);
    if (d < gateDistanceMeters) {
      gateDistanceMeters = d;
      nearestGate = g;
    }
  }

  let nearestWaterOrMosque = helperPool[0];
  let landmarkDistanceMeters = Infinity;
  for (const h of helperPool) {
    const d = haversineMeters(h.latitude, h.longitude, tombe.latitude, tombe.longitude);
    if (d < landmarkDistanceMeters) {
      landmarkDistanceMeters = d;
      nearestWaterOrMosque = h;
    }
  }

  // Pick the closest real OSM avenue using exact point-to-segment distance
  let suggestedAlley = CEMETERY_ALLEYS[0];
  let alleyDistanceMeters = Infinity;
  for (const alley of CEMETERY_ALLEYS) {
    const d = distancePointToPolylineMeters(tombe.latitude, tombe.longitude, alley.coordinates);
    if (d < alleyDistanceMeters) {
      alleyDistanceMeters = d;
      suggestedAlley = alley;
    }
  }

  const walkDist = formatDistance(gateDistanceMeters);
  const walkMin = estimateWalkMinutes(gateDistanceMeters);
  const landmarkDist = formatDistance(landmarkDistanceMeters);
  const targetCarre =
    tombe.carre || detectCemeteryLocation(tombe.latitude, tombe.longitude).carre;

  const instructionText =
    lang === 'ar'
      ? `ادخل عبر ${nearestGate.nameAr}، ثم اتبع ${suggestedAlley.nameAr} نحو ${targetCarre} (${walkDist} · ${walkMin}). أقرب معلم: ${nearestWaterOrMosque.nameAr} على بُعد ${landmarkDist}.`
      : `Entrez par ${nearestGate.nameFr}, puis suivez l’${suggestedAlley.nameFr} vers ${targetCarre} (${walkDist} · ${walkMin}). Repère proche : ${nearestWaterOrMosque.nameFr} à ${landmarkDist}.`;

  return {
    nearestGate,
    gateDistanceMeters,
    nearestWaterOrMosque,
    landmarkDistanceMeters,
    suggestedAlley,
    alleyDistanceMeters,
    instructionText,
  };
}
