import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ArrowLeft,
  Check,
  Compass,
  Crosshair,
  Download,
  ExternalLink,
  Landmark,
  Layers,
  LocateFixed,
  Moon,
  Navigation,
  Plus,
  X,
} from 'lucide-react';
import {
  CEMETERY_CENTER,
  CEMETERY_DEFAULT_ZOOM,
  CEMETERY_PERIMETER,
  CEMETERY_ZONES,
} from '../data/cemeteryZones.ts';
import {
  ORAN_MUSLIM_CEMETERIES,
  getOranCemeteryById,
  type OranCemeteryConfig,
} from '../data/oranCemeteries.ts';
import {
  CEMETERY_ALLEYS,
  CEMETERY_LANDMARKS,
  buildLandmarkGuidance,
  computePracticablePedestrianRoute,
  getShortLandmarkLabel,
} from '../data/cemeteryLandmarks.ts';
import type {
  CemeteryAlley,
  CemeteryLandmark,
  GpsPosition,
  LandmarkKind,
  MatchingZone,
  Tombe,
} from '../types.ts';
import type { DraftPin } from './QuickContributePanel.tsx';
import {
  buildGoogleMapsWalkingUrl,
  computeBearingDegrees,
  computeBearingLabel,
  computeRelativeCompassAngle,
  detectCemeteryLocation,
  estimateWalkMinutes,
  extractBaseCarreName,
  formatDistance,
  generateCarreCrescentSlots,
  generatePerimeterCrescentSlots,
  haversineMeters,
  isInsideCemeteryPerimeter,
  normalizeAngle360,
} from '../lib/geo.ts';
import { useI18n } from '../lib/i18n.tsx';
import { useCompassHeading } from '../lib/useCompassHeading.ts';
import { getBilingualDisplayParts } from '../lib/phonetic.ts';
import {
  isFullMapPreloaded,
  preloadCemeteryMapTiles,
  type TilePreloadProgress,
} from '../lib/tilePreloader.ts';
import {
  isValidLatLng,
  safeFitBounds,
  safeFlyTo,
  safePanTo,
} from '../lib/leafletSafe.ts';

interface CemeteryMapProps {
  tombes: Tombe[];
  landmarks?: CemeteryLandmark[];
  alleys?: CemeteryAlley[];
  unnamedInSpotlight?: Tombe[];
  matchingZones?: MatchingZone[];
  selectedTombe: Tombe | null;
  onSelectTombe: (tombe: Tombe) => void;
  onSelectUnnamedTombe?: (tombe: Tombe) => void;
  onZoomChange?: (zoom: number) => void;
  userPosition: GpsPosition | null;
  guidanceActive: boolean;
  guidanceError: string | null;
  onStopGuidance: () => void;
  onLocateUser: () => void;
  locatingUser: boolean;
  activeCarreFilter: string;
  onZoneClick?: (carreName: string) => void;
  onClearCarreFilter?: () => void;
  selectedCemeteryId?: string;
  onSelectCemeteryId?: (cemeteryId: string) => void;
  visibleCemeteryIds?: string[];
  // Direct-on-map contribution props
  contributeMode: boolean;
  spotlightCarre: string | null;
  draftPin: DraftPin | null;
  onStartContributeMode: (initialCarre?: string) => void;
  onCancelContributeMode: () => void;
  onSelectSpotlightCarre: (carreName: string) => void;
  onResetSpotlightCarre: () => void;
  onPlaceDraftPin: (lat: number, lng: number) => void;
  onSelectCrescentSlot: (carreName: string, lat: number, lng: number) => void;
  onUseGpsForDraft: () => void;
  onOpenMobileForm?: () => void;
}

type BaseMapLayer = 'osm' | 'satellite';

// Crisp crescent moon SVG path inside a 24x24 viewBox
const CRESCENT_PATH =
  'M15.8 14.9A6.2 6.2 0 0 1 9.1 6.2a6.4 6.4 0 1 0 8.7 8.7c-.6.1-1.3.1-2 0Z';

const tombIconCache = new Map<string, L.DivIcon>();

function createTombPinIcon(statut: Tombe['statut'], selected: boolean): L.DivIcon {
  const cacheKey = `${statut}:${selected ? '1' : '0'}`;
  const cached = tombIconCache.get(cacheKey);
  if (cached) return cached;

  const fill =
    statut === 'valide' ? '#14532D' : statut === 'non_identifiee' ? '#52525B' : '#92400E';
  const size = selected ? 38 : 28;
  const strokeWidth = selected ? 2.8 : 2.2;
  const halo = selected
    ? `<circle cx="19" cy="18" r="17" fill="${fill}" fill-opacity="0.22" />`
    : '';
  const svg = selected
    ? `<svg width="38" height="46" viewBox="0 0 38 46" fill="none" xmlns="http://www.w3.org/2000/svg">
        ${halo}
        <path d="M19 4C11.268 4 5 10.268 5 18C5 28.5 19 42 19 42C19 42 33 28.5 33 18C33 10.268 26.732 4 19 4Z" fill="${fill}" stroke="#FFFFFF" stroke-width="${strokeWidth}"/>
        <g transform="translate(8.5, 7.5) scale(0.88)">
          <path d="${CRESCENT_PATH}" fill="#FFFFFF"/>
        </g>
      </svg>`
    : `<svg width="30" height="36" viewBox="0 0 30 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M15 2.5C8.373 2.5 3 7.873 3 14.5C3 23 15 33.5 15 33.5C15 33.5 27 23 27 14.5C27 7.873 21.627 2.5 15 2.5Z" fill="${fill}" stroke="#FFFFFF" stroke-width="${strokeWidth}"/>
        <g transform="translate(6.6, 5.8) scale(0.7)">
          <path d="${CRESCENT_PATH}" fill="#FFFFFF"/>
        </g>
      </svg>`;

  const icon = L.divIcon({
    className: 'tomb-marker-icon',
    html: svg,
    iconSize: selected ? [38, 46] : [30, 36],
    iconAnchor: selected ? [19, 42] : [15, 33],
    popupAnchor: [0, -size],
  });
  tombIconCache.set(cacheKey, icon);
  return icon;
}

