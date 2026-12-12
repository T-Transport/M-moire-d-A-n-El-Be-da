import React, { useMemo, useRef, useState } from 'react';
import { Delete, Keyboard, Sparkles, X } from 'lucide-react';
import { suggestArabicVariants } from '../lib/phonetic';
import { useI18n } from '../lib/i18n';

interface ArabicAssistInputProps {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  required?: boolean;
  autoComplete?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  maxLength?: number;
  disabled?: boolean;
  startIcon?: React.ReactNode;
  inputClassName?: string;
  wrapperClassName?: string;
  ariaLabel?: string;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}

const ARABIC_PARTICLES: Array<{ label: string; insert: string }> = [
  { label: 'بن', insert: 'بن ' },
  { label: 'ولد', insert: 'ولد ' },
  { label: 'ال', insert: 'ال' },
  { label: 'عبد', insert: 'عبد ' },
  { label: 'بو', insert: 'بو' },
  { label: 'أبو', insert: 'أبو ' },
];

const ARABIC_ROWS: string[][] = [
  ['ا', 'أ', 'إ', 'آ', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ'],
  ['ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق'],
  ['ك', 'ل', 'م', 'ن', 'ه', 'ة', 'و', 'ؤ', 'ي', 'ى', 'ئ', 'ء'],
];

export const ArabicAssistInput: React.FC<ArabicAssistInputProps> = ({
  id,
  value,
  onChange,
  placeholder,
  required,
  autoComplete = 'off',
  inputMode,
  maxLength,
  disabled,
  startIcon,
  inputClassName = '',
  wrapperClassName = '',
  ariaLabel,
  onKeyDown,
}) => {
  const { t } = useI18n();
  const [showKeyboard, setShowKeyboard] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const suggestions = useMemo(() => {
    const trimmed = value.trim();
    if (trimmed.length < 2) return [];
    return suggestArabicVariants(trimmed).filter((v) => v !== trimmed);
  }, [value]);

  const insertTextAtCursor = (snippet: string) => {
    const el = inputRef.current;
    if (!el) {
      onChange(`${value}${snippet}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = `${value.slice(0, start)}${snippet}${value.slice(end)}`;
    onChange(next);
    const nextPos = start + snippet.length;
    requestAnimationFrame(() => {
      el.focus();
      try {
        el.setSelectionRange(nextPos, nextPos);
      } catch {
        // ignore selection range errors on unsupported inputs
      }
    });
  };

  const handleBackspace = () => {
    const el = inputRef.current;
    if (!el) {
      onChange(value.slice(0, -1));
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    if (start !== end) {
      const next = `${value.slice(0, start)}${value.slice(end)}`;
      onChange(next);
      requestAnimationFrame(() => {
        el.focus();
        try {
          el.setSelectionRange(start, start);
        } catch {
          // ignore
        }
      });
      return;
    }
    if (start === 0) return;
    const next = `${value.slice(0, start - 1)}${value.slice(end)}`;
    onChange(next);
    const nextPos = start - 1;
    requestAnimationFrame(() => {
      el.focus();
      try {
        el.setSelectionRange(nextPos, nextPos);
      } catch {
        // ignore
      }
    });
  };

  const paddingStart = startIcon ? 'ps-10' : 'ps-3.5';
  const defaultInputStyles = `w-full min-h-[46px] ${paddingStart} pe-11 py-2.5 bg-white border border-[#D5D1C8] rounded text-sm text-[#1C1B19] placeholder:text-[#78756E] focus:border-[#1B4332] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15`;

  return (
    <div className={wrapperClassName}>
      <div className="relative">
        {startIcon && (
          <span className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[#6B675E]">
            {startIcon}
          </span>
        )}
        <input
          ref={inputRef}
          id={id}
          type="text"
          dir="auto"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          required={required}
          autoComplete={autoComplete}
          inputMode={inputMode}
          maxLength={maxLength}
          disabled={disabled}
          aria-label={ariaLabel}
          className={inputClassName ? `${inputClassName} pe-11` : defaultInputStyles}
        />
        <button
          type="button"
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setShowKeyboard((prev) => !prev)}
          title={t('toggleArabicKeyboardTitle')}
          aria-label={t('toggleArabicKeyboardTitle')}
          aria-expanded={showKeyboard}
          className={`absolute end-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded flex items-center justify-center transition-colors cursor-pointer ${
            showKeyboard
              ? 'bg-[#1B4332] text-white'
              : 'text-[#6B675E] hover:text-[#1B4332] hover:bg-[#F4F1EA]'
          }`}
        >
          <Keyboard className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Real-time Latin-to-Arabic phonetic transliteration suggestions */}
      {suggestions.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#524F49]">
            <Sparkles className="w-3 h-3 text-[#1B4332]" aria-hidden="true" />
            {t('arabicSuggestionsPrefix')}
          </span>
          {suggestions.map((variant) => (
            <button
              key={variant}
              type="button"
              dir="rtl"
              lang="ar"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange(variant);
                requestAnimationFrame(() => inputRef.current?.focus());
              }}
              className="px-2.5 py-1 rounded border border-[#D5D1C8] bg-[#FAF8F4] hover:border-[#1B4332] hover:bg-[#1B4332]/5 text-xs font-semibold text-[#1C1B19] transition-colors cursor-pointer"
            >
              {variant}
            </button>
          ))}
        </div>
      )}

      {/* Compact bilingual-friendly Virtual Arabic Keyboard */}
      {showKeyboard && (
        <div
          dir="rtl"
          lang="ar"
          className="mt-2 p-2.5 rounded border border-[#C8C3B8] bg-[#FAF8F4] shadow-sm space-y-1.5"
        >
          {/* Particles + control bar */}
          <div className="flex flex-wrap items-center justify-between gap-1 pb-1.5 border-b border-[#E6E2D8]">
            <div className="flex flex-wrap items-center gap-1">
              {ARABIC_PARTICLES.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertTextAtCursor(p.insert)}
                  className="px-2 py-1 min-h-[30px] rounded border border-[#C5D8CD] bg-[#EEF5F0] hover:bg-[#DCECE1] text-xs font-semibold text-[#1B4332] transition-colors cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertTextAtCursor(' ')}
                className="px-2.5 py-1 min-h-[30px] rounded border border-[#D5D1C8] bg-white hover:bg-[#EFECE4] text-[11px] font-medium text-[#1C1B19] cursor-pointer"
              >
                {t('arabicSpaceBtn')}
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleBackspace}
                aria-label={t('arabicBackspaceBtn')}
                title={t('arabicBackspaceBtn')}
                className="px-2 py-1 min-h-[30px] rounded border border-[#D5D1C8] bg-white hover:bg-[#FEE2E2] hover:border-[#FECACA] text-[#8B2626] flex items-center gap-1 text-[11px] font-medium cursor-pointer"
              >
                <Delete className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setShowKeyboard(false)}
                aria-label={t('closeLabel')}
                title={t('closeLabel')}
                className="p-1 min-h-[30px] min-w-[30px] rounded border border-[#D5D1C8] bg-white hover:bg-[#EFECE4] text-[#524F49] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Arabic alphabet grid */}
          <div className="space-y-1">
            {ARABIC_ROWS.map((row, rowIdx) => (
              <div key={rowIdx} className="grid grid-cols-12 gap-1">
                {row.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insertTextAtCursor(ch)}
                    className="h-8 rounded border border-[#D5D1C8] bg-white hover:bg-[#1B4332] hover:text-white hover:border-[#1B4332] text-sm font-semibold text-[#1C1B19] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {ch}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
