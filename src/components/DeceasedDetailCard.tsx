import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  ExternalLink,
  Flag,
  HelpCircle,
  Navigation,
  Pencil,
  QrCode,
  Share2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  CemeteryAlley,
  CemeteryLandmark,
  ConfirmationNotice,
  ContributionResultMode,
  Tombe,
} from '../types.ts';
import { useI18n } from '../lib/i18n.tsx';
import { buildLandmarkGuidance } from '../data/cemeteryLandmarks.ts';
import {
  buildGoogleMapsWalkingUrl,
  formatFrenchDate,
  formatLifespan,
} from '../lib/geo.ts';
import { getBilingualDisplayParts, hasArabicScript } from '../lib/phonetic.ts';
import { enqueueOfflineContribution } from '../lib/offlineQueue.ts';
import { createPublicTombe, submitSignalement } from '../lib/phpApi.ts';
import {
  BilingualIdentityFields,
  buildBilingualPayload,
  tombeToBilingualValues,
  type BilingualIdentityValues,
} from './BilingualIdentityFields.tsx';
import {
  GpsCalibrationPanel,
  type GpsCalibrationSnapshot,
} from './GpsCalibrationPanel.tsx';

interface DeceasedDetailCardProps {
  idPrefix?: string;
  isPanelVisible?: boolean;
  tombe: Tombe;
  landmarks?: CemeteryLandmark[];
  alleys?: CemeteryAlley[];
  guidanceActive: boolean;
  onStartGuidance: () => void;
  onStopGuidance: () => void;
  onClose: () => void;
  onTombeUpdated?: (updated: Tombe) => void;
  onNotify?: (notice: Omit<ConfirmationNotice, 'id'>) => void;
  onReportIssue?: (tombe: Tombe) => void;
  onExportOffline?: (tombe: Tombe) => void;
  isSavedFavorite?: boolean;
  onToggleFavorite?: (tombe: Tombe) => void;
}

