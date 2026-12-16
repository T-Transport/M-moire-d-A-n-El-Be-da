import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  LocateFixed,
  MapPin,
  Plus,
  X,
} from 'lucide-react';
import {
  ALLEE_OPTIONS,
  REGION_BASE_OPTIONS,
} from '../data/cemeteryZones.ts';
import { getOranCemeteryById } from '../data/oranCemeteries.ts';
import type { ConfirmationNotice, ContributionResultMode, Tombe } from '../types.ts';
import {
  detectCemeteryLocation,
  extractBaseCarreName,
} from '../lib/geo.ts';
import { useI18n } from '../lib/i18n.tsx';
import { enqueueOfflineContribution } from '../lib/offlineQueue.ts';
import {
  BilingualIdentityFields,
  buildBilingualPayload,
  createEmptyBilingualValues,
  tombeToBilingualValues,
  type BilingualIdentityValues,
} from './BilingualIdentityFields.tsx';
import {
  GpsCalibrationPanel,
  type GpsCalibrationSnapshot,
} from './GpsCalibrationPanel.tsx';

export interface DraftPin {
  lat: number;
  lng: number;
  accuracy: number | null;
}

interface QuickContributePanelProps {
  idPrefix?: string;
  isPanelVisible?: boolean;
  spotlightCarre: string | null;
  draftPin: DraftPin | null;
  targetUnnamedTombe?: Tombe | null;
  onClearTargetUnnamed?: () => void;
  onChangeCarre: () => void;
  onUseGps: () => void;
  onUpdateDraftPin?: (pin: DraftPin) => void;
  gpsLoading: boolean;
  gpsError: string | null;
  onAdjustPinOnMobile?: () => void;
  onCancel: () => void;
  onCreated: (tombe: Tombe) => void;
  onNotify?: (notice: Omit<ConfirmationNotice, 'id'>) => void;
  onAddAnotherInSameCarre: () => void;
  selectedCemeteryId?: string;
}

