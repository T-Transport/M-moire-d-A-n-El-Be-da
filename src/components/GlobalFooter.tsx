import { useState } from 'react';
import { Heart, Info, X } from 'lucide-react';
import { useI18n } from '../lib/i18n.tsx';

export function GlobalFooter() {
  const { lang } = useI18n();
  const isAr = lang === 'ar';
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      <footer
        className="mt-auto border-t border-[#E4E2DC] bg-white/85 backdrop-blur-sm py-4 px-4 text-center text-xs text-[#52525B]"
        role="contentinfo"
      >
        <div className="max-w-[1360px] mx-auto flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-6">
          <div className="flex items-center gap-2">
            <Heart className="w-3.5 h-3.5 text-[#14532D] shrink-0 fill-[#14532D]/20" aria-hidden="true" />
            <span>
              {isAr
                ? 'التطبيق مجاني 100% وغير ربحي، تم إنشاؤه للاستجابة لحاجة تضامنية.'
                : 'Application 100 % gratuite et à but non lucratif, créée pour répondre à un besoin solidaire.'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-3 py-1.5 bg-[#14532D]/[0.08] hover:bg-[#14532D]/[0.15] text-[#14532D] font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isAr ? 'حول المشروع' : 'À propos'}</span>
          </button>
        </div>
      </footer>

      {/* About Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="about-modal-title"
          className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-[#E4E2DC] shadow-2xl max-w-lg w-full p-6 sm:p-7 relative space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F3EE] rounded-xl cursor-pointer"
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-3 text-[#14532D]">
              <div className="w-12 h-12 rounded-2xl bg-[#14532D]/10 flex items-center justify-center shrink-0">
                <Heart className="w-6 h-6 text-[#14532D] fill-[#14532D]/20" aria-hidden="true" />
              </div>
              <div>
                <h2 id="about-modal-title" className="font-display text-xl sm:text-2xl font-semibold text-[#18181B]">
                  {isAr ? 'مشروع وُلِد من القلب، في خدمة الجميع' : 'Un projet né du cœur, au service de tous'}
                </h2>
              </div>
            </div>

            <div className="bg-[#F7F6F2] border border-[#E4E2DC] rounded-2xl p-4 sm:p-5 text-sm text-[#27272A] leading-relaxed space-y-3">
              <p>
                {isAr
                  ? 'لأن العثور على قبر فقيد يجب ألا يكون أبداً معاناة إضافية، تم تصميم هذا التطبيق تطوعاً للاستجابة لحاجة أساسية. وصوله كان وسيبقى مجانياً بالكامل وغير ربحي.'
                  : 'Parce que retrouver la tombe d’un proche ne devrait jamais être une épreuve supplémentaire, cette application a été conçue bénévolement pour répondre à un besoin essentiel. Son accès est et restera totalement gratuit et à but non lucratif.'}
              </p>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 bg-[#14532D] hover:bg-[#166534] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
              >
                {isAr ? 'فهمت، شكراً' : 'Compris, merci'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
