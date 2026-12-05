import React, { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Minus, Plus, Moon } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/contexts/LanguageContext-new';
import { AladhanAPI } from '@/lib/aladhan-api';
import {
  clampHijriOffset,
  convertGregorianToHijri,
  getHijriBasisInfo,
  getStoredHijriOffset,
  setStoredHijriBasis,
} from '@/lib/hijri-date';

export const HijriBasisControl: React.FC = () => {
  const { toast } = useToast();
  const { language } = useLanguage();
  const isUr = language === 'ur';
  const langKey = isUr ? 'ur' : 'en';

  const [offset, setOffset] = useState<number>(() => getStoredHijriOffset());

  useEffect(() => {
    const sync = () => setOffset(getStoredHijriOffset());
    window.addEventListener('hijri-date-offset-changed', sync);
    return () => window.removeEventListener('hijri-date-offset-changed', sync);
  }, []);

  const basisInfo = getHijriBasisInfo(offset, langKey);
  const previewHijri = convertGregorianToHijri(new Date(), offset);

  const applyOffset = (nextOffset: number) => {
    const applied = setStoredHijriBasis(nextOffset, true);
    setOffset(applied);
    AladhanAPI.clearCachedData();
    const nextBasis = getHijriBasisInfo(applied, langKey);
    const signed = applied > 0 ? `+${applied}` : `${applied}`;
    toast({
      title: isUr ? 'ہجری تقویم اپ ڈیٹ ہو گئی' : 'Hijri Calendar Updated',
      description: `${nextBasis.label} (${signed}d)`,
    });
  };

  const explanationText =
    offset === -1
      ? isUr
        ? 'جنوبی ایشیائی رویتِ ہلال جنتری؛ بعض مہینوں میں یہ ام القریٰ کے برابر ہوتی ہے — اگر آپ کی مسجد کا کیلنڈر مختلف ہو تو نیچے دیے گئے بٹن سے ایڈجسٹ کریں'
        : 'South-Asian moon-sighting calendar; some months it equals Umm al-Qura - adjust with the stepper if your mosque calendar differs'
      : offset === 0
      ? isUr
        ? 'سعودی سرکاری حسابی تقویم'
        : 'Saudi official calculated calendar'
      : isUr
      ? 'دستی ہجری تاریخ ایڈجسٹمنٹ (اسٹیپر کی سیٹنگ کو ترجیح حاصل ہے)'
      : 'Manual Hijri date adjustment (stepper overrides presets)';

  const signedOffset = offset > 0 ? `+${offset}` : `${offset}`;

  return (
    <Card
      className="p-4 space-y-3 rounded-2xl"
      style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Moon className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
          <Label className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            {isUr ? 'ہجری تقویم اور ایڈجسٹمنٹ' : 'Hijri Calendar Basis'}
          </Label>
        </div>
        <span
          data-testid="settings-hijri-basis-badge"
          className="text-[10px] font-bold px-2.5 py-0.5 rounded-full shrink-0 whitespace-nowrap"
          style={{
            background: 'var(--accent-soft)',
            color: 'var(--accent-text)',
            border: '1px solid var(--accent)',
          }}
        >
          {basisInfo.label} ({signedOffset}d)
        </span>
      </div>

      {/* Basis Preset Chips (Starting Points) */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] px-0.5">
          {isUr ? 'ابتدائی انتخاب — ضرورت کے مطابق ایڈجسٹ کریں' : 'Starting point — adjust if needed'}
        </div>
        <div
          className="grid grid-cols-2 gap-2 p-1 rounded-xl"
          style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
        >
          <button
            type="button"
            onClick={() => applyOffset(0)}
            className="py-2.5 px-2 rounded-lg text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer min-w-0"
            style={{
              background:
                offset === 0
                  ? 'linear-gradient(135deg, var(--accent), var(--accent-2))'
                  : 'transparent',
              color: offset === 0 ? 'var(--on-accent)' : 'var(--text-secondary)',
              boxShadow: offset === 0 ? '0 2px 8px rgba(0,0,0,0.2)' : 'none',
            }}
          >
            <span className="leading-tight">
              {isUr ? 'ام القریٰ (سعودی)' : 'Umm al-Qura (Saudi)'}
            </span>
            <span className="text-[10px] font-normal opacity-80">0d</span>
          </button>

          <button
            type="button"
            onClick={() => applyOffset(-1)}
            className="py-2.5 px-2 rounded-lg text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer min-w-0"
            style={{
              background:
                offset === -1
                  ? 'linear-gradient(135deg, var(--accent), var(--accent-2))'
                  : 'transparent',
              color: offset === -1 ? 'var(--on-accent)' : 'var(--text-secondary)',
              boxShadow: offset === -1 ? '0 2px 8px rgba(0,0,0,0.2)' : 'none',
            }}
          >
            <span className="leading-tight">
              {isUr ? 'مقامی جنتری' : 'Local Jantri'}
            </span>
            <span className="text-[10px] font-normal opacity-80">-1d</span>
          </button>
        </div>
      </div>

      {/* Explanation String */}
      <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
        {explanationText}
      </p>

      {/* Manual Stepper (Source of Truth, overrides presets) */}
      <div
        className="flex items-center justify-between gap-3 p-2.5 rounded-xl border"
        style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
      >
        <div className="min-w-0">
          <div className="text-xs font-bold text-[var(--text-primary)]">
            {isUr ? 'دستی تاریخ اسٹیپر' : 'Manual Hijri Offset'}
          </div>
          {previewHijri && (
            <div className="text-[11px] text-[var(--accent-text)] font-medium mt-0.5">
              {isUr ? previewHijri.formattedHijriUr : previewHijri.formattedHijri}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            aria-label="Decrease Hijri offset"
            disabled={offset <= -5}
            onClick={() => applyOffset(clampHijriOffset(offset - 1))}
            className="w-9 h-9 rounded-lg border flex items-center justify-center transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed active:scale-95"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text-primary)',
            }}
          >
            <Minus className="w-4 h-4" />
          </button>

          <span
            data-testid="hijri-offset-stepper-value"
            className="min-w-[2.75rem] text-center text-sm font-bold tabular-nums text-[var(--text-primary)]"
          >
            {signedOffset}d
          </span>

          <button
            type="button"
            aria-label="Increase Hijri offset"
            disabled={offset >= 5}
            onClick={() => applyOffset(clampHijriOffset(offset + 1))}
            className="w-9 h-9 rounded-lg border flex items-center justify-center transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed active:scale-95"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text-primary)',
            }}
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>
    </Card>
  );
};
