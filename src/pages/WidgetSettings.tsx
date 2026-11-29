// Siraj — Home Screen Widgets Customizer Page
// Live 60fps Preview Card, 3-Style Live Preview Switcher, Surface Styles & Native Android Sync
// 100% offline-first with zero personal data loss guarantee

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  LayoutGrid,
  Check,
  Smartphone,
  Sparkles,
  MapPin,
  Sliders,
  Eye,
  Plus,
  Pin,
  BookOpen,
  Scroll,
  TrendingUp,
  CircleDot,
  Clock,
  StretchHorizontal,
  Info,
  RotateCw,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/contexts/LanguageContext-new';
import { usePrayerTimes } from '@/hooks/usePrayerTimes';
import { useIslamicCalendar } from '@/hooks/useIslamicCalendar';
import { loadStoredLocation } from '@/lib/location-state';
import { computeFullPrayerSchedule, getCalculationMethod } from '@/lib/prayer-times';
import { evaluateMakruhState } from '@/lib/makruh-times';
import { getMadhab, get24HourTime } from '@/lib/storage';
import { WidgetService, getUnifiedWidgetHijri } from '@/lib/widget-service';
import { getStoredHijriOffset } from '@/lib/hijri-date';
import {
  type WidgetStyleConfig,
  type WidgetSurfaceStyle,
  type WidgetHijriScript,
  ACCENT_PRESETS,
  loadWidgetStyleConfig,
  saveWidgetStyleConfig,
  syncWidgetStyleToNative,
  pinWidgetNative,
  getWidgetCustomizerI18n,
  getActiveThemeHex,
} from '@/lib/widget-customizer';
import { getLocalizedPrayerName } from '@/lib/home-prayer-i18n';

const LUMINOUS_ACTIVE_SWATCH_MAP: Record<
  string,
  { pillBg: string; ink: string; dot: string }
