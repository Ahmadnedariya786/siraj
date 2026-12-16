import React, { useState, useEffect, useMemo, memo, lazy, Suspense } from "react";
import { createPortal } from "react-dom";
import { m } from "framer-motion";
import { Bell, MapPin, ChevronRight, Activity, Compass, X, Check, Moon } from "lucide-react";
import { App as CapacitorApp } from '@capacitor/app';
import { platformCapabilities } from "@/lib/platform-capabilities";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import { calculateQibla } from "@/lib/qibla";
import { cn } from "@/lib/utils";
import { getPrayerDisplayName } from "@/lib/prayer-utils";
import { useSettings } from "@/contexts/SettingsContext";
import { useLanguage } from "@/contexts/LanguageContext-new";
import { useIslamicCalendar } from "@/hooks/useIslamicCalendar";
import {
  loadDashboardWidgetConfig,
  DASHBOARD_WIDGET_CONFIG_CHANGED_EVENT,
  type DashboardWidgetConfig
} from "@/lib/dashboard-widget-config";
import { globalTimerManager } from "@/lib/timer-manager";
import { useAnimationTier } from "@/hooks/useAnimationTier";
import { UpdateBanner } from "@/components/UpdateBanner";
import { ClockHero } from "@/components/clocks/ClockHero";
import { HijriBasisNudgeCard } from "@/components/HijriBasisNudgeCard";
import { TopQazaReminderBanner } from "@/components/TopQazaReminderBanner";
import { JumuahSunnahCard } from "@/components/JumuahSunnahCard";
import {
  getJumuahWindowState,
  loadJumuahSunnahState,
  reconcileStaleJumuahStorage,
  subscribeJumuahSunnah,
} from "@/lib/jumuah-sunnah";
import { hasHomeEntranceCompleted } from "@/lib/home-entrance";
import { subscribeP1SlowSync } from "@/lib/boot-scheduler";
import { saveHomeLastState } from "@/lib/home-last-state";
import { convertGregorianToHijri, getStoredHijriOffset } from "@/lib/hijri-date";
import { computeRamadanWidgetSummary } from "@/lib/widget-ramadan";
import { PrayerTimesSection } from "@/components/PrayerTimesSection";
import { getDayWorshipLog, formatDateKey } from "@/lib/worship-log";
import { getPrayerHistory } from "@/lib/salah-tracker";
import { useModalScrollLock } from "@/hooks/useModalScrollLock";
import { LOCATION_RESET_DETECTED_KEY } from "@/lib/location-config";

// Lazy load widget components to reduce initial bundle size
const EnhancedDailyAyah = lazy(() => import("@/components/EnhancedDailyAyah"));
const EnhancedDailyHadith = lazy(() => import("@/components/EnhancedDailyHadith"));
const QiblaQuickWidget = lazy(() => import("@/components/QiblaQuickWidget"));
const TasbeehQuickWidget = lazy(() => import("@/components/TasbeehQuickWidget"));
const RamadanWidget = lazy(() => import("@/components/RamadanWidget"));
const WeeklySalahChart = lazy(() => import("@/components/WeeklySalahChart"));
const QuranProgressWidget = lazy(() => import("@/components/QuranProgressWidget"));
const IslamicEventsWidget = lazy(() => import("@/components/IslamicEventsWidget"));
const PrayerStatsWidget = lazy(() => import("@/components/PrayerStatsWidget"));
const QazaTracker = lazy(() => import("@/components/QazaTracker"));
const DhikrReminder = lazy(() => import("@/components/DhikrReminder"));
const QuranRadio = lazy(() => import("@/components/QuranRadio").then(m => ({ default: m.QuranRadio })));
const MoodSelector = lazy(() => import("@/components/MoodSelector").then(m => ({ default: m.MoodSelector })));

const WidgetFallback = ({ tall = false }: { tall?: boolean }) => (
  <div className={`${tall ? 'h-[190px]' : 'h-40'} w-full rounded-2xl bg-card/40 animate-pulse border border-border/40`} />
);


interface PrayerTime {
  name: string;
  originalName?: string;
  time: string;
  date?: Date;
  icon: React.ReactNode;
  isActive?: boolean;
  isUpcoming?: boolean;
  isCompleted?: boolean;
  onCheckIn?: () => void;
}

interface PremiumDashboardProps {
  hijriDate: string;
  nextPrayer: {
    name: string;
    time: string;
    targetTime?: Date | null;
    progress: number;
  };
  previousPrayer?: {
    name: string;
    time: string;
    date?: Date;
  } | null;
  prayers: PrayerTime[];
  locationLabel: string;
  suhoorIftaar?: {
    suhoorTime: string;
    suhoorLabel: string;
    iftaarTime: string;
    iftaarLabel: string;
  };
  onServiceClick?: (route: string) => void;
  onVerseClick?: () => void;
  onHadithClick?: () => void;
  onNotificationClick?: () => void;
  onLocationClick?: () => void;
  showManualLocationDialog: boolean;
  setShowManualLocationDialog: (show: boolean) => void;
  LocationSearch: any;
  GeocodingService: any;
  AladhanAPI: any;
  location: any;
  prayerTimesHook: any;
  loadingAPI?: boolean;
  setLoadingAPI: (loading: boolean) => void;
  toast: any;
}

interface DailySalahCardProps {
  widgetId: string;
  prayers: PrayerTime[];
  todayWorship: ReturnType<typeof getDayWorshipLog>;
  ui: any;
  isRTL: boolean;
  onNavigateToSalahTracker: () => void;
  onNavigateToStats: () => void;
  motionProps: (props: any) => any;
}

