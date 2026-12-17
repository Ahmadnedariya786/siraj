// Siraj — Home Screen Widgets Customizer Page
// Live 60fps Preview Card, 3-Style Live Preview Switcher, Surface Styles & Native Android Sync
// 100% offline-first with zero personal data loss guarantee

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  LayoutGrid,
  Check,
  Smartphone,
  Sparkles,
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
  Compass,
  Moon,
  Copy,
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
import { computeFullPrayerSchedule, getCalculationMethod, getFastingWindows } from '@/lib/prayer-times';
import { evaluateMakruhState } from '@/lib/makruh-times';
import { getMadhab, get24HourTime } from '@/lib/storage';
import { WidgetService, getUnifiedWidgetHijri } from '@/lib/widget-service';
import { getStoredHijriOffset } from '@/lib/hijri-date';
import { calculateQiblaBearing, calculateDistanceToKaabaKm, getCardinalDirection } from '@/lib/qibla';
import { computeRamadanWidgetSummary, stripTimeMeridiem } from '@/lib/widget-ramadan';
import { NAMES_OF_ALLAH } from '@/components/NamesOfAllahData';
import {
  getWidgetInstanceConfig,
  saveWidgetInstanceConfig,
  applyConfigToWidgetTypeNative,
  getNativeMaterialYouAccent,
} from '@/lib/widgetBridge';
import {
  type WidgetStyleConfig,
  type WidgetSurfaceStyle,
  type WidgetHijriScript,
  type WidgetTickMode,
  type WidgetTypeKey,
  ACCENT_PRESETS,
  TICK_MODES,
  WIDGET_TYPE_CATALOG,
  loadWidgetStyleConfig,
  saveWidgetStyleConfig,
  loadInstanceWidgetStyleConfig,
  saveInstanceWidgetStyleConfig,
  applyConfigToAllWidgetInstancesOfType,
  normalizeWidgetStyleConfig,
  syncWidgetStyleToNative,
  pinWidgetNative,
  getWidgetCustomizerI18n,
  getActiveThemeHex,
  resolveCircadianWindow,
  resolveMaterialYouAccent,
  resolveTickIntervalMs,
} from '@/lib/widget-customizer';
import { evaluateContrastGuard } from '@/lib/widget-contrast';
import {
  getTodayCheckInMap,
  togglePrayerCheckInFromWidget,
  type StripCheckInMap,
} from '@/lib/widget-checkin-sync';
import type { PrayerName } from '@/lib/salah-tracker';
import { useSettings } from '@/contexts/SettingsContext';
import { getLocalizedPrayerName } from '@/lib/home-prayer-i18n';
import {
  NoorDynamicLogo,
  getSelectedLogoEdition,
  LOGO_EDITION_CHANGE_EVENT,
  LOGO_EDITION_CHANGED_EVENT,
  type NoorLogoEditionId,
} from '@/components/NoorDynamicLogo';
import { getWidgetWordmarkSealSpec } from '@/lib/logo-spec';
import {
  ANDROID_APK_RELEASE_URL,
  platformCapabilities,
} from '@/lib/platform-capabilities';
import {
  getWebFallbackCopy,
  resolveWebFallbackLocale,
} from '@/lib/web-fallback-strings';

const ONGOING_ACCENT_SWATCH_MAP: Record<
  string,
  { pillBg: string; ink: string }
