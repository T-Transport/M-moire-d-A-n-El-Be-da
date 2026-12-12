import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import L from 'leaflet';
import {
  AlertTriangle,
  Check,
  Crosshair,
  Landmark,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  CEMETERY_CENTER,
  CEMETERY_PERIMETER,
  CEMETERY_ZONES,
} from '../data/cemeteryZones.ts';
import { CEMETERY_ALLEYS, LANDMARK_KIND_META } from '../data/cemeteryLandmarks.ts';
import { authFetch } from '../lib/firebase.ts';
import type { CemeteryAlley, CemeteryLandmark, LandmarkKind } from '../types.ts';
import { isValidLatLng, safeFlyTo } from '../lib/leafletSafe.ts';

interface AdminLandmarksEditorProps {
  onLandmarksChanged: (message: string) => void;
}

const KINDS: LandmarkKind[] = [
  'gate',
  'mosque',
  'water',
  'parking',
  'pedestrian_access',
  'alley',
];

function buildAdminLandmarkIcon(
  kind: LandmarkKind,
  selected: boolean,
  estPraticable = true,
): L.DivIcon {
  const meta = LANDMARK_KIND_META[kind] ?? LANDMARK_KIND_META.gate;
  const color = !estPraticable ? '#DC2626' : meta.color;
  const badge = !estPraticable ? '!' : meta.badge;
  const size = selected ? 36 : 30;
  const r = selected ? 14.5 : 12;
  const halo = selected
    ? `<circle cx="18" cy="18" r="17" fill="${color}" fill-opacity="0.28"/>`
    : '';
  const center = size / 2;
  return L.divIcon({
    className: 'tomb-marker-icon',
    html: `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 2px 4px rgba(0,0,0,0.4))">
      ${halo}
      <circle cx="${center}" cy="${center}" r="${r}" fill="${color}" stroke="#FFFFFF" stroke-width="${selected ? 2.8 : 2.2}"/>
      <text x="${center}" y="${center + 0.5}" text-anchor="middle" dominant-baseline="central" fill="#FFFFFF" font-size="${selected ? 12 : 11}" font-weight="700" font-family="system-ui,sans-serif">${badge}</text>
    </svg>`,
    iconSize: [size, size],
    iconAnchor: [center, center],
  });
}

