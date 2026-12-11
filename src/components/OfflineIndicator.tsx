import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall.ts';
import { useI18n } from '../lib/i18n.tsx';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const { t } = useI18n();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-18 md:bottom-4 start-4 z-[550] flex items-center gap-2 rounded-xl bg-[#92400E] px-3.5 py-2 text-xs font-semibold text-white shadow-lg border border-white/20"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{t('offlineBanner')}</span>
    </div>
  );
}