> = {
  ivory: { pillBg: '#D4AF37', ink: '#0B0E14' },
  white: { pillBg: '#FFFFFF', ink: '#0B0E14' },
  parchment: { pillBg: '#E6C280', ink: '#0B0E14' },
  mint: { pillBg: '#10B981', ink: '#0B0E14' },
  sapphire: { pillBg: '#0369A1', ink: '#FFFFFF' },
  rose: { pillBg: '#E11D48', ink: '#FFFFFF' },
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
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const { language } = useLanguage();
  const { animationEnabled } = useSettings();
  const [logoEdition, setLogoEdition] = useState<NoorLogoEditionId>(() => getSelectedLogoEdition());
  useEffect(() => {
    const syncLogo = () => setLogoEdition(getSelectedLogoEdition());
    window.addEventListener(LOGO_EDITION_CHANGE_EVENT, syncLogo);
    window.addEventListener(LOGO_EDITION_CHANGED_EVENT, syncLogo);
    window.addEventListener('storage', syncLogo);
    return () => {
      window.removeEventListener(LOGO_EDITION_CHANGE_EVENT, syncLogo);
      window.removeEventListener(LOGO_EDITION_CHANGED_EVENT, syncLogo);
      window.removeEventListener('storage', syncLogo);
    };
  }, []);
  const widgetSeal = useMemo(() => getWidgetWordmarkSealSpec(logoEdition), [logoEdition]);
  const strings = useMemo(() => getWidgetCustomizerI18n(language), [language]);
  const webLocale = resolveWebFallbackLocale(language);
  const webCopy = getWebFallbackCopy(webLocale);
  const supportsWidgets = platformCapabilities.supportsWidgets;
  useIslamicCalendar();
  const [hijriOffset, setHijriOffset] = useState<number>(() => getStoredHijriOffset());
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [todayCheckIns, setTodayCheckIns] = useState<StripCheckInMap>(() => getTodayCheckInMap());

  // Per-Instance Reconfiguration Support (?instanceId=<id>&widgetType=<type>)
  const instanceIdParam = Number(searchParams.get('instanceId') || '0');
  const activeInstanceId = Number.isFinite(instanceIdParam) && instanceIdParam > 0 ? Math.trunc(instanceIdParam) : null;
  const paramWidgetType = searchParams.get('widgetType') as WidgetTypeKey | null;
  const paramSize = searchParams.get('size');
  const [circularSize, setCircularSize] = useState<'2x2' | '3x3'>(() =>
    paramSize === '3x3' ? '3x3' : '2x2'
  );
  const [stripSize, setStripSize] = useState<'4x1' | '4x2'>(() =>
    paramSize === '4x2' ? '4x2' : '4x1'
  );

  const [materialYouDynamicHex, setMaterialYouDynamicHex] = useState<string | null>(null);
  const [previewNameOffset, setPreviewNameOffset] = useState<number>(0);
  const [ramadanPreviewPhase, setRamadanPreviewPhase] = useState<'auto' | 'pre' | 'in'>('auto');
  const [ramadanPreviewEvent, setRamadanPreviewEvent] = useState<'auto' | 'iftar' | 'suhoor'>('auto');

  useEffect(() => {
    const syncOffset = () => setHijriOffset(getStoredHijriOffset());
    window.addEventListener('hijri-date-offset-changed', syncOffset);
    window.addEventListener('storage', syncOffset);
    return () => {
      window.removeEventListener('hijri-date-offset-changed', syncOffset);
      window.removeEventListener('storage', syncOffset);
    };
  }, []);

  // Bidirectional sync with Daily Salah journal & Home Dashboard
  useEffect(() => {
    const refreshCheckIns = () => setTodayCheckIns(getTodayCheckInMap());
    window.addEventListener('salah-updated', refreshCheckIns);
    window.addEventListener('storage', refreshCheckIns);
    return () => {
      window.removeEventListener('salah-updated', refreshCheckIns);
      window.removeEventListener('storage', refreshCheckIns);
    };
  }, []);

  const hijriPair = useMemo(
    () => getUnifiedWidgetHijri(new Date(nowTick), hijriOffset),
    // Recompute only when day or offset changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hijriOffset, new Date(nowTick).toDateString()]
  );

  const { location } = usePrayerTimes();
  const [config, setConfig] = useState<WidgetStyleConfig>(() =>
    activeInstanceId ? loadInstanceWidgetStyleConfig(activeInstanceId) : loadWidgetStyleConfig()
  );
  const formattedHijriDate = (config.hijriScript ?? 'arabic') === 'latin' ? hijriPair.hijriLatin : hijriPair.hijriArabic;
  const [liveClockTime, setLiveClockTime] = useState<string>('04:17');
  const [syncedRecently, setSyncedRecently] = useState(false);
  const [pinningType, setPinningType] = useState<string | null>(null);
  const [refreshMotionKey, setRefreshMotionKey] = useState<number>(0);

  // Live 10-Widget Interactive Preview Switcher Tab state
  const [previewTab, setPreviewTab] = useState<WidgetTypeKey>(() =>
    paramWidgetType && WIDGET_TYPE_CATALOG.some((w) => w.id === paramWidgetType)
      ? paramWidgetType
      : 'next_prayer'
  );
  const [tasbeehPreviewCount, setTasbeehPreviewCount] = useState<number>(12);

  // Resolve Material You native ?attr/colorAccent when available on Android 12+
  useEffect(() => {
    if (!supportsWidgets) return;
    getNativeMaterialYouAccent().then((hex) => {
      if (hex) setMaterialYouDynamicHex(hex);
    }).catch((err) => {
      console.debug('[WidgetSettings] getNativeMaterialYouAccent skipped:', err);
    });
  }, [supportsWidgets]);

  // Load per-instance config when ?instanceId=<id> changes
  useEffect(() => {
    if (!activeInstanceId) {
      setConfig(loadWidgetStyleConfig());
      return;
    }
    const localInst = loadInstanceWidgetStyleConfig(activeInstanceId);
    setConfig(localInst);
    if (paramWidgetType && WIDGET_TYPE_CATALOG.some((w) => w.id === paramWidgetType)) {
      setPreviewTab(paramWidgetType);
    }
    if (!supportsWidgets) return;
    getWidgetInstanceConfig(activeInstanceId).then((nativeJson) => {
      if (!nativeJson) return;
      try {
        const parsed = normalizeWidgetStyleConfig(JSON.parse(nativeJson), localInst);
        setConfig(parsed);
        const resolvedType =
          paramWidgetType && WIDGET_TYPE_CATALOG.some((w) => w.id === paramWidgetType)
            ? paramWidgetType
            : 'next_prayer';
        saveInstanceWidgetStyleConfig(activeInstanceId, resolvedType, parsed);
      } catch (err) {
        console.debug('[WidgetSettings] parse native instance config failed:', err);
      }
    }).catch((err) => {
      console.debug('[WidgetSettings] getWidgetInstanceConfig skipped:', err);
    });
  }, [activeInstanceId, paramWidgetType]);

  // Live TextClock & Chronometer countdown simulator honoring Tick Mode (recomputed from wall-clock)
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
    const intervalMs =
      previewTab === 'ramadan_countdown'
        ? 1000
        : resolveTickIntervalMs(config.tickMode ?? 'adaptive', {
            screenOn: true,
            charging: false,
            interactive: true,
          });
    const interval = setInterval(updateTime, intervalMs);
    return () => clearInterval(interval);
  }, [config.tickMode, previewTab]);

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
  const scheduleDayKey = new Date(nowTick).toDateString();
  const fullSchedule = useMemo(() => {
    const now = new Date(nowTick);
    const is24h = get24HourTime();
    const activeMadhab = getMadhab();
    const methodName = getCalculationMethod();
    return computeFullPrayerSchedule(now, lat, lon, {
      method: methodName,
      madhab: activeMadhab,
      is24h,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lat, lon, scheduleDayKey]);

  // Current upcoming prayer calculation
  const nextPrayerData = useMemo(() => {
    const now = new Date(nowTick);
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
  }, [fullSchedule, language, nowTick]);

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

    // 3-tier ongoing vs next upcoming Fard logic matching NoorCompactStripWidget.kt
    const ongoingIdx =
      nextIdx === -1
        ? 5
        : resolvedIdx === 0
        ? 5
        : resolvedIdx === 2
        ? -1
        : resolvedIdx - 1;

    const makruhState = evaluateMakruhState(fullSchedule, now, is24h ? '24h' : '12h');
    const activeMakruhWindow = makruhState.isMakruhNow ? makruhState.activeWindow : null;
    const activeMakruhId = activeMakruhWindow?.id ?? null;
    const activeMakruhLabel =
      activeMakruhId === 'tulu'
        ? 'MAKRUH · SUNRISE'
        : activeMakruhId === 'zawal'
        ? 'MAKRUH · ZAWAAL'
        : activeMakruhId === 'ghurub'
        ? 'MAKRUH · SUNSET'
        : null;

    const activeMakruh =
      activeMakruhWindow && activeMakruhLabel
        ? (() => {
            const startMs = activeMakruhWindow.start.getTime();
            const endMs = activeMakruhWindow.end.getTime();
            const total = Math.max(1, endMs - startMs);
            const pct = Math.min(100, Math.max(8, Math.round(((nowMs - startMs) / total) * 100)));
            return {
              id: activeMakruhWindow.id,
              label: activeMakruhLabel,
              endMs,
              endFormatted: activeMakruhWindow.endFormatted,
              countdownText: formatChronometerText(Math.max(0, endMs - nowMs)),
              progressPct: pct,
            };
          })()
        : null;

    const slots = rawSlots.map((slot, idx) => {
      const isSunrise = slot.id === 'sunrise';
      const isNextUpcoming = idx === resolvedIdx && !isSunrise;
      const isCurrentOngoing = idx === ongoingIdx && !isSunrise;
      const isMakruh =
        (slot.id === 'sunrise' && activeMakruhId === 'tulu') ||
        (slot.id === 'dhuhr' && activeMakruhId === 'zawal') ||
        (slot.id === 'maghrib' && activeMakruhId === 'ghurub');
      const isPassed = slot.epochMs <= nowMs && !isNextUpcoming && !isCurrentOngoing && !isMakruh;
      return {
        ...slot,
        active: nextPrayerData.rawName === slot.id,
        isNextUpcoming,
        isCurrentOngoing,
        isMakruh,
        isPassed,
      };
    });

    const monthDay = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const weekdayShort = now.toLocaleDateString('en-US', { weekday: 'short' });

    return {
      slots,
      countdownText: activeMakruh ? activeMakruh.countdownText : formatChronometerText(targetMs - nowMs),
      progressPct: activeMakruh ? activeMakruh.progressPct : progressPct,
      isAnyMakruh: Boolean(activeMakruh),
      activeMakruh,
      gregorianShort: `${monthDay} ${weekdayShort}`,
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

  // Update helper (routes to per-instance store when configuring an instance, else global store)
  const updateConfig = useCallback((patch: Partial<WidgetStyleConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      if (activeInstanceId) {
        saveInstanceWidgetStyleConfig(activeInstanceId, previewTab, next);
        saveWidgetInstanceConfig(activeInstanceId, previewTab, JSON.stringify(next)).catch((err) => {
          console.debug('[WidgetSettings] saveWidgetInstanceConfig skipped:', err);
        });
      } else {
        saveWidgetStyleConfig(next);
        syncWidgetStyleToNative(next, {
          ...buildFullPayload(),
          hijriScript: next.hijriScript ?? 'arabic',
        });
      }
      return next;
    });
  }, [activeInstanceId, previewTab, buildFullPayload]);

  // Apply current config to ALL instances of this widget type (Part 2.3)
  const handleApplyToAllType = async () => {
    const targetType = paramWidgetType || previewTab;
    const updatedLocal = applyConfigToAllWidgetInstancesOfType(targetType, config);
    const updatedNative = await applyConfigToWidgetTypeNative(targetType, JSON.stringify(config));
    saveWidgetStyleConfig(config);
    syncWidgetStyleToNative(config, buildFullPayload());
    setRefreshMotionKey((k) => k + 1);
    const label = WIDGET_TYPE_CATALOG.find((w) => w.id === targetType)?.label || targetType;
    const instanceCount = Math.max(updatedLocal, updatedNative, 1);
    toast({
      title: `Applied to all ${label} widgets`,
      description: `Synced style & settings across ${instanceCount} ${instanceCount === 1 ? 'widget instance' : 'widget instances'}.`,
    });
  };

  // Manual Apply & Refresh Button (triggers 220ms cross-fade + 4% scale-in when Fluid Animations ON)
  const handleApply = async () => {
    setNowTick(Date.now());
    setRefreshMotionKey((k) => k + 1);
    if (activeInstanceId) {
      saveInstanceWidgetStyleConfig(activeInstanceId, previewTab, config);
      await saveWidgetInstanceConfig(activeInstanceId, previewTab, JSON.stringify(config));
    } else {
      saveWidgetStyleConfig(config);
    }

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

  // Switch carousel tab with unified cross-fade refresh motion
  const handleSelectPreviewTab = (nextTab: typeof previewTab) => {
    if (nextTab !== previewTab) {
      setPreviewTab(nextTab);
      setRefreshMotionKey((k) => k + 1);
    }
  };

  // Interactive 6-Prayer Strip cell tap handler
  const handleStripCellTap = (slotId: string) => {
    if (slotId === 'sunrise') {
      navigate('/');
      return;
    }
    const validPrayers: PrayerName[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    if (!validPrayers.includes(slotId as PrayerName)) return;
    togglePrayerCheckInFromWidget(slotId as PrayerName);
    setTodayCheckIns(getTodayCheckInMap());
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

  // Resolve Circadian active prayer window & Live Preview styles (via theme tokens for circadian)
  const circadianWindow = useMemo(
    () => resolveCircadianWindow(prayerStripMeta.slots, nowTick),
    [prayerStripMeta.slots, nowTick]
  );

  const isCircadian = config.accentPreset === 'circadian';
  const isMaterialYou = config.accentPreset === 'material_you';
  const materialYouResolved = useMemo(
    () => resolveMaterialYouAccent({ dynamicColorHex: materialYouDynamicHex }),
    [materialYouDynamicHex]
  );
  const basePreset = ACCENT_PRESETS[config.accentPreset] || ACCENT_PRESETS.ivory;
  const activePreset = useMemo(() => {
    if (isCircadian) {
      return {
        id: 'circadian' as const,
        name: `Auto Circadian • ${circadianWindow.windowName}`,
        accentHex: circadianWindow.cssVar,
        textHex: circadianWindow.textCssVar,
        subHex: circadianWindow.subCssVar,
        borderHex: circadianWindow.borderCss,
      };
    }
    if (isMaterialYou) {
      return {
        id: 'material_you' as const,
        name: materialYouResolved.chipLabel,
        accentHex: materialYouResolved.accentHex,
        textHex: basePreset.textHex,
        subHex: basePreset.subHex,
        borderHex: `${materialYouResolved.accentHex}66`,
      };
    }
    return basePreset;
  }, [isCircadian, isMaterialYou, circadianWindow, materialYouResolved, basePreset]);

  // Live W2 preview data (Qibla bearing, Ramadan/Eid countdown, Daily Names at Fajr)
  const qiblaPreviewData = useMemo(() => {
    const bearing = Math.round(calculateQiblaBearing(lat, lon));
    const cardinal = getCardinalDirection(bearing);
    const distKm = Math.round(calculateDistanceToKaabaKm(lat, lon));
    const guidance = `From North: ${bearing}° ${cardinal}`;
    return { bearing, cardinal, distKm, aligned: true, guidance, needleRelDeg: bearing };
  }, [lat, lon]);

  const ramadanPreviewData = useMemo(() => {
    const nowDate = new Date(nowTick);
    const is24h = get24HourTime();
    const fw = getFastingWindows(nowDate, { latitude: lat, longitude: lon }, { is24h, now: nowDate });
    const summary = computeRamadanWidgetSummary(nowDate, {
      hijriOffset,
      suhoorTime: fw.suhoorEndsFormatted,
      iftarTime: fw.iftarFormatted,
    });
    const remainingMs = Math.max(0, fw.nextEventEpochMs - nowTick);
    const totSec = Math.floor(remainingMs / 1000);
    const hrs = Math.floor(totSec / 3600);
    const mins = Math.floor((totSec % 3600) / 60);
    const secs = totSec % 60;
    const countdownHms = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const hijriLabel = config.hijriScript === 'latin' ? hijriPair.hijriLatin : hijriPair.hijriArabic;
    return {
      ...summary,
      suhoorDisplay: stripTimeMeridiem(fw.suhoorEndsFormatted),
      iftarDisplay: stripTimeMeridiem(fw.iftarFormatted),
      isIftarNext: fw.nextEvent === 'iftar',
      countdownHms,
      hijriLabel,
      precautionMinutes: fw.precautionMinutes,
    };
  }, [nowTick, hijriOffset, lat, lon, config.hijriScript, hijriPair.hijriLatin, hijriPair.hijriArabic]);

  const dailyNamePreview = useMemo(() => {
    const fajrEpoch = prayerStripMeta.slots.find((s) => s.id === 'fajr')?.epochMs;
    const localDay = Math.floor((nowTick - new Date().getTimezoneOffset() * 60_000) / 86_400_000);
    const effectiveDay = fajrEpoch && nowTick < fajrEpoch ? localDay - 1 : localDay;
    const idx = (((effectiveDay + previewNameOffset) % NAMES_OF_ALLAH.length) + NAMES_OF_ALLAH.length) % NAMES_OF_ALLAH.length;
    return NAMES_OF_ALLAH[idx];
  }, [nowTick, prayerStripMeta.slots, previewNameOffset]);

  const contrastGuard = useMemo(
    () =>
      evaluateContrastGuard({
        opacity: config.opacity,
        surfaceStyle: config.surfaceStyle,
        themeHex: getActiveThemeHex(),
        textHex: isCircadian ? circadianWindow.textHex : basePreset.textHex,
        subHex: isCircadian ? circadianWindow.subHex : basePreset.subHex,
        accentHex: isCircadian ? circadianWindow.accentHex : basePreset.accentHex,
      }),
    [config.opacity, config.surfaceStyle, isCircadian, circadianWindow, basePreset]
  );

  const scrimRowStyle = useMemo<React.CSSProperties | undefined>(
    () =>
      contrastGuard.active
        ? {
            backgroundColor: contrastGuard.scrimRgba,
            borderRadius: '12px',
            padding: '5px 8px',
          }
        : undefined,
    [contrastGuard.active, contrastGuard.scrimRgba]
  );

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
        {!supportsWidgets ? (
          <Card
            dir={webLocale === 'ur' ? 'rtl' : 'ltr'}
            data-testid="web-widgets-notice"
            className="p-4 rounded-3xl border space-y-3"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0 space-y-1">
                <p className="text-sm font-bold text-[var(--text-primary)] leading-snug break-words">
                  {webCopy.widgetsAndroidOnlyNote}
                </p>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed break-words">
                  {webCopy.widgetsPreviewHint}
                </p>
              </div>
            </div>
            <a
              href={ANDROID_APK_RELEASE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-10 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              style={{
                background: 'var(--accent)',
                color: 'var(--on-accent)',
              }}
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>{webCopy.downloadAndroidApk}</span>
            </a>
          </Card>
        ) : (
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

          {/* 2-Column Grid of All Other Widgets (360px Safe, Full 2-Line Labels, Zero Ellipsis) */}
          <div className="grid grid-cols-2 gap-2 pt-0.5" data-testid="pin-widgets-grid">
            <button
              type="button"
              data-testid="pin-circular-clock"
              onClick={() => handlePinWidget('circular_clock')}
              disabled={pinningType === 'circular_clock'}
              className="rounded-xl font-medium border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 active:scale-95 transition-all flex items-center justify-between gap-1.5 cursor-pointer text-[12px] leading-tight p-2"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <Clock className="w-3.5 h-3.5 text-[var(--accent-text)] flex-shrink-0" />
                <span className="text-left leading-tight break-words">{strings.pinCircularClock.replace(/^\+\s*/, '')}</span>
              </div>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] shrink-0">
                2×2
              </span>
            </button>

            <button
              type="button"
              data-testid="pin-compact-strip"
              onClick={() => handlePinWidget('compact_strip')}
              disabled={pinningType === 'compact_strip'}
              className="rounded-xl font-medium border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 active:scale-95 transition-all flex items-center justify-between gap-1.5 cursor-pointer text-[12px] leading-tight p-2"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <StretchHorizontal className="w-3.5 h-3.5 text-[var(--accent-text)] flex-shrink-0" />
                <span className="text-left leading-tight break-words">{strings.pinCompactStrip.replace(/^\+\s*/, '')}</span>
              </div>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] shrink-0">
                4×1
              </span>
            </button>

            <button
              type="button"
              data-testid="pin-daily-ayah"
              onClick={() => handlePinWidget('daily_ayah')}
              disabled={pinningType === 'daily_ayah'}
              className="rounded-xl font-medium border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 active:scale-95 transition-all flex items-center justify-between gap-1.5 cursor-pointer text-[12px] leading-tight p-2"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <BookOpen className="w-3.5 h-3.5 text-[var(--accent-text)] flex-shrink-0" />
                <span className="text-left leading-tight break-words">{strings.pinDailyAyah.replace(/^\+\s*/, '')}</span>
              </div>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] shrink-0">
                4×2
              </span>
            </button>

            <button
              type="button"
              data-testid="pin-daily-hadith"
              onClick={() => handlePinWidget('daily_hadith')}
              disabled={pinningType === 'daily_hadith'}
              className="rounded-xl font-medium border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 active:scale-95 transition-all flex items-center justify-between gap-1.5 cursor-pointer text-[12px] leading-tight p-2"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <Scroll className="w-3.5 h-3.5 text-[var(--accent-text)] flex-shrink-0" />
                <span className="text-left leading-tight break-words">{strings.pinDailyHadith.replace(/^\+\s*/, '')}</span>
              </div>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] shrink-0">
                4×2
              </span>
            </button>

            <button
              type="button"
              data-testid="pin-quran-progress"
              onClick={() => handlePinWidget('quran_progress')}
              disabled={pinningType === 'quran_progress'}
              className="rounded-xl font-medium border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 active:scale-95 transition-all flex items-center justify-between gap-1.5 cursor-pointer text-[12px] leading-tight p-2"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <TrendingUp className="w-3.5 h-3.5 text-[var(--accent-text)] flex-shrink-0" />
                <span className="text-left leading-tight break-words">{strings.pinQuranProgress.replace(/^\+\s*/, '')}</span>
              </div>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] shrink-0">
                2×2
              </span>
            </button>

            <button
              type="button"
              data-testid="pin-tasbeeh"
              onClick={() => handlePinWidget('tasbeeh')}
              disabled={pinningType === 'tasbeeh'}
              className="rounded-xl font-medium border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 active:scale-95 transition-all flex items-center justify-between gap-1.5 cursor-pointer text-[12px] leading-tight p-2"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <CircleDot className="w-3.5 h-3.5 text-[var(--accent-text)] flex-shrink-0" />
                <span className="text-left leading-tight break-words">{strings.pinTasbeeh.replace(/^\+\s*/, '')}</span>
              </div>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] shrink-0">
                2×2
              </span>
            </button>

            <button
              type="button"
              data-testid="pin-qibla-compass"
              onClick={() => handlePinWidget('qibla_compass')}
              disabled={pinningType === 'qibla_compass'}
              className="rounded-xl font-medium border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 active:scale-95 transition-all flex items-center justify-between gap-1.5 cursor-pointer text-[12px] leading-tight p-2"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <Compass className="w-3.5 h-3.5 text-[var(--accent-text)] flex-shrink-0" />
                <span className="text-left leading-tight break-words">{strings.pinQiblaCompass}</span>
              </div>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] shrink-0">
                4×2
              </span>
            </button>

            <button
              type="button"
              data-testid="pin-ramadan-countdown"
              onClick={() => handlePinWidget('ramadan_countdown')}
              disabled={pinningType === 'ramadan_countdown'}
              className="rounded-xl font-medium border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 active:scale-95 transition-all flex items-center justify-between gap-1.5 cursor-pointer text-[12px] leading-tight p-2"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <Moon className="w-3.5 h-3.5 text-[var(--accent-text)] flex-shrink-0" />
                <span className="text-left leading-tight break-words">{strings.pinRamadanCountdown}</span>
              </div>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] shrink-0">
                4×1
              </span>
            </button>

            <button
              type="button"
              data-testid="pin-daily-names"
              onClick={() => handlePinWidget('daily_names')}
              disabled={pinningType === 'daily_names'}
              className="col-span-2 rounded-xl font-medium border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 active:scale-95 transition-all flex items-center justify-between gap-1.5 cursor-pointer text-[12px] leading-tight p-2"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent-text)] flex-shrink-0" />
                <span className="text-left leading-tight break-words">{strings.pinDailyNames}</span>
              </div>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] shrink-0">
                2×2
              </span>
            </button>
          </div>

          {activeInstanceId && (
            <div
              data-testid="per-instance-banner"
              className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-xs"
            >
              <div className="min-w-0 flex-1">
                <div className="font-bold text-[var(--accent-text)] truncate">
                  Instance #{activeInstanceId} •{' '}
                  {WIDGET_TYPE_CATALOG.find((w) => w.id === (paramWidgetType || previewTab))?.label || previewTab}
                </div>
                <div className="text-[10.5px] text-[var(--text-secondary)]">
                  Edits apply only to this home-screen widget unless synced.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSearchParams({})}
                className="px-2 py-1 rounded-lg text-[10px] font-bold border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] shrink-0 cursor-pointer"
              >
                Global
              </button>
            </div>
          )}

          {/* Clean Tip Note Box */}
          <div className="flex items-start gap-2 p-2.5 rounded-xl bg-[var(--surface)]/70 border border-[var(--border)] text-[11px] text-[var(--text-secondary)] leading-relaxed">
            <Info className="w-4 h-4 text-[var(--accent-text)] flex-shrink-0 mt-0.5" />
            <p className="flex-1">{strings.pinNoteTip}</p>
          </div>
        </Card>
        )}

        {/* ── 3-STYLE LIVE PREVIEW SWITCHER ── */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 px-1">
            <Label className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              {strings.livePreview}
            </Label>
            <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0">
              {contrastGuard.active && (
                <span
                  data-testid="contrast-guard-chip"
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap"
                  style={{
                    borderColor: 'var(--warning)',
                    color: 'var(--warning)',
                    background: 'var(--surface-2)',
                  }}
                >
                  {strings.contrastGuardChip}
                </span>
              )}
              <span
                data-testid="preview-meta-chip"
                className="text-[10px] font-mono px-2 py-0.5 rounded-full border transition-all max-w-full truncate"
                style={{
                  borderColor: activePreset.borderHex,
                  color: activePreset.accentHex,
                  background: 'var(--surface-2)',
                }}
              >
                {config.opacity}% • {activePreset.name} • {surfaceLabel} • {config.fontScale}%
              </span>
            </div>
          </div>

          {/* 10-Widget Compact Wrapping Pill Switcher (Ramadan = 4th tab, zero 360px overflow) */}
          <div
            data-testid="widget-carousel-tabs"
            className="flex flex-wrap items-center gap-1 p-1 rounded-2xl border max-w-full"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            {[
              { id: 'next_prayer', label: strings.previewNextPrayer },
              { id: 'circular_clock', label: strings.previewCircularClock },
              { id: 'compact_strip', label: strings.previewCompactStrip },
              { id: 'ramadan_countdown', label: language === 'ur' ? 'رمضان' : 'Ramadan' },
              { id: 'qibla_compass', label: strings.pinQiblaCompass },
              { id: 'daily_names', label: strings.pinDailyNames },
              { id: 'daily_ayah', label: language === 'ur' ? 'روزانہ آیت' : 'Daily Ayah' },
              { id: 'daily_hadith', label: language === 'ur' ? 'روزانہ حدیث' : 'Daily Hadith' },
              { id: 'quran_progress', label: language === 'ur' ? 'قرآن پیشرفت' : 'Quran' },
              { id: 'tasbeeh', label: language === 'ur' ? 'تسبیح' : 'Tasbeeh' },
            ].map((tab) => {
              const isActive = previewTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`widget-tab-${tab.id}`}
                  onClick={() => handleSelectPreviewTab(tab.id as typeof previewTab)}
                  className="px-2.5 py-1 text-[11px] font-bold rounded-xl transition-all text-center cursor-pointer whitespace-nowrap shrink-0"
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
            data-testid="widget-preview-container"
            className={`relative rounded-3xl overflow-hidden border shadow-2xl ${
              animationEnabled ? 'transition-colors duration-200' : ''
            } ${previewTab === 'compact_strip' ? 'p-2.5 sm:p-4' : 'p-4 sm:p-5'}`}
            style={{
              backgroundColor: previewSurfaceBg,
              borderColor: config.surfaceStyle === 'frosted' ? 'rgba(255, 255, 255, 0.22)' : activePreset.borderHex,
              boxShadow: config.surfaceStyle === 'frosted'
                ? 'inset 0 1px 1px rgba(255, 255, 255, 0.25), 0 12px 36px rgba(0, 0, 0, 0.5)'
                : `0 12px 36px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, ${config.opacity * 0.0015})`,
            }}
          >
            <div
              key={`${previewTab}-${refreshMotionKey}`}
              data-testid="widget-preview-stage"
              data-refresh-motion={animationEnabled ? 'crossfade-220ms' : 'instant'}
              data-motion-key={refreshMotionKey}
              className={animationEnabled ? 'widget-crossfade-enter' : undefined}
            >
            {/* ══════ PREVIEW 1: NEXT PRAYER FLAGSHIP CARD (4x2) ══════ */}
            {previewTab === 'next_prayer' && (() => {
              const makruh = prayerStripMeta.activeMakruh;
              const heroAccent = makruh ? '#EF4444' : activePreset.accentHex;
              const heroEnds = makruh ? makruh.endFormatted : nextPrayerData.qazaEnd;
              return (
              <div data-testid="widget-card-4x2" className="space-y-2.5">
                {/* Top row: سِراج + City Pill | Hijri + Gregorian */}
                <div className="flex items-center justify-between gap-2" style={scrimRowStyle}>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 border"
                      style={{ backgroundColor: widgetSeal.backdropColor, borderColor: widgetSeal.accentColor }}
                      data-widget-seal-edition={logoEdition}
                    >
                      <NoorDynamicLogo edition={logoEdition} customSize={12} variant="compact" animated={false} />
                    </span>
                    <span
                      className="font-arabic font-bold text-sm leading-none shrink-0"
                      style={{ color: heroAccent }}
                    >
                      سِراج
                    </span>
                    {config.showCity && (
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full border truncate max-w-[100px]"
                        style={{
                          backgroundColor: 'rgba(255, 255, 255, 0.08)',
                          borderColor: activePreset.borderHex,
                          color: activePreset.textHex,
                        }}
                      >
                        {displayCity.split(',')[0]}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 min-w-0">
                    <span
                      dir={(config.hijriScript ?? 'arabic') === 'arabic' ? 'rtl' : 'ltr'}
                      className={`text-[10px] font-bold truncate max-w-[120px] ${
                        (config.hijriScript ?? 'arabic') === 'arabic' ? 'font-arabic' : ''
                      }`}
                      style={{ color: heroAccent }}
                    >
                      {formattedHijriDate}
                    </span>
                    <span
                      data-testid="next-prayer-gregorian-line"
                      className="text-[9.5px] font-medium whitespace-nowrap"
                      style={{ color: makruh ? heroAccent : activePreset.subHex }}
                    >
                      {prayerStripMeta.gregorianShort}
                    </span>
                  </div>
                </div>

                {/* Middle Hero Section */}
                <div className="flex items-center justify-between gap-3 py-0.5" style={scrimRowStyle}>
                  <div className="min-w-0">
                    <div
                      data-testid="widget-status-label"
                      className="text-[9px] font-bold tracking-widest uppercase mb-0.5 whitespace-nowrap"
                      style={{ color: makruh ? '#FCA5A5' : activePreset.accentHex }}
                    >
                      {makruh ? makruh.label : strings.nextPrayerLabel}
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span
                        className="font-bold tracking-tight"
                        style={{
                          color: activePreset.textHex,
                          fontSize: `${1.5 * (config.fontScale / 100)}rem`,
                          lineHeight: 1.1,
                        }}
                      >
                        {nextPrayerData.name}
                      </span>
                      <span
                        className="text-sm font-bold font-mono tabular-nums"
                        style={{ color: activePreset.subHex }}
                      >
                        {nextPrayerData.timeStr}
                      </span>
                    </div>
                    {(makruh || config.showQazaEndTime) && (
                      <div
                        data-testid="widget-ends-line"
                        className="text-[10px] font-semibold opacity-95 tabular-nums mt-0.5"
                        style={{ color: makruh ? '#EF4444' : activePreset.subHex }}
                      >
                        Ends {heroEnds}
                      </div>
                    )}
                  </div>

                  {/* Right: Live Chronometer Pill + Current Clock */}
                  <div className="text-right flex-shrink-0 flex flex-col items-end">
                    {config.showCountdown && (
                      <span
                        data-testid="widget-status-countdown"
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border tabular-nums shrink-0"
                        style={{
                          backgroundColor: makruh ? 'rgba(239, 68, 68, 0.16)' : 'rgba(255, 255, 255, 0.10)',
                          borderColor: makruh ? 'rgba(239, 68, 68, 0.45)' : activePreset.borderHex,
                          color: heroAccent,
                        }}
                      >
                        {prayerStripMeta.countdownText}
                      </span>
                    )}
                    <div
                      className="text-lg font-bold font-mono tabular-nums mt-1 leading-none"
                      style={{ color: activePreset.textHex }}
                    >
                      {liveClockTime}
                    </div>
                  </div>
                </div>

                {/* Bottom 6-Prayer Mini Strip + Progress Bar */}
                {config.showFullStrip && (
                  <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'rgba(255, 255, 255, 0.14)', ...(scrimRowStyle || {}) }}>
                    <div className="grid grid-cols-6 gap-1 text-center">
                      {prayerStripMeta.slots.map((slot) => {
                        const ongoingSwatch = isCircadian
                          ? { pillBg: circadianWindow.cssVar, ink: circadianWindow.ongoingPillInk }
                          : (ONGOING_ACCENT_SWATCH_MAP[config.accentPreset] || ONGOING_ACCENT_SWATCH_MAP.ivory);
                        const isChecked = slot.id !== 'sunrise' && Boolean(todayCheckIns[slot.id as PrayerName]);
                        let pillBg = 'transparent';
                        let nameCol = 'rgba(255,255,255,0.85)';
                        let timeCol = '#FFFFFF';
                        if (slot.isCurrentOngoing) {
                          pillBg = ongoingSwatch.pillBg;
                          nameCol = ongoingSwatch.ink;
                          timeCol = ongoingSwatch.ink;
                        } else if (slot.isNextUpcoming) {
                          pillBg = '#F8FAFC';
                          nameCol = '#0B0E14';
                          timeCol = '#0B0E14';
                        } else if (slot.id === 'sunrise') {
                          pillBg = 'rgba(245, 158, 11, 0.12)';
                          nameCol = '#FDE68A';
                        }
                        return (
                          <div key={slot.id} className="relative py-1 rounded-lg" style={{ backgroundColor: pillBg }}>
                            {isChecked && (
                              <span
                                className="absolute top-0.5 right-0.5 text-[7px] font-bold leading-none"
                                style={{ color: slot.isCurrentOngoing || slot.isNextUpcoming ? nameCol : 'var(--success)' }}
                              >
                                ✓
                              </span>
                            )}
                            <div className="text-[8px] font-bold truncate" style={{ color: nameCol }}>
                              {slot.titleCase}
                            </div>
                            <div className="text-[9.5px] font-mono font-bold tabular-nums" style={{ color: timeCol }}>
                              {slot.time.replace(/\s*(?:AM|PM|am|pm)/i, '').trim()}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="w-full h-[2.5px] rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(255, 255, 255, 0.12)' }}>
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${prayerStripMeta.progressPct}%`, backgroundColor: heroAccent }}
                      />
                    </div>
                  </div>
                )}
              </div>
              );
            })()}

            {/* ══════ PREVIEW 2: 60-TICK LUXURY CIRCULAR CLOCK (2x2 / 3x3) ══════ */}
            {previewTab === 'circular_clock' && (() => {
              const shortCity = displayCity.split(',')[0].trim() || 'Chhāpi';
              const shortNextTime = nextPrayerData.timeStr.replace(/\s*(?:AM|PM|am|pm)/i, '').trim();
              const arcCircumference = 2 * Math.PI * 79;
              const arcOffset = arcCircumference * (1 - (prayerStripMeta.progressPct / 100));
              const makruh = prayerStripMeta.activeMakruh;
              const dialAccent = makruh ? '#EF4444' : activePreset.accentHex;
              const is2x2 = circularSize === '2x2';
              const stackChip = Boolean(makruh && is2x2);

              return (
                <div className="flex flex-col items-center justify-center py-2 space-y-2">
                  {/* Size selector pill for 2x2 vs 3x3 */}
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-full border" style={{ borderColor: activePreset.borderHex, backgroundColor: 'rgba(255,255,255,0.06)' }}>
                    {(['2x2', '3x3'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        data-testid={`circular-size-${sz}`}
                        onClick={() => setCircularSize(sz)}
                        className="px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-colors"
                        style={{
                          backgroundColor: circularSize === sz ? activePreset.accentHex : 'transparent',
                          color: circularSize === sz ? '#0B0E14' : activePreset.subHex,
                        }}
                      >
                        {sz.replace('x', '×')}
                      </button>
                    ))}
                  </div>

                  <div
                    data-testid={`widget-card-${circularSize}`}
                    className={`relative flex items-center justify-center select-none transition-all ${
                      is2x2 ? 'w-48 h-48' : 'w-64 h-64'
                    }`}
                  >
                    {/* 60-Tick Watch Face & SweepGradient Progress Arc SVG */}
                    <svg viewBox="0 0 180 180" className="absolute inset-0 w-full h-full">
                      <defs>
                        <linearGradient id="sirajDialGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor={dialAccent} stopOpacity="0.65" />
                          <stop offset="100%" stopColor={dialAccent} stopOpacity="1" />
                        </linearGradient>
                      </defs>
                      <circle cx="90" cy="90" r="85" fill={previewSurfaceBg} stroke={dialAccent} strokeOpacity="0.35" strokeWidth="1.5" />
                      <circle cx="90" cy="90" r="74" fill="none" stroke="#FFFFFF" strokeOpacity="0.12" strokeWidth="0.75" />
                      {Array.from({ length: 60 }, (_, i) => {
                        const isMajor = i % 5 === 0;
                        const angle = ((i * 6) - 90) * (Math.PI / 180);
                        const rOuter = 82;
                        const rInner = isMajor ? 77 : 79.5;
                        return (
                          <line
                            key={i}
                            x1={90 + rInner * Math.cos(angle)}
                            y1={90 + rInner * Math.sin(angle)}
                            x2={90 + rOuter * Math.cos(angle)}
                            y2={90 + rOuter * Math.sin(angle)}
                            stroke={isMajor ? dialAccent : '#FFFFFF'}
                            strokeOpacity={isMajor ? 0.85 : 0.3}
                            strokeWidth={isMajor ? 1.5 : 0.8}
                            strokeLinecap="round"
                          />
                        );
                      })}
                      <circle cx="90" cy="90" r="79" fill="none" stroke={dialAccent} strokeOpacity="0.18" strokeWidth="4" />
                      <circle
                        cx="90"
                        cy="90"
                        r="79"
                        fill="none"
                        stroke="url(#sirajDialGrad)"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        strokeDasharray={arcCircumference}
                        strokeDashoffset={arcOffset}
                        transform="rotate(-90 90 90)"
                      />
                    </svg>

                    {/* Center Content Inside Circular Bezel (zero detached ↻ box) */}
                    <div
                      className={`relative z-10 flex flex-col items-center justify-center text-center ${
                        is2x2 ? 'px-4 py-1.5' : 'px-6 py-2'
                      }`}
                      style={
                        contrastGuard.active
                          ? { backgroundColor: contrastGuard.scrimRgba, borderRadius: '9999px' }
                          : undefined
                      }
                    >
                      <span
                        dir={(config.hijriScript ?? 'arabic') === 'arabic' ? 'rtl' : 'ltr'}
                        className={`${is2x2 ? 'text-[9px]' : 'text-[11px]'} font-bold tracking-tight truncate max-w-[130px] ${
                          (config.hijriScript ?? 'arabic') === 'arabic' ? 'font-arabic' : ''
                        }`}
                        style={{ color: dialAccent }}
                      >
                        {formattedHijriDate}
                      </span>

                      <span
                        data-testid="circular-date-city-line"
                        className={`${is2x2 ? 'text-[8px]' : 'text-[10px]'} font-medium truncate max-w-[135px] mt-0.5`}
                        style={{ color: makruh ? dialAccent : activePreset.subHex }}
                      >
                        {prayerStripMeta.gregorianShort}{config.showCity ? ` · ${shortCity}` : ''}
                      </span>

                      <div
                        data-testid="circular-clock-time"
                        className="font-extrabold font-mono tracking-tight tabular-nums leading-none my-1"
                        style={{
                          color: makruh ? '#FFFFFF' : activePreset.textHex,
                          fontSize: `${(stackChip ? 1.65 : is2x2 ? 1.95 : 2.5) * (config.fontScale / 100)}rem`,
                        }}
                      >
                        {liveClockTime}
                      </div>

                      <div
                        data-testid="widget-status-chip"
                        className={`border flex items-center justify-center ${
                          stackChip
                            ? 'flex-col gap-0.5 px-2.5 py-1 rounded-xl'
                            : 'flex-row gap-1.5 px-2.5 py-0.5 rounded-full'
                        }`}
                        style={{
                          backgroundColor: makruh ? 'rgba(239, 68, 68, 0.16)' : 'rgba(255, 255, 255, 0.10)',
                          borderColor: makruh ? 'rgba(239, 68, 68, 0.48)' : activePreset.borderHex,
                          color: makruh ? '#FCA5A5' : activePreset.textHex,
                        }}
                      >
                        <span
                          data-testid="widget-status-label"
                          className={`${is2x2 ? 'text-[8.5px]' : 'text-[10px]'} font-bold leading-none whitespace-nowrap`}
                        >
                          {makruh ? makruh.label : `${nextPrayerData.name} ${shortNextTime}`}
                        </span>
                        {config.showCountdown && (
                          <span
                            data-testid="widget-status-countdown"
                            className={`${is2x2 ? 'text-[9px]' : 'text-[10px]'} font-bold tabular-nums leading-none shrink-0 whitespace-nowrap`}
                            style={{ color: dialAccent }}
                          >
                            {prayerStripMeta.countdownText}
                          </span>
                        )}
                      </div>

                      {(makruh || config.showQazaEndTime) && (
                        <span
                          data-testid="widget-ends-line"
                          className={`${is2x2 ? 'text-[8px]' : 'text-[9.5px]'} font-semibold mt-1 tabular-nums whitespace-nowrap`}
                          style={{ color: makruh ? '#EF4444' : activePreset.subHex }}
                        >
                          Ends {makruh ? makruh.endFormatted : nextPrayerData.qazaEnd}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-[11px] font-medium text-center" style={{ color: activePreset.subHex }}>
                    {is2x2 ? '2×2' : '3×3'} Luxury 60-Tick Watch Face • Autonomous Sync
                  </div>
                </div>
              );
            })()}

            {/* ══════ PREVIEW 3: FLAGSHIP 6-PRAYER STRIP (4x1 / 4x2) ══════ */}
            {previewTab === 'compact_strip' && (() => {
              const ongoingSwatch = isCircadian
                ? { pillBg: circadianWindow.cssVar, ink: circadianWindow.ongoingPillInk }
                : (ONGOING_ACCENT_SWATCH_MAP[config.accentPreset] || ONGOING_ACCENT_SWATCH_MAP.ivory);
              const isArabicScript = (config.hijriScript ?? 'arabic') === 'arabic';
              const shortCity = displayCity.split(',')[0].trim() || 'Chhāpi';
              const makruh = prayerStripMeta.activeMakruh;
              const stripAccent = makruh ? '#EF4444' : activePreset.accentHex;
              const isTallStrip = stripSize === '4x2';

              return (
                <div className="space-y-2 py-0.5">
                  {/* Size selector pill for 4x1 vs 4x2 */}
                  <div className="flex justify-center">
                    <div className="inline-flex items-center gap-1 p-0.5 rounded-full border" style={{ borderColor: activePreset.borderHex, backgroundColor: 'rgba(255,255,255,0.06)' }}>
                      {(['4x1', '4x2'] as const).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          data-testid={`strip-size-${sz}`}
                          onClick={() => setStripSize(sz)}
                          className="px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-colors"
                          style={{
                            backgroundColor: stripSize === sz ? activePreset.accentHex : 'transparent',
                            color: stripSize === sz ? '#0B0E14' : activePreset.subHex,
                          }}
                        >
                          {sz.replace('x', '×')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div
                    data-testid={`widget-card-${stripSize}`}
                    className={`rounded-[18px] px-2.5 border transition-all ${isTallStrip ? 'py-3' : 'py-2'}`}
                    style={{
                      backgroundColor: previewSurfaceBg,
                      borderColor: makruh ? 'rgba(239, 68, 68, 0.45)' : activePreset.borderHex,
                    }}
                  >
                    {/* Strictly Single-Line 3-Zone Header Bar (Zero Hijri truncation!) */}
                    <div className="flex items-center justify-between gap-1.5 min-w-0" style={scrimRowStyle}>
                      {/* Left: Active Makruh Status Label or Concise Date */}
                      <div className="flex flex-col items-start shrink-0">
                        <span
                          data-testid="widget-status-label"
                          className={`${makruh ? 'text-[9px]' : 'text-[10.5px]'} font-bold leading-none whitespace-nowrap`}
                          style={{ color: makruh ? '#FCA5A5' : '#FFFFFF' }}
                        >
                          {makruh ? makruh.label : prayerStripMeta.gregorianShort}
                        </span>
                        {isTallStrip && (
                          <span
                            data-testid={makruh ? 'widget-ends-line' : undefined}
                            className="text-[9px] font-semibold leading-none mt-1 whitespace-nowrap"
                            style={{ color: makruh ? '#EF4444' : 'rgba(255, 255, 255, 0.72)' }}
                          >
                            {makruh ? `Ends ${makruh.endFormatted}` : shortCity}
                          </span>
                        )}
                      </div>

                      {/* Center: Live Ticking Chronometer Pill */}
                      {config.showCountdown && (
                        <span
                          data-testid="widget-status-countdown"
                          className="text-[10.5px] font-bold tabular-nums px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 leading-none"
                          dir="ltr"
                          style={{
                            backgroundColor: makruh ? 'rgba(239, 68, 68, 0.18)' : 'rgba(255, 255, 255, 0.12)',
                            color: stripAccent,
                          }}
                        >
                          {prayerStripMeta.countdownText}
                        </span>
                      )}

                      {/* Right: Full Synced Hijri Date + Compact ↻ */}
                      <div className="min-w-0 flex-1 flex items-center justify-end gap-1">
                        <span
                          className={`${makruh ? 'text-[9px]' : 'text-[10px]'} font-medium whitespace-nowrap leading-none ${
                            isArabicScript ? 'font-arabic' : ''
                          }`}
                          dir={isArabicScript ? 'rtl' : 'ltr'}
                          style={{ color: '#F5F2EB' }}
                        >
                          {formattedHijriDate}
                        </span>
                        <button
                          type="button"
                          onClick={handleApply}
                          className="w-5 h-5 rounded-md flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                          style={{ color: 'rgba(255, 255, 255, 0.70)' }}
                          aria-label="Refresh home widgets"
                        >
                          <RotateCw className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Architectural 1px Hairline Divider */}
                    <div
                      className="w-full h-[1px] my-1.5"
                      style={{ backgroundColor: 'rgba(255, 255, 255, 0.14)' }}
                    />

                    {/* Spacious 6-Column Interactive Prayer Strip (tap prayer -> check-in; tap Sunrise -> Home) */}
                    <div className="grid grid-cols-6 gap-1 text-center" style={scrimRowStyle}>
                      {prayerStripMeta.slots.map((slot) => {
                        const isSunrise = slot.id === 'sunrise';
                        const isNextUpcoming = slot.isNextUpcoming;
                        const isCurrentOngoing = slot.isCurrentOngoing;
                        const isPassed = slot.isPassed;
                        const isChecked = !isSunrise && Boolean(todayCheckIns[slot.id as PrayerName]);

                        let pillBg = 'transparent';
                        let pillBorder = 'transparent';
                        let nameCol = 'rgba(255, 255, 255, 0.95)';
                        let timeCol = '#FFFFFF';
                        let checkCol = 'var(--success)';

                        if (isSunrise) {
                          pillBg = 'rgba(245, 158, 11, 0.10)';
                          pillBorder = 'rgba(245, 158, 11, 0.30)';
                          nameCol = '#FDE68A';
                          timeCol = '#FFFFFF';
                        } else if (isNextUpcoming) {
                          pillBg = '#F8FAFC';
                          nameCol = '#0B0E14';
                          timeCol = '#0B0E14';
                          checkCol = '#047857';
                        } else if (isCurrentOngoing) {
                          pillBg = ongoingSwatch.pillBg;
                          nameCol = ongoingSwatch.ink;
                          timeCol = ongoingSwatch.ink;
                          checkCol = ongoingSwatch.ink;
                        } else if (isChecked) {
                          const cHex = activePreset.accentHex || '#E6C255';
                          const clean = cHex.replace('#', '');
                          const r = parseInt(clean.slice(0, 2), 16) || 230;
                          const g = parseInt(clean.slice(2, 4), 16) || 194;
                          const b = parseInt(clean.slice(4, 6), 16) || 85;
                          pillBg = `rgba(${r}, ${g}, ${b}, 0.22)`;
                          pillBorder = `rgba(${r}, ${g}, ${b}, 0.58)`;
                          nameCol = '#FFFFFF';
                          timeCol = '#FFFFFF';
                          checkCol = cHex;
                        } else if (isPassed) {
                          nameCol = 'rgba(255, 255, 255, 0.68)';
                          timeCol = 'rgba(255, 255, 255, 0.68)';
                        }

                        return (
                          <button
                            key={slot.id}
                            type="button"
                            data-testid={`strip-cell-${slot.id}`}
                            data-checked={isChecked ? 'true' : 'false'}
                            onClick={() => handleStripCellTap(slot.id)}
                            aria-label={isSunrise ? 'Sunrise — open Home' : `Toggle ${slot.titleCase} check-in`}
                            className="relative min-w-0 flex flex-col items-center justify-center rounded-lg py-1.5 px-0.5 transition-all cursor-pointer active:scale-95"
                            style={{
                              backgroundColor: pillBg,
                              border: pillBorder !== 'transparent' ? `1px solid ${pillBorder}` : 'none',
                            }}
                          >
                            {isChecked && (
                              <span
                                data-testid={`strip-check-${slot.id}`}
                                className="absolute top-0.5 right-0.5 text-[7.5px] font-bold leading-none"
                                style={{ color: checkCol }}
                              >
                                ✓
                              </span>
                            )}
                            <span
                              className="text-[9px] font-medium leading-none truncate max-w-full"
                              style={{ color: nameCol }}
                            >
                              {slot.titleCase}
                            </span>
                            <span
                              className="text-[11px] font-bold tabular-nums leading-tight mt-1 whitespace-nowrap"
                              dir="ltr"
                              style={{ color: timeCol }}
                            >
                              {slot.time.replace(/\s*(?:AM|PM|am|pm)/i, '').trim()}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Ultra-Thin 2.5px Bottom Prayer Progress Bar */}
                    <div
                      className="w-full h-[2.5px] rounded-full overflow-hidden mt-1.5"
                      style={{ backgroundColor: 'rgba(255, 255, 255, 0.12)' }}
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
                    4×1 / 4×2 6-Prayer Strip • Tap prayer to check in • Sunrise opens Home
                  </div>
                </div>
              );
            })()}

            {/* ══════ PREVIEW 4: DAILY AYAH (4x2) ══════ */}
            {previewTab === 'daily_ayah' && (
              <div className="relative pl-3.5 space-y-2.5" style={scrimRowStyle}>
                <div
                  className="absolute left-0 top-1 bottom-1 w-[3px] rounded-full"
                  style={{ backgroundColor: activePreset.accentHex }}
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 border"
                      style={{ backgroundColor: widgetSeal.backdropColor, borderColor: widgetSeal.accentColor }}
                      data-widget-seal-edition={logoEdition}
                    >
                      <NoorDynamicLogo edition={logoEdition} customSize={12} variant="compact" animated={false} />
                    </span>
                    <span className="font-arabic font-bold text-sm" style={{ color: activePreset.accentHex }}>
                      سِراج
                    </span>
                    <span className="text-[9.5px] font-bold tracking-widest uppercase" style={{ color: activePreset.subHex }}>
                      {language === 'ur' ? 'آیتِ روز' : 'DAILY AYAH'}
                    </span>
                  </div>
                  <span
                    className="text-[10px] font-bold px-2.5 py-0.5 rounded-full border"
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.08)',
                      borderColor: activePreset.borderHex,
                      color: activePreset.accentHex,
                    }}
                  >
                    Al-Baqarah 2:286
                  </span>
                </div>
                <p
                  dir="rtl"
                  className="font-arabic text-right leading-relaxed font-semibold"
                  style={{
                    color: activePreset.textHex,
                    fontSize: `${1.125 * (config.fontScale / 100)}rem`,
                  }}
                >
                  لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا
                </p>
                <div className="h-[1px] w-full" style={{ backgroundColor: 'rgba(255,255,255,0.14)' }} />
                <p
                  dir={language === 'ur' ? 'rtl' : 'ltr'}
                  className="text-xs leading-relaxed line-clamp-3"
                  style={{ color: activePreset.subHex }}
                >
                  {language === 'ur'
                    ? 'اللہ کسی جان پر اس کی طاقت سے زیادہ بوجھ نہیں ڈالتا۔'
                    : 'Allah does not burden a soul beyond that it can bear.'}
                </p>
              </div>
            )}

            {/* ══════ PREVIEW 5: DAILY HADITH (4x2) ══════ */}
            {previewTab === 'daily_hadith' && (
              <div className="relative pl-3.5 space-y-2.5" style={scrimRowStyle}>
                <div
                  className="absolute left-0 top-1 bottom-1 w-[3px] rounded-full"
                  style={{ backgroundColor: activePreset.accentHex }}
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 border"
                      style={{ backgroundColor: widgetSeal.backdropColor, borderColor: widgetSeal.accentColor }}
                      data-widget-seal-edition={logoEdition}
                    >
                      <NoorDynamicLogo edition={logoEdition} customSize={12} variant="compact" animated={false} />
                    </span>
                    <span className="text-[10px] font-bold tracking-widest uppercase truncate" style={{ color: activePreset.accentHex }}>
                      سِراج • {language === 'ur' ? 'حدیثِ روز' : 'DAILY HADITH'}
                    </span>
                  </div>
                  <span
                    className="text-[10px] font-bold px-2.5 py-0.5 rounded-full border"
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.08)',
                      borderColor: activePreset.borderHex,
                      color: activePreset.accentHex,
                    }}
                  >
                    Sahih al-Bukhari 1
                  </span>
                </div>
                <p
                  dir="rtl"
                  className="font-arabic text-right leading-relaxed font-semibold"
                  style={{
                    color: activePreset.textHex,
                    fontSize: `${1.05 * (config.fontScale / 100)}rem`,
                  }}
                >
                  إِنَّمَا الْأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى
                </p>
                <div className="h-[1px] w-full" style={{ backgroundColor: 'rgba(255,255,255,0.14)' }} />
                <p
                  dir={language === 'ur' ? 'rtl' : 'ltr'}
                  className="text-xs leading-relaxed line-clamp-3"
                  style={{ color: activePreset.subHex }}
                >
                  {language === 'ur'
                    ? 'اعمال کا دارومدار نیتوں پر ہے اور ہر شخص کو وہی ملے گا جس کی اس نے نیت کی۔'
                    : 'Actions are judged by intentions, and every person shall have what they intended.'}
                </p>
                <div className="text-[10px] font-semibold" style={{ color: activePreset.accentHex }}>
                  — {language === 'ur' ? 'حضرت عمر بن خطابؓ' : 'Umar ibn al-Khattab (RA)'}
                </div>
              </div>
            )}

            {/* ══════ PREVIEW 6: QURAN PROGRESS (2x2) ══════ */}
            {previewTab === 'quran_progress' && (
              <div className="flex items-center justify-between gap-4 py-1" style={scrimRowStyle}>
                <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
                  <svg viewBox="0 0 80 80" className="w-full h-full">
                    <circle cx="40" cy="40" r="33" fill="none" stroke={activePreset.accentHex} strokeOpacity="0.2" strokeWidth="6" />
                    <circle
                      cx="40"
                      cy="40"
                      r="33"
                      fill="none"
                      stroke={activePreset.accentHex}
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 33}
                      strokeDashoffset={2 * Math.PI * 33 * (1 - 0.34)}
                      transform="rotate(-90 40 40)"
                    />
                  </svg>
                  <span className="absolute text-sm font-extrabold font-mono tabular-nums" style={{ color: activePreset.accentHex }}>
                    34%
                  </span>
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 border"
                        style={{ backgroundColor: widgetSeal.backdropColor, borderColor: widgetSeal.accentColor }}
                        data-widget-seal-edition={logoEdition}
                      >
                        <NoorDynamicLogo edition={logoEdition} customSize={12} variant="compact" animated={false} />
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider truncate" style={{ color: activePreset.subHex }}>
                        سِراج · {language === 'ur' ? 'قرآن پیشرفت' : 'QURAN TRACKER'}
                      </span>
                    </div>
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full border"
                      style={{ borderColor: activePreset.borderHex, color: activePreset.accentHex }}
                    >
                      🔥 5d
                    </span>
                  </div>
                  <div className="text-sm font-bold truncate" style={{ color: activePreset.textHex }}>
                    Al-Baqarah 2:255
                  </div>
                  <div className="text-[11px] font-medium" style={{ color: activePreset.subHex }}>
                    Juz 3 · 205 / 604 pages
                  </div>
                </div>
              </div>
            )}

            {/* ══════ PREVIEW 7: INTERACTIVE TASBEEH (2x2) ══════ */}
            {previewTab === 'tasbeeh' && (
              <div className="relative flex flex-col items-center justify-center py-1.5 space-y-1.5 select-none" style={scrimRowStyle}>
                {/* Top Arabic Dhikr chip cleanly above ring */}
                <span
                  className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full border font-arabic"
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.08)',
                    borderColor: activePreset.borderHex,
                    color: activePreset.accentHex,
                  }}
                >
                  سُبْحَانَ اللهِ
                </span>

                {/* Dedicated circular ring wrapping ONLY counter + / 33 + +1 */}
                <div className="relative w-28 h-28 flex flex-col items-center justify-center">
                  <svg viewBox="0 0 120 120" className="absolute inset-0 w-full h-full">
                    <circle cx="60" cy="60" r="52" fill="none" stroke={activePreset.accentHex} strokeOpacity="0.2" strokeWidth="6" />
                    <circle
                      cx="60"
                      cy="60"
                      r="52"
                      fill="none"
                      stroke={activePreset.accentHex}
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 52}
                      strokeDashoffset={2 * Math.PI * 52 * (1 - (tasbeehPreviewCount % 33) / 33)}
                      transform="rotate(-90 60 60)"
                    />
                  </svg>
                  <div className="relative z-10 text-2xl font-extrabold font-mono tabular-nums leading-none" style={{ color: activePreset.textHex }}>
                    {tasbeehPreviewCount}
                  </div>
                  <div className="relative z-10 text-[9px] font-semibold mt-0.5" style={{ color: activePreset.subHex }}>
                    / 33
                  </div>
                  <button
                    type="button"
                    onClick={() => setTasbeehPreviewCount((c) => (c + 1 >= 33 ? 0 : c + 1))}
                    className="relative z-10 mt-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border active:scale-95 transition-transform cursor-pointer"
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.10)',
                      borderColor: activePreset.borderHex,
                      color: activePreset.accentHex,
                    }}
                  >
                    +1
                  </button>
                </div>

                {/* Total today cleanly below ring */}
                <div className="text-[10px] font-medium" style={{ color: activePreset.subHex }}>
                  Total: {tasbeehPreviewCount}
                </div>

                <button
                  type="button"
                  onClick={() => setTasbeehPreviewCount(0)}
                  className="absolute left-1 bottom-1 z-10 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold opacity-75 hover:opacity-100 cursor-pointer"
                  style={{ color: activePreset.subHex }}
                  aria-label="Reset tasbeeh preview"
                >
                  ↺
                </button>
                <div className="text-[11px] font-medium text-center" style={{ color: activePreset.subHex }}>
                  2×2 Interactive Tasbeeh • Tap +1 to Count on Home Screen
                </div>
              </div>
            )}

            {/* ══════ PREVIEW 8: QIBLA COMPASS (4x2) ══════ */}
            {previewTab === 'qibla_compass' && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-3" style={scrimRowStyle}>
                  <button
                    type="button"
                    data-testid="qibla-preview-card"
                    onClick={() => navigate('/qibla')}
                    className="relative w-24 h-24 shrink-0 cursor-pointer flex items-center justify-center"
                    aria-label="Open Qibla Compass"
                  >
                    <svg viewBox="0 0 120 120" className="w-full h-full">
                      <circle
                        cx="60"
                        cy="60"
                        r="48"
                        fill="rgba(255,255,255,0.03)"
                        stroke={activePreset.accentHex}
                        strokeOpacity={qiblaPreviewData.aligned ? 0.95 : 0.45}
                        strokeWidth={qiblaPreviewData.aligned ? 3.5 : 2}
                      />
                      <circle cx="60" cy="10" r="3" fill={qiblaPreviewData.aligned ? '#34D399' : '#FFFFFF'} />
                      <g transform={`rotate(${qiblaPreviewData.needleRelDeg} 60 60)`}>
                        <line x1="60" y1="60" x2="60" y2="20" stroke={activePreset.accentHex} strokeWidth="4" strokeLinecap="round" />
                        <circle cx="60" cy="20" r="4.5" fill={qiblaPreviewData.aligned ? '#FFD700' : '#FFFFFF'} />
                        <line x1="60" y1="60" x2="60" y2="82" stroke="rgba(203,213,225,0.45)" strokeWidth="2.5" strokeLinecap="round" />
                      </g>
                      <circle cx="60" cy="60" r="4" fill="#FFFFFF" />
                    </svg>
                  </button>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: activePreset.accentHex }}>
                        QIBLA COMPASS • 4×2
                      </span>
                      <span className="text-[10px] font-mono" style={{ color: activePreset.subHex }}>
                        30s sync
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-extrabold font-mono tabular-nums leading-none" style={{ color: activePreset.textHex }}>
                        {qiblaPreviewData.bearing}°
                      </span>
                      <span className="text-xs font-bold" style={{ color: activePreset.subHex }}>
                        {qiblaPreviewData.cardinal} • {qiblaPreviewData.distKm} km
                      </span>
                    </div>
                    <div className="flex items-center flex-wrap gap-1.5">
                      <span
                        data-testid="qibla-guidance-pill"
                        className="text-[11px] font-bold px-2.5 py-0.5 rounded-full border"
                        style={{
                          backgroundColor: activePreset.accentHex,
                          color: '#0B0E14',
                          borderColor: activePreset.accentHex,
                        }}
                      >
                        {qiblaPreviewData.guidance}
                      </span>
                      <span className="text-[10px] font-medium" style={{ color: activePreset.subHex }}>
                        Tap for live compass
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ══════ PREVIEW 9: RAMADAN COUNTDOWN (4x1 KASHKOL 3-COLUMN PILL CARD) ══════ */}
            {previewTab === 'ramadan_countdown' && (() => {
              const previewIsInRamadan =
                ramadanPreviewPhase === 'in'
                  ? true
                  : ramadanPreviewPhase === 'pre'
                    ? false
                    : ramadanPreviewData.isRamadan;
              const previewDayNum = ramadanPreviewData.isRamadan
                ? ramadanPreviewData.ramadanDay
                : 12;
              const statusMicro = previewIsInRamadan
                ? `Ramadan · Day ${previewDayNum}/30`
                : `Ramadan · ${ramadanPreviewData.daysUntilRamadan}d`;
              const shortCity = displayCity.split(',')[0].trim();

              // Relative contrast ink for highlighted pill (supports circadian concrete hex, Material You & all swatches)
              const concreteAccentHex = isCircadian ? circadianWindow.accentHex : activePreset.accentHex;
              const activePillInk = (() => {
                const hex = concreteAccentHex;
                if (!hex.startsWith('#') || (hex.length !== 7 && hex.length !== 4)) return '#0B0E14';
                const full = hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex;
                const r = parseInt(full.slice(1, 3), 16) / 255;
                const g = parseInt(full.slice(3, 5), 16) / 255;
                const b = parseInt(full.slice(5, 7), 16) / 255;
                const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
                return lum > 0.45 ? '#0B0E14' : '#FFFFFF';
              })();

              const isIftarHighlight =
                ramadanPreviewEvent === 'iftar'
                  ? true
                  : ramadanPreviewEvent === 'suhoor'
                    ? false
                    : ramadanPreviewData.isIftarNext;

              const scale = (config.fontScale ?? 100) / 100;
              const pillLabelPx = Math.round(10 * scale * 10) / 10;
              const pillTimePx = Math.round(15.5 * scale * 10) / 10;
              const leftLabelPx = Math.round(8.5 * scale * 10) / 10;
              const chronoPx = Math.round(17.5 * scale * 10) / 10;
              const statusPx = Math.round(10 * scale * 10) / 10;
              const footerPx = Math.min(10.5, Math.round(9 * scale * 10) / 10);

              const inactivePillStyle: React.CSSProperties = {
                backgroundColor: 'rgba(255, 255, 255, 0.08)',
                borderColor: 'rgba(255, 255, 255, 0.16)',
                color: '#FFFFFF',
              };
              const inactiveLabelColor = '#CBD5E1';
              const inactiveTimeColor = '#FFFFFF';
              const hasArabicHijri = /[\u0600-\u06FF]/.test(ramadanPreviewData.hijriLabel);

              return (
                <div className="space-y-2.5" style={scrimRowStyle}>
                  {/* Pre-Ramadan / In-Ramadan AND Next: Iftar / Next: Sahri Preview Toggles */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div
                      data-testid="ramadan-preview-phase-group"
                      className="inline-flex items-center p-0.5 rounded-full border text-[10px] font-bold max-w-full"
                      style={{
                        borderColor: activePreset.borderHex,
                        backgroundColor: 'rgba(255,255,255,0.06)',
                      }}
                      role="group"
                      aria-label="Ramadan preview state toggle"
                    >
                      <button
                        type="button"
                        data-testid="ramadan-preview-toggle-pre"
                        onClick={() => setRamadanPreviewPhase('pre')}
                        className="px-2 py-0.5 rounded-full transition-colors cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: !previewIsInRamadan ? activePreset.accentHex : 'transparent',
                          color: !previewIsInRamadan ? activePillInk : '#CBD5E1',
                        }}
                      >
                        Pre-Ramadan ({ramadanPreviewData.daysUntilRamadan}d)
                      </button>
                      <button
                        type="button"
                        data-testid="ramadan-preview-toggle-in"
                        onClick={() => setRamadanPreviewPhase('in')}
                        className="px-2 py-0.5 rounded-full transition-colors cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: previewIsInRamadan ? activePreset.accentHex : 'transparent',
                          color: previewIsInRamadan ? activePillInk : '#CBD5E1',
                        }}
                      >
                        In-Ramadan (Day {previewDayNum}/30)
                      </button>
                    </div>

                    <div
                      data-testid="ramadan-preview-event-group"
                      className="inline-flex items-center p-0.5 rounded-full border text-[10px] font-bold"
                      style={{
                        borderColor: activePreset.borderHex,
                        backgroundColor: 'rgba(255,255,255,0.06)',
                      }}
                      role="group"
                      aria-label="Ramadan next event preview toggle"
                    >
                      <button
                        type="button"
                        data-testid="ramadan-preview-toggle-iftar"
                        onClick={() => setRamadanPreviewEvent('iftar')}
                        className="px-2 py-0.5 rounded-full transition-colors cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: isIftarHighlight ? activePreset.accentHex : 'transparent',
                          color: isIftarHighlight ? activePillInk : '#CBD5E1',
                        }}
                      >
                        Next: Iftar
                      </button>
                      <button
                        type="button"
                        data-testid="ramadan-preview-toggle-suhoor"
                        onClick={() => setRamadanPreviewEvent('suhoor')}
                        className="px-2 py-0.5 rounded-full transition-colors cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: !isIftarHighlight ? activePreset.accentHex : 'transparent',
                          color: !isIftarHighlight ? activePillInk : '#CBD5E1',
                        }}
                      >
                        Next: Sahri
                      </button>
                    </div>
                  </div>

                  {ramadanPreviewData.nextEid && (
                    <div className="flex justify-end">
                      <span
                        className="text-[9.5px] font-bold px-2 py-0.5 rounded-full border shrink-0 whitespace-nowrap"
                        style={{
                          borderColor: activePreset.borderHex,
                          color: activePreset.accentHex,
                          backgroundColor: 'rgba(255,255,255,0.08)',
                        }}
                      >
                        {ramadanPreviewData.nextEid.name} • {ramadanPreviewData.nextEid.daysRemaining}d
                      </span>
                    </div>
                  )}

                  {/* Kashkol 3-Column Horizontal Pill Card */}
                  <div
                    data-testid="ramadan-preview-card"
                    onClick={() => navigate('/ramadan')}
                    className="grid items-stretch gap-1.5 cursor-pointer"
                    style={{ gridTemplateColumns: '0.88fr 1.68fr 0.88fr' }}
                  >
                    {/* Left Column: Iftar Pill */}
                    <div
                      data-testid="ramadan-preview-iftar-pill"
                      data-active={isIftarHighlight ? 'true' : 'false'}
                      className="rounded-2xl px-1.5 py-2.5 flex flex-col items-center justify-center text-center border transition-colors min-w-0"
                      style={
                        isIftarHighlight
                          ? {
                              backgroundColor: activePreset.accentHex,
                              borderColor: activePreset.accentHex,
                              color: activePillInk,
                            }
                          : inactivePillStyle
                      }
                    >
                      <span
                        className="font-semibold tracking-wide leading-tight"
                        style={{
                          fontSize: `${pillLabelPx}px`,
                          color: isIftarHighlight ? activePillInk : inactiveLabelColor,
                        }}
                      >
                        Iftar
                      </span>
                      <span
                        dir="ltr"
                        data-testid="ramadan-preview-iftar-time"
                        className="font-bold font-mono tabular-nums whitespace-nowrap mt-0.5 leading-tight"
                        style={{
                          fontSize: `${pillTimePx}px`,
                          color: isIftarHighlight ? activePillInk : inactiveTimeColor,
                        }}
                      >
                        {ramadanPreviewData.iftarDisplay}
                      </span>
                    </div>

                    {/* Center Column: Left + Native Chronometer-Style Countdown + Status + Footer */}
                    <div className="flex flex-col items-center justify-center text-center px-1 min-w-0">
                      <span
                        className="font-bold uppercase tracking-[0.14em]"
                        style={{ fontSize: `${leftLabelPx}px`, color: '#CBD5E1' }}
                      >
                        Left
                      </span>
                      <span
                        dir="ltr"
                        data-testid="ramadan-preview-countdown"
                        className="font-extrabold font-mono tabular-nums tracking-tight whitespace-nowrap leading-none my-0.5"
                        style={{ fontSize: `${chronoPx}px`, color: activePreset.accentHex }}
                      >
                        {ramadanPreviewData.countdownHms}
                      </span>
                      <span
                        data-testid="ramadan-preview-status"
                        className="font-bold truncate max-w-full leading-tight"
                        style={{ fontSize: `${statusPx}px`, color: '#FFFFFF' }}
                      >
                        {statusMicro}
                      </span>
                      <span
                        data-testid="ramadan-preview-footer"
                        className="truncate max-w-full mt-0.5 leading-tight"
                        style={{ fontSize: `${footerPx}px`, color: '#CBD5E1' }}
                      >
                        {config.showCity && (
                          <>
                            <span dir="ltr">{shortCity}</span>
                            <span> · </span>
                          </>
                        )}
                        <bdi dir={hasArabicHijri ? 'rtl' : 'ltr'}>{ramadanPreviewData.hijriLabel}</bdi>
                      </span>
                    </div>

                    {/* Right Column: Sahri / Suhoor Pill */}
                    <div
                      data-testid="ramadan-preview-suhoor-pill"
                      data-active={!isIftarHighlight ? 'true' : 'false'}
                      className="rounded-2xl px-1.5 py-2.5 flex flex-col items-center justify-center text-center border transition-colors min-w-0"
                      style={
                        !isIftarHighlight
                          ? {
                              backgroundColor: activePreset.accentHex,
                              borderColor: activePreset.accentHex,
                              color: activePillInk,
                            }
                          : inactivePillStyle
                      }
                    >
                      <span
                        className="font-semibold tracking-wide leading-tight"
                        style={{
                          fontSize: `${pillLabelPx}px`,
                          color: !isIftarHighlight ? activePillInk : inactiveLabelColor,
                        }}
                      >
                        Sahri
                      </span>
                      <span
                        dir="ltr"
                        data-testid="ramadan-preview-suhoor-time"
                        className="font-bold font-mono tabular-nums whitespace-nowrap mt-0.5 leading-tight"
                        style={{
                          fontSize: `${pillTimePx}px`,
                          color: !isIftarHighlight ? activePillInk : inactiveTimeColor,
                        }}
                      >
                        {ramadanPreviewData.suhoorDisplay}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* ══════ PREVIEW 10: DAILY ASMA-UL-HUSNA (2x2) ══════ */}
            {previewTab === 'daily_names' && (
              <div
                key={`name-${dailyNamePreview.number}-${previewNameOffset}`}
                data-testid="daily-names-preview-stage"
                className={`space-y-1.5 text-center py-1 ${animationEnabled ? 'widget-names-crossfade-enter' : ''}`}
                style={scrimRowStyle}
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span
                    className="font-bold px-2 py-0.5 rounded-full border font-mono"
                    style={{
                      borderColor: activePreset.borderHex,
                      color: activePreset.accentHex,
                      backgroundColor: 'rgba(255,255,255,0.08)',
                    }}
                  >
                    #{dailyNamePreview.number} / 99
                  </span>
                  <button
                    type="button"
                    data-testid="daily-names-rotate-btn"
                    onClick={() => setPreviewNameOffset((n) => (n + 1) % 99)}
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] cursor-pointer"
                  >
                    Next Name (Fajr)
                  </button>
                </div>
                <div
                  className="font-arabic text-3xl font-bold leading-snug py-1"
                  dir="rtl"
                  style={{ color: activePreset.accentHex }}
                >
                  {dailyNamePreview.arabic}
                </div>
                <div className="text-sm font-bold" style={{ color: activePreset.textHex }}>
                  {dailyNamePreview.transliteration}
                </div>
                <div className="text-xs font-medium line-clamp-2" style={{ color: activePreset.subHex }}>
                  {language === 'ur' ? dailyNamePreview.ur.meaning : dailyNamePreview.en.meaning}
                </div>
                <button
                  type="button"
                  data-testid="daily-names-cta"
                  onClick={() => navigate('/names-of-allah')}
                  className="text-[10.5px] font-bold underline underline-offset-2 pt-0.5 cursor-pointer"
                  style={{ color: activePreset.accentHex }}
                >
                  Tap to open 99 Names
                </button>
              </div>
            )}
            </div>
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
                data-testid={`surface-style-${opt.id}`}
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
              data-testid="opacity-slider"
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
            {Object.values(ACCENT_PRESETS).map((preset) => {
              const isSelected = config.accentPreset === preset.id;
              const isCircadianSwatch = preset.id === 'circadian';
              const isMaterialYouSwatch = preset.id === 'material_you';
              const swatchCircleStyle: React.CSSProperties = isCircadianSwatch
                ? {
                    background: `linear-gradient(135deg, var(--widget-circadian-fajr), var(--widget-circadian-dhuhr), var(--widget-circadian-maghrib), var(--widget-circadian-isha))`,
                    borderColor: 'rgba(255, 255, 255, 0.45)',
                  }
                : isMaterialYouSwatch
                  ? {
                      backgroundColor: materialYouResolved.accentHex,
                      borderColor: 'rgba(255, 255, 255, 0.45)',
                    }
                  : {
                      backgroundColor: preset.accentHex,
                      borderColor: 'rgba(255, 255, 255, 0.4)',
                    };
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`swatch-${preset.id}`}
                  onClick={() => updateConfig({ accentPreset: preset.id })}
                  className={`p-2.5 rounded-xl border text-left transition-all flex items-center gap-2.5 active:scale-95 cursor-pointer ${
                    isCircadianSwatch || isMaterialYouSwatch ? 'col-span-2 sm:col-span-3' : ''
                  } ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent)]/30'
                      : 'border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--text-secondary)]/40'
                  }`}
                >
                  <div
                    className="w-6 h-6 rounded-full border flex items-center justify-center flex-shrink-0 shadow-sm"
                    style={swatchCircleStyle}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 text-black stroke-[3]" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold leading-tight break-words text-[var(--text-primary)]">
                      {preset.name}
                    </div>
                    {isCircadianSwatch && (
                      <div className="text-[10px] font-medium text-[var(--text-secondary)] truncate mt-0.5">
                        Active: {circadianWindow.windowName} ({circadianWindow.label})
                      </div>
                    )}
                    {isMaterialYouSwatch && (
                      <div className="text-[10px] font-medium text-[var(--text-secondary)] truncate mt-0.5">
                        {materialYouResolved.chipLabel} ({materialYouResolved.accentHex})
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {/* ── 3B. ADAPTIVE TICK & BATTERY CADENCE ── */}
        <Card className="p-4 space-y-3 rounded-2xl">
          <div>
            <Label className="text-sm font-bold flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--accent-text)]" />
              {strings.tickModeTitle}
            </Label>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {strings.tickModeSub}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 pt-1">
            {(Object.values(TICK_MODES) as Array<typeof TICK_MODES[WidgetTickMode]>).map((mode) => {
              const isSelected = (config.tickMode ?? 'adaptive') === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  data-testid={`tick-mode-${mode.id}`}
                  onClick={() => updateConfig({ tickMode: mode.id })}
                  className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 active:scale-98 cursor-pointer ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent)]/30'
                      : 'border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--text-secondary)]/40'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[var(--text-primary)]">{mode.label}</div>
                    <div className="text-[10.5px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                      {mode.description}
                    </div>
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--accent-text)] shrink-0">
                    {mode.badge}
                  </span>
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
              data-testid="toggle-show-city"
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
                    data-testid={`hijri-script-${opt.id}`}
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
                data-testid="font-scale-dec"
                onClick={() => updateConfig({ fontScale: Math.max(85, config.fontScale - 5) })}
                className="w-8 h-8 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] font-bold text-base flex items-center justify-center active:scale-90 hover:bg-[var(--surface)] transition-all cursor-pointer"
                aria-label="Decrease font scale"
              >
                –
              </button>
              <span
                data-testid="font-scale-value"
                className="font-mono text-sm font-bold w-12 text-center tabular-nums text-[var(--accent-text)]"
              >
                {config.fontScale}%
              </span>
              <button
                type="button"
                data-testid="font-scale-inc"
                onClick={() => updateConfig({ fontScale: Math.min(120, config.fontScale + 5) })}
                className="w-8 h-8 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] font-bold text-base flex items-center justify-center active:scale-90 hover:bg-[var(--surface)] transition-all cursor-pointer"
                aria-label="Increase font scale"
              >
                +
              </button>
            </div>
          </div>
        </Card>

        {/* ── APPLY & REFRESH + APPLY-TO-ALL BUTTONS & ANDROID HOW-TO (Native Android Only) ── */}
        {supportsWidgets && (
          <>
            <div className="space-y-2">
              <Button
                data-testid="btn-apply-widgets"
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

              <Button
                type="button"
                variant="outline"
                data-testid="btn-apply-to-all"
                onClick={handleApplyToAllType}
                className="w-full h-10 rounded-xl font-bold text-xs flex items-center justify-center gap-2 border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                <span>
                  {strings.applyToAllType} ({WIDGET_TYPE_CATALOG.find((w) => w.id === (paramWidgetType || previewTab))?.label || previewTab})
                </span>
              </Button>
            </div>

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
          </>
        )}
      </main>
    </div>
  );
};

export default WidgetSettings;
