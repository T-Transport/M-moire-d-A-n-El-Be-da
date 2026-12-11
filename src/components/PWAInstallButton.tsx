import { useEffect, useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { useI18n } from '../lib/i18n.tsx';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function PWAInstallButton() {
  const { lang, t } = useI18n();
  const isAr = lang === 'ar';
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIOSDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }
  };

  if (isInstalled) {
    return null;
  }

  if (deferredPrompt) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold whitespace-nowrap shadow-sm transition-colors cursor-pointer"
        title={t('installApp')}
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">{t('installApp')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#D4D0C5] bg-[#F7F6F2] hover:bg-[#EFECE6] text-xs font-semibold text-[#18181B] whitespace-nowrap cursor-pointer"
          title={t('installIos')}
        >
          <Share2 className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
          <span className="hidden sm:inline">{t('installIos')}</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="bg-white rounded-2xl border border-[#E4E2DC] shadow-2xl max-w-sm w-full p-6 relative space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="absolute top-4 right-4 p-1.5 text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F3EE] rounded-lg cursor-pointer"
                aria-label={t('close')}
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>

              <h3 className="font-display text-lg font-semibold text-[#18181B]">
                {t('iosGuideTitle')}
              </h3>

              <div className="space-y-2 text-xs text-[#3F3F46] leading-relaxed">
                <p>{t('iosGuideStep1')}</p>
                <p>{t('iosGuideStep2')}</p>
              </div>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[40px] px-4 py-2 bg-[#14532D] text-white text-xs font-semibold rounded-xl hover:bg-[#166534] transition-colors cursor-pointer"
              >
                {t('close')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
