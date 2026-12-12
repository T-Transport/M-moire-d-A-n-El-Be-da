import { useEffect, useRef, useState, type FormEvent } from 'react';
import L from 'leaflet';
import {
  CheckCircle2,
  Clock,
  Crosshair,
  ExternalLink,
  HelpCircle,
  Landmark as LandmarkIcon,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { CemeteryLandmark, Tombe, TombeStatut } from '../types.ts';
import {
  CEMETERY_CENTER,
  CEMETERY_DEFAULT_ZOOM,
  CEMETERY_PERIMETER,
  CEMETERY_ZONES,
  CARRE_OPTIONS,
} from '../data/cemeteryZones.ts';
import { CEMETERY_LANDMARKS } from '../data/cemeteryLandmarks.ts';
import { buildGoogleMapsWalkingUrl, formatFrenchDate, formatLifespan } from '../lib/geo.ts';
import { useI18n } from '../lib/i18n.tsx';
import { authFetch } from '../lib/firebase.ts';
import { isValidLatLng, safeFitBounds, safeFlyTo } from '../lib/leafletSafe.ts';

interface AdminCemeteryMapProps {
  tombes: Tombe[];
  landmarks?: CemeteryLandmark[];
  onDataMutated: () => void;
  onNotify: (msg: string) => void;
}

const CRESCENT_PATH =
  'M15.8 14.9A6.2 6.2 0 0 1 9.1 6.2a6.4 6.4 0 1 0 8.7 8.7c-.6.1-1.3.1-2 0Z';

function createAdminTombIcon(statut: Tombe['statut'], selected: boolean): L.DivIcon {
  const fill =
    statut === 'valide'
      ? '#14532D'
      : statut === 'en_attente'
        ? '#D97706'
        : '#52525B';
  const size = selected ? 38 : 28;
  const strokeWidth = selected ? 2.8 : 2.2;
  const halo = selected
    ? `<circle cx="19" cy="18" r="17" fill="${fill}" fill-opacity="0.25" />`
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

  return L.divIcon({
    className: 'tomb-marker-icon',
    html: svg,
    iconSize: selected ? [38, 46] : [30, 36],
    iconAnchor: selected ? [19, 42] : [15, 33],
    popupAnchor: [0, -size],
  });
}

export function AdminCemeteryMap({
  tombes,
  landmarks = CEMETERY_LANDMARKS,
  onDataMutated,
  onNotify,
}: AdminCemeteryMapProps) {
  const { formatZone } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const zonesLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const [baseLayer, setBaseLayer] = useState<'osm' | 'satellite'>('osm');
  const [filterStatut, setFilterStatut] = useState<'all' | 'valide' | 'en_attente' | 'non_identifiee'>('all');
  const [mapSearch, setMapSearch] = useState('');
  const [selectedTombe, setSelectedTombe] = useState<Tombe | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Edit modal state on map
  const [editingTombe, setEditingTombe] = useState<Tombe | null>(null);
  const [editNom, setEditNom] = useState('');
  const [editPrenom, setEditPrenom] = useState('');
  const [editNaissance, setEditNaissance] = useState('');
  const [editDeces, setEditDeces] = useState('');
  const [editCarre, setEditCarre] = useState('');
  const [editRegion, setEditRegion] = useState('');
  const [editLat, setEditLat] = useState('');
  const [editLng, setEditLng] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editStatut, setEditStatut] = useState<TombeStatut>('valide');

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: CEMETERY_CENTER,
      zoom: CEMETERY_DEFAULT_ZOOM,
      maxZoom: 20,
      minZoom: 13,
      zoomControl: false,
      preferCanvas: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const osm = L.tileLayer('/api/tiles/{z}/{x}/{y}.svg', {
      maxZoom: 20,
      maxNativeZoom: 20,
      attribution: "Plan auto-hébergé · Cimetière d'Aïn El Beïda",
    });

    osm.addTo(map);

    const zonesGroup = L.layerGroup().addTo(map);
    const markersGroup = L.layerGroup().addTo(map);
    zonesLayerRef.current = zonesGroup;
    markersLayerRef.current = markersGroup;
    mapRef.current = map;

    // Draw perimeter and zones
    L.polygon(CEMETERY_PERIMETER, {
      color: '#14532D',
      weight: 2,
      opacity: 0.8,
      fillColor: '#14532D',
      fillOpacity: 0.03,
      interactive: false,
    }).addTo(zonesGroup);

    CEMETERY_ZONES.forEach((zone) => {
      const polygon = L.polygon(zone.coordinates, {
        color: zone.color,
        weight: 1.25,
        opacity: 0.8,
        fillColor: zone.fillColor,
        fillOpacity: 0.08,
      });
      polygon.bindTooltip(formatZone(zone.name), {
        permanent: false,
        direction: 'center',
        className: 'cemetery-carre-label',
      });
      polygon.addTo(zonesGroup);
    });

    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, [formatZone]);

  // Fit bounds to all tombes once loaded so all are visible
  useEffect(() => {
    const map = mapRef.current;
    if (!map || tombes.length === 0) return;
    const pts = tombes
      .filter((t) => isValidLatLng(t.latitude, t.longitude))
      .map((t) => [t.latitude, t.longitude] as [number, number]);
    if (pts.length > 0) {
      const bounds = L.latLngBounds(pts);
      safeFitBounds(map, bounds, { padding: [60, 60], maxZoom: 18 });
    }
  }, [tombes.length]);

  // Switch tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.eachLayer((layer) => {
      if (layer instanceof L.TileLayer) {
        map.removeLayer(layer);
      }
    });
    if (baseLayer === 'osm') {
      L.tileLayer('/api/tiles/{z}/{x}/{y}.svg', { maxZoom: 20, maxNativeZoom: 20 }).addTo(map);
    } else {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 20, maxNativeZoom: 19 },
      ).addTo(map);
    }
  }, [baseLayer]);

  // Render filtered tombes
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();

    const q = mapSearch.trim().toLowerCase();
    const filtered = tombes.filter((t) => {
      if (filterStatut !== 'all' && t.statut !== filterStatut) return false;
      if (q && !`${t.nom} ${t.prenom} ${t.nomConjoint ?? ''} ${t.carre} ${t.regionCarre}`.toLowerCase().includes(q)) return false;
      return true;
    });

    filtered.forEach((tombe) => {
      if (!isValidLatLng(tombe.latitude, tombe.longitude)) return;
      const isSelected = selectedTombe?.id === tombe.id;
      const marker = L.marker([tombe.latitude, tombe.longitude], {
        icon: createAdminTombIcon(tombe.statut, isSelected),
        zIndexOffset: isSelected ? 1000 : tombe.statut === 'en_attente' ? 500 : 100,
      });

      const label =
        tombe.statut === 'non_identifiee'
          ? '[SANS NOM]'
          : `${tombe.statut === 'en_attente' ? '[EN ATTENTE] ' : ''}${tombe.nom} ${tombe.prenom}${tombe.nomConjoint ? ` (ép. ${tombe.nomConjoint})` : ''}`;

      marker.bindTooltip(`${label} · ${formatZone(tombe.carre)}`, {
        direction: 'top',
        offset: [0, isSelected ? -38 : -28],
      });

      marker.on('click', () => {
        setSelectedTombe(tombe);
      });

      marker.addTo(group);
    });
  }, [tombes, filterStatut, mapSearch, selectedTombe, formatZone]);

  const handleValidateTombe = async (tombe: Tombe) => {
    setActionBusy(true);
    try {
      const isProposal = Boolean(tombe.cibleTombeId);
      const endpoint = isProposal
        ? `/api/admin/tombes/${tombe.id}/approve-update`
        : `/api/admin/tombes/${tombe.id}`;
      const options = isProposal
        ? { method: 'POST' }
        : { method: 'PATCH', body: JSON.stringify({ statut: 'valide' }) };

      const res = await authFetch(endpoint, options);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action impossible.');
      onDataMutated();
      onNotify(`Fiche de ${tombe.nom} ${tombe.prenom} validée et publiée en temps réel.`);
      setSelectedTombe(null);
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Erreur lors de la validation.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleTogglePending = async (tombe: Tombe) => {
    setActionBusy(true);
    try {
      const nextStatut = tombe.statut === 'valide' ? 'en_attente' : 'valide';
      const res = await authFetch(`/api/admin/tombes/${tombe.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ statut: nextStatut }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Mise à jour impossible.');
      onDataMutated();
      onNotify(nextStatut === 'valide' ? 'Fiche validée.' : 'Fiche remise en attente.');
      setSelectedTombe(null);
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteTombe = async (tombe: Tombe) => {
    setActionBusy(true);
    try {
      const res = await authFetch(`/api/admin/tombes/${tombe.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Suppression impossible.');
      onDataMutated();
      onNotify(`Fiche placée en corbeille.`);
      setSelectedTombe(null);
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
    } finally {
      setActionBusy(false);
    }
  };

  const openEditModal = (tombe: Tombe) => {
    setEditingTombe(tombe);
    setEditNom(tombe.nom);
    setEditPrenom(tombe.prenom);
    setEditNaissance(tombe.dateNaissance ?? '');
    setEditDeces(tombe.dateDeces ?? '');
    setEditCarre(tombe.carre);
    setEditRegion(tombe.regionCarre);
    setEditLat(String(tombe.latitude));
    setEditLng(String(tombe.longitude));
    setEditNotes(tombe.notes ?? '');
    setEditStatut(tombe.statut);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingTombe) return;
    setActionBusy(true);
    try {
      const res = await authFetch(`/api/admin/tombes/${editingTombe.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          nom: editNom,
          prenom: editPrenom,
          dateNaissance: editNaissance || null,
          dateDeces: editDeces || null,
          carre: editCarre,
          regionCarre: editRegion,
          latitude: Number(editLat),
          longitude: Number(editLng),
          notes: editNotes || null,
          statut: editStatut,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Enregistrement impossible.');
      setEditingTombe(null);
      onDataMutated();
      onNotify('Modifications enregistrées depuis la carte.');
      setSelectedTombe(null);
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Erreur lors de la modification.');
    } finally {
      setActionBusy(false);
    }
  };

  const pendingCount = tombes.filter((t) => t.statut === 'en_attente').length;
  const validatedCount = tombes.filter((t) => t.statut === 'valide').length;
  const unnamedCount = tombes.filter((t) => t.statut === 'non_identifiee').length;

  return (
    <div className="relative w-full h-[700px] bg-[#E8E6DF] rounded-2xl overflow-hidden border border-[#D4D0C5] shadow-sm">
      <div ref={containerRef} className="w-full h-full" />

      {/* Top Left Controls: Filters & Search */}
      <div className="absolute top-3 start-3 z-[400] flex flex-col gap-2 max-w-sm">
        <div className="bg-white/95 backdrop-blur-sm border border-[#E4E2DC] rounded-xl p-2.5 shadow-md space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#18181B] px-1">
            <span>Filtrer la carte admin :</span>
            <span className="text-[11px] text-[#52525B] tabular-nums">
              {tombes.length} total
            </span>
          </div>

          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setFilterStatut('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                filterStatut === 'all' ? 'bg-[#14532D] text-white' : 'bg-[#F4F3EE] text-[#3F3F46] hover:bg-[#E4E2DC]'
              }`}
            >
              Tous ({tombes.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterStatut('en_attente')}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                filterStatut === 'en_attente' ? 'bg-[#D97706] text-white' : 'bg-[#FEF3C7]/80 text-[#92400E] hover:bg-[#FDE68A]'
              }`}
            >
              En attente ({pendingCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterStatut('valide')}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                filterStatut === 'valide' ? 'bg-[#14532D] text-white' : 'bg-[#14532D]/10 text-[#14532D] hover:bg-[#14532D]/20'
              }`}
            >
              Validées ({validatedCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterStatut('non_identifiee')}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                filterStatut === 'non_identifiee' ? 'bg-[#52525B] text-white' : 'bg-[#F4F3EE] text-[#52525B] hover:bg-[#E4E2DC]'
              }`}
            >
              Sans nom ({unnamedCount})
            </button>
          </div>

          <div className="relative pt-1">
            <Search className="w-3.5 h-3.5 text-[#52525B] absolute left-2.5 top-[18px] pointer-events-none" />
            <input
              type="search"
              value={mapSearch}
              onChange={(e) => setMapSearch(e.target.value)}
              placeholder="Rechercher sur la carte (nom, prénom, carré)…"
              className="w-full min-h-[36px] pl-8 pr-2.5 py-1.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-lg text-xs text-[#18181B] focus:outline-none focus:border-[#14532D]"
            />
          </div>
        </div>
      </div>

      {/* Top Right Controls: Tiles & Recentering */}
      <div className="absolute top-3 end-3 z-[400] flex items-center gap-2">
        <div className="flex items-center p-1 bg-white border border-[#D4D0C5] rounded-xl shadow-md">
          <button
            type="button"
            onClick={() => setBaseLayer('osm')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              baseLayer === 'osm' ? 'bg-[#14532D] text-white' : 'text-[#27272A] hover:bg-[#F4F3EE]'
            }`}
          >
            Plan
          </button>
          <button
            type="button"
            onClick={() => setBaseLayer('satellite')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              baseLayer === 'satellite' ? 'bg-[#14532D] text-white' : 'text-[#27272A] hover:bg-[#F4F3EE]'
            }`}
          >
            Satellite
          </button>
        </div>
        <button
          type="button"
          onClick={() => safeFlyTo(mapRef.current, CEMETERY_CENTER, CEMETERY_DEFAULT_ZOOM, { duration: 0.5 })}
          className="w-10 h-10 bg-white text-[#18181B] hover:text-[#14532D] border border-[#D4D0C5] rounded-xl shadow-md flex items-center justify-center cursor-pointer"
          title="Recentrer"
        >
          <Crosshair className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Selected Tomb Admin Action Popup Card */}
      {selectedTombe && (
        <div className="absolute bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:w-[410px] z-[500] bg-white border border-[#D4D0C5] rounded-2xl shadow-2xl p-5 space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-medium mb-1">
                {selectedTombe.statut === 'valide' ? (
                  <span className="inline-flex items-center gap-1 text-[#14532D]">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Validée
                  </span>
                ) : selectedTombe.statut === 'non_identifiee' ? (
                  <span className="inline-flex items-center gap-1 text-[#52525B]">
                    <HelpCircle className="w-3.5 h-3.5 shrink-0" /> Sans nom (À identifier)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[#D97706]">
                    <Clock className="w-3.5 h-3.5 shrink-0" /> En attente de validation
                  </span>
                )}
                <span className="text-[#A1A1AA]">·</span>
                <span className="text-[#52525B]">{formatZone(selectedTombe.carre)}</span>
              </div>
              <h3 className="font-display text-lg font-semibold text-[#18181B]">
                {selectedTombe.statut === 'non_identifiee'
                  ? 'Tombe non identifiée'
                  : `${selectedTombe.nom} ${selectedTombe.prenom}`}
              </h3>
              <p className="text-xs text-[#52525B] mt-0.5 tabular-nums">
                {selectedTombe.statut !== 'non_identifiee' &&
                  `${formatLifespan(selectedTombe.dateNaissance, selectedTombe.dateDeces)} · `}
                {formatZone(selectedTombe.regionCarre)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedTombe(null)}
              className="p-1.5 text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F3EE] rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {selectedTombe.notes && (
            <p className="text-xs text-[#3F3F46] bg-[#F7F6F2] p-2.5 rounded-xl border border-[#E4E2DC] leading-relaxed">
              <strong>Repère :</strong> {selectedTombe.notes}
            </p>
          )}

          <div className="text-[11px] text-[#71717A] font-mono tabular-nums bg-[#F9F8F6] p-2 rounded-lg border border-[#EFECE6]">
            GPS : {selectedTombe.latitude.toFixed(6)}, {selectedTombe.longitude.toFixed(6)}
          </div>

          <div className="pt-2 border-t border-[#EFECE6] flex flex-wrap items-center gap-2">
            {selectedTombe.statut === 'en_attente' ? (
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => handleValidateTombe(selectedTombe)}
                className="flex-1 min-h-[40px] px-3.5 py-2 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Valider</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => handleTogglePending(selectedTombe)}
                className="min-h-[40px] px-3 py-2 bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] border border-[#D97706]/30 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Clock className="w-4 h-4" />
                <span>En attente</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openEditModal(selectedTombe)}
              className="min-h-[40px] px-3 py-2 bg-white hover:bg-[#F4F3EE] border border-[#D4D0C5] text-[#18181B] text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Modifier</span>
            </button>

            <button
              type="button"
              disabled={actionBusy}
              onClick={() => handleDeleteTombe(selectedTombe)}
              className="min-h-[40px] px-3 py-2 bg-white hover:bg-[#FEF2F2] border border-[#D4D0C5] text-[#991B1B] text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Corbeille</span>
            </button>
          </div>
        </div>
      )}

      {/* Edit Modal from Map */}
      {editingTombe && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="map-edit-modal-title"
          className="fixed inset-0 z-[600] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#D4D0C5] rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E4E2DC] pb-3">
              <h2 id="map-edit-modal-title" className="font-display text-xl font-semibold text-[#18181B]">
                Modifier depuis la carte
              </h2>
              <button
                type="button"
                onClick={() => setEditingTombe(null)}
                className="p-1.5 text-[#52525B] hover:text-[#18181B] rounded-lg hover:bg-[#F4F3EE]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#27272A] mb-1">Nom</label>
                  <input
                    type="text"
                    required
                    value={editNom}
                    onChange={(e) => setEditNom(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#27272A] mb-1">Prénom</label>
                  <input
                    type="text"
                    required
                    value={editPrenom}
                    onChange={(e) => setEditPrenom(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#27272A] mb-1">Date de naissance</label>
                  <input
                    type="date"
                    value={editNaissance}
                    onChange={(e) => setEditNaissance(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#27272A] mb-1">Date de décès</label>
                  <input
                    type="date"
                    value={editDeces}
                    onChange={(e) => setEditDeces(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#27272A] mb-1">Carré</label>
                  <select
                    value={editCarre}
                    onChange={(e) => setEditCarre(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm"
                  >
                    {CARRE_OPTIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#27272A] mb-1">Région / Allée</label>
                  <input
                    type="text"
                    required
                    value={editRegion}
                    onChange={(e) => setEditRegion(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#27272A] mb-1">Latitude</label>
                  <input
                    type="number"
                    step="0.000001"
                    required
                    value={editLat}
                    onChange={(e) => setEditLat(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#27272A] mb-1">Longitude</label>
                  <input
                    type="number"
                    step="0.000001"
                    required
                    value={editLng}
                    onChange={(e) => setEditLng(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#27272A] mb-1">Repère visuel / Notes</label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#27272A] mb-1">Statut</label>
                <select
                  value={editStatut}
                  onChange={(e) => setEditStatut(e.target.value as TombeStatut)}
                  className="w-full min-h-[40px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm"
                >
                  <option value="valide">Validée</option>
                  <option value="non_identifiee">Sans nom (non identifiée)</option>
                  <option value="en_attente">En attente</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E4E2DC]">
                <button
                  type="button"
                  onClick={() => setEditingTombe(null)}
                  className="min-h-[40px] px-4 py-2 bg-white border border-[#D4D0C5] text-xs font-semibold rounded-xl"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="min-h-[40px] px-5 py-2 bg-[#14532D] text-white text-xs font-semibold rounded-xl disabled:opacity-60"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
