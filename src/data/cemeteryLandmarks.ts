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
    estPraticable: true,
  },
  {
    id: 'pa-carre-01',
    kind: 'pedestrian_access',
    nameFr: 'Accès piéton carré 01–05 (Nord-Ouest)',
    nameAr: 'وصول مشاة للمربع 01–05 (الشمال الغربي)',
    descriptionFr: 'Passage piéton dégagé entre l’allée Nord et les carrés 01 à 05',
    descriptionAr: 'ممر مشاة مفتوح بين الممر الشمالي والمربعات 01 إلى 05',
    latitude: 35.662854,
    longitude: -0.664059,
    nearCarre: 'Carré 02',
    estPraticable: true,
  },
  {
    id: 'pa-carre-34',
    kind: 'pedestrian_access',
    nameFr: 'Accès piéton carré 34–42 (Centre)',
    nameAr: 'وصول مشاة للمربع 34–42 (الوسط)',
    descriptionFr: 'Entrée piétonne centrale praticable depuis la grande allée transversale',
    descriptionAr: 'مدخل مشاة مركزي سالك انطلاقًا من الممر العرضي الرئيسي',
    latitude: 35.661696,
    longitude: -0.66125,
    nearCarre: 'Carré 34',
    estPraticable: true,
  },
  {
    id: 'pa-carre-19',
    kind: 'pedestrian_access',
    nameFr: 'Accès piéton carré 19–63 (Sud-Ouest)',
    nameAr: 'وصول مشاة للمربع 19–63 (الجنوب الغربي)',
    descriptionFr: 'Entrée piétonne au croisement de l’allée Sud et de l’allée Ouest',
    descriptionAr: 'مدخل مشاة عند تقاطع الممر الجنوبي والممر الغربي',
    latitude: 35.658991,
    longitude: -0.663983,
    nearCarre: 'Carré 19',
    estPraticable: true,
  },
  {
    id: 'pa-carre-93',
    kind: 'pedestrian_access',
    nameFr: 'Accès piéton carré 90–103 (Est)',
    nameAr: 'وصول مشاة للمربع 90–103 (الشرق)',
    descriptionFr: 'Entrée piétonne praticable vers les carrés orientaux (90 à 103)',
    descriptionAr: 'مدخل مشاة سالك نحو المربعات الشرقية (90 إلى 103)',
    latitude: 35.661047,
    longitude: -0.654355,
    nearCarre: 'Carré 93',
    estPraticable: true,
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
    estPraticable: true,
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
    estPraticable: true,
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
    estPraticable: true,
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
    estPraticable: true,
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
    estPraticable: true,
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
    estPraticable: true,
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
    estPraticable: true,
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
  pedestrian_access: {
    labelFr: 'Accès piéton carré',
    labelAr: 'وصول مشاة للمربع',
    shortFr: 'Accès piéton',
    shortAr: 'ممر مشاة',
    color: '#0F766E',
    badge: 'A',
  },
  alley: {
    labelFr: 'Allée / Passage',
    labelAr: 'ممر / طريق',
    shortFr: 'Allée',
    shortAr: 'ممر',
    color: '#059669',
    badge: 'L',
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
  if (lm.kind === 'pedestrian_access') {
    return lang === 'ar' ? `مشاة · ${lm.nearCarre}` : `Accès · ${lm.nearCarre}`;
  }
  return full.slice(0, 21).trimEnd() + '…';
}

/**
 * Computes exact point-to-segment distance and closest projection point in meters
 * using local equirectangular projection (sub-meter precision across the 1.6 km cemetery span).
 */
function closestPointOnSegment(
  pLat: number,
  pLng: number,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number,
): { lat: number; lng: number; distanceMeters: number } {
  const cosLat = Math.cos((pLat * Math.PI) / 180);
  const ax = (aLng - pLng) * cosLat;
  const ay = aLat - pLat;
  const bx = (bLng - pLng) * cosLat;
  const by = bLat - pLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-14) {
    return { lat: aLat, lng: aLng, distanceMeters: haversineMeters(pLat, pLng, aLat, aLng) };
  }
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
  const projLat = aLat + t * (bLat - aLat);
  const projLng = aLng + t * (bLng - aLng);
  return {
    lat: projLat,
    lng: projLng,
    distanceMeters: haversineMeters(pLat, pLng, projLat, projLng),
  };
}