const DailySalahCard = memo(function DailySalahCard({
  widgetId,
  prayers,
  todayWorship,
  ui,
  isRTL,
  onNavigateToSalahTracker,
  onNavigateToStats,
  motionProps,
}: DailySalahCardProps) {
  const validPrayers = prayers.filter(p => (p.originalName || p.name) !== 'Sunrise');
  const completedCount = validPrayers.filter(p => p.isCompleted).length;

  return (
    <m.div
      key={widgetId}
      {...motionProps({
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.2, ease: 'easeOut' }
      })}
      className="p-5 rounded-[22px] bg-[var(--surface)] border border-[var(--border)] relative overflow-hidden"
      style={{
        boxShadow: '0 12px 32px rgba(0, 0, 0, 0.35), inset 0 1px 0 var(--card-sheen-line, var(--card-sheen))',
      }}
    >
      <div className="flex items-center justify-between gap-2 mb-2" style={{ whiteSpace: 'nowrap' }}>
        <div className="shrink-0">
          <h3
            className="text-xs font-semibold uppercase tracking-[0.15em] text-[var(--text-secondary)]"
            style={{ whiteSpace: 'nowrap' }}
          >
            {ui.dailySalah}
          </h3>
          <div
            className="w-6 h-[3px] rounded-full mt-1.5"
            style={{ background: 'linear-gradient(90deg, var(--accent), var(--accent-2))' }}
          />
        </div>
        <div className="flex items-center gap-1.5 shrink-0" style={{ whiteSpace: 'nowrap' }}>
          <button
            type="button"
            onClick={onNavigateToSalahTracker}
            className="px-2.5 py-1 rounded-full text-[11px] font-bold border flex items-center gap-1 transition-all hover:scale-105 active:scale-95"
            style={{
              background: 'var(--accent-soft)',
              color: 'var(--accent-text)',
              borderColor: 'var(--accent)',
              whiteSpace: 'nowrap',
            }}
          >
            <span>{ui.journal} {isRTL ? '←' : '→'}</span>
          </button>
          <div
            className="px-2.5 py-1 rounded-full text-xs font-bold"
            style={{
              background: 'var(--surface-2)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border)',
              whiteSpace: 'nowrap',
            }}
          >
            <span dir="ltr" className="inline-block tabular-nums">{completedCount} / 5</span>
          </div>
        </div>
      </div>

      {/* 5-Segment Horizontal Progress Bar */}
      <div className="grid grid-cols-5 gap-1.5 mb-4">
        {[0, 1, 2, 3, 4].map((idx) => {
          const isFilled = idx < completedCount;
          return (
            <div
              key={idx}
              className="h-1.5 rounded-full overflow-hidden transition-all duration-300"
              style={{
                background: isFilled
                  ? 'linear-gradient(90deg, var(--accent), var(--accent-2))'
                  : 'var(--surface-2)',
                border: isFilled ? 'none' : '1px solid var(--border)',
                boxShadow: isFilled ? '0 0 8px var(--accent-glow)' : 'none',
              }}
            />
          );
        })}
      </div>

      {/* 5 Prayer Vertical Glass Pods */}
      <div
        className="grid"
        style={{
          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
          gap: '6px',
        }}
      >
        {validPrayers.map((prayer) => {
          const displayName = getPrayerDisplayName(prayer.originalName || prayer.name, prayer.date || new Date());
          return (
            <button
              key={`tracker-${prayer.name}`}
              type="button"
              onClick={() => prayer.onCheckIn?.()}
              className="flex flex-col items-center justify-between gap-2 rounded-[14px] transition-all duration-300 group relative"
              style={{
                minWidth: 0,
                width: '100%',
                boxSizing: 'border-box',
                padding: '10px 2px',
                ...(prayer.isCompleted ? {
                  background: 'var(--surface-2)',
                  border: '1px solid var(--accent)',
                  boxShadow: '0 0 14px var(--accent-glow)',
                } : {
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                }),
              }}
            >
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 relative shrink-0"
                style={prayer.isCompleted
                  ? { background: 'var(--accent)', color: 'var(--on-accent)', boxShadow: '0 0 10px var(--accent-glow)' }
                  : { background: 'var(--surface)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}
              >
                {prayer.isCompleted ? (
                  <Check className="w-5 h-5 stroke-[2.8]" />
                ) : (
                  prayer.icon
                )}
                {prayer.isCompleted && (
                  <span
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center"
                    style={{
                      background: 'var(--accent)',
                      border: '1.5px solid var(--surface-2)',
                      boxShadow: '0 0 6px var(--accent-glow)',
                    }}
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3] text-[var(--on-accent)]" />
                  </span>
                )}
              </div>
              <span
                className="font-semibold text-center"
                style={{
                  fontSize: 'clamp(0.64rem, 2.6vw, 0.70rem)',
                  fontWeight: 600,
                  letterSpacing: '-0.01em',
                  whiteSpace: 'nowrap',
                  textAlign: 'center',
                  color: prayer.isCompleted ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                {displayName}
              </span>
            </button>
          );
        })}
      </div>

      {/* Compact Live Status Chips for Sunnah Rawatib & Fasting */}
      {(() => {
        const sunnahCount =
          (todayWorship.sunnah?.fajr || 0) +
          (todayWorship.sunnah?.dhuhr || 0) +
          (todayWorship.sunnah?.asr || 0) +
          (todayWorship.sunnah?.maghrib || 0) +
          (todayWorship.sunnah?.isha || 0);
        const isFasted = todayWorship.fasted;
        return (
          <div
            className="mt-3 pt-3 border-t border-[var(--border)]"
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '8px',
            }}
          >
            <button
              type="button"
              onClick={onNavigateToSalahTracker}
              className="rounded-xl border flex items-center justify-between transition-all hover:border-[var(--accent)] active:scale-98"
              style={{
                background: 'var(--surface-2)',
                borderColor: 'var(--border)',
                fontSize: '0.72rem',
                whiteSpace: 'nowrap',
                padding: '7px 10px',
              }}
            >
              <span className="font-semibold text-[var(--text-primary)]">
                ✦ {ui.sunnah} <span dir="ltr" className="inline-block tabular-nums">{sunnahCount} / 12</span>
              </span>
              <span className="text-[var(--accent-text)] font-bold text-xs ml-1">
                {isRTL ? '←' : '→'}
              </span>
            </button>

            <button
              type="button"
              onClick={onNavigateToSalahTracker}
              className="rounded-xl border flex items-center justify-between transition-all hover:border-[var(--accent)] active:scale-98"
              style={{
                background: 'var(--surface-2)',
                borderColor: isFasted ? 'var(--accent)' : 'var(--border)',
                fontSize: '0.72rem',
                whiteSpace: 'nowrap',
                padding: '7px 10px',
              }}
            >
              <span
                className={`font-semibold ${isFasted ? 'text-emerald-400' : 'text-[var(--text-primary)]'
                  }`}
              >
                {isFasted ? `🌕 ${ui.fastKept} ✓` : `🌕 ${ui.fastLog} ${isRTL ? '←' : '→'}`}
              </span>
            </button>
          </div>
        );
      })()}

      {/* Unified 7-Day Weekly Progress Mini-Pill Bar */}
      {(() => {
        const history = getPrayerHistory(7);
        const todayStr = new Date().toDateString();
        const daysData = [...history].reverse().map((day) => {
          const dt = new Date(day.date);
          const isToday = dt.toDateString() === todayStr;
          const rawDay = dt.toLocaleDateString('en-US', { weekday: 'short' });
          const dayLabel = rawDay.slice(0, 3);
          const count = [day.fajr, day.dhuhr, day.asr, day.maghrib, day.isha].filter(Boolean).length;
          return { dayLabel, count, isToday, dateStr: day.date };
        });

        return (
          <div className="mt-3 pt-3 border-t border-[var(--border)]">
            <div className="flex items-center justify-between mb-2">
              <span
                className="font-bold tracking-wider uppercase truncate"
                style={{
                  fontSize: '0.68rem',
                  color: 'var(--text-secondary)',
                  letterSpacing: '0.04em',
                }}
              >
                7-DAY SALAH PROGRESS
              </span>
              <button
                type="button"
                onClick={onNavigateToStats}
                className="text-[10px] font-bold text-[var(--accent-text)] hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <span>Stats</span>
                <span>{isRTL ? '←' : '→'}</span>
              </button>
            </div>

            <div
              className="grid grid-cols-7 gap-1"
              style={{ width: '100%', boxSizing: 'border-box' }}
            >
              {daysData.map((d, i) => (
                <button
                  key={d.dateStr || i}
                  type="button"
                  onClick={onNavigateToStats}
                  className="flex flex-col items-center justify-between py-1.5 px-0.5 rounded-xl border transition-all active:scale-95 cursor-pointer"
                  style={{
                    background: d.isToday ? 'var(--accent-soft)' : 'var(--surface-2)',
                    borderColor: d.isToday
                      ? 'var(--accent)'
                      : d.count === 5
                        ? 'rgba(16, 185, 129, 0.4)'
                        : 'var(--border)',
                    boxShadow: d.isToday ? '0 0 10px var(--accent-glow)' : 'none',
                    minWidth: 0,
                  }}
                  title={`${d.dayLabel}: ${d.count}/5 prayed`}
                >
                  <span
                    className="font-bold text-[9px] truncate"
                    style={{
                      color: d.isToday ? 'var(--accent-text)' : 'var(--text-secondary)',
                    }}
                  >
                    {d.dayLabel}
                  </span>

                  <div
                    className="w-5 h-5 rounded-full flex items-center justify-center my-0.5 font-bold tabular-nums"
                    style={{
                      fontSize: '9px',
                      background: d.count === 5
                        ? 'var(--accent)'
                        : d.count > 0
                          ? 'var(--surface)'
                          : 'rgba(255, 255, 255, 0.05)',
                      color: d.count === 5
                        ? 'var(--on-accent)'
                        : d.count > 0
                          ? 'var(--text-primary)'
                          : 'var(--text-secondary)',
                      border: d.count === 5 ? 'none' : '1px solid var(--border)',
                    }}
                  >
                    {d.count}
                  </div>

                  <span
                    className="text-[8px] font-semibold tabular-nums"
                    style={{
                      color: d.count === 5 ? 'var(--accent-text)' : 'var(--text-secondary)',
                      opacity: 0.8,
                    }}
                  >
                    /5
                  </span>
                </button>
              ))}
            </div>
          </div>
        );
      })()}
    </m.div>
  );
});

