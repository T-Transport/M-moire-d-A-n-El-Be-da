import { useEffect, useState } from 'react';
import { MapPin, Search, PlusCircle, Heart, ShieldCheck, Compass, Sparkles, QrCode } from 'lucide-react';
import { useI18n } from '../lib/i18n.tsx';
import { ORAN_MUSLIM_CEMETERIES } from '../data/oranCemeteries.ts';
import { fetchCemeteries, fetchWilayas } from '../lib/phpApi.ts';
import type { AppView } from './TopBar.tsx';

interface CimetiereItem {
  id: string;
  nom_fr: string;
  nom_ar: string;
  commune_fr: string;
  commune_ar: string;
  wilaya_code: string;
  latitude: number;
  longitude: number;
  zoom_defaut: number;
}

interface WilayaItem {
  code: string;
  nom_fr: string;
  nom_ar: string;
}

interface LandingViewProps {
  onNavigate: (view: AppView) => void;
  onSelectCemetery: (cemeteryId: string) => void;
  onSearchByWilaya: (wilayaCode: string, query: string) => void;
  visibleCemeteryIds?: string[];
  onOpenQr?: () => void;
}

const FALLBACK_CEMETERIES: CimetiereItem[] = ORAN_MUSLIM_CEMETERIES.map((c) => ({
  id: c.id,
  nom_fr: c.nomFr,
  nom_ar: c.nomAr,
  commune_fr: c.communeFr,
  commune_ar: c.communeAr,
  wilaya_code: c.wilayaCode,
  latitude: c.center[0],
  longitude: c.center[1],
  zoom_defaut: c.defaultZoom,
}));

