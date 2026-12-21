import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Folder,
  HelpCircle,
  List,
  LocateFixed,
  Lock,
  Map as MapIcon,
  MapPin,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CemeteryAlley,
  CemeteryLandmark,
  ConfirmationNotice,
  GpsPosition,
  MatchingZone,
  SearchTombesParams,
  Tombe,
} from '../types.ts';
import { CEMETERY_DEFAULT_ZOOM, REGION_BASE_OPTIONS } from '../data/cemeteryZones.ts';
import { fetchPublicTombes, mapRowToTombe, phpTableUrl } from '../lib/phpApi.ts';
import { getOranCemeteryById } from '../data/oranCemeteries.ts';
import {
  detectCemeteryLocation,
  extractBaseCarreName,
  extractYear,
  formatDistance,
  formatFrenchDate,
} from '../lib/geo.ts';
import {
  MAX_SAVED_PROCHES,
  exportFavoritesJson,
  importFavoritesJson,
  readSavedProches,
  removeProche,
  saveProche,
  syncSavedProcheIfPresent,
  updateProcheGroup,
  type SavedProcheItem,
} from '../lib/favorites.ts';
import { useI18n } from '../lib/i18n.tsx';
import { getBilingualDisplayParts } from '../lib/phonetic.ts';
import { ArabicAssistInput } from './ArabicAssistInput.tsx';
import { CemeteryMap } from './CemeteryMap.tsx';
import { DeceasedDetailCard } from './DeceasedDetailCard.tsx';
import { OfflineMapExportModal } from './OfflineMapExportModal.tsx';
import { QuickContributePanel, type DraftPin } from './QuickContributePanel.tsx';
import { VideoGuidesModal } from './VideoGuidesModal.tsx';

interface PublicExplorerProps {
  tombes: Tombe[];
  landmarks?: CemeteryLandmark[];
  alleys?: CemeteryAlley[];
  matchingZones: MatchingZone[];
  searchTotalMatches?: number;
  searchTruncated?: boolean;
  hasSearched: boolean;
  loading: boolean;
  error: string | null;
  onSearch: (params: SearchTombesParams) => Promise<void> | void;
  onClearSearch: () => void;
  onContributionAdded: (tombe: Tombe) => void;
  onTombeUpdated: (tombe: Tombe) => void;
  onNotify: (notice: Omit<ConfirmationNotice, 'id'>) => void;
  onReportIssue?: (tombe: Tombe) => void;
  onOpenAbout?: () => void;
  initialSelectedId?: string | null;
  selectedCemeteryId?: string;
  onSelectCemeteryId?: (cemeteryId: string) => void;
  visibleCemeteryIds?: string[];
}