function PremiumDashboardInner({
  hijriDate,
  nextPrayer,
  previousPrayer,
  prayers,
  locationLabel,
  suhoorIftaar,
  onNotificationClick,
  onLocationClick,
  showManualLocationDialog,
  setShowManualLocationDialog,
  LocationSearch,
  GeocodingService,
  AladhanAPI,
  location,
  prayerTimesHook,
  loadingAPI = false,
  setLoadingAPI,
  toast,
}: PremiumDashboardProps) {
  const navigate = useNavigate();
  const { animationEnabled, timeFormat } = useSettings();
  const { t, ui, isRTL, language } = useLanguage();
  const { tier } = useAnimationTier();
  const { isRamadan, ramadanDay } = useIslamicCalendar();
  const [widgets, setWidgets] = useState<DashboardWidgetConfig[]>([]);
  const [todayWorship, setTodayWorship] = useState(() => getDayWorshipLog(formatDateKey(new Date())));
  const [slowSyncing, setSlowSyncing] = useState(false);
  const [jumuahNowMs, setJumuahNowMs] = useState(() => Date.now());
  const [jumuahRevision, setJumuahRevision] = useState(0);

  const jumuahWindow = useMemo(
    () => getJumuahWindowState(new Date(jumuahNowMs), prayers),
    [jumuahNowMs, prayers, jumuahRevision]
  );
  const jumuahState = useMemo(
    () => loadJumuahSunnahState(jumuahWindow.fridayDate),
    [jumuahWindow.fridayDate, jumuahWindow.previewMode, jumuahRevision]
  );

  useEffect(() => {
    if (!jumuahWindow.isPreview) {
      reconcileStaleJumuahStorage(jumuahWindow.fridayDate);
    }
  }, [jumuahWindow.fridayDate, jumuahWindow.isPreview]);

  useEffect(() => {
    const bump = () => {
      setJumuahNowMs(Date.now());
      setJumuahRevision((r) => r + 1);
    };
    const unsubJumuah = subscribeJumuahSunnah(bump);
    window.addEventListener('prayer-minute-offsets-changed', bump);
    window.addEventListener('prayer-times-updated', bump);
    window.addEventListener('focus', bump);
    const onVis = () => {
      if (document.visibilityState === 'visible') bump();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      unsubJumuah();
      window.removeEventListener('prayer-minute-offsets-changed', bump);
      window.removeEventListener('prayer-times-updated', bump);
      window.removeEventListener('focus', bump);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  useEffect(() => {
    const checkBoundary = () => {
      const now = Date.now();
      const next = getJumuahWindowState(new Date(now), prayers);
      if (
        next.isActive !== jumuahWindow.isActive ||
        next.phase !== jumuahWindow.phase ||
        next.fridayDate !== jumuahWindow.fridayDate ||
        next.isDuroodActive !== jumuahWindow.isDuroodActive ||
        next.previewMode !== jumuahWindow.previewMode
      ) {
        setJumuahNowMs(now);
      }
    };

    const intervalId = window.setInterval(checkBoundary, 2000);
    let timeoutId: number | undefined;
    if (jumuahWindow.nextTransitionAtMs !== null) {
      const waitMs = Math.max(50, Math.min(2147483647, jumuahWindow.nextTransitionAtMs - Date.now() + 50));
      timeoutId = window.setTimeout(checkBoundary, waitMs);
    }
    return () => {
      window.clearInterval(intervalId);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, [
    prayers,
    jumuahWindow.isActive,
    jumuahWindow.phase,
    jumuahWindow.fridayDate,
    jumuahWindow.isDuroodActive,
    jumuahWindow.previewMode,
    jumuahWindow.nextTransitionAtMs,
  ]);

  useEffect(() => subscribeP1SlowSync(setSlowSyncing), []);

  useEffect(() => {
    if (widgets.length > 0) {
      saveHomeLastState({
        visibleCardIds: widgets.filter((w) => w.visible).map((w) => w.id),
      });
    }
  }, [widgets]);

  useEffect(() => {
    const handleWorshipSync = () => {
      setTodayWorship(getDayWorshipLog(formatDateKey(new Date())));
    };
    window.addEventListener('salah-updated', handleWorshipSync);
    window.addEventListener('noor-qaza-updated', handleWorshipSync);
    return () => {
      window.removeEventListener('salah-updated', handleWorshipSync);
      window.removeEventListener('noor-qaza-updated', handleWorshipSync);
    };
  }, []);

  // NOTE: Retroactive app-open prayer catch-up notifications were intentionally removed here.
  // Real prayer notifications fire strictly at exact scheduled future prayer times via the
  // single authoritative native OS alarm pipeline (NativeAdhanScheduler / AlarmManager.setAlarmClock).

  const qiblaBearing = React.useMemo(() => {
    if (location?.latitude && location?.longitude) {
      try {
        const res = calculateQibla(location.latitude, location.longitude);
        return Math.round(res.bearing);
      } catch {
        // Safe math fallback
      }
    }
    return null;
  }, [location?.latitude, location?.longitude]);

  useEffect(() => {
    // Load config on mount
    setWidgets(loadDashboardWidgetConfig());

    // Listen to changes (e.g. from WidgetCustomizer)
    const handleWidgetConfigChange = (e: Event) => {
      const customEvent = e as CustomEvent<{ widgets: DashboardWidgetConfig[] }>;
      if (customEvent.detail?.widgets) {
        setWidgets(customEvent.detail.widgets);
      } else {
        setWidgets(loadDashboardWidgetConfig());
      }
    };

    window.addEventListener(DASHBOARD_WIDGET_CONFIG_CHANGED_EVENT, handleWidgetConfigChange);
    return () => {
      window.removeEventListener(DASHBOARD_WIDGET_CONFIG_CHANGED_EVENT, handleWidgetConfigChange);
    };
  }, []);

  // Show ramadan widget only during Ramadan
  useEffect(() => {
    setWidgets(prevWidgets => {
      const ramadanWidget = prevWidgets.find(w => w.id === 'ramadan');
      if (ramadanWidget) {
        return prevWidgets.map(w =>
          w.id === 'ramadan' ? { ...w, visible: isRamadan } : w
        );
      }
      return prevWidgets;
    });
  }, [isRamadan]);

  const [showLocationResetCard, setShowLocationResetCard] = useState<boolean>(() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem(LOCATION_RESET_DETECTED_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (location && !location.isFallback && !location.locationName?.includes('(fallback)')) {
      setShowLocationResetCard(false);
    }
  }, [location]);

  const dismissLocationResetCard = React.useCallback(() => {
    setShowLocationResetCard(false);
    try {
      localStorage.removeItem(LOCATION_RESET_DETECTED_KEY);
    } catch {
      // Safe storage fallback
    }
  }, []);

  const handleCloseModal = React.useCallback(() => {
    setLoadingAPI(false);
    if (typeof location?.cancelDetecting === 'function') {
      location.cancelDetecting();
    }
    setShowManualLocationDialog(false);
  }, [location, setLoadingAPI, setShowManualLocationDialog]);

  // Lock background scroll strictly while modal is open with full viewport isolation
  useModalScrollLock(showManualLocationDialog);

  // Intercept Android hardware back button and Escape key to close modal
  useEffect(() => {
    if (!showManualLocationDialog) return;

    let backButtonHandle: { remove: () => void } | null = null;
    let isSubscribed = true;

    if (platformCapabilities.isNativeAndroid) {
      CapacitorApp.addListener('backButton', () => {
        if (isSubscribed) {
          handleCloseModal();
        }
      }).then(handle => {
        if (isSubscribed) {
          backButtonHandle = handle;
        } else {
          handle.remove();
        }
      }).catch(() => {
        // silent fallback for back button listener
      });
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      isSubscribed = false;
      if (backButtonHandle) {
        try {
          backButtonHandle.remove();
        } catch {
          // silent fallback on listener cleanup
        }
      }
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showManualLocationDialog, handleCloseModal]);

  const isFirstMountRef = React.useRef(!hasHomeEntranceCompleted());
  const shouldAnimateEntrance = animationEnabled && tier !== 'low' && tier !== 'minimal' && isFirstMountRef.current;
  const motionProps = React.useCallback((props: any) => shouldAnimateEntrance ? props : {}, [shouldAnimateEntrance]);

  const handleNavigateToSalahTracker = React.useCallback(() => {
    navigate('/services/salah-tracker');
  }, [navigate]);

  const handleNavigateToStats = React.useCallback(() => {
    navigate('/prayer-stats');
  }, [navigate]);

  const [hijriSeasonTick, setHijriSeasonTick] = useState(0);
  useEffect(() => {
    const bump = () => setHijriSeasonTick((n) => n + 1);
    window.addEventListener('hijri-date-offset-changed', bump);
    return () => window.removeEventListener('hijri-date-offset-changed', bump);
  }, []);

  const hijriSeasonData = useMemo(() => {
    void hijriSeasonTick;
    const offset = getStoredHijriOffset();
    const todayHijri = convertGregorianToHijri(new Date(), offset);
    if (!todayHijri) return null;
    const m = todayHijri.hijriMonthNumber;
    const d = todayHijri.hijriDay;
    // Active strictly between 1 Rajab (month 7) and Eid al-Fitr (1 Shawwal, month 10 day 1)
    const inSeason = m === 7 || m === 8 || m === 9 || (m === 10 && d === 1);
    if (!inSeason) return null;
    const summary = computeRamadanWidgetSummary(new Date(), { hijriOffset: offset });
    return {
      month: m,
      day: d,
      summary,
    };
  }, [hijriDate, hijriSeasonTick]);

  return (
    <div
      className="min-h-screen flex flex-col bg-transparent text-foreground relative overflow-x-hidden"
    >
      {/* Manual Location Dialog (Portaled to document.body, zero GPU blur) */}
      {showManualLocationDialog && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="manual-location-dialog-title"
          className="fixed inset-0 z-[99995] flex items-center justify-center p-4 select-none"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99995,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            backgroundColor: 'rgba(2, 4, 10, 0.84)',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleCloseModal();
            }
          }}
          onTouchMove={(e) => {
            if (e.target === e.currentTarget) {
              e.preventDefault();
            }
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] max-h-[88vh] flex flex-col overflow-hidden text-[var(--text-primary)] shadow-2xl rounded-[28px] transition-colors"
            style={{
              backgroundColor: 'var(--bg-elev)',
              border: '1px solid var(--border)',
              zIndex: 10000,
              transform: 'translateZ(0)',
              maxHeight: '88vh',
              width: '100%',
              maxWidth: '380px',
              overflowY: 'auto',
            }}
          >
            <div
              className="p-5 sm:p-6 overflow-y-auto overscroll-contain"
              style={{
                overscrollBehavior: 'contain',
                WebkitOverflowScrolling: 'touch',
                touchAction: 'pan-y'
              }}
              onTouchMove={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-5">
                <h3 id="manual-location-dialog-title" className="text-lg sm:text-xl font-black text-[var(--text-primary)]">Set Location</h3>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  aria-label="Close location dialog"
                  className="w-9 h-9 rounded-full flex items-center justify-center transition-all bg-[var(--surface-2)] text-[var(--text-secondary)] border border-[var(--border)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)] active:scale-95"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <Button
                  onClick={async () => {
                    try {
                      setLoadingAPI(true);
                      const matchedCity = await location.detectLocation();
                      if (matchedCity) {
                        AladhanAPI.clearCachedData();
                        let timezone = matchedCity.timezone;
                        try {
                          const result = await AladhanAPI.getTodaysPrayerTimes(matchedCity.lat, matchedCity.lon, 1);
                          if (result?.timezone) {
                            timezone = result.timezone;
                          }
                        } catch {
                          // Offline fallback is fine
                        }
                        const finalName = matchedCity.locationName || `${matchedCity.city}, ${matchedCity.country}`;
                        location.setLocation(matchedCity.lat, matchedCity.lon, finalName, timezone);
                        await prayerTimesHook.setManualLocation(matchedCity.city, matchedCity.country);
                        handleCloseModal();
                        if ((matchedCity as any).isPreservedSavedTown) {
                          toast({ title: "✓ Location verified", description: finalName });
                        } else {
                          toast({ title: "Location Updated", description: finalName });
                        }
                      } else {
                        toast({
                          title: "GPS Location Needed",
                          description: "Please select your town name below or try again.",
                          variant: "destructive"
                        });
                      }
                    } catch (_err) {
                      // CRITICAL: NEVER CRASH! Show friendly notification if hardware GPS or permission throws
                      toast({
                        title: "GPS Location Needed",
                        description: "Please select your town name below or try again.",
                        variant: "destructive"
                      });
                    } finally {
                      setLoadingAPI(false);
                    }
                  }}
                  disabled={location.isDetecting}
                  className="w-full h-12 rounded-2xl font-bold text-[var(--on-accent)] gap-2 bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] border-none hover:opacity-90 transition-opacity"
                >
                  {location.isDetecting ? <Activity className="w-4 h-4 animate-spin" /> : <Compass className="w-4 h-4" />}
                  {location.isDetecting ? "Detecting..." : "Auto-Detect GPS"}
                </Button>

                <div className="flex items-center gap-3 py-2">
                  <div className="flex-1 h-px bg-[var(--border)]" />
                  <span className="text-xs font-bold uppercase tracking-widest text-[var(--text-secondary)]">or search</span>
                  <div className="flex-1 h-px bg-[var(--border)]" />
                </div>

                <LocationSearch
                  onLocationSelect={async (
                    city: string,
                    country: string,
                    lat?: number,
                    lon?: number,
                    displayName?: string,
                    tz?: string,
                    countryCode?: string
                  ) => {
                    try {
                      setLoadingAPI(true);
                      AladhanAPI.clearCachedData();
                      let latitude = lat;
                      let longitude = lon;
                      let finalName = displayName || (country ? `${city}, ${country}` : city);

                      if (latitude === undefined || longitude === undefined || isNaN(latitude) || isNaN(longitude)) {
                        const coords = await GeocodingService.getCityCoordinates(city, country);
                        latitude = coords.latitude;
                        longitude = coords.longitude;
                        if (coords.displayName) finalName = coords.displayName;
                      }

                      // Auto-recommend regional calculation method (e.g. Karachi for IN/PK, Umm al-Qura for SA, ISNA for US/CA)
                      const { getRecommendedPrayerMethod } = await import('@/lib/prayer-method-recommendation');
                      const recMethod = getRecommendedPrayerMethod(countryCode);

                      const result = await AladhanAPI.getTodaysPrayerTimes(latitude, longitude, recMethod.id);
                      const finalTimezone = tz || result?.timezone;
                      location.setLocation(latitude, longitude, finalName, finalTimezone);
                      await prayerTimesHook.setManualLocation(city, country);
                      handleCloseModal();
                      toast({
                        title: "Location Updated",
                        description: `${finalName} • ${recMethod.name.split(',')[0]} (${finalTimezone || 'Auto'})`
                      });
                    } catch (err) {
                      toast({ title: "Selection Failed", description: "Could not set location. Please try again.", variant: "destructive" });
                    } finally {
                      setLoadingAPI(false);
                    }
                  }}
                  isLoading={prayerTimesHook.isLoading || loadingAPI}
                />

                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCloseModal}
                  className="w-full mt-2 h-11 rounded-2xl font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border)] bg-[var(--surface-2)]"
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Content */}
      <div className="flex-1 px-5 pb-4 safe-top space-y-3 max-w-lg mx-auto w-full relative z-10" style={{ paddingTop: 'calc(var(--safe-top) + 12px)' }}>

        {/* ── Top Bar ── */}
        <div className="flex items-center justify-between pt-4 gap-2">
          {/* Location pill (min-w guarantees city label never squeezes to 1 letter) */}
          <button
            onClick={onLocationClick}
            className="flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-full transition-all active:scale-95 border min-w-[120px] flex-1 max-w-[235px]"
            style={{ background: 'var(--accent-soft)', borderColor: 'var(--border)' }}
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-text)' }} />
            <span className="text-xs font-semibold truncate text-foreground/85">
              {locationLabel}
            </span>
            <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />
          </button>

          {/* Right actions: Qibla bearing pill + Notification bell */}
          <div className="flex items-center gap-2 shrink-0">
            {qiblaBearing !== null && (
              <button
                type="button"
                onClick={() => navigate('/qibla')}
                className="flex items-center gap-1 rounded-full transition-all active:scale-95 border font-bold shrink-0 whitespace-nowrap"
                style={{
                  background: 'var(--surface-2)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-primary)',
                  fontSize: '0.76rem',
                  padding: '6px 10px',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
                title="Open Qibla Compass"
                aria-label={`Qibla direction ${qiblaBearing} degrees`}
              >
                <Compass className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span dir="ltr" className="whitespace-nowrap font-mono inline-block">{qiblaBearing}°</span>
              </button>
            )}

            {/* Notification bell */}
            <button
              onClick={onNotificationClick}
              className="w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-90 bg-muted/60 border border-border shrink-0"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4 text-foreground/60" />
            </button>
          </div>
        </div>

        {/* Zero-CLS overlay P1 slow-sync status chip anchored below Top Bar */}
        {slowSyncing && (
          <div className="!mt-0 relative h-0 overflow-visible flex justify-end pointer-events-none z-20">
            <span
              data-testid="syncing-alarms-chip"
              className="absolute right-0 -top-2 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap shrink-0 shadow-sm"
              style={{
                background: 'var(--surface-2)',
                borderColor: 'var(--border)',
                color: 'var(--accent-text)',
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full animate-pulse bg-[var(--accent)]" />
              Syncing alarms...
            </span>
          </div>
        )}

        {/* ── Update Available Banner ── */}
        <UpdateBanner />

        {/* ── Hero Time & Date / Clock Styles ── */}
        <ClockHero
          hijriDate={hijriDate}
          timeFormat={timeFormat}
          nextPrayer={nextPrayer}
          previousPrayer={previousPrayer}
          prayers={prayers}
        />

        {/* ── Seasonal 1 Rajab → Eid al-Fitr Ramadan Entry Pill (Frame-1 Synchronous, CLS=0) ── */}
        {hijriSeasonData && (
          <button
            type="button"
            data-testid="home-seasonal-ramadan-pill"
            onClick={() => navigate("/ramadan")}
            className="w-full h-10 px-3.5 rounded-2xl border flex items-center justify-between gap-2 text-start transition-colors hover:opacity-95 active:scale-[0.99] cursor-pointer"
            style={{
              background: "var(--surface)",
              borderColor: "var(--accent)",
              color: "var(--text-primary)",
            }}
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Moon className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent-text)" }} />
              <span className="text-xs font-bold truncate">
                {language === "ur"
                  ? hijriSeasonData.summary.isRamadan
                    ? `رمضان المبارک · دن ${hijriSeasonData.summary.ramadanDay} · رمضان موڈ`
                    : hijriSeasonData.month === 10
                      ? "عید الفطر مبارک · رمضان و عید موڈ"
                      : `رمضان موڈ · ${hijriSeasonData.summary.daysUntilRamadan} دن باقی`
                  : hijriSeasonData.summary.isRamadan
                    ? `Ramadan Mubarak · Day ${hijriSeasonData.summary.ramadanDay}`
                    : hijriSeasonData.month === 10
                      ? "Eid al-Fitr Mubarak · Ramadan Mode"
                      : `Ramadan Mode · ${hijriSeasonData.summary.daysUntilRamadan}d left`}
              </span>
            </div>
            <span
              className="text-[10px] font-bold uppercase tracking-wider shrink-0 flex items-center gap-0.5 px-2 py-0.5 rounded-full"
              style={{ background: "var(--accent-soft)", color: "var(--accent-text)" }}
            >
              {language === "ur" ? "کھولیں" : "Open"}
              <ChevronRight className={`w-3 h-3 ${isRTL ? "rotate-180" : ""}`} />
            </span>
          </button>
        )}

        {/* ── Region-Aware One-Time Hijri Basis Nudge (IN/PK) ── */}
        <HijriBasisNudgeCard />

        {/* ── One-Time Location Reset Repair Card ── */}
        {showLocationResetCard && (
          <div
            role="status"
            data-testid="location-reset-card"
            className="rounded-2xl border p-3.5 flex items-center justify-between gap-2.5"
            style={{
              background: 'var(--accent-soft)',
              borderColor: 'var(--accent)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-[var(--accent)]" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold leading-snug">
                  Location reset detected - re-confirm your city
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      dismissLocationResetCard();
                      onLocationClick?.();
                    }}
                    className="h-7 px-3 rounded-lg text-[11px] font-bold bg-[var(--accent)] text-[var(--on-accent)] hover:opacity-90"
                  >
                    Change City
                  </Button>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissLocationResetCard}
              aria-label="Dismiss location reset notice"
              className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-2)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ── High-Visibility Top-of-Screen Persistent Qaza Reminder & 1-Tap Makeup Banner ── */}
        <TopQazaReminderBanner
          prayers={prayers}
          timeFormat={timeFormat}
        />

        {/* ── Dynamic Widgets Container ── */}
        <div className="space-y-3">
          {jumuahWindow.isActive && (
            <JumuahSunnahCard
              windowState={jumuahWindow}
              state={jumuahState}
              language={language}
              isRTL={isRTL}
            />
          )}
          {widgets
            .filter(w => w.visible)
            .sort((a, b) => a.order - b.order)
            .map(widget => {
              switch (widget.id) {
                case 'prayer-times': {
                  return (
                    <m.section
                      key={widget.id}
                      {...motionProps({
                        initial: { opacity: 0, y: 8 },
                        animate: { opacity: 1, y: 0 },
                        transition: { duration: 0.2, ease: 'easeOut' }
                      })}
                      className="w-full"
                    >
                      <PrayerTimesSection
                        nextPrayer={nextPrayer}
                        previousPrayer={previousPrayer}
                        prayers={prayers}
                        suhoorIftaar={suhoorIftaar}
                        onLocationClick={onLocationClick}
                        locationLabel={locationLabel}
                      />
                    </m.section>
                  );
                }

                case 'salah-tracker': {
                  return (
                    <DailySalahCard
                      key={widget.id}
                      widgetId={widget.id}
                      prayers={prayers}
                      todayWorship={todayWorship}
                      ui={ui}
                      isRTL={isRTL}
                      onNavigateToSalahTracker={handleNavigateToSalahTracker}
                      onNavigateToStats={handleNavigateToStats}
                      motionProps={motionProps}
                    />
                  );
                }

                case 'daily-ayah':
                  return (
                    <m.div
                      key={widget.id}
                      {...motionProps({
                        initial: { opacity: 0, y: 8 },
                        animate: { opacity: 1, y: 0 },
                        transition: { duration: 0.2, ease: 'easeOut' }
                      })}
                    >
                      <Suspense fallback={<WidgetFallback tall />}><EnhancedDailyAyah /></Suspense>
                    </m.div>
                  );

                case 'daily-hadith':
                  return (
                    <m.div
                      key={widget.id}
                      {...motionProps({
                        initial: { opacity: 0, y: 8 },
                        animate: { opacity: 1, y: 0 },
                        transition: { duration: 0.2, ease: 'easeOut' }
                      })}
                    >
                      <Suspense fallback={<WidgetFallback tall />}><EnhancedDailyHadith /></Suspense>
                    </m.div>
                  );

                case 'qibla-quick':
                  return (
                    <m.div
                      key={widget.id}
                      {...motionProps({
                        initial: { opacity: 0, y: 8 },
                        animate: { opacity: 1, y: 0 },
                        transition: { duration: 0.2, ease: 'easeOut' }
                      })}
                    >
                      <Suspense fallback={<WidgetFallback />}><QiblaQuickWidget /></Suspense>
                    </m.div>
                  );

                case 'tasbeeh-quick':
                  return (
                    <m.div
                      key={widget.id}
                      {...motionProps({
                        initial: { opacity: 0, y: 8 },
                        animate: { opacity: 1, y: 0 },
                        transition: { duration: 0.2, ease: 'easeOut' }
                      })}
                    >
                      <Suspense fallback={<WidgetFallback />}><TasbeehQuickWidget /></Suspense>
                    </m.div>
                  );

                case 'ramadan':
                  return (
                    <m.div
                      key={widget.id}
                      {...motionProps({
                        initial: { opacity: 0, y: 8 },
                        animate: { opacity: 1, y: 0 },
                        transition: { duration: 0.2, ease: 'easeOut' }
                      })}
                    >
                      <Suspense fallback={<WidgetFallback />}>
                        <RamadanWidget
                          isRamadan={isRamadan}
                          ramadanDay={ramadanDay}
                          prayerTimesWithEnd={prayerTimesHook?.prayerTimesWithEnd || null}
                          timeFormat={timeFormat}
                        />
                      </Suspense>
                    </m.div>
                  );

                case 'weekly-chart':
                  return (
                    <m.div
                      key={widget.id}
                      {...motionProps({
                        initial: { opacity: 0, y: 8 },
                        animate: { opacity: 1, y: 0 },
                        transition: { duration: 0.2, ease: 'easeOut' }
                      })}
                    >
                      <Suspense fallback={<WidgetFallback />}><WeeklySalahChart /></Suspense>
                    </m.div>
                  );

                case 'quran-progress':
                  return (
                    <m.div
                      key={widget.id}
                      {...motionProps({
                        initial: { opacity: 0, y: 8 },
                        animate: { opacity: 1, y: 0 },
                        transition: { duration: 0.2, ease: 'easeOut' }
                      })}
                    >
                      <Suspense fallback={<WidgetFallback />}><QuranProgressWidget /></Suspense>
                    </m.div>
                  );

                case 'islamic-events':
                  return (
                    <m.div
                      key={widget.id}
                      {...motionProps({
                        initial: { opacity: 0, y: 8 },
                        animate: { opacity: 1, y: 0 },
                        transition: { duration: 0.2, ease: 'easeOut' }
                      })}
                    >
                      <Suspense fallback={<WidgetFallback />}><IslamicEventsWidget /></Suspense>
                    </m.div>
                  );

                case 'prayer-stats':
                  return (
                    <m.div
                      key={widget.id}
                      {...motionProps({
                        initial: { opacity: 0, y: 8 },
                        animate: { opacity: 1, y: 0 },
                        transition: { duration: 0.2, ease: 'easeOut' }
                      })}
                    >
                      <Suspense fallback={<WidgetFallback />}><PrayerStatsWidget /></Suspense>
                    </m.div>
                  );

                case 'qaza-tracker':
                  return (
                    <m.div
                      key={widget.id}
                      {...motionProps({
                        initial: { opacity: 0, y: 8 },
                        animate: { opacity: 1, y: 0 },
                        transition: { duration: 0.2, ease: 'easeOut' }
                      })}
                    >
                      <Suspense fallback={<WidgetFallback />}><QazaTracker compact={true} /></Suspense>
                    </m.div>
                  );

                case 'dhikr-reminder':
                  return (
                    <m.div
                      key={widget.id}
                      {...motionProps({
                        initial: { opacity: 0, y: 8 },
                        animate: { opacity: 1, y: 0 },
                        transition: { duration: 0.2, ease: 'easeOut' }
                      })}
                    >
                      <Suspense fallback={<WidgetFallback />}><DhikrReminder /></Suspense>
                    </m.div>
                  );

                case 'quran-radio':
                  return (
                    <m.div
                      key={widget.id}
                      {...motionProps({
                        initial: { opacity: 0, y: 8 },
                        animate: { opacity: 1, y: 0 },
                        transition: { duration: 0.2, ease: 'easeOut' }
                      })}
                    >
                      <Suspense fallback={<WidgetFallback />}><QuranRadio /></Suspense>
                    </m.div>
                  );

                case 'remedy':
                  return (
                    <m.div
                      key={widget.id}
                      {...motionProps({
                        initial: { opacity: 0, y: 8 },
                        animate: { opacity: 1, y: 0 },
                        transition: { duration: 0.2, ease: 'easeOut' }
                      })}
                    >
                      <Suspense fallback={<WidgetFallback />}><MoodSelector /></Suspense>
                    </m.div>
                  );

                default:
                  return null;
              }
            })}
        </div>
      </div>
    </div>
  );
}

export const PremiumDashboard = memo(PremiumDashboardInner);
export default PremiumDashboard;