export function LandingView({
  onNavigate,
  onSelectCemetery,
  onSearchByWilaya,
  visibleCemeteryIds,
  onOpenQr,
}: LandingViewProps) {
  const { lang } = useI18n();
  const [cimetieres, setCimetieres] = useState<CimetiereItem[]>(FALLBACK_CEMETERIES);
  const [wilayas, setWilayas] = useState<WilayaItem[]>([]);

  const [selectedCemeteryId, setSelectedCemeteryId] = useState('ain-el-beida');
  const [selectedWilayaCode, setSelectedWilayaCode] = useState('31');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [loadingCemeteries, setLoadingCemeteries] = useState(false);

  const visibleKey = visibleCemeteryIds?.join(',') ?? '';

  useEffect(() => {
    Promise.all([fetchCemeteries(), fetchWilayas()])
      .then(([cemList, wilList]) => {
        if (cemList.length > 0) setCimetieres(cemList.filter((c) => c.visible));
        if (wilList.length > 0) setWilayas(wilList);
      })
      .catch(() => {
        // fallback defaults
      })
      .finally(() => setLoadingCemeteries(false));
  }, [visibleKey]);

  const visibleCemeteries = visibleCemeteryIds
    ? cimetieres.filter((c) => visibleCemeteryIds.includes(c.id))
    : cimetieres;

  useEffect(() => {
    if (visibleCemeteries.length === 0) {
      if (selectedCemeteryId !== '') setSelectedCemeteryId('');
      return;
    }
    if (!visibleCemeteries.some((c) => c.id === selectedCemeteryId)) {
      setSelectedCemeteryId(visibleCemeteries[0].id);
    }
  }, [visibleCemeteries, selectedCemeteryId]);

  const handleExploreCemetery = () => {
    if (!selectedCemeteryId || visibleCemeteries.length === 0) return;
    onSelectCemetery(selectedCemeteryId);
    onNavigate('explorer');
  };

  const handleWilayaSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = searchQuery.trim();
    if (cleaned.length < 2) {
      setSearchError(
        lang === 'ar'
          ? 'يرجى إدخال حرفين على الأقل للبحث.'
          : 'Veuillez saisir au moins 2 caractères pour rechercher.',
      );
      return;
    }
    setSearchError(null);
    onSearchByWilaya(selectedWilayaCode, cleaned);
    onNavigate('explorer');
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F4F1EA] text-[#18181B] selection:bg-[#14532D] selection:text-white">
      {/* Hero Section */}
      <section className="relative bg-[#1B4332] text-white py-16 md:py-24 px-4 sm:px-6 overflow-hidden">
        <div className="absolute inset-0 opacity-10 pointer-events-none bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:16px_16px]" />
        
        <div className="max-w-5xl mx-auto relative z-10 flex flex-col items-center text-center">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs sm:text-sm font-medium text-emerald-100 mb-6 backdrop-blur-sm">
            <Sparkles className="w-4 h-4 text-amber-300" aria-hidden="true" />
            <span>
              {lang === 'ar'
                ? 'مبادرة تطوعية • مجانية 100% وغير ربحية'
                : 'Initiative Citoyenne • 100% Gratuit & Non Lucratif'}
            </span>
          </div>

          {/* Main Title */}
          <h1 className="font-display text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight mb-4 leading-tight">
            {lang === 'ar' ? 'جيو مقبرة' : 'Geo-Cimetière'}
          </h1>
          <p className="text-lg sm:text-xl md:text-2xl text-emerald-100 font-light max-w-2xl mb-8">
            {lang === 'ar'
              ? 'تحديد مواقع القبور والذاكرة الجنائزية في الجزائر'
              : 'Géolocalisation & Mémoire Funéraire en Algérie'}
          </p>

          {/* Invocation / Dua */}
          <div className="bg-white/10 border border-white/15 rounded-2xl p-4 sm:p-5 max-w-xl text-center mb-6 backdrop-blur-sm">
            <p className="font-arabic text-base sm:text-lg text-amber-200 mb-1 leading-relaxed">
              اللهم ارحم موتانا وموتى المسلمين واجعل هذا العمل صدقة جارية
            </p>
            <p className="text-xs sm:text-sm text-emerald-200 italic">
              {lang === 'ar'
                ? 'اللهم ارحم موتانا وموتى المسلمين'
                : '« Que Dieu accorde Sa miséricorde à nos défunts et fasse de cette œuvre une aumône continue »'}
            </p>
          </div>
        </div>
      </section>

      {/* Access Cards Section */}
      <section className="max-w-5xl mx-auto w-full px-4 sm:px-6 -mt-8 relative z-20 mb-16">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Option A: Direct Cemetery Access */}
          <div className="bg-white rounded-3xl border border-[#E4E2DC] shadow-xl p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-2xl bg-[#14532D]/10 text-[#14532D] flex items-center justify-center mb-5">
                <MapPin className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-[#18181B] mb-2">
                {lang === 'ar' ? 'الخيار أ: الوصول المباشر حسب المقبرة' : 'Option A : Accès direct par Cimetière'}
              </h2>
              <p className="text-xs sm:text-sm text-[#52525B] mb-6 leading-relaxed">
                {lang === 'ar'
                  ? 'اختر المقبرة المطلوبة لعرض خريطتها التفصيلية المكونة من المربعات والمسارات والقبور بدقة مترية.'
                  : 'Sélectionnez le cimetière de votre choix pour afficher immédiatement sa carte détaillée avec carrés et allées.'}
              </p>

              <div className="mb-6">
                <label htmlFor="landing-cemetery-select" className="block text-xs font-semibold text-[#3F3F46] mb-2">
                  {lang === 'ar' ? 'اختر المقبرة' : 'Cimetière sélectionné'}
                </label>
                {visibleCemeteries.length === 0 ? (
                  <div className="w-full px-4 py-3 rounded-xl border border-[#D97706]/35 bg-[#FEF3C7]/60 text-xs text-[#92400E] leading-relaxed">
                    {lang === 'ar'
                      ? 'لا توجد مقبرة متاحة للعرض حاليًا. يمكن للمشرف إعادة تفعيلها من لوحة الإدارة.'
                      : 'Aucun cimetière n’est actuellement affiché au public. Un administrateur peut les réactiver depuis la gestion.'}
                  </div>
                ) : (
                  <select
                    id="landing-cemetery-select"
                    value={selectedCemeteryId}
                    onChange={(e) => setSelectedCemeteryId(e.target.value)}
                    disabled={loadingCemeteries}
                    className="w-full px-4 py-3 rounded-xl border border-[#D4D0C5] bg-[#F7F6F2] text-sm text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#14532D] cursor-pointer"
                  >
                    {visibleCemeteries.map((c) => (
                      <option key={c.id} value={c.id}>
                        {lang === 'ar' ? `${c.nom_ar} — ${c.commune_ar}` : `${c.nom_fr} — ${c.commune_fr} (${c.wilaya_code})`}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleExploreCemetery}
              disabled={visibleCemeteries.length === 0 || !selectedCemeteryId}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-[#14532D] hover:bg-[#166534] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl shadow-md transition-colors cursor-pointer"
            >
              <Compass className="w-5 h-5" aria-hidden="true" />
              <span>{lang === 'ar' ? 'استكشاف خريطة المقبرة' : 'Explorer la carte du cimetière'}</span>
            </button>
          </div>

          {/* Option B: Direct Deceased Search by Wilaya */}
          <div className="bg-white rounded-3xl border border-[#E4E2DC] shadow-xl p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-2xl bg-[#14532D]/10 text-[#14532D] flex items-center justify-center mb-5">
                <Search className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-[#18181B] mb-2">
                {lang === 'ar' ? 'الخيار ب: البحث المباشر عن متوفى' : 'Option B : Recherche directe d’un défunt'}
              </h2>
              <p className="text-xs sm:text-sm text-[#52525B] mb-6 leading-relaxed">
                {lang === 'ar'
                  ? 'ابحث بالاسم العائلي أو الشخصي مباشرة عبر ولايات الجزائر للوصول الفوري إلى القبر المطلوب.'
                  : 'Saisissez le nom de famille ou le prénom pour localiser instantanément la sépulture.'}
              </p>

              <form onSubmit={handleWilayaSearchSubmit} className="space-y-4 mb-6">
                <div>
                  <label htmlFor="landing-wilaya-select" className="block text-xs font-semibold text-[#3F3F46] mb-1.5">
                    {lang === 'ar' ? 'الولاية' : 'Wilaya'}
                  </label>
                  <select
                    id="landing-wilaya-select"
                    value={selectedWilayaCode}
                    onChange={(e) => setSelectedWilayaCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D0C5] bg-[#F7F6F2] text-xs text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#14532D] cursor-pointer"
                  >
                    {wilayas.map((w) => (
                      <option key={w.code} value={w.code}>
                        {lang === 'ar' ? `${w.code} - ${w.nom_ar}` : `${w.code} - ${w.nom_fr}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="landing-search-input" className="block text-xs font-semibold text-[#3F3F46] mb-1.5">
                    {lang === 'ar' ? 'اسم العائلة أو الميت (إجباري)' : 'Nom de famille ou défunt *'}
                  </label>
                  <input
                    id="landing-search-input"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      if (searchError) setSearchError(null);
                    }}
                    placeholder={lang === 'ar' ? 'مثال: بن علي أو BENALI' : 'Ex. BENALI ou بن علي'}
                    className="w-full px-4 py-3 rounded-xl border border-[#D4D0C5] bg-white text-sm text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  />
                  {searchError && (
                    <p className="mt-1.5 text-xs font-medium text-[#991B1B]">{searchError}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!searchQuery.trim()}
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-[#18181B] hover:bg-[#27272A] disabled:opacity-50 text-white font-semibold rounded-xl shadow-md transition-colors cursor-pointer"
                >
                  <Search className="w-5 h-5" aria-hidden="true" />
                  <span>{lang === 'ar' ? 'البحث عن المتوفى' : 'Rechercher le défunt'}</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* About & Sadaqa Jariya Section */}
      <section className="max-w-5xl mx-auto w-full px-4 sm:px-6 mb-16">
        <div className="bg-white rounded-3xl border border-[#E4E2DC] p-6 sm:p-10 shadow-sm">
          <div className="max-w-3xl mx-auto text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 mb-4">
              <Heart className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="text-2xl font-bold text-[#18181B] mb-3">
              {lang === 'ar' ? 'صدقة جارية' : 'Sadaqa Jariya (صدقة جارية)'}
            </h2>
            <p className="text-sm sm:text-base text-[#52525B] leading-relaxed mb-8">
              {lang === 'ar'
                ? 'مخصصة لذكرى الأموات وتخفيف المعاناة عن العائلات والزوار. التطبيقة مجانية 100%، بدون إعلانات نهائيًا ولا تقوم بأي تجارة أو إعادة بيع لبيانات العائلات.'
                : 'Dédiée à la mémoire des défunts et au soulagement des familles. Geo-Cimetière est 100 % gratuit, sans aucune publicité ni revente de données.'}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left mb-8">
              <div className="bg-[#F7F6F2] rounded-2xl p-5 border border-[#E4E2DC]">
                <h3 className="text-sm font-bold text-[#18181B] mb-2 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                  <span>{lang === 'ar' ? 'أصل المشروع' : 'Origine du projet'}</span>
                </h3>
                <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
                  {lang === 'ar'
                    ? 'جاءت الفكرة لمعالجة صعوبة إيجاد القبور في المقابر الكبرى (مثل 130 هكتارًا في مقبرة عين البيضاء بوهران) لتمكين كل عائلة من إيجاد قبر فقيدها بسهولة.'
                    : 'Née du constat de la difficulté pour les familles de retrouver l’emplacement exact d’une tombe dans de vastes nécropoles (à l’image des 130 hectares du cimetière d’Aïn El Beïda à Oran).'}
                </p>
              </div>

              <div className="bg-[#F7F6F2] rounded-2xl p-5 border border-[#E4E2DC]">
                <h3 className="text-sm font-bold text-[#18181B] mb-2 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                  <span>{lang === 'ar' ? 'الرسالة والأهداف' : 'Vocation & But'}</span>
                </h3>
                <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
                  {lang === 'ar'
                    ? 'تسهيل الزيارة وتكريس الذاكرة الجماعية عبر تضافر الجهود الشعبية، مع توفير توجيه دقيق للمشاة.'
                    : 'Faciliter le recueillement partout en Algérie, préserver la mémoire collective par la contribution citoyenne et guider précisément les visiteurs.'}
                </p>
              </div>
            </div>

            {/* Contribution Quick Link */}
            <div className="pt-4 border-t border-[#E4E2DC] flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-center sm:text-left">
                <p className="text-sm font-semibold text-[#18181B]">
                  {lang === 'ar' ? 'ترغب في إضافة أو توثيق قبر قريب؟' : 'Vous souhaitez renseigner une sépulture ?'}
                </p>
                <p className="text-xs text-[#52525B]">
                  {lang === 'ar' ? 'مساهمتك تشكل صدقة جارية نافعة.' : 'Votre contribution aide durablement les familles.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 shrink-0">
                {onOpenQr && (
                  <button
                    type="button"
                    onClick={onOpenQr}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-[#F7F6F2] border border-[#D4D0C5] text-[#18181B] text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    <QrCode className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                    <span>{lang === 'ar' ? 'رمز QR للتطبيق' : 'QR Code de l’app'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('contribute')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#14532D] hover:bg-[#166534] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" aria-hidden="true" />
                  <span>{lang === 'ar' ? 'المساهمة / إضافة قبر' : 'Contribuer / Ajouter une tombe'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
