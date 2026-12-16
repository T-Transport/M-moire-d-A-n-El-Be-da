import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Printer, QrCode, Share2, X } from 'lucide-react';
import { ORAN_MUSLIM_CEMETERIES } from '../data/oranCemeteries.ts';
import { useI18n } from '../lib/i18n.tsx';

interface AppQrModalProps {
  open: boolean;
  onClose: () => void;
  visibleCemeteryIds?: string[];
  defaultCemeteryId?: string;
}

async function generateAppPosterDataUrl(
  qrDataUrl: string,
  targetUrl: string,
  targetLabelFr: string,
  targetLabelAr: string,
): Promise<string> {
  const width = 900;
  const height = 1220;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponible');

  // Background
  ctx.fillStyle = '#F4F1EA';
  ctx.fillRect(0, 0, width, height);

  // Header band
  ctx.fillStyle = '#1B4332';
  ctx.fillRect(0, 0, width, 240);

  // Header titles
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = 'bold 48px system-ui, -apple-system, sans-serif';
  ctx.fillText('Geo-Cimetière  ·  جيو مقبرة', width / 2, 102);

  ctx.fillStyle = '#D1FAE5';
  ctx.font = '24px system-ui, -apple-system, sans-serif';
  ctx.fillText('Géolocalisation & Mémoire Funéraire en Algérie', width / 2, 152);
  ctx.fillText('تحديد مواقع القبور والذاكرة الجنائزية في الجزائر', width / 2, 192);

  // Card frame
  const cardX = 95;
  const cardY = 285;
  const cardW = width - 190;
  const cardH = 770;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#D4D0C5';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 28);
  ctx.fill();
  ctx.stroke();

  // Target label
  ctx.fillStyle = '#14532D';
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(targetLabelFr, width / 2, cardY + 68);
  ctx.fillStyle = '#3F3F46';
  ctx.font = '26px system-ui, -apple-system, sans-serif';
  ctx.fillText(targetLabelAr, width / 2, cardY + 110);

  // Draw QR Image
  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Erreur de rendu QR'));
    img.src = qrDataUrl;
  });

  const qrSize = 460;
  ctx.drawImage(qrImg, (width - qrSize) / 2, cardY + 145, qrSize, qrSize);

  // Instructions
  ctx.fillStyle = '#18181B';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('Scannez avec votre téléphone pour ouvrir l’application', width / 2, cardY + 655);
  ctx.fillStyle = '#52525B';
  ctx.font = '23px system-ui, -apple-system, sans-serif';
  ctx.fillText('امسح الرمز بهاتفك لفتح التطبيق والبحث عن القبر', width / 2, cardY + 695);

  ctx.fillStyle = '#14532D';
  ctx.font = '18px monospace';
  ctx.fillText(targetUrl.slice(0, 68), width / 2, cardY + 738);

  // Footer note
  ctx.fillStyle = '#52525B';
  ctx.font = '20px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    'Initiative Citoyenne 100% Gratuite & Non Lucrative · Sadaqa Jariya (صدقة جارية)',
    width / 2,
    1125,
  );
  ctx.fillStyle = '#71717A';
  ctx.font = 'italic 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('اللهم ارحم موتانا وموتى المسلمين واجعل هذا العمل صدقة جارية', width / 2, 1168);

  return canvas.toDataURL('image/png');
}