export function QuickContributePanel({
  idPrefix = 'quick',
  isPanelVisible = true,
  spotlightCarre,
  draftPin,
  targetUnnamedTombe = null,
  onClearTargetUnnamed,
  onChangeCarre,
  onUseGps,
  onUpdateDraftPin,
  gpsLoading,
  gpsError,
  onAdjustPinOnMobile,
  onCancel,
  onCreated,
  onNotify,
  onAddAnotherInSameCarre,
  selectedCemeteryId = 'ain-el-beida',
}: QuickContributePanelProps) {
  const { lang, t, formatZone } = useI18n();
  const currentCemetery = useMemo(
    () => getOranCemeteryById(selectedCemeteryId),
    [selectedCemeteryId],
  );
  const detected = useMemo(
    () =>
      draftPin
        ? detectCemeteryLocation(
            draftPin.lat,
            draftPin.lng,
            currentCemetery.zones,
            currentCemetery.perimeter,
            currentCemetery.center,
          )
        : null,
    [draftPin, currentCemetery],
  );

  const zoneInfo = useMemo(() => {
    const baseName = extractBaseCarreName(detected?.carre ?? spotlightCarre ?? '');
    return currentCemetery.zones.find((z) => z.name === baseName);
  }, [spotlightCarre, detected?.carre, currentCemetery]);

  const [nonIdentifiee, setNonIdentifiee] = useState(false);
  const [identity, setIdentity] = useState<BilingualIdentityValues>(() =>
    createEmptyBilingualValues(lang === 'ar' ? 'ar' : 'fr'),
  );
  const [formResetKey, setFormResetKey] = useState(0);
  const [dateNaissance, setDateNaissance] = useState('');
  const [dateDeces, setDateDeces] = useState('');
  const [secteur, setSecteur] = useState<string>(REGION_BASE_OPTIONS[0]);
  const [allee, setAllee] = useState<string>('Allée 1');
  const [gpsSnapshot, setGpsSnapshot] = useState<GpsCalibrationSnapshot | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedResult, setSavedResult] = useState<{
    tombe: Tombe;
    mode: ContributionResultMode;
    storageMode?: 'supabase' | 'local_backup';
  } | null>(null);

  // Sync detected sub-zone and alley whenever user moves the pin inside the cemetery
  useEffect(() => {
    if (detected) {
      setSecteur(detected.secteur);
      setAllee(detected.allee);
    }
  }, [detected?.secteur, detected?.allee]);

  // When targeting an existing unnamed tomb, switch straight to identification mode
  useEffect(() => {
    if (targetUnnamedTombe) {
      setNonIdentifiee(false);
      setIdentity(tombeToBilingualValues(targetUnnamedTombe, true));
      setFormResetKey((k) => k + 1);
      setSavedResult(null);
      setSubmitError(null);
    }
  }, [targetUnnamedTombe?.id]);

  // Prefer live pin detection (which automatically resolves "À côté du Carré XX" when outside a Carré)
  const activeCarre = detected?.carre ?? spotlightCarre ?? 'Carré 01';
  const isOutsideCemetery = Boolean(detected && !detected.insideCemetery);
  const isAdjacentOutsideCarre = Boolean(detected && detected.insideCemetery && !detected.insideCarre);
  const stepNumber = !draftPin && !spotlightCarre ? 1 : !draftPin ? 2 : 3;

  const gpsBlocksSubmit = Boolean(
    (gpsSnapshot &&
      (gpsSnapshot.isCalibrating || (draftPin?.accuracy !== null && gpsSnapshot.accuracy !== null)) &&
      !gpsSnapshot.canSubmit) ||
      (!gpsSnapshot && draftPin && draftPin.accuracy !== null && draftPin.accuracy > 5),
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draftPin) return;
    setSubmitError(null);

    if (gpsBlocksSubmit) {
      setSubmitError(t('gpsBlockedHint'));
      return;
    }

    if (isOutsideCemetery) {
      setSubmitError(t('outsideCemeteryBlocked'));
      return;
    }

    const isIdentifyingUnnamed = Boolean(targetUnnamedTombe);
    const effectiveUnnamed = isIdentifyingUnnamed ? false : nonIdentifiee;
    const bi = buildBilingualPayload(identity);

    if (!effectiveUnnamed && !bi.hasValidIdentity) {
      setSubmitError('Veuillez saisir le nom et le prénom du défunt (français ou arabe), ou cochez « Tombe sans nom ».');
      return;
    }

    const regionCarre = allee.trim() ? `${secteur} - ${allee.trim()}` : secteur;
    const effectiveGpsAccuracy = gpsSnapshot?.accuracy ?? draftPin.accuracy ?? null;
    const payload = {
      nom: effectiveUnnamed ? '' : bi.nom,
      prenom: effectiveUnnamed ? '' : bi.prenom,
      nomConjoint: effectiveUnnamed ? null : bi.nomConjoint,
      nomFr: effectiveUnnamed ? null : bi.nomFr,
      nomAr: effectiveUnnamed ? null : bi.nomAr,
      prenomFr: effectiveUnnamed ? null : bi.prenomFr,
      prenomAr: effectiveUnnamed ? null : bi.prenomAr,
      nomConjointFr: effectiveUnnamed ? null : bi.nomConjointFr,
      nomConjointAr: effectiveUnnamed ? null : bi.nomConjointAr,
      notesFr: bi.notesFr,
      notesAr: bi.notesAr,
      langueReference: effectiveUnnamed ? 'fr' : bi.langueReference,
      dateNaissance: effectiveUnnamed ? null : dateNaissance || null,
      dateDeces: effectiveUnnamed ? null : dateDeces || null,
      carre: activeCarre,
      regionCarre,
      latitude: draftPin.lat,
      longitude: draftPin.lng,
      gpsAccuracy: effectiveGpsAccuracy,
      photoUrl: null,
      notes: bi.notes,
      nonIdentifiee: effectiveUnnamed,
      cibleTombeId: targetUnnamedTombe?.id ?? null,
    };

    const queueOfflineAndFinish = () => {
      const queued = enqueueOfflineContribution(payload);
      const localTombe: Tombe = {
        id: queued.id,
        nom: effectiveUnnamed ? 'Tombe sans nom' : payload.nom,
        prenom: effectiveUnnamed ? 'Non identifiée' : payload.prenom,
        nomConjoint: payload.nomConjoint,
        nomFr: payload.nomFr,
        nomAr: payload.nomAr,
        prenomFr: payload.prenomFr,
        prenomAr: payload.prenomAr,
        nomConjointFr: payload.nomConjointFr,
        nomConjointAr: payload.nomConjointAr,
        notesFr: payload.notesFr,
        notesAr: payload.notesAr,
        langueReference: payload.langueReference,
        dateNaissance: payload.dateNaissance,
        dateDeces: payload.dateDeces,
        carre: payload.carre,
        regionCarre: payload.regionCarre,
        latitude: payload.latitude,
        longitude: payload.longitude,
        gpsAccuracy: payload.gpsAccuracy,
        photoUrl: null,
        notes: payload.notes,
        statut: 'en_attente',
        cibleTombeId: payload.cibleTombeId,
        dateAjout: queued.queuedAt,
      };
      setSavedResult({
        tombe: localTombe,
        mode: isIdentifyingUnnamed
          ? 'pending_identify_validation'
          : effectiveUnnamed
            ? 'pending_unnamed_validation'
            : 'pending_new_validation',
        storageMode: 'local_backup',
      });
      onCreated(localTombe);
      onNotify?.({
        kind: 'pending',
        title: lang === 'ar' ? 'تم الحفظ في وضع عدم الاتصال' : 'Enregistré hors-ligne',
        message: t('offlineSavedQueued'),
      });
    };

    setSubmitting(true);
    if (!navigator.onLine) {
      queueOfflineAndFinish();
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
        throw new Error(data.error || 'Impossible d’enregistrer cette tombe.');
      }
      const created: Tombe = data.tombe;
      const mode: ContributionResultMode = data.mode ?? 'pending_new_validation';
      const storageMode: 'supabase' | 'local_backup' =
        data.storageMode === 'local_backup' ? 'local_backup' : 'supabase';
      setSavedResult({ tombe: created, mode, storageMode });
      onCreated(created);

      const syncSuffix =
        storageMode === 'local_backup'
          ? lang === 'ar'
            ? ' (نسخة احتياطية تلقائية)'
            : ' (sauvegarde de secours automatique active)'
          : lang === 'ar'
            ? ' (مزامنة فورية)'
            : ' (synchronisé en temps réel)';

      if (mode === 'pending_update_review') {
        onNotify?.({
          kind: 'pending',
          title:
            lang === 'ar'
              ? 'تم حفظ التعديل بانتظار موافقة المشرف'
              : 'Modification enregistrée pour validation',
          message:
            lang === 'ar'
              ? `هذا القبر في ${formatZone(created.carre)} معرّف مسبقًا، وسيُحدّث فور موافقة المشرف${syncSuffix}.`
              : `Cette tombe dans ${created.carre} étant déjà identifiée, votre modification sera appliquée immédiatement dès validation admin${syncSuffix}.`,
        });
      } else if (mode === 'pending_identify_validation') {
        onNotify?.({
          kind: 'pending',
          title:
            lang === 'ar'
              ? 'تم تسجيل تعريف القبر بانتظار الموافقة'
              : 'Identification enregistrée (validation admin)',
          message: `${created.nom} ${created.prenom} · ${formatZone(created.carre)} sera publiée immédiatement dès validation${syncSuffix}.`,
        });
      } else if (mode === 'pending_unnamed_validation') {
        onNotify?.({
          kind: 'pending',
          title:
            lang === 'ar'
              ? 'تم حفظ القبر بدون اسم بانتظار الموافقة'
              : 'Tombe sans nom enregistrée (validation admin)',
          message: `${formatZone(created.carre)} (${formatZone(created.regionCarre)})${syncSuffix}.`,
        });
      } else {
        onNotify?.({
          kind: 'pending',
          title:
            lang === 'ar'
              ? 'تم حفظ المساهمة — تُنشر فور موافقة المشرف'
              : 'Contribution enregistrée · Publication dès validation',
          message: `${created.nom} ${created.prenom} · ${formatZone(created.carre)} (${formatZone(created.regionCarre)})${syncSuffix}.`,
        });
      }
    } catch (err: unknown) {
      if (!navigator.onLine || err instanceof TypeError) {
        queueOfflineAndFinish();
      } else {
        setSubmitError(err instanceof Error ? err.message : 'Erreur lors de la validation.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetForNext = () => {
    setNonIdentifiee(false);
    setIdentity(createEmptyBilingualValues(lang === 'ar' ? 'ar' : 'fr'));
    setFormResetKey((k) => k + 1);
    setDateNaissance('');
    setDateDeces('');
    setGpsSnapshot(null);
    setSubmitError(null);
    setSavedResult(null);
    onAddAnotherInSameCarre();
  };

  return (
    <div className="bg-white border border-[#D4D0C5] rounded-2xl overflow-hidden shadow-sm flex flex-col">
      {/* Header with 3-step progression */}
      <div className="p-4 border-b border-[#E4E2DC] bg-[#F7F6F2]/70 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-[#18181B]">
            {t('addDirectlyOnMap')}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 text-[#52525B] hover:text-[#18181B] hover:bg-[#EFECE6] rounded-lg min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer"
            aria-label="Fermer le mode ajout"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Step Indicator */}
        <ol className="flex items-center gap-2 text-[11px] font-medium text-[#52525B]">
          <li className={stepNumber === 1 ? 'text-[#14532D] font-semibold' : 'text-[#14532D]'}>
            1. Carré
          </li>
          <span aria-hidden="true">→</span>
          <li
            className={
              stepNumber === 2
                ? 'text-[#14532D] font-semibold'
                : stepNumber > 2
                  ? 'text-[#14532D]'
                  : ''
            }
          >
            2. Position
          </li>
          <span aria-hidden="true">→</span>
          <li className={stepNumber === 3 ? 'text-[#14532D] font-semibold' : ''}>
            3. Fiche &amp; Validation
          </li>
        </ol>
      </div>

      {/* Body */}
      <div className="p-4 space-y-4">
        {savedResult ? (
          <div className="space-y-4 py-2">
            <div className="flex items-start gap-2.5 text-[#14532D]">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold text-sm text-[#18181B]">
                  {savedResult.mode === 'pending_update_review'
                    ? 'Modification enregistrée (en attente de validation)'
                    : savedResult.mode === 'pending_identify_validation'
                      ? `Identification enregistrée dans ${savedResult.tombe.carre}`
                      : savedResult.mode === 'pending_unnamed_validation'
                        ? `Tombe sans nom enregistrée dans ${savedResult.tombe.carre}`
                        : `Fiche enregistrée en temps réel (${savedResult.tombe.carre})`}
                </p>
                <p className="text-xs text-[#52525B] mt-0.5 leading-relaxed">
                  {savedResult.mode === 'pending_update_review'
                    ? 'Une tombe déjà identifiée existe à cet emplacement : votre changement sera appliqué immédiatement dès validation par un administrateur.'
                    : savedResult.mode === 'pending_identify_validation'
                      ? `L’identité (${savedResult.tombe.nom} ${savedResult.tombe.prenom}) a été rattachée à cette tombe sans nom et sera publiée immédiatement dès validation administrateur.`
                      : `Enregistrée ${savedResult.storageMode === 'local_backup' ? 'en sauvegarde de secours automatique' : 'et synchronisée en temps réel'} — publication immédiate sur la carte dès validation par un administrateur.`}
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={handleResetForNext}
                className="flex-1 min-h-[44px] px-4 py-2 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Ajouter une autre tombe ici</span>
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[44px] px-4 py-2 bg-white hover:bg-[#F4F3EE] border border-[#D4D0C5] text-[#18181B] text-xs font-semibold rounded-xl cursor-pointer"
              >
                Terminer
              </button>
            </div>
          </div>
        ) : !spotlightCarre ? (
          <div className="space-y-3 py-1">
            <p className="text-sm font-semibold text-[#18181B]">
              Étape 1 : Cliquez sur un carré sur la carte
            </p>
            <p className="text-xs text-[#52525B] leading-relaxed">
              Sélectionnez l&apos;un des 103 carrés délimités sur le plan du cimetière d&apos;Aïn El
              Beïda. La carte zoomera automatiquement en vue satellite sur ce carré pour vous
              permettre de pointer la tombe avec précision.
            </p>
            <button
              type="button"
              onClick={onUseGps}
              disabled={gpsLoading}
              className="w-full min-h-[44px] px-4 py-2.5 bg-[#14532D]/10 hover:bg-[#14532D]/15 border border-[#14532D]/30 text-[#14532D] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LocateFixed className="w-4 h-4" aria-hidden="true" />
              <span>
                {gpsLoading
                  ? 'Localisation GPS en cours…'
                  : 'Ou détecter automatiquement mon carré par GPS'}
              </span>
            </button>
            {gpsError && <p className="text-xs text-[#991B1B]">{gpsError}</p>}
          </div>
        ) : (
          <div className="space-y-3.5">
            {spotlightCarre && isPanelVisible && (
              <GpsCalibrationPanel
                compact
                active={!submitting && !savedResult && isPanelVisible}
                onPositionUpdate={({ latitude, longitude, accuracy }) => {
                  onUpdateDraftPin?.({ lat: latitude, lng: longitude, accuracy });
                }}
                onConfirmPosition={({ latitude, longitude, accuracy }) => {
                  onUpdateDraftPin?.({ lat: latitude, lng: longitude, accuracy });
                }}
                onSnapshotChange={setGpsSnapshot}
              />
            )}
            {!draftPin ? (
              <div className="space-y-3 py-1">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFECE6]">
                  <div>
                    <p className="text-xs text-[#52525B]">Carré sélectionné</p>
                    <p className="text-base font-semibold text-[#14532D]">
                      {spotlightCarre}
                      {zoneInfo ? ` · ${zoneInfo.sector}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onChangeCarre}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#52525B] hover:text-[#18181B] cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Changer</span>
                  </button>
                </div>

                <p className="text-sm font-semibold text-[#18181B]">
                  Étape 2 : Pointez l&apos;emplacement exact de la tombe
                </p>
                <p className="text-xs text-[#52525B] leading-relaxed">
                  Le <strong>{spotlightCarre}</strong> est maintenant agrandi et mis en avant sur la
                  carte satellite. Cliquez directement à l&apos;endroit exact de la tombe (ou utilisez
                  la calibration GPS ci-dessus si vous êtes devant la stèle).
                </p>

                {!onUpdateDraftPin && (
                  <button
                    type="button"
                    onClick={onUseGps}
                    disabled={gpsLoading}
                    className="w-full min-h-[44px] px-4 py-2.5 bg-[#14532D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LocateFixed className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {gpsLoading
                        ? 'Capture GPS en cours…'
                        : 'Placer la tombe à ma position GPS actuelle'}
                    </span>
                  </button>
                )}
                {gpsError && <p className="text-xs text-[#991B1B]">{gpsError}</p>}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Spotlighted Carré & Exact Pin Summary */}
            <div className="p-3 bg-[#14532D]/[0.06] border border-[#14532D]/20 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#14532D]">
                  {formatZone(activeCarre)} · {formatZone(zoneInfo?.sector ?? 'Aïn El Beïda')}
                </span>
                <div className="flex items-center gap-2">
                  {onAdjustPinOnMobile && (
                    <button
                      type="button"
                      onClick={onAdjustPinOnMobile}
                      className="lg:hidden text-[11px] font-semibold text-[#14532D] underline cursor-pointer"
                    >
                      Ajuster sur la carte
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onChangeCarre}
                    className="text-[11px] font-semibold text-[#52525B] hover:text-[#18181B] underline cursor-pointer"
                  >
                    {t('otherCarre')}
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-[#27272A] tabular-nums">
                <span className="inline-flex items-center gap-1" dir="ltr">
                  <MapPin className="w-3 h-3 text-[#14532D]" aria-hidden="true" />
                  {draftPin.lat.toFixed(6)}, {draftPin.lng.toFixed(6)}
                </span>
                {draftPin.accuracy !== null && (
                  <span className="text-[#14532D] font-semibold">±{draftPin.accuracy} m</span>
                )}
              </div>
              {isAdjacentOutsideCarre ? (
                <p className="text-[11px] text-[#92400E] bg-[#FEF3C7]/70 border border-[#D97706]/30 rounded-lg px-2.5 py-1.5 leading-snug">
                  {t('adjacentToCarreHint')}
                </p>
              ) : isOutsideCemetery ? (
                <p className="text-[11px] text-[#991B1B] bg-[#FEF2F2] border border-[#DC2626]/30 rounded-lg px-2.5 py-1.5 leading-snug">
                  {t('outsideCemeteryBlocked')}
                </p>
              ) : (
                <p className="text-[11px] text-[#52525B]">
                  {lang === 'ar'
                    ? 'يمكنك الضغط أو سحب الهلال البرتقالي على الخريطة لضبط الموقع بدقة.'
                    : 'Vous pouvez cliquer ou déplacer le croissant orange sur la carte pour affiner la position.'}
                </p>
              )}
            </div>

            {targetUnnamedTombe ? (
              <div className="p-2.5 rounded-xl bg-[#FEF3C7]/60 border border-[#D97706]/35 flex items-start justify-between gap-2 text-xs text-[#92400E]">
                <span>
                  {lang === 'ar'
                    ? `تعريف قبر بدون اسم موجود في ${formatZone(targetUnnamedTombe.carre)} (لتجنب التكرار).`
                    : `Identification d’une tombe sans nom existante dans ${targetUnnamedTombe.carre} (évite un doublon).`}
                </span>
                {onClearTargetUnnamed && (
                  <button
                    type="button"
                    onClick={onClearTargetUnnamed}
                    className="underline font-semibold shrink-0 cursor-pointer"
                  >
                    {t('cancel')}
                  </button>
                )}
              </div>
            ) : (
              /* Unnamed Tomb Toggle */
              <label className="flex items-center gap-2 text-xs font-medium text-[#27272A] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={nonIdentifiee}
                  onChange={(e) => setNonIdentifiee(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#14532D]"
                />
                <span>{t('unnamedCheckbox')}</span>
              </label>
            )}

            {!nonIdentifiee && (
              <>
                <BilingualIdentityFields
                  key={formResetKey}
                  compact
                  idPrefix={idPrefix}
                  values={identity}
                  onChange={setIdentity}
                />

                {/* Dates */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#27272A] mb-1">
                      Naissance (opt.)
                    </label>
                    <input
                      type="date"
                      value={dateNaissance}
                      onChange={(e) => setDateNaissance(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm tabular-nums focus:outline-none focus:bg-white focus:border-[#14532D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#27272A] mb-1">
                      Date de décès
                    </label>
                    <input
                      type="date"
                      value={dateDeces}
                      onChange={(e) => setDateDeces(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm tabular-nums focus:outline-none focus:bg-white focus:border-[#14532D]"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-[#52525B] leading-snug">
                  {lang === 'ar'
                    ? 'تاريخ الميلاد والوفاة يساعدان على التمييز بين الأشخاص ذوي نفس الاسم واللقب.'
                    : 'Les dates de naissance et de décès servent de repère clé pour distinguer les homonymes.'}
                </p>
              </>
            )}

            {/* Sub-zone & Alley (auto-filled from pin) */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-[#27272A] mb-1">Zone</label>
                <select
                  value={secteur}
                  onChange={(e) => setSecteur(e.target.value)}
                  className="w-full min-h-[42px] px-2.5 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-xs font-medium focus:outline-none focus:bg-white focus:border-[#14532D]"
                >
                  {REGION_BASE_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#27272A] mb-1">Allée</label>
                <select
                  value={allee}
                  onChange={(e) => setAllee(e.target.value)}
                  className="w-full min-h-[42px] px-2.5 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-xs font-medium focus:outline-none focus:bg-white focus:border-[#14532D]"
                >
                  {ALLEE_OPTIONS.map((a) => (
                    <option key={a || 'none'} value={a}>
                      {a || 'Aucune'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Visual Landmark / Notes (FR + AR) */}
            <div className="grid grid-cols-1 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-[#27272A] mb-1">
                  {t('bilingualNotesFrLabel')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  lang="fr"
                  maxLength={400}
                  value={identity.notesFr ?? ''}
                  onChange={(e) => setIdentity((prev) => ({ ...prev, notesFr: e.target.value }))}
                  placeholder="Ex. Marbre blanc, 2e rangée à droite"
                  className="w-full min-h-[38px] px-3 py-1.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-xs text-[#18181B] focus:outline-none focus:bg-white focus:border-[#14532D]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#27272A] mb-1">
                  {t('bilingualNotesArLabel')}
                </label>
                <input
                  type="text"
                  dir="rtl"
                  lang="ar"
                  maxLength={400}
                  value={identity.notesAr ?? ''}
                  onChange={(e) => setIdentity((prev) => ({ ...prev, notesAr: e.target.value }))}
                  placeholder="مثال: رخام أبيض، الصف الثاني يمينًا"
                  className="w-full min-h-[38px] px-3 py-1.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-xs text-[#18181B] focus:outline-none focus:bg-white focus:border-[#14532D]"
                />
              </div>
            </div>

            {submitError && (
              <div className="p-2.5 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#991B1B]">
                {submitError}
              </div>
            )}

            {gpsBlocksSubmit && (
              <p className="text-[11px] font-medium text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] rounded-lg px-2.5 py-1.5">
                {t('gpsBlockedHint')}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || gpsBlocksSubmit}
              className="w-full min-h-[46px] px-4 py-2.5 bg-[#14532D] hover:bg-[#166534] text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? t('savingDb') : t('saveTombBtn')}
            </button>
          </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