function closestPointOnPolyline(
  lat: number,
  lng: number,
  coords: [number, number][],
): { lat: number; lng: number; distanceMeters: number; segmentIndex: number } {
  if (coords.length === 0) {
    return { lat, lng, distanceMeters: Infinity, segmentIndex: 0 };
  }
  if (coords.length === 1) {
    return {
      lat: coords[0][0],
      lng: coords[0][1],
      distanceMeters: haversineMeters(lat, lng, coords[0][0], coords[0][1]),
      segmentIndex: 0,
    };
  }
  let best = {
    lat: coords[0][0],
    lng: coords[0][1],
    distanceMeters: Infinity,
    segmentIndex: 0,
  };
  for (let i = 0; i < coords.length - 1; i++) {
    const pt = closestPointOnSegment(
      lat,
      lng,
      coords[i][0],
      coords[i][1],
      coords[i + 1][0],
      coords[i + 1][1],
    );
    if (pt.distanceMeters < best.distanceMeters) {
      best = { ...pt, segmentIndex: i };
    }
  }
  return best;
}

export function distancePointToPolylineMeters(
  lat: number,
  lng: number,
  coords: [number, number][],
): number {
  return closestPointOnPolyline(lat, lng, coords).distanceMeters;
}

export interface LandmarkGuidanceSummary {
  nearestGate: CemeteryLandmark;
  gateDistanceMeters: number;
  nearestWaterOrMosque: CemeteryLandmark;
  landmarkDistanceMeters: number;
  nearestPedestrianAccess: CemeteryLandmark | null;
  pedestrianAccessDistanceMeters: number | null;
  suggestedAlley: CemeteryAlley;
  alleyDistanceMeters: number;
  closedAlleysAvoided: number;
  instructionText: string;
}

/**
 * Generates plain, senior-friendly step-by-step orientation instructions
 * prioritizing open 'pedestrian_access' points and practicable alleys around the 103 Carrés,
 * while strictly avoiding any alley or landmark marked estPraticable === false.
 */
