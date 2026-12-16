import React, { useState, useEffect, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Sparkles, RefreshCw } from "lucide-react";
import { AppBar } from "@/components/AppBar";
import { LayoutManager } from "@/components/LayoutManager";
import { PrayerMethodSelector } from "@/components/PrayerMethodSelector";
import { useToast } from "@/hooks/use-toast";
import { useLocationState } from "@/lib/location-state";
import { getMadhab, setMadhab, type MadhabType } from "@/lib/storage";
import {
  getRegionalPrayerPreset,
  applyRegionalPreset,
  getMaghribIhtiyatMin,
  setMaghribIhtiyatMin,
  getSuhoorPrecautionMin,
  setSuhoorPrecautionMin,
  formatFastingFormulaText,
} from "@/lib/prayer-times";
import { HijriBasisControl } from "@/components/HijriBasisControl";
import { getHijriBasisInfo, getStoredHijriOffset } from "@/lib/hijri-date";
import { useLanguage } from "@/contexts/LanguageContext-new";

export default function SettingsCalculationPage() {
  const { toast } = useToast();
  const location = useLocationState();
  const { language } = useLanguage();
  const [timeFormat, setTimeFormat] = useState<'12h' | '24h'>(() => {
    return (localStorage.getItem('time-format') as '12h' | '24h') || '12h';
  });
  const [madhab, setMadhabState] = useState<MadhabType>(() => getMadhab());
  const [maghribIhtiyat, setMaghribIhtiyatState] = useState<number>(() => getMaghribIhtiyatMin());
  const [suhoorPrecaution, setSuhoorPrecautionState] = useState<number>(() => getSuhoorPrecautionMin());
  const [hijriOffset, setHijriOffsetState] = useState<number>(() => getStoredHijriOffset());
  const hijriBasisInfo = useMemo(
    () => getHijriBasisInfo(hijriOffset, language === 'ur' ? 'ur' : 'en'),
    [hijriOffset, language]
  );
  const signedHijriOffset = hijriOffset > 0 ? `+${hijriOffset}` : `${hijriOffset}`;

  const regionalPreset = useMemo(() => {
    return getRegionalPrayerPreset(
      location.country || location.locationName,
      location.latitude || undefined,
      location.longitude || undefined
    );
  }, [location.country, location.locationName, location.latitude, location.longitude]);

  useEffect(() => {
    const handleOffsetsChange = () => {
      setMaghribIhtiyatState(getMaghribIhtiyatMin());
      setSuhoorPrecautionState(getSuhoorPrecautionMin());
      setMadhabState(getMadhab());
      setHijriOffsetState(getStoredHijriOffset());
    };
    window.addEventListener('prayer-offsets-changed', handleOffsetsChange);
    window.addEventListener('suhoor-precaution-changed', handleOffsetsChange);
    window.addEventListener('hijri-date-offset-changed', handleOffsetsChange);
    window.addEventListener('madhab-changed', handleOffsetsChange);
    window.addEventListener('prayer-method-changed', handleOffsetsChange);
    return () => {
      window.removeEventListener('prayer-offsets-changed', handleOffsetsChange);
      window.removeEventListener('suhoor-precaution-changed', handleOffsetsChange);
      window.removeEventListener('hijri-date-offset-changed', handleOffsetsChange);
      window.removeEventListener('madhab-changed', handleOffsetsChange);
      window.removeEventListener('prayer-method-changed', handleOffsetsChange);
    };
  }, []);

  const handleApplyRegionalStandard = () => {
    applyRegionalPreset(regionalPreset);
    setMadhab(regionalPreset.madhab);
    setMadhabState(regionalPreset.madhab);
    setMaghribIhtiyatState(regionalPreset.maghribIhtiyatMin);
    toast({
      title: "Regional Standard Applied",
      description: regionalPreset.summary,
    });
  };

  return (
    <LayoutManager activeTab="settings">
      <div className="min-h-screen bg-transparent text-[var(--text-primary)] pb-4 overflow-x-hidden select-none relative z-10">
        <AppBar title="Prayer Calculation" showBack={true} />

        <div className="max-w-lg mx-auto px-4 pt-4 space-y-4">
          {/* Regional Standard Auto-Preset Recommendation Banner */}
          <Card
            className="p-4 rounded-2xl border space-y-3"
            style={{
              background: 'linear-gradient(135deg, var(--surface), var(--surface-2))',
              borderColor: 'var(--accent)',
            }}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--accent-text)]">
                  Regional Calculation Standard
                </h3>
              </div>
              <span
                data-testid="settings-header-hijri-basis"
                className="text-[10px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap"
                style={{
                  background: 'var(--accent-soft)',
                  color: 'var(--accent-text)',
                  border: '1px solid var(--accent)',
                }}
              >
                Hijri: {hijriBasisInfo.label} ({signedHijriOffset}d)
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Detected region: <strong className="text-[var(--text-primary)]">{regionalPreset.regionLabel}</strong>.
              Auto-configures Method, Hanafi/Shafi'i Madhab, Dhuhr Zawaal safety, and moon-sighting Hijri offset together.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleApplyRegionalStandard}
              className="w-full text-xs font-bold h-10 rounded-xl transition-all cursor-pointer"
              style={{
                width: '100%',
                maxWidth: '100%',
                whiteSpace: 'normal',
                textAlign: 'center',
                boxSizing: 'border-box',
                borderColor: 'var(--accent)',
                color: 'var(--accent-text)',
                background: 'var(--accent-soft)',
              }}
            >
              <RefreshCw className="w-3.5 h-3.5 mr-2 shrink-0" />
              <span>Apply Regional Standard</span>
            </Button>
          </Card>

          {/* 24-Hour Time Format */}
          <Card className="p-4 space-y-3 rounded-2xl" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm font-bold">24-Hour Time Format</Label>
                <p className="text-xs text-[var(--text-secondary)]">Display prayer times in 24-hour format (e.g. 17:30)</p>
              </div>
              <Switch
                checked={timeFormat === '24h'}
                onCheckedChange={(checked) => {
                  const val = checked ? '24h' : '12h';
                  setTimeFormat(val);
                  localStorage.setItem('time-format', val);
                  window.dispatchEvent(new Event('time-format-changed'));
                }}
              />
            </div>
          </Card>

          {/* Primary Calculation Method Selector */}
          <PrayerMethodSelector />

          {/* Madhab (Asr School of Jurisprudence) */}
          <Card className="p-4 space-y-3 rounded-2xl" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between mb-1">
              <Label className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Madhab (Asr School of Jurisprudence)
              </Label>
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full" style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}>
                {madhab === 'shafi' ? 'Standard' : 'Hanafi'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <button
                type="button"
                onClick={() => {
                  setMadhabState('shafi');
                  setMadhab('shafi');
                  try {
                    localStorage.removeItem('cached_prayer_times');
                  } catch {
                    // Safe storage fallback
                  }
                  toast({ title: 'Madhab set to Shafi / Maliki / Hanbali' });
                }}
                className="py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer"
                style={{
                  background: madhab === 'shafi' ? 'linear-gradient(135deg, var(--accent), var(--accent-2))' : 'transparent',
                  color: madhab === 'shafi' ? 'var(--on-accent)' : 'var(--text-secondary)',
                  boxShadow: madhab === 'shafi' ? '0 2px 8px rgba(0,0,0,0.2)' : 'none',
                }}
              >
                <span>Shafi / Maliki / Hanbali</span>
                <span className="text-[10px] font-normal opacity-80">Shadow length = 1×</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMadhabState('hanafi');
                  setMadhab('hanafi');
                  try {
                    localStorage.removeItem('cached_prayer_times');
                  } catch {
                    // Safe storage fallback
                  }
                  toast({ title: 'Madhab set to Hanafi' });
                }}
                className="py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer"
                style={{
                  background: madhab === 'hanafi' ? 'linear-gradient(135deg, var(--accent), var(--accent-2))' : 'transparent',
                  color: madhab === 'hanafi' ? 'var(--on-accent)' : 'var(--text-secondary)',
                  boxShadow: madhab === 'hanafi' ? '0 2px 8px rgba(0,0,0,0.2)' : 'none',
                }}
              >
                <span>Hanafi</span>
                <span className="text-[10px] font-normal opacity-80">Shadow length = 2×</span>
              </button>
            </div>
          </Card>

          {/* Maghrib Ihtiyat Quick Toggle */}
          <Card className="p-4 space-y-3 rounded-2xl" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between mb-1">
              <div>
                <Label className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Maghrib Precaution (Ihtiyat)
                </Label>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  Precautionary sunset buffer for fasting and Maghrib (Deeniyat timetable standard)
                </p>
              </div>
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full" style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}>
                {maghribIhtiyat === 3 ? '+3 min' : '0 min'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <button
                type="button"
                onClick={() => {
                  setMaghribIhtiyatState(0);
                  setMaghribIhtiyatMin(0);
                  toast({ title: 'Maghrib set to Exact Sunset (0m)' });
                }}
                className="py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer"
                style={{
                  background: maghribIhtiyat === 0 ? 'linear-gradient(135deg, var(--accent), var(--accent-2))' : 'transparent',
                  color: maghribIhtiyat === 0 ? 'var(--on-accent)' : 'var(--text-secondary)',
                  boxShadow: maghribIhtiyat === 0 ? '0 2px 8px rgba(0,0,0,0.2)' : 'none',
                }}
              >
                <span>Exact Sunset (0m)</span>
                <span className="text-[10px] font-normal opacity-80">Astronomical (Default)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMaghribIhtiyatState(3);
                  setMaghribIhtiyatMin(3);
                  toast({ title: 'Maghrib set to Precautionary (+3m)' });
                }}
                className="py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer"
                style={{
                  background: maghribIhtiyat === 3 ? 'linear-gradient(135deg, var(--accent), var(--accent-2))' : 'transparent',
                  color: maghribIhtiyat === 3 ? 'var(--on-accent)' : 'var(--text-secondary)',
                  boxShadow: maghribIhtiyat === 3 ? '0 2px 8px rgba(0,0,0,0.2)' : 'none',
                }}
              >
                <span>Precautionary (+3m)</span>
                <span className="text-[10px] font-normal opacity-80">Deeniyat / South Asia</span>
              </button>
            </div>
          </Card>

          {/* Suhoor Precaution (Imsak) Configurable 0-15m */}
          <Card className="p-4 space-y-3 rounded-2xl" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }} data-testid="suhoor-precaution-card">
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="min-w-0">
                <Label className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  {language === 'ur' ? 'سحری احتیاط (امساک)' : 'Suhoor Precaution (Imsak)'}
                </Label>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                  {formatFastingFormulaText(suhoorPrecaution, language === 'ur' ? 'ur' : 'en')}
                </p>
              </div>
              <span
                className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0 tabular-nums"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}
              >
                {suhoorPrecaution === 0 ? '0 min (Fajr)' : `-${suhoorPrecaution} min`}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              {[0, 5, 10, 15].map((presetMin) => {
                const isSelected = suhoorPrecaution === presetMin;
                return (
                  <button
                    key={presetMin}
                    type="button"
                    data-testid={`suhoor-preset-${presetMin}`}
                    onClick={() => {
                      const next = setSuhoorPrecautionMin(presetMin);
                      setSuhoorPrecautionState(next);
                      toast({
                        title: language === 'ur'
                          ? `سحری احتیاط ${next} منٹ مقرر کی گئی`
                          : `Suhoor precaution set to ${next === 0 ? '0m (Exact Fajr)' : `${next}m before Fajr`}`,
                      });
                    }}
                    className="py-2 px-2 rounded-lg text-xs font-bold transition-all text-center cursor-pointer tabular-nums"
                    style={{
                      background: isSelected ? 'linear-gradient(135deg, var(--accent), var(--accent-2))' : 'transparent',
                      color: isSelected ? 'var(--on-accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {presetMin === 0 ? '0m' : `${presetMin}m`}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-[var(--text-secondary)]">
                {language === 'ur' ? 'باریک ترتیب (0 تا 15 منٹ)' : 'Fine tune (0–15 minutes)'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="suhoor-precaution-dec"
                  disabled={suhoorPrecaution <= 0}
                  onClick={() => {
                    const next = setSuhoorPrecautionMin(suhoorPrecaution - 1);
                    setSuhoorPrecautionState(next);
                  }}
                  className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] font-bold text-sm disabled:opacity-40 cursor-pointer"
                  aria-label="Decrease Suhoor precaution minutes"
                >
                  −
                </button>
                <span className="w-10 text-center text-xs font-bold tabular-nums text-[var(--text-primary)]" data-testid="suhoor-precaution-value">
                  {suhoorPrecaution}m
                </span>
                <button
                  type="button"
                  data-testid="suhoor-precaution-inc"
                  disabled={suhoorPrecaution >= 15}
                  onClick={() => {
                    const next = setSuhoorPrecautionMin(suhoorPrecaution + 1);
                    setSuhoorPrecautionState(next);
                  }}
                  className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] font-bold text-sm disabled:opacity-40 cursor-pointer"
                  aria-label="Increase Suhoor precaution minutes"
                >
                  +
                </button>
              </div>
            </div>
          </Card>

          {/* Hijri Calendar Basis & Manual Stepper */}
          <HijriBasisControl />
        </div>
      </div>
    </LayoutManager>
  );
}