export function DeceasedDetailCard({
  idPrefix = 'detail-edit',
  isPanelVisible = true,
  tombe,
  landmarks,
  alleys,
  guidanceActive,
  onStartGuidance,
  onStopGuidance,
  onClose,
  onTombeUpdated,
  onNotify,
  onReportIssue,
  onExportOffline,
  isSavedFavorite = false,
  onToggleFavorite,
}: DeceasedDetailCardProps) {
  const { lang, t, formatZone } = useI18n();
  const landmarkGuidance = useMemo(
    () => buildLandmarkGuidance(tombe, lang, landmarks, alleys),
    [tombe.latitude, tombe.longitude, tombe.carre, lang, landmarks, alleys],
  );
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [sharedLink, setSharedLink] = useState(false);

  // Inline Identify (for unnamed tombs) or Propose Edit (for identified tombs)
  const [editOpen, setEditOpen] = useState(tombe.statut === 'non_identifiee');
  const [identity, setIdentity] = useState<BilingualIdentityValues>(() =>
    tombeToBilingualValues(tombe, true),
  );
  const [formResetKey, setFormResetKey] = useState(0);
  const [dateNaissance, setDateNaissance] = useState(tombe.dateNaissance ?? '');
  const [dateDeces, setDateDeces] = useState(tombe.dateDeces ?? '');
  const [regionCarre, setRegionCarre] = useState(tombe.regionCarre);
  const [proposedLat, setProposedLat] = useState<number>(tombe.latitude);
  const [proposedLng, setProposedLng] = useState<number>(tombe.longitude);
  const [proposedAccuracy, setProposedAccuracy] = useState<number | null>(
    tombe.gpsAccuracy ?? null,
  );
  const [showGpsCalibrator, setShowGpsCalibrator] = useState(false);
  const [gpsSnapshot, setGpsSnapshot] = useState<GpsCalibrationSnapshot | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    kind: 'success' | 'pending';
    text: string;
  } | null>(null);

  const isUnnamed = tombe.statut === 'non_identifiee';
  const coordsText = `${tombe.latitude.toFixed(6)}, ${tombe.longitude.toFixed(6)}`;
  const bilingualParts = useMemo(() => getBilingualDisplayParts(tombe), [tombe]);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportMotif, setReportMotif] = useState('Erreur de nom ou d’identité');
  const [reportComment, setReportComment] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const handleReportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setReportSubmitting(true);
    setReportError(null);
    try {
      const primaryName = `${bilingualParts.primaryLine.prenom} ${bilingualParts.primaryLine.nom}`.trim();
      await submitSignalement({
        tombeId: tombe.id,
        tombeLabel: `${primaryName} (${tombe.carre})`,
        motif: reportMotif,
        commentaire: reportComment.trim() || null,
      });
      setReportSuccess(true);
      onNotify?.({
        kind: 'success',
        title: t('reportSuccessMsg'),
        message: `${reportMotif} — ${primaryName}`,
      });
      setTimeout(() => {
        setReportModalOpen(false);
        setReportSuccess(false);
        setReportComment('');
        setReportError(null);
      }, 2000);
    } catch (err: unknown) {
      setReportError(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر إرسال البلاغ حاليًا.'
            : 'Impossible d’envoyer le signalement pour le moment.',
      );
    } finally {
      setReportSubmitting(false);
    }
  };

  useEffect(() => {
    const unnamed = tombe.statut === 'non_identifiee';
    setEditOpen(unnamed);
    setIdentity(tombeToBilingualValues(tombe, true));
    setFormResetKey((k) => k + 1);
    setDateNaissance(tombe.dateNaissance ?? '');
    setDateDeces(tombe.dateDeces ?? '');
    setRegionCarre(tombe.regionCarre);
    setProposedLat(tombe.latitude);
    setProposedLng(tombe.longitude);
    setProposedAccuracy(tombe.gpsAccuracy ?? null);
    setShowGpsCalibrator(false);
    setGpsSnapshot(null);
    setFormError(null);
    setFeedbackBanner(null);
  }, [tombe.id, tombe.statut, tombe.nomConjoint, tombe.latitude, tombe.longitude, tombe.gpsAccuracy]);

  const openInlineForm = () => {
    setIdentity(tombeToBilingualValues(tombe, true));
    setFormResetKey((k) => k + 1);
    setDateNaissance(tombe.dateNaissance ?? '');
    setDateDeces(tombe.dateDeces ?? '');
    setRegionCarre(tombe.regionCarre);
    setProposedLat(tombe.latitude);
    setProposedLng(tombe.longitude);
    setProposedAccuracy(tombe.gpsAccuracy ?? null);
    setShowGpsCalibrator(false);
    setGpsSnapshot(null);
    setFormError(null);
    setFeedbackBanner(null);
    setEditOpen(true);
  };

  const handleCopyCoords = async () => {
    try {
      await navigator.clipboard.writeText(coordsText);
      setCopiedCoords(true);
      setTimeout(() => setCopiedCoords(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleShareLocation = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?tombe=${encodeURIComponent(tombe.id)}`;
    const primaryName = `${bilingualParts.primaryLine.prenom} ${bilingualParts.primaryLine.nom}`.trim();
    const shareTitle = isUnnamed
      ? `Tombe à identifier — ${tombe.carre}, Aïn El Beïda`
      : `${primaryName} — ${tombe.carre}, Aïn El Beïda`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: shareTitle,
          text: `Localisation de la tombe (${tombe.carre} · ${tombe.regionCarre}) au cimetière d'Aïn El Beïda, Oran.`,
          url: shareUrl,
        });
        return;
      }
    } catch {
      // Fall back to clipboard copy if share sheet dismissed or unsupported
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setSharedLink(true);
      setTimeout(() => setSharedLink(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  const gpsBlocksSubmit = Boolean(
    showGpsCalibrator &&
      gpsSnapshot &&
      (gpsSnapshot.isCalibrating || gpsSnapshot.accuracy !== null) &&
      !gpsSnapshot.canSubmit,
  );

  const handleSubmitUpdate = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (gpsBlocksSubmit) {
      setFormError(t('gpsBlockedHint'));
      return;
    }
    const bi = buildBilingualPayload(identity);
    if (!bi.hasValidIdentity) {
      setFormError('Veuillez renseigner le nom et le prénom du défunt (en français ou en arabe).');
      return;
    }

    const payload = {
      nom: bi.nom,
      prenom: bi.prenom,
      nomConjoint: bi.nomConjoint,
      nomFr: bi.nomFr,
      nomAr: bi.nomAr,
      prenomFr: bi.prenomFr,
      prenomAr: bi.prenomAr,
      nomConjointFr: bi.nomConjointFr,
      nomConjointAr: bi.nomConjointAr,
      notesFr: bi.notesFr,
      notesAr: bi.notesAr,
      langueReference: bi.langueReference,
      dateNaissance: dateNaissance || null,
      dateDeces: dateDeces || null,
      carre: tombe.carre,
      regionCarre: regionCarre.trim() || tombe.regionCarre,
      latitude: proposedLat,
      longitude: proposedLng,
      gpsAccuracy: gpsSnapshot?.accuracy ?? proposedAccuracy ?? null,
      photoUrl: null,
      notes: bi.notes,
      cibleTombeId: tombe.id,
    };

    const queueOfflineProposal = () => {
      enqueueOfflineContribution(payload);
      setEditOpen(false);
      setFeedbackBanner({ kind: 'pending', text: t('offlineSavedQueued') });
      onNotify?.({
        kind: 'pending',
        title: t('statusPending'),
        message: t('offlineSavedQueued'),
      });
    };

    if (!navigator.onLine) {
      queueOfflineProposal();
      return;
    }

    setSubmitting(true);
    try {
      const { item: savedTombe, mode: rawMode } = await createPublicTombe(payload);
      const mode = rawMode as ContributionResultMode;
      const storageLabel = ' (enregistré sur MySQL)';
      setEditOpen(false);
      if (mode === 'immediate_identified' && savedTombe) {
        const updated: Tombe = savedTombe;
        onTombeUpdated?.(updated);
        const text = `Tombe identifiée et enregistrée${storageLabel}.`;
        setFeedbackBanner({ kind: 'success', text });
        onNotify?.({
          kind: 'success',
          title: 'Tombe identifiée et synchronisée',
          message: `${updated.nom} ${updated.prenom} · ${updated.carre} est maintenant visible sur la carte.`,
        });
      } else if (mode === 'pending_identify_validation') {
        const text = `Identification enregistrée${storageLabel} — publiée immédiatement sur la carte dès validation par un administrateur.`;
        setFeedbackBanner({ kind: 'pending', text });
        onNotify?.({
          kind: 'pending',
          title: 'Identification enregistrée (validation admin)',
          message: `La fiche de ${bi.nom} ${bi.prenom} (${tombe.carre}) sera publiée immédiatement dès validation.`,
        });
      } else {
        const text = `Proposition enregistrée${storageLabel} — la fiche existante sera actualisée immédiatement après validation par un administrateur.`;
        setFeedbackBanner({ kind: 'pending', text });
        onNotify?.({
          kind: 'pending',
          title: 'Modification enregistrée pour validation',
          message: `Votre changement sur ${bi.nom} ${bi.prenom} (${tombe.carre}) sera appliqué immédiatement dès validation administrateur.`,
        });
      }
    } catch (err: unknown) {
      if (err instanceof TypeError) {
        queueOfflineProposal();
      } else {
        setFormError(err instanceof Error ? err.message : 'Une erreur est survenue.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <article className="bg-white border border-[#D4D0C5] rounded-2xl overflow-hidden shadow-sm">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-[#E4E2DC] flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-medium mb-1">
            {tombe.statut === 'valide' ? (
              <span className="inline-flex items-center gap-1 text-[#14532D]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t('statusIdentified')}</span>
              </span>
            ) : tombe.statut === 'non_identifiee' ? (
              <span className="inline-flex items-center gap-1 text-[#52525B]">
                <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t('statusUnnamed')}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[#92400E]">
                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t('statusPending')}</span>
              </span>
            )}
            <span className="text-[#A1A1AA]" aria-hidden="true">·</span>
            <span className="text-[#52525B]">{formatZone(tombe.carre)}</span>
          </div>

          {isUnnamed ? (
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#18181B] leading-snug">
              {t('unnamedTombTitle')}
            </h2>
          ) : (
            <div className="space-y-0.5">
              <h2
                dir={bilingualParts.primaryLine.dir}
                lang={bilingualParts.primaryLine.lang}
                className="font-display text-xl sm:text-2xl font-semibold text-[#18181B] leading-snug"
              >
                <span className="font-semibold">
                  {bilingualParts.primaryLine.prenom} {bilingualParts.primaryLine.nom}
                </span>
                {bilingualParts.primaryLine.nomConjoint && (
                  <>
                    {' '}
                    <span className="text-base sm:text-lg font-normal text-[#52525B]">
                      ({bilingualParts.primaryLine.lang === 'ar' ? 'زوجة' : 'épouse'}{' '}
                      <strong className="font-semibold text-[#18181B]">
                        {bilingualParts.primaryLine.nomConjoint}
                      </strong>
                      )
                    </span>
                  </>
                )}
              </h2>
              {bilingualParts.secondaryLine && (
                <p
                  dir={bilingualParts.secondaryLine.dir}
                  lang={bilingualParts.secondaryLine.lang}
                  className="text-sm font-medium text-[#52525B] leading-snug"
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
          {!isUnnamed && tombe.matchedViaSpouse && (
            <div className="mt-1">
              <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-[#14532D]/25 bg-[#14532D]/[0.07] text-[#14532D] text-[11px] font-medium">
                {t('matchedViaSpouseBadge')}
              </span>
            </div>
          )}
          <p className="text-sm text-[#52525B] mt-0.5 tabular-nums">
            {isUnnamed
              ? t('unnamedHint')
              : formatLifespan(tombe.dateNaissance, tombe.dateDeces)}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-2 text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F3EE] rounded-lg min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0 cursor-pointer"
          aria-label="Fermer la fiche"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        {feedbackBanner && (
          <div
            className={`p-3 rounded-xl text-xs font-medium leading-relaxed border ${
              feedbackBanner.kind === 'success'
                ? 'bg-[#14532D]/[0.07] border-[#14532D]/25 text-[#14532D]'
                : 'bg-[#FEF3C7]/60 border-[#D97706]/30 text-[#92400E]'
            }`}
          >
            {feedbackBanner.text}
          </div>
        )}

        {editOpen ? (
          <form onSubmit={handleSubmitUpdate} className="space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFECE6]">
              <p className="text-xs font-semibold text-[#18181B]">
                {isUnnamed
                  ? 'Identifier cette tombe (publiée dès validation admin)'
                  : 'Proposer une modification (soumise à validation admin)'}
              </p>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="text-xs font-semibold text-[#52525B] hover:text-[#18181B] cursor-pointer"
              >
                Annuler
              </button>
            </div>

            <BilingualIdentityFields
              key={`${tombe.id}-${formResetKey}`}
              compact
              includeNotes
              idPrefix={idPrefix}
              values={identity}
              onChange={setIdentity}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-[#27272A] mb-1">
                  Naissance (opt.)
                </label>
                <input
                  type="date"
                  value={dateNaissance}
                  onChange={(e) => setDateNaissance(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm tabular-nums"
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
                  className="w-full min-h-[40px] px-3 py-1.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#27272A] mb-1">
                Secteur / Allée
              </label>
              <input
                type="text"
                value={regionCarre}
                onChange={(e) => setRegionCarre(e.target.value)}
                className="w-full min-h-[40px] px-3 py-1.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-xs"
              />
            </div>

            {/* Assisted GPS calibration / relocation proposal */}
            <div className="pt-1 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#52525B]">
                <span className="font-mono tabular-nums" dir="ltr">
                  GPS: {proposedLat.toFixed(6)}, {proposedLng.toFixed(6)}
                  {proposedAccuracy !== null ? ` (±${proposedAccuracy} m)` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setShowGpsCalibrator((prev) => !prev)}
                  className="font-semibold text-[#14532D] underline cursor-pointer"
                >
                  {showGpsCalibrator
                    ? t('closeLabel')
                    : lang === 'ar'
                      ? 'تعديل الموقع عبر GPS'
                      : 'Corriger la position GPS'}
                </button>
              </div>
              {showGpsCalibrator && isPanelVisible && (
                <GpsCalibrationPanel
                  compact
                  active={editOpen && showGpsCalibrator && isPanelVisible && !submitting}
                  onPositionUpdate={({ latitude: lat, longitude: lng, accuracy }) => {
                    setProposedLat(lat);
                    setProposedLng(lng);
                    setProposedAccuracy(accuracy);
                  }}
                  onConfirmPosition={({ latitude: lat, longitude: lng, accuracy }) => {
                    setProposedLat(lat);
                    setProposedLng(lng);
                    setProposedAccuracy(accuracy);
                  }}
                  onSnapshotChange={setGpsSnapshot}
                />
              )}
            </div>

            {formError && <p className="text-xs text-[#991B1B]">{formError}</p>}

            {gpsBlocksSubmit && (
              <p className="text-[11px] font-medium text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] rounded-lg px-2.5 py-1.5">
                {t('gpsBlockedHint')}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || gpsBlocksSubmit}
              className="w-full min-h-[44px] px-4 py-2 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-xl disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting
                ? 'Enregistrement…'
                : isUnnamed
                  ? 'Enregistrer l’identification (publication dès validation)'
                  : 'Envoyer la proposition à l’administrateur'}
            </button>
          </form>
        ) : (
          <>
            {/* Structured Archival Metadata */}
            <dl className="divide-y divide-[#EFECE6] text-sm">
              <div className="py-2.5 flex items-baseline justify-between gap-4">
                <dt className="text-[#52525B] shrink-0">{t('locationLabel')}</dt>
                <dd className="font-semibold text-[#18181B] text-end">
                  {formatZone(tombe.carre)} · {formatZone(tombe.regionCarre)}
                </dd>
              </div>
              {!isUnnamed && (
                <>
                  {(bilingualParts.primaryLine.nomConjoint || bilingualParts.secondaryLine?.nomConjoint) && (
                    <div className="py-2.5 flex items-baseline justify-between gap-4">
                      <dt className="text-[#52525B] shrink-0">{t('spouseSurnameLabel')}</dt>
                      <dd className="font-semibold text-[#18181B] text-end space-y-0.5">
                        {bilingualParts.primaryLine.nomConjoint && (
                          <div dir={bilingualParts.primaryLine.dir} lang={bilingualParts.primaryLine.lang}>
                            {bilingualParts.primaryLine.nomConjoint}
                          </div>
                        )}
                        {bilingualParts.secondaryLine?.nomConjoint && (
                          <div
                            dir={bilingualParts.secondaryLine.dir}
                            lang={bilingualParts.secondaryLine.lang}
                            className="text-xs font-normal text-[#52525B]"
                          >
                            {bilingualParts.secondaryLine.nomConjoint}
                          </div>
                        )}
                      </dd>
                    </div>
                  )}
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-[#52525B] shrink-0">{t('birthDateLabel')}</dt>
                    <dd className="text-[#18181B] text-end tabular-nums">
                      {formatFrenchDate(tombe.dateNaissance)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-[#52525B] shrink-0">{t('deathDateLabel')}</dt>
                    <dd className="text-[#18181B] font-medium text-end tabular-nums">
                      {formatFrenchDate(tombe.dateDeces)}
                    </dd>
                  </div>
                </>
              )}
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-[#52525B] shrink-0">{t('gpsCoordsLabel')}</dt>
                <dd className="flex items-center gap-1.5">
                  <span className="font-mono text-xs text-[#27272A] tabular-nums" dir="ltr">
                    {coordsText}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCoords}
                    className="p-1.5 text-[#52525B] hover:text-[#14532D] rounded-md hover:bg-[#F4F3EE] cursor-pointer"
                    title={t('gpsCoordsLabel')}
                    aria-label={t('gpsCoordsLabel')}
                  >
                    {copiedCoords ? (
                      <Check className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </dd>
              </div>
              {(tombe.notesFr || tombe.notesAr || tombe.notes) && (
                <div className="py-2.5">
                  <dt className="text-[#52525B] mb-1">{t('visualLandmarkLabel')}</dt>
                  <dd className="text-[#18181B] leading-relaxed space-y-1">
                    {(() => {
                      const nFr = tombe.notesFr?.trim() || (tombe.notes && !hasArabicScript(tombe.notes) ? tombe.notes.trim() : '');
                      const nAr = tombe.notesAr?.trim() || (tombe.notes && hasArabicScript(tombe.notes) ? tombe.notes.trim() : '');
                      const first = bilingualParts.referenceLang === 'ar' ? nAr || nFr : nFr || nAr;
                      const firstIsAr = bilingualParts.referenceLang === 'ar' ? Boolean(nAr) : !nFr && Boolean(nAr);
                      const second = bilingualParts.referenceLang === 'ar' ? (nAr && nFr ? nFr : '') : (nFr && nAr ? nAr : '');
                      const secondIsAr = bilingualParts.referenceLang === 'fr';
                      return (
                        <>
                          {first && (
                            <p dir={firstIsAr ? 'rtl' : 'ltr'} lang={firstIsAr ? 'ar' : 'fr'}>
                              {first}
                            </p>
                          )}
                          {second && (
                            <p
                              dir={secondIsAr ? 'rtl' : 'ltr'}
                              lang={secondIsAr ? 'ar' : 'fr'}
                              className="text-xs text-[#52525B]"
                            >
                              {second}
                            </p>
                          )}
                        </>
                      );
                    })()}
                  </dd>
                </div>
              )}
            </dl>

            {/* Senior-friendly Landmark Orientation Box */}
            <div className="p-3 rounded-xl bg-[#14532D]/[0.05] border border-[#14532D]/20 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#14532D]">
                <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t('landmarkGuidanceTitle')}</span>
              </div>
              <p className="text-xs text-[#27272A] leading-relaxed">
                {landmarkGuidance.instructionText}
              </p>
            </div>

            {/* Primary Guidance + Identify / Propose Edit Actions */}
            <div className="pt-3 border-t border-[#E4E2DC] space-y-2.5">
              {isUnnamed && (
                <button
                  type="button"
                  onClick={openInlineForm}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#14532D] hover:bg-[#166534] text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t('identifyNowBtn')}</span>
                </button>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={guidanceActive ? onStopGuidance : onStartGuidance}
                  className={`w-full min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                    guidanceActive
                      ? 'bg-[#18181B] text-white hover:bg-[#27272A]'
                      : isUnnamed
                        ? 'border border-[#D4D0C5] bg-white hover:bg-[#F4F3EE] text-[#18181B]'
                        : 'bg-[#14532D] text-white hover:bg-[#166534]'
                  }`}
                >
                  <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{guidanceActive ? t('stopGuidanceBtn') : t('guideMeBtn')}</span>
                </button>

                <a
                  href={buildGoogleMapsWalkingUrl(tombe.latitude, tombe.longitude)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold border border-[#D4D0C5] bg-white hover:bg-[#F4F3EE] text-[#18181B] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t('googleMapsBtn')}</span>
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onToggleFavorite && !isUnnamed && (
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(tombe)}
                    className={`flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      isSavedFavorite
                        ? 'bg-[#14532D] text-white border-[#14532D]'
                        : 'text-[#14532D] bg-white hover:bg-[#14532D]/[0.06] border-[#14532D]/35'
                    }`}
                  >
                    <Bookmark
                      className={`w-3.5 h-3.5 shrink-0 ${isSavedFavorite ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                    <span className="whitespace-nowrap">
                      {isSavedFavorite ? t('savedProcheBtn') : t('saveProcheBtn')}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleShareLocation}
                  className="flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold text-[#3F3F46] hover:text-[#18181B] hover:bg-[#F4F3EE] border border-[#E4E2DC] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {sharedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
                      <span className="text-[#14532D]">{t('linkCopied')}</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t('shareLocationBtn')}</span>
                    </>
                  )}
                </button>

                {onExportOffline && (
                  <button
                    type="button"
                    onClick={() => onExportOffline(tombe)}
                    className="flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold text-[#14532D] bg-[#14532D]/[0.07] hover:bg-[#14532D]/15 border border-[#14532D]/25 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="whitespace-nowrap">{t('downloadMapQrBtn')}</span>
                  </button>
                )}

                {!isUnnamed && (
                  <button
                    type="button"
                    onClick={openInlineForm}
                    className="flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold text-[#3F3F46] hover:text-[#18181B] hover:bg-[#F4F3EE] border border-[#E4E2DC] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('proposeEditBtn')}</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setReportModalOpen(true)}
                className="w-full min-h-[36px] px-3 py-1.5 rounded-xl text-[11px] font-medium text-[#71717A] hover:text-[#18181B] hover:bg-[#F4F3EE] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer mt-2"
              >
                <Flag className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                <span>{t('reportIssueCardBtn')}</span>
              </button>

              {onReportIssue && (
                <button
                  type="button"
                  onClick={() => onReportIssue(tombe)}
                  className="w-full min-h-[36px] px-3 py-1.5 rounded-xl text-[11px] font-medium text-[#52525B] hover:text-[#991B1B] hover:bg-[#FEF2F2]/70 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer mt-1"
                >
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('reportIssueBtn')}</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Report / Removal Request Modal */}
      {reportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-modal-title"
          className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setReportModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-[#E4E2DC] shadow-2xl max-w-md w-full p-6 relative space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setReportModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F3EE] rounded-xl cursor-pointer"
              aria-label={t('close')}
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>

            <h3 id="report-modal-title" className="text-base font-bold text-[#18181B]">
              {t('reportModalTitle')}
            </h3>

            {reportSuccess ? (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center text-xs font-semibold text-emerald-800">
                {t('reportSuccessMsg')}
              </div>
            ) : (
              <form onSubmit={handleReportSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-[#3F3F46] mb-1.5">
                    {t('reportMotifLabel')}
                  </label>
                  <select
                    value={reportMotif}
                    onChange={(e) => setReportMotif(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#D4D0C5] bg-[#F7F6F2] text-xs text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  >
                    <option value="Erreur de nom ou d’identité">{t('motifNameError')}</option>
                    <option value="Mauvaise position GPS">{t('motifGpsError')}</option>
                    <option value="Demande de retrait par la famille">{t('motifRemovalRequest')}</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#3F3F46] mb-1.5">
                    {t('reportCommentLabel')}
                  </label>
                  <textarea
                    rows={3}
                    value={reportComment}
                    onChange={(e) => setReportComment(e.target.value)}
                    placeholder="..."
                    className="w-full px-3 py-2.5 rounded-xl border border-[#D4D0C5] bg-white text-xs text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  />
                </div>

                {reportError && (
                  <p className="text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#DC2626]/30 rounded-lg px-3 py-2">
                    {reportError}
                  </p>
                )}

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReportModalOpen(false)}
                    className="px-4 py-2 bg-[#F4F3EE] hover:bg-[#E4E2DC] text-[#3F3F46] font-semibold rounded-xl cursor-pointer"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={reportSubmitting}
                    className="px-5 py-2 bg-[#14532D] hover:bg-[#166534] disabled:opacity-50 text-white font-semibold rounded-xl shadow-md cursor-pointer"
                  >
                    {reportSubmitting ? t('savingDb') : t('reportSubmitBtn')}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
