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

interface DeceasedDetailCardProps {
  tombe: Tombe;
  landmarks?: CemeteryLandmark[];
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
  tombe,
  landmarks,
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
    () => buildLandmarkGuidance(tombe, lang, landmarks),
    [tombe.latitude, tombe.longitude, tombe.carre, lang, landmarks],
  );
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [sharedLink, setSharedLink] = useState(false);

  // Inline Identify (for unnamed tombs) or Propose Edit (for identified tombs)
  const [editOpen, setEditOpen] = useState(tombe.statut === 'non_identifiee');
  const [nom, setNom] = useState(tombe.statut === 'non_identifiee' ? '' : tombe.nom);
  const [prenom, setPrenom] = useState(tombe.statut === 'non_identifiee' ? '' : tombe.prenom);
  const [nomConjoint, setNomConjoint] = useState(tombe.statut === 'non_identifiee' ? '' : (tombe.nomConjoint ?? ''));
  const [dateNaissance, setDateNaissance] = useState(tombe.dateNaissance ?? '');
  const [dateDeces, setDateDeces] = useState(tombe.dateDeces ?? '');
  const [regionCarre, setRegionCarre] = useState(tombe.regionCarre);
  const [notes, setNotes] = useState(tombe.notes ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    kind: 'success' | 'pending';
    text: string;
  } | null>(null);

  const isUnnamed = tombe.statut === 'non_identifiee';
  const coordsText = `${tombe.latitude.toFixed(6)}, ${tombe.longitude.toFixed(6)}`;

  useEffect(() => {
    const unnamed = tombe.statut === 'non_identifiee';
    setEditOpen(unnamed);
    setNom(unnamed ? '' : tombe.nom);
    setPrenom(unnamed ? '' : tombe.prenom);
    setNomConjoint(unnamed ? '' : (tombe.nomConjoint ?? ''));
    setDateNaissance(tombe.dateNaissance ?? '');
    setDateDeces(tombe.dateDeces ?? '');
    setRegionCarre(tombe.regionCarre);
    setNotes(tombe.notes ?? '');
    setFormError(null);
    setFeedbackBanner(null);
  }, [tombe.id, tombe.statut, tombe.nomConjoint]);

  const openInlineForm = () => {
    setNom(isUnnamed ? '' : tombe.nom);
    setPrenom(isUnnamed ? '' : tombe.prenom);
    setNomConjoint(isUnnamed ? '' : (tombe.nomConjoint ?? ''));
    setDateNaissance(tombe.dateNaissance ?? '');
    setDateDeces(tombe.dateDeces ?? '');
    setRegionCarre(tombe.regionCarre);
    setNotes(tombe.notes ?? '');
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
    const shareTitle = isUnnamed
      ? `Tombe à identifier — ${tombe.carre}, Aïn El Beïda`
      : `${tombe.nom} ${tombe.prenom} — ${tombe.carre}, Aïn El Beïda`;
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

  const handleSubmitUpdate = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (nom.trim().length < 2 || prenom.trim().length < 2) {
      setFormError('Veuillez renseigner le nom et le prénom du défunt.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/tombes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nom: nom.trim(),
          prenom: prenom.trim(),
          nomConjoint: nomConjoint.trim() || null,
          dateNaissance: dateNaissance || null,
          dateDeces: dateDeces || null,
          carre: tombe.carre,
          regionCarre: regionCarre.trim() || tombe.regionCarre,
          latitude: tombe.latitude,
          longitude: tombe.longitude,
          notes: notes.trim() || null,
          cibleTombeId: tombe.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Enregistrement impossible.');
      }

      const mode: ContributionResultMode = data.mode;
      const storageLabel =
        data.storageMode === 'local_backup'
          ? ' (sauvegarde de secours locale synchronisée automatiquement dès connexion)'
          : ' (synchronisé en temps réel)';
      setEditOpen(false);
      if (mode === 'immediate_identified' && data.tombe) {
        const updated: Tombe = data.tombe;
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
          message: `La fiche de ${nom.trim().toUpperCase()} ${prenom.trim()} (${tombe.carre}) sera publiée immédiatement dès validation.`,
        });
      } else {
        const text = `Proposition enregistrée${storageLabel} — la fiche existante sera actualisée immédiatement après validation par un administrateur.`;
        setFeedbackBanner({ kind: 'pending', text });
        onNotify?.({
          kind: 'pending',
          title: 'Modification enregistrée pour validation',
          message: `Votre changement sur ${tombe.nom} ${tombe.prenom} (${tombe.carre}) sera appliqué immédiatement dès validation administrateur.`,
        });
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Une erreur est survenue.');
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

          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#18181B] leading-snug">
            {isUnnamed ? t('unnamedTombTitle') : `${tombe.nom} ${tombe.prenom}`}
          </h2>
          {!isUnnamed && tombe.nomConjoint && (
            <p className="text-xs text-[#52525B] mt-0.5">
              <span>{t('spouseBadgePrefix')}</span>
              <span className="font-semibold text-[#18181B]">{tombe.nomConjoint}</span>
            </p>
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-[#27272A] mb-1">Nom *</label>
                <input
                  type="text"
                  required
                  value={nom}
                  onChange={(e) => setNom(e.target.value)}
                  placeholder="Ex. BENALI"
                  className="w-full min-h-[40px] px-3 py-1.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#27272A] mb-1">Prénom *</label>
                <input
                  type="text"
                  required
                  value={prenom}
                  onChange={(e) => setPrenom(e.target.value)}
                  placeholder="Ex. Mohamed"
                  className="w-full min-h-[40px] px-3 py-1.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="mt-3">
              <label className="block text-xs font-semibold text-[#27272A] mb-1">
                Nom de famille du conjoint / Nom d&apos;épouse (Optionnel)
              </label>
              <input
                type="text"
                value={nomConjoint}
                onChange={(e) => setNomConjoint(e.target.value)}
                placeholder="Ex. DAHMANE (ex. défunte BENCHERIF épouse DAHMANE)"
                className="w-full min-h-[40px] px-3 py-1.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm"
              />
            </div>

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

            <div>
              <label className="block text-xs font-semibold text-[#27272A] mb-1">
                Repère visuel (facultatif)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full min-h-[40px] px-3 py-1.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-xs"
              />
            </div>

            {formError && <p className="text-xs text-[#991B1B]">{formError}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] px-4 py-2 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-xl disabled:opacity-60 cursor-pointer"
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
                  {tombe.nomConjoint && (
                    <div className="py-2.5 flex items-baseline justify-between gap-4">
                      <dt className="text-[#52525B] shrink-0">{t('spouseSurnameLabel')}</dt>
                      <dd className="font-semibold text-[#18181B] text-end">
                        {tombe.nomConjoint}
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
              {tombe.notes && (
                <div className="py-2.5">
                  <dt className="text-[#52525B] mb-1">{t('visualLandmarkLabel')}</dt>
                  <dd className="text-[#18181B] leading-relaxed">{tombe.notes}</dd>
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

              {onReportIssue && (
                <button
                  type="button"
                  onClick={() => onReportIssue(tombe)}
                  className="w-full min-h-[36px] px-3 py-1.5 rounded-xl text-[11px] font-medium text-[#52525B] hover:text-[#991B1B] hover:bg-[#FEF2F2]/70 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('reportIssueBtn')}</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </article>
  );
}
