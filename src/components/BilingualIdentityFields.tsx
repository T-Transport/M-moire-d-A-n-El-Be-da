import React, { useState } from 'react';
import { Languages, Sparkles } from 'lucide-react';
import { ArabicAssistInput } from './ArabicAssistInput';
import { useI18n } from '../lib/i18n';
import {
  autoTransliterateToArabic,
  autoTransliterateToLatin,
  hasArabicScript,
} from '../lib/phonetic';
import type { Tombe } from '../types';

export interface BilingualIdentityValues {
  nomFr: string;
  nomAr: string;
  prenomFr: string;
  prenomAr: string;
  nomConjointFr: string;
  nomConjointAr: string;
  notesFr?: string;
  notesAr?: string;
  langueReference: 'fr' | 'ar';
}

export function createEmptyBilingualValues(defaultRef: 'fr' | 'ar' = 'fr'): BilingualIdentityValues {
  return {
    nomFr: '',
    nomAr: '',
    prenomFr: '',
    prenomAr: '',
    nomConjointFr: '',
    nomConjointAr: '',
    notesFr: '',
    notesAr: '',
    langueReference: defaultRef,
  };
}

export function tombeToBilingualValues(
  tombe: Tombe | null,
  emptyIfUnnamed = false,
): BilingualIdentityValues {
  if (!tombe || (emptyIfUnnamed && tombe.statut === 'non_identifiee')) {
    return {
      ...createEmptyBilingualValues('fr'),
      notesFr: tombe?.notesFr ?? (tombe?.notes && !hasArabicScript(tombe.notes) ? tombe.notes : ''),
      notesAr: tombe?.notesAr ?? (tombe?.notes && hasArabicScript(tombe.notes) ? tombe.notes : ''),
    };
  }
  const ref: 'fr' | 'ar' =
    tombe.langueReference === 'ar' || tombe.langueReference === 'fr'
      ? tombe.langueReference
      : hasArabicScript(tombe.nom)
        ? 'ar'
        : 'fr';

  return {
    nomFr: tombe.nomFr ?? (!hasArabicScript(tombe.nom) ? tombe.nom : ''),
    nomAr: tombe.nomAr ?? (hasArabicScript(tombe.nom) ? tombe.nom : ''),
    prenomFr: tombe.prenomFr ?? (!hasArabicScript(tombe.prenom) ? tombe.prenom : ''),
    prenomAr: tombe.prenomAr ?? (hasArabicScript(tombe.prenom) ? tombe.prenom : ''),
    nomConjointFr:
      tombe.nomConjointFr ??
      (tombe.nomConjoint && !hasArabicScript(tombe.nomConjoint) ? tombe.nomConjoint : ''),
    nomConjointAr:
      tombe.nomConjointAr ??
      (tombe.nomConjoint && hasArabicScript(tombe.nomConjoint) ? tombe.nomConjoint : ''),
    notesFr: tombe.notesFr ?? (tombe.notes && !hasArabicScript(tombe.notes) ? tombe.notes : ''),
    notesAr: tombe.notesAr ?? (tombe.notes && hasArabicScript(tombe.notes) ? tombe.notes : ''),
    langueReference: ref,
  };
}

export function buildBilingualPayload(values: BilingualIdentityValues) {
  const nomFr = values.nomFr.trim() ? values.nomFr.trim().toUpperCase() : null;
  const nomAr = values.nomAr.trim() || null;
  const prenomFr = values.prenomFr.trim() || null;
  const prenomAr = values.prenomAr.trim() || null;
  const nomConjointFr = values.nomConjointFr.trim()
    ? values.nomConjointFr.trim().toUpperCase()
    : null;
  const nomConjointAr = values.nomConjointAr.trim() || null;
  const notesFr = values.notesFr?.trim() || null;
  const notesAr = values.notesAr?.trim() || null;

  let ref: 'fr' | 'ar' = values.langueReference;
  if (ref === 'ar' && !nomAr && !prenomAr && (nomFr || prenomFr)) ref = 'fr';
  if (ref === 'fr' && !nomFr && !prenomFr && (nomAr || prenomAr)) ref = 'ar';

  const nom = ref === 'ar' ? nomAr || nomFr || '' : nomFr || nomAr || '';
  const prenom = ref === 'ar' ? prenomAr || prenomFr || '' : prenomFr || prenomAr || '';
  const nomConjoint =
    ref === 'ar'
      ? nomConjointAr || nomConjointFr || null
      : nomConjointFr || nomConjointAr || null;
  const notes =
    ref === 'ar' ? notesAr || notesFr || null : notesFr || notesAr || null;

  const hasValidNom = Boolean((nomFr && nomFr.length >= 2) || (nomAr && nomAr.length >= 2));
  const hasValidPrenom = Boolean(
    (prenomFr && prenomFr.length >= 2) || (prenomAr && prenomAr.length >= 2),
  );

  return {
    nom,
    prenom,
    nomConjoint,
    notes,
    nomFr,
    nomAr,
    prenomFr,
    prenomAr,
    nomConjointFr,
    nomConjointAr,
    notesFr,
    notesAr,
    langueReference: ref,
    hasValidIdentity: hasValidNom && hasValidPrenom,
  };
}

