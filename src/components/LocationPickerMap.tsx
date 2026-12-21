import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair } from 'lucide-react';
import {
  CEMETERY_CENTER,
  CEMETERY_PERIMETER,
  CEMETERY_ZONES,
  type CemeteryZone,
} from '../data/cemeteryZones.ts';
import { isInsideCemeteryPerimeter } from '../lib/geo.ts';
import { useI18n } from '../lib/i18n.tsx';
import { isValidLatLng, safeFlyTo, safePanTo } from '../lib/leafletSafe.ts';

interface LocationPickerMapProps {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  onChange: (lat: number, lng: number) => void;
  cemeteryCenter?: [number, number];
  cemeteryPerimeter?: [number, number][];
  cemeteryZones?: CemeteryZone[];
  cemeteryLabel?: string;
}

const CRESCENT_PATH =
  'M15.8 14.9A6.2 6.2 0 0 1 9.1 6.2a6.4 6.4 0 1 0 8.7 8.7c-.6.1-1.3.1-2 0Z';

function createPickerIcon(): L.DivIcon {
  return L.divIcon({
    className: 'tomb-marker-icon',
    html: `<svg width="38" height="46" viewBox="0 0 38 46" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="19" cy="18" r="17" fill="#14532D" fill-opacity="0.22"/>
      <path d="M19 4C11.268 4 5 10.268 5 18C5 28.5 19 42 19 42C19 42 33 28.5 33 18C33 10.268 26.732 4 19 4Z" fill="#14532D" stroke="#FFFFFF" stroke-width="2.6"/>
      <g transform="translate(8.5, 7.5) scale(0.88)">
        <path d="${CRESCENT_PATH}" fill="#FFFFFF"/>
      </g>
    </svg>`,
    iconSize: [38, 46],
    iconAnchor: [19, 42],
  });
}