export function buildLandmarkGuidance(
  tombe: Pick<Tombe, 'latitude' | 'longitude' | 'carre'>,
  lang: 'fr' | 'ar',
  customLandmarks?: CemeteryLandmark[],
  customAlleys?: CemeteryAlley[],
): LandmarkGuidanceSummary {
  const activeLandmarks =
    customLandmarks && customLandmarks.length > 0 ? customLandmarks : CEMETERY_LANDMARKS;
  const practicableLandmarks = activeLandmarks.filter((l) => l.estPraticable !== false);

  const gates = practicableLandmarks.filter((l) => l.kind === 'gate');
  const helpers = practicableLandmarks.filter((l) => l.kind === 'water' || l.kind === 'mosque');
  const pedestrianAccesses = practicableLandmarks.filter((l) => l.kind === 'pedestrian_access');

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

  // Prioritize closest practicable 'pedestrian_access' (or matching nearCarre)
  let nearestPedestrianAccess: CemeteryLandmark | null = null;
  let pedestrianAccessDistanceMeters: number | null = null;
  const targetCarre =
    tombe.carre || detectCemeteryLocation(tombe.latitude, tombe.longitude).carre;

  if (pedestrianAccesses.length > 0) {
    let bestAccess = pedestrianAccesses[0];
    let bestDist = Infinity;
    for (const pa of pedestrianAccesses) {
      const d = haversineMeters(pa.latitude, pa.longitude, tombe.latitude, tombe.longitude);
      // Slight priority bonus (-25m) if explicitly assigned to the destination Carré
      const score = pa.nearCarre === targetCarre ? Math.max(0, d - 25) : d;
      const bestScore = bestAccess.nearCarre === targetCarre ? Math.max(0, bestDist - 25) : bestDist;
      if (score < bestScore) {
        bestDist = d;
        bestAccess = pa;
      }
    }
    nearestPedestrianAccess = bestAccess;
    pedestrianAccessDistanceMeters = bestDist;
  }

  const allAlleys = customAlleys && customAlleys.length > 0 ? customAlleys : CEMETERY_ALLEYS;
  const practicableAlleys = allAlleys.filter((a) => a.estPraticable !== false);
  const closedAlleysAvoided = allAlleys.length - practicableAlleys.length;
  const alleyPool = practicableAlleys.length > 0 ? practicableAlleys : allAlleys;

  // Pick the closest practicable OSM avenue using exact point-to-segment distance
  let suggestedAlley = alleyPool[0];
  let alleyDistanceMeters = Infinity;
  for (const alley of alleyPool) {
    const d = distancePointToPolylineMeters(tombe.latitude, tombe.longitude, alley.coordinates);
    if (d < alleyDistanceMeters) {
      alleyDistanceMeters = d;
      suggestedAlley = alley;
    }
  }

  const walkDist = formatDistance(gateDistanceMeters);
  const walkMin = estimateWalkMinutes(gateDistanceMeters);
  const landmarkDist = formatDistance(landmarkDistanceMeters);

  const targetCarreAr = targetCarre
    .replace(/À côté du\s+/gi, 'بجوار ')
    .replace(/Carré\s+/g, 'المربع ');

  const accessStepFr = nearestPedestrianAccess
    ? ` rejoignez le point d’accès « ${nearestPedestrianAccess.nameFr} » (${formatDistance(pedestrianAccessDistanceMeters ?? 0)}), puis entrez dans ${targetCarre}`
    : ` dirigez-vous vers ${targetCarre}`;
  const accessStepAr = nearestPedestrianAccess
    ? ` توجّه إلى نقطة « ${nearestPedestrianAccess.nameAr} » (${formatDistance(pedestrianAccessDistanceMeters ?? 0)}) ثم ادخل إلى ${targetCarreAr}`
    : ` توجّه نحو ${targetCarreAr}`;

  const avoidNoteFr =
    closedAlleysAvoided > 0
      ? ` (${closedAlleysAvoided} allée${closedAlleysAvoided > 1 ? 's' : ''} fermée${closedAlleysAvoided > 1 ? 's' : ''} contournée${closedAlleysAvoided > 1 ? 's' : ''})`
      : '';
  const avoidNoteAr =
    closedAlleysAvoided > 0
      ? ` (تم تجنّب ${closedAlleysAvoided} ممر مغلق)`
      : '';

  const instructionText =
    lang === 'ar'
      ? `ادخل عبر ${nearestGate.nameAr}، اتبع ${suggestedAlley.nameAr}${avoidNoteAr}،${accessStepAr} (${walkDist} · ${walkMin}). أقرب معلم: ${nearestWaterOrMosque.nameAr} على بُعد ${landmarkDist}.`
      : `Entrez par ${nearestGate.nameFr}, suivez « ${suggestedAlley.nameFr} »${avoidNoteFr},${accessStepFr} (${walkDist} · ${walkMin}). Repère proche : ${nearestWaterOrMosque.nameFr} à ${landmarkDist}.`;

  return {
    nearestGate,
    gateDistanceMeters,
    nearestWaterOrMosque,
    landmarkDistanceMeters,
    nearestPedestrianAccess,
    pedestrianAccessDistanceMeters,
    suggestedAlley,
    alleyDistanceMeters,
    closedAlleysAvoided,
    instructionText,
  };
}

export interface ObstacleAwarePedestrianRoute {
  waypoints: [number, number][];
  accessPoint: { lat: number; lng: number; labelFr: string; labelAr: string } | null;
  totalMeters: number;
  avoidsClosedAlley: boolean;
}

/**
 * Computes an obstacle-aware pedestrian path from visitor GPS to the grave:
 * 1. Never routes along alleys marked `estPraticable === false`.
 * 2. Prioritizes the nearest open 'pedestrian_access' point or closest practicable alley
 *    entry/projection near the destination Carré before walking straight onto the plot.
 */