type IdentitySubKey =
  | 'nomFr'
  | 'nomAr'
  | 'prenomFr'
  | 'prenomAr'
  | 'nomConjointFr'
  | 'nomConjointAr';

interface BilingualIdentityFieldsProps {
  values: BilingualIdentityValues;
  onChange: (next: BilingualIdentityValues) => void;
  compact?: boolean;
  includeNotes?: boolean;
  required?: boolean;
  idPrefix?: string;
}

export const BilingualIdentityFields: React.FC<BilingualIdentityFieldsProps> = ({
  values,
  onChange,
  compact = false,
  includeNotes = false,
  required = true,
  idPrefix = 'bi',
}) => {
  const { t, dir } = useI18n();

  const [userEdited, setUserEdited] = useState<Partial<Record<IdentitySubKey, boolean>>>(() => ({
    nomFr: Boolean(values.nomFr.trim()),
    nomAr: Boolean(values.nomAr.trim()),
    prenomFr: Boolean(values.prenomFr.trim()),
    prenomAr: Boolean(values.prenomAr.trim()),
    nomConjointFr: Boolean(values.nomConjointFr.trim()),
    nomConjointAr: Boolean(values.nomConjointAr.trim()),
  }));

  const [suggested, setSuggested] = useState<Partial<Record<IdentitySubKey, boolean>>>({});
  const [refManuallyChosen, setRefManuallyChosen] = useState(false);

  const updatePair = (
    sourceKey: IdentitySubKey,
    targetKey: IdentitySubKey,
    rawNext: string,
    mode: 'fr_to_ar' | 'ar_to_fr',
    casing: 'upper' | 'title',
  ) => {
    const nextValues: BilingualIdentityValues = {
      ...values,
      [sourceKey]: rawNext,
    };

    const nextEdited: Partial<Record<IdentitySubKey, boolean>> = {
      ...userEdited,
      [sourceKey]: rawNext.trim().length > 0,
    };
    const nextSuggested: Partial<Record<IdentitySubKey, boolean>> = {
      ...suggested,
      [sourceKey]: false,
    };

    // Auto-determine original input language if user hasn't manually forced it
    if (!refManuallyChosen && (sourceKey === 'nomFr' || sourceKey === 'nomAr' || sourceKey === 'prenomFr' || sourceKey === 'prenomAr')) {
      if (mode === 'ar_to_fr' && hasArabicScript(rawNext) && !nextEdited.nomFr && !nextEdited.prenomFr) {
        nextValues.langueReference = 'ar';
      } else if (mode === 'fr_to_ar' && rawNext.trim().length > 0 && !nextEdited.nomAr && !nextEdited.prenomAr) {
        nextValues.langueReference = 'fr';
      }
    }

    // Real-time auto-transliteration into the opposite field if not manually locked
    const canAutoFillTarget = !nextEdited[targetKey] || Boolean(nextSuggested[targetKey]);
    if (canAutoFillTarget) {
      if (!rawNext.trim()) {
        if (nextSuggested[targetKey]) {
          nextValues[targetKey] = '';
          nextSuggested[targetKey] = false;
        }
      } else {
        const autoText =
          mode === 'fr_to_ar'
            ? autoTransliterateToArabic(rawNext)
            : autoTransliterateToLatin(rawNext, casing);
        if (autoText) {
          nextValues[targetKey] = autoText;
          nextSuggested[targetKey] = true;
        } else if (nextSuggested[targetKey]) {
          nextValues[targetKey] = '';
          nextSuggested[targetKey] = false;
        }
      }
    }

    setUserEdited(nextEdited);
    setSuggested(nextSuggested);
    onChange(nextValues);
  };

  const renderSuggestedBadge = (field: IdentitySubKey) => {
    if (!suggested[field] || !values[field].trim()) return null;
    return (
      <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#1B4332]">
        <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
        {t('suggestedTranslitHint')}
      </span>
    );
  };

  const inputBase = compact
    ? 'w-full min-h-[40px] px-3 py-2 bg-white border border-[#D4D4D8] rounded text-sm text-[#18181B] placeholder:text-[#71717A] focus:border-[#1B4332] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15'
    : 'w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-[#D4D4D8] rounded text-sm text-[#18181B] placeholder:text-[#71717A] focus:border-[#1B4332] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15';

  const arInputBase = compact
    ? 'w-full min-h-[40px] ps-3 py-2 bg-white border border-[#D4D4D8] rounded text-sm text-[#18181B] placeholder:text-[#71717A] focus:border-[#1B4332] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15'
    : 'w-full min-h-[46px] ps-3.5 py-2.5 bg-white border border-[#D4D4D8] rounded text-sm text-[#18181B] placeholder:text-[#71717A] focus:border-[#1B4332] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15';

  const gridClass = compact ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-1 sm:grid-cols-2 gap-3';

  return (
    <div dir={dir} className="space-y-3.5">
      {/* Original input language (reference priority) selector */}
      <div className="p-2.5 rounded border border-[#E4E4E7] bg-[#F8FAF8] flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3F3F46]">
          <Languages className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
          {t('bilingualRefLangLabel')}
        </span>
        <div className="inline-flex rounded border border-[#D4D4D8] bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => {
              setRefManuallyChosen(true);
              onChange({ ...values, langueReference: 'fr' });
            }}
            className={`px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              values.langueReference === 'fr'
                ? 'bg-[#1B4332] text-white'
                : 'text-[#52525B] hover:bg-[#F4F4F5]'
            }`}
          >
            {t('bilingualRefFr')}
          </button>
          <button
            type="button"
            onClick={() => {
              setRefManuallyChosen(true);
              onChange({ ...values, langueReference: 'ar' });
            }}
            className={`px-2.5 py-1 text-xs font-semibold border-s border-[#D4D4D8] transition-colors cursor-pointer ${
              values.langueReference === 'ar'
                ? 'bg-[#1B4332] text-white'
                : 'text-[#52525B] hover:bg-[#F4F4F5]'
            }`}
          >
            {t('bilingualRefAr')}
          </button>
        </div>
      </div>

      {/* Surname (Nom / اللقب) */}
      <div className="p-3 rounded border border-[#E4E4E7] bg-white space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#18181B]">
            {t('familyNameLabel')} {required ? '*' : ''}
          </span>
        </div>
        <div className={gridClass}>
          <div>
            <label
              htmlFor={`${idPrefix}-nom-fr`}
              className="block text-[11px] font-medium text-[#52525B] mb-1"
            >
              {t('fieldFrenchLabel')}
            </label>
            <input
              id={`${idPrefix}-nom-fr`}
              type="text"
              dir="ltr"
              lang="fr"
              value={values.nomFr}
              onChange={(e) =>
                updatePair('nomFr', 'nomAr', e.target.value, 'fr_to_ar', 'upper')
              }
              placeholder="ex. BENCHERIF"
              maxLength={100}
              className={`${inputBase} uppercase`}
            />
            {renderSuggestedBadge('nomFr')}
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-nom-ar`}
              className="block text-[11px] font-medium text-[#52525B] mb-1"
            >
              {t('fieldArabicLabel')}
            </label>
            <ArabicAssistInput
              id={`${idPrefix}-nom-ar`}
              value={values.nomAr}
              onChange={(val) => updatePair('nomAr', 'nomFr', val, 'ar_to_fr', 'upper')}
              placeholder="مثال: بن شريف"
              maxLength={100}
              inputClassName={arInputBase}
            />
            {renderSuggestedBadge('nomAr')}
          </div>
        </div>
      </div>

      {/* Given Name (Prénom / الاسم) */}
      <div className="p-3 rounded border border-[#E4E4E7] bg-white space-y-2">
        <span className="block text-xs font-semibold text-[#18181B]">
          {t('firstNameFieldLabel')} {required ? '*' : ''}
        </span>
        <div className={gridClass}>
          <div>
            <label
              htmlFor={`${idPrefix}-prenom-fr`}
              className="block text-[11px] font-medium text-[#52525B] mb-1"
            >
              {t('fieldFrenchLabel')}
            </label>
            <input
              id={`${idPrefix}-prenom-fr`}
              type="text"
              dir="ltr"
              lang="fr"
              value={values.prenomFr}
              onChange={(e) =>
                updatePair('prenomFr', 'prenomAr', e.target.value, 'fr_to_ar', 'title')
              }
              placeholder="ex. Fatima"
              maxLength={100}
              className={inputBase}
            />
            {renderSuggestedBadge('prenomFr')}
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-prenom-ar`}
              className="block text-[11px] font-medium text-[#52525B] mb-1"
            >
              {t('fieldArabicLabel')}
            </label>
            <ArabicAssistInput
              id={`${idPrefix}-prenom-ar`}
              value={values.prenomAr}
              onChange={(val) => updatePair('prenomAr', 'prenomFr', val, 'ar_to_fr', 'title')}
              placeholder="مثال: فاطمة"
              maxLength={100}
              inputClassName={arInputBase}
            />
            {renderSuggestedBadge('prenomAr')}
          </div>
        </div>
      </div>

      {/* Spouse Name (Nom du conjoint — optionnel) */}
      <div className="p-3 rounded border border-[#E4E4E7] bg-white space-y-2">
        <span className="block text-xs font-semibold text-[#18181B]">
          {t('spouseNameFieldLabel')}
        </span>
        <div className={gridClass}>
          <div>
            <label
              htmlFor={`${idPrefix}-conjoint-fr`}
              className="block text-[11px] font-medium text-[#52525B] mb-1"
            >
              {t('fieldFrenchLabel')}
            </label>
            <input
              id={`${idPrefix}-conjoint-fr`}
              type="text"
              dir="ltr"
              lang="fr"
              value={values.nomConjointFr}
              onChange={(e) =>
                updatePair(
                  'nomConjointFr',
                  'nomConjointAr',
                  e.target.value,
                  'fr_to_ar',
                  'upper',
                )
              }
              placeholder="ex. DAHMANE"
              maxLength={100}
              className={`${inputBase} uppercase`}
            />
            {renderSuggestedBadge('nomConjointFr')}
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-conjoint-ar`}
              className="block text-[11px] font-medium text-[#52525B] mb-1"
            >
              {t('fieldArabicLabel')}
            </label>
            <ArabicAssistInput
              id={`${idPrefix}-conjoint-ar`}
              value={values.nomConjointAr}
              onChange={(val) =>
                updatePair('nomConjointAr', 'nomConjointFr', val, 'ar_to_fr', 'upper')
              }
              placeholder="مثال: دحمان"
              maxLength={100}
              inputClassName={arInputBase}
            />
            {renderSuggestedBadge('nomConjointAr')}
          </div>
        </div>
      </div>

      {/* Optional Bilingual Notes / Visual Landmarks */}
      {includeNotes && (
        <div className="p-3 rounded border border-[#E4E4E7] bg-white space-y-2">
          <div className={gridClass}>
            <div>
              <label
                htmlFor={`${idPrefix}-notes-fr`}
                className="block text-xs font-medium text-[#52525B] mb-1"
              >
                {t('bilingualNotesFrLabel')}
              </label>
              <textarea
                id={`${idPrefix}-notes-fr`}
                dir="ltr"
                lang="fr"
                rows={2}
                maxLength={400}
                value={values.notesFr ?? ''}
                onChange={(e) => onChange({ ...values, notesFr: e.target.value })}
                placeholder="ex. Stèle en marbre blanc près de l’allée..."
                className={`${inputBase} resize-none`}
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-notes-ar`}
                className="block text-xs font-medium text-[#52525B] mb-1"
              >
                {t('bilingualNotesArLabel')}
              </label>
              <textarea
                id={`${idPrefix}-notes-ar`}
                dir="rtl"
                lang="ar"
                rows={2}
                maxLength={400}
                value={values.notesAr ?? ''}
                onChange={(e) => onChange({ ...values, notesAr: e.target.value })}
                placeholder="مثال: شاهد رخامي أبيض قرب الممر..."
                className={`${inputBase} resize-none`}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