export function PublicExplorer({
  tombes,
  landmarks,
  alleys,
  matchingZones,
  searchTotalMatches = 0,
  searchTruncated = false,
  hasSearched,
  loading,
  error,
  onSearch,
  onClearSearch,
  onContributionAdded,
  onTombeUpdated,
  onNotify,
  onReportIssue,
  onOpenAbout,
  initialSelectedId,
  selectedCemeteryId = 'ain-el-beida',
  onSelectCemeteryId,
  visibleCemeteryIds,
}: PublicExplorerProps) {
  const { lang, dir, t, formatZone } = useI18n();
  const currentCemetery = useMemo(
    () => getOranCemeteryById(selectedCemeteryId),
    [selectedCemeteryId],
  );
  const activeLandmarks =
    selectedCemeteryId === 'ain-el-beida'
      ? (landmarks && landmarks.length > 0 ? landmarks : currentCemetery.landmarks)
      : currentCemetery.landmarks;
  const activeAlleys =
    selectedCemeteryId === 'ain-el-beida'
      ? (alleys && alleys.length > 0 ? alleys : currentCemetery.alleys)
      : currentCemetery.alleys;

  // Privacy-first search form state (requires at least surname >= 2 chars)
  const [nomInput, setNomInput] = useState('');
  const [prenomInput, setPrenomInput] = useState('');
  const [carreFilter, setCarreFilter] = useState('all');
  const [regionFilter, setRegionFilter] = useState('all');
  const [yearInput, setYearInput] = useState('');
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportTargetTombe, setExportTargetTombe] = useState<Tombe | null>(null);

  // Private device-only favorites (up to 50, custom groups, offline first)
  const [savedProches, setSavedProches] = useState<SavedProcheItem[]>(() => readSavedProches());
  const [isOnline, setIsOnline] = useState<boolean>(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [favoriteGroupFilter, setFavoriteGroupFilter] = useState<string>('all');
  const [favoriteSearchQuery, setFavoriteSearchQuery] = useState<string>('');
  const [syncingFavorites, setSyncingFavorites] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [videoInitialTab, setVideoInitialTab] = useState<'contribute' | 'search'>('contribute');

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleSyncFavorites = useCallback(async () => {
    if (!navigator.onLine) {
      onNotify({ kind: 'pending', title: t('onlineStatusOffline'), message: 'Connexion internet requise pour synchroniser.' });
      return;
    }
    setSyncingFavorites(true);
    try {
      const current = readSavedProches();
      let syncedCount = 0;
      for (const fav of current) {
        const rows = await fetchPublicTombes({ id: fav.id });
        const found = rows.find((t) => t.id === fav.id);
        if (found) {
          const next = syncSavedProcheIfPresent(found);
          setSavedProches(next);
          syncedCount++;
        }
      }
      onNotify({
        kind: 'success',
        title: t('realtimeSyncTitle'),
        message: `${syncedCount} favoris synchronisés avec la base de données.`,
      });
    } catch {
      onNotify({ kind: 'pending', title: 'Erreur', message: 'Impossible de joindre le serveur.' });
    } finally {
      setSyncingFavorites(false);
    }
  }, [onNotify, t]);

  const handleExportFavorites = useCallback(() => {
    exportFavoritesJson();
    onNotify({ kind: 'success', title: 'Sauvegarde téléchargée', message: 'Fichier JSON exporté avec succès.' });
  }, [onNotify]);

  const handleImportFavorites = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = evt.target?.result as string;
      if (!content) return;
      const res = importFavoritesJson(content);
      if (res.success) {
        setSavedProches(readSavedProches());
        onNotify({ kind: 'success', title: 'Restauré avec succès', message: `${res.count} favoris restaurés.` });
      } else {
        onNotify({ kind: 'pending', title: 'Erreur', message: res.error || 'Fichier invalide.' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }, [onNotify]);

  const handleGroupChange = useCallback((id: string, group: string) => {
    const next = updateProcheGroup(id, group);
    setSavedProches(next);
  }, []);

  const filteredSavedProches = useMemo(() => {
    return savedProches.filter((item) => {
      if (favoriteGroupFilter !== 'all' && (item.groupe || 'Famille') !== favoriteGroupFilter) {
        return false;
      }
      if (favoriteSearchQuery.trim()) {
        const q = favoriteSearchQuery.trim().toLowerCase();
        const parts = getBilingualDisplayParts(item);
        const fullName = `${parts.primaryLine.prenom} ${parts.primaryLine.nom} ${parts.secondaryLine?.prenom ?? ''} ${parts.secondaryLine?.nom ?? ''} ${item.carre}`.toLowerCase();
        if (!fullName.includes(q)) return false;
      }
      return true;
    });
  }, [savedProches, favoriteGroupFilter, favoriteSearchQuery]);

  // Map focus zone (independent of search form so clicking a matching zone zooms right to it)
  const [focusedCarre, setFocusedCarre] = useState('all');

  const [selectedTombeId, setSelectedTombeId] = useState<string | null>(initialSelectedId ?? null);
  const [mobilePanel, setMobilePanel] = useState<'list' | 'map'>('list');

  // Direct-on-map contribution workflow state
  const [contributeMode, setContributeMode] = useState(false);
  const [spotlightCarre, setSpotlightCarre] = useState<string | null>(null);
  const [draftPin, setDraftPin] = useState<DraftPin | null>(null);
  const [targetUnnamedTombe, setTargetUnnamedTombe] = useState<Tombe | null>(null);
  const [unnamedInSpotlight, setUnnamedInSpotlight] = useState<Tombe[]>([]);
  const [mapZoom, setMapZoom] = useState<number>(CEMETERY_DEFAULT_ZOOM);
  const [mobileDraftFormOpen, setMobileDraftFormOpen] = useState(false);

  // Geolocation & pedestrian guidance state
  const [userPosition, setUserPosition] = useState<GpsPosition | null>(null);
  const [guidanceActive, setGuidanceActive] = useState(false);
  const [guidanceError, setGuidanceError] = useState<string | null>(null);
  const [locatingUser, setLocatingUser] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (initialSelectedId) {
      setSelectedTombeId(initialSelectedId);
      setMobilePanel('map');
    }
  }, [initialSelectedId]);

  useEffect(() => {
    const handlePageHide = () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      handlePageHide();
    };
  }, []);

  // Load unnamed graves ONLY when zoomed tightly (>= 18) inside a specific Carré in contribute mode
  useEffect(() => {
    if (!contributeMode || !spotlightCarre || mapZoom < 18) {
      setUnnamedInSpotlight([]);
      return;
    }

    const baseCarre = extractBaseCarreName(spotlightCarre);
    const controller = new AbortController();
    fetch(phpTableUrl('tombes', { statut: 'non_identifiee', limit: 200 }), {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((rows) => {
        if (Array.isArray(rows)) {
          const mapped = rows
            .map((r) => mapRowToTombe(r as Record<string, unknown>))
            .filter((t) => extractBaseCarreName(t.carre) === baseCarre);
          setUnnamedInSpotlight(mapped);
        }
      })
      .catch(() => {
        // Ignore abort / offline error
      });

    return () => controller.abort();
  }, [contributeMode, spotlightCarre, mapZoom]);

  const savedProcheIds = useMemo(
    () => new Set(savedProches.map((item) => item.id)),
    [savedProches],
  );

  const handleToggleFavorite = useCallback(
    (tombe: Tombe) => {
      const parts = getBilingualDisplayParts(tombe);
      const displayName = `${parts.primaryLine.prenom} ${parts.primaryLine.nom}`.trim();
      if (savedProcheIds.has(tombe.id)) {
        const next = removeProche(tombe.id);
        setSavedProches(next);
        onNotify({
          kind: 'success',
          title: lang === 'ar' ? 'تمت الإزالة من أقاربي المحفوظين' : 'Retiré de Mes proches',
          message: `${displayName} (${formatZone(tombe.carre)})`,
        });
        return;
      }

      const res = saveProche(tombe);
      setSavedProches(res.list);
      if (res.status === 'limit_reached') {
        onNotify({
          kind: 'pending',
          title: t('savedProchesTitle'),
          message: t('savedProchesLimitMsg'),
        });
      } else {
        onNotify({
          kind: 'success',
          title: lang === 'ar' ? 'تم الحفظ في أقاربي المحفوظين' : 'Enregistré dans Mes proches',
          message: `${displayName} · ${formatZone(tombe.carre)} (${res.list.length}/${MAX_SAVED_PROCHES})`,
        });
      }
    },
    [savedProcheIds, onNotify, lang, formatZone, t],
  );

  const handleRemoveFavorite = useCallback((id: string) => {
    setSavedProches(removeProche(id));
  }, []);

  const displayedTombes = useMemo(() => {
    if (focusedCarre === 'all') return tombes;
    const inside = tombes.filter((item) => item.carre === focusedCarre);
    return inside.length > 0 ? inside : tombes;
  }, [tombes, focusedCarre]);

  const selectedTombe = useMemo(
    () =>
      tombes.find((item) => item.id === selectedTombeId) ??
      savedProches.find((item) => item.id === selectedTombeId) ??
      null,
    [tombes, savedProches, selectedTombeId],
  );

  useEffect(() => {
    if (!guidanceActive || !selectedTombe || contributeMode) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    }
  }, [guidanceActive, selectedTombe, contributeMode]);

  const mapTombes = useMemo(() => {
    if (selectedTombe && !tombes.some((item) => item.id === selectedTombe.id)) {
      return [selectedTombe, ...tombes];
    }
    return tombes;
  }, [tombes, selectedTombe]);

  const handleSubmitSearch = (e: FormEvent) => {
    e.preventDefault();
    const cleanedNom = nomInput.trim();
    if (cleanedNom.length < 2) {
      setValidationError(t('minSurnameError'));
      return;
    }
    setValidationError(null);
    setSelectedTombeId(null);
    setFocusedCarre(carreFilter);

    onSearch({
      nom: cleanedNom,
      prenom: prenomInput.trim() || undefined,
      carre: carreFilter !== 'all' ? carreFilter : undefined,
      region: regionFilter !== 'all' ? regionFilter : undefined,
      annee: /^\d{4}$/.test(yearInput.trim()) ? yearInput.trim() : undefined,
    });
  };

  const handleResetAll = () => {
    setNomInput('');
    setPrenomInput('');
    setCarreFilter('all');
    setRegionFilter('all');
    setYearInput('');
    setFocusedCarre('all');
    setValidationError(null);
    setSelectedTombeId(null);
    stopGuidance();
    onClearSearch();
  };

  const stopGuidance = useCallback(() => {
    setGuidanceActive(false);
    setGuidanceError(null);
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const startGuidance = useCallback(() => {
    if (!navigator.geolocation) {
      setGuidanceActive(true);
      setGuidanceError(
        lang === 'ar'
          ? 'تحديد الموقع غير متاح على هذا الجهاز. استخدم خرائط Google.'
          : 'La géolocalisation n’est pas disponible sur cet appareil. Utilisez Google Maps.',
      );
      return;
    }

    setGuidanceActive(true);
    setGuidanceError(null);
    setMobilePanel('map');

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setUserPosition({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          heading:
            typeof pos.coords.heading === 'number' && Number.isFinite(pos.coords.heading)
              ? pos.coords.heading
              : null,
          speed:
            typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed)
              ? pos.coords.speed
              : null,
          timestamp: pos.timestamp,
        });
        setGuidanceError(null);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGuidanceError(
            lang === 'ar'
              ? 'تم رفض صلاحية GPS. يرجى تفعيل الموقع أو استخدام خرائط Google.'
              : 'Accès GPS refusé. Autorisez la localisation ou ouvrez Google Maps.',
          );
        } else {
          setGuidanceError(
            lang === 'ar'
              ? 'إشارة GPS غير متاحة مؤقتًا. يمكنك فتح المسار عبر خرائط Google.'
              : 'Signal GPS temporairement indisponible. Vous pouvez ouvrir Google Maps.',
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 2000,
      },
    );
  }, [lang]);

  const handleLocateOnce = useCallback(() => {
    if (!navigator.geolocation) {
      setGuidanceError(
        lang === 'ar'
          ? 'المتصفح لا يدعم تحديد الموقع GPS.'
          : 'Géolocalisation non prise en charge par ce navigateur.',
      );
      return;
    }
    setLocatingUser(true);
    setGuidanceError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextPos: GpsPosition = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          heading:
            typeof pos.coords.heading === 'number' && Number.isFinite(pos.coords.heading)
              ? pos.coords.heading
              : null,
          speed:
            typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed)
              ? pos.coords.speed
              : null,
          timestamp: pos.timestamp,
        };
        setUserPosition(nextPos);
        const detected = detectCemeteryLocation(
          nextPos.latitude,
          nextPos.longitude,
          currentCemetery.zones,
          currentCemetery.perimeter,
          currentCemetery.center,
        );
        if (detected.insideCemetery) {
          setFocusedCarre(detected.carre);
        }
        setMobilePanel('map');
        setLocatingUser(false);
      },
      (err) => {
        setLocatingUser(false);
        setGuidanceError(
          err.code === err.PERMISSION_DENIED
            ? lang === 'ar'
              ? 'تم رفض الوصول إلى GPS. اسمح بالموقع لتحديد مربعك.'
              : 'Accès GPS refusé. Autorisez la localisation pour détecter votre carré.'
            : lang === 'ar'
              ? 'إشارة GPS غير متاحة حاليًا.'
              : 'Signal GPS indisponible pour le moment.',
        );
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  }, [lang, currentCemetery]);

  // Direct-on-map contribution handlers
  const handleStartContributeMode = useCallback(
    (initialCarre?: string) => {
      stopGuidance();
      setSelectedTombeId(null);
      setContributeMode(true);
      setSpotlightCarre(initialCarre ?? null);
      setDraftPin(null);
      setTargetUnnamedTombe(null);
      setMobileDraftFormOpen(false);
      setMobilePanel('map');
    },
    [stopGuidance],
  );

  const handleCancelContributeMode = useCallback(() => {
    setContributeMode(false);
    setSpotlightCarre(null);
    setDraftPin(null);
    setTargetUnnamedTombe(null);
    setUnnamedInSpotlight([]);
    setMobileDraftFormOpen(false);
  }, []);

  const handleSelectSpotlightCarre = useCallback((carreName: string) => {
    setSpotlightCarre(carreName);
    setDraftPin(null);
    setTargetUnnamedTombe(null);
    setMobileDraftFormOpen(false);
  }, []);

  const handlePlaceDraftPin = useCallback(
    (lat: number, lng: number) => {
      const detected = detectCemeteryLocation(
        lat,
        lng,
        currentCemetery.zones,
        currentCemetery.perimeter,
        currentCemetery.center,
      );
      if (!detected.insideCemetery) {
        setGuidanceError(t('outsideCemeteryBlocked'));
        return;
      }
      setGuidanceError(null);
      setTargetUnnamedTombe(null);
      setDraftPin({ lat, lng, accuracy: null });
      setSpotlightCarre(detected.carre);
      setMobileDraftFormOpen(true);
    },
    [t, currentCemetery],
  );

  const handleSelectCrescentSlot = useCallback(
    (carreName: string, lat: number, lng: number) => {
      stopGuidance();
      setSelectedTombeId(null);
      setContributeMode(true);
      setSpotlightCarre(carreName);
      setTargetUnnamedTombe(null);
      setDraftPin({ lat, lng, accuracy: null });
      setMobileDraftFormOpen(true);
      setMobilePanel('map');
    },
    [stopGuidance],
  );

  const handleSelectUnnamedTombe = useCallback(
    (tombe: Tombe) => {
      stopGuidance();
      setSelectedTombeId(null);
      setContributeMode(true);
      setSpotlightCarre(tombe.carre);
      setTargetUnnamedTombe(tombe);
      setDraftPin({ lat: tombe.latitude, lng: tombe.longitude, accuracy: null });
      setMobileDraftFormOpen(true);
      setMobilePanel('map');
    },
    [stopGuidance],
  );

  const handleUseGpsForDraft = useCallback(() => {
    if (!navigator.geolocation) {
      setGuidanceError(
        lang === 'ar'
          ? 'المتصفح لا يدعم تحديد الموقع GPS.'
          : 'Géolocalisation non prise en charge par ce navigateur.',
      );
      return;
    }
    setLocatingUser(true);
    setGuidanceError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Math.round(pos.coords.accuracy);
        const detected = detectCemeteryLocation(
          lat,
          lng,
          currentCemetery.zones,
          currentCemetery.perimeter,
          currentCemetery.center,
        );
        if (!detected.insideCemetery) {
          setLocatingUser(false);
          setGuidanceError(t('outsideCemeteryBlocked'));
          return;
        }
        setSpotlightCarre(detected.carre);
        setDraftPin({ lat, lng, accuracy });
        setMobileDraftFormOpen(true);
        setLocatingUser(false);
      },
      (err) => {
        setLocatingUser(false);
        setGuidanceError(
          err.code === err.PERMISSION_DENIED
            ? lang === 'ar'
              ? 'تم رفض الوصول إلى GPS. اضغط مباشرة على الخريطة لتحديد القبر.'
              : 'Accès GPS refusé. Cliquez directement sur la carte pour placer la tombe.'
            : lang === 'ar'
              ? 'إشارة GPS غير متاحة. اضغط مباشرة داخل المربع.'
              : 'Signal GPS indisponible. Cliquez directement sur la carte du cimetière.',
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  }, [lang, t, currentCemetery]);

  const handleUpdateDraftPin = useCallback(
    (pin: DraftPin) => {
      const detected = detectCemeteryLocation(
        pin.lat,
        pin.lng,
        currentCemetery.zones,
        currentCemetery.perimeter,
        currentCemetery.center,
      );
      if (!detected.insideCemetery) {
        setGuidanceError(t('outsideCemeteryBlocked'));
        return;
      }
      setGuidanceError(null);
      setDraftPin(pin);
      setSpotlightCarre(detected.carre);
    },
    [t, currentCemetery],
  );

  const userDetectedZone = useMemo(
    () =>
      userPosition
        ? detectCemeteryLocation(
            userPosition.latitude,
            userPosition.longitude,
            currentCemetery.zones,
            currentCemetery.perimeter,
            currentCemetery.center,
          )
        : null,
    [userPosition, currentCemetery],
  );

  const handleSelectTombe = useCallback((tombe: Tombe) => {
    setSelectedTombeId(tombe.id);
    setFocusedCarre(tombe.carre);
    setMobilePanel('map');
  }, []);

  const handleFocusMatchingZone = useCallback((carreName: string) => {
    setFocusedCarre((prev) => (prev === carreName ? 'all' : carreName));
    setMobilePanel('map');
  }, []);

  const handleZoneClickOnMap = useCallback((carreName: string) => {
    setFocusedCarre((prev) => (prev === carreName ? 'all' : carreName));
  }, []);

  const hasFormInput =
    nomInput.trim().length > 0 ||
    prenomInput.trim().length > 0 ||
    carreFilter !== 'all' ||
    regionFilter !== 'all' ||
    yearInput.trim().length > 0 ||
    hasSearched;

  const ChevronIcon = dir === 'rtl' ? ChevronLeft : ChevronRight;

  if (visibleCemeteryIds && visibleCemeteryIds.length === 0) {
    return (
      <main className="max-w-3xl mx-auto w-full flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full bg-white border border-[#E4E2DC] rounded-3xl p-6 sm:p-10 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] text-[#92400E] flex items-center justify-center mx-auto">
            <MapPin className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#18181B]">
            {lang === 'ar'
              ? 'لا توجد مقبرة منشورة حاليًا'
              : 'Aucun cimetière actuellement affiché'}
          </h1>
          <p className="text-sm text-[#52525B] leading-relaxed max-w-xl mx-auto">
            {lang === 'ar'
              ? 'قام المشرف بإخفاء المقابر مؤقتًا. يتعذر البحث أو استكشاف الخريطة أو إضافة القبور حتى تتم إعادة تفعيل مقبرة واحدة على الأقل.'
              : 'Les cimetières ont été temporairement masqués par l’administrateur. La consultation de la carte, la recherche et la contribution sont suspendues jusqu’à ce qu’un cimetière soit réactivé.'}
          </p>
          {onOpenAbout && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenAbout}
                className="inline-flex items-center justify-center px-5 py-2.5 bg-[#14532D] hover:bg-[#166534] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
              >
                {lang === 'ar' ? 'حول المشروع والتواصل' : 'À propos & Contact'}
              </button>
            </div>
          )}
        </div>
      </main>
    );
  }

  return (
    <div className="max-w-[1600px] mx-auto w-full flex-1 flex flex-col">
      {/* Mobile View Switcher (Recherche vs Carte) */}
      <div className="lg:hidden px-4 py-2.5 bg-white border-b border-[#E4E2DC] flex items-center justify-between gap-3">
        <div className="text-xs text-[#52525B] tabular-nums">
          {hasSearched
            ? `${tombes.length} ${tombes.length > 1 ? t('resultsFoundPlural') : t('resultsFoundSingle')}`
            : t('cemeteryTitle')}
        </div>
        <div className="flex items-center p-1 bg-[#EFECE6] rounded-lg">
          <button
            type="button"
            onClick={() => setMobilePanel('list')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md min-h-[36px] cursor-pointer ${
              mobilePanel === 'list' ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B]'
            }`}
          >
            <List className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('listTab')}</span>
          </button>
          <button
            type="button"
            onClick={() => setMobilePanel('map')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md min-h-[36px] cursor-pointer ${
              mobilePanel === 'map' ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B]'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('mapTab')}</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[440px_1fr] xl:grid-cols-[470px_1fr] min-h-[calc(100vh-4rem)]">
        {/* Left Sidebar: Quick Direct Contribution Panel OR Privacy-First Search */}
        <aside
          className={`bg-[#F7F6F2] border-e border-[#E4E2DC] flex flex-col lg:max-h-[calc(100vh-4rem)] ${
            mobilePanel === 'list' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {contributeMode ? (
            <div className="flex-1 overflow-y-auto p-4 pb-24 lg:pb-6">
              <QuickContributePanel
                idPrefix="quick-desktop"
                isPanelVisible={isDesktop}
                spotlightCarre={spotlightCarre}
                draftPin={draftPin}
                targetUnnamedTombe={targetUnnamedTombe}
                onClearTargetUnnamed={() => setTargetUnnamedTombe(null)}
                onChangeCarre={() => {
                  setSpotlightCarre(null);
                  setDraftPin(null);
                  setTargetUnnamedTombe(null);
                }}
                onUseGps={handleUseGpsForDraft}
                onUpdateDraftPin={handleUpdateDraftPin}
                gpsLoading={locatingUser}
                gpsError={guidanceError}
                onCancel={handleCancelContributeMode}
                onCreated={(created) => {
                  onContributionAdded(created);
                  setTargetUnnamedTombe(null);
                  setFocusedCarre(created.carre);
                }}
                onNotify={onNotify}
                selectedCemeteryId={selectedCemeteryId}
                onAddAnotherInSameCarre={() => {
                  setDraftPin(null);
                  setTargetUnnamedTombe(null);
                  setMobileDraftFormOpen(false);
                }}
              />
            </div>
          ) : (
            <>
              {/* Privacy-First Surname Search Header */}
              <div className="p-4 sm:p-5 bg-white border-b border-[#E4E2DC] space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h1 className="font-display text-xl font-semibold text-[#18181B]">
                      {lang === 'ar' ? currentCemetery.nomAr : currentCemetery.nomFr}
                    </h1>
                    <p className="text-xs text-[#52525B] mt-0.5">
                      {lang === 'ar' ? currentCemetery.descriptionAr : currentCemetery.descriptionFr}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleLocateOnce}
                    disabled={locatingUser}
                    className="inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[38px] bg-[#14532D]/10 hover:bg-[#14532D]/15 text-[#14532D] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
                    title={t('locateMeTitle')}
                  >
                    <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{locatingUser ? t('gpsLoadingShort') : t('myGpsZone')}</span>
                  </button>
                </div>

                {/* Privacy-First Search Form */}
                <form onSubmit={handleSubmitSearch} className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="search-surname"
                        className="block text-[11px] font-semibold text-[#27272A] mb-1"
                      >
                        {t('surnameLabel')}
                      </label>
                      <ArabicAssistInput
                        id="search-surname"
                        value={nomInput}
                        onChange={(val) => {
                          setNomInput(val);
                          if (validationError) setValidationError(null);
                        }}
                        placeholder={t('surnamePlaceholder')}
                        autoComplete="family-name"
                        inputMode="search"
                        startIcon={<Search className="w-4 h-4 text-[#52525B]" aria-hidden="true" />}
                        inputClassName="w-full min-h-[42px] ps-9 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] placeholder:text-[#71717A] focus:outline-none focus:border-[#14532D] focus:bg-white transition-colors"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="search-firstname"
                        className="block text-[11px] font-semibold text-[#27272A] mb-1"
                      >
                        {t('firstNameLabel')}
                      </label>
                      <ArabicAssistInput
                        id="search-firstname"
                        value={prenomInput}
                        onChange={setPrenomInput}
                        placeholder={t('firstNamePlaceholder')}
                        autoComplete="given-name"
                        inputMode="search"
                        inputClassName="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] placeholder:text-[#71717A] focus:outline-none focus:border-[#14532D] focus:bg-white transition-colors"
                      />
                    </div>
                  </div>

                  {/* Optional refinement filters (collapsible on mobile, ±2 yrs & Carré 1..103) */}
                  {(() => {
                    const activeRefineCount =
                      (carreFilter !== 'all' ? 1 : 0) +
                      (regionFilter !== 'all' ? 1 : 0) +
                      (/^\d{4}$/.test(yearInput.trim()) ? 1 : 0);
                    return (
                      <div className="space-y-2">
                        <div className="sm:hidden flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setFiltersExpanded((prev) => !prev)}
                            aria-expanded={filtersExpanded}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                              filtersExpanded || activeRefineCount > 0
                                ? 'bg-[#14532D]/10 border-[#14532D]/35 text-[#14532D]'
                                : 'bg-[#F7F6F2] border-[#D4D0C5] text-[#27272A]'
                            }`}
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{t('refineFiltersBtn')}</span>
                            {activeRefineCount > 0 && (
                              <span className="px-1.5 py-0.2 bg-[#14532D] text-white rounded text-[10px] tabular-nums">
                                {activeRefineCount}
                              </span>
                            )}
                          </button>
                          <span className="text-[11px] text-[#71717A]">
                            {t('approxDeathYearLabel')} · {t('carreNumberLabel')}
                          </span>
                        </div>

                        <div
                          className={`${
                            filtersExpanded ? 'grid' : 'hidden sm:grid'
                          } grid-cols-1 sm:grid-cols-3 gap-2`}
                        >
                          <div>
                            <label htmlFor="search-carre" className="sr-only">
                              {t('carreNumberLabel')}
                            </label>
                            <select
                              id="search-carre"
                              value={carreFilter}
                              onChange={(e) => setCarreFilter(e.target.value)}
                              aria-label={t('carreNumberLabel')}
                              title={t('carreNumberLabel')}
                              className="w-full min-h-[38px] px-2 py-1.5 bg-white border border-[#D4D0C5] rounded-lg text-xs font-medium text-[#18181B] focus:outline-none focus:border-[#14532D]"
                            >
                              <option value="all">
                                {t('allCarres')} ({currentCemetery.zones.length})
                              </option>
                              {currentCemetery.zones.map((z) => (
                                <option key={z.id} value={z.name}>
                                  {formatZone(z.name)}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label htmlFor="search-region" className="sr-only">
                              {t('allSectors')}
                            </label>
                            <select
                              id="search-region"
                              value={regionFilter}
                              onChange={(e) => setRegionFilter(e.target.value)}
                              aria-label={t('allSectors')}
                              className="w-full min-h-[38px] px-2 py-1.5 bg-white border border-[#D4D0C5] rounded-lg text-xs font-medium text-[#18181B] focus:outline-none focus:border-[#14532D]"
                            >
                              <option value="all">{t('allSectors')}</option>
                              {REGION_BASE_OPTIONS.map((r) => (
                                <option key={r} value={r}>
                                  {formatZone(r)}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label htmlFor="search-death-year" className="sr-only">
                              {t('approxDeathYearLabel')}
                            </label>
                            <input
                              id="search-death-year"
                              type="text"
                              inputMode="numeric"
                              maxLength={4}
                              value={yearInput}
                              onChange={(e) => setYearInput(e.target.value.replace(/[^\d]/g, ''))}
                              placeholder={t('approxDeathYearPlaceholder')}
                              aria-label={t('approxDeathYearLabel')}
                              title={t('approxDeathYearLabel')}
                              className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-[#D4D0C5] rounded-lg text-xs font-medium text-[#18181B] tabular-nums placeholder:text-[#71717A] focus:outline-none focus:border-[#14532D]"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <p className="text-[11px] text-[#52525B] leading-snug">{t('phoneticHint')}</p>

                  {validationError && (
                    <p className="text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#DC2626]/30 rounded-lg px-3 py-2">
                      {validationError}
                    </p>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 min-h-[44px] px-4 py-2 bg-[#14532D] hover:bg-[#166534] text-white text-xs sm:text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{loading ? t('searching') : t('launchSearch')}</span>
                    </button>

                    {hasFormInput && (
                      <button
                        type="button"
                        onClick={handleResetAll}
                        className="min-h-[44px] px-3 py-2 bg-white hover:bg-[#F4F3EE] border border-[#D4D0C5] text-[#27272A] text-xs font-semibold rounded-xl inline-flex items-center gap-1 cursor-pointer shrink-0"
                        title={t('reset')}
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t('reset')}</span>
                      </button>
                    )}
                  </div>
                </form>

                {/* Direct CTA to contribute on map + Download Offline Map & QR Code */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleStartContributeMode(focusedCarre !== 'all' ? focusedCarre : undefined)
                    }
                    className="w-full min-h-[40px] px-3 py-2 bg-[#F7F6F2] hover:bg-[#EFECE6] border border-[#D4D0C5] text-[#14532D] text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {focusedCarre !== 'all'
                        ? `${t('addInCarre')} ${formatZone(focusedCarre)}`
                        : t('addDirectlyOnMap')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setExportTargetTombe(null);
                      setExportModalOpen(true);
                    }}
                    className="w-full min-h-[40px] px-3 py-2 bg-white hover:bg-[#F7F6F2] border border-[#14532D]/35 text-[#14532D] text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <QrCode className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{t('downloadMapQrBtn')}</span>
                  </button>
                </div>

                {userDetectedZone && (
                  <div className="text-xs bg-[#F7F6F2] border border-[#E4E2DC] rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                    <span className="text-[#18181B]">
                      {userDetectedZone.insideCemetery ? (
                        <>
                          GPS : <strong>{formatZone(userDetectedZone.carre)}</strong> ·{' '}
                          {formatZone(userDetectedZone.regionCarre)}
                        </>
                      ) : (
                        <>
                          {t('outsideCemeteryPrefix')}{' '}
                          {formatDistance(userDetectedZone.distanceToCemeteryMeters)} ·{' '}
                          <strong>{formatZone(userDetectedZone.carre)}</strong>
                        </>
                      )}
                    </span>
                  </div>
                )}

                {guidanceError && !guidanceActive && (
                  <p className="text-xs text-[#991B1B]">{guidanceError}</p>
                )}
              </div>

              {/* Scrollable Results, Matching Zones & Selected Detail */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 pb-24 lg:pb-6">
                {error && (
                  <div className="p-3.5 bg-white border border-[#DC2626]/40 rounded-xl text-xs text-[#991B1B]">
                    {error}
                  </div>
                )}

                {selectedTombe && (
                  <div className="hidden lg:block">
                    <DeceasedDetailCard
                      idPrefix="detail-desktop"
                      isPanelVisible={isDesktop}
                      tombe={selectedTombe}
                      landmarks={activeLandmarks}
                      alleys={activeAlleys}
                      guidanceActive={guidanceActive}
                      onStartGuidance={startGuidance}
                      onStopGuidance={stopGuidance}
                      onTombeUpdated={onTombeUpdated}
                      onNotify={onNotify}
                      onReportIssue={onReportIssue}
                      isSavedFavorite={savedProcheIds.has(selectedTombe.id)}
                      onToggleFavorite={handleToggleFavorite}
                      onExportOffline={(target) => {
                        setExportTargetTombe(target);
                        setExportModalOpen(true);
                      }}
                      onClose={() => {
                        stopGuidance();
                        setSelectedTombeId(null);
                      }}
                    />
                  </div>
                )}

                {/* Video Guides Quick Banner Cards */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setVideoInitialTab('contribute');
                      setVideoModalOpen(true);
                    }}
                    className="p-3 bg-gradient-to-br from-[#14532D]/10 to-[#14532D]/5 hover:from-[#14532D]/15 hover:to-[#14532D]/10 border border-[#14532D]/30 rounded-2xl text-start cursor-pointer transition-all space-y-1 shadow-sm"
                  >
                    <div className="w-7 h-7 rounded-lg bg-[#14532D] text-white flex items-center justify-center">
                      <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    </div>
                    <p className="text-xs font-bold text-[#14532D]">{t('videoGuideContributeTitle')}</p>
                    <p className="text-[10px] text-[#52525B]">{lang === 'ar' ? 'شاهد فيديو الإرشاد' : 'Guide vidéo · 45s'}</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setVideoInitialTab('search');
                      setVideoModalOpen(true);
                    }}
                    className="p-3 bg-gradient-to-br from-blue-600/10 to-blue-600/5 hover:from-blue-600/15 hover:to-blue-600/10 border border-blue-600/30 rounded-2xl text-start cursor-pointer transition-all space-y-1 shadow-sm"
                  >
                    <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center">
                      <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    </div>
                    <p className="text-xs font-bold text-blue-900">{t('videoGuideSearchFavoritesTitle')}</p>
                    <p className="text-[10px] text-[#52525B]">{lang === 'ar' ? 'شاهد فيديو البحث' : 'Guide vidéo · 45s'}</p>
                  </button>
                </div>

                {/* « Mes favoris (Hors ligne) » (Up to 50, groups, sync, offline map preloading, export/import) */}
                <section
                  aria-label={t('savedProchesTitle')}
                  className="p-3.5 bg-white border border-[#14532D]/25 rounded-2xl space-y-3 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Bookmark className="w-4 h-4 text-[#14532D] fill-current shrink-0" aria-hidden="true" />
                      <h2 className="text-xs font-bold text-[#18181B] truncate">
                        {t('savedProchesTitle')}
                      </h2>
                    </div>
                    <span className="text-xs font-bold text-[#14532D] tabular-nums shrink-0 bg-[#14532D]/10 px-2 py-0.5 rounded-full">
                      {savedProches.length} / {MAX_SAVED_PROCHES}
                    </span>
                  </div>

                  {/* Online / Offline status badge & Sync */}
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#F4F3EE] rounded-xl text-xs font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-600 animate-pulse' : 'bg-amber-600'}`} />
                      <span className={isOnline ? 'text-emerald-800 font-semibold' : 'text-amber-800 font-semibold'}>
                        {isOnline ? t('onlineStatusLive') : t('onlineStatusOffline')}
                      </span>
                    </span>
                    {isOnline && (
                      <button
                        type="button"
                        onClick={handleSyncFavorites}
                        disabled={syncingFavorites}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#14532D] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3 h-3 ${syncingFavorites ? 'animate-spin' : ''}`} aria-hidden="true" />
                        <span>{t('syncFavoritesBtn')}</span>
                      </button>
                    )}
                  </div>

                  <p className="text-[11px] text-[#52525B] leading-relaxed">{t('savedProchesHint')}</p>

                  {savedProches.length > 0 && (
                    <div className="space-y-2 pt-1">
                      {/* Search & Group filters */}
                      <div className="space-y-1.5">
                        <div className="relative">
                          <Search className="absolute start-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#71717A]" aria-hidden="true" />
                          <input
                            type="text"
                            value={favoriteSearchQuery}
                            onChange={(e) => setFavoriteSearchQuery(e.target.value)}
                            placeholder={lang === 'ar' ? 'بحث في المفضلة...' : 'Filtrer les favoris...'}
                            className="w-full pl-8 pr-3 py-1.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-xs text-[#18181B] placeholder-[#71717A] focus:outline-none focus:border-[#14532D]"
                          />
                        </div>

                        <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none">
                          {['all', 'Famille', 'Proches', 'Visite du vendredi'].map((grp) => {
                            const label =
                              grp === 'all'
                                ? t('allGroups')
                                : grp === 'Famille'
                                  ? t('groupFamille')
                                  : grp === 'Proches'
                                    ? t('groupProches')
                                    : t('groupFriday');
                            const active = favoriteGroupFilter === grp;
                            return (
                              <button
                                key={grp}
                                type="button"
                                onClick={() => setFavoriteGroupFilter(grp)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                                  active
                                    ? 'bg-[#14532D] text-white'
                                    : 'bg-[#F4F3EE] text-[#52525B] hover:bg-[#E4E2DC]'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Favorites List */}
                      <ul className="divide-y divide-[#EFECE6] border border-[#E4E2DC] rounded-xl overflow-hidden max-h-[280px] overflow-y-auto">
                        {filteredSavedProches.length === 0 ? (
                          <li className="p-4 text-center text-xs text-[#71717A]">
                            {lang === 'ar' ? 'لا توجد نتائج مطابقة لهذه المجموعة.' : 'Aucun favori ne correspond à ce filtre.'}
                          </li>
                        ) : (
                          filteredSavedProches.map((fav) => {
                            const isSelected = selectedTombe?.id === fav.id;
                            const favParts = getBilingualDisplayParts(fav);
                            const currentGroup = fav.groupe || 'Famille';
                            return (
                              <li
                                key={fav.id}
                                className={`p-2.5 space-y-1.5 ${
                                  isSelected ? 'bg-[#14532D]/[0.08]' : 'bg-[#F7F6F2]/60 hover:bg-[#F7F6F2]'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleSelectTombe(fav)}
                                    className="flex-1 min-w-0 text-start cursor-pointer space-y-0.5"
                                  >
                                    <p
                                      dir={favParts.primaryLine.dir}
                                      lang={favParts.primaryLine.lang}
                                      className="text-xs font-bold text-[#18181B] truncate"
                                    >
                                      {favParts.primaryLine.prenom} {favParts.primaryLine.nom}
                                    </p>
                                    {favParts.secondaryLine && (
                                      <p
                                        dir={favParts.secondaryLine.dir}
                                        lang={favParts.secondaryLine.lang}
                                        className="text-[11px] text-[#52525B] truncate"
                                      >
                                        {favParts.secondaryLine.prenom} {favParts.secondaryLine.nom}
                                      </p>
                                    )}
                                    <p className="text-[11px] text-[#14532D] font-medium truncate">
                                      {formatZone(fav.carre)} · {formatZone(fav.regionCarre)}
                                    </p>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleRemoveFavorite(fav.id)}
                                    className="p-1.5 text-[#71717A] hover:text-[#991B1B] cursor-pointer shrink-0"
                                    aria-label={t('close')}
                                    title={t('close')}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </div>

                                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E4E2DC]/60">
                                  <div className="flex items-center gap-1">
                                    <Folder className="w-3 h-3 text-[#14532D]" aria-hidden="true" />
                                    <select
                                      value={currentGroup}
                                      onChange={(e) => handleGroupChange(fav.id, e.target.value)}
                                      className="text-[10px] font-semibold bg-white border border-[#D4D0C5] rounded-md px-1.5 py-0.5 text-[#18181B] cursor-pointer focus:outline-none"
                                    >
                                      <option value="Famille">{t('groupFamille')}</option>
                                      <option value="Proches">{t('groupProches')}</option>
                                      <option value="Visite du vendredi">{t('groupFriday')}</option>
                                    </select>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => handleSelectTombe(fav)}
                                    className="text-[11px] font-semibold text-[#14532D] hover:underline cursor-pointer"
                                  >
                                    {lang === 'ar' ? 'عرض على الخريطة' : 'Voir sur la carte'}
                                  </button>
                                </div>
                              </li>
                            );
                          })
                        )}
                      </ul>
                    </div>
                  )}

                  {/* Export & Import Backup Actions */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E4E2DC]">
                    <button
                      type="button"
                      onClick={handleExportFavorites}
                      className="min-h-[36px] px-2 py-1.5 bg-[#F4F3EE] hover:bg-[#E4E2DC] text-[#18181B] text-[11px] font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer truncate"
                    >
                      <Download className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t('exportFavoritesBtn')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[36px] px-2 py-1.5 bg-[#F4F3EE] hover:bg-[#E4E2DC] text-[#18181B] text-[11px] font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer truncate"
                    >
                      <Upload className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t('importFavoritesBtn')}</span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json"
                      onChange={handleImportFavorites}
                      className="hidden"
                    />
                  </div>
                </section>

                {!hasSearched ? (
                  <div className="p-5 bg-white border border-[#E4E2DC] rounded-2xl space-y-3">
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-[#14532D]/10 text-[#14532D] flex items-center justify-center shrink-0 mt-0.5">
                        <Lock className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="space-y-1">
                        <h2 className="text-sm font-semibold text-[#18181B]">
                          {t('searchIdleTitle')}
                        </h2>
                        <p className="text-xs text-[#52525B] leading-relaxed">
                          {t('searchPrivacyNote')}
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-[#14532D] bg-[#14532D]/[0.06] border border-[#14532D]/15 rounded-xl px-3 py-2.5 leading-relaxed">
                      {t('searchIdleBody')}
                    </p>
                    {onOpenAbout && (
                      <div className="pt-1 border-t border-[#EFECE6] flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#52525B]">
                          {lang === 'ar'
                            ? 'القانون رقم 18-07 · مبادرة مواطنة مجانية'
                            : 'Loi n° 18-07 · Initiative citoyenne gratuite'}
                        </span>
                        <button
                          type="button"
                          onClick={onOpenAbout}
                          className="text-[11px] font-semibold text-[#14532D] hover:underline whitespace-nowrap cursor-pointer"
                        >
                          {t('navAbout')}
                        </button>
                      </div>
                    )}
                  </div>
                ) : loading ? (
                  <div className="space-y-2.5">
                    {[1, 2, 3].map((n) => (
                      <div
                        key={n}
                        className="h-20 bg-white border border-[#E4E2DC] rounded-xl animate-pulse"
                      />
                    ))}
                  </div>
                ) : tombes.length === 0 ? (
                  <div className="p-6 bg-white border border-[#E4E2DC] rounded-2xl text-center space-y-2.5">
                    <p className="text-sm font-semibold text-[#18181B]">{t('noMatchTitle')}</p>
                    <p className="text-xs text-[#52525B] leading-relaxed">{t('noMatchBody')}</p>
                    <button
                      type="button"
                      onClick={() => handleStartContributeMode()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-xl cursor-pointer mt-1"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t('addDirectlyOnMap')}</span>
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Matching Zones Summary Card */}
                    {matchingZones.length > 0 && (
                      <section
                        aria-label={t('matchingZonesTitle')}
                        className="p-4 bg-[#14532D]/[0.06] border border-[#14532D]/25 rounded-2xl space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-xs font-semibold text-[#14532D] inline-flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{t('matchingZonesTitle')}</span>
                          </h2>
                          <span className="text-[11px] font-semibold text-[#14532D] tabular-nums">
                            {tombes.length}{' '}
                            {tombes.length > 1
                              ? t('resultsFoundPlural')
                              : t('resultsFoundSingle')}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#3F3F46] leading-snug">
                          {t('matchingZonesHint')}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {matchingZones.map((zone) => {
                            const isActive = focusedCarre === zone.carre;
                            return (
                              <button
                                key={zone.carre}
                                type="button"
                                onClick={() => handleFocusMatchingZone(zone.carre)}
                                className={`text-start px-3 py-2.5 rounded-xl border transition-colors min-h-[48px] cursor-pointer ${
                                  isActive
                                    ? 'bg-[#14532D] text-white border-[#14532D] shadow-sm'
                                    : 'bg-white text-[#18181B] border-[#14532D]/25 hover:border-[#14532D]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold truncate">
                                    {formatZone(zone.carre)}
                                  </span>
                                  <span
                                    className={`text-[11px] font-bold tabular-nums shrink-0 ${
                                      isActive ? 'text-white/90' : 'text-[#14532D]'
                                    }`}
                                  >
                                    {zone.count}
                                  </span>
                                </div>
                                {zone.regions.length > 0 && (
                                  <p
                                    className={`text-[10px] truncate mt-0.5 ${
                                      isActive ? 'text-white/80' : 'text-[#52525B]'
                                    }`}
                                  >
                                    {formatZone(zone.regions[0])}
                                  </p>
                                )}
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setExportTargetTombe(null);
                            setExportModalOpen(true);
                          }}
                          className="w-full min-h-[40px] px-3 py-2 bg-white hover:bg-[#F7F6F2] border border-[#14532D]/30 text-[#14532D] text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{t('downloadMapQrBtn')}</span>
                        </button>
                      </section>
                    )}

                    {searchTruncated && (
                      <div className="p-3 rounded-xl bg-[#FEF3C7]/60 border border-[#D97706]/35 text-xs text-[#92400E] leading-relaxed">
                        {t('truncatedResultsNote')}{' '}
                        {searchTotalMatches > tombes.length && (
                          <strong className="tabular-nums">
                            ({tombes.length} / {searchTotalMatches})
                          </strong>
                        )}
                      </div>
                    )}

                    {/* Matching Deceased Records (ONLY matches from the submitted search) */}
                    <ul className="bg-white border border-[#E4E2DC] rounded-xl divide-y divide-[#EFECE6] overflow-hidden">
                      {displayedTombes.map((tombe) => {
                        const isSelected = selectedTombe?.id === tombe.id;
                        const birthFormatted = tombe.dateNaissance
                          ? formatFrenchDate(tombe.dateNaissance)
                          : null;
                        const deathFormatted = tombe.dateDeces
                          ? formatFrenchDate(tombe.dateDeces)
                          : null;
                        const birthYear = extractYear(tombe.dateNaissance);
                        const deathYear = extractYear(tombe.dateDeces);
                        const dateDetailLabel =
                          tombe.statut === 'non_identifiee'
                            ? ''
                            : birthFormatted && deathFormatted
                              ? lang === 'ar'
                                ? `وُلد: ${birthFormatted} · تُوفي: ${deathFormatted}`
                                : `Né(e) le ${birthFormatted} · Décédé(e) le ${deathFormatted}`
                              : deathFormatted
                                ? lang === 'ar'
                                  ? `تُوفي: ${deathFormatted}`
                                  : `Décédé(e) le ${deathFormatted}`
                                : birthFormatted
                                  ? lang === 'ar'
                                    ? `وُلد: ${birthFormatted}`
                                    : `Né(e) le ${birthFormatted}`
                                  : birthYear && deathYear
                                    ? `${birthYear} – ${deathYear}`
                                    : '';

                        const bilingualParts = getBilingualDisplayParts(tombe);
                        return (
                          <li key={tombe.id}>
                            <button
                              type="button"
                              onClick={() => handleSelectTombe(tombe)}
                              className={`w-full text-start px-4 py-3.5 flex items-center justify-between gap-3 transition-colors min-h-[72px] cursor-pointer ${
                                isSelected ? 'bg-[#14532D]/[0.07]' : 'hover:bg-[#F7F6F2]'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                {tombe.statut === 'non_identifiee' ? (
                                  <div className="font-semibold text-[15px] text-[#18181B]">
                                    {t('unnamedTombTitle')}
                                  </div>
                                ) : (
                                  <div className="space-y-0.5 min-w-0">
                                    <div
                                      dir={bilingualParts.primaryLine.dir}
                                      lang={bilingualParts.primaryLine.lang}
                                      className="text-[15px] text-[#18181B] leading-snug"
                                    >
                                      <strong className="font-semibold">
                                        {bilingualParts.primaryLine.prenom} {bilingualParts.primaryLine.nom}
                                      </strong>
                                      {bilingualParts.primaryLine.nomConjoint && (
                                        <>
                                          {' '}
                                          <span className="text-xs font-normal text-[#52525B]">
                                            ({bilingualParts.primaryLine.lang === 'ar' ? 'زوجة' : 'épouse'}{' '}
                                            <strong className="font-semibold text-[#18181B]">
                                              {bilingualParts.primaryLine.nomConjoint}
                                            </strong>
                                            )
                                          </span>
                                        </>
                                      )}
                                    </div>
                                    {bilingualParts.secondaryLine && (
                                      <p
                                        dir={bilingualParts.secondaryLine.dir}
                                        lang={bilingualParts.secondaryLine.lang}
                                        className="text-xs font-medium text-[#52525B] truncate"
                                      >
                                        {bilingualParts.secondaryLine.prenom} {bilingualParts.secondaryLine.nom}
                                        {bilingualParts.secondaryLine.nomConjoint && (
                                          <span className="font-normal">
                                            {' '}
                                            ({bilingualParts.secondaryLine.lang === 'ar' ? 'زوجة' : 'épouse'}{' '}
                                            {bilingualParts.secondaryLine.nomConjoint})
                                          </span>
                                        )}
                                      </p>
                                    )}
                                  </div>
                                )}
                                {tombe.statut !== 'non_identifiee' && tombe.matchedViaSpouse && (
                                  <div className="mt-1">
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-[#14532D]/25 bg-[#14532D]/[0.07] text-[#14532D] text-[11px] font-medium">
                                      {t('matchedViaSpouseBadge')}
                                    </span>
                                  </div>
                                )}
                                {dateDetailLabel && (
                                  <p className="mt-0.5 text-xs font-medium text-[#14532D] tabular-nums">
                                    {dateDetailLabel}
                                  </p>
                                )}
                                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#52525B] tabular-nums">
                                  <span className="font-medium text-[#27272A]">
                                    {formatZone(tombe.carre)}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate max-w-[200px]">
                                    {formatZone(tombe.regionCarre)}
                                  </span>
                                </div>
                                <div className="mt-1 text-[11px] font-medium">
                                  {tombe.statut === 'valide' ? (
                                    <span className="inline-flex items-center gap-1 text-[#14532D]">
                                      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                      <span>{t('statusIdentified')}</span>
                                    </span>
                                  ) : tombe.statut === 'non_identifiee' ? (
                                    <span className="inline-flex items-center gap-1 text-[#52525B]">
                                      <HelpCircle className="w-3 h-3" aria-hidden="true" />
                                      <span>{t('statusUnnamed')}</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[#92400E]">
                                      <Clock className="w-3 h-3" aria-hidden="true" />
                                      <span>{t('statusPending')}</span>
                                    </span>
                                  )}
                                </div>
                              </div>

                              <ChevronIcon
                                className={`w-4 h-4 shrink-0 ${
                                  isSelected ? 'text-[#14532D]' : 'text-[#A1A1AA]'
                                }`}
                                aria-hidden="true"
                              />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
              </div>
            </>
          )}
        </aside>

        {/* Right Interactive Map Column */}
        <section
          aria-label={t('cemeteryTitle')}
          className={`relative flex-1 min-h-[calc(100vh-11rem)] lg:min-h-[calc(100vh-4rem)] ${
            mobilePanel === 'map' ? 'block' : 'hidden lg:block'
          }`}
        >
          <CemeteryMap
            tombes={mapTombes}
            landmarks={activeLandmarks}
            alleys={activeAlleys}
            unnamedInSpotlight={unnamedInSpotlight}
            matchingZones={matchingZones}
            selectedTombe={selectedTombe}
            onSelectTombe={handleSelectTombe}
            onSelectUnnamedTombe={handleSelectUnnamedTombe}
            onZoomChange={setMapZoom}
            userPosition={userPosition}
            guidanceActive={guidanceActive}
            guidanceError={guidanceError}
            onStopGuidance={stopGuidance}
            onLocateUser={handleLocateOnce}
            locatingUser={locatingUser}
            activeCarreFilter={focusedCarre}
            onZoneClick={handleZoneClickOnMap}
            onClearCarreFilter={() => setFocusedCarre('all')}
            selectedCemeteryId={selectedCemeteryId}
            visibleCemeteryIds={visibleCemeteryIds}
            onSelectCemeteryId={(cemId) => {
              setFocusedCarre('all');
              setCarreFilter('all');
              setSpotlightCarre(null);
              setDraftPin(null);
              setTargetUnnamedTombe(null);
              setSelectedTombeId(null);
              onSelectCemeteryId?.(cemId);
            }}
            contributeMode={contributeMode}
            spotlightCarre={spotlightCarre}
            draftPin={draftPin}
            onStartContributeMode={handleStartContributeMode}
            onCancelContributeMode={handleCancelContributeMode}
            onSelectSpotlightCarre={handleSelectSpotlightCarre}
            onResetSpotlightCarre={() => {
              setSpotlightCarre(null);
              setDraftPin(null);
              setTargetUnnamedTombe(null);
              setMobileDraftFormOpen(false);
            }}
            onPlaceDraftPin={handlePlaceDraftPin}
            onSelectCrescentSlot={handleSelectCrescentSlot}
            onUseGpsForDraft={handleUseGpsForDraft}
            onOpenMobileForm={() => setMobileDraftFormOpen(true)}
          />

          {/* Mobile Bottom Sheet for Direct-on-Map Contribution Form */}
          {contributeMode && draftPin && mobileDraftFormOpen && (
            <div className="lg:hidden fixed bottom-16 left-3 right-3 z-[450] max-h-[68vh] overflow-y-auto shadow-2xl rounded-2xl">
              <QuickContributePanel
                idPrefix="quick-mobile"
                isPanelVisible={!isDesktop}
                spotlightCarre={spotlightCarre}
                draftPin={draftPin}
                targetUnnamedTombe={targetUnnamedTombe}
                onClearTargetUnnamed={() => setTargetUnnamedTombe(null)}
                onChangeCarre={() => {
                  setSpotlightCarre(null);
                  setDraftPin(null);
                  setTargetUnnamedTombe(null);
                  setMobileDraftFormOpen(false);
                }}
                onUseGps={handleUseGpsForDraft}
                onUpdateDraftPin={handleUpdateDraftPin}
                gpsLoading={locatingUser}
                gpsError={guidanceError}
                onAdjustPinOnMobile={() => setMobileDraftFormOpen(false)}
                onCancel={handleCancelContributeMode}
                onCreated={(created) => {
                  onContributionAdded(created);
                  setTargetUnnamedTombe(null);
                  setFocusedCarre(created.carre);
                }}
                onNotify={onNotify}
                selectedCemeteryId={selectedCemeteryId}
                onAddAnotherInSameCarre={() => {
                  setDraftPin(null);
                  setTargetUnnamedTombe(null);
                  setMobileDraftFormOpen(false);
                }}
              />
            </div>
          )}

          {/* Mobile Bottom Sheet for Selected Tomb while in Map mode */}
          {!contributeMode && selectedTombe && mobilePanel === 'map' && (
            <div className="lg:hidden fixed bottom-16 left-3 right-3 z-[450] max-h-[54vh] overflow-y-auto shadow-2xl rounded-2xl">
              <DeceasedDetailCard
                idPrefix="detail-mobile"
                isPanelVisible={!isDesktop}
                tombe={selectedTombe}
                landmarks={activeLandmarks}
                alleys={activeAlleys}
                guidanceActive={guidanceActive}
                onStartGuidance={startGuidance}
                onStopGuidance={stopGuidance}
                onTombeUpdated={onTombeUpdated}
                onNotify={onNotify}
                onReportIssue={onReportIssue}
                isSavedFavorite={savedProcheIds.has(selectedTombe.id)}
                onToggleFavorite={handleToggleFavorite}
                onExportOffline={(target) => {
                  setExportTargetTombe(target);
                  setExportModalOpen(true);
                }}
                onClose={() => {
                  stopGuidance();
                  setSelectedTombeId(null);
                }}
              />
            </div>
          )}
        </section>
      </div>

      {/* Offline Map PNG / Standalone HTML / QR Code Modal */}
      <OfflineMapExportModal
        open={exportModalOpen}
        onClose={() => {
          setExportModalOpen(false);
          setExportTargetTombe(null);
        }}
        searchLabel={
          exportTargetTombe
            ? exportTargetTombe.statut === 'non_identifiee'
              ? exportTargetTombe.carre
              : (() => {
                  const p = getBilingualDisplayParts(exportTargetTombe).primaryLine;
                  return `${p.prenom} ${p.nom}`.trim();
                })()
            : [nomInput.trim(), prenomInput.trim()].filter(Boolean).join(' ')
        }
        tombes={exportTargetTombe ? [exportTargetTombe] : displayedTombes}
        landmarks={activeLandmarks}
        matchingZones={
          exportTargetTombe
            ? [
                {
                  carre: exportTargetTombe.carre,
                  count: 1,
                  regions: [exportTargetTombe.regionCarre],
                },
              ]
            : matchingZones
        }
        focusedCarre={focusedCarre}
      />

      <VideoGuidesModal
        isOpen={videoModalOpen}
        onClose={() => setVideoModalOpen(false)}
        initialTab={videoInitialTab}
      />
    </div>
  );
}
