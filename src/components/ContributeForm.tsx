import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  LocateFixed,
  MapPin,
} from 'lucide-react';
import {
  ALLEE_OPTIONS,
  CARRE_OPTIONS,
  CEMETERY_CENTER,
  REGION_BASE_OPTIONS,
} from '../data/cemeteryZones.ts';
import type { ContributionResultMode, Tombe } from '../types.ts';
import {
  detectCemeteryLocation,
  formatDistance,
  haversineMeters,
} from '../lib/geo.ts';
import { phoneticMatches } from '../lib/phonetic.ts';
import { LocationPickerMap } from './LocationPickerMap.tsx';
import { enqueueOfflineContribution } from '../lib/offlineQueue.ts';
import { useI18n } from '../lib/i18n.tsx';

interface ContributeFormProps {
  onSuccess: (created: Tombe) => void;
  onViewOnMap: (tombeId: string) => void;
}

export function ContributeForm({ onSuccess, onViewOnMap }: ContributeFormProps) {
  const { lang, t, formatZone } = useI18n();
  const initialDetected = detectCemeteryLocation(CEMETERY_CENTER[0], CEMETERY_CENTER[1]);

  const [nonIdentifiee, setNonIdentifiee] = useState(false);
  const [nom, setNom] = useState('');
  const [prenom, setPrenom] = useState('');
  const [nomConjoint, setNomConjoint] = useState('');
  const [dateNaissance, setDateNaissance] = useState('');
  const [dateDeces, setDateDeces] = useState('');
  const [carre, setCarre] = useState<string>(initialDetected.carre);
  const [secteur, setSecteur] = useState<string>(initialDetected.secteur);
  const [allee, setAllee] = useState<string>(initialDetected.allee);
  const [notes, setNotes] = useState('');

  const [latitude, setLatitude] = useState<number>(CEMETERY_CENTER[0]);
  const [longitude, setLongitude] = useState<number>(CEMETERY_CENTER[1]);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    tombe: Tombe;
    mode: ContributionResultMode;
  } | null>(null);

  const [nearbyDuplicateWarning, setNearbyDuplicateWarning] = useState<{
    nom: string;
    prenom: string;
    carre: string;
    distanceMeters: number;
  } | null>(null);

  // Check for existing graves with same surname within 30 meters
  useEffect(() => {
    const cleanNom = nom.trim();
    if (cleanNom.length < 2 || nonIdentifiee) {
      setNearbyDuplicateWarning(null);
      return;
    }

    let isMounted = true;
    const controller = new AbortController();

    const checkNearbyDuplicates = async () => {
      try {
        const res = await fetch(`/api/tombes?nom=${encodeURIComponent(cleanNom)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        const rows: Tombe[] = data.tombes ?? [];

        let found: { nom: string; prenom: string; carre: string; distanceMeters: number } | null = null;
        for (const item of rows) {
          if (item.statut !== 'valide') continue;
          if (phoneticMatches(cleanNom, item.nom)) {
            const dist = haversineMeters(latitude, longitude, item.latitude, item.longitude);
            if (dist <= 30) {
              found = {
                nom: item.nom,
                prenom: item.prenom,
                carre: item.carre,
                distanceMeters: Math.round(dist),
              };
              break;
            }
          }
        }

        if (isMounted) {
          setNearbyDuplicateWarning(found);
        }
      } catch {
        // ignore offline network errors during background duplicate check
      }
    };

    const timer = window.setTimeout(checkNearbyDuplicates, 350);
    return () => {
      isMounted = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [nom, latitude, longitude, nonIdentifiee]);

  const detectedZone = useMemo(
    () => detectCemeteryLocation(latitude, longitude),
    [latitude, longitude],
  );

  const applyCoordinatesAndDetectZone = (lat: number, lng: number, accuracy: number | null) => {
    setLatitude(lat);
    setLongitude(lng);
    setGpsAccuracy(accuracy);
    const detected = detectCemeteryLocation(lat, lng);
    setCarre(detected.carre);
    setSecteur(detected.secteur);
    setAllee(detected.allee);
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setGpsError(
        'La géolocalisation n’est pas disponible sur cet appareil. Pointez manuellement sur la carte.',
      );
      return;
    }

    setGpsLoading(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        applyCoordinatesAndDetectZone(
          Number(pos.coords.latitude.toFixed(6)),
          Number(pos.coords.longitude.toFixed(6)),
          Math.round(pos.coords.accuracy),
        );
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Accès GPS refusé par votre navigateur. Vous pouvez déplacer manuellement le marqueur sur la vue satellite.',
          );
        } else {
          setGpsError(
            'Impossible d’obtenir un signal GPS précis. Essayez à l’extérieur ou placez le marqueur sur la carte.',
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      },
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!detectedZone.insideCemetery) {
      setSubmitError(t('outsideCemeteryBlocked'));
      return;
    }

    if (!nonIdentifiee && (nom.trim().length < 2 || prenom.trim().length < 2)) {
      setSubmitError('Veuillez renseigner le nom et le prénom du défunt, ou cochez « Tombe sans nom ».');
      return;
    }

    const regionCarre = allee.trim() ? `${secteur} - ${allee.trim()}` : secteur;
    const payload = {
      nom: nom.trim(),
      prenom: prenom.trim(),
      nomConjoint: nomConjoint.trim() || null,
      dateNaissance: nonIdentifiee ? null : dateNaissance || null,
      dateDeces: nonIdentifiee ? null : dateDeces || null,
      carre,
      regionCarre,
      latitude,
      longitude,
      photoUrl: null,
      notes: notes.trim() || null,
      nonIdentifiee,
    };

    const queueOffline = () => {
      const queued = enqueueOfflineContribution(payload);
      const localTombe: Tombe = {
        id: queued.id,
        nom: nonIdentifiee ? 'Tombe sans nom' : payload.nom.toUpperCase(),
        prenom: nonIdentifiee ? 'Non identifiée' : payload.prenom,
        nomConjoint: payload.nomConjoint,
        dateNaissance: payload.dateNaissance,
        dateDeces: payload.dateDeces,
        carre: payload.carre,
        regionCarre: payload.regionCarre,
        latitude: payload.latitude,
        longitude: payload.longitude,
        photoUrl: null,
        notes: payload.notes,
        statut: 'en_attente',
        cibleTombeId: null,
        dateAjout: queued.queuedAt,
      };
      setCreatedResult({
        tombe: localTombe,
        mode: nonIdentifiee ? 'pending_unnamed_validation' : 'pending_new_validation',
      });
      onSuccess(localTombe);
    };

    setSubmitting(true);
    if (!navigator.onLine) {
      queueOffline();
      setSubmitting(false);
      return;
    }

    try {
      const res = await fetch('/api/tombes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Impossible d’enregistrer cette fiche.');
      }

      const saved: Tombe = data.tombe;
      const mode: ContributionResultMode = data.mode ?? 'pending_new_validation';
      setCreatedResult({ tombe: saved, mode });
      onSuccess(saved);
    } catch (err: unknown) {
      if (!navigator.onLine || err instanceof TypeError) {
        queueOffline();
      } else {
        setSubmitError(err instanceof Error ? err.message : 'Une erreur est survenue.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setNonIdentifiee(false);
    setNom('');
    setPrenom('');
    setDateNaissance('');
    setDateDeces('');
    setNotes('');
    setGpsAccuracy(null);
    setCreatedResult(null);
    setSubmitError(null);
    setNearbyDuplicateWarning(null);
  };

  return (
    <main className="max-w-[1360px] mx-auto w-full px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12">
      <div className="mb-6 max-w-2xl">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B]">
          {t('addTombCta')}
        </h1>
        <p className="text-sm text-[#52525B] mt-1.5 leading-relaxed">
          Votre fiche est enregistrée en temps réel (avec sauvegarde de secours automatique) et
          publiée immédiatement sur la carte publique dès validation par un administrateur.
        </p>
      </div>

      {createdResult ? (
        <section className="max-w-xl bg-white border border-[#14532D]/30 rounded-2xl p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2.5 text-[#14532D]">
            <CheckCircle2 className="w-6 h-6 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-xl font-semibold text-[#18181B]">
              {createdResult.mode === 'pending_update_review'
                ? 'Modification transmise à l’administrateur'
                : 'Contribution enregistrée · Publication dès validation'}
            </h2>
          </div>
          <p className="text-sm text-[#3F3F46] leading-relaxed">
            {createdResult.mode === 'pending_update_review' ? (
              <>
                Une tombe déjà identifiée existe à ces coordonnées. Votre proposition pour{' '}
                <strong>
                  {createdResult.tombe.nom} {createdResult.tombe.prenom}
                </strong>{' '}
                a été envoyée à l&apos;administrateur pour validation et actualisation immédiate.
              </>
            ) : (
              <>
                La fiche ({createdResult.tombe.carre} · {createdResult.tombe.regionCarre}) a bien
                été enregistrée et synchronisée en temps réel. Elle apparaîtra immédiatement dans la
                recherche publique dès validation par un administrateur.
              </>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            {createdResult.tombe.statut === 'valide' && (
              <button
                type="button"
                onClick={() => onViewOnMap(createdResult.tombe.id)}
                className="min-h-[44px] px-5 py-2.5 bg-[#14532D] hover:bg-[#166534] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Voir sur la carte
              </button>
            )}
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[44px] px-5 py-2.5 bg-white hover:bg-[#F4F3EE] border border-[#D4D0C5] text-[#18181B] text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Ajouter une autre tombe
            </button>
          </div>
        </section>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
        >
          {/* Left Column: Form Inputs */}
          <div className="lg:col-span-6 bg-white border border-[#E4E2DC] rounded-2xl p-5 sm:p-6 space-y-6">
            {/* Section 1: Identité du défunt */}
            <fieldset className="space-y-4">
              <legend className="text-base font-semibold text-[#18181B] pb-2 border-b border-[#EFECE6] w-full">
                1. Identité du défunt
              </legend>

              <label className="flex items-center gap-2 text-xs font-medium text-[#27272A] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={nonIdentifiee}
                  onChange={(e) => setNonIdentifiee(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#14532D]"
                />
                <span>Tombe sans nom / non encore identifiée (à renseigner plus tard)</span>
              </label>

              {!nonIdentifiee && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contrib-nom" className="block text-xs font-semibold text-[#27272A] mb-1.5">
                        Nom de famille *
                      </label>
                      <input
                        id="contrib-nom"
                        type="text"
                        required
                        value={nom}
                        onChange={(e) => setNom(e.target.value)}
                        placeholder="Ex. BENALI"
                        className="w-full min-h-[44px] px-3.5 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] focus:outline-none focus:bg-white focus:border-[#14532D]"
                      />
                    </div>

                    <div>
                      <label htmlFor="contrib-prenom" className="block text-xs font-semibold text-[#27272A] mb-1.5">
                        Prénom *
                      </label>
                      <input
                        id="contrib-prenom"
                        type="text"
                        required
                        value={prenom}
                        onChange={(e) => setPrenom(e.target.value)}
                        placeholder="Ex. Mohamed"
                        className="w-full min-h-[44px] px-3.5 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] focus:outline-none focus:bg-white focus:border-[#14532D]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contrib-conjoint" className="block text-xs font-semibold text-[#27272A] mb-1.5">
                      Nom de famille du conjoint / Nom d&apos;épouse (Optionnel)
                    </label>
                    <input
                      id="contrib-conjoint"
                      type="text"
                      value={nomConjoint}
                      onChange={(e) => setNomConjoint(e.target.value)}
                      placeholder="Ex. DAHMANE (ex. défunte BENCHERIF épouse DAHMANE)"
                      className="w-full min-h-[44px] px-3.5 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] focus:outline-none focus:bg-white focus:border-[#14532D]"
                    />
                    <p className="text-[11px] text-[#52525B] mt-1">
                      Facilite la recherche des femmes mariées par leur nom de naissance ou le nom de famille du conjoint.
                    </p>
                  </div>

                  {/* Nearby Duplicate Surname Warning within 30M */}
                  {nearbyDuplicateWarning && (
                    <div className="p-3.5 rounded-xl bg-[#FEF3C7] border border-[#D97706]/40 text-xs text-[#92400E] space-y-1.5">
                      <div className="flex items-center gap-2 font-semibold">
                        <AlertTriangle className="w-4 h-4 shrink-0 text-[#D97706]" aria-hidden="true" />
                        <span>
                          {lang === 'ar' ? 'تنبيه: يوجد قبر يحمل نفس اللقب على بُعد أقل من 30 مترًا' : 'Attention : Sépulture similaire détectée à proximité'}
                        </span>
                      </div>
                      <p className="leading-relaxed">
                        {lang === 'ar'
                          ? `قبر باسم "${nearbyDuplicateWarning.nom} ${nearbyDuplicateWarning.prenom}" موجود في ${formatZone(nearbyDuplicateWarning.carre)} على بُعد ${nearbyDuplicateWarning.distanceMeters} مترًا. يرجى التحقق للتأكد من عدم تكرار الإدخال.`
                          : `Une tombe portant le même nom (« ${nearbyDuplicateWarning.nom} ${nearbyDuplicateWarning.prenom} ») est déjà enregistrée dans ${formatZone(nearbyDuplicateWarning.carre)} à ${nearbyDuplicateWarning.distanceMeters} m de cet emplacement. Veuillez vérifier pour éviter les doublons.`}
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contrib-naissance" className="block text-xs font-semibold text-[#27272A] mb-1.5">
                        Date de naissance
                      </label>
                      <input
                        id="contrib-naissance"
                        type="date"
                        value={dateNaissance}
                        onChange={(e) => setDateNaissance(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] tabular-nums focus:outline-none focus:bg-white focus:border-[#14532D]"
                      />
                    </div>

                    <div>
                      <label htmlFor="contrib-deces" className="block text-xs font-semibold text-[#27272A] mb-1.5">
                        Date de décès
                      </label>
                      <input
                        id="contrib-deces"
                        type="date"
                        value={dateDeces}
                        onChange={(e) => setDateDeces(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] tabular-nums focus:outline-none focus:bg-white focus:border-[#14532D]"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-[#52525B]">
                    Les dates de naissance et de décès permettent aux familles de distinguer facilement les personnes portant le même nom et prénom.
                  </p>
                </>
              )}
            </fieldset>

            {/* Section 2: Emplacement dans le cimetière */}
            <fieldset className="space-y-4">
              <legend className="text-base font-semibold text-[#18181B] pb-2 border-b border-[#EFECE6] w-full">
                2. Carré et secteur
              </legend>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="contrib-carre" className="block text-xs font-semibold text-[#27272A] mb-1.5">
                    Carré *
                  </label>
                  <select
                    id="contrib-carre"
                    value={carre}
                    onChange={(e) => setCarre(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] focus:outline-none focus:bg-white focus:border-[#14532D]"
                  >
                    {!CARRE_OPTIONS.includes(carre) && (
                      <option value={carre}>{formatZone(carre)}</option>
                    )}
                    {CARRE_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {formatZone(c)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="contrib-secteur" className="block text-xs font-semibold text-[#27272A] mb-1.5">
                    Région / Zone *
                  </label>
                  <select
                    id="contrib-secteur"
                    value={secteur}
                    onChange={(e) => setSecteur(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] focus:outline-none focus:bg-white focus:border-[#14532D]"
                  >
                    {REGION_BASE_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="contrib-allee" className="block text-xs font-semibold text-[#27272A] mb-1.5">
                    Allée (optionnelle)
                  </label>
                  <select
                    id="contrib-allee"
                    value={allee}
                    onChange={(e) => setAllee(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] focus:outline-none focus:bg-white focus:border-[#14532D]"
                  >
                    {ALLEE_OPTIONS.map((a) => (
                      <option key={a || 'none'} value={a}>
                        {a || 'Aucune'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="contrib-notes" className="block text-xs font-semibold text-[#27272A] mb-1.5">
                  Repère visuel (facultatif)
                </label>
                <input
                  id="contrib-notes"
                  type="text"
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex. Stèle en marbre blanc, 3e rangée près du cyprès"
                  className="w-full min-h-[44px] px-3.5 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] focus:outline-none focus:bg-white focus:border-[#14532D]"
                />
              </div>
            </fieldset>

            {/* Section 3: Position GPS */}
            <fieldset className="space-y-3">
              <legend className="text-base font-semibold text-[#18181B] pb-2 border-b border-[#EFECE6] w-full">
                3. Position GPS exacte
              </legend>

              <button
                type="button"
                onClick={handleCaptureGps}
                disabled={gpsLoading}
                className="w-full min-h-[48px] px-4 py-2.5 bg-[#14532D]/10 hover:bg-[#14532D]/15 border border-[#14532D]/30 text-[#14532D] rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <LocateFixed className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {gpsLoading
                    ? 'Capture de votre position GPS…'
                    : 'Utiliser ma position GPS actuelle'}
                </span>
              </button>

              {gpsError && <p className="text-xs text-[#991B1B]">{gpsError}</p>}

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#3F3F46] bg-[#F7F6F2] border border-[#E4E2DC] rounded-xl px-3.5 py-2.5">
                <div className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <MapPin className="w-3.5 h-3.5 text-[#14532D] shrink-0" aria-hidden="true" />
                  <span>
                    {latitude.toFixed(6)}, {longitude.toFixed(6)}
                  </span>
                </div>
                {gpsAccuracy !== null && (
                  <span className="font-semibold text-[#14532D] tabular-nums">
                    Précision : ±{gpsAccuracy} m
                  </span>
                )}
              </div>

              {detectedZone.insideCemetery ? (
                <div className="flex items-start gap-2 text-xs text-[#14532D] bg-[#14532D]/[0.06] border border-[#14532D]/20 rounded-xl px-3.5 py-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <span className="font-semibold">
                      {detectedZone.insideCarre
                        ? 'Périmètre d’Aïn El Beïda détecté'
                        : 'Périmètre du cimetière (hors carré)'}
                    </span>
                    <span className="text-[#27272A]">
                      {' '}· Zone identifiée : <strong>{formatZone(detectedZone.carre)}</strong> (
                      {formatZone(detectedZone.regionCarre)}).
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-2 text-xs text-[#92400E] bg-[#FEF3C7]/60 border border-[#D97706]/30 rounded-xl px-3.5 py-2.5">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Ce point est situé hors du cimetière d&apos;Aïn El Beïda (à{' '}
                      {formatDistance(detectedZone.distanceToCemeteryMeters)}). Carré le plus proche :{' '}
                      <strong>{detectedZone.carre}</strong>.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      applyCoordinatesAndDetectZone(CEMETERY_CENTER[0], CEMETERY_CENTER[1], null)
                    }
                    className="font-semibold underline shrink-0 cursor-pointer"
                  >
                    Recentrer
                  </button>
                </div>
              )}
            </fieldset>

            {submitError && (
              <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 text-sm text-[#991B1B]">
                {submitError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[50px] px-5 py-3 bg-[#14532D] hover:bg-[#166534] text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? t('savingDb') : t('saveTombBtn')}
            </button>
          </div>

          {/* Right Column: Interactive Satellite Pin-Drop Map */}
          <div className="lg:col-span-6 flex flex-col">
            <LocationPickerMap
              latitude={latitude}
              longitude={longitude}
              accuracyMeters={gpsAccuracy}
              onChange={(lat, lng) => applyCoordinatesAndDetectZone(lat, lng, null)}
            />
          </div>
        </form>
      )}
    </main>
  );
}