> = {
  white: { pillBg: '#F8FAFC', ink: '#090D16', dot: '#0F172A' },
  parchment: { pillBg: '#FDF6E2', ink: '#140F08', dot: '#A87C32' },
  mint: { pillBg: '#ECFDF5', ink: '#06281E', dot: '#059669' },
  sapphire: { pillBg: '#F0F9FF', ink: '#082032', dot: '#0284C7' },
  rose: { pillBg: '#FFF1F2', ink: '#2A0812', dot: '#E11D48' },
  ivory: { pillBg: '#FDF8EB', ink: '#0B101B', dot: '#B48914' },
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return `rgba(11, 16, 27, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return `rgba(11, 16, 27, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function formatChronometerText(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export const WidgetSettings: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { language } = useLanguage();
  const strings = useMemo(() => getWidgetCustomizerI18n(language), [language]);
  useIslamicCalendar();
  const [hijriOffset, setHijriOffset] = useState<number>(() => getStoredHijriOffset());
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  useEffect(() => {
    const syncOffset = () => setHijriOffset(getStoredHijriOffset());
    window.addEventListener('hijri-date-offset-changed', syncOffset);
    window.addEventListener('storage', syncOffset);
    return () => {
      window.removeEventListener('hijri-date-offset-changed', syncOffset);
      window.removeEventListener('storage', syncOffset);
    };
  }, []);

  const hijriPair = useMemo(
    () => getUnifiedWidgetHijri(new Date(nowTick), hijriOffset),
    // Recompute only when day or offset changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hijriOffset, new Date(nowTick).toDateString()]
  );

  const { location } = usePrayerTimes();
  const [config, setConfig] = useState<WidgetStyleConfig>(() => loadWidgetStyleConfig());
  const formattedHijriDate = (config.hijriScript ?? 'arabic') === 'latin' ? hijriPair.hijriLatin : hijriPair.hijriArabic;
  const [liveClockTime, setLiveClockTime] = useState<string>('04:17');
  const [syncedRecently, setSyncedRecently] = useState(false);
  const [pinningType, setPinningType] = useState<string | null>(null);

  // Live 3-Style Interactive Preview Switcher Tab state
  const [previewTab, setPreviewTab] = useState<'next_prayer' | 'circular_clock' | 'compact_strip'>('next_prayer');

  // Live TextClock & Chronometer countdown simulator for preview
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setNowTick(now.getTime());
      const is24h = get24HourTime();
      if (is24h) {
        const hours = String(now.getHours()).padStart(2, '0');
        const mins = String(now.getMinutes()).padStart(2, '0');
        setLiveClockTime(`${hours}:${mins}`);
      } else {
        const hours = String(now.getHours() % 12 || 12).padStart(2, '0');
        const mins = String(now.getMinutes()).padStart(2, '0');
        setLiveClockTime(`${hours}:${mins}`);
      }
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Authoritative location resolution: latest stored location-storage -> hook -> Chhāpi, India
  const activeLocation = useMemo(() => {
    const stored = loadStoredLocation();
    if (stored && stored.locationName) return stored;
    if (location && location.locationName) return location;
    return stored;
  }, [location]);

  const displayCity = useMemo(() => {
    if (activeLocation?.locationName && activeLocation.locationName.trim()) {
      return activeLocation.locationName.trim();
    }
    return 'Chhāpi, India';
  }, [activeLocation]);

  const lat = activeLocation?.latitude ?? 24.034072;
  const lon = activeLocation?.longitude ?? 72.401621;

  // ─────────────────────────────────────────────────────────────
  // SINGLE SOURCE OF TRUTH SCHEDULE SNAPSHOT
  // Authoritative prayer computation shared between preview & native widget
  // ─────────────────────────────────────────────────────────────
  const fullSchedule = useMemo(() => {
    const now = new Date();
    const is24h = get24HourTime();
    const activeMadhab = getMadhab();
    const methodName = getCalculationMethod();
    return computeFullPrayerSchedule(now, lat, lon, {
      method: methodName,
      madhab: activeMadhab,
      is24h,
    });
  }, [lat, lon]);

  // Current upcoming prayer calculation
  const nextPrayerData = useMemo(() => {
    const now = new Date();
    const fard = fullSchedule.fardPrayers;

    // Check upcoming fard prayer
    const upcomingFard = fard.find((p) => p.startTime > now);
    const target = upcomingFard || fard[0];

    const diff = target.startTime.getTime() - now.getTime();
    const remainingMs = diff > 0 ? diff : diff + 24 * 3600 * 1000;
    const hrs = Math.floor(remainingMs / 3600000);
    const mins = Math.floor((remainingMs % 3600000) / 60000);
    const countdown = hrs > 0 ? `In ${hrs}h ${mins}m` : `In ${mins}m`;

    const rawId = target.id.toLowerCase();
    const localizedName = getLocalizedPrayerName(
      rawId as Parameters<typeof getLocalizedPrayerName>[0],
      language
    );

    // Qaza end time for active or next prayer
    const currentQazaEnd = target.endTimeFormatted;

    return {
      name: localizedName,
      rawName: rawId,
      timeStr: target.startTimeFormatted,
      timeUntil: countdown,
      qazaEnd: currentQazaEnd,
      progressPercent: Math.min(100, Math.max(10, Math.round(((now.getTime() % 3600000) / 3600000) * 100))),
      fullSchedule,
    };
  }, [fullSchedule, language]);

  // 6-Prayer Slots for both Next Prayer Bottom Strip and Flagship 6-Prayer Strip Widget
  const prayerStripMeta = useMemo(() => {
    const now = new Date(nowTick);
    const nowMs = now.getTime();
    const is24h = get24HourTime();
    const fard = fullSchedule.fardPrayers;
    const fajr = fard.find((p) => p.id === 'fajr');
    const dhuhr = fard.find((p) => p.id === 'dhuhr');
    const asr = fard.find((p) => p.id === 'asr');
    const maghrib = fard.find((p) => p.id === 'maghrib');
    const isha = fard.find((p) => p.id === 'isha');
    const isFriday = now.getDay() === 5;

    const rawSlots = [
      { id: 'fajr', label: 'FAJR', titleCase: 'Fajr', name: getLocalizedPrayerName('fajr', language), time: fajr?.startTimeFormatted || '--:--', epochMs: fajr?.startTime.getTime() ?? nowMs },
      { id: 'sunrise', label: 'RISE', titleCase: 'Sunrise', name: 'Sunrise', time: fullSchedule.sunriseFormatted || '--:--', epochMs: fullSchedule.sunrise.getTime() },
      { id: 'dhuhr', label: isFriday ? 'JUMA' : 'DHUHR', titleCase: isFriday ? 'Juma' : 'Dhuhr', name: isFriday ? "Jumu'ah" : getLocalizedPrayerName('dhuhr', language), time: dhuhr?.startTimeFormatted || '--:--', epochMs: dhuhr?.startTime.getTime() ?? nowMs },
      { id: 'asr', label: 'ASR', titleCase: 'Asr', name: getLocalizedPrayerName('asr', language), time: asr?.startTimeFormatted || '--:--', epochMs: asr?.startTime.getTime() ?? nowMs },
      { id: 'maghrib', label: 'MAGH', titleCase: 'Maghrib', name: getLocalizedPrayerName('maghrib', language), time: maghrib?.startTimeFormatted || '--:--', epochMs: maghrib?.startTime.getTime() ?? nowMs },
      { id: 'isha', label: 'ISHA', titleCase: 'Isha', name: getLocalizedPrayerName('isha', language), time: isha?.startTimeFormatted || '--:--', epochMs: isha?.startTime.getTime() ?? nowMs },
    ];

    const nextIdx = rawSlots.findIndex((s) => s.epochMs > nowMs);
    const resolvedIdx = nextIdx === -1 ? 0 : nextIdx;
    const targetSlot = rawSlots[resolvedIdx];
    const targetMs = nextIdx === -1 ? targetSlot.epochMs + 86_400_000 : targetSlot.epochMs;
    const prevSlot = rawSlots[resolvedIdx > 0 ? resolvedIdx - 1 : rawSlots.length - 1];
    const prevMs = resolvedIdx > 0 ? prevSlot.epochMs : prevSlot.epochMs - 86_400_000;
    const windowMs = targetMs - prevMs;
    const progressPct = windowMs > 0 ? Math.min(100, Math.max(4, Math.round(((nowMs - prevMs) / windowMs) * 100))) : 50;

    const makruhState = evaluateMakruhState(fullSchedule, now, is24h ? '24h' : '12h');
    const activeMakruhId = makruhState.isMakruh ? makruhState.currentWindow?.id : null;

    const slots = rawSlots.map((slot, idx) => {
      const isTarget = idx === resolvedIdx;
      const isMakruh =
        (slot.id === 'sunrise' && activeMakruhId === 'tulu') ||
        (slot.id === 'dhuhr' && activeMakruhId === 'zawal') ||
        (slot.id === 'maghrib' && activeMakruhId === 'ghurub');
      const isPassed = slot.epochMs <= nowMs && !isTarget && !isMakruh;
      return {
        ...slot,
        active: nextPrayerData.rawName === slot.id,
        stripTarget: isTarget,
        isMakruh,
        isPassed,
      };
    });

    return {
      slots,
      countdownText: formatChronometerText(targetMs - nowMs),
      progressPct,
      isAnyMakruh: Boolean(activeMakruhId),
      gregorianShort: now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
    };
  }, [fullSchedule, language, nextPrayerData.rawName, nowTick]);

  const prayerStripTimes = prayerStripMeta.slots;

  // Full Native Sync Payload Helper
  const buildFullPayload = useCallback(() => {
    return {
      themeHex: getActiveThemeHex(),
      city: displayCity,
      hijriDateFormatted: hijriPair.hijriLatin,
      hijriArabic: hijriPair.hijriArabic,
      hijriLatin: hijriPair.hijriLatin,
      hijriScript: config.hijriScript ?? 'arabic',
      showQazaEndTime: config.showQazaEndTime,
      prayers: prayerStripTimes.map((p) => ({
        id: p.id,
        name: p.name,
        time: p.time,
        active: p.active,
      })),
    };
  }, [displayCity, hijriPair.hijriLatin, hijriPair.hijriArabic, config.hijriScript, config.showQazaEndTime, prayerStripTimes]);

  // Update helper
  const updateConfig = useCallback((patch: Partial<WidgetStyleConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      saveWidgetStyleConfig(next);
      syncWidgetStyleToNative(next, {
        ...buildFullPayload(),
        hijriScript: next.hijriScript ?? 'arabic',
      });
      return next;
    });
  }, [buildFullPayload]);

  // Manual Apply & Refresh Button
  const handleApply = async () => {
    saveWidgetStyleConfig(config);

    try {
      await WidgetService.updateWidget(lat, lon, displayCity);
    } catch (err) {
      console.warn('[WidgetSettings] WidgetService.updateWidget error:', err);
    }

    syncWidgetStyleToNative(config, buildFullPayload());

    setSyncedRecently(true);
    setTimeout(() => setSyncedRecently(false), 2200);

    toast({
      title: strings.syncedToastTitle,
      description: strings.syncedToastDesc,
    });
  };

  // 1-Tap Pin Widget Handler
  const handlePinWidget = (widgetType: string) => {
    setPinningType(widgetType);
    try {
      const success = pinWidgetNative(widgetType);
      if (success) {
        toast({
          title: strings.pinSuccessToast,
          description: strings.pinSuccessDesc,
        });
      } else {
        toast({
          title: 'Widget Ready to Place',
          description: "If already on your Home Screen, check your launcher. You can also drag it directly from your phone's Widgets menu.",
          variant: 'default',
        });
      }
    } catch (err) {
      console.warn('[WidgetSettings] handlePinWidget error:', err);
      toast({
        title: strings.pinFailedToast,
        description: strings.pinNoteTip,
        variant: 'destructive',
      });
    } finally {
      setTimeout(() => setPinningType(null), 1200);
    }
  };

  // Compute Live Preview styles
  const activePreset = ACCENT_PRESETS[config.accentPreset] || ACCENT_PRESETS.ivory;

  const surfaceLabel = useMemo(() => {
    if (config.surfaceStyle === 'oled') return 'OLED';
    if (config.surfaceStyle === 'frosted') return 'Frosted Glass';
    return 'Theme';
  }, [config.surfaceStyle]);

  const previewSurfaceBg = useMemo(() => {
    const alpha = config.opacity / 100;
    if (config.surfaceStyle === 'oled') {
      return `rgba(0, 0, 0, ${alpha})`;
    }
    if (config.surfaceStyle === 'frosted') {
      return `rgba(20, 27, 41, ${Math.max(0.35, alpha * 0.85)})`;
    }
    return hexToRgba(getActiveThemeHex(), alpha);
  }, [config.surfaceStyle, config.opacity]);

  return (
    <div className="min-h-screen bg-transparent text-[var(--text-primary)] pb-4 relative z-10">
      {/* Header */}
      <header
        className="sticky top-0 z-30 sticky-glass-header px-4 pb-3.5 safe-top"
        style={{ paddingTop: 'calc(var(--safe-top) + 0.875rem)' }}
      >
        <div className="max-w-md mx-auto flex items-center gap-3">
          <button
            onClick={() => navigate('/profile', { replace: true })}
            className="p-2 -ml-2 rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-2)] active:scale-95 transition-all"
            aria-label="Go back"
          >
            <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-bold leading-tight truncate">
              {strings.title}
            </h1>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              {strings.subtitle}
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] border border-[var(--border)] flex items-center justify-center text-[var(--accent-text)] flex-shrink-0">
            <LayoutGrid className="w-4 h-4" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-md mx-auto px-4 pt-5 space-y-5" style={{ paddingBottom: 'calc(156px + var(--tilawah-dock-space, 0px))' }}>
        {/* ── 1-TAP PIN WIDGET CARD ── */}
        <Card className="p-4 rounded-3xl border border-[var(--accent)]/30 bg-gradient-to-br from-[var(--surface)] via-[var(--surface-2)] to-[var(--surface)] shadow-lg space-y-3.5">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center shadow-sm">
              <Pin className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-sm font-bold text-[var(--text-primary)]" style={{ whiteSpace: 'normal', lineHeight: 1.3 }}>
                {strings.pinSectionTitle}
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5" style={{ whiteSpace: 'normal' }}>
                {strings.pinSectionSub}
              </p>
            </div>
          </div>

          {/* Primary Next Prayer Glowing Pin Button */}
          <button
            type="button"
            onClick={() => handlePinWidget('next_prayer')}
            disabled={pinningType === 'next_prayer'}
            className="w-full h-12 rounded-2xl font-bold text-sm shadow-md flex items-center justify-between px-4 transition-all active:scale-98 border border-[var(--accent)] cursor-pointer"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--on-accent)',
              boxShadow: '0 4px 18px var(--accent-glow, rgba(212, 175, 55, 0.28))',
            }}
          >
            <div className="flex items-center gap-2">
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>{strings.pinNextPrayer}</span>
            </div>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-black/20 text-[var(--on-accent)] border border-white/20">
              4×2
            </span>
          </button>

          {/* 2-Column Grid of All Other 6 Widgets (360px Safe, No Text Cut-Off) */}
          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => handlePinWidget('circular_clock')}
              disabled={pinningType === 'circular_clock'}
              className="rounded-xl font-medium border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 active:scale-95 transition-all flex items-center justify-between gap-1.5 cursor-pointer text-[11.5px]"
              style={{ fontSize: '11.5px', padding: '8px 8px', whiteSpace: 'nowrap' }}
            >
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <Clock className="w-3.5 h-3.5 text-[var(--accent-text)] flex-shrink-0" />
                <span className="truncate">{strings.pinCircularClock.replace(/^\+\s*/, '')}</span>
              </div>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] shrink-0">
                2×2
              </span>
            </button>

            <button
              type="button"
              onClick={() => handlePinWidget('compact_strip')}
              disabled={pinningType === 'compact_strip'}
              className="rounded-xl font-medium border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 active:scale-95 transition-all flex items-center justify-between gap-1.5 cursor-pointer text-[11.5px]"
              style={{ fontSize: '11.5px', padding: '8px 8px', whiteSpace: 'nowrap' }}
            >
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <StretchHorizontal className="w-3.5 h-3.5 text-[var(--accent-text)] flex-shrink-0" />
                <span className="truncate">{strings.pinCompactStrip.replace(/^\+\s*/, '')}</span>
              </div>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] shrink-0">
                4×1
              </span>
            </button>

            <button
              type="button"
              onClick={() => handlePinWidget('daily_ayah')}
              disabled={pinningType === 'daily_ayah'}
              className="rounded-xl font-medium border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 active:scale-95 transition-all flex items-center justify-between gap-1.5 cursor-pointer text-[11.5px]"
              style={{ fontSize: '11.5px', padding: '8px 8px', whiteSpace: 'nowrap' }}
            >
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <BookOpen className="w-3.5 h-3.5 text-[var(--accent-text)] flex-shrink-0" />
                <span className="truncate">{strings.pinDailyAyah.replace(/^\+\s*/, '')}</span>
              </div>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] shrink-0">
                4×2
              </span>
            </button>

            <button
              type="button"
              onClick={() => handlePinWidget('daily_hadith')}
              disabled={pinningType === 'daily_hadith'}
              className="rounded-xl font-medium border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 active:scale-95 transition-all flex items-center justify-between gap-1.5 cursor-pointer text-[11.5px]"
              style={{ fontSize: '11.5px', padding: '8px 8px', whiteSpace: 'nowrap' }}
            >
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <Scroll className="w-3.5 h-3.5 text-[var(--accent-text)] flex-shrink-0" />
                <span className="truncate">{strings.pinDailyHadith.replace(/^\+\s*/, '')}</span>
              </div>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] shrink-0">
                4×2
              </span>
            </button>

            <button
              type="button"
              onClick={() => handlePinWidget('quran_progress')}
              disabled={pinningType === 'quran_progress'}
              className="rounded-xl font-medium border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 active:scale-95 transition-all flex items-center justify-between gap-1.5 cursor-pointer text-[11.5px]"
              style={{ fontSize: '11.5px', padding: '8px 8px', whiteSpace: 'nowrap' }}
            >
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <TrendingUp className="w-3.5 h-3.5 text-[var(--accent-text)] flex-shrink-0" />
                <span className="truncate">{strings.pinQuranProgress.replace(/^\+\s*/, '')}</span>
              </div>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] shrink-0">
                2×2
              </span>
            </button>

            <button
              type="button"
              onClick={() => handlePinWidget('tasbeeh')}
              disabled={pinningType === 'tasbeeh'}
              className="rounded-xl font-medium border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 active:scale-95 transition-all flex items-center justify-between gap-1.5 cursor-pointer text-[11.5px]"
              style={{ fontSize: '11.5px', padding: '8px 8px', whiteSpace: 'nowrap' }}
            >
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <CircleDot className="w-3.5 h-3.5 text-[var(--accent-text)] flex-shrink-0" />
                <span className="truncate">{strings.pinTasbeeh.replace(/^\+\s*/, '')}</span>
              </div>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] shrink-0">
                2×2
              </span>
            </button>
          </div>

          {/* Clean Tip Note Box */}
          <div className="flex items-start gap-2 p-2.5 rounded-xl bg-[var(--surface)]/70 border border-[var(--border)] text-[11px] text-[var(--text-secondary)] leading-relaxed">
            <Info className="w-4 h-4 text-[var(--accent-text)] flex-shrink-0 mt-0.5" />
            <p className="flex-1">{strings.pinNoteTip}</p>
          </div>
        </Card>

        {/* ── 3-STYLE LIVE PREVIEW SWITCHER ── */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <Label className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              {strings.livePreview}
            </Label>
            <span
              className="text-[10px] font-mono px-2 py-0.5 rounded-full border transition-all"
              style={{
                borderColor: activePreset.borderHex,
                color: activePreset.accentHex,
                background: 'var(--surface-2)',
              }}
            >
              {config.opacity}% • {activePreset.name} • {surfaceLabel} • {config.fontScale}%
            </span>
          </div>

          {/* 3-Pill Segmented Tab Switcher */}
          <div
            className="flex items-center p-1 rounded-2xl border"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            {[
              { id: 'next_prayer', label: strings.previewNextPrayer },
              { id: 'circular_clock', label: strings.previewCircularClock },
              { id: 'compact_strip', label: strings.previewCompactStrip },
            ].map((tab) => {
              const isActive = previewTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPreviewTab(tab.id as typeof previewTab)}
                  className="flex-1 py-1.5 text-xs font-bold rounded-xl transition-all text-center cursor-pointer"
                  style={{
                    background: isActive ? 'linear-gradient(135deg, var(--accent), var(--accent-2))' : 'transparent',
                    color: isActive ? 'var(--on-accent)' : 'var(--text-secondary)',
                    boxShadow: isActive ? '0 2px 8px rgba(0,0,0,0.2)' : 'none',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* LIVE PREVIEW CONTAINER (Pure opaque & depth rendering without blur filter) */}
          <div
            className="relative rounded-3xl p-4 sm:p-5 overflow-hidden transition-all duration-300 border shadow-2xl"
            style={{
              backgroundColor: previewSurfaceBg,
              borderColor: config.surfaceStyle === 'frosted' ? 'rgba(255, 255, 255, 0.22)' : activePreset.borderHex,
              boxShadow: config.surfaceStyle === 'frosted'
                ? 'inset 0 1px 1px rgba(255, 255, 255, 0.25), 0 12px 36px rgba(0, 0, 0, 0.5)'
                : `0 12px 36px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, ${config.opacity * 0.0015})`,
            }}
          >
            {/* ══════ PREVIEW 1: NEXT PRAYER (4x2) ══════ */}
            {previewTab === 'next_prayer' && (
              <div className="space-y-3">
                {/* Top row: Arabic brand mark + Hijri chip + Live Clock + Countdown */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="font-arabic font-bold text-lg leading-none shrink-0"
                      style={{ color: activePreset.accentHex }}
                    >
                      سِرَاج
                    </span>
                    <span className="opacity-40 text-xs shrink-0">·</span>
                    <span
                      className="text-[10px] font-semibold px-2 py-0.5 rounded-full border truncate max-w-[120px]"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.06)',
                        borderColor: activePreset.borderHex,
                        color: activePreset.accentHex,
                      }}
                    >
                      {formattedHijriDate}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {config.showCountdown && (
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold border tabular-nums"
                        style={{
                          backgroundColor: 'rgba(16, 185, 129, 0.15)',
                          borderColor: 'rgba(16, 185, 129, 0.4)',
                          color: '#10B981',
                        }}
                      >
                        {nextPrayerData.timeUntil}
                      </span>
                    )}
                    <span
                      className="text-xs font-mono font-bold tabular-nums"
                      style={{ color: activePreset.accentHex }}
                    >
                      {liveClockTime}
                    </span>
                  </div>
                </div>

                {/* Hero Prayer Section */}
                <div className="flex items-end justify-between gap-3 my-1">
                  <div className="min-w-0">
                    <div
                      className="text-[9px] font-bold tracking-widest uppercase opacity-75 mb-0.5"
                      style={{ color: activePreset.subHex }}
                    >
                      {strings.nextPrayerLabel}
                    </div>
                    <div
                      className="font-bold tracking-tight transition-all truncate"
                      style={{
                        color: activePreset.textHex,
                        fontSize: `${1.75 * (config.fontScale / 100)}rem`,
                        lineHeight: 1.1,
                      }}
                    >
                      {nextPrayerData.name}
                    </div>

                    {config.showCity && (
                      <div className="flex items-center gap-1.5 mt-1.5 text-[11px] opacity-85">
                        <MapPin className="w-3 h-3 flex-shrink-0" style={{ color: activePreset.accentHex }} />
                        <span className="truncate" style={{ color: activePreset.textHex }}>
                          {displayCity}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Right: Target time + Optional Qaza End Time line */}
                  <div className="text-right flex-shrink-0">
                    <div
                      className="text-lg font-bold font-mono tabular-nums"
                      style={{ color: activePreset.textHex }}
                    >
                      {nextPrayerData.timeStr}
                    </div>
                    {config.showQazaEndTime && (
                      <div
                        className="text-[10px] font-medium opacity-85 tabular-nums"
                        style={{ color: activePreset.subHex }}
                      >
                        Ends {nextPrayerData.qazaEnd}
                      </div>
                    )}
                  </div>
                </div>

                {/* Full 5-Prayer Strip (Fajr, Dhuhr, Asr, Maghrib, Isha) */}
                {config.showFullStrip && (
                  <div
                    className="mt-3 pt-2.5 border-t grid grid-cols-5 gap-1 text-center"
                    style={{ borderColor: 'rgba(255, 255, 255, 0.12)' }}
                  >
                    {prayerStripTimes.filter(p => p.id !== 'sunrise').map((item) => (
                      <div
                        key={item.id}
                        className={`py-1 rounded-lg transition-colors ${item.active ? 'border shadow-sm' : ''
                          }`}
                        style={{
                          backgroundColor: item.active ? 'rgba(255, 255, 255, 0.12)' : 'transparent',
                          borderColor: item.active ? activePreset.borderHex : 'transparent',
                        }}
                      >
                        <div
                          className="text-[9px] font-bold uppercase truncate"
                          style={{ color: item.active ? activePreset.accentHex : activePreset.subHex }}
                        >
                          {item.label}
                        </div>
                        <div
                          className="text-[10px] font-mono font-semibold tabular-nums mt-0.5 whitespace-nowrap"
                          style={{ color: activePreset.textHex }}
                        >
                          {item.time.replace(/\s*(?:AM|PM|am|pm)/i, '').trim()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ══════ PREVIEW 2: CIRCULAR PROGRESS-ARC CLOCK (2x2 / 3x2) ══════ */}
            {previewTab === 'circular_clock' && (
              <div className="flex flex-col items-center justify-center py-2 space-y-2">
                <div
                  className="relative w-44 h-44 rounded-full flex flex-col items-center justify-center p-4 text-center select-none shadow-xl"
                  style={{
                    background: 'radial-gradient(circle, rgba(255,255,255,0.06) 0%, rgba(0,0,0,0.5) 100%)',
                    border: `3px solid ${activePreset.accentHex}`,
                    boxShadow: `0 0 20px ${activePreset.borderHex}`,
                  }}
                >
                  {/* Top Micro Hijri Date */}
                  <span
                    className="text-[10px] font-semibold tracking-tight truncate max-w-[120px]"
                    style={{ color: activePreset.accentHex }}
                  >
                    {formattedHijriDate}
                  </span>

                  {/* Center Hero Clock */}
                  <div
                    className="text-3xl font-extrabold font-mono tracking-tight tabular-nums my-0.5"
                    style={{
                      color: activePreset.textHex,
                      fontSize: `${2.1 * (config.fontScale / 100)}rem`,
                    }}
                  >
                    {liveClockTime}
                  </div>

                  {/* Next Prayer Pill */}
                  <div
                    className="px-2.5 py-0.5 rounded-full text-[10px] font-bold border truncate max-w-[130px]"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.08)',
                      borderColor: activePreset.borderHex,
                      color: activePreset.textHex,
                    }}
                  >
                    {nextPrayerData.name} • {nextPrayerData.timeStr}
                  </div>

                  {/* Subline: Countdown, Qaza End Time & City */}
                  <div className="flex items-center gap-1.5 text-[9px] font-medium mt-1 tabular-nums" style={{ color: activePreset.subHex }}>
                    {config.showCountdown && (
                      <span className="text-emerald-400 font-bold">{nextPrayerData.timeUntil}</span>
                    )}
                    {config.showCountdown && config.showQazaEndTime && <span>•</span>}
                    {config.showQazaEndTime && (
                      <span>Ends {nextPrayerData.qazaEnd}</span>
                    )}
                  </div>

                  {config.showCity && (
                    <span className="text-[8.5px] font-medium opacity-80 truncate max-w-[120px] mt-0.5" style={{ color: activePreset.subHex }}>
                      {displayCity.split(',')[0]}
                    </span>
                  )}

                  {/* Corner Refresh Indicator */}
                  <div className="absolute right-3 bottom-3 p-1 rounded-full opacity-60 hover:opacity-100 transition-opacity">
                    <RotateCw className="w-3 h-3" style={{ color: activePreset.subHex }} />
                  </div>
                </div>

                <div className="text-[11px] font-medium text-center" style={{ color: activePreset.subHex }}>
                  2×2 / 3×2 Siraj Celestial Dial • Live Progress-Arc & Makruh Alert
                </div>
              </div>
            )}

            {/* ══════ PREVIEW 3: FLAGSHIP 6-PRAYER STRIP (4x1 / 4x2) ══════ */}
            {previewTab === 'compact_strip' && (() => {
              const activeColors =
                LUMINOUS_ACTIVE_SWATCH_MAP[config.accentPreset] || LUMINOUS_ACTIVE_SWATCH_MAP.ivory;
              const isArabicScript = (config.hijriScript ?? 'arabic') === 'arabic';
              const shortCity = displayCity.split(',')[0].trim() || 'Chhāpi';
              const scaledNamePx = Math.min(12.5, Math.max(9, 10.5 * (config.fontScale / 100)));
              const scaledTimePx = Math.min(16, Math.max(11.5, 13.5 * (config.fontScale / 100)));
              const scaledChronoPx = Math.min(17, Math.max(12, 14.5 * (config.fontScale / 100)));

              return (
                <div className="space-y-2 py-0.5">
                  <div
                    className="rounded-[20px] px-3 py-2.5 border transition-all"
                    style={{
                      backgroundColor: previewSurfaceBg,
                      borderColor: hexToRgba(activePreset.accentHex, 0.28),
                    }}
                  >
                    {/* 3-Zone Luxury Header Bar */}
                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      {/* Left: Bold Gregorian Date + City */}
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-[13px] font-bold leading-tight truncate"
                          style={{ color: activePreset.textHex }}
                        >
                          {prayerStripMeta.gregorianShort}
                        </div>
                        {config.showCity && (
                          <div
                            className="text-[10px] font-medium leading-tight truncate mt-0.5"
                            style={{ color: activePreset.textHex, opacity: 0.72 }}
                          >
                            {shortCity}
                          </div>
                        )}
                      </div>

                      {/* Center: Live Ticking Chronometer Pill */}
                      {config.showCountdown && (
                        <div
                          className="px-2.5 py-1 rounded-xl font-bold tabular-nums shrink-0 leading-none"
                          dir="ltr"
                          style={{
                            backgroundColor: prayerStripMeta.isAnyMakruh
                              ? 'rgba(245, 158, 11, 0.20)'
                              : hexToRgba(activePreset.accentHex, 0.16),
                            color: prayerStripMeta.isAnyMakruh ? '#FDE68A' : activePreset.accentHex,
                            fontSize: `${scaledChronoPx}px`,
                          }}
                        >
                          {prayerStripMeta.countdownText}
                        </div>
                      )}

                      {/* Right: Exact Synced Hijri Date + ↻ Refresh */}
                      <div className="min-w-0 flex-[1.2] flex items-center justify-end gap-1">
                        <span
                          className={`text-[11.5px] font-medium leading-tight truncate text-right ${
                            isArabicScript ? 'font-arabic' : ''
                          }`}
                          dir={isArabicScript ? 'rtl' : 'ltr'}
                          style={{ color: activePreset.textHex }}
                        >
                          {formattedHijriDate}
                        </span>
                        <button
                          type="button"
                          onClick={handleApply}
                          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                          style={{ color: activePreset.accentHex }}
                          aria-label="Refresh home widgets"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Architectural 1px Hairline Divider */}
                    <div
                      className="w-full h-[1px] my-1.5"
                      style={{ backgroundColor: hexToRgba(activePreset.accentHex, 0.18) }}
                    />

                    {/* Spacious 6-Column Prayer Strip */}
                    <div className="grid grid-cols-6 gap-[3px] text-center">
                      {prayerStripMeta.slots.map((slot) => {
                        const isTarget = slot.stripTarget;
                        const isMakruh = slot.isMakruh;
                        const isSunrise = slot.id === 'sunrise';
                        const isPassed = slot.isPassed;

                        let pillBg = 'transparent';
                        let nameCol = activePreset.subHex;
                        let timeCol = activePreset.textHex;
                        let cellOpacity = 1;

                        if (isTarget) {
                          pillBg = activeColors.pillBg;
                          nameCol = activeColors.ink;
                          timeCol = activeColors.ink;
                        } else if (isMakruh) {
                          pillBg = 'rgba(245, 158, 11, 0.24)';
                          nameCol = '#FDE68A';
                          timeCol = '#FFFBEB';
                        } else if (isSunrise) {
                          pillBg = 'rgba(16, 185, 129, 0.16)';
                          nameCol = '#A7F3D0';
                          timeCol = '#ECFDF5';
                          if (isPassed) cellOpacity = 0.72;
                        } else if (isPassed) {
                          cellOpacity = 0.68;
                        }

                        return (
                          <div
                            key={slot.id}
                            className="py-1.5 px-0.5 rounded-[12px] flex flex-col items-center justify-center transition-all"
                            style={{
                              backgroundColor: pillBg,
                              opacity: cellOpacity,
                            }}
                          >
                            <span
                              className="w-1 h-1 rounded-full mb-0.5"
                              style={{
                                backgroundColor: isTarget
                                  ? activeColors.dot
                                  : isMakruh
                                  ? '#FBBF24'
                                  : 'transparent',
                              }}
                            />
                            <span
                              className="font-medium leading-none whitespace-nowrap"
                              style={{
                                color: nameCol,
                                fontSize: `${scaledNamePx}px`,
                              }}
                            >
                              {slot.titleCase}
                            </span>
                            <span
                              className="font-mono font-bold tabular-nums leading-none whitespace-nowrap mt-1"
                              dir="ltr"
                              style={{
                                color: timeCol,
                                fontSize: `${scaledTimePx}px`,
                              }}
                            >
                              {slot.time.replace(/\s*(?:AM|PM|am|pm)/i, '').trim()}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Bottom 2.5px Prayer Progress Bar */}
                    <div
                      className="w-full h-[2.5px] rounded-full overflow-hidden mt-1.5"
                      style={{ backgroundColor: hexToRgba(activePreset.accentHex, 0.16) }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${prayerStripMeta.progressPct}%`,
                          backgroundColor: activePreset.accentHex,
                        }}
                      />
                    </div>
                  </div>

                  <div className="text-[11px] font-medium text-center" style={{ color: activePreset.subHex }}>
                    4×1 / 4×2 Flagship 6-Prayer Strip • Live Chronometer & Synced Hijri
                  </div>
                </div>
              );
            })()}
          </div>
        </section>

        {/* ── 1. SURFACE STYLE SELECTOR ── */}
        <Card className="p-4 space-y-3 rounded-2xl">
          <div>
            <Label className="text-sm font-bold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent-text)]" />
              {strings.surfaceStyleTitle}
            </Label>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {strings.surfaceStyleSub}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            {(
              [
                { id: 'theme', label: strings.surfaceTheme },
                { id: 'oled', label: strings.surfaceOled },
                { id: 'frosted', label: strings.surfaceFrosted },
              ] as { id: WidgetSurfaceStyle; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateConfig({ surfaceStyle: opt.id })}
                className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition-all text-center flex flex-col items-center justify-center gap-1 active:scale-95 ${config.surfaceStyle === opt.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] ring-2 ring-[var(--accent)]/30'
                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
              >
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </Card>

        {/* ── 2. OPACITY STEPPER & SLIDER ── */}
        <Card className="p-4 space-y-3 rounded-2xl">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-sm font-bold flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[var(--accent-text)]" />
                {strings.opacityTitle}
              </Label>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {strings.opacitySub}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => updateConfig({ opacity: Math.max(0, config.opacity - 5) })}
                className="w-8 h-8 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] font-bold text-base flex items-center justify-center active:scale-90 hover:bg-[var(--surface)] transition-all cursor-pointer"
                aria-label="Decrease opacity"
              >
                –
              </button>
              <span className="font-mono text-sm font-bold w-12 text-center tabular-nums text-[var(--accent-text)]">
                {config.opacity}%
              </span>
              <button
                type="button"
                onClick={() => updateConfig({ opacity: Math.min(100, config.opacity + 5) })}
                className="w-8 h-8 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] font-bold text-base flex items-center justify-center active:scale-90 hover:bg-[var(--surface)] transition-all cursor-pointer"
                aria-label="Increase opacity"
              >
                +
              </button>
            </div>
          </div>

          <div className="pt-2">
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={config.opacity}
              onChange={(e) => updateConfig({ opacity: Number(e.target.value) })}
              className="w-full accent-[var(--accent)] cursor-pointer h-2 bg-[var(--surface-2)] rounded-lg"
            />
            <div className="flex justify-between text-[10px] text-[var(--text-secondary)] font-mono mt-1 px-0.5">
              <span>0% (Clear)</span>
              <span>50%</span>
              <span>100% (Solid)</span>
            </div>
          </div>
        </Card>

        {/* ── 3. COLOR & ACCENT SWATCHES ── */}
        <Card className="p-4 space-y-3 rounded-2xl">
          <div>
            <Label className="text-sm font-bold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent-text)]" />
              {strings.accentTitle}
            </Label>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {strings.accentSub}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
            {(Object.values(ACCENT_PRESETS) as typeof activePreset[]).map((preset) => {
              const isSelected = config.accentPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => updateConfig({ accentPreset: preset.id })}
                  className={`p-2.5 rounded-xl border text-left transition-all flex items-center gap-2.5 active:scale-95 cursor-pointer ${isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent)]/30'
                      : 'border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--text-secondary)]/40'
                    }`}
                >
                  <div
                    className="w-6 h-6 rounded-full border flex items-center justify-center flex-shrink-0 shadow-sm"
                    style={{
                      backgroundColor: preset.accentHex,
                      borderColor: 'rgba(255, 255, 255, 0.4)',
                    }}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 text-black stroke-[3]" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-tight break-words text-[var(--text-primary)]">
                      {preset.name}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {/* ── 4. LAYOUT & DETAIL TOGGLES ── */}
        <Card className="p-4 space-y-4 rounded-2xl">
          <div>
            <Label className="text-sm font-bold flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[var(--accent-text)]" />
              {strings.layoutTitle}
            </Label>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {strings.layoutSub}
            </p>
          </div>

          <div className="flex items-center justify-between py-1 border-t border-[var(--border)] pt-3">
            <div>
              <Label className="text-sm font-bold">{strings.showCity}</Label>
              <p className="text-xs text-[var(--text-secondary)]">{strings.showCitySub}</p>
            </div>
            <Switch
              checked={config.showCity}
              onCheckedChange={(checked) => updateConfig({ showCity: checked })}
            />
          </div>

          <div className="flex items-center justify-between py-1 border-t border-[var(--border)] pt-3">
            <div>
              <Label className="text-sm font-bold">{strings.showCountdown}</Label>
              <p className="text-xs text-[var(--text-secondary)]">{strings.showCountdownSub}</p>
            </div>
            <Switch
              checked={config.showCountdown}
              onCheckedChange={(checked) => updateConfig({ showCountdown: checked })}
            />
          </div>

          <div className="flex items-center justify-between py-1 border-t border-[var(--border)] pt-3">
            <div>
              <Label className="text-sm font-bold">{strings.showFullStrip}</Label>
              <p className="text-xs text-[var(--text-secondary)]">{strings.showFullStripSub}</p>
            </div>
            <Switch
              checked={config.showFullStrip}
              onCheckedChange={(checked) => updateConfig({ showFullStrip: checked })}
            />
          </div>

          {/* NEW: Show Qaza End Time Toggle */}
          <div className="flex items-center justify-between py-1 border-t border-[var(--border)] pt-3">
            <div>
              <Label className="text-sm font-bold">{strings.showQazaEndTime}</Label>
              <p className="text-xs text-[var(--text-secondary)]">{strings.showQazaEndTimeSub}</p>
            </div>
            <Switch
              checked={config.showQazaEndTime ?? true}
              onCheckedChange={(checked) => updateConfig({ showQazaEndTime: checked })}
            />
          </div>

          {/* Hijri Date Script Toggle (Arabic/Urdu vs English) */}
          <div className="space-y-2 py-1 border-t border-[var(--border)] pt-3">
            <div>
              <Label className="text-sm font-bold">{strings.hijriScriptTitle}</Label>
              <p className="text-xs text-[var(--text-secondary)]">{strings.hijriScriptSub}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'arabic', label: strings.hijriScriptArabic, sample: hijriPair.hijriArabic },
                  { id: 'latin', label: strings.hijriScriptLatin, sample: hijriPair.hijriLatin },
                ] as { id: WidgetHijriScript; label: string; sample: string }[]
              ).map((opt) => {
                const selected = (config.hijriScript ?? 'arabic') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateConfig({ hijriScript: opt.id })}
                    className={`py-2 px-2.5 rounded-xl border text-left transition-all flex flex-col gap-0.5 active:scale-95 cursor-pointer ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] ring-2 ring-[var(--accent)]/30'
                        : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="text-xs font-bold leading-tight">{opt.label}</span>
                    <span
                      className="text-[10.5px] opacity-85 truncate"
                      dir={opt.id === 'arabic' ? 'rtl' : 'ltr'}
                    >
                      {opt.sample}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between py-1 border-t border-[var(--border)] pt-3">
            <div>
              <Label className="text-sm font-bold">{strings.fontScaleTitle}</Label>
              <p className="text-xs text-[var(--text-secondary)]">{strings.fontScaleSub}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => updateConfig({ fontScale: Math.max(85, config.fontScale - 5) })}
                className="w-8 h-8 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] font-bold text-base flex items-center justify-center active:scale-90 hover:bg-[var(--surface)] transition-all cursor-pointer"
                aria-label="Decrease font scale"
              >
                –
              </button>
              <span className="font-mono text-sm font-bold w-12 text-center tabular-nums text-[var(--accent-text)]">
                {config.fontScale}%
              </span>
              <button
                type="button"
                onClick={() => updateConfig({ fontScale: Math.min(120, config.fontScale + 5) })}
                className="w-8 h-8 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] font-bold text-base flex items-center justify-center active:scale-90 hover:bg-[var(--surface)] transition-all cursor-pointer"
                aria-label="Increase font scale"
              >
                +
              </button>
            </div>
          </div>
        </Card>

        {/* ── APPLY & REFRESH BUTTON ── */}
        <Button
          onClick={handleApply}
          className="w-full h-12 rounded-2xl font-bold text-sm shadow-lg flex items-center justify-center gap-2 transition-all active:scale-98 cursor-pointer"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--on-accent)',
          }}
        >
          {syncedRecently ? <Check className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
          <span>{syncedRecently ? strings.syncedToastTitle : strings.applyButton}</span>
        </Button>

        {/* ── HELPER CARD: HOW TO ADD WIDGETS ON ANDROID ── */}
        <Card className="p-4 space-y-3 rounded-2xl bg-[var(--surface-2)]/60 border-[var(--border)]">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--accent-text)] uppercase tracking-wider">
            <Smartphone className="w-4 h-4" />
            <span>{strings.howToAddTitle}</span>
          </div>
          <ol className="text-xs text-[var(--text-secondary)] space-y-2 list-decimal pl-4 leading-relaxed">
            <li>{strings.howToAddStep1}</li>
            <li>{strings.howToAddStep2}</li>
            <li>{strings.howToAddStep3}</li>
            <li>{strings.howToAddStep4}</li>
          </ol>
        </Card>
      </main>
    </div>
  );
};

export default WidgetSettings;
