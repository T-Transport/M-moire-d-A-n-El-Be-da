import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  Image as ImageIcon,
  QrCode,
  Share2,
  X,
} from 'lucide-react';
import { useI18n } from '../lib/i18n.tsx';
import {
  buildExportFilename,
  buildOfflineQrText,
  buildShareableOfflineCardUrl,
  buildStandaloneOfflineHtml,
  generateQrCodeDataUrl,
  renderCemeteryMapPoster,
  triggerFileDownload,
  type OfflineExportPayload,
  type QrExportMode,
} from '../lib/offlineMapExport.ts';
import type { CemeteryLandmark, MatchingZone, Tombe } from '../types.ts';

interface OfflineMapExportModalProps {
  open: boolean;
  onClose: () => void;
  searchLabel?: string;
  tombes: Tombe[];
  landmarks?: CemeteryLandmark[];
  matchingZones: MatchingZone[];
  focusedCarre?: string;
}

export function OfflineMapExportModal({
  open,
  onClose,
  searchLabel,
  tombes,
  landmarks,
  matchingZones,
  focusedCarre,
}: OfflineMapExportModalProps) {
  const { lang, t } = useI18n();
  const [qrMode, setQrMode] = useState<QrExportMode>('offline_text');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [posterDataUrl, setPosterDataUrl] = useState<string | null>(null);
  const [posterBlob, setPosterBlob] = useState<Blob | null>(null);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);
  const [canShareFile, setCanShareFile] = useState(false);

  const payload: OfflineExportPayload = useMemo(
    () => ({
      lang,
      searchLabel,
      tombes,
      landmarks,
      matchingZones,
      focusedCarre,
    }),
    [lang, searchLabel, tombes, landmarks, matchingZones, focusedCarre],
  );

  const offlineText = useMemo(() => buildOfflineQrText(payload), [payload]);
  const shareUrl = useMemo(
    () => (open ? buildShareableOfflineCardUrl(payload) : ''),
    [open, payload],
  );

  const qrContent = qrMode === 'offline_text' ? offlineText : shareUrl;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const buildAssets = async () => {
      setRendering(true);
      setError(null);
      try {
        const qr = await generateQrCodeDataUrl(qrContent, 360);
        if (cancelled) return;
        setQrDataUrl(qr);

        const { dataUrl, blob } = await renderCemeteryMapPoster(payload, qr);
        if (cancelled) return;
        setPosterDataUrl(dataUrl);
        setPosterBlob(blob);

        try {
          const testFile = new File([blob], 'carte.png', { type: 'image/png' });
          setCanShareFile(Boolean(navigator.canShare && navigator.canShare({ files: [testFile] })));
        } catch {
          setCanShareFile(false);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Impossible de générer la carte hors-ligne pour le moment.',
          );
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    buildAssets();
    return () => {
      cancelled = true;
    };
  }, [open, payload, qrContent]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleDownloadPosterPng = () => {
    if (!posterBlob) return;
    triggerFileDownload(posterBlob, buildExportFilename('carte', searchLabel, 'png'));
  };

  const handleDownloadStandaloneHtml = () => {
    if (!qrDataUrl) return;
    const html = buildStandaloneOfflineHtml(payload, qrDataUrl);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    triggerFileDownload(blob, buildExportFilename('carte-interactive', searchLabel, 'html'));
  };

  const handleDownloadQrPng = async () => {
    if (!qrDataUrl) return;
    try {
      const res = await fetch(qrDataUrl);
      const blob = await res.blob();
      triggerFileDownload(blob, buildExportFilename('qrcode', searchLabel, 'png'));
    } catch {
      // ignore
    }
  };

  const handleSharePoster = async () => {
    if (!posterBlob || !navigator.share) return;
    try {
      const filename = buildExportFilename('carte', searchLabel, 'png');
      const file = new File([posterBlob], filename, { type: 'image/png' });
      await navigator.share({
        title:
          lang === 'ar'
            ? 'خريطة مقبرة عين البيضاء'
            : `Carte Cimetière d'Aïn El Beïda${searchLabel ? ` — ${searchLabel}` : ''}`,
        text: offlineText,
        files: [file],
      });
    } catch {
      // Share cancelled
    }
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(qrMode === 'offline_text' ? offlineText : shareUrl);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="offline-export-title"
      className="fixed inset-0 z-[700] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full sm:max-w-5xl max-h-[92vh] rounded-t-3xl sm:rounded-2xl border border-[#D4D0C5] shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#E4E2DC] flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2
              id="offline-export-title"
              className="font-display text-lg sm:text-xl font-semibold text-[#18181B]"
            >
              {t('exportModalTitle')}
            </h2>
            <p className="text-xs text-[#52525B] mt-0.5">
              {t('exportModalSubtitle')}
              {tombes.length > 0 && (
                <>
                  {' '}
                  ·{' '}
                  <span className="font-semibold text-[#14532D] tabular-nums">
                    {tombes.length}{' '}
                    {tombes.length > 1 ? t('resultsFoundPlural') : t('resultsFoundSingle')}
                  </span>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F3EE] flex items-center justify-center shrink-0 cursor-pointer"
            aria-label={t('close')}
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#991B1B]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-5 items-start">
            {/* Left: HD Offline Map Preview + Download Buttons */}
            <div className="space-y-4">
              <div className="rounded-xl border border-[#D4D0C5] bg-[#F7F6F2] overflow-hidden">
                {rendering || !posterDataUrl ? (
                  <div className="aspect-[1600/1120] w-full flex flex-col items-center justify-center gap-2 text-xs text-[#52525B]">
                    <ImageIcon className="w-6 h-6 text-[#14532D] animate-pulse" aria-hidden="true" />
                    <span>
                      {lang === 'ar'
                        ? 'جارٍ إعداد الخريطة عالية الدقة ورمز QR…'
                        : 'Génération du plan HD et du QR code…'}
                    </span>
                  </div>
                ) : (
                  <img
                    src={posterDataUrl}
                    alt={
                      lang === 'ar'
                        ? 'معاينة خريطة مقبرة عين البيضاء القابلة للتحميل'
                        : "Aperçu du plan téléchargeable du cimetière d'Aïn El Beïda"
                    }
                    className="w-full h-auto block"
                  />
                )}
              </div>

              {/* Primary Download Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadPosterPng}
                  disabled={!posterBlob || rendering}
                  className="min-h-[48px] px-4 py-2.5 bg-[#14532D] hover:bg-[#166534] text-white text-xs sm:text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t('downloadMapPngBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadStandaloneHtml}
                  disabled={!qrDataUrl || rendering}
                  className="min-h-[48px] px-4 py-2.5 bg-white hover:bg-[#F7F6F2] border border-[#14532D] text-[#14532D] text-xs sm:text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <FileCode2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t('downloadOfflineHtmlBtn')}</span>
                </button>
              </div>

              <div className="text-[11px] text-[#52525B] space-y-1 leading-relaxed">
                <p>
                  <strong className="text-[#18181B]">PNG :</strong> {t('downloadMapPngHint')}
                </p>
                <p>
                  <strong className="text-[#18181B]">HTML :</strong> {t('downloadOfflineHtmlHint')}
                </p>
              </div>
            </div>

            {/* Right: QR Code Panel (Offline Text vs Standalone Share Link) */}
            <div className="rounded-2xl border border-[#E4E2DC] bg-[#F7F6F2] p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[#14532D] shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[#18181B]">
                  {lang === 'ar' ? 'رمز QR للقراءة والمشاركة' : 'QR Code à scanner ou partager'}
                </h3>
              </div>

              {/* Segmented Mode Control */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-white border border-[#D4D0C5] rounded-xl">
                <button
                  type="button"
                  onClick={() => setQrMode('offline_text')}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    qrMode === 'offline_text'
                      ? 'bg-[#14532D] text-white'
                      : 'text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  {t('qrModeOfflineText')}
                </button>
                <button
                  type="button"
                  onClick={() => setQrMode('share_map_link')}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    qrMode === 'share_map_link'
                      ? 'bg-[#14532D] text-white'
                      : 'text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  {t('qrModeShareLink')}
                </button>
              </div>

              {/* QR Image Box */}
              <div className="bg-white border border-[#E4E2DC] rounded-xl p-4 flex flex-col items-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="QR Code Cimetière d'Aïn El Beïda"
                    className="w-48 h-48 sm:w-52 sm:h-52 object-contain"
                  />
                ) : (
                  <div className="w-48 h-48 bg-[#F4F3EE] rounded-lg animate-pulse" />
                )}
                <p className="text-[11px] text-[#52525B] text-center mt-3 leading-relaxed">
                  {qrMode === 'offline_text'
                    ? t('qrOfflineExplanation')
                    : t('qrShareLinkExplanation')}
                </p>
              </div>

              {/* Secondary QR / Share Actions */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDownloadQrPng}
                  disabled={!qrDataUrl}
                  className="flex-1 min-h-[42px] px-3 py-2 bg-white hover:bg-[#EFECE6] border border-[#D4D0C5] text-[#18181B] text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
                  <span className="whitespace-nowrap">{t('downloadQrOnlyBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="min-h-[42px] px-3 py-2 bg-white hover:bg-[#EFECE6] border border-[#D4D0C5] text-[#18181B] text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedText ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
                      <span className="whitespace-nowrap text-[#14532D]">{t('copiedLabel')}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#52525B]" aria-hidden="true" />
                      <span className="whitespace-nowrap">{t('copyOfflineTextBtn')}</span>
                    </>
                  )}
                </button>

                {canShareFile && (
                  <button
                    type="button"
                    onClick={handleSharePoster}
                    className="w-full min-h-[42px] px-3 py-2 bg-[#14532D]/10 hover:bg-[#14532D]/15 text-[#14532D] text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('sharePosterBtn')}</span>
                  </button>
                )}
              </div>

              {/* Exact Offline Content Preview */}
              {qrMode === 'offline_text' && (
                <details className="text-[11px] text-[#52525B]">
                  <summary className="cursor-pointer font-semibold text-[#27272A] hover:text-[#14532D]">
                    {lang === 'ar'
                      ? 'عرض النص المخزّن داخل رمز QR'
                      : 'Voir le contenu lisible hors-ligne dans le QR'}
                  </summary>
                  <pre className="mt-2 p-2.5 rounded-lg bg-white border border-[#E4E2DC] text-[10.5px] text-[#27272A] whitespace-pre-wrap break-words font-mono max-h-32 overflow-y-auto">
                    {offlineText}
                  </pre>
                </details>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
