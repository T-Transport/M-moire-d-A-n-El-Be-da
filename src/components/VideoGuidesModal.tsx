import { useState, useEffect, useCallback } from 'react';
import {
  X,
  Play,
  Pause,
  ChevronRight,
  ChevronLeft,
  Bookmark,
  MapPin,
  Search,
  Compass,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { useI18n } from '../lib/i18n.tsx';

interface VideoGuidesModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'contribute' | 'search';
}

export function VideoGuidesModal({ isOpen, onClose, initialTab = 'contribute' }: VideoGuidesModalProps) {
  const { lang, t } = useI18n();
  const [activeTab, setActiveTab] = useState<'contribute' | 'search'>(initialTab);
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
    setCurrentStepIdx(0);
    setIsPlaying(false);
  }, [isOpen, initialTab]);

  const contributeSteps = [
    {
      titleFr: '1. Activer le mode contribution',
      titleAr: '1. تفعيل وضع المساهمة',
      descFr: 'Cliquez sur le bouton "Ajouter sur la carte" dans le panneau de navigation pour démarrer l’ajout d’une sépulture.',
      descAr: 'اضغط على زر "إضافة على الخريطة" في لوحة التنقل لبدء إضافة قبر جديد.',
      icon: MapPin,
      color: 'bg-emerald-600',
    },
    {
      titleFr: '2. Sélectionner le Carré sur la carte',
      titleAr: '2. اختيار المربع على الخريطة',
      descFr: 'Zoomez et cliquez sur l’un des 103 carrés officiels du cimetière d’Aïn El Beïda.',
      descAr: 'قم بالتقريب واضغط على أحد المربعات الـ 103 الرسمية لمقبرة عين البيضاء.',
      icon: Sparkles,
      color: 'bg-teal-600',
    },
    {
      titleFr: '3. Placer le repère et enregistrer',
      titleAr: '3. تحديد الموقع والحفظ',
      descFr: 'Glissez le croissant orange à l’emplacement exact, puis remplissez les informations bilingues (FR/AR).',
      descAr: 'اسحب الهلال البرتقالي إلى الموقع الدقيق، ثم املأ البيانات ثنائية اللغة (فرنسية / عربية).',
      icon: CheckCircle2,
      color: 'bg-green-700',
    },
  ];

  const searchSteps = [
    {
      titleFr: '1. Rechercher par nom de famille',
      titleAr: '1. البحث باللقب العائلي',
      descFr: 'Tapez au moins 2 caractères du nom de famille dans la barre de recherche unifiée (compatible Français et Arabe).',
      descAr: 'اكتب حرفين على الأقل من اللقب العائلي في شريط البحث الموحد (متوافق مع الفرنسية والعربية).',
      icon: Search,
      color: 'bg-blue-600',
    },
    {
      titleFr: '2. Sauvegarder dans vos favoris',
      titleAr: '2. حفظ في المفضلة',
      descFr: 'Cliquez sur l’icône "Ajouter aux favoris" (Bookmark) sur la fiche ou les résultats. Jusqu’à 50 favoris hors-ligne.',
      descAr: 'اضغط على أيقونة "الحفظ في المفضلة" على البطاقة أو النتائج. يمكن حفظ حتى 50 مفضلة بدون إنترنت.',
      icon: Bookmark,
      color: 'bg-amber-600',
    },
    {
      titleFr: '3. Guidage piéton & Boussole hors-ligne',
      titleAr: '3. التوجيه والبوصلة بدون نت',
      descFr: 'Retrouvez vos proches dans l’onglet "Mes favoris", organisez-les par groupe et lancez le guidage GPS et boussole.',
      descAr: 'اعثر على أقاربك في تبويب "المفضلة"، نظمهم في مجموعات وابدأ التوجيه بالـ GPS والبوصلة.',
      icon: Compass,
      color: 'bg-indigo-600',
    },
  ];

  const steps = activeTab === 'contribute' ? contributeSteps : searchSteps;

  // Auto-advance simulation steps when playing
  useEffect(() => {
    if (!isOpen || !isPlaying) return;
    const timer = window.setTimeout(() => {
      if (currentStepIdx < steps.length - 1) {
        setCurrentStepIdx((prev) => prev + 1);
      } else {
        setIsPlaying(false);
      }
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [isOpen, isPlaying, currentStepIdx, steps.length]);

  const handleNext = useCallback(() => {
    if (currentStepIdx < steps.length - 1) {
      setCurrentStepIdx((prev) => prev + 1);
    } else {
      setCurrentStepIdx(0);
      setIsPlaying(false);
    }
  }, [currentStepIdx, steps.length]);

  const handlePrev = useCallback(() => {
    if (currentStepIdx > 0) {
      setCurrentStepIdx((prev) => prev - 1);
    }
  }, [currentStepIdx]);

  if (!isOpen) return null;

  const currentStep = steps[currentStepIdx];
  const StepIcon = currentStep.icon;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-guide-title"
      className="fixed inset-0 z-[1000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fade-in"
    >
      <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden border border-[#D4D0C5] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-[#14532D] text-white">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#FDE047]" aria-hidden="true" />
            <h2 id="video-guide-title" className="text-sm font-bold tracking-wide">
              {t('videoGuidesTitle')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
            aria-label={t('closeGuide')}
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 bg-[#F4F3EE] border-b border-[#E4E2DC] p-1.5 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('contribute');
              setCurrentStepIdx(0);
              setIsPlaying(false);
            }}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'contribute'
                ? 'bg-white text-[#14532D] shadow-sm border border-[#14532D]/20'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            {t('videoGuideContributeTitle')}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('search');
              setCurrentStepIdx(0);
              setIsPlaying(false);
            }}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'search'
                ? 'bg-white text-[#14532D] shadow-sm border border-[#14532D]/20'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            {t('videoGuideSearchFavoritesTitle')}
          </button>
        </div>

        {/* Video Player Simulation Screen */}
        <div className="p-6 bg-[#09090B] text-white relative min-h-[260px] flex flex-col items-center justify-center text-center overflow-hidden">
          {/* Background Animated Glow */}
          <div className="absolute inset-0 bg-gradient-to-tr from-[#14532D]/30 via-transparent to-blue-900/20 pointer-events-none" />

          {/* Step Icon Badge */}
          <div className={`w-16 h-16 rounded-2xl ${currentStep.color} flex items-center justify-center shadow-lg mb-4 transform transition-all duration-300 scale-100`}>
            <StepIcon className="w-8 h-8 text-white" aria-hidden="true" />
          </div>

          {/* Step Counter */}
          <span className="text-[11px] font-mono text-zinc-400 mb-2 uppercase tracking-widest">
            {lang === 'ar' ? `الخطوة ${currentStepIdx + 1} من ${steps.length}` : `Étape ${currentStepIdx + 1} sur ${steps.length}`}
          </span>

          {/* Title */}
          <h3 className="text-base sm:text-lg font-bold text-white mb-2">
            {lang === 'ar' ? currentStep.titleAr : currentStep.titleFr}
          </h3>

          {/* Description */}
          <p className="text-xs sm:text-sm text-zinc-300 max-w-md leading-relaxed">
            {lang === 'ar' ? currentStep.descAr : currentStep.descFr}
          </p>

          {/* Progress Bars */}
          <div className="absolute bottom-3 left-6 right-6 flex items-center gap-1.5">
            {steps.map((_, idx) => (
              <div
                key={idx}
                className={`h-1 flex-1 rounded-full transition-all duration-300 ${
                  idx <= currentStepIdx ? 'bg-emerald-500' : 'bg-zinc-700'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Controls Bar */}
        <div className="flex items-center justify-between p-4 bg-[#F7F6F2] border-t border-[#E4E2DC]">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentStepIdx === 0}
            className="px-3.5 py-2 bg-white hover:bg-[#E4E2DC] text-[#18181B] text-xs font-semibold rounded-xl border border-[#D4D0C5] disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            <span>{t('prevStep')}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsPlaying((prev) => !prev)}
            className="px-4 py-2 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-bold rounded-xl shadow-md inline-flex items-center gap-2 cursor-pointer"
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>{t('pauseVideo')}</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>{t('playVideo')}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleNext}
            className="px-3.5 py-2 bg-white hover:bg-[#E4E2DC] text-[#18181B] text-xs font-semibold rounded-xl border border-[#D4D0C5] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>{currentStepIdx === steps.length - 1 ? (lang === 'ar' ? 'إعادة' : 'Recommencer') : t('nextStep')}</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