export function LocationPickerMap({
  latitude,
  longitude,
  accuracyMeters,
  onChange,
  cemeteryCenter = CEMETERY_CENTER,
  cemeteryPerimeter = CEMETERY_PERIMETER,
  cemeteryZones = CEMETERY_ZONES,
  cemeteryLabel = "Cimetière d'Aïn El Beïda",
}: LocationPickerMapProps) {
  const { lang, t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const osmLayerRef = useRef<L.TileLayer | null>(null);
  const satLayerRef = useRef<L.TileLayer | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const centerRef = useRef(cemeteryCenter);
  centerRef.current = cemeteryCenter;
  const perimeterRef = useRef(cemeteryPerimeter);
  perimeterRef.current = cemeteryPerimeter;
  const zonesRef = useRef(cemeteryZones);
  zonesRef.current = cemeteryZones;

  const lastValidCoordsRef = useRef<[number, number]>([latitude, longitude]);

  const perimeterLayerRef = useRef<L.LayerGroup | null>(null);
  const zonesLayerRef = useRef<L.LayerGroup | null>(null);
  const [baseLayer, setBaseLayer] = useState<'satellite' | 'osm'>('satellite');
  const [currentZoom, setCurrentZoom] = useState(17);
  const [outsideWarning, setOutsideWarning] = useState(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCoords: [number, number] = isValidLatLng(latitude, longitude)
      ? [latitude, longitude]
      : centerRef.current;

    const map = L.map(containerRef.current, {
      center: initialCoords,
      zoom: 17,
      maxZoom: 20,
      minZoom: 13,
      zoomControl: false,
      preferCanvas: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 20,
      maxNativeZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    });

    const sat = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 20,
        maxNativeZoom: 19,
        attribution: '&copy; Esri World Imagery',
      },
    );

    sat.addTo(map);

    perimeterLayerRef.current = L.layerGroup().addTo(map);
    zonesLayerRef.current = L.layerGroup().addTo(map);

    const marker = L.marker(initialCoords, {
      draggable: true,
      icon: createPickerIcon(),
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      const nextLat = Number(pos.lat.toFixed(6));
      const nextLng = Number(pos.lng.toFixed(6));
      if (!isInsideCemeteryPerimeter(nextLat, nextLng, perimeterRef.current, zonesRef.current)) {
        marker.setLatLng(lastValidCoordsRef.current);
        setOutsideWarning(true);
        return;
      }
      lastValidCoordsRef.current = [nextLat, nextLng];
      setOutsideWarning(false);
      onChangeRef.current(nextLat, nextLng);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      const nextLat = Number(e.latlng.lat.toFixed(6));
      const nextLng = Number(e.latlng.lng.toFixed(6));
      if (!isInsideCemeteryPerimeter(nextLat, nextLng, perimeterRef.current, zonesRef.current)) {
        setOutsideWarning(true);
        return;
      }
      lastValidCoordsRef.current = [nextLat, nextLng];
      setOutsideWarning(false);
      marker.setLatLng(e.latlng);
      onChangeRef.current(nextLat, nextLng);
    });

    const handleZoomEnd = () => setCurrentZoom(map.getZoom());
    map.on('zoomend', handleZoomEnd);

    osmLayerRef.current = osm;
    satLayerRef.current = sat;
    markerRef.current = marker;
    mapRef.current = map;

    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(containerRef.current);

    return () => {
      map.off('zoomend', handleZoomEnd);
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const pGroup = perimeterLayerRef.current;
    if (pGroup) {
      pGroup.clearLayers();
      L.polygon(cemeteryPerimeter, {
        color: '#FDE047',
        weight: 2.5,
        fillColor: '#14532D',
        fillOpacity: 0.04,
        interactive: false,
      }).addTo(pGroup);
    }
  }, [cemeteryPerimeter]);

  useEffect(() => {
    const group = zonesLayerRef.current;
    if (!group) return;
    group.clearLayers();

    cemeteryZones.forEach((zone) => {
      const poly = L.polygon(zone.coordinates, {
        color: baseLayer === 'satellite' ? '#FFFFFF' : zone.color,
        weight: 1.25,
        fillColor: zone.fillColor,
        fillOpacity: baseLayer === 'satellite' ? 0.12 : 0.07,
        interactive: false,
      });

      if (currentZoom >= 17) {
        poly.bindTooltip(currentZoom >= 18 ? zone.name : `C${zone.code}`, {
          permanent: true,
          direction: 'center',
          className: 'cemetery-carre-label',
        });
      }

      poly.addTo(group);
    });
  }, [baseLayer, currentZoom, cemeteryZones]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    setOutsideWarning(false);
    safeFlyTo(map, cemeteryCenter, 17, { duration: 0.5 });
  }, [cemeteryCenter]);

  useEffect(() => {
    const map = mapRef.current;
    const osm = osmLayerRef.current;
    const sat = satLayerRef.current;
    if (!map || !osm || !sat) return;
    if (baseLayer === 'satellite') {
      if (map.hasLayer(osm)) map.removeLayer(osm);
      if (!map.hasLayer(sat)) sat.addTo(map);
    } else {
      if (map.hasLayer(sat)) map.removeLayer(sat);
      if (!map.hasLayer(osm)) osm.addTo(map);
    }
  }, [baseLayer]);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker || !isValidLatLng(latitude, longitude)) return;

    if (isInsideCemeteryPerimeter(latitude, longitude, perimeterRef.current, zonesRef.current)) {
      lastValidCoordsRef.current = [latitude, longitude];
    }

    const current = marker.getLatLng();
    if (Math.abs(current.lat - latitude) > 1e-6 || Math.abs(current.lng - longitude) > 1e-6) {
      marker.setLatLng([latitude, longitude]);
      safePanTo(map, [latitude, longitude], { animate: true });
    }

    if (accuracyCircleRef.current) {
      accuracyCircleRef.current.remove();
      accuracyCircleRef.current = null;
    }
    if (accuracyMeters !== null && Number.isFinite(accuracyMeters) && accuracyMeters > 0) {
      accuracyCircleRef.current = L.circle([latitude, longitude], {
        radius: Math.min(accuracyMeters, 80),
        color: '#14532D',
        weight: 1.5,
        fillColor: '#166534',
        fillOpacity: 0.14,
        interactive: false,
      }).addTo(map);
    }
  }, [latitude, longitude, accuracyMeters]);

  return (
    <div className="relative w-full h-[360px] lg:h-full lg:min-h-[520px] rounded-xl overflow-hidden border border-[#D4D0C5] bg-[#E8E6DF]">
      <div ref={containerRef} className="w-full h-full" />

      {/* Top-right Layer & Recenter Controls */}
      <div className="absolute top-3 right-3 z-[400] flex items-center gap-2">
        <div className="flex items-center p-1 bg-white border border-[#D4D0C5] rounded-xl shadow-md">
          <button
            type="button"
            onClick={() => setBaseLayer('satellite')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg min-h-[34px] cursor-pointer ${
              baseLayer === 'satellite'
                ? 'bg-[#14532D] text-white'
                : 'text-[#27272A] hover:bg-[#F4F3EE]'
            }`}
          >
            {t('satellite')}
          </button>
          <button
            type="button"
            onClick={() => setBaseLayer('osm')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg min-h-[34px] cursor-pointer ${
              baseLayer === 'osm'
                ? 'bg-[#14532D] text-white'
                : 'text-[#27272A] hover:bg-[#F4F3EE]'
            }`}
          >
            {t('plan')}
          </button>
        </div>

        <button
          type="button"
          onClick={() => safeFlyTo(mapRef.current, centerRef.current, 18, { duration: 0.5 })}
          className="inline-flex items-center justify-center w-10 h-10 bg-white border border-[#D4D0C5] rounded-xl shadow-md text-[#18181B] hover:text-[#14532D] cursor-pointer"
          title={lang === 'ar' ? `إعادة التمركز على ${cemeteryLabel}` : `Recentrer sur ${cemeteryLabel}`}
          aria-label={lang === 'ar' ? `إعادة التمركز على ${cemeteryLabel}` : `Recentrer sur ${cemeteryLabel}`}
        >
          <Crosshair className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Instruction or boundary warning overlay at bottom-left */}
      <div
        className={`absolute bottom-3 left-3 right-16 sm:right-auto z-[400] border rounded-lg px-3 py-2 text-xs shadow-sm ${
          outsideWarning
            ? 'bg-[#FEF2F2] border-[#DC2626]/40 text-[#991B1B] font-medium'
            : 'bg-white/95 border-[#D4D0C5] text-[#18181B]'
        }`}
      >
        {outsideWarning
          ? t('outsideCemeteryBlocked')
          : lang === 'ar'
            ? 'اضغط داخل محيط المقبرة أو حرّك الهلال لتحديد موقع القبر بدقة.'
            : 'Cliquez dans le périmètre du cimetière (même hors carré) ou déplacez le croissant sur la tombe.'}
      </div>
    </div>
  );
}