let cachedAvailableCrescentIcon: L.DivIcon | null = null;
function createAvailableCrescentIcon(): L.DivIcon {
  if (!cachedAvailableCrescentIcon) {
    cachedAvailableCrescentIcon = L.divIcon({
      className: 'tomb-marker-icon',
      html: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="12" cy="12" r="10.5" fill="#FFFFFF" fill-opacity="0.92" stroke="#14532D" stroke-width="1.5"/>
        <g transform="translate(3.6, 3.2) scale(0.7)">
          <path d="${CRESCENT_PATH}" fill="#14532D"/>
        </g>
      </svg>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
  }
  return cachedAvailableCrescentIcon;
}

let cachedDraftTombPinIcon: L.DivIcon | null = null;
function createDraftTombPinIcon(): L.DivIcon {
  if (!cachedDraftTombPinIcon) {
    cachedDraftTombPinIcon = L.divIcon({
      className: 'tomb-marker-icon',
      html: `<svg width="44" height="52" viewBox="0 0 44 52" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="22" cy="20" r="20" fill="#D97706" fill-opacity="0.28"/>
        <path d="M22 4C13.163 4 6 11.163 6 20C6 31.5 22 47 22 47C22 47 38 31.5 38 20C38 11.163 30.837 4 22 4Z" fill="#D97706" stroke="#FFFFFF" stroke-width="3"/>
        <g transform="translate(10.5, 8.5) scale(0.95)">
          <path d="${CRESCENT_PATH}" fill="#FFFFFF"/>
        </g>
      </svg>`,
      iconSize: [44, 52],
      iconAnchor: [22, 47],
    });
  }
  return cachedDraftTombPinIcon;
}

let cachedUserLocationIcon: L.DivIcon | null = null;
function createUserLocationIcon(): L.DivIcon {
  if (!cachedUserLocationIcon) {
    cachedUserLocationIcon = L.divIcon({
      className: 'tomb-marker-icon',
      html: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="12" cy="12" r="10" fill="#1D4ED8" fill-opacity="0.22"/>
        <circle cx="12" cy="12" r="6" fill="#1D4ED8" stroke="#FFFFFF" stroke-width="2.5"/>
      </svg>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
  }
  return cachedUserLocationIcon;
}

const landmarkIconCache = new Map<string, L.DivIcon>();

function escapePopupHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createLandmarkIcon(kind: LandmarkKind, estPraticable = true): L.DivIcon {
  const key = `${kind}:${estPraticable ? '1' : '0'}`;
  const cached = landmarkIconCache.get(key);
  if (cached) return cached;

  const config: Record<LandmarkKind, { bg: string; glyph: string }> = {
    gate: {
      bg: '#B45309',
      glyph:
        '<path d="M10 20V11a5 5 0 0 1 10 0v9M12.5 15.5h1.2" stroke="#FFF" stroke-width="2" stroke-linecap="round" fill="none"/>',
    },
    mosque: {
      bg: '#14532D',
      glyph:
        '<path d="M8 20h14M10 20v-4.8c0-2.6 2.5-4.6 5-5.7 2.5 1.1 5 3.1 5 5.7V20" stroke="#FFF" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="15" cy="7.2" r="1.2" fill="#FFF"/>',
    },
    water: {
      bg: '#0284C7',
      glyph:
        '<path d="M15 8C15 8 10.5 13.2 10.5 16.2a4.5 4.5 0 0 0 9 0C19.5 13.2 15 8 15 8Z" fill="#FFF"/>',
    },
    parking: {
      bg: '#334155',
      glyph:
        '<text x="15" y="19.5" text-anchor="middle" fill="#FFF" font-size="13" font-weight="700" font-family="system-ui,sans-serif">P</text>',
    },
    pedestrian_access: {
      bg: '#0F766E',
      glyph:
        '<text x="15" y="19.5" text-anchor="middle" fill="#FFF" font-size="13" font-weight="700" font-family="system-ui,sans-serif">A</text>',
    },
    alley: {
      bg: '#059669',
      glyph:
        '<text x="15" y="19.5" text-anchor="middle" fill="#FFF" font-size="13" font-weight="700" font-family="system-ui,sans-serif">L</text>',
    },
  };

  const base = config[kind] ?? config.gate;
  const bg = !estPraticable ? '#DC2626' : base.bg;
  const glyph = !estPraticable
    ? '<text x="15" y="19.5" text-anchor="middle" fill="#FFF" font-size="14" font-weight="800" font-family="system-ui,sans-serif">!</text>'
    : base.glyph;

  const icon = L.divIcon({
    className: 'tomb-marker-icon',
    html: `<svg width="30" height="30" viewBox="0 0 30 30" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 2px 3px rgba(0,0,0,0.32))">
      <circle cx="15" cy="15" r="12.5" fill="${bg}" stroke="#FFFFFF" stroke-width="2.2"/>
      ${glyph}
    </svg>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -14],
  });
  landmarkIconCache.set(key, icon);
  return icon;
}

let cachedClosedObstacleIcon: L.DivIcon | null = null;
function createClosedObstacleIcon(): L.DivIcon {
  if (!cachedClosedObstacleIcon) {
    cachedClosedObstacleIcon = L.divIcon({
      className: 'tomb-marker-icon',
      html: `<svg width="26" height="26" viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 2px 3px rgba(0,0,0,0.35))">
        <path d="M13 2.5L23.5 21.5H2.5L13 2.5Z" fill="#DC2626" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round"/>
        <text x="13" y="18.2" text-anchor="middle" fill="#FFFFFF" font-size="11.5" font-weight="800" font-family="system-ui,sans-serif">!</text>
      </svg>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });
  }
  return cachedClosedObstacleIcon;
}

export function CemeteryMap({
  tombes,
  landmarks = CEMETERY_LANDMARKS,
  alleys = CEMETERY_ALLEYS,
  unnamedInSpotlight = [],
  matchingZones = [],
  selectedTombe,
  onSelectTombe,
  onSelectUnnamedTombe,
  onZoomChange,
  userPosition,
  guidanceActive,
  guidanceError,
  onStopGuidance,
  onLocateUser,
  locatingUser,
  activeCarreFilter,
  onZoneClick,
  onClearCarreFilter,
  selectedCemeteryId = 'ain-el-beida',
  onSelectCemeteryId,
  visibleCemeteryIds,
  contributeMode,
  spotlightCarre,
  draftPin,
  onStartContributeMode,
  onCancelContributeMode,
  onSelectSpotlightCarre,
  onResetSpotlightCarre,
  onPlaceDraftPin,
  onSelectCrescentSlot,
  onUseGpsForDraft,
  onOpenMobileForm,
}: CemeteryMapProps) {
  const { lang, t, formatZone } = useI18n();

  const visibleCemeteries = useMemo(
    () =>
      visibleCemeteryIds
        ? ORAN_MUSLIM_CEMETERIES.filter((c) => visibleCemeteryIds.includes(c.id))
        : ORAN_MUSLIM_CEMETERIES,
    [visibleCemeteryIds],
  );

  const currentCemetery: OranCemeteryConfig = useMemo(
    () => getOranCemeteryById(selectedCemeteryId),
    [selectedCemeteryId],
  );
  const currentCenter = currentCemetery.center;
  const currentZoomLevel = currentCemetery.defaultZoom;
  const currentPerimeter = currentCemetery.perimeter;
  const currentZones = currentCemetery.zones;
  const currentLandmarks =
    selectedCemeteryId && selectedCemeteryId !== 'ain-el-beida'
      ? currentCemetery.landmarks
      : (landmarks && landmarks.length > 0 ? landmarks : currentCemetery.landmarks);
  const currentAlleys =
    selectedCemeteryId && selectedCemeteryId !== 'ain-el-beida'
      ? currentCemetery.alleys
      : (alleys && alleys.length > 0 ? alleys : currentCemetery.alleys);

  const currentPerimeterRef = useRef(currentPerimeter);
  currentPerimeterRef.current = currentPerimeter;
  const currentZonesRef = useRef(currentZones);
  currentZonesRef.current = currentZones;
  const currentCenterRef = useRef(currentCenter);
  currentCenterRef.current = currentCenter;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const osmLayerRef = useRef<L.TileLayer | null>(null);
  const satLayerRef = useRef<L.TileLayer | null>(null);
  const zonesLayerRef = useRef<L.LayerGroup | null>(null);
  const landmarksLayerRef = useRef<L.LayerGroup | null>(null);
  const crescentSlotsLayerRef = useRef<L.LayerGroup | null>(null);
  const unnamedLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const draftLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const hasFittedGuidanceRef = useRef<string | null>(null);
  const lastSizeRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pendingViewRef = useRef<
    | { type: 'fly'; center: [number, number]; zoom: number; options?: L.ZoomPanOptions }
    | { type: 'bounds'; bounds: L.LatLngBounds; options?: L.FitBoundsOptions }
    | null
  >(null);

  const contributeRef = useRef({ contributeMode, spotlightCarre, onPlaceDraftPin });
  contributeRef.current = { contributeMode, spotlightCarre, onPlaceDraftPin };
  const onZoomChangeRef = useRef(onZoomChange);
  onZoomChangeRef.current = onZoomChange;

  const [baseLayer, setBaseLayer] = useState<BaseMapLayer>('osm');
  const [nightMode, setNightMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      setNightMode(e.matches);
    };
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  const [showZones, setShowZones] = useState(true);
  const [showLandmarks, setShowLandmarks] = useState(true);
  const [currentZoom, setCurrentZoom] = useState(CEMETERY_DEFAULT_ZOOM);
  const [viewportBounds, setViewportBounds] = useState<{
    south: number;
    north: number;
    west: number;
    east: number;
  } | null>(null);
  const [boundaryNotice, setBoundaryNotice] = useState<string | null>(null);
  const boundaryTimerRef = useRef<number | null>(null);
  const [routeDistanceMeters, setRouteDistanceMeters] = useState<number | null>(null);
  const cumulativeArrowDegRef = useRef<number | null>(null);

  const compass = useCompassHeading(
    !contributeMode && guidanceActive && Boolean(selectedTombe),
    userPosition?.heading,
    userPosition?.speed,
  );

  const computedGuidanceRoute = useMemo(() => {
    if (
      !guidanceActive ||
      !selectedTombe ||
      !userPosition ||
      contributeMode ||
      !isValidLatLng(userPosition.latitude, userPosition.longitude) ||
      !isValidLatLng(selectedTombe.latitude, selectedTombe.longitude)
    ) {
      return null;
    }
    return computePracticablePedestrianRoute(
      userPosition.latitude,
      userPosition.longitude,
      selectedTombe.latitude,
      selectedTombe.longitude,
      currentLandmarks,
      currentAlleys,
    );
  }, [guidanceActive, selectedTombe, userPosition, contributeMode, currentLandmarks, currentAlleys]);

  const flashBoundaryWarning = useRef<() => void>(() => {});
  flashBoundaryWarning.current = () => {
    setBoundaryNotice(t('outsideCemeteryBlocked'));
    if (boundaryTimerRef.current !== null) {
      window.clearTimeout(boundaryTimerRef.current);
    }
    boundaryTimerRef.current = window.setTimeout(() => {
      setBoundaryNotice(null);
    }, 4500);
  };

  // Offline map preloader state
  const [offlineMapReady, setOfflineMapReady] = useState<boolean>(() => isFullMapPreloaded());
  const [preloadProgress, setPreloadProgress] = useState<TilePreloadProgress | null>(null);

  const matchingCarresKey = useMemo(
    () => matchingZones.map((z) => `${z.carre}:${z.count}`).join('|'),
    [matchingZones],
  );

  const matchingCountMap = useMemo(() => {
    const map = new Map<string, number>();
    matchingZones.forEach((z) => {
      const baseName = extractBaseCarreName(z.carre);
      map.set(baseName, (map.get(baseName) ?? 0) + z.count);
    });
    return map;
  }, [matchingZones]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: currentCenterRef.current,
      zoom: currentZoomLevel,
      maxZoom: 20,
      minZoom: 13,
      zoomControl: false,
      preferCanvas: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    // Standard OpenStreetMap plan layer (works on classic Plesk PHP hosting without Node.js)
    const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 20,
      maxNativeZoom: 19,
      attribution: '&copy; OpenStreetMap contributors · جيو مقبرة',
    });

    // Optional online-only satellite view (never bulk-preloaded)
    const sat = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 20,
        maxNativeZoom: 19,
        attribution: '&copy; Esri World Imagery',
      },
    );

    osm.addTo(map);

    osmLayerRef.current = osm;
    satLayerRef.current = sat;
    zonesLayerRef.current = L.layerGroup().addTo(map);
    landmarksLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    crescentSlotsLayerRef.current = L.layerGroup().addTo(map);
    unnamedLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    draftLayerRef.current = L.layerGroup().addTo(map);
    userLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const syncViewport = () => {
      const z = map.getZoom();
      setCurrentZoom(z);
      onZoomChangeRef.current?.(z);
      const b = map.getBounds();
      setViewportBounds({
        south: b.getSouth(),
        north: b.getNorth(),
        west: b.getWest(),
        east: b.getEast(),
      });
    };
    syncViewport();
    map.on('zoomend', syncViewport);
    map.on('moveend', syncViewport);

    // Direct map click in contribute mode: works anywhere inside the cemetery perimeter (even outside Carrés!)
    const handleMapClick = (e: L.LeafletMouseEvent) => {
      const { contributeMode: active, onPlaceDraftPin: placePin } = contributeRef.current;
      if (!active) return;

      const lat = Number(e.latlng.lat.toFixed(6));
      const lng = Number(e.latlng.lng.toFixed(6));
      if (!isInsideCemeteryPerimeter(lat, lng, currentPerimeterRef.current, currentZonesRef.current)) {
        flashBoundaryWarning.current();
        return;
      }

      setBoundaryNotice(null);
      setBaseLayer('satellite');
      if (map.getZoom() < 18) {
        safeFlyTo(map, [lat, lng], 19, { duration: 0.45 });
      }
      placePin(lat, lng);
    };
    map.on('click', handleMapClick);

    const initialSize = map.getSize();
    lastSizeRef.current = { x: initialSize.x, y: initialSize.y };

    const observer = new ResizeObserver(() => {
      const wasZero = lastSizeRef.current.x <= 0 || lastSizeRef.current.y <= 0;
      map.invalidateSize({ animate: false });
      const nextSize = map.getSize();
      lastSizeRef.current = { x: nextSize.x, y: nextSize.y };
      if (wasZero && nextSize.x > 0 && nextSize.y > 0 && pendingViewRef.current) {
        const pending = pendingViewRef.current;
        pendingViewRef.current = null;
        if (pending.type === 'fly') {
          safeFlyTo(map, pending.center, pending.zoom, pending.options);
        } else {
          safeFitBounds(map, pending.bounds, pending.options);
        }
      }
    });
    observer.observe(containerRef.current);

    return () => {
      if (boundaryTimerRef.current !== null) {
        window.clearTimeout(boundaryTimerRef.current);
      }
      map.off('zoomend', syncViewport);
      map.off('moveend', syncViewport);
      map.off('click', handleMapClick);
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Fly to selected cemetery center when switching cemetery
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!selectedTombe && !draftPin) {
      safeFlyTo(map, currentCenter, currentZoomLevel, { duration: 0.65 });
    }
  }, [selectedCemeteryId, currentCenter, currentZoomLevel, selectedTombe, draftPin]);

  // Switch between OpenStreetMap and Satellite tiles
  useEffect(() => {
    const map = mapRef.current;
    const osm = osmLayerRef.current;
    const sat = satLayerRef.current;
    if (!map || !osm || !sat) return;

    if (baseLayer === 'osm') {
      if (map.hasLayer(sat)) map.removeLayer(sat);
      if (!map.hasLayer(osm)) osm.addTo(map);
    } else {
      if (map.hasLayer(osm)) map.removeLayer(osm);
      if (!map.hasLayer(sat)) sat.addTo(map);
    }
  }, [baseLayer]);

  // Automatically switch to Satellite and deep-zoom when spotlighting a Carré in contribute mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (contributeMode && spotlightCarre) {
      setShowZones(true);
      setBaseLayer('satellite');
      const baseName = extractBaseCarreName(spotlightCarre);
      const zone = currentZones.find((z) => z.name === baseName);
      if (zone && !/^À côté du /i.test(spotlightCarre)) {
        const bounds = L.latLngBounds(zone.coordinates);
        const applied = safeFitBounds(map, bounds, { padding: [36, 36], maxZoom: 20 });
        if (!applied) {
          pendingViewRef.current = { type: 'bounds', bounds, options: { padding: [36, 36], maxZoom: 20 } };
        }
      }
    } else if (contributeMode && !spotlightCarre) {
      setShowZones(true);
      const applied = safeFlyTo(map, currentCenter, 17, { duration: 0.45 });
      if (!applied) {
        pendingViewRef.current = { type: 'fly', center: currentCenter, zoom: 17, options: { duration: 0.45 } };
      }
    }
  }, [contributeMode, spotlightCarre, currentZones, currentCenter]);

  // Auto-fit map onto all matching zones when a surname search finds concordances
  useEffect(() => {
    const map = mapRef.current;
    if (!map || contributeMode || selectedTombe || matchingZones.length === 0) return;

    const matchedPolygons = matchingZones
      .map((mz) => currentZones.find((z) => z.name === extractBaseCarreName(mz.carre)))
      .filter((z): z is NonNullable<typeof z> => Boolean(z));

    if (matchedPolygons.length === 0) return;
    setShowZones(true);

    const bounds = L.latLngBounds(matchedPolygons.flatMap((z) => z.coordinates));
    const applied = safeFitBounds(map, bounds, { padding: [56, 56], maxZoom: 18 });
    if (!applied) {
      pendingViewRef.current = { type: 'bounds', bounds, options: { padding: [56, 56], maxZoom: 18 } };
    }
  }, [matchingCarresKey, contributeMode, selectedTombe, currentZones]);

  // Render cemetery perimeter & visible Carrés with spotlight & matching-zone highlights
  useEffect(() => {
    const zonesGroup = zonesLayerRef.current;
    if (!zonesGroup) return;
    zonesGroup.clearLayers();

    // Outline current cemetery perimeter
    L.polygon(currentPerimeter, {
      color: baseLayer === 'satellite' ? '#FDE047' : '#14532D',
      weight: 2,
      opacity: contributeMode && spotlightCarre ? 0.4 : 0.9,
      fillColor: '#14532D',
      fillOpacity: baseLayer === 'satellite' ? 0.03 : 0.02,
      interactive: false,
    }).addTo(zonesGroup);

    if (!showZones && !contributeMode && matchingZones.length === 0) return;

    const isPlacingPinInSpotlight = contributeMode && Boolean(spotlightCarre);
    const spotlightBaseName = spotlightCarre ? extractBaseCarreName(spotlightCarre) : null;
    const focusedBaseName =
      activeCarreFilter !== 'all' ? extractBaseCarreName(activeCarreFilter) : 'all';

    currentZones.forEach((zone) => {
      const isSpotlighted = contributeMode && spotlightBaseName === zone.name;
      const isDimmed = isPlacingPinInSpotlight && !isSpotlighted;
      const isFocused = !contributeMode && focusedBaseName === zone.name;
      const matchCount = !contributeMode ? (matchingCountMap.get(zone.name) ?? 0) : 0;
      const isMatchingZone = matchCount > 0;

      const polygon = L.polygon(zone.coordinates, {
        color: isSpotlighted
          ? '#FDE047'
          : isMatchingZone
            ? '#14532D'
            : isFocused
              ? '#14532D'
              : baseLayer === 'satellite'
                ? '#FFFFFF'
                : zone.color,
        weight: isSpotlighted ? 3.5 : isMatchingZone ? 3.2 : isFocused ? 3 : 1.25,
        opacity: isDimmed ? 0.25 : 0.95,
        fillColor: isSpotlighted
          ? '#FDE047'
          : isMatchingZone
            ? '#16A34A'
            : zone.fillColor,
        fillOpacity: isSpotlighted
          ? 0.14
          : isDimmed
            ? 0.02
            : isMatchingZone
              ? 0.3
              : isFocused
                ? 0.22
                : baseLayer === 'satellite'
                  ? 0.1
                  : 0.05,
        interactive: !isPlacingPinInSpotlight,
      });

      const showPermanent =
        isSpotlighted ||
        (!isDimmed && (isMatchingZone || isFocused || currentZoom >= 17));

      if (showPermanent && !isSpotlighted) {
        const displayName = formatZone(zone.name);
        const labelText = isMatchingZone
          ? `${displayName} (${matchCount})`
          : currentZoom >= 18
            ? displayName
            : `C${zone.code}`;

        polygon.bindTooltip(labelText, {
          permanent: true,
          direction: 'center',
          className: isMatchingZone || isFocused ? 'cemetery-zone-tooltip' : 'cemetery-carre-label',
        });
      } else if (!isDimmed && !isSpotlighted) {
        polygon.bindTooltip(
          contributeMode
            ? `${t('addInCarre')} ${formatZone(zone.name)}`
            : `${formatZone(zone.name)} — ${formatZone(zone.sector)}`,
          {
            sticky: true,
            direction: 'top',
            className: 'cemetery-zone-tooltip',
          },
        );
      }

      if (!isPlacingPinInSpotlight) {
        polygon.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          if (contributeMode) {
            onSelectSpotlightCarre(zone.name);
          } else if (onZoneClick) {
            onZoneClick(zone.name);
          }
        });
      }

      polygon.addTo(zonesGroup);
    });
  }, [
    showZones,
    baseLayer,
    activeCarreFilter,
    onZoneClick,
    matchingCountMap,
    matchingZones.length,
    currentZoom,
    contributeMode,
    spotlightCarre,
    onSelectSpotlightCarre,
    formatZone,
    t,
    currentPerimeter,
    currentZones,
  ]);

  // Smoothly focus map on selected Carré when filtering/clicking a Carré (outside contribute mode)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || contributeMode || !activeCarreFilter || activeCarreFilter === 'all') return;
    const baseName = extractBaseCarreName(activeCarreFilter);
    const zone = currentZones.find((z) => z.name === baseName);
    if (zone) {
      const bounds = L.latLngBounds(zone.coordinates);
      const applied = safeFitBounds(map, bounds, { padding: [48, 48], maxZoom: 19 });
      if (!applied) {
        pendingViewRef.current = { type: 'bounds', bounds, options: { padding: [48, 48], maxZoom: 19 } };
      }
    }
  }, [activeCarreFilter, contributeMode, currentZones]);

  // Render searched/matched tomb markers ONLY (privacy preserved)
  useEffect(() => {
    const markersGroup = markersLayerRef.current;
    if (!markersGroup) return;
    markersGroup.clearLayers();

    tombes.forEach((tombe) => {
      if (!isValidLatLng(tombe.latitude, tombe.longitude)) return;
      const isSelected = !contributeMode && selectedTombe?.id === tombe.id;
      const inSpotlight = !contributeMode ? true : !spotlightCarre || tombe.carre === spotlightCarre;
      const marker = L.marker([tombe.latitude, tombe.longitude], {
        icon: createTombPinIcon(tombe.statut, isSelected),
        zIndexOffset: isSelected ? 1000 : 100,
        opacity: inSpotlight ? 1 : 0.3,
      });

      let tooltipHtml: string;
      if (tombe.statut === 'non_identifiee') {
        tooltipHtml = `<strong>${escapePopupHtml(t('unnamedTombTitle'))}</strong><br/><span style="color:#52525B;font-size:11px">${escapePopupHtml(formatZone(tombe.carre))}</span>`;
      } else {
        const parts = getBilingualDisplayParts(tombe);
        const pLine = parts.primaryLine;
        const pSpouse = pLine.nomConjoint
          ? ` (${pLine.lang === 'ar' ? 'زوجة' : 'épouse'} ${pLine.nomConjoint})`
          : '';
        const pText = `${pLine.prenom} ${pLine.nom}${pSpouse}`.trim();
        const sLine = parts.secondaryLine;
        const sSpouse = sLine?.nomConjoint
          ? ` (${sLine.lang === 'ar' ? 'زوجة' : 'épouse'} ${sLine.nomConjoint})`
          : '';
        const sText = sLine ? `${sLine.prenom} ${sLine.nom}${sSpouse}`.trim() : '';

        tooltipHtml = `<div style="line-height:1.35">
          <div dir="${pLine.dir}" lang="${pLine.lang}" style="font-weight:700;color:#18181B">${escapePopupHtml(pText)}</div>
          ${sText && sLine ? `<div dir="${sLine.dir}" lang="${sLine.lang}" style="font-size:11px;color:#52525B">${escapePopupHtml(sText)}</div>` : ''}
          <div style="font-size:11px;color:#14532D;font-weight:600;margin-top:2px">${escapePopupHtml(formatZone(tombe.carre))}</div>
        </div>`;
      }

      marker.bindTooltip(tooltipHtml, {
        direction: 'top',
        offset: [0, isSelected ? -38 : -28],
      });

      marker.on('click', () => {
        if (!contributeMode) {
          onSelectTombe(tombe);
        }
      });

      marker.addTo(markersGroup);
    });
  }, [tombes, selectedTombe, onSelectTombe, contributeMode, spotlightCarre, formatZone, t]);

  // Render authentic OpenStreetMap alleys (including obstacles/closed alleys) and calibrated landmarks
  useEffect(() => {
    const group = landmarksLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!showLandmarks) return;

    const activeAlleys = currentAlleys;
    activeAlleys.forEach((alley) => {
      const validCoords = alley.coordinates.filter(([lat, lng]) => isValidLatLng(lat, lng));
      if (validCoords.length < 2) return;
      const isClosed = alley.estPraticable === false;

      if (isClosed) {
        L.polyline(validCoords, {
          color: '#FFFFFF',
          weight: currentZoom >= 17 ? 6 : 4,
          opacity: 0.75,
          interactive: false,
        }).addTo(group);

        L.polyline(validCoords, {
          color: '#DC2626',
          weight: currentZoom >= 17 ? 3.4 : 2.5,
          opacity: 0.95,
          dashArray: '8 6',
          interactive: false,
        }).addTo(group);

        const midIdx = Math.floor(validCoords.length / 2);
        const [midLat, midLng] = validCoords[midIdx];
        if (isValidLatLng(midLat, midLng)) {
          const alleyTitle = lang === 'ar' ? alley.nameAr : alley.nameFr;
          L.marker([midLat, midLng], {
            icon: createClosedObstacleIcon(),
            zIndexOffset: 360,
          })
            .bindTooltip(
              `<strong>${escapePopupHtml(alleyTitle)}</strong><br/><span>${escapePopupHtml(t('closedAlleyWarning'))}</span>`,
              { direction: 'top', offset: [0, -12] },
            )
            .addTo(group);
        }
      } else {
        // Crisp navigable footpath along OSM avenues
        L.polyline(validCoords, {
          color: baseLayer === 'satellite' ? '#18181B' : '#A8A29E',
          weight: currentZoom >= 17 ? 5 : 3.4,
          opacity: baseLayer === 'satellite' ? 0.45 : 0.42,
          interactive: false,
        }).addTo(group);

        L.polyline(validCoords, {
          color: baseLayer === 'satellite' ? '#FDE68A' : '#16A34A',
          weight: currentZoom >= 17 ? 2.6 : 1.9,
          opacity: baseLayer === 'satellite' ? 0.88 : 0.7,
          dashArray: '6 5',
          interactive: false,
        }).addTo(group);
      }
    });

    const activeLandmarks = currentLandmarks;
    activeLandmarks.forEach((lm) => {
      if (!isValidLatLng(lm.latitude, lm.longitude)) return;
      const isClosed = lm.estPraticable === false;
      const marker = L.marker([lm.latitude, lm.longitude], {
        icon: createLandmarkIcon(lm.kind, !isClosed),
        zIndexOffset:
          lm.kind === 'mosque' || lm.kind === 'gate' || lm.kind === 'pedestrian_access' ? 320 : 250,
      });

      const label = lang === 'ar' ? lm.nameAr : lm.nameFr;
      const desc = lang === 'ar' ? lm.descriptionAr : lm.descriptionFr;
      const shortLabel = getShortLandmarkLabel(lm, lang);
      const showPermanentMicroLabel =
        (lm.kind !== 'water' && currentZoom >= 17) || (lm.kind === 'water' && currentZoom >= 18);

      if (showPermanentMicroLabel) {
        marker.bindTooltip(escapePopupHtml(isClosed ? `${shortLabel} (!)` : shortLabel), {
          permanent: true,
          direction: 'bottom',
          offset: [0, 14],
          className: 'cemetery-landmark-label',
        });
      } else {
        marker.bindTooltip(
          `<strong>${escapePopupHtml(label)}</strong>${
            isClosed ? `<br/><span style="color:#DC2626;font-weight:700">${escapePopupHtml(t('alleyClosedLabel'))}</span>` : ''
          }${desc ? `<br/><span style="font-size:11px">${escapePopupHtml(desc)}</span>` : ''}`,
          {
            direction: 'top',
            offset: [0, -14],
          },
        );
      }

      const gmapsUrl = buildGoogleMapsWalkingUrl(lm.latitude, lm.longitude);
      const nearLabel = formatZone(lm.nearCarre);
      const popupHtml = `
        <div style="min-width:190px;max-width:250px;font-family:system-ui,sans-serif;line-height:1.4">
          <div style="font-weight:700;font-size:13px;color:#18181B">${escapePopupHtml(label)}</div>
          ${isClosed ? `<div style="font-size:11px;color:#DC2626;font-weight:700;margin-top:3px">${escapePopupHtml(t('closedAlleyWarning'))}</div>` : ''}
          ${desc ? `<div style="font-size:11.5px;color:#52525B;margin-top:3px">${escapePopupHtml(desc)}</div>` : ''}
          <div style="font-size:11px;color:#14532D;font-weight:600;margin-top:6px">${escapePopupHtml(lang === 'ar' ? `بالقرب من: ${nearLabel}` : `À proximité : ${nearLabel}`)}</div>
          <div style="font-size:10.5px;font-family:ui-monospace,monospace;color:#71717A;margin-top:2px" dir="ltr">${lm.latitude.toFixed(6)}, ${lm.longitude.toFixed(6)}</div>
          <a href="${escapePopupHtml(gmapsUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:7px;font-size:11.5px;font-weight:600;color:#14532D;text-decoration:underline">${escapePopupHtml(lang === 'ar' ? 'فتح المسار في خرائط Google' : 'Itinéraire Google Maps')}</a>
        </div>
      `;
      marker.bindPopup(popupHtml);
      marker.addTo(group);
    });
  }, [showLandmarks, currentLandmarks, currentAlleys, baseLayer, currentZoom, lang, formatZone, t]);

  // Render unnamed graves ONLY when zoomed closely into a specific Carré in contribute mode (privacy-safe anti-duplicate helper)
  useEffect(() => {
    const group = unnamedLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!contributeMode || !spotlightCarre || currentZoom < 18 || unnamedInSpotlight.length === 0) {
      return;
    }

    unnamedInSpotlight.forEach((tombe) => {
      if (!isValidLatLng(tombe.latitude, tombe.longitude)) return;
      const marker = L.marker([tombe.latitude, tombe.longitude], {
        icon: createTombPinIcon('non_identifiee', false),
        zIndexOffset: 300,
      });

      marker.bindTooltip(
        lang === 'ar'
          ? `قبر بدون اسم (${formatZone(tombe.carre)}) · اضغط لتعريفه`
          : `Tombe sans nom existante (${tombe.carre}) · Cliquer pour l’identifier`,
        {
          direction: 'top',
          offset: [0, -28],
        },
      );

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        setBoundaryNotice(null);
        onSelectUnnamedTombe?.(tombe);
      });

      marker.addTo(group);
    });
  }, [
    contributeMode,
    spotlightCarre,
    currentZoom,
    unnamedInSpotlight,
    onSelectUnnamedTombe,
    lang,
    formatZone,
  ]);

  // Render clickable crescent grave symbols across the active Carré AND anywhere inside the cemetery perimeter when zoomed in
  useEffect(() => {
    const slotsGroup = crescentSlotsLayerRef.current;
    if (!slotsGroup) return;
    slotsGroup.clearLayers();

    const targetCarreName = contributeMode
      ? spotlightCarre
      : activeCarreFilter !== 'all'
        ? activeCarreFilter
        : null;

    const existingPoints = [
      ...tombes,
      ...(contributeMode && currentZoom >= 18 ? unnamedInSpotlight : []),
    ];

    const slots: Array<{ id: string; carre: string; lat: number; lng: number }> = [];

    if (targetCarreName && !/^À côté du /i.test(targetCarreName)) {
      const zone = currentZones.find((z) => z.name === extractBaseCarreName(targetCarreName));
      if (zone) {
        slots.push(...generateCarreCrescentSlots(zone, existingPoints));
      }
    }

    // Whenever zoomed in closely (>= 18), also display clickable crescent graves across open areas inside the cemetery perimeter (even outside delimited Carrés!)
    if (viewportBounds && (currentZoom >= 18 || (contributeMode && spotlightCarre))) {
      const perimeterSlots = generatePerimeterCrescentSlots(
        viewportBounds,
        [...existingPoints, ...slots.map((s) => ({ latitude: s.lat, longitude: s.lng }))],
        currentZoom >= 19 ? 85 : 55,
        currentPerimeter,
        currentZones,
        currentCenter,
      );
      for (const pSlot of perimeterSlots) {
        if (!targetCarreName || !pSlot.insideCarre || /^À côté du /i.test(targetCarreName)) {
          slots.push({
            id: pSlot.id,
            carre: pSlot.carre,
            lat: pSlot.lat,
            lng: pSlot.lng,
          });
        }
      }
    }

    if (slots.length === 0) return;

    const icon = createAvailableCrescentIcon();

    slots.forEach((slot) => {
      if (
        draftPin &&
        haversineMeters(slot.lat, slot.lng, draftPin.lat, draftPin.lng) < 2.5
      ) {
        return;
      }

      const slotMarker = L.marker([slot.lat, slot.lng], {
        icon,
        zIndexOffset: 50,
      });

      slotMarker.bindTooltip(
        lang === 'ar'
          ? `قبر للتعبئة (${formatZone(slot.carre)}) · اضغط للتسجيل`
          : `Tombe à renseigner (${slot.carre}) · Cliquer pour remplir`,
        {
          direction: 'top',
          offset: [0, -10],
        },
      );

      slotMarker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        setBoundaryNotice(null);
        onSelectCrescentSlot(slot.carre, slot.lat, slot.lng);
      });

      slotMarker.addTo(slotsGroup);
    });
  }, [
    contributeMode,
    spotlightCarre,
    activeCarreFilter,
    tombes,
    unnamedInSpotlight,
    draftPin,
    onSelectCrescentSlot,
    lang,
    formatZone,
    viewportBounds,
    currentZoom,
    currentPerimeter,
    currentZones,
    currentCenter,
  ]);

  // Render elevated draggable draft tomb marker in contribute mode (clamped strictly inside cemetery perimeter)
  useEffect(() => {
    const draftGroup = draftLayerRef.current;
    const map = mapRef.current;
    if (!draftGroup || !map) return;
    draftGroup.clearLayers();

    if (!contributeMode || !draftPin) return;

    if (draftPin.accuracy && draftPin.accuracy > 0) {
      L.circle([draftPin.lat, draftPin.lng], {
        radius: Math.min(draftPin.accuracy, 50),
        color: '#D97706',
        weight: 1.5,
        fillColor: '#F59E0B',
        fillOpacity: 0.16,
        interactive: false,
      }).addTo(draftGroup);
    }

    if (!isValidLatLng(draftPin.lat, draftPin.lng)) return;

    const marker = L.marker([draftPin.lat, draftPin.lng], {
      draggable: true,
      icon: createDraftTombPinIcon(),
      zIndexOffset: 2000,
    });

    marker.bindTooltip(
      lang === 'ar' ? 'قبر جديد (قابل للسحب)' : 'Nouvelle tombe (déplaçable)',
      {
        permanent: true,
        direction: 'top',
        offset: [0, -46],
        className: 'cemetery-zone-tooltip',
      },
    );

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      const nextLat = Number(pos.lat.toFixed(6));
      const nextLng = Number(pos.lng.toFixed(6));
      if (!isInsideCemeteryPerimeter(nextLat, nextLng, currentPerimeterRef.current, currentZonesRef.current)) {
        marker.setLatLng([draftPin.lat, draftPin.lng]);
        flashBoundaryWarning.current();
        return;
      }
      setBoundaryNotice(null);
      onPlaceDraftPin(nextLat, nextLng);
    });

    marker.addTo(draftGroup);
    safePanTo(map, [draftPin.lat, draftPin.lng], { animate: true });
  }, [contributeMode, draftPin, onPlaceDraftPin, lang]);

  // Fly to selected tomb when selection changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedTombe || contributeMode) return;
    if (!isValidLatLng(selectedTombe.latitude, selectedTombe.longitude)) return;
    const applied = safeFlyTo(map, [selectedTombe.latitude, selectedTombe.longitude], 19, {
      duration: 0.65,
    });
    if (!applied) {
      pendingViewRef.current = {
        type: 'fly',
        center: [selectedTombe.latitude, selectedTombe.longitude],
        zoom: 19,
        options: { duration: 0.65 },
      };
    }
  }, [selectedTombe?.id, contributeMode]);

  // Render live user GPS marker and accuracy ring
  useEffect(() => {
    const userGroup = userLayerRef.current;
    if (!userGroup) return;
    userGroup.clearLayers();

    if (!userPosition || !isValidLatLng(userPosition.latitude, userPosition.longitude)) return;

    L.circle([userPosition.latitude, userPosition.longitude], {
      radius: Math.min(Math.max(userPosition.accuracy, 3), 120),
      color: '#1D4ED8',
      weight: 1.5,
      fillColor: '#3B82F6',
      fillOpacity: 0.14,
    }).addTo(userGroup);

    L.marker([userPosition.latitude, userPosition.longitude], {
      icon: createUserLocationIcon(),
      zIndexOffset: 1500,
    })
      .bindTooltip(
        lang === 'ar'
          ? `موقعك (±${Math.round(userPosition.accuracy)} م)`
          : `Votre position (±${Math.round(userPosition.accuracy)} m)`,
        {
          direction: 'top',
          offset: [0, -10],
        },
      )
      .addTo(userGroup);
  }, [userPosition, lang]);

  // Draw live practicable pedestrian guidance route avoiding closed alleys & prioritizing pedestrian access
  useEffect(() => {
    const routeGroup = routeLayerRef.current;
    const map = mapRef.current;
    if (!routeGroup || !map) return;
    routeGroup.clearLayers();

    if (!computedGuidanceRoute || !selectedTombe || !userPosition) {
      setRouteDistanceMeters(null);
      hasFittedGuidanceRef.current = null;
      return;
    }

    const computedRoute = computedGuidanceRoute;
    const safeWaypoints = computedRoute.waypoints.filter(([lat, lng]) => isValidLatLng(lat, lng));
    setRouteDistanceMeters(computedRoute.totalMeters);

    if (safeWaypoints.length >= 2) {
      L.polyline(safeWaypoints, {
        color: '#14532D',
        weight: 4.5,
        dashArray: '8 6',
        opacity: 0.92,
      }).addTo(routeGroup);
    }

    if (
      computedRoute.accessPoint &&
      isValidLatLng(computedRoute.accessPoint.lat, computedRoute.accessPoint.lng)
    ) {
      const ap = computedRoute.accessPoint;
      const apName = lang === 'ar' ? ap.labelAr : ap.labelFr;
      L.circleMarker([ap.lat, ap.lng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: '#0F766E',
        fillOpacity: 0.95,
      })
        .bindTooltip(
          `<strong>${escapePopupHtml(t('guidancePriorityAccess'))}</strong><br/>${escapePopupHtml(apName)}`,
          { direction: 'top', offset: [0, -10] },
        )
        .addTo(routeGroup);
    }

    const guidanceKey = `${selectedTombe.id}`;
    if (hasFittedGuidanceRef.current !== guidanceKey) {
      hasFittedGuidanceRef.current = guidanceKey;
      const bounds = L.latLngBounds(
        [userPosition.latitude, userPosition.longitude],
        [selectedTombe.latitude, selectedTombe.longitude],
      );
      safeFitBounds(map, bounds, { padding: [64, 64], maxZoom: 19 });
    }

    const straightDist = haversineMeters(
      userPosition.latitude,
      userPosition.longitude,
      selectedTombe.latitude,
      selectedTombe.longitude,
    );

    // Only query external street OSRM when visitor is outside (> 400m away), then hand off to internal obstacle-free path
    if (straightDist > 400 && straightDist < 50000 && navigator.onLine) {
      const controller = new AbortController();
      const targetLat = computedRoute.accessPoint?.lat ?? selectedTombe.latitude;
      const targetLng = computedRoute.accessPoint?.lng ?? selectedTombe.longitude;
      const url = `https://router.project-osrm.org/route/v1/foot/${userPosition.longitude},${userPosition.latitude};${targetLng},${targetLat}?overview=full&geometries=geojson`;
      fetch(url, { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          const route = data?.routes?.[0];
          const coords: [number, number][] | undefined = route?.geometry?.coordinates;
          if (!coords || coords.length < 2) return;
          const latLngs: [number, number][] = coords
            .map(([lng, lat]) => [lat, lng] as [number, number])
            .filter(([lat, lng]) => isValidLatLng(lat, lng));
          if (latLngs.length < 2) return;
          routeGroup.clearLayers();
          L.polyline(latLngs, {
            color: '#14532D',
            weight: 5,
            opacity: 0.92,
          }).addTo(routeGroup);
          const lastPoint = latLngs[latLngs.length - 1];
          const internalLeg: [number, number][] = [
            lastPoint,
            ...(computedRoute.accessPoint &&
            isValidLatLng(computedRoute.accessPoint.lat, computedRoute.accessPoint.lng)
              ? ([[computedRoute.accessPoint.lat, computedRoute.accessPoint.lng]] as [number, number][])
              : []),
            [selectedTombe.latitude, selectedTombe.longitude],
          ];
          L.polyline(internalLeg, {
            color: '#14532D',
            weight: 4,
            dashArray: '6 6',
            opacity: 0.9,
          }).addTo(routeGroup);
          if (typeof route.distance === 'number') {
            setRouteDistanceMeters(route.distance);
          }
        })
        .catch(() => {
          // Keep clean obstacle-aware internal footpath guide when offline or unreachable
        });

      return () => controller.abort();
    }
  }, [computedGuidanceRoute, selectedTombe, userPosition, lang, t]);

  const handleRecenter = () => {
    safeFlyTo(mapRef.current, currentCenter, currentZoomLevel, { duration: 0.5 });
  };

  const handlePreloadOfflineTiles = async () => {
    if (preloadProgress && !preloadProgress.completed) return;
    // Policy-compliant: only preload our own self-hosted /api/tiles SVG tiles (never bulk-download third-party imagery)
    const result = await preloadCemeteryMapTiles({
      zoomLevels: [15, 16, 17, 18],
      includeSatellite: false,
      markFullDone: true,
      onProgress: (p) => setPreloadProgress(p),
    });
    if (result.completed) {
      setOfflineMapReady(true);
    }
  };

  const compassGuidance = useMemo(() => {
    if (
      !guidanceActive ||
      contributeMode ||
      !userPosition ||
      !selectedTombe ||
      !isValidLatLng(userPosition.latitude, userPosition.longitude) ||
      !isValidLatLng(selectedTombe.latitude, selectedTombe.longitude)
    ) {
      cumulativeArrowDegRef.current = null;
      return null;
    }

    const ap = computedGuidanceRoute?.accessPoint ?? null;
    const useAccessTarget =
      ap !== null &&
      isValidLatLng(ap.lat, ap.lng) &&
      haversineMeters(userPosition.latitude, userPosition.longitude, ap.lat, ap.lng) > 12;

    const targetLat = useAccessTarget ? ap!.lat : selectedTombe.latitude;
    const targetLng = useAccessTarget ? ap!.lng : selectedTombe.longitude;

    const bearingDeg = computeBearingDegrees(
      userPosition.latitude,
      userPosition.longitude,
      targetLat,
      targetLng,
    );
    const bearingLabel = computeBearingLabel(
      userPosition.latitude,
      userPosition.longitude,
      targetLat,
      targetLng,
    );

    const rawAngle =
      compass.headingDeg !== null
        ? computeRelativeCompassAngle(bearingDeg, compass.headingDeg)
        : bearingDeg;

    const prevCum = cumulativeArrowDegRef.current;
    let smoothAngle = rawAngle;
    if (prevCum !== null) {
      const currentMod = normalizeAngle360(prevCum);
      const shortestDelta = ((rawAngle - currentMod + 540) % 360) - 180;
      smoothAngle = prevCum + shortestDelta;
    }
    cumulativeArrowDegRef.current = smoothAngle;

    return {
      bearingDeg: Math.round(bearingDeg),
      bearingLabel,
      arrowAngleDeg: smoothAngle,
      isAccessTarget: useAccessTarget,
      accessLabel: useAccessTarget ? (lang === 'ar' ? ap!.labelAr : ap!.labelFr) : '',
    };
  }, [guidanceActive, contributeMode, userPosition, selectedTombe, computedGuidanceRoute, compass.headingDeg, lang]);

  const detectedUserZone = userPosition
    ? detectCemeteryLocation(userPosition.latitude, userPosition.longitude, currentZones, currentPerimeter, currentCenter)
    : null;

  const activeCarreZone = useMemo(
    () =>
      !contributeMode && activeCarreFilter !== 'all'
        ? currentZones.find((z) => z.name === extractBaseCarreName(activeCarreFilter)) ?? null
        : null,
    [contributeMode, activeCarreFilter, currentZones],
  );

  const activeCarreMatchCount = useMemo(
    () => (activeCarreZone ? (matchingCountMap.get(activeCarreZone.name) ?? 0) : 0),
    [activeCarreZone, matchingCountMap],
  );

  const isPreloadingNow = Boolean(preloadProgress && !preloadProgress.completed);
  const preloadPercent =
    preloadProgress && preloadProgress.total > 0
      ? Math.round((preloadProgress.loaded / preloadProgress.total) * 100)
      : 0;

  return (
    <div
      className={`relative w-full h-full min-h-[420px] bg-[#E8E6DF] ${
        contributeMode && spotlightCarre ? 'cursor-crosshair' : ''
      } ${nightMode ? 'cemetery-night-mode' : ''}`}
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* Top-right Map Controls */}
      <div className="absolute top-3 end-3 z-[400] flex flex-col items-end gap-2">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() =>
              contributeMode ? onCancelContributeMode() : onStartContributeMode()
            }
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border shadow-md transition-colors min-h-[40px] whitespace-nowrap cursor-pointer ${
              contributeMode
                ? 'bg-[#18181B] text-white border-[#18181B]'
                : 'bg-[#14532D] hover:bg-[#166534] text-white border-[#14532D]'
            }`}
          >
            {contributeMode ? (
              <>
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('quitAdd')}</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('addOnMapBtn')}</span>
              </>
            )}
          </button>

          <div
            role="group"
            aria-label={t('mapTab')}
            className="flex items-center p-1 bg-white border border-[#D4D0C5] rounded-xl shadow-md"
          >
            <button
              type="button"
              onClick={() => setBaseLayer('osm')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[34px] cursor-pointer ${
                baseLayer === 'osm'
                  ? 'bg-[#14532D] text-white'
                  : 'text-[#27272A] hover:bg-[#F4F3EE]'
              }`}
            >
              {t('plan')}
            </button>
            <button
              type="button"
              onClick={() => setBaseLayer('satellite')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[34px] cursor-pointer ${
                baseLayer === 'satellite'
                  ? 'bg-[#14532D] text-white'
                  : 'text-[#27272A] hover:bg-[#F4F3EE]'
              }`}
            >
              {t('satellite')}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {/* On-demand Offline Map Tile Preloader Button */}
          <button
            type="button"
            onClick={handlePreloadOfflineTiles}
            disabled={isPreloadingNow}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border shadow-md transition-colors min-h-[40px] whitespace-nowrap cursor-pointer disabled:opacity-80 ${
              offlineMapReady && !isPreloadingNow
                ? 'bg-[#14532D]/10 text-[#14532D] border-[#14532D]/40 bg-white'
                : 'bg-white text-[#27272A] hover:text-[#14532D] border-[#D4D0C5]'
            }`}
            title={offlineMapReady ? t('offlineMapReady') : t('offlineMapBtn')}
          >
            {offlineMapReady && !isPreloadingNow ? (
              <Check className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
            ) : (
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span className="tabular-nums">
              {isPreloadingNow
                ? `${t('offlineMapLoading')} ${preloadPercent}%`
                : offlineMapReady
                  ? t('offlineMapReady')
                  : t('offlineMapBtn')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowLandmarks((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border shadow-md transition-colors min-h-[40px] whitespace-nowrap cursor-pointer ${
              showLandmarks
                ? 'bg-white text-[#14532D] border-[#14532D]/40'
                : 'bg-white text-[#52525B] border-[#D4D0C5]'
            }`}
          >
            <Landmark className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('landmarksBtn')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowZones((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border shadow-md transition-colors min-h-[40px] whitespace-nowrap cursor-pointer ${
              showZones
                ? 'bg-white text-[#14532D] border-[#14532D]/40'
                : 'bg-white text-[#52525B] border-[#D4D0C5]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('carres')}</span>
          </button>

          <button
            type="button"
            onClick={() => setNightMode((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border shadow-md transition-colors min-h-[40px] whitespace-nowrap cursor-pointer ${
              nightMode
                ? 'bg-[#18181B] text-[#FDE047] border-[#3F3F46]'
                : 'bg-white text-[#52525B] border-[#D4D0C5] hover:text-[#18181B]'
            }`}
            title={nightMode ? t('nightModeOn') : t('nightModeBtn')}
            aria-label={nightMode ? t('nightModeOn') : t('nightModeBtn')}
          >
            <Moon className={`w-3.5 h-3.5 ${nightMode ? 'text-[#FDE047]' : ''}`} aria-hidden="true" />
            <span className="hidden md:inline">{t('nightModeBtn')}</span>
          </button>

          <button
            type="button"
            onClick={handleRecenter}
            className="inline-flex items-center justify-center w-10 h-10 bg-white text-[#18181B] hover:text-[#14532D] border border-[#D4D0C5] rounded-xl shadow-md transition-colors cursor-pointer"
            title={t('recenterTitle')}
            aria-label={t('recenterTitle')}
          >
            <Crosshair className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onLocateUser}
            disabled={locatingUser}
            className="inline-flex items-center justify-center w-10 h-10 bg-white text-[#18181B] hover:text-[#14532D] border border-[#D4D0C5] rounded-xl shadow-md transition-colors disabled:opacity-60 cursor-pointer"
            title={t('locateMeTitle')}
            aria-label={t('locateMeTitle')}
          >
            <LocateFixed className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Boundary Restriction Warning Banner (when user clicks or drags outside cemetery perimeter) */}
      {boundaryNotice && (
        <div
          role="alert"
          className="absolute bottom-14 sm:bottom-16 left-1/2 -translate-x-1/2 z-[450] max-w-md w-[calc(100%-1.5rem)] bg-[#FEF2F2] border-2 border-[#DC2626]/50 text-[#991B1B] rounded-xl shadow-lg px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-2"
        >
          <span>{boundaryNotice}</span>
          <button
            type="button"
            onClick={() => setBoundaryNotice(null)}
            className="p-1 text-[#991B1B] hover:bg-[#FEE2E2] rounded-md cursor-pointer shrink-0"
            aria-label={t('close')}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Top-start Direct-on-Map Contribution Guided Overlay */}
      {contributeMode && (
        <div className="absolute top-3 start-3 end-3 sm:end-auto sm:max-w-sm z-[400] bg-white border-2 border-[#14532D] rounded-xl shadow-xl p-3.5 space-y-2.5">
          {!spotlightCarre ? (
            <>
              <p className="text-xs font-semibold text-[#14532D]">{t('step1MapTitle')}</p>
              <p className="text-xs text-[#27272A] leading-relaxed">{t('step1MapBody')}</p>
            </>
          ) : !draftPin ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#14532D]">
                  {t('step2MapTitle')} · {formatZone(spotlightCarre)}
                </p>
                <button
                  type="button"
                  onClick={onResetSpotlightCarre}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#52525B] hover:text-[#18181B] cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                  <span>{t('otherCarre')}</span>
                </button>
              </div>
              <p className="text-xs text-[#27272A] leading-relaxed">{t('step2MapBody')}</p>
              {currentZoom >= 18 && unnamedInSpotlight.length > 0 && (
                <p className="text-[11px] font-medium text-[#3F3F46] bg-[#F4F3EE] border border-[#D4D0C5] rounded-lg px-2.5 py-1.5 leading-snug">
                  {t('unnamedInCarreBanner')} ({unnamedInSpotlight.length})
                </p>
              )}
              <button
                type="button"
                onClick={onUseGpsForDraft}
                disabled={locatingUser}
                className="w-full min-h-[38px] px-3 py-1.5 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('placeAtMyGps')}</span>
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#14532D]">
                  {t('step3MapTitle')} ({formatZone(spotlightCarre)})
                </p>
                <button
                  type="button"
                  onClick={onResetSpotlightCarre}
                  className="text-[11px] font-semibold text-[#52525B] hover:text-[#18181B] underline cursor-pointer"
                >
                  {t('otherCarre')}
                </button>
              </div>
              <p className="text-xs text-[#27272A]">{t('step3MapBody')}</p>
              {onOpenMobileForm && (
                <button
                  type="button"
                  onClick={onOpenMobileForm}
                  className="lg:hidden w-full min-h-[40px] px-3 py-2 bg-[#14532D] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  {t('openMobileForm')}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Cemetery Selector pill when in normal overview */}
      {!contributeMode && !guidanceActive && !activeCarreZone && onSelectCemeteryId && visibleCemeteries.length > 0 && (
        <div className="absolute top-3 start-3 z-[400] max-w-[270px] sm:max-w-xs">
          <div className="bg-white/95 backdrop-blur-sm border border-[#14532D]/35 rounded-xl shadow-md p-1.5 flex items-center gap-2">
            <span className="text-[#14532D] text-xs font-semibold px-2 shrink-0">
              {lang === 'ar' ? 'المقبرة' : 'Cimetière'}
            </span>
            <select
              value={
                visibleCemeteries.some((c) => c.id === selectedCemeteryId)
                  ? selectedCemeteryId
                  : (visibleCemeteries[0]?.id ?? '')
              }
              onChange={(e) => onSelectCemeteryId(e.target.value)}
              className="bg-[#F8F9FA] text-xs font-bold text-[#18181B] border border-[#E5E7EB] rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#14532D] cursor-pointer truncate w-full"
              aria-label={lang === 'ar' ? 'اختر المقبرة' : 'Choisir le cimetière'}
            >
              {visibleCemeteries.map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'ar' ? `${c.nomAr} (${c.communeAr})` : `${c.nomFr} (${c.communeFr})`}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Quick Spotlight Card when user clicks a Carré during normal browsing */}
      {!contributeMode && !guidanceActive && activeCarreZone && (
        <div className="absolute top-3 start-3 end-3 sm:end-auto sm:max-w-sm z-[400] bg-white border border-[#14532D]/40 rounded-xl shadow-lg p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#14532D]">
                {formatZone(activeCarreZone.sector)}
              </p>
              <p className="text-sm font-semibold text-[#18181B]">
                {formatZone(activeCarreZone.name)}
                {activeCarreMatchCount > 0 && (
                  <span className="font-normal text-[#14532D] tabular-nums">
                    {' '}
                    · {activeCarreMatchCount}{' '}
                    {activeCarreMatchCount > 1
                      ? t('resultsFoundPlural')
                      : t('resultsFoundSingle')}
                  </span>
                )}
              </p>
            </div>
            {onClearCarreFilter && (
              <button
                type="button"
                onClick={onClearCarreFilter}
                className="p-1 text-[#52525B] hover:text-[#18181B] rounded-lg cursor-pointer"
                aria-label={t('close')}
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <p className="text-[11px] text-[#52525B] leading-relaxed">{t('carreCrescentHint')}</p>

          <button
            type="button"
            onClick={() => onStartContributeMode(activeCarreZone.name)}
            className="w-full min-h-[40px] px-3.5 py-2 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {t('addInCarre')} {formatZone(activeCarreZone.name)}
            </span>
          </button>
        </div>
      )}

      {/* Active Pedestrian Guidance Banner */}
      {!contributeMode && guidanceActive && selectedTombe && (
        <div className="absolute top-3 start-3 end-3 sm:end-auto sm:max-w-md z-[400] bg-white border border-[#14532D] rounded-xl shadow-lg p-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#14532D]">
                <Navigation className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t('guidanceActiveTitle')}</span>
              </div>
              {(() => {
                const selectedParts = getBilingualDisplayParts(selectedTombe);
                return (
                  <>
                    <p
                      dir={selectedParts.primaryLine.dir}
                      lang={selectedParts.primaryLine.lang}
                      className="text-sm font-semibold text-[#18181B] truncate mt-0.5"
                    >
                      {selectedParts.primaryLine.prenom} {selectedParts.primaryLine.nom} ·{' '}
                      {formatZone(selectedTombe.carre)}
                    </p>
                    {selectedParts.secondaryLine && (
                      <p
                        dir={selectedParts.secondaryLine.dir}
                        lang={selectedParts.secondaryLine.lang}
                        className="text-[11px] font-medium text-[#52525B] truncate"
                      >
                        {selectedParts.secondaryLine.prenom} {selectedParts.secondaryLine.nom}
                      </p>
                    )}
                  </>
                );
              })()}
            </div>
            <button
              type="button"
              onClick={onStopGuidance}
              className="p-1.5 text-[#52525B] hover:text-[#18181B] rounded-lg hover:bg-[#F4F3EE] min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer"
              aria-label={t('stopGuidanceBtn')}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {guidanceError ? (
            <p className="text-xs text-[#991B1B] mt-2 leading-relaxed">{guidanceError}</p>
          ) : userPosition && routeDistanceMeters !== null && compassGuidance ? (
            <div className="mt-2.5 pt-2.5 border-t border-[#E4E2DC] space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="relative w-12 h-12 rounded-full bg-[#14532D]/10 border-2 border-[#14532D]/35 flex items-center justify-center shrink-0"
                    aria-label={`${compassGuidance.bearingLabel} (${compassGuidance.bearingDeg}°)`}
                  >
                    <svg
                      viewBox="0 0 36 36"
                      className="w-7 h-7 text-[#14532D] transition-transform duration-150 ease-out"
                      style={{ transform: `rotate(${compassGuidance.arrowAngleDeg}deg)` }}
                      aria-hidden="true"
                    >
                      <path
                        d="M18 4L27 29L18 23.5L9 29L18 4Z"
                        fill="currentColor"
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-semibold text-[#18181B] tabular-nums">
                      <span>{formatDistance(routeDistanceMeters)}</span>
                      <span className="text-[#A1A1AA]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[#52525B] font-medium">
                        {estimateWalkMinutes(routeDistanceMeters)}
                      </span>
                      <span className="text-[#A1A1AA]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[#52525B] font-medium">
                        {compassGuidance.bearingLabel}
                      </span>
                    </div>

                    <p className="text-[11px] font-medium text-[#14532D] truncate">
                      {compassGuidance.isAccessTarget
                        ? `${t('compassTargetAccess')} ${compassGuidance.accessLabel}`
                        : t('compassTargetGrave')}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          compass.source === 'magnetic'
                            ? 'bg-[#14532D]/12 text-[#14532D]'
                            : compass.source === 'gps'
                              ? 'bg-[#1D4ED8]/12 text-[#1D4ED8]'
                              : 'bg-[#EFECE6] text-[#52525B]'
                        }`}
                      >
                        <Compass className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>
                          {compass.source === 'magnetic'
                            ? t('compassSourceMagnetic')
                            : compass.source === 'gps'
                              ? t('compassSourceGps')
                              : t('compassSourceBearing')}
                        </span>
                      </span>

                      <span className="text-[11px] text-[#52525B] font-mono tabular-nums">
                        GPS ±{Math.round(userPosition.accuracy)} m
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {compass.needsIosPermission && (
                <button
                  type="button"
                  onClick={() => {
                    void compass.requestPermission();
                  }}
                  className="w-full min-h-[38px] px-3 py-1.5 bg-[#14532D]/10 hover:bg-[#14532D]/15 border border-[#14532D]/30 text-[#14532D] text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('enableCompassBtn')}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="mt-2 space-y-2">
              <p className="text-xs text-[#52525B]">{t('acquiringGps')}</p>
              {compass.needsIosPermission && (
                <button
                  type="button"
                  onClick={() => {
                    void compass.requestPermission();
                  }}
                  className="w-full min-h-[38px] px-3 py-1.5 bg-[#14532D]/10 hover:bg-[#14532D]/15 border border-[#14532D]/30 text-[#14532D] text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('enableCompassBtn')}</span>
                </button>
              )}
            </div>
          )}

          <p className="mt-2 pt-2 border-t border-[#EFECE6] text-[11px] text-[#27272A] leading-relaxed">
            {buildLandmarkGuidance(selectedTombe, lang, landmarks, alleys).instructionText}
          </p>

          <div className="mt-2.5 flex items-center gap-2">
            <a
              href={buildGoogleMapsWalkingUrl(selectedTombe.latitude, selectedTombe.longitude)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('openInGoogleMaps')}</span>
            </a>
          </div>
        </div>
      )}

      {/* Live GPS Zone Detection Banner */}
      {!contributeMode && !guidanceActive && !activeCarreZone && userPosition && detectedUserZone && (
        <div className="absolute top-3 start-3 end-3 sm:end-auto sm:max-w-md z-[400] bg-white border border-[#D4D0C5] rounded-xl shadow-lg p-3.5 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#14532D]">
                {detectedUserZone.insideCemetery
                  ? t('insideCemeteryBanner')
                  : `${t('outsideCemeteryPrefix')} ${formatDistance(detectedUserZone.distanceToCemeteryMeters)}`}
              </p>
              <p className="text-sm font-semibold text-[#18181B] mt-0.5">
                {detectedUserZone.insideCemetery
                  ? `${formatZone(detectedUserZone.carre)} · ${formatZone(detectedUserZone.regionCarre)}`
                  : `${t('closestCarre')} ${formatZone(detectedUserZone.carre)}`}
              </p>
            </div>
            <span className="text-[11px] font-mono text-[#52525B] tabular-nums shrink-0">
              ±{Math.round(userPosition.accuracy)} m
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {onZoneClick && (
              <button
                type="button"
                onClick={() => onZoneClick(detectedUserZone.carre)}
                className="px-3 py-1.5 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                {t('seeCarre')} {formatZone(detectedUserZone.carre)}
              </button>
            )}
            <button
              type="button"
              onClick={() => onStartContributeMode(detectedUserZone.carre)}
              className="px-3 py-1.5 bg-[#F4F3EE] hover:bg-[#E4E2DC] text-[#18181B] text-xs font-semibold rounded-lg cursor-pointer"
            >
              {t('addHere')}
            </button>
          </div>
        </div>
      )}

      {/* Subtle Map Legend (bottom-start) */}
      <div className="hidden sm:flex items-center gap-3 absolute bottom-3 start-3 z-[400] bg-white/95 border border-[#D4D0C5] rounded-lg px-3 py-1.5 text-xs text-[#27272A] shadow-sm">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span
            className="w-3.5 h-3.5 rounded-sm bg-[#16A34A]/30 border-2 border-[#14532D]"
            aria-hidden="true"
          />
          {t('legendMatchZone')}
        </span>
        <span className="text-[#D4D0C5]" aria-hidden="true">
          |
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium">
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="11" fill="#14532D" />
            <g transform="translate(3.6, 3.2) scale(0.7)">
              <path d={CRESCENT_PATH} fill="#FFFFFF" />
            </g>
          </svg>
          {t('legendIdentified')}
        </span>
        <span className="text-[#D4D0C5]" aria-hidden="true">
          |
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium">
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="10" fill="#FFFFFF" stroke="#14532D" strokeWidth="2" />
            <g transform="translate(3.6, 3.2) scale(0.7)">
              <path d={CRESCENT_PATH} fill="#14532D" />
            </g>
          </svg>
          {t('legendSlot')}
        </span>
      </div>
    </div>
  );
}
