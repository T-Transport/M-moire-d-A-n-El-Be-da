import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, X } from 'lucide-react';
import { TopBar, type AppView } from './components/TopBar.tsx';
import { LandingView } from './components/LandingView.tsx';
import { PublicExplorer } from './components/PublicExplorer.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { GlobalFooter } from './components/GlobalFooter.tsx';
import { AppQrModal } from './components/AppQrModal.tsx';
import { useI18n } from './lib/i18n.tsx';
import { evaluateTombeSearchMatch, getBilingualDisplayParts } from './lib/phonetic.ts';
import { flushOfflineQueue } from './lib/offlineQueue.ts';
import { preloadCemeteryMapTiles } from './lib/tilePreloader.ts';
import { decodeOfflineShareHash } from './lib/offlineMapExport.ts';
import { readSavedProches, syncSavedProcheIfPresent } from './lib/favorites.ts';
import { CEMETERY_ALLEYS, CEMETERY_LANDMARKS } from './data/cemeteryLandmarks.ts';
import { ORAN_MUSLIM_CEMETERIES } from './data/oranCemeteries.ts';
import type {
  CemeteryAlley,
  CemeteryLandmark,
  ConfirmationNotice,
  MatchingZone,
  SearchTombesParams,
  Tombe,
} from './types.ts';

const ContributeForm = lazy(() =>
  import('./components/ContributeForm.tsx').then((m) => ({ default: m.ContributeForm })),
);
const AboutContactView = lazy(() =>
  import('./components/AboutContactView.tsx').then((m) => ({ default: m.AboutContactView })),
);
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard.tsx').then((m) => ({ default: m.AdminDashboard })),
);

// Local cache stores ONLY graves previously searched or added by this device (privacy-safe)
const SEARCH_CACHE_KEY = 'ain_el_beida_device_cache_v2';

function readDeviceCache(): Tombe[] {
  try {
    const raw = window.localStorage.getItem(SEARCH_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Tombe[]) : [];
  } catch {
    return [];
  }
}

function mergeIntoDeviceCache(incoming: Tombe[]) {
  if (incoming.length === 0) return;
  try {
    const map = new Map<string, Tombe>();
    readDeviceCache().forEach((t) => map.set(t.id, t));
    incoming.forEach((t) => {
      const { matchedViaSpouse: _drop, ...clean } = t;
      map.set(t.id, {
        ...clean,
        photoUrl: t.photoUrl && t.photoUrl.startsWith('data:') ? null : t.photoUrl,
      });
    });
    window.localStorage.setItem(SEARCH_CACHE_KEY, JSON.stringify(Array.from(map.values())));
  } catch {
    // ignore storage quota errors
  }
}

function computeMatchingZones(rows: Tombe[]): MatchingZone[] {
  const map = new Map<string, MatchingZone>();
  rows.forEach((t) => {
    const current = map.get(t.carre) ?? { carre: t.carre, count: 0, regions: [] };
    current.count += 1;
    if (t.regionCarre && !current.regions.includes(t.regionCarre)) {
      current.regions.push(t.regionCarre);
    }
    map.set(t.carre, current);
  });
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

function getInitialSharedTombeId(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('tombe');
    return id && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
  } catch {
    return null;
  }
}

function getInitialCemeteryId(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('cimetiere');
    if (!id) return null;
    return ORAN_MUSLIM_CEMETERIES.some((c) => c.id === id) ? id : null;
  } catch {
    return null;
  }
}