export function AdminLandmarksEditor({ onLandmarksChanged }: AdminLandmarksEditorProps) {
  const [landmarks, setLandmarks] = useState<CemeteryLandmark[]>([]);
  const [alleys, setAlleys] = useState<CemeteryAlley[]>(CEMETERY_ALLEYS);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addingMode, setAddingMode] = useState(false);
  const [draftCoords, setDraftCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [baseLayer, setBaseLayer] = useState<'satellite' | 'plan'>('satellite');
  const [confirmReset, setConfirmReset] = useState(false);

  // Form fields (shared between editing an existing landmark and creating a new one)
  const [formKind, setFormKind] = useState<LandmarkKind>('water');
  const [formNameFr, setFormNameFr] = useState('');
  const [formNameAr, setFormNameAr] = useState('');
  const [formDescFr, setFormDescFr] = useState('');
  const [formDescAr, setFormDescAr] = useState('');
  const [formLat, setFormLat] = useState('');
  const [formLng, setFormLng] = useState('');
  const [formEstPraticable, setFormEstPraticable] = useState(true);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const satLayerRef = useRef<L.TileLayer | null>(null);
  const planLayerRef = useRef<L.TileLayer | null>(null);
  const alleysLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const draftLayerRef = useRef<L.LayerGroup | null>(null);
  const addingModeRef = useRef(addingMode);
  addingModeRef.current = addingMode;

  const loadLandmarks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/landmarks');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chargement impossible.');
      setLandmarks(Array.isArray(data.landmarks) ? data.landmarks : []);
      setAlleys(Array.isArray(data.alleys) && data.alleys.length > 0 ? data.alleys : CEMETERY_ALLEYS);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement des repères.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLandmarks();
  }, [loadLandmarks]);

  const selectLandmarkForEdit = useCallback((lm: CemeteryLandmark, flyTo = true) => {
    setAddingMode(false);
    setDraftCoords(null);
    setSelectedId(lm.id);
    setFormKind(lm.kind);
    setFormNameFr(lm.nameFr);
    setFormNameAr(lm.nameAr);
    setFormDescFr(lm.descriptionFr);
    setFormDescAr(lm.descriptionAr);
    setFormLat(lm.latitude.toFixed(6));
    setFormLng(lm.longitude.toFixed(6));
    setFormEstPraticable(lm.estPraticable !== false);
    if (flyTo && mapRef.current && isValidLatLng(lm.latitude, lm.longitude)) {
      safeFlyTo(mapRef.current, [lm.latitude, lm.longitude], 19, { duration: 0.45 });
    }
  }, []);

  const handleQuickDragMove = useCallback(
    async (lm: CemeteryLandmark, lat: number, lng: number) => {
      setBusy(true);
      setError(null);
      try {
        const res = await authFetch(`/api/admin/landmarks/${encodeURIComponent(lm.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ latitude: lat, longitude: lng }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Déplacement refusé.');
        const updated: CemeteryLandmark = data.landmark;
        setLandmarks((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        setSelectedId(updated.id);
        setFormKind(updated.kind);
        setFormNameFr(updated.nameFr);
        setFormNameAr(updated.nameAr);
        setFormDescFr(updated.descriptionFr);
        setFormDescAr(updated.descriptionAr);
        setFormLat(updated.latitude.toFixed(6));
        setFormLng(updated.longitude.toFixed(6));
        onLandmarksChanged(
          `Repère « ${updated.nameFr} » déplacé et enregistré (${updated.latitude.toFixed(6)}, ${updated.longitude.toFixed(6)}).`,
        );
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Erreur lors du déplacement.');
        await loadLandmarks();
      } finally {
        setBusy(false);
      }
    },
    [loadLandmarks, onLandmarksChanged],
  );

  // Initialize Leaflet Satellite Calibration Map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: CEMETERY_CENTER,
      zoom: 16,
      maxZoom: 20,
      minZoom: 14,
      preferCanvas: true,
    });

    const sat = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 20,
        maxNativeZoom: 19,
        attribution: '&copy; Esri World Imagery',
      },
    );

    const plan = L.tileLayer('/api/tiles/{z}/{x}/{y}.svg', {
      maxZoom: 20,
      maxNativeZoom: 20,
      attribution: "Plan auto-hébergé · Cimetière d'Aïn El Beïda",
    });

    sat.addTo(map);
    satLayerRef.current = sat;
    planLayerRef.current = plan;

    // Cemetery perimeter & subtle Carré boundaries + authentic OSM alleys
    L.polygon(CEMETERY_PERIMETER, {
      color: '#FDE047',
      weight: 2,
      opacity: 0.9,
      fillColor: '#14532D',
      fillOpacity: 0.04,
      interactive: false,
    }).addTo(map);

    CEMETERY_ZONES.forEach((zone) => {
      L.polygon(zone.coordinates, {
        color: '#FFFFFF',
        weight: 0.9,
        opacity: 0.55,
        fillOpacity: 0.03,
        interactive: false,
      }).addTo(map);
    });

    alleysLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    draftLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const handleMapClick = (e: L.LeafletMouseEvent) => {
      if (!addingModeRef.current) return;
      const lat = Number(e.latlng.lat.toFixed(6));
      const lng = Number(e.latlng.lng.toFixed(6));
      setDraftCoords({ lat, lng });
      setFormLat(lat.toFixed(6));
      setFormLng(lng.toFixed(6));
    };
    map.on('click', handleMapClick);

    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(mapContainerRef.current);

    return () => {
      map.off('click', handleMapClick);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch between Satellite and self-hosted Plan layer
  useEffect(() => {
    const map = mapRef.current;
    const sat = satLayerRef.current;
    const plan = planLayerRef.current;
    if (!map || !sat || !plan) return;
    if (baseLayer === 'satellite') {
      if (map.hasLayer(plan)) map.removeLayer(plan);
      if (!map.hasLayer(sat)) sat.addTo(map);
    } else {
      if (map.hasLayer(sat)) map.removeLayer(sat);
      if (!map.hasLayer(plan)) plan.addTo(map);
    }
  }, [baseLayer]);

  const handleToggleAlleyStatus = useCallback(
    async (alley: CemeteryAlley) => {
      const nextStatus = alley.estPraticable === false;
      setBusy(true);
      setError(null);
      try {
        const res = await authFetch(`/api/admin/alleys/${encodeURIComponent(alley.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ estPraticable: nextStatus }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Mise à jour impossible.');
        const updated: CemeteryAlley = data.alley;
        setAlleys((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
        onLandmarksChanged(
          `Allée « ${updated.nameFr} » marquée : ${nextStatus ? 'Praticable' : 'Fermée / Obstacle'}.`,
        );
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Erreur lors du basculement d’allée.');
      } finally {
        setBusy(false);
      }
    },
    [onLandmarksChanged],
  );

  // Render interactive alleys (Practicable = green/neutral, Closed = dashed red + alert icon)
  useEffect(() => {
    const group = alleysLayerRef.current;
    if (!group) return;
    group.clearLayers();

    alleys.forEach((alley) => {
      const validCoords = alley.coordinates.filter(([lat, lng]) => isValidLatLng(lat, lng));
      if (validCoords.length < 2) return;
      const isClosed = alley.estPraticable === false;

      const line = L.polyline(validCoords, {
        color: isClosed ? '#DC2626' : '#22C55E',
        weight: isClosed ? 3.5 : 2.5,
        opacity: 0.9,
        dashArray: isClosed ? '8 6' : '5 5',
      });
      line.bindTooltip(
        `${alley.nameFr} · ${isClosed ? 'Fermée / Obstacle' : 'Praticable'} (cliquer pour basculer)`,
      );
      line.on('click', () => {
        if (!addingModeRef.current) {
          handleToggleAlleyStatus(alley);
        }
      });
      line.addTo(group);

      if (isClosed) {
        const mid = validCoords[Math.floor(validCoords.length / 2)];
        if (isValidLatLng(mid[0], mid[1])) {
          const warn = L.marker([mid[0], mid[1]], {
            icon: L.divIcon({
              className: 'tomb-marker-icon',
              html: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2L22 20H2L12 2Z" fill="#DC2626" stroke="#FFF" stroke-width="2"/><text x="12" y="17" text-anchor="middle" fill="#FFF" font-size="11" font-weight="800" font-family="system-ui,sans-serif">!</text></svg>`,
              iconSize: [24, 24],
              iconAnchor: [12, 12],
            }),
            zIndexOffset: 500,
          });
          warn.bindTooltip(`${alley.nameFr} — Fermée / Obstacle (cliquer pour rouvrir)`);
          warn.on('click', () => handleToggleAlleyStatus(alley));
          warn.addTo(group);
        }
      }
    });
  }, [alleys, handleToggleAlleyStatus]);

  // Render draggable landmark pins
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();

    landmarks.forEach((lm) => {
      if (!isValidLatLng(lm.latitude, lm.longitude)) return;
      const isSelected = !addingMode && selectedId === lm.id;
      const isPraticable = lm.estPraticable !== false;
      const marker = L.marker([lm.latitude, lm.longitude], {
        draggable: true,
        icon: buildAdminLandmarkIcon(lm.kind, isSelected, isPraticable),
        zIndexOffset: isSelected ? 900 : 300,
      });

      marker.bindTooltip(
        `${lm.nameFr}${!isPraticable ? ' [Fermé / Obstacle]' : ''} (glisser pour recalibrer)`,
        {
          direction: 'top',
          offset: [0, -14],
        },
      );

      marker.on('click', () => {
        selectLandmarkForEdit(lm, false);
      });

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        const nextLat = Number(pos.lat.toFixed(6));
        const nextLng = Number(pos.lng.toFixed(6));
        handleQuickDragMove(lm, nextLat, nextLng);
      });

      marker.addTo(group);
    });
  }, [landmarks, selectedId, addingMode, selectLandmarkForEdit, handleQuickDragMove]);

  // Render draft pin when adding a new landmark
  useEffect(() => {
    const group = draftLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!addingMode || !draftCoords || !isValidLatLng(draftCoords.lat, draftCoords.lng)) return;

    const marker = L.marker([draftCoords.lat, draftCoords.lng], {
      draggable: true,
      icon: buildAdminLandmarkIcon(formKind, true, formEstPraticable),
      zIndexOffset: 1000,
    });
    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      const lat = Number(pos.lat.toFixed(6));
      const lng = Number(pos.lng.toFixed(6));
      setDraftCoords({ lat, lng });
      setFormLat(lat.toFixed(6));
      setFormLng(lng.toFixed(6));
    });
    marker.addTo(group);
  }, [addingMode, draftCoords, formKind, formEstPraticable]);

  const startAddingLandmark = () => {
    setSelectedId(null);
    setAddingMode(true);
    setDraftCoords(null);
    setFormKind('pedestrian_access');
    setFormNameFr('');
    setFormNameAr('');
    setFormDescFr('');
    setFormDescAr('');
    setFormLat('');
    setFormLng('');
    setFormEstPraticable(true);
    setError(null);
  };

  const handleSaveForm = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const lat = Number(formLat);
    const lng = Number(formLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setError('Cliquez sur la carte satellite ou saisissez des coordonnées GPS valides.');
      return;
    }
    if (formNameFr.trim().length < 2) {
      setError('Veuillez saisir un libellé en français.');
      return;
    }

    setBusy(true);
    try {
      if (addingMode) {
        const res = await authFetch('/api/admin/landmarks', {
          method: 'POST',
          body: JSON.stringify({
            kind: formKind,
            nameFr: formNameFr.trim(),
            nameAr: formNameAr.trim() || formNameFr.trim(),
            descriptionFr: formDescFr.trim(),
            descriptionAr: formDescAr.trim() || formDescFr.trim(),
            latitude: lat,
            longitude: lng,
            estPraticable: formEstPraticable,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Ajout impossible.');
        const created: CemeteryLandmark = data.landmark;
        setLandmarks((prev) => [...prev, created]);
        selectLandmarkForEdit(created, false);
        onLandmarksChanged(`Nouveau repère « ${created.nameFr} » ajouté et synchronisé.`);
      } else if (selectedId) {
        const res = await authFetch(`/api/admin/landmarks/${encodeURIComponent(selectedId)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            kind: formKind,
            nameFr: formNameFr.trim(),
            nameAr: formNameAr.trim() || formNameFr.trim(),
            descriptionFr: formDescFr.trim(),
            descriptionAr: formDescAr.trim(),
            latitude: lat,
            longitude: lng,
            estPraticable: formEstPraticable,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Mise à jour impossible.');
        const updated: CemeteryLandmark = data.landmark;
        setLandmarks((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        selectLandmarkForEdit(updated, false);
        onLandmarksChanged(`Repère « ${updated.nameFr} » mis à jour et synchronisé.`);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSelected = async (lm: CemeteryLandmark) => {
    setBusy(true);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/landmarks/${encodeURIComponent(lm.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Suppression impossible.');
      setLandmarks((prev) => prev.filter((item) => item.id !== lm.id));
      if (selectedId === lm.id) setSelectedId(null);
      onLandmarksChanged(`Repère « ${lm.nameFr} » supprimé de la carte.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetDefaults = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/landmarks/reset', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Réinitialisation impossible.');
      setLandmarks(data.landmarks ?? []);
      setAlleys(data.alleys ?? CEMETERY_ALLEYS);
      setSelectedId(null);
      setAddingMode(false);
      setConfirmReset(false);
      onLandmarksChanged('Repères réinitialisés sur les coordonnées exactes OpenStreetMap.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la réinitialisation.');
    } finally {
      setBusy(false);
    }
  };

  const selectedLandmark = landmarks.find((l) => l.id === selectedId) ?? null;

  return (
    <div className="space-y-4">
      {/* Compact Calibration Toolbar */}
      <div className="bg-white border border-[#E4E2DC] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#14532D]/10 text-[#14532D] flex items-center justify-center shrink-0">
            <Landmark className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#18181B]">
              Calibration précise des repères sur vue satellite ({landmarks.length})
            </h2>
            <p className="text-xs text-[#52525B] mt-0.5">
              Faites glisser n&apos;importe quel repère directement sur la vue satellite pour
              ajuster sa position au mètre près, ou ajoutez une nouvelle porte / fontaine / parking.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex p-1 bg-[#EFECE6] rounded-xl">
            <button
              type="button"
              onClick={() => setBaseLayer('satellite')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                baseLayer === 'satellite' ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B]'
              }`}
            >
              Satellite
            </button>
            <button
              type="button"
              onClick={() => setBaseLayer('plan')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                baseLayer === 'plan' ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B]'
              }`}
            >
              Plan
            </button>
          </div>

          <button
            type="button"
            onClick={() => (addingMode ? setAddingMode(false) : startAddingLandmark())}
            className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer ${
              addingMode
                ? 'bg-[#18181B] text-white'
                : 'bg-[#14532D] hover:bg-[#166534] text-white'
            }`}
          >
            {addingMode ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{addingMode ? 'Annuler l’ajout' : 'Nouveau repère'}</span>
          </button>

          {confirmReset ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={handleResetDefaults}
                className="min-h-[38px] px-3 py-1.5 bg-[#991B1B] text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-60"
              >
                Confirmer OSM
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[38px] px-2.5 py-1.5 bg-white border border-[#D4D0C5] text-[#52525B] text-xs font-semibold rounded-xl cursor-pointer"
              >
                Annuler
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[38px] px-3 py-1.5 bg-white hover:bg-[#F4F3EE] border border-[#D4D0C5] text-[#27272A] text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Réinitialiser (OSM)</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-[#FEF2F2] border border-[#DC2626]/30 rounded-xl text-xs text-[#991B1B]">
          {error}
        </div>
      )}

      {/* Split Workspace: Satellite Map + Calibration Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Draggable Satellite Map */}
        <div className="lg:col-span-7 bg-white border border-[#E4E2DC] rounded-2xl overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 border-b border-[#EFECE6] flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[#27272A]">
              {addingMode
                ? 'Cliquez sur la carte satellite à l’emplacement exact du nouveau repère'
                : 'Glissez-déposez un repère sur la carte satellite pour l’ajuster au mètre près'}
            </span>
            <button
              type="button"
              onClick={() => safeFlyTo(mapRef.current, CEMETERY_CENTER, 16, { duration: 0.4 })}
              className="inline-flex items-center gap-1 text-[#14532D] font-semibold hover:underline cursor-pointer shrink-0"
            >
              <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Vue globale</span>
            </button>
          </div>
          <div
            ref={mapContainerRef}
            className={`w-full h-[520px] ${addingMode ? 'cursor-crosshair' : ''}`}
          />
        </div>

        {/* Right: Editor Form + Landmarks Directory */}
        <div className="lg:col-span-5 space-y-4">
          {(addingMode || selectedLandmark) && (
            <form
              onSubmit={handleSaveForm}
              className="bg-white border-2 border-[#14532D]/35 rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFECE6]">
                <h3 className="text-xs font-semibold text-[#14532D]">
                  {addingMode ? 'Ajouter un repère sur la carte' : `Modifier : ${selectedLandmark?.nameFr}`}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setAddingMode(false);
                    setSelectedId(null);
                    setDraftCoords(null);
                  }}
                  className="p-1 text-[#52525B] hover:text-[#18181B] cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#27272A] mb-1">Type</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {KINDS.map((k) => {
                    const meta = LANDMARK_KIND_META[k] ?? LANDMARK_KIND_META.gate;
                    const active = formKind === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setFormKind(k)}
                        className={`px-2 py-1.5 text-[11px] font-semibold rounded-lg border cursor-pointer transition-colors ${
                          active
                            ? 'text-white border-transparent'
                            : 'bg-[#F7F6F2] text-[#27272A] border-[#D4D0C5]'
                        }`}
                        style={active ? { backgroundColor: meta.color } : undefined}
                      >
                        {meta.shortFr}
                      </button>
                    );
                  })}
                </div>
              </div>

              {(formKind === 'alley' || formKind === 'pedestrian_access' || formKind === 'gate') && (
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[#D4D0C5] bg-[#F7F6F2]">
                  <span className="text-[11px] font-semibold text-[#27272A]">
                    État d’accès (REQ-10) :
                  </span>
                  <button
                    type="button"
                    onClick={() => setFormEstPraticable((prev) => !prev)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      formEstPraticable
                        ? 'bg-[#15803D] text-white'
                        : 'bg-[#DC2626] text-white'
                    }`}
                  >
                    {formEstPraticable ? 'Praticable' : 'Fermée / Obstacle'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#27272A] mb-1">
                    Libellé (FR) *
                  </label>
                  <input
                    type="text"
                    required
                    value={formNameFr}
                    onChange={(e) => setFormNameFr(e.target.value)}
                    placeholder="Ex. Point d’eau Carré 12"
                    className="w-full min-h-[38px] px-2.5 py-1.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#27272A] mb-1">
                    Libellé (AR)
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={formNameAr}
                    onChange={(e) => setFormNameAr(e.target.value)}
                    placeholder="مثال: نقطة ماء المربع 12"
                    className="w-full min-h-[38px] px-2.5 py-1.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#27272A] mb-1">
                  Description (FR, facultatif)
                </label>
                <input
                  type="text"
                  value={formDescFr}
                  onChange={(e) => setFormDescFr(e.target.value)}
                  placeholder="Ex. Fontaine située à l’angle de l’allée principale"
                  className="w-full min-h-[38px] px-2.5 py-1.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#27272A] mb-1">
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    required
                    value={formLat}
                    onChange={(e) => setFormLat(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 py-1.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#27272A] mb-1">
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    required
                    value={formLng}
                    onChange={(e) => setFormLng(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 py-1.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                {selectedLandmark && !addingMode ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDeleteSelected(selectedLandmark)}
                    className="min-h-[38px] px-3 py-1.5 bg-white hover:bg-[#FEF2F2] border border-[#DC2626]/35 text-[#991B1B] text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Supprimer</span>
                  </button>
                ) : (
                  <span className="text-[11px] text-[#52525B]">
                    {draftCoords ? 'Position prête sur la carte' : 'Cliquez sur la carte satellite'}
                  </span>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[38px] px-4 py-1.5 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {addingMode ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                  <span>{busy ? 'Enregistrement…' : addingMode ? 'Ajouter' : 'Enregistrer'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Landmarks List */}
          <div className="bg-white border border-[#E4E2DC] rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#EFECE6] flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#18181B]">
                Repères enregistrés ({landmarks.length})
              </h3>
              <span className="text-[11px] text-[#52525B]">Cliquer pour centrer &amp; éditer</span>
            </div>

            {loading ? (
              <div className="p-6 text-center text-xs text-[#52525B]">Chargement des repères…</div>
            ) : (
              <ul className="divide-y divide-[#EFECE6] max-h-[260px] overflow-y-auto">
                {landmarks.map((lm) => {
                  const meta = LANDMARK_KIND_META[lm.kind] ?? LANDMARK_KIND_META.gate;
                  const isActive = !addingMode && selectedId === lm.id;
                  const isClosed = lm.estPraticable === false;
                  return (
                    <li key={lm.id}>
                      <button
                        type="button"
                        onClick={() => selectLandmarkForEdit(lm, true)}
                        className={`w-full text-start px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          isActive ? 'bg-[#14532D]/[0.08]' : 'hover:bg-[#F7F6F2]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-6 h-6 rounded-full text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0"
                            style={{ backgroundColor: isClosed ? '#DC2626' : meta.color }}
                          >
                            {isClosed ? '!' : meta.badge}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#18181B] truncate">
                              {lm.nameFr}{' '}
                              {isClosed && (
                                <span className="text-[#DC2626]">(Fermé / Obstacle)</span>
                              )}
                            </p>
                            <p className="text-[11px] text-[#52525B] truncate tabular-nums">
                              {lm.nearCarre} · {lm.latitude.toFixed(5)}, {lm.longitude.toFixed(5)}
                            </p>
                          </div>
                        </div>
                        <span className="text-[10px] font-semibold text-[#14532D] shrink-0">
                          Centrer
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* 1-Click Alleys Practicable / Obstacle Status Toggle (REQ-10) */}
          <div className="bg-white border border-[#E4E2DC] rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#EFECE6] flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#18181B]">
                Allées principales &amp; Obstacles ({alleys.length})
              </h3>
              <span className="text-[11px] text-[#52525B]">Basculer en un clic</span>
            </div>
            <ul className="divide-y divide-[#EFECE6] max-h-[260px] overflow-y-auto">
              {alleys.map((alley) => {
                const isClosed = alley.estPraticable === false;
                return (
                  <li
                    key={alley.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#18181B] truncate">
                        {alley.nameFr}
                      </p>
                      <p
                        className={`text-[11px] font-medium inline-flex items-center gap-1 ${
                          isClosed ? 'text-[#DC2626]' : 'text-[#15803D]'
                        }`}
                      >
                        {isClosed && <AlertTriangle className="w-3 h-3" aria-hidden="true" />}
                        <span>{isClosed ? 'Fermée / Obstacle' : 'Praticable'}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleAlleyStatus(alley)}
                      className={`min-h-[34px] px-3 py-1 rounded-lg text-[11px] font-semibold transition-colors shrink-0 cursor-pointer disabled:opacity-60 ${
                        isClosed
                          ? 'bg-[#15803D] hover:bg-[#166534] text-white'
                          : 'bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B]'
                      }`}
                    >
                      {isClosed ? 'Rouvrir (Praticable)' : 'Marquer Fermée'}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
