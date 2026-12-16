import { useState, useCallback } from 'react';
import {
  X,
  Activity,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ShieldCheck,
  Database,
} from 'lucide-react';
import { useI18n } from '../lib/i18n.tsx';
import type { SystemDiagnosticResult } from '../types.ts';

interface SystemDiagnosticModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SystemDiagnosticModal({ isOpen, onClose }: SystemDiagnosticModalProps) {
  const { lang, t } = useI18n();
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SystemDiagnosticResult | null>(null);

  const handleRunDiagnostic = useCallback(async () => {
    setRunning(true);
    try {
      const res = await fetch('/api/diagnostic');
      if (!res.ok) {
        throw new Error('Erreur lors de l’appel au diagnostic serveur');
      }
      const data = await res.json();
      setResult(data);
    } catch (err: unknown) {
      setResult({
        success: false,
        steps: [
          {
            name: 'Exécution du diagnostic',
            passed: false,
            detail: err instanceof Error ? err.message : 'Erreur critique inattendue',
          },
        ],
        timestamp: new Date().toISOString(),
      });
    } finally {
      setRunning(false);
    }
  }, []);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="diagnostic-modal-title"
      className="fixed inset-0 z-[1000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fade-in"
    >
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden border border-[#D4D0C5] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-[#14532D] text-white">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#FDE047]" aria-hidden="true" />
            <h2 id="diagnostic-modal-title" className="text-sm font-bold tracking-wide">
              {lang === 'ar' ? 'تشخيص النظام و قاعدة بيانات Supabase' : 'Diagnostic Système & Audit Supabase'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
            aria-label={t('close')}
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 bg-[#F7F6F2]">
          <div className="flex items-start gap-3 bg-white p-4 rounded-xl border border-[#E4E2DC] shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-[#14532D]/10 text-[#14532D] flex items-center justify-center shrink-0 mt-0.5">
              <Database className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h3 className="text-xs font-bold text-[#18181B]">
                {lang === 'ar' ? 'فحص الاتصال والعمليات (CRUD)' : 'Vérification en direct de la connexion & CRUD'}
              </h3>
              <p className="text-xs text-[#52525B] leading-relaxed">
                {lang === 'ar'
                  ? 'يقوم هذا الفحص باختبار الاتصال بقاعدة بيانات Supabase، إجراؤ عملية كتابة (INSERT)، قراءة (SELECT)، وحذف (DELETE) لتأكيد سلامة النظام.'
                  : 'Ce test valide la connexion REST Supabase, simule une écriture (INSERT), une lecture (SELECT) et un nettoyage (DELETE) en temps réel.'}
              </p>
            </div>
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleRunDiagnostic}
              disabled={running}
              className="px-5 py-3 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-bold rounded-xl shadow-md inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${running ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{lang === 'ar' ? 'بدء الفحص الحي الآن' : 'Lancer le test en direct'}</span>
            </button>
          </div>

          {result && (
            <div className="space-y-3 bg-white p-4 rounded-xl border border-[#D4D0C5] shadow-sm animate-fade-in">
              <div className="flex items-center justify-between pb-3 border-b border-[#E4E2DC]">
                <span className="text-xs font-semibold text-[#18181B]">
                  {lang === 'ar' ? 'نتيجة الفحص' : 'Résultat de l’audit'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                    result.success ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                  }`}
                >
                  {result.success ? (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      <span>{lang === 'ar' ? 'جميع الاختبارات سليمة (100% OK)' : '100% Opérationnel'}</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />
                      <span>{lang === 'ar' ? 'تم اكتشاف خطأ' : 'Anomalie détectée'}</span>
                    </>
                  )}
                </span>
              </div>

              <ul className="divide-y divide-[#EFECE6] text-xs">
                {result.steps.map((step, idx) => (
                  <li key={idx} className="py-2.5 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {step.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <div className="space-y-0.5 min-w-0">
                        <p className="font-semibold text-[#18181B]">{step.name}</p>
                        <p className="text-[11px] text-[#52525B] leading-snug">{step.detail}</p>
                      </div>
                    </div>
                    {typeof step.latencyMs === 'number' && (
                      <span className="text-[11px] font-mono text-[#71717A] tabular-nums shrink-0 bg-[#F4F3EE] px-2 py-0.5 rounded">
                        {step.latencyMs} ms
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-5 py-3 bg-[#F4F3EE] border-t border-[#E4E2DC]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white hover:bg-[#E4E2DC] text-[#18181B] text-xs font-semibold rounded-xl border border-[#D4D0C5] cursor-pointer"
          >
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  );
}
