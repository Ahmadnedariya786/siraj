import React, { useState, useEffect, useMemo } from 'react';
import { Moon, X } from 'lucide-react';
import { useLocationState } from '@/lib/location-state';
import { useLanguage } from '@/contexts/LanguageContext-new';
import { useToast } from '@/hooks/use-toast';
import { AladhanAPI } from '@/lib/aladhan-api';
import {
  convertGregorianToHijri,
  dismissHijriBasisNudge,
  setStoredHijriBasis,
  shouldShowHijriBasisNudge,
} from '@/lib/hijri-date';

export const HijriBasisNudgeCard: React.FC = () => {
  const location = useLocationState();
  const { language } = useLanguage();
  const { toast } = useToast();
  const isUr = language === 'ur';

  const [visible, setVisible] = useState<boolean>(() =>
    shouldShowHijriBasisNudge(location.country, location.locationName)
  );

  useEffect(() => {
    const recheck = () => {
      setVisible(shouldShowHijriBasisNudge(location.country, location.locationName));
    };
    recheck();
    window.addEventListener('hijri-date-offset-changed', recheck);
    return () => window.removeEventListener('hijri-date-offset-changed', recheck);
  }, [location.country, location.locationName]);

  const jantriToday = useMemo(() => convertGregorianToHijri(new Date(), -1), []);

  if (!visible || !jantriToday) return null;

  const jantriShortEn = `${jantriToday.hijriDay} ${jantriToday.hijriMonthEn}`;
  const jantriShortUr = `${jantriToday.hijriDay} ${jantriToday.hijriMonthUr}`;

  const handleSwitchJantri = () => {
    setStoredHijriBasis(-1, true);
    AladhanAPI.clearCachedData();
    setVisible(false);
    toast({
      title: isUr ? 'مقامی جنتری منتخب ہو گئی' : 'Switched to Local Jantri',
      description: isUr ? jantriToday.formattedHijriUr : jantriToday.formattedHijri,
    });
  };

  const handleKeepUmmAlQura = () => {
    setStoredHijriBasis(0, true);
    AladhanAPI.clearCachedData();
    setVisible(false);
    toast({
      title: isUr ? 'ام القریٰ برقرار رکھی گئی' : 'Kept Umm al-Qura',
    });
  };

  const handleDismiss = () => {
    dismissHijriBasisNudge();
    setVisible(false);
  };

  return (
    <div
      data-testid="hijri-basis-nudge-card"
      className="w-full rounded-2xl border p-3.5 relative"
      style={{
        background: 'var(--surface)',
        borderColor: 'var(--accent)',
        boxShadow: '0 4px 16px rgba(0,0,0,0.18)',
      }}
    >
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss Hijri basis suggestion"
        className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        style={{ background: 'var(--surface-2)' }}
      >
        <X className="w-3.5 h-3.5" />
      </button>

      <div className="flex items-start gap-2.5 pr-6">
        <div
          className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
          style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}
        >
          <Moon className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-2.5">
          <p className="text-xs font-medium leading-relaxed text-[var(--text-primary)]">
            {isUr
              ? `ممکن ہے آپ کی مسجد مقامی جنتری تقویم کی پیروی کرتی ہو (آج: ${jantriShortUr})۔`
              : `Your mosque may follow the local Jantri calendar (today: ${jantriShortEn}).`}
          </p>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleSwitchJantri}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer active:scale-95 transition-all whitespace-nowrap"
              style={{
                background: 'var(--accent)',
                color: 'var(--on-accent)',
              }}
            >
              {isUr ? 'جنتری پر منتقل کریں' : 'Switch to Jantri'}
            </button>
            <button
              type="button"
              onClick={handleKeepUmmAlQura}
              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer active:scale-95 transition-all whitespace-nowrap"
              style={{
                background: 'var(--surface-2)',
                borderColor: 'var(--border)',
                color: 'var(--text-primary)',
              }}
            >
              {isUr ? 'ام القریٰ برقرار رکھیں' : 'Keep Umm al-Qura'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