export default function App() {
  const { lang, t } = useI18n();
  const [activeView, setActiveView] = useState<AppView>(() =>
    getInitialSharedTombeId() || getInitialCemeteryId() ? 'explorer' : 'landing',
  );
  const [activeCemeteryId, setActiveCemeteryId] = useState<string>(
    () => getInitialCemeteryId() ?? 'ain-el-beida',
  );
  const [appQrOpen, setAppQrOpen] = useState(false);
  const [visibleCemeteryIds, setVisibleCemeteryIds] = useState<string[]>(() =>
    ORAN_MUSLIM_CEMETERIES.map((c) => c.id),
  );
  const [tombes, setTombes] = useState<Tombe[]>([]);
  const [matchingZones, setMatchingZones] = useState<MatchingZone[]>([]);
  const [searchTotalMatches, setSearchTotalMatches] = useState(0);
  const [searchTruncated, setSearchTruncated] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focusedTombeId, setFocusedTombeId] = useState<string | null>(() =>
    getInitialSharedTombeId(),
  );
  const [reportTargetTombe, setReportTargetTombe] = useState<Tombe | null>(null);
  const [landmarks, setLandmarks] = useState<CemeteryLandmark[]>(CEMETERY_LANDMARKS);
  const [alleys, setAlleys] = useState<CemeteryAlley[]>(CEMETERY_ALLEYS);
  const [notice, setNotice] = useState<ConfirmationNotice | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const lastSearchRef = useRef<SearchTombesParams | null>(null);

  const loadLandmarks = useCallback(async () => {
    try {
      const res = await fetch('/api/landmarks');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.landmarks) && data.landmarks.length > 0) {
        setLandmarks(data.landmarks as CemeteryLandmark[]);
      }
      if (Array.isArray(data.alleys) && data.alleys.length > 0) {
        setAlleys(data.alleys as CemeteryAlley[]);
      }
    } catch {
      // Keep authentic OSM defaults when offline
    }
  }, []);

  const loadVisibleCemeteries = useCallback(async () => {
    try {
      const res = await fetch('/api/cimetieres');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.cimetieres)) {
        const ids = data.cimetieres
          .map((c: { id?: string }) => c.id)
          .filter((id: unknown): id is string => typeof id === 'string');
        setVisibleCemeteryIds(ids);
        setActiveCemeteryId((prev) =>
          ids.length > 0 && !ids.includes(prev) ? ids[0] : prev,
        );
      }
    } catch {
      // Keep cached list when offline
    }
  }, []);

  useEffect(() => {
    loadLandmarks();
    loadVisibleCemeteries();
  }, [loadLandmarks, loadVisibleCemeteries]);

  const showConfirmation = useCallback((payload: Omit<ConfirmationNotice, 'id'>) => {
    const id = Date.now();
    setNotice({ ...payload, id });
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice((prev) => (prev && prev.id === id ? null : prev));
    }, 7000);
  }, []);

  const dismissConfirmation = useCallback(() => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setNotice(null);
  }, []);

  // Privacy-first search: requires at least 2 characters of surname
  const searchTombes = useCallback(async (params: SearchTombesParams) => {
    const nom = params.nom.trim();
    if (nom.length < 2) {
      setTombes([]);
      setMatchingZones([]);
      setHasSearched(false);
      lastSearchRef.current = null;
      return;
    }

    lastSearchRef.current = params;
    setLoading(true);
    setError(null);
    setHasSearched(true);

    const qs = new URLSearchParams();
    qs.set('nom', nom);
    if (params.prenom?.trim()) qs.set('prenom', params.prenom.trim());
    if (params.carre && params.carre !== 'all') qs.set('carre', params.carre);
    if (params.region && params.region !== 'all') qs.set('region', params.region);
    if (params.annee && params.annee !== 'all') qs.set('annee', params.annee);

    try {
      const res = await fetch(`/api/tombes?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erreur lors de la recherche.');
      }
      const rows: Tombe[] = data.tombes ?? [];
      const zones: MatchingZone[] = data.matchingZones ?? computeMatchingZones(rows);
      setTombes(rows);
      setMatchingZones(zones);
      setSearchTotalMatches(typeof data.totalMatches === 'number' ? data.totalMatches : rows.length);
      setSearchTruncated(Boolean(data.truncated));
      mergeIntoDeviceCache(rows);
    } catch {
      // Offline PWA fallback: search phonetically across device cache + saved proches (OR nom / nom_conjoint)
      const offlinePoolMap = new Map<string, Tombe>();
      readSavedProches().forEach((item) => offlinePoolMap.set(item.id, item));
      readDeviceCache().forEach((item) => offlinePoolMap.set(item.id, item));

      const cachedAll: Tombe[] = [];
      for (const item of offlinePoolMap.values()) {
        const res = evaluateTombeSearchMatch(item, {
          nom,
          prenom: params.prenom,
          carre: params.carre,
          region: params.region,
          annee: params.annee,
          includePending: true,
        });
        if (res.matched) {
          cachedAll.push(res.matchedViaSpouse ? { ...item, matchedViaSpouse: true } : { ...item, matchedViaSpouse: false });
        }
      }
      const cached = cachedAll.slice(0, 1000);
      setTombes(cached);
      setMatchingZones(computeMatchingZones(cached));
      setSearchTotalMatches(cachedAll.length);
      setSearchTruncated(cachedAll.length > 1000);
      if (!navigator.onLine) {
        setError(null);
      } else {
        setError(
          lang === 'ar'
            ? 'تعذر الاتصال بالخادم، يتم عرض النتائج المحفوظة محليًا.'
            : 'Connexion indisponible — affichage des résultats en cache local.',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [lang]);

  const clearSearch = useCallback(() => {
    lastSearchRef.current = null;
    setHasSearched(false);
    setTombes([]);
    setMatchingZones([]);
    setSearchTotalMatches(0);
    setSearchTruncated(false);
    setFocusedTombeId(null);
    setError(null);
  }, []);

  // Load ONLY the single grave referenced by a shared deep-link (?tombe=<uuid>)
  useEffect(() => {
    const sharedId = getInitialSharedTombeId();
    if (!sharedId) return;
    setLoading(true);
    fetch(`/api/tombes?id=${encodeURIComponent(sharedId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const rows: Tombe[] = data?.tombes ?? [];
        if (rows.length > 0) {
          setTombes(rows);
          setMatchingZones(computeMatchingZones(rows));
          setHasSearched(true);
          setFocusedTombeId(rows[0].id);
          mergeIntoDeviceCache(rows);
        }
      })
      .catch(() => {
        const local = readDeviceCache().find((item) => item.id === sharedId);
        if (local) {
          setTombes([local]);
          setMatchingZones(computeMatchingZones([local]));
          setHasSearched(true);
          setFocusedTombeId(local.id);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  // Load self-contained offline shared map & results from #carte=... QR links (zero API call required)
  useEffect(() => {
    const applyOfflineHash = () => {
      const decoded = decodeOfflineShareHash(window.location.hash);
      if (!decoded) return;
      setTombes(decoded.tombes);
      setMatchingZones(decoded.matchingZones);
      setHasSearched(true);
      setError(null);
      setActiveView('explorer');
      if (decoded.tombes.length === 1) {
        setFocusedTombeId(decoded.tombes[0].id);
      }
      showConfirmation({
        kind: 'success',
        title: t('sharedOfflineBanner'),
        message:
          decoded.searchLabel
            ? `${decoded.searchLabel} · ${decoded.tombes.length}`
            : `${decoded.tombes.length}`,
      });
    };

    applyOfflineHash();
    window.addEventListener('hashchange', applyOfflineHash);
    return () => window.removeEventListener('hashchange', applyOfflineHash);
  }, [showConfirmation, t]);

  // Silently preload core cemetery Plan tiles (zoom 15-17) in the background for offline readiness
  useEffect(() => {
    if (!navigator.onLine) return;
    const timer = window.setTimeout(() => {
      preloadCemeteryMapTiles({
        zoomLevels: [15, 16, 17],
        includeSatellite: false,
      }).catch(() => {
        // Non-blocking background preload
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, []);

  const handleUpsertTombe = useCallback((saved: Tombe) => {
    // Validation-first: pending contributions wait for admin approval before appearing in public search
    if (saved.statut === 'en_attente') {
      return;
    }
    mergeIntoDeviceCache([saved]);
    syncSavedProcheIfPresent(saved);
    setTombes((prev) => {
      const exists = prev.some((item) => item.id === saved.id);
      const next = exists
        ? prev.map((item) => (item.id === saved.id ? saved : item))
        : [saved, ...prev];
      setMatchingZones(computeMatchingZones(next));
      return next;
    });
    setHasSearched(true);
  }, []);

  // Privacy-safe SSE real-time sync + automatic offline queue flush on reconnect
  useEffect(() => {
    const syncQueueIfOnline = async () => {
      const synced = await flushOfflineQueue();
      if (synced.length > 0) {
        mergeIntoDeviceCache(synced.filter((item) => item.statut === 'valide'));
        showConfirmation({
          kind: 'success',
          title: lang === 'ar' ? 'تمت المزامنة مع قاعدة البيانات' : 'Synchronisation effectuée',
          message: `${synced.length} ${t('syncedOfflineQueue')}`,
        });
      }
      if (lastSearchRef.current) {
        searchTombes(lastSearchRef.current);
      }
    };

    window.addEventListener('online', syncQueueIfOnline);

    let source: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      source = new EventSource('/api/tombes/stream');
      source.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'delete' && typeof msg.id === 'string') {
            setTombes((prev) => {
              const next = prev.filter((item) => item.id !== msg.id);
              setMatchingZones(computeMatchingZones(next));
              return next;
            });
            showConfirmation({
              kind: 'success',
              title: t('realtimeSyncTitle'),
              message: t('realtimeSyncMsg'),
            });
          } else if (msg.type === 'sync') {
            if (lastSearchRef.current) {
              searchTombes(lastSearchRef.current);
            }
            if (
              msg.action === 'validated' ||
              msg.action === 'updated' ||
              msg.action === 'restored' ||
              msg.action === 'merged' ||
              msg.action === 'backup_synced'
            ) {
              showConfirmation({
                kind: 'success',
                title: t('realtimeSyncTitle'),
                message: t('realtimeSyncMsg'),
              });
            }
          } else if (msg.type === 'landmarks_updated') {
            loadLandmarks();
          } else if (msg.type === 'cemeteries_updated') {
            loadVisibleCemeteries();
            if (lastSearchRef.current) {
              searchTombes(lastSearchRef.current);
            }
          }
        } catch {
          // ignore keepalive
        }
      };
    }

    return () => {
      source?.close();
      window.removeEventListener('online', syncQueueIfOnline);
    };
  }, [lang, loadLandmarks, loadVisibleCemeteries, searchTombes, showConfirmation, t]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const handleViewOnMap = useCallback((tombeId: string) => {
    setFocusedTombeId(tombeId);
    setActiveView('explorer');
  }, []);

  const handleReportIssue = useCallback((tombe: Tombe) => {
    setReportTargetTombe(tombe);
    setActiveView('about');
  }, []);

  const handleSelectCemetery = useCallback((cemeteryId: string) => {
    setActiveCemeteryId(cemeteryId || 'ain-el-beida');
    setActiveView('explorer');
  }, []);

  const handleSearchByWilaya = useCallback((_wilayaCode: string, query: string) => {
    setActiveView('explorer');
    searchTombes({ nom: query });
  }, [searchTombes]);

  const lazyFallback = (
    <main className="max-w-3xl mx-auto w-full px-4 py-12 text-center text-sm text-[#52525B]">
      {lang === 'ar' ? 'جارٍ تحميل الصفحة…' : 'Chargement du module…'}
    </main>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2] text-[#18181B]">
      <TopBar activeView={activeView} onNavigate={setActiveView} onOpenQr={() => setAppQrOpen(true)} />

      {/* Real-time Confirmation Message Banner */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-[600] w-[calc(100%-2rem)] max-w-lg"
        >
          <div
            className={`rounded-2xl border-2 bg-white shadow-2xl p-4 flex items-start gap-3 ${
              notice.kind === 'success' ? 'border-[#14532D]' : 'border-[#D97706]'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                notice.kind === 'success'
                  ? 'bg-[#14532D] text-white'
                  : 'bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              {notice.kind === 'success' ? (
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Clock className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#18181B]">{notice.title}</p>
              <p className="text-xs text-[#3F3F46] mt-0.5 leading-relaxed">{notice.message}</p>
            </div>
            <button
              type="button"
              onClick={dismissConfirmation}
              className="p-1.5 text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F3EE] rounded-lg cursor-pointer shrink-0"
              aria-label={t('close')}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {activeView === 'landing' && (
        <LandingView
          onNavigate={setActiveView}
          onSelectCemetery={handleSelectCemetery}
          onSearchByWilaya={handleSearchByWilaya}
          visibleCemeteryIds={visibleCemeteryIds}
          onOpenQr={() => setAppQrOpen(true)}
        />
      )}

      {activeView === 'explorer' && (
        <PublicExplorer
          tombes={tombes}
          landmarks={landmarks}
          alleys={alleys}
          matchingZones={matchingZones}
          searchTotalMatches={searchTotalMatches}
          searchTruncated={searchTruncated}
          hasSearched={hasSearched}
          loading={loading}
          error={error}
          onSearch={searchTombes}
          onClearSearch={clearSearch}
          onContributionAdded={handleUpsertTombe}
          onTombeUpdated={handleUpsertTombe}
          onNotify={showConfirmation}
          onReportIssue={handleReportIssue}
          onOpenAbout={() => setActiveView('about')}
          initialSelectedId={focusedTombeId}
          selectedCemeteryId={activeCemeteryId}
          onSelectCemeteryId={setActiveCemeteryId}
          visibleCemeteryIds={visibleCemeteryIds}
        />
      )}

      {activeView === 'contribute' && (
        <Suspense fallback={lazyFallback}>
          <ContributeForm
            activeCemeteryId={activeCemeteryId}
            visibleCemeteryIds={visibleCemeteryIds}
            onSuccess={(created) => {
              handleUpsertTombe(created);
              showConfirmation({
                kind: created.statut === 'en_attente' ? 'pending' : 'success',
                title:
                  created.statut === 'en_attente'
                    ? lang === 'ar'
                      ? 'تم الحفظ — يُنشر فور موافقة المشرف'
                      : 'Enregistrée · Publication dès validation admin'
                    : lang === 'ar'
                      ? 'تم حفظ القبر في قاعدة البيانات فورًا'
                      : 'Tombe enregistrée et synchronisée en temps réel',
                message:
                  created.statut === 'en_attente'
                    ? `${created.carre} — ${t('statusPending')}`
                    : (() => {
                        const p = getBilingualDisplayParts(created).primaryLine;
                        return `${p.prenom} ${p.nom} · ${created.carre}`;
                      })(),
              });
            }}
            onViewOnMap={handleViewOnMap}
          />
        </Suspense>
      )}

      {activeView === 'about' && (
        <Suspense fallback={lazyFallback}>
          <AboutContactView
            prefillTombe={reportTargetTombe}
            onClearPrefill={() => setReportTargetTombe(null)}
            onNotify={showConfirmation}
          />
        </Suspense>
      )}

      {activeView === 'admin' && (
        <Suspense fallback={lazyFallback}>
          <AdminDashboard
            onDataMutated={() => {
              loadLandmarks();
              loadVisibleCemeteries();
              if (lastSearchRef.current) {
                searchTombes(lastSearchRef.current);
              }
            }}
          />
        </Suspense>
      )}

      <OfflineIndicator />
      <GlobalFooter onOpenQr={() => setAppQrOpen(true)} />
      <AppQrModal
        open={appQrOpen}
        onClose={() => setAppQrOpen(false)}
        visibleCemeteryIds={visibleCemeteryIds}
        defaultCemeteryId={activeCemeteryId}
      />
    </div>
  );
}