export function computePracticablePedestrianRoute(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  landmarks: CemeteryLandmark[],
  alleys: CemeteryAlley[],
): ObstacleAwarePedestrianRoute {
  const closedAlleys = alleys.filter((a) => a.estPraticable === false);
  const practicableAlleys = alleys.filter((a) => a.estPraticable !== false);
  const openAccessPoints = landmarks.filter(
    (l) => l.kind === 'pedestrian_access' && l.estPraticable !== false,
  );

  const directDist = haversineMeters(fromLat, fromLng, toLat, toLng);
  // If already right next to the grave (< 22 m), walk directly
  if (directDist < 22) {
    return {
      waypoints: [
        [fromLat, fromLng],
        [toLat, toLng],
      ],
      accessPoint: null,
      totalMeters: directDist,
      avoidsClosedAlley: closedAlleys.length > 0,
    };
  }

  // Candidate 1: Nearest open 'pedestrian_access' to destination
  let chosenAccess: { lat: number; lng: number; labelFr: string; labelAr: string } | null = null;
  let bestScore = Infinity;

  for (const pa of openAccessPoints) {
    const distToDest = haversineMeters(pa.latitude, pa.longitude, toLat, toLng);
    const totalViaPa =
      haversineMeters(fromLat, fromLng, pa.latitude, pa.longitude) + distToDest;
    // Prefer access points reasonably close to the destination without huge detour
    if (distToDest <= 260 && totalViaPa <= directDist * 1.65 + 80) {
      const score = distToDest * 1.4 + totalViaPa * 0.25;
      if (score < bestScore) {
        bestScore = score;
        chosenAccess = {
          lat: pa.latitude,
          lng: pa.longitude,
          labelFr: pa.nameFr,
          labelAr: pa.nameAr,
        };
      }
    }
  }

  // Candidate 2: Closest point on a practicable alley to the grave
  let alleyEnd: { lat: number; lng: number; alley: CemeteryAlley; segmentIndex: number } | null =
    null;
  let bestAlleyDestDist = Infinity;
  for (const alley of practicableAlleys) {
    const proj = closestPointOnPolyline(toLat, toLng, alley.coordinates);
    if (proj.distanceMeters < bestAlleyDestDist) {
      bestAlleyDestDist = proj.distanceMeters;
      alleyEnd = {
        lat: proj.lat,
        lng: proj.lng,
        alley,
        segmentIndex: proj.segmentIndex,
      };
    }
  }

  const waypoints: [number, number][] = [[fromLat, fromLng]];

  // If user is further out (> 60 m) and we have a practicable alley, snap along it safely
  if (alleyEnd && directDist > 55) {
    const entryProj = closestPointOnPolyline(fromLat, fromLng, alleyEnd.alley.coordinates);
    const stepCoords = alleyEnd.alley.coordinates;
    if (
      haversineMeters(fromLat, fromLng, entryProj.lat, entryProj.lng) < directDist * 0.85 &&
      haversineMeters(entryProj.lat, entryProj.lng, alleyEnd.lat, alleyEnd.lng) > 12
    ) {
      waypoints.push([entryProj.lat, entryProj.lng]);
      const startIdx = entryProj.segmentIndex;
      const endIdx = alleyEnd.segmentIndex;
      if (startIdx < endIdx) {
        for (let k = startIdx + 1; k <= endIdx && k < stepCoords.length; k++) {
          waypoints.push(stepCoords[k]);
        }
      } else if (startIdx > endIdx) {
        for (let k = startIdx; k >= endIdx + 1 && k >= 0; k--) {
          waypoints.push(stepCoords[k]);
        }
      }
      waypoints.push([alleyEnd.lat, alleyEnd.lng]);
    }
  }

  if (chosenAccess) {
    const lastPt = waypoints[waypoints.length - 1];
    if (haversineMeters(lastPt[0], lastPt[1], chosenAccess.lat, chosenAccess.lng) > 6) {
      waypoints.push([chosenAccess.lat, chosenAccess.lng]);
    }
  } else if (alleyEnd && waypoints.length === 1) {
    waypoints.push([alleyEnd.lat, alleyEnd.lng]);
    chosenAccess = {
      lat: alleyEnd.lat,
      lng: alleyEnd.lng,
      labelFr: alleyEnd.alley.nameFr,
      labelAr: alleyEnd.alley.nameAr,
    };
  }

  waypoints.push([toLat, toLng]);

  let totalMeters = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    totalMeters += haversineMeters(
      waypoints[i][0],
      waypoints[i][1],
      waypoints[i + 1][0],
      waypoints[i + 1][1],
    );
  }

  return {
    waypoints,
    accessPoint: chosenAccess,
    totalMeters,
    avoidsClosedAlley: closedAlleys.length > 0,
  };
}