export function AppQrModal({
  open,
  onClose,
  visibleCemeteryIds,
  defaultCemeteryId,
}: AppQrModalProps) {
  const { lang, t } = useI18n();
  const isAr = lang === 'ar';

  const visibleCemeteries = useMemo(
    () =>
      visibleCemeteryIds
        ? ORAN_MUSLIM_CEMETERIES.filter((c) => visibleCemeteryIds.includes(c.id))
        : ORAN_MUSLIM_CEMETERIES,
    [visibleCemeteryIds],
  );

  const [targetScope, setTargetScope] = useState<'app' | string>('app');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [downloadingPoster, setDownloadingPoster] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    if (targetScope !== 'app' && !visibleCemeteries.some((c) => c.id === targetScope)) {
      setTargetScope('app');
    }
  }, [open, targetScope, visibleCemeteries]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const targetUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const base = window.location.origin;
    if (targetScope === 'app') return base;
    return `${base}/?cimetiere=${encodeURIComponent(targetScope)}`;
  }, [targetScope]);

  const selectedCemetery = useMemo(
    () => (targetScope === 'app' ? null : visibleCemeteries.find((c) => c.id === targetScope) ?? null),
    [targetScope, visibleCemeteries],
  );

  useEffect(() => {
    if (!open || !targetUrl) return;
    let cancelled = false;
    QRCode.toDataURL(targetUrl, {
      width: 480,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#14532D',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, targetUrl]);

  if (!open) return null;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleDownloadQrPng = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download =
      targetScope === 'app'
        ? 'geocimetiere-qrcode.png'
        : `geocimetiere-${targetScope}-qrcode.png`;
    a.click();
  };

  const handleDownloadPoster = async () => {
    if (!qrDataUrl) return;
    setDownloadingPoster(true);
    try {
      const labelFr = selectedCemetery
        ? selectedCemetery.nomFr
        : 'Application Geo-Cimetière — Accueil';
      const labelAr = selectedCemetery
        ? selectedCemetery.nomAr
        : 'تطبيق جيو مقبرة — الصفحة الرئيسية';
      const posterUrl = await generateAppPosterDataUrl(qrDataUrl, targetUrl, labelFr, labelAr);
      const a = document.createElement('a');
      a.href = posterUrl;
      a.download =
        targetScope === 'app'
          ? 'affiche-qr-geocimetiere.png'
          : `affiche-qr-${targetScope}.png`;
      a.click();
    } finally {
      setDownloadingPoster(false);
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share) return;
    try {
      await navigator.share({
        title: isAr ? 'جيو مقبرة — Geo-Cimetière' : 'Geo-Cimetière (جيو مقبرة)',
        text: isAr
          ? 'تطبيق مجاني لتحديد مواقع القبور في مقابر الجزائر'
          : 'Application gratuite pour localiser les tombes et faciliter le recueillement.',
        url: targetUrl,
      });
    } catch {
      // cancelled
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-qr-modal-title"
      className="fixed inset-0 z-[1000] bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl border border-[#E4E2DC] shadow-2xl max-w-md w-full p-5 sm:p-7 relative space-y-5 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 end-4 p-2 text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F3EE] rounded-xl cursor-pointer"
          aria-label={t('close')}
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-3 pe-8">
          <div className="w-11 h-11 rounded-2xl bg-[#14532D]/10 text-[#14532D] flex items-center justify-center shrink-0">
            <QrCode className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <h2 id="app-qr-modal-title" className="font-display text-lg sm:text-xl font-semibold text-[#18181B]">
              {isAr ? 'رمز QR لمشاركة التطبيق' : 'QR Code de l’application'}
            </h2>
            <p className="text-xs text-[#52525B]">
              {isAr
                ? 'امسح الرمز لفتح جيو مقبرة على الهاتف أو طباعته للمقبرة'
                : 'À scanner sur mobile ou imprimer pour l’entrée d’un cimetière'}
            </p>
          </div>
        </div>

        {/* Target selector: whole app vs specific cemetery */}
        {visibleCemeteries.length > 0 && (
          <div>
            <label htmlFor="app-qr-scope" className="block text-xs font-semibold text-[#27272A] mb-1.5">
              {isAr ? 'وجهة رمز QR' : 'Destination du QR Code'}
            </label>
            <select
              id="app-qr-scope"
              value={targetScope}
              onChange={(e) => setTargetScope(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-xs sm:text-sm font-medium text-[#18181B] focus:outline-none focus:border-[#14532D] cursor-pointer"
            >
              <option value="app">
                {isAr
                  ? 'التطبيق بالكامل (الصفحة الرئيسية)'
                  : 'Application complète (Page d’accueil)'}
              </option>
              {visibleCemeteries.map((c) => (
                <option key={c.id} value={c.id}>
                  {isAr ? `مباشرة: ${c.nomAr}` : `Accès direct : ${c.nomFr}`}
                  {defaultCemeteryId === c.id ? (isAr ? ' (المحدد)' : ' (actuel)') : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* QR Code Preview Card */}
        <div className="bg-[#F7F6F2] border border-[#E4E2DC] rounded-2xl p-5 flex flex-col items-center text-center space-y-3">
          <div className="bg-white p-3.5 rounded-2xl border border-[#D4D0C5] shadow-sm">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={isAr ? 'رمز QR لتطبيق جيو مقبرة' : 'QR Code Geo-Cimetière'}
                className="w-52 h-52 sm:w-56 sm:h-56 object-contain block"
              />
            ) : (
              <div className="w-52 h-52 sm:w-56 sm:h-56 flex items-center justify-center text-xs text-[#71717A]">
                {isAr ? 'جارٍ التوليد…' : 'Génération…'}
              </div>
            )}
          </div>

          <div className="w-full space-y-1">
            <p className="text-xs font-semibold text-[#14532D]">
              {selectedCemetery
                ? isAr
                  ? selectedCemetery.nomAr
                  : selectedCemetery.nomFr
                : isAr
                  ? 'جيو مقبرة · Geo-Cimetière'
                  : 'Geo-Cimetière · جيو مقبرة'}
            </p>
            <p className="text-[11px] font-mono text-[#52525B] break-all bg-white border border-[#E4E2DC] rounded-lg px-2.5 py-1.5">
              {targetUrl}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleDownloadQrPng}
            disabled={!qrDataUrl}
            className="min-h-[42px] px-3.5 py-2 bg-[#14532D] hover:bg-[#166534] disabled:opacity-50 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isAr ? 'تحميل QR (PNG)' : 'Télécharger QR (PNG)'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPoster}
            disabled={!qrDataUrl || downloadingPoster}
            className="min-h-[42px] px-3.5 py-2 bg-[#18181B] hover:bg-[#27272A] disabled:opacity-50 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {downloadingPoster
                ? isAr
                  ? 'جارٍ التحضير…'
                  : 'Préparation…'
                : isAr
                  ? 'ملصق للطباعة (PNG)'
                  : 'Affiche à imprimer'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            className={`min-h-[42px] px-3.5 py-2 bg-white hover:bg-[#F7F6F2] border border-[#D4D0C5] text-[#18181B] text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              typeof navigator !== 'undefined' && 'share' in navigator ? '' : 'sm:col-span-2'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#14532D] shrink-0" aria-hidden="true" />
                <span className="text-[#14532D]">{isAr ? 'تم نسخ الرابط' : 'Lien copié'}</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isAr ? 'نسخ الرابط' : 'Copier le lien'}</span>
              </>
            )}
          </button>

          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="min-h-[42px] px-3.5 py-2 bg-white hover:bg-[#F7F6F2] border border-[#D4D0C5] text-[#18181B] text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isAr ? 'مشاركة التطبيق' : 'Partager'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
