import { Home, Info, Languages, MapPin, PlusCircle, QrCode, ShieldCheck } from 'lucide-react';
import { useI18n } from '../lib/i18n.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export type AppView = 'landing' | 'explorer' | 'contribute' | 'about' | 'admin';

interface TopBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onOpenQr?: () => void;
}

export function TopBar({ activeView, onNavigate, onOpenQr }: TopBarProps) {
  const { lang, toggleLang, t } = useI18n();

  return (
    <>
      <header className="sticky top-0 z-30 bg-white border-b border-[#E4E2DC]">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="font-display text-base sm:text-lg md:text-xl font-semibold tracking-tight text-[#18181B] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] cursor-pointer"
          >
            {t('appName')}
          </button>

          {/* Zone 2: Clean single-line typography nav links */}
          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => onNavigate('landing')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 cursor-pointer ${
                activeView === 'landing'
                  ? 'text-[#14532D] border-[#14532D] font-semibold'
                  : 'text-[#52525B] border-transparent hover:text-[#18181B]'
              }`}
            >
              {t('navLanding')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('explorer')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 cursor-pointer ${
                activeView === 'explorer'
                  ? 'text-[#14532D] border-[#14532D] font-semibold'
                  : 'text-[#52525B] border-transparent hover:text-[#18181B]'
              }`}
            >
              {t('navExplorer')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('contribute')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 cursor-pointer ${
                activeView === 'contribute'
                  ? 'text-[#14532D] border-[#14532D] font-semibold'
                  : 'text-[#52525B] border-transparent hover:text-[#18181B]'
              }`}
            >
              {t('navContribute')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 cursor-pointer ${
                activeView === 'about'
                  ? 'text-[#14532D] border-[#14532D] font-semibold'
                  : 'text-[#52525B] border-transparent hover:text-[#18181B]'
              }`}
            >
              {t('navAbout')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 cursor-pointer ${
                activeView === 'admin'
                  ? 'text-[#14532D] border-[#14532D] font-semibold'
                  : 'text-[#52525B] border-transparent hover:text-[#18181B]'
              }`}
            >
              {t('navAdmin')}
            </button>
          </nav>

          {/* Zone 3: Language switcher + PWA Install + Primary CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg border border-[#D4D0C5] bg-[#F7F6F2] hover:bg-[#EFECE6] text-xs font-semibold text-[#18181B] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              aria-label={lang === 'fr' ? 'Passer en arabe' : 'التبديل إلى الفرنسية'}
              title={lang === 'fr' ? 'العربية' : 'Français'}
            >
              <Languages className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
              <span>{lang === 'fr' ? 'العربية' : 'FR'}</span>
            </button>

            {onOpenQr && (
              <button
                type="button"
                onClick={onOpenQr}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg border border-[#D4D0C5] bg-white hover:bg-[#F7F6F2] text-xs font-semibold text-[#18181B] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                aria-label={lang === 'ar' ? 'رمز QR للتطبيق' : 'QR Code de l’application'}
                title={lang === 'ar' ? 'رمز QR للتطبيق' : 'QR Code de l’application'}
              >
                <QrCode className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
                <span className="hidden sm:inline">QR</span>
              </button>
            )}

            <PWAInstallButton />

            <button
              type="button"
              onClick={() => onNavigate('contribute')}
              className="hidden lg:inline-flex items-center px-4 py-2 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#166534] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] cursor-pointer"
            >
              {t('addTombCta')}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile bottom thumb navigation bar */}
      <nav
        aria-label="Navigation mobile"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#E4E2DC] grid grid-cols-5 h-15"
      >
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-medium transition-colors cursor-pointer ${
            activeView === 'landing' ? 'text-[#14532D] font-semibold' : 'text-[#52525B]'
          }`}
        >
          <Home className="w-5 h-5" aria-hidden="true" />
          <span className="whitespace-nowrap">{t('navLandingShort')}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('explorer')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-medium transition-colors cursor-pointer ${
            activeView === 'explorer' ? 'text-[#14532D] font-semibold' : 'text-[#52525B]'
          }`}
        >
          <MapPin className="w-5 h-5" aria-hidden="true" />
          <span className="whitespace-nowrap">{t('navExplorer')}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('contribute')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-medium transition-colors cursor-pointer ${
            activeView === 'contribute' ? 'text-[#14532D] font-semibold' : 'text-[#52525B]'
          }`}
        >
          <PlusCircle className="w-5 h-5" aria-hidden="true" />
          <span className="whitespace-nowrap">{t('navContribute')}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('about')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-medium transition-colors cursor-pointer ${
            activeView === 'about' ? 'text-[#14532D] font-semibold' : 'text-[#52525B]'
          }`}
        >
          <Info className="w-5 h-5" aria-hidden="true" />
          <span className="whitespace-nowrap">{t('navAboutShort')}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('admin')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-medium transition-colors cursor-pointer ${
            activeView === 'admin' ? 'text-[#14532D] font-semibold' : 'text-[#52525B]'
          }`}
        >
          <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          <span className="whitespace-nowrap">{t('navAdminShort')}</span>
        </button>
      </nav>
    </>
  );
}
