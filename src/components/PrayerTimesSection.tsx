import React, { useState, useEffect, useMemo, useRef, memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Moon, Sunset, Bell, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import { getPrayerDisplayName, isMatchingPrayer } from '@/lib/prayer-utils';
import { useLanguage } from '@/contexts/LanguageContext-new';
import { useLocationState } from '@/lib/location-state';
import { OnlinePrayerAPI, type LiveDaySchedule } from '@/lib/online-prayer-api';
import { useSettings } from '@/contexts/SettingsContext';
import { formatPrayerTime } from '@/lib/time-formatter';
import { PRAYER_OFFSETS_CHANGED_EVENT } from '@/lib/prayer-offsets';
import {
  getLocalizedPrayerName,
  formatLocalizedCountdown,
  formatLocalizedAfterPrayer,
} from '@/lib/home-prayer-i18n';
import type { LanguageCode } from '@/lib/language-config';
import { cn } from '@/lib/utils';
import { evaluateMakruhState, formatCountdownRemaining, type MakruhWindowInfo } from '@/lib/makruh-times';
import { evaluateNaflPrayers } from '@/lib/nafl-prayers';
import {
  computeFullPrayerSchedule,
  getFastingWindows,
  getSuhoorPrecautionMin,
  formatFastingFormulaText,
  type FullPrayerSchedule,
} from '@/lib/prayer-times';
import { getPrimaryMasjid, type MosqueItem } from '@/lib/mosque-service';
import { convertGregorianToHijri, getStoredHijriOffset } from '@/lib/hijri-date';
import { App as CapacitorApp } from '@capacitor/app';
import { platformCapabilities } from '@/lib/platform-capabilities';

export interface PrayerItem {
  name: string;
  originalName?: string;
  time: string;
  date?: Date;
  isActive?: boolean;
  isUpcoming?: boolean;
  isCompleted?: boolean;
  onCheckIn?: () => void;
}

export interface PrayerTimesSectionProps {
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
  prayers: PrayerItem[];
  suhoorIftaar?: {
    suhoorTime: string;
    suhoorLabel: string;
    iftaarTime: string;
    iftaarLabel: string;
  };
  onLocationClick?: () => void;
  locationLabel?: string;
}

/**
 * Custom SVG icons for each waqt matching Part 3 requirements:
 * - Fajr: Dawn / Horizon sun
 * - Sunrise: Rising sun with arrow/rays
 * - Dhuhr / Jummah: Full bright sun / zenith clock
 * - Asr: Afternoon sun / partial cloud-sun
 * - Maghrib: Sunset horizon / dome icon
 * - Isha: Crescent moon & star
 */
function WaqtIcon({ name, isActive }: { name: string; isActive?: boolean }) {
  const color = isActive ? 'var(--accent-text)' : 'var(--text-secondary)';
  const lower = name.toLowerCase();

  if (lower === 'fajr') {
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="shrink-0 transition-colors duration-200"
        aria-hidden="true"
      >
        <path d="M3 18h18" />
        <path d="M12 9v5" />
        <path d="M16 14a4 4 0 0 0-8 0" />
        <path d="m4.93 10.93 1.41 1.41" />
        <path d="m17.66 12.34 1.41-1.41" />
        <path d="M12 4v2" />
      </svg>
    );
  }

  if (lower === 'sunrise') {
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="shrink-0 transition-colors duration-200"
        aria-hidden="true"
      >
        <path d="M12 2v5" />
        <path d="m9 4.5 3-2.5 3 2.5" />
        <path d="M2 18h20" />
        <path d="M16 18a4 4 0 0 0-8 0" />
        <path d="m4.93 10.93 1.41 1.41" />
        <path d="m17.66 12.34 1.41-1.41" />
      </svg>
    );
  }

  if (lower === 'dhuhr' || lower === 'jummah') {
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="shrink-0 transition-colors duration-200"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2" />
        <path d="M12 20v2" />
        <path d="m4.93 4.93 1.41 1.41" />
        <path d="m17.66 17.66 1.41 1.41" />
        <path d="M2 12h2" />
        <path d="M20 12h2" />
        <path d="m6.34 17.66-1.41 1.41" />
        <path d="m19.07 4.93-1.41 1.41" />
      </svg>
    );
  }

  if (lower === 'asr') {
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="shrink-0 transition-colors duration-200"
        aria-hidden="true"
      >
        <path d="M12 2v2" />
        <path d="m4.93 4.93 1.41 1.41" />
        <path d="M20 12h2" />
        <path d="m19.07 4.93-1.41 1.41" />
        <path d="M15.95 8.05a5 5 0 0 0-7.07 1.07" />
        <path d="M17.5 19H9a5 5 0 0 1-5-5 5 5 0 0 1 4.5-4.95A6 6 0 0 1 18 10a4 4 0 0 1 3.5 4 4 4 0 0 1-4 5z" />
      </svg>
    );
  }

  if (lower === 'maghrib') {
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="shrink-0 transition-colors duration-200"
        aria-hidden="true"
      >
        <path d="M12 10v4" />
        <path d="m9 12 3 2 3-2" />
        <path d="m4.93 10.93 1.41 1.41" />
        <path d="M2 18h20" />
        <path d="m19.07 10.93-1.41 1.41" />
        <path d="M16 18a4 4 0 0 0-8 0" />
      </svg>
    );
  }

  // Isha
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0 transition-colors duration-200"
      aria-hidden="true"
    >
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
      <path d="M19 3v4M17 5h4" strokeWidth="1.5" />
    </svg>
  );
}

/**
 * Subtle Mosque Silhouette Vector background art for Top Hero Card (Part 1.2).
 * Tints dynamically to var(--accent) across all 5 dark themes at 0.12 opacity.
 */
function MosqueSilhouette() {
  return (
    <div
      className="absolute bottom-0 right-0 pointer-events-none select-none overflow-hidden"
      style={{
        width: '180px',
        height: '110px',
        opacity: 0.12,
        color: 'var(--accent)',
      }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 240 140"
        fill="currentColor"
        className="w-full h-full object-contain object-bottom"
        preserveAspectRatio="xMaxYMax meet"
      >
        {/* Left Minaret */}
        <path d="M22 140V50h2V44h-2V30l4-14 4 14v14h-2v6h2v90h-8z" />
        <path d="M18 78h16v3H18zm2-30h12v3H20z" />
        <circle cx="26" cy="12" r="2.5" />
        <path d="M26 14v-5" stroke="currentColor" strokeWidth="1" />

        {/* Small Left Dome */}
        <path d="M50 140V96c0-14 12-24 24-24s24 10 24 24v44H50z" />
        <path d="M74 72V64" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="74" cy="62" r="1.5" />

        {/* Grand Central Dome */}
        <path d="M88 140V86c0-26 22-44 42-44s42 18 42 44v54H88z" />
        <path d="M130 42V30" stroke="currentColor" strokeWidth="2" />
        <circle cx="130" cy="27" r="3" />
        <path d="M132 25a3 3 0 1 0 0 4 2.5 2.5 0 0 1 0-4z" />

        {/* Small Right Dome */}
        <path d="M162 140V96c0-14 12-24 24-24s24 10 24 24v44h-48z" />
        <path d="M186 72V64" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="186" cy="62" r="1.5" />

        {/* Right Minaret */}
        <path d="M214 140V50h2V44h-2V30l4-14 4 14v14h-2v6h2v90h-8z" />
        <path d="M210 78h16v3h-16zm2-30h12v3h-12z" />
        <circle cx="218" cy="12" r="2.5" />
        <path d="M218 14v-5" stroke="currentColor" strokeWidth="1" />

        {/* Base Arcade */}
        <path d="M0 140h240v-10H0z" />
        <path d="M120 140v-16c0-6 4-10 10-10s10 4 10 10v16h-20z" opacity="0.6" />
        <path d="M64 140v-12c0-5 3-8 8-8s8 3 8 8v12h-16z" opacity="0.5" />
        <path d="M178 140v-12c0-5 3-8 8-8s8 3 8 8v12h-16z" opacity="0.5" />
      </svg>
    </div>
  );
}

/**
 * Formats countdown string from target Date object cleanly with no jitter and full 8-language localization.
 */
function useCountdownText(targetTime?: Date | null, lang: LanguageCode = 'en'): string {
  const [text, setText] = useState<string>(() => {
    if (!targetTime) return 'In --';
    const diff = targetTime.getTime() - Date.now();
    return formatLocalizedCountdown(diff, lang);
  });

  useEffect(() => {
    if (!targetTime) {
      setText('In --');
      return;
    }

    let intervalId: ReturnType<typeof setInterval> | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const update = () => {
      const diff = targetTime.getTime() - Date.now();
      setText(formatLocalizedCountdown(diff, lang));
    };

    update();

    // Align to the next minute boundary, then tick once per minute
    const now = new Date();
    const delayToNextMinute = (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 50;

    timeoutId = setTimeout(() => {
      update();
      intervalId = setInterval(update, 60000);
    }, delayToNextMinute);

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        update();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      if (intervalId) clearInterval(intervalId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [targetTime, lang]);

  return text;
}

const MakruhCountdownText: React.FC<{ activeWindow: MakruhWindowInfo }> = memo(({ activeWindow }) => {
  const [formatted, setFormatted] = useState(() => {
    const d = new Date();
    const nowSec = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
    return formatCountdownRemaining(Math.max(0, activeWindow.endSecondsOfDay - nowSec));
  });

  useEffect(() => {
    let timerId: ReturnType<typeof setInterval> | null = null;
    const tick = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const d = new Date();
      const nowSec = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
      setFormatted(formatCountdownRemaining(Math.max(0, activeWindow.endSecondsOfDay - nowSec)));
    };

    tick();
    timerId = setInterval(tick, 1000);

    const handleVisibility = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      if (timerId !== null) clearInterval(timerId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [activeWindow.endSecondsOfDay]);

  return <span dir="ltr">{formatted}</span>;
});

MakruhCountdownText.displayName = 'MakruhCountdownText';

const MakruhRowBadge: React.FC = memo(() => {
  return (
    <span
      style={{
        fontSize: '0.60rem',
        fontWeight: 800,
        padding: '1.5px 7px',
        lineHeight: 1.25,
        borderRadius: '9999px',
        whiteSpace: 'nowrap',
        flexShrink: 0,
        background: 'rgba(239, 68, 68, 0.28)',
        border: '1px solid #EF4444',
        color: '#FEE2E2',
        boxShadow: '0 0 8px rgba(239, 68, 68, 0.40)',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        position: 'static',
      }}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-[#FF1E1E] makruh-red-dot-blink shrink-0" />
      <span>MAKRUH</span>
    </span>
  );
});

MakruhRowBadge.displayName = 'MakruhRowBadge';

export const PrayerTimesSectionComponent: React.FC<PrayerTimesSectionProps> = ({
  nextPrayer,
  previousPrayer,
  prayers,
  suhoorIftaar,
  onLocationClick,
  locationLabel,
}) => {
  const navigate = useNavigate();
  const { ui, isRTL, language } = useLanguage();
  const location = useLocationState();
  const { timeFormat } = useSettings();

  const [selectedDateOffset, setSelectedDateOffset] = useState<number>(0);
  const [offsetSchedule, setOffsetSchedule] = useState<LiveDaySchedule | null>(null);
  const [refreshKey, setRefreshKey] = useState<number>(0);
  const [primaryMasjid, setPrimaryMasjid] = useState<MosqueItem | null>(() => getPrimaryMasjid());

  // Subscribe to offset changes and primary masjid changes
  useEffect(() => {
    const handleOffsetsChange = () => {
      setRefreshKey(k => k + 1);
    };
    const handleMasjidChange = () => {
      setPrimaryMasjid(getPrimaryMasjid());
    };
    window.addEventListener('prayer-offsets-changed', handleOffsetsChange);
    window.addEventListener(PRAYER_OFFSETS_CHANGED_EVENT, handleOffsetsChange);
    window.addEventListener('hijri-date-offset-changed', handleOffsetsChange);
    window.addEventListener('noor-primary-masjid-changed', handleMasjidChange);
    window.addEventListener('storage', handleMasjidChange);
    window.addEventListener('focus', handleOffsetsChange);
    return () => {
      window.removeEventListener('prayer-offsets-changed', handleOffsetsChange);
      window.removeEventListener(PRAYER_OFFSETS_CHANGED_EVENT, handleOffsetsChange);
      window.removeEventListener('hijri-date-offset-changed', handleOffsetsChange);
      window.removeEventListener('noor-primary-masjid-changed', handleMasjidChange);
      window.removeEventListener('storage', handleMasjidChange);
      window.removeEventListener('focus', handleOffsetsChange);
    };
  }, []);

  const viewedDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + selectedDateOffset);
    return d;
  }, [selectedDateOffset]);

  useEffect(() => {
    let isCancelled = false;
    if (location.latitude && location.longitude) {
      OnlinePrayerAPI.fetchLiveDayTimings(viewedDate, location.latitude, location.longitude)
        .then((sched) => {
          if (!isCancelled) setOffsetSchedule(sched);
        })
        .catch(() => {
          // Keep offline or previous schedule gracefully
        });
    }
    return () => {
      isCancelled = true;
    };
  }, [selectedDateOffset, viewedDate, location.latitude, location.longitude, refreshKey]);

  const dateSwitcherLabel = useMemo(() => {
    const monthShort = viewedDate.toLocaleString('en-US', { month: 'short' });
    const dayNum = viewedDate.getDate();
    let hijriPart = '';

    const offset = getStoredHijriOffset();
    const unified = convertGregorianToHijri(viewedDate, offset);
    if (unified) {
      hijriPart = ` • ${unified.hijriDay} ${unified.hijriMonthEn}`;
    }

    if (selectedDateOffset === 0) return `${ui.today}, ${monthShort} ${dayNum}${hijriPart}`;
    if (selectedDateOffset === -1) return `Yesterday, ${monthShort} ${dayNum}${hijriPart}`;
    if (selectedDateOffset === 1) return `${ui.tomorrow}, ${monthShort} ${dayNum}${hijriPart}`;
    const weekday = viewedDate.toLocaleString('en-US', { weekday: 'short' });
    return `${weekday}, ${monthShort} ${dayNum}${hijriPart}`;
  }, [selectedDateOffset, viewedDate, offsetSchedule, ui, refreshKey]);

  // Compute authenticated full prayer schedule for Qaza end times and Sunnah times
  const fullSchedule = useMemo(() => {
    if (!location.latitude || !location.longitude) return null;
    try {
      return computeFullPrayerSchedule(
        viewedDate,
        location.latitude,
        location.longitude,
        {
          is24h: timeFormat === '24' || timeFormat === '24h',
        }
      );
    } catch {
      return null;
    }
  }, [viewedDate, location.latitude, location.longitude, timeFormat, refreshKey]);

  const displayedPrayers = useMemo(() => {
    void refreshKey;
    let list: PrayerItem[] = [];
    if (selectedDateOffset === 0 && prayers.length > 0) {
      list = prayers;
    } else if (offsetSchedule) {
      const t = offsetSchedule.timings;
      list = [
        { name: 'Fajr', time: formatPrayerTime(t.Fajr, timeFormat), date: viewedDate, originalName: 'Fajr' },
        { name: 'Sunrise', time: formatPrayerTime(t.Sunrise, timeFormat), date: viewedDate, originalName: 'Sunrise' },
        { name: 'Dhuhr', time: formatPrayerTime(t.Dhuhr, timeFormat), date: viewedDate, originalName: 'Dhuhr' },
        { name: 'Asr', time: formatPrayerTime(t.Asr, timeFormat), date: viewedDate, originalName: 'Asr' },
        { name: 'Maghrib', time: formatPrayerTime(t.Maghrib, timeFormat), date: viewedDate, originalName: 'Maghrib' },
        { name: 'Isha', time: formatPrayerTime(t.Isha, timeFormat), date: viewedDate, originalName: 'Isha' },
      ];
    } else {
      list = prayers;
    }

    // Invariant Guard: When fullSchedule is present, ensure Asr row time strictly honors active madhab
    if (fullSchedule?.fardPrayers && list.length > 0) {
      const schedAsr = fullSchedule.fardPrayers.find((p) => p.id === 'asr');
      if (schedAsr) {
        list = list.map((p) => {
          const lower = (p.originalName || p.name).toLowerCase();
          if (lower === 'asr') {
            return {
              ...p,
              time: schedAsr.startTimeFormatted,
            };
          }
          return p;
        });
      }
    }

    return list;
  }, [selectedDateOffset, offsetSchedule, prayers, viewedDate, timeFormat, refreshKey, fullSchedule]);

  // Exact Next-Boundary Scheduler (Part 1A item 4):
  // Derives the state from existing prayer times and schedules ONE timeout for the exact next boundary:
  // (next prayer start, the end of a Makruh window, or next minute change, whichever is first).
  // Reschedules after each fire, on resume, and on device time / timezone change.
  const [boundaryKey, setBoundaryKey] = useState<number>(0);
  const tf: '12h' | '24h' = timeFormat === '24' || timeFormat === '24h' ? '24h' : '12h';

  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let isCancelled = false;

    const scheduleNext = () => {
      if (isCancelled) return;
      if (typeof document !== 'undefined' && document.hidden) return;

      const currentDate = new Date();
      const nowMs = currentDate.getTime();

      // Candidate 1: Next minute boundary (+50ms safety buffer)
      const nextMinuteMs = nowMs + ((60 - currentDate.getSeconds()) * 1000 - currentDate.getMilliseconds() + 50);
      const candidates: number[] = [nextMinuteMs];

      // Candidate 2: Upcoming prayer start times
      if (Array.isArray(displayedPrayers)) {
        for (const p of displayedPrayers) {
          if (p?.date instanceof Date && !isNaN(p.date.getTime()) && p.date.getTime() > nowMs) {
            candidates.push(p.date.getTime() + 50);
          }
        }
      }

      // Candidate 3: Makruh windows start and end
      try {
        const currentMakruh = evaluateMakruhState(fullSchedule || displayedPrayers, currentDate, tf);
        if (currentMakruh?.activeWindow?.end instanceof Date && !isNaN(currentMakruh.activeWindow.end.getTime())) {
          candidates.push(currentMakruh.activeWindow.end.getTime() + 50);
        }
        if (Array.isArray(currentMakruh?.allWindows)) {
          for (const w of currentMakruh.allWindows) {
            if (w?.start instanceof Date && !isNaN(w.start.getTime()) && w.start.getTime() > nowMs) {
              candidates.push(w.start.getTime() + 50);
            }
          }
        }
      } catch (err) {
        console.warn('[PrayerTimesSection] Makruh boundary evaluation fallback:', err);
      }

      // Candidate 4: Nafl windows start and end
      try {
        const currentNafl = evaluateNaflPrayers(displayedPrayers, currentDate, tf);
        if (currentNafl?.activeNafl?.end instanceof Date && !isNaN(currentNafl.activeNafl.end.getTime())) {
          candidates.push(currentNafl.activeNafl.end.getTime() + 50);
        }
        if (Array.isArray(currentNafl?.prayers)) {
          for (const n of currentNafl.prayers) {
            if (n?.start instanceof Date && !isNaN(n.start.getTime()) && n.start.getTime() > nowMs) {
              candidates.push(n.start.getTime() + 50);
            }
          }
        }
      } catch (err) {
        console.warn('[PrayerTimesSection] Nafl boundary evaluation fallback:', err);
      }

      const validCandidates = candidates.filter((c) => Number.isFinite(c) && c > nowMs);
      const earliestTarget = validCandidates.length > 0 ? Math.min(...validCandidates) : nextMinuteMs;
      const rawDelay = earliestTarget - nowMs;
      const delay = Number.isFinite(rawDelay) ? Math.max(1000, rawDelay) : 60000;

      timerId = setTimeout(() => {
        setBoundaryKey((k) => k + 1);
      }, delay);
    };

    scheduleNext();

    const handleResume = () => {
      setBoundaryKey((k) => k + 1);
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) handleResume();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let appStateHandle: { remove: () => void } | null = null;
    if (platformCapabilities.isNativeAndroid) {
      CapacitorApp.addListener('appStateChange', (state) => {
        if (state.isActive) handleResume();
      }).then((handle) => {
        appStateHandle = handle;
      }).catch(() => {
        // Safe listener fallback
      });
    }

    window.addEventListener('timeupdate', handleResume);
    window.addEventListener('timezonechange', handleResume);

    return () => {
      isCancelled = true;
      if (timerId !== null) clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('timeupdate', handleResume);
      window.removeEventListener('timezonechange', handleResume);
      if (appStateHandle) {
        try {
          appStateHandle.remove();
        } catch {
          // Safe removal fallback
        }
      }
    };
  }, [displayedPrayers, selectedDateOffset, tf, boundaryKey]);

  const now = useMemo(() => new Date(), [boundaryKey]);

  const makruhState = useMemo(() => {
    return evaluateMakruhState(
      fullSchedule || displayedPrayers,
      now,
      timeFormat === '24' || timeFormat === '24h' ? '24h' : '12h'
    );
  }, [fullSchedule, displayedPrayers, now, timeFormat]);

  // Dev-only invariant guard: Verify active Sunset Makruh window === Reference Schedule Sunset Makruh window (0-minute mismatch guaranteed)
  if (process.env.NODE_ENV !== 'production' && fullSchedule) {
    const activeGhurub = makruhState.allWindows.find((w) => w.id === 'ghurub');
    const refSunset = fullSchedule.makruhWindows.find((w) => w.id === 'sunset');
    if (activeGhurub && refSunset) {
      console.assert(
        Math.abs(activeGhurub.start.getTime() - refSunset.start.getTime()) < 1000 &&
        Math.abs(activeGhurub.end.getTime() - refSunset.end.getTime()) < 1000,
        `[Makruh Invariant Guard] Sunset Makruh mismatch! Active: ${activeGhurub.startFormatted}-${activeGhurub.endFormatted}, Ref: ${refSunset.startFormatted}-${refSunset.endFormatted}`
      );
    }
  }

  const isMakruhActive = Boolean(
    selectedDateOffset === 0 && makruhState.isMakruhNow && makruhState.activeWindow
  );

  const naflState = useMemo(() => {
    return evaluateNaflPrayers(
      displayedPrayers,
      now,
      timeFormat === '24' || timeFormat === '24h' ? '24h' : '12h'
    );
  }, [displayedPrayers, now, timeFormat]);

  const [showAllNafl, setShowAllNafl] = useState(false);

  // Map each fard prayer to its exact Qaza end time and alternate Asr
  const fardPrayerMeta = useMemo(() => {
    const meta: Record<string, { endTimeFormatted: string; alternateAsrText?: string }> = {};

    if (fullSchedule?.fardPrayers) {
      for (const fp of fullSchedule.fardPrayers) {
        meta[fp.id] = {
          endTimeFormatted: fp.endTimeFormatted,
          alternateAsrText: fp.alternateAsrFormatted ? `${fp.alternateMadhabLabel} ${fp.alternateAsrFormatted}` : undefined,
        };
      }
      const asrItem = fullSchedule.fardPrayers.find((p) => p.id === 'asr');
      if (asrItem?.alternateAsrFormatted && fullSchedule.activeMadhab === 'hanafi') {
        meta['dhuhr'] = {
          ...meta['dhuhr'],
          alternateAsrText: `${asrItem.alternateMadhabLabel} ${asrItem.alternateAsrFormatted}`,
        };
      }
    }

    // Direct alignment based on displayedPrayers to eliminate 04:18 vs 04:17 1-min discrepancy
    const findTime = (name: string) => {
      const found = displayedPrayers.find(p => (p.originalName || p.name).toLowerCase() === name.toLowerCase());
      return found?.time;
    };

    const sunriseT = findTime('sunrise');
    const asrT = findTime('asr');
    const maghribT = findTime('maghrib');
    const ishaT = findTime('isha');
    const fajrT = findTime('fajr');

    // Fajr ends at Sunrise
    if (sunriseT) meta['fajr'] = { ...meta['fajr'], endTimeFormatted: sunriseT };
    // Dhuhr / Jummah Ends EXACTLY when Asr starts (eliminates 04:18 vs 04:17 1-min discrepancy)
    if (asrT) meta['dhuhr'] = { ...meta['dhuhr'], endTimeFormatted: asrT };
    // Asr ends at exact astronomical Sunset (from fullSchedule, NOT Maghrib +3m)
    const asrItem = fullSchedule?.fardPrayers.find((p) => p.id === 'asr');
    if (asrItem?.endTimeFormatted) {
      meta['asr'] = { ...meta['asr'], endTimeFormatted: asrItem.endTimeFormatted };
    } else if (maghribT) {
      meta['asr'] = { ...meta['asr'], endTimeFormatted: maghribT };
    }
    // Maghrib ends at Isha
    if (ishaT) meta['maghrib'] = { ...meta['maghrib'], endTimeFormatted: ishaT };
    // Isha ends at tomorrow Fajr (or fallback today Fajr)
    if (fajrT && !meta['isha']) meta['isha'] = { ...meta['isha'], endTimeFormatted: fajrT };

    return meta;
  }, [fullSchedule, displayedPrayers]);

  // Active Fard prayer and remaining time before Qaza
  const activeFardPrayer = useMemo(() => {
    if (selectedDateOffset !== 0) return null;
    return fullSchedule?.fardPrayers.find(p => p.isCurrent) || null;
  }, [selectedDateOffset, fullSchedule]);

  // Notification status check for bell styling
  const [notificationsEnabled] = useState(() => {
    return localStorage.getItem('prayer-notifications-enabled') !== 'false';
  });

  const countdownText = useCountdownText(nextPrayer.targetTime, language);

  // Resolved Display Name for Next Prayer (ensures Friday Dhuhr is "Jummah", localized)
  const resolvedNextDisplayName = useMemo(() => {
    const raw = getPrayerDisplayName(nextPrayer.name, nextPrayer.targetTime || new Date());
    return getLocalizedPrayerName(raw, language);
  }, [nextPrayer.name, nextPrayer.targetTime, language]);

  // Match prayer time with the floating prayer list row to guarantee 100% AM/PM consistency
  const matchingPrayer = useMemo(() => {
    return prayers.find(
      (p) =>
        isMatchingPrayer(p.name, nextPrayer.name) ||
        isMatchingPrayer(p.originalName, nextPrayer.name) ||
        isMatchingPrayer(getPrayerDisplayName(p.name, p.date), resolvedNextDisplayName)
    );
  }, [prayers, nextPrayer.name, resolvedNextDisplayName]);

  const heroDisplayTime = matchingPrayer?.time || nextPrayer.time || '--:--';

  // Dynamic progress clamping between 5% and 100%
  const progressPercent = useMemo(() => {
    const raw = nextPrayer.progress > 1 ? nextPrayer.progress : nextPrayer.progress * 100;
    if (isNaN(raw) || raw <= 0) return 5;
    return Math.min(100, Math.max(5, Math.round(raw)));
  }, [nextPrayer.progress]);

  // Derive Suhoor & Iftaar data via single shared getFastingWindows helper
  const [suhoorPrecautionMin, setSuhoorPrecautionMinState] = useState<number>(() => getSuhoorPrecautionMin());

  useEffect(() => {
    const syncPrecaution = () => setSuhoorPrecautionMinState(getSuhoorPrecautionMin());
    window.addEventListener('suhoor-precaution-changed', syncPrecaution);
    window.addEventListener(PRAYER_OFFSETS_CHANGED_EVENT, syncPrecaution);
    return () => {
      window.removeEventListener('suhoor-precaution-changed', syncPrecaution);
      window.removeEventListener(PRAYER_OFFSETS_CHANGED_EVENT, syncPrecaution);
    };
  }, []);

  const fajrPrayer = useMemo(() => {
    return prayers.find(p => (p.originalName || p.name).toLowerCase() === 'fajr');
  }, [prayers]);

  const maghribPrayer = useMemo(() => {
    return prayers.find(p => (p.originalName || p.name).toLowerCase() === 'maghrib');
  }, [prayers]);

  const computedFastWindows = useMemo(() => {
    if (!location.latitude || !location.longitude) return null;
    if (!fajrPrayer && !maghribPrayer && !suhoorIftaar) return null;
    return getFastingWindows(
      new Date(),
      { latitude: location.latitude, longitude: location.longitude },
      {
        fajr: fajrPrayer?.date || fajrPrayer?.time,
        maghrib: maghribPrayer?.date || maghribPrayer?.time,
        precautionMinutes: suhoorPrecautionMin,
        is24h: timeFormat === '24h',
      }
    );
  }, [location.latitude, location.longitude, fajrPrayer, maghribPrayer, suhoorIftaar, suhoorPrecautionMin, timeFormat]);

  const suhoorTime = suhoorIftaar?.suhoorTime || computedFastWindows?.suhoorEndsFormatted || '--:--';
  const iftaarTime = suhoorIftaar?.iftaarTime || computedFastWindows?.iftarFormatted || '--:--';
  const fastingFormulaLabel = useMemo(
    () => formatFastingFormulaText(suhoorPrecautionMin, language === 'ur' ? 'ur' : 'en'),
    [suhoorPrecautionMin, language]
  );

  // Arabic calligraphy vocalized waqt mapping (Part 2)
  const WAQT_CALLIGRAPHY_MAP: Record<string, string> = {
    fajr: 'ٱلْفَجْر',
    sunrise: 'ٱلشُّرُوق',
    dhuhr: 'ٱلظُّهْر',
    jummah: 'ٱلْجُمُعَة',
    asr: 'ٱلْعَصْر',
    maghrib: 'ٱلْمَغْرِب',
    isha: 'ٱلْعِشَاء',
  };

  const baseWaqtKey = (nextPrayer.name || '')
    .toLowerCase()
    .split(' ')[0]
    .replace(/[^a-z]/g, '');
  const arabicWaqtEmblem = WAQT_CALLIGRAPHY_MAP[baseWaqtKey] || 'ٱلصَّلَاة';

  // Compact 5-waqt strip items without AM/PM suffix, fully localized
  const fiveWaqts = useMemo(() => {
    const isFriday = (nextPrayer.targetTime || new Date()).getDay() === 5;
    const slots = [
      { key: 'fajr', label: 'Fajr' },
      { key: 'dhuhr', label: isFriday ? 'Jummah' : 'Dhuhr' },
      { key: 'asr', label: 'Asr' },
      { key: 'maghrib', label: 'Maghrib' },
      { key: 'isha', label: 'Isha' },
    ];

    return slots.map((slot) => {
      const item = prayers.find((p) => {
        const lower = (p.originalName || p.name).toLowerCase();
        if (slot.key === 'dhuhr') {
          return lower === 'dhuhr' || lower === 'jummah';
        }
        return lower === slot.key;
      });

      const rawTime = item?.time || '--:--';
      const compactTime = rawTime.replace(/\s*[AaPp][Mm]$/, '').trim();
      const isActive = Boolean(
        item && (
          isMatchingPrayer(item.name, nextPrayer.name) ||
          isMatchingPrayer(item.originalName, nextPrayer.name) ||
          isMatchingPrayer(item.name, resolvedNextDisplayName)
        )
      );

      return {
        key: slot.key,
        label: getLocalizedPrayerName(slot.label, language),
        time: compactTime,
        isActive,
      };
    });
  }, [prayers, nextPrayer.name, nextPrayer.targetTime, resolvedNextDisplayName, language]);

  // Subtitle next to or below progress bar
  const remainingSubtitle = useMemo(() => {
    return countdownText;
  }, [countdownText]);

  return (
    <div className="w-full flex flex-col">
      {/* ── Section Header with Change City & Nearby Mosques ── */}
      <div className="flex items-center justify-between px-1 mb-3">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-[var(--text-secondary)]">
            {ui.prayerTimes}
          </h2>
          <div
            className="w-6 h-[3px] rounded-full mt-1.5"
            style={{ background: 'linear-gradient(90deg, var(--accent), var(--accent-2))' }}
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/mosques')}
            className="text-[11px] font-semibold flex items-center gap-1 transition-all px-2.5 py-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent-text)] hover:bg-[var(--accent-soft)] active:scale-95 cursor-pointer max-w-[150px]"
            title={primaryMasjid ? `Primary Masjid: ${primaryMasjid.name}` : "Find Nearby Mosques & Jamaat Times"}
          >
            <span className="truncate">🕌 {primaryMasjid ? primaryMasjid.name : 'Mosques'}</span>
          </button>
          {onLocationClick && (
            <button
              type="button"
              onClick={onLocationClick}
              className="text-xs font-semibold uppercase tracking-widest transition-all text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
            >
              {locationLabel ? ui.changeCity : ui.setCity}
            </button>
          )}
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════ */}
      {/* PART 1: TOP HERO CARD (MOSQUE SILHOUETTE + PROGRESS BAR)    */}
      {/* ═════════════════════════════════════════════════════════════ */}
      <div
        className="w-full select-none"
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: '20px',
          padding: '18px 20px',
          background:
            'radial-gradient(circle at 100% 0%, var(--accent-soft) 0%, transparent 60%), linear-gradient(135deg, var(--surface) 0%, var(--surface-2) 100%)',
          border: '1px solid var(--border)',
          boxShadow:
            '0 10px 30px -10px rgba(0, 0, 0, 0.45), 0 0 20px var(--accent-glow), inset 0 1px 0 var(--card-sheen-line, var(--card-sheen))',
          boxSizing: 'border-box',
        }}
      >
        {/* Subtle Mosque Silhouette Vector background art */}
        <MosqueSilhouette />

        {/* Two-Column Flex Header (Zero Overlap & Collision-Proof) */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '8px',
            position: 'relative',
            zIndex: 1,
            width: '100%',
            boxSizing: 'border-box',
          }}
        >
          {/* Left Column */}
          <div className="flex flex-col min-w-0" style={{ minWidth: 0, flex: 1 }}>
            <span
              className="font-serif capitalize tracking-wide text-sm sm:text-base leading-none mb-1 truncate"
              style={{
                color: 'var(--accent-text)',
                fontWeight: 600,
              }}
            >
              {resolvedNextDisplayName}
            </span>
            <span
              className="tabular-nums ltr-num"
              dir="ltr"
              style={{
                color: 'var(--text-primary)',
                fontSize: 'clamp(1.75rem, 7.2vw, 2.15rem)',
                lineHeight: 1.1,
                fontWeight: 700,
                whiteSpace: 'nowrap',
                letterSpacing: '-0.02em',
                direction: 'ltr',
                unicodeBidi: 'isolate',
              }}
            >
              {heroDisplayTime}
            </span>
          </div>

          {/* Right Column (Right-Aligned) */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              gap: '4px',
              flexShrink: 0,
              textAlign: 'right',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span
                style={{
                  fontSize: '1.35rem',
                  fontWeight: 700,
                  color: 'var(--accent-text)',
                  textShadow: '0 0 12px var(--accent-glow)',
                  lineHeight: 1.1,
                  fontFamily: "'Amiri', 'Traditional Arabic', 'Scheherazade New', serif",
                }}
              >
                {arabicWaqtEmblem}
              </span>
              <span
                style={{
                  background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
                  color: 'var(--on-accent)',
                  fontWeight: 700,
                  fontSize: '0.72rem',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  boxShadow: '0 2px 10px var(--accent-glow)',
                  letterSpacing: '0.06em',
                  lineHeight: 1.2,
                  display: 'inline-block',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                {ui.next}
              </span>
            </div>
            <span
              className="tabular-nums ltr-num"
              dir="ltr"
              style={{
                color: 'var(--text-primary)',
                fontSize: '0.88rem',
                fontWeight: 500,
                direction: 'ltr',
                unicodeBidi: 'isolate',
              }}
            >
              {countdownText}
            </span>
            {activeFardPrayer?.timeUntilEndFormatted && (
              <span
                className="tabular-nums ltr-num font-mono"
                dir="ltr"
                style={{
                  color: 'var(--accent-text)',
                  fontSize: '0.66rem',
                  fontWeight: 600,
                  direction: 'ltr',
                  unicodeBidi: 'isolate',
                  lineHeight: 1.1,
                  marginTop: '1px',
                }}
              >
                {activeFardPrayer.name} ends in {activeFardPrayer.timeUntilEndFormatted}
              </span>
            )}
          </div>
        </div>

        {/* Compact 5-Waqt Mini Timeline Strip Inside Hero Card (Zero Truncation at 360px) */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
            gap: '3px',
            padding: '6px 4px',
            borderRadius: '12px',
            background: 'rgba(0,0,0,0.22)',
            border: '1px solid var(--border)',
            margin: '10px 0 8px 0',
            width: '100%',
            boxSizing: 'border-box',
            position: 'relative',
            zIndex: 1,
          }}
        >
          {fiveWaqts.map((waqt) => (
            <div
              key={waqt.key}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '5px 2px',
                borderRadius: '8px',
                background: waqt.isActive ? 'var(--accent-soft)' : 'transparent',
                border: waqt.isActive ? '1px solid var(--accent)' : '1px solid transparent',
                color: waqt.isActive ? 'var(--accent-text)' : 'inherit',
                minWidth: 0,
                boxSizing: 'border-box',
                transition: 'all 0.2s ease',
              }}
            >
              <span
                style={{
                  fontSize: '0.60rem',
                  letterSpacing: '-0.01em',
                  fontWeight: 600,
                  color: waqt.isActive ? 'var(--accent-text)' : 'var(--text-secondary)',
                  whiteSpace: 'nowrap',
                  textAlign: 'center',
                  lineHeight: 1.2,
                }}
              >
                {waqt.label}
              </span>
              <span
                className="ltr-num"
                dir="ltr"
                style={{
                  fontSize: '0.66rem',
                  fontWeight: 700,
                  color: waqt.isActive ? 'var(--accent-text)' : 'var(--text-primary)',
                  whiteSpace: 'nowrap',
                  textAlign: 'center',
                  fontFamily: 'monospace',
                  lineHeight: 1.2,
                  marginTop: '1px',
                  direction: 'ltr',
                  unicodeBidi: 'isolate',
                }}
              >
                {waqt.time}
              </span>
            </div>
          ))}
        </div>

        {/* Elapsed/Remaining Progress Bar (Bottom of Hero Card) */}
        <div
          style={{
            marginTop: '8px',
            position: 'relative',
            zIndex: 1,
          }}
        >
          {/* Progress bar track */}
          <div
            style={{
              height: '6px',
              borderRadius: '999px',
              background: 'var(--surface-2)',
              overflow: 'hidden',
              width: '100%',
            }}
          >
            {/* Inner fill bar */}
            <div
              className="h-full transition-all duration-500 ease-out"
              style={{
                width: `${progressPercent}%`,
                background: 'linear-gradient(90deg, var(--accent), var(--accent-2))',
                borderRadius: '999px',
              }}
            />
          </div>

          {/* Secondary remaining timer / end-time subtitle below progress bar */}
          <div
            className="flex items-center justify-between mt-2 px-0.5"
            style={{
              color: 'var(--text-secondary)',
              fontSize: '0.75rem',
            }}
          >
            <span>
              {previousPrayer?.name ? formatLocalizedAfterPrayer(previousPrayer.name, language) : `Starts at ${nextPrayer.time}`}
            </span>
            <span dir="ltr" style={{ direction: 'ltr', unicodeBidi: 'isolate' }} className="tabular-nums font-mono">
              {remainingSubtitle}
            </span>
          </div>
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════ */}
      {/* PART 2: SUHOOR & IFTAAR / SUNRISE-SUNSET GLASS PILL         */}
      {/* ═════════════════════════════════════════════════════════════ */}
      <div
        className="w-full flex items-center justify-around gap-2 select-none"
        style={{
          marginTop: '12px',
          padding: '10px 16px',
          borderRadius: '999px',
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
        }}
      >
        {/* Left Item: Suhoor */}
        <div
          className="text-[0.82rem] min-[390px]:text-[0.85rem]"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          <Moon className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-text)' }} />
          <span style={{ color: 'var(--text-secondary)' }}>
            {ui.suhoor}
          </span>
          <span
            className="font-semibold tabular-nums shrink-0 ltr-num"
            dir="ltr"
            style={{ color: 'var(--text-primary)', direction: 'ltr', unicodeBidi: 'isolate' }}
          >
            {suhoorTime}
          </span>
        </div>

        {/* Center Divider: 1px vertical divider */}
        <div
          className="w-px shrink-0"
          style={{
            height: '16px',
            background: 'var(--border)',
          }}
        />

        {/* Right Item: Iftaar */}
        <div
          className="text-[0.82rem] min-[390px]:text-[0.85rem]"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          <Sunset className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-text)' }} />
          <span style={{ color: 'var(--text-secondary)' }}>
            {ui.iftaar}
          </span>
          <span
            className="font-semibold tabular-nums shrink-0 ltr-num"
            dir="ltr"
            style={{ color: 'var(--text-primary)', direction: 'ltr', unicodeBidi: 'isolate' }}
          >
            {iftaarTime}
          </span>
        </div>
      </div>

      <p
        className="mt-1.5 text-[10px] leading-snug text-center text-[var(--text-secondary)] px-2 break-words"
        title={fastingFormulaLabel}
        data-testid="home-fasting-formula-chip"
      >
        {fastingFormulaLabel}
      </p>

      {/* ═════════════════════════════════════════════════════════════ */}
      {/* INTERACTIVE DATE SWITCHER BAR (< YESTERDAY | TODAY | TOMORROW >) */}
      {/* ═════════════════════════════════════════════════════════════ */}
      <div
        className="w-full flex items-center justify-between px-3 py-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] mt-3.5 select-none transition-all"
        style={{
          boxShadow: 'inset 0 1px 0 var(--card-sheen-line, var(--card-sheen))',
        }}
      >
        <button
          type="button"
          onClick={() => setSelectedDateOffset((prev) => prev - 1)}
          aria-label="Previous day prayer times"
          className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] active:scale-90 transition-all shrink-0"
        >
          <ChevronLeft className={`w-4 h-4 ${isRTL ? 'rotate-180' : ''}`} />
        </button>

        <div className="flex items-center gap-2 min-w-0 px-1 text-center justify-center">
          <span className="text-xs font-bold text-[var(--text-primary)] truncate">
            {dateSwitcherLabel}
          </span>
          {selectedDateOffset !== 0 && (
            <button
              type="button"
              onClick={() => setSelectedDateOffset(0)}
              className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] text-[var(--on-accent)] shadow-sm active:scale-95 transition-all shrink-0 whitespace-nowrap"
            >
              {ui.backToToday}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setSelectedDateOffset((prev) => prev + 1)}
          aria-label="Next day prayer times"
          className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] active:scale-90 transition-all shrink-0"
        >
          <ChevronRight className={`w-4 h-4 ${isRTL ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {/* ═════════════════════════════════════════════════════════════ */}
      {/* HIGH-VISIBILITY RED BLINKING MAKRUH (PROHIBITED) ALERT CARD */}
      {/* ═════════════════════════════════════════════════════════════ */}
      {isMakruhActive && makruhState.activeWindow && (
        <div
          className="w-full mt-3.5 p-4 rounded-2xl makruh-red-blink-banner transition-all duration-300 relative overflow-hidden select-none"
          style={{
            border: '1.5px solid #EF4444',
            boxShadow: '0 0 24px rgba(239, 68, 68, 0.45)',
            background: 'rgba(239, 68, 68, 0.14)',
            boxSizing: 'border-box',
          }}
          role="alert"
          aria-live="assertive"
        >
          {/* Subtle Red Warning Accent Glow */}
          <div
            className="pointer-events-none absolute -top-10 -right-10 w-28 h-28 rounded-full bg-red-500/20 blur-xl"
            aria-hidden="true"
          />

          {/* Header Line: Blinking Dot + Prohibited Warning Badge + Live Countdown */}
          <div className="flex items-center justify-between gap-2 mb-2 relative z-10">
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[#FF1E1E] makruh-red-dot-blink shrink-0" />
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  letterSpacing: '0.03em',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
                className="uppercase text-red-200"
              >
                MAKRUH WAQT
              </span>
            </div>
            <div
              className="rounded-full text-red-100 flex items-center gap-1 font-mono tabular-nums"
              style={{
                flexShrink: 0,
                whiteSpace: 'nowrap',
                fontSize: '0.68rem',
                padding: '3px 8px',
                background: 'rgba(220, 38, 38, 0.40)',
                border: '1px solid #DC2626',
              }}
            >
              <span>Ends in</span>
              <MakruhCountdownText activeWindow={makruhState.activeWindow} />
            </div>
          </div>

          {/* Primary Titles: English + Arabic Calligraphy */}
          <div className="flex items-center justify-between gap-3 mb-2 relative z-10">
            <div className="min-w-0 flex-1">
              <div
                style={{ fontSize: '0.90rem', fontWeight: 800, color: '#FFFFFF', whiteSpace: 'nowrap' }}
                className="tracking-tight"
              >
                {makruhState.activeWindow.title}
              </div>
              <div
                style={{ fontSize: '0.74rem', color: '#FCA5A5' }}
                className="font-mono tracking-tight mt-0.5"
                dir="ltr"
              >
                {makruhState.activeWindow.startFormatted} – {makruhState.activeWindow.endFormatted}
              </div>
            </div>
            <div
              style={{
                fontSize: '1.25rem',
                flexShrink: 0,
                fontFamily: "'Amiri', 'Traditional Arabic', 'Scheherazade New', serif",
                textShadow: '0 0 10px rgba(239, 68, 68, 0.6)',
              }}
              className="font-bold text-red-200 text-right"
            >
              {makruhState.activeWindow.arabicTitle}
            </div>
          </div>

          {/* Urdu Title & Shariah Ruling in Jameel Noori Nastaliq */}
          <div
            className="pt-2 border-t border-red-500/30 text-right space-y-1 relative z-10"
            dir="rtl"
          >
            <div
              className="text-sm font-semibold text-red-200"
              style={{ fontFamily: "var(--font-urdu), 'Jameel Noori Nastaleeq', 'Noto Nastaliq Urdu', serif", lineHeight: 1.8 }}
            >
              {makruhState.activeWindow.titleUrdu}
            </div>
            <div
              className="text-xs text-red-100/90"
              style={{ fontFamily: "var(--font-urdu), 'Jameel Noori Nastaleeq', 'Noto Nastaliq Urdu', serif", lineHeight: 1.9 }}
            >
              {makruhState.activeWindow.rulingUrdu}
            </div>
          </div>

          {/* Shariah Guidance & Hadith Reference Badge (Natural 2-Line Wrap, Zero '...' Cutoff) */}
          <div className="mt-2.5 pt-2 border-t border-red-500/20 flex items-end justify-between gap-2 relative z-10">
            <span
              style={{ whiteSpace: 'normal', lineHeight: 1.4, fontSize: '0.70rem', color: '#FECACA', flex: 1 }}
            >
              {makruhState.activeWindow.ruling}
            </span>
            <span
              style={{ flexShrink: 0, alignSelf: 'flex-end' }}
              className="px-2 py-0.5 rounded-full bg-red-950/60 border border-red-500/40 font-mono text-[9px] font-bold text-red-300 shrink-0"
            >
              {makruhState.activeWindow.hadithRef}
            </span>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════ */}
      {/* PART 3: FLOATING PRAYER LIST CARDS WITH GLOWING ACTIVE STATE */}
      {/* ═════════════════════════════════════════════════════════════ */}
      <div
        className="w-full flex flex-col select-none"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          marginTop: '10px',
        }}
      >
        {displayedPrayers.length === 0 &&
          Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={`prayer-skel-${idx}`}
              aria-hidden="true"
              className="w-full h-[58px] rounded-[16px] border border-[var(--border)] bg-[var(--surface)]/70 animate-pulse"
            />
          ))}
        {displayedPrayers.map((prayer) => {
          const rawName = prayer.originalName || prayer.name;
          const canonicalName = getPrayerDisplayName(prayer.name, prayer.date);
          const localizedName = getLocalizedPrayerName(canonicalName, language);
          const lowerRaw = rawName.toLowerCase();
          const fardKey = lowerRaw === 'jummah' ? 'dhuhr' : lowerRaw;
          const isFard = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].includes(fardKey);
          const pMeta = fardPrayerMeta[fardKey];
          const isRowActive = Boolean(
            selectedDateOffset === 0 && (
              prayer.isActive ||
              isMatchingPrayer(prayer.name, nextPrayer.name) ||
              isMatchingPrayer(prayer.originalName, nextPrayer.name) ||
              isMatchingPrayer(canonicalName, nextPrayer.name) ||
              isMatchingPrayer(canonicalName, resolvedNextDisplayName)
            )
          );
          const isMakruhRow = Boolean(
            isMakruhActive &&
            makruhState.activeWindow &&
            (makruhState.activeWindow.relatedRow === rawName ||
             makruhState.activeWindow.relatedRow === prayer.name ||
             (makruhState.activeWindow.relatedRow === 'Dhuhr' && rawName.toLowerCase() === 'jummah'))
          );

          // Pinned Primary Masjid Jamaat time for this prayer
          let rowJamaatTime: string | undefined;
          if (primaryMasjid?.jamaatTimes) {
            if (fardKey === 'fajr') rowJamaatTime = primaryMasjid.jamaatTimes.fajr;
            else if (fardKey === 'dhuhr') {
              const isFriday = (prayer.date || new Date()).getDay() === 5;
              rowJamaatTime = isFriday ? (primaryMasjid.jamaatTimes.jummah || primaryMasjid.jamaatTimes.dhuhr) : primaryMasjid.jamaatTimes.dhuhr;
            } else if (fardKey === 'asr') rowJamaatTime = primaryMasjid.jamaatTimes.asr;
            else if (fardKey === 'maghrib') rowJamaatTime = primaryMasjid.jamaatTimes.maghrib;
            else if (fardKey === 'isha') rowJamaatTime = primaryMasjid.jamaatTimes.isha;
          }

          return (
            <div
              key={rawName}
              className={cn(
                "flex items-center justify-between transition-all duration-200",
                isMakruhRow && "makruh-row-red-blink"
              )}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                padding: '12px 14px',
                borderRadius: '14px',
                background: isMakruhRow
                  ? 'linear-gradient(90deg, rgba(239, 68, 68, 0.22), var(--surface))'
                  : isRowActive
                  ? 'linear-gradient(90deg, var(--accent-soft), var(--surface))'
                  : 'var(--surface)',
                border: isMakruhRow
                  ? '1.5px solid #EF4444'
                  : isRowActive
                  ? '1.5px solid var(--accent)'
                  : '1px solid var(--border)',
                boxShadow: isMakruhRow
                  ? '0 0 20px rgba(239, 68, 68, 0.55)'
                  : isRowActive
                  ? '0 0 16px var(--accent-glow)'
                  : 'none',
              }}
            >
              {/* Row Left Side: Time-of-Day Icon + Prayer Name + Inline Makruh Badge + Alternate Asr */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  minWidth: 0,
                  flex: '1 1 auto',
                }}
              >
                <WaqtIcon name={rawName} isActive={isRowActive} />
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '3px', minWidth: 0, flex: 1 }}>
                  <span
                    style={{
                      color: 'var(--text-primary)',
                      fontWeight: isRowActive ? 700 : 600,
                      fontSize: '0.95rem',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                  >
                    {localizedName}
                  </span>
                  {/* Makruh Badge sits cleanly below prayer name for zero horizontal collision */}
                  {isMakruhRow && makruhState.activeWindow && (
                    <MakruhRowBadge />
                  )}
                  {/* Primary Masjid Jamaat Time sub-line */}
                  {rowJamaatTime && (
                    <span
                      className="ltr-num font-semibold"
                      dir="ltr"
                      style={{
                        fontSize: '0.62rem',
                        color: 'var(--accent-text)',
                        whiteSpace: 'nowrap',
                        lineHeight: 1.1,
                        marginTop: '2px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                      }}
                    >
                      <span>🕌 Jamaat</span>
                      <strong className="font-mono">{rowJamaatTime}</strong>
                    </span>
                  )}
                  {/* On Asr or Dhuhr (when Hanafi is active), compact muted secondary micro-label beneath prayer name showing alternate madhab time */}
                  {(fardKey === 'asr' || (fardKey === 'dhuhr' && fullSchedule?.activeMadhab === 'hanafi')) && pMeta?.alternateAsrText && (
                    <span
                      className="ltr-num font-mono"
                      dir="ltr"
                      style={{
                        fontSize: '0.62rem',
                        color: 'var(--text-secondary)',
                        whiteSpace: 'nowrap',
                        lineHeight: 1.1,
                        marginTop: '2px',
                        unicodeBidi: 'isolate',
                        direction: 'ltr',
                      }}
                    >
                      {pMeta.alternateAsrText}
                    </span>
                  )}
                </div>
              </div>

              {/* Row Right Side: Formatted Time + Qaza Ends Time + Notification Bell Button */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  flexShrink: 0,
                  marginLeft: '8px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-end',
                    gap: '1px',
                    textAlign: 'right',
                  }}
                >
                  <span
                    className="ltr-num tabular-nums"
                    dir="ltr"
                    style={{
                      color: isMakruhRow
                        ? '#FCA5A5'
                        : isRowActive
                        ? 'var(--accent-text)'
                        : 'var(--text-primary)',
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                      fontSize: '0.90rem',
                      direction: 'ltr',
                      unicodeBidi: 'isolate',
                      lineHeight: 1.2,
                    }}
                  >
                    {prayer.time}
                  </span>
                  {/* Secondary Micro-Line: Ends HH:MM for Fard prayers */}
                  {isFard && pMeta?.endTimeFormatted && (
                    <span
                      className="ltr-num tabular-nums font-mono"
                      dir="ltr"
                      style={{
                        fontSize: '0.64rem',
                        color: 'var(--text-secondary)',
                        lineHeight: 1.1,
                        whiteSpace: 'nowrap',
                        direction: 'ltr',
                        unicodeBidi: 'isolate',
                      }}
                    >
                      Ends {pMeta.endTimeFormatted}
                    </span>
                  )}
                </div>

                {/* Per-Prayer Notification Bell Button */}
                <button
                  type="button"
                  aria-label={`Notification settings for ${localizedName}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate('/settings/notifications');
                  }}
                  className="p-1.5 rounded-full hover:bg-[var(--surface-2)] active:scale-95 transition-all"
                  style={{
                    color: isRowActive
                      ? 'var(--accent)'
                      : notificationsEnabled && rawName !== 'Sunrise'
                      ? 'var(--accent)'
                      : 'var(--text-secondary)',
                    opacity: isRowActive || (notificationsEnabled && rawName !== 'Sunrise') ? 1 : 0.5,
                  }}
                >
                  <Bell className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}

        {/* ═════════════════════════════════════════════════════════════ */}
        {/* NAFL & MUSTAHABB PRAYERS SLEEK AUTO-COLLAPSIBLE SECTION       */}
        {/* ═════════════════════════════════════════════════════════════ */}
        {naflState.prayers.length === 0 && (
          <div
            aria-hidden="true"
            className="w-full mt-3 h-[42px] rounded-2xl border border-[var(--border)] bg-[var(--surface)]/70 animate-pulse"
          />
        )}
        {naflState.prayers.length > 0 && (() => {
          const hasActive = Boolean(selectedDateOffset === 0 && naflState.hasActiveNafl && naflState.activeNafl);
          const activeItem = naflState.prayers.find((n) => selectedDateOffset === 0 && n.isActiveNow);
          const inactiveItems = naflState.prayers.filter((n) => !(selectedDateOffset === 0 && n.isActiveNow));

          const renderNaflCard = (nafl: typeof naflState.prayers[0], isActive: boolean) => (
            <div
              key={nafl.id}
              className="rounded-xl transition-all duration-200 border flex flex-col gap-1.5"
              style={{
                padding: '10px 10px',
                overflow: 'hidden',
                boxSizing: 'border-box',
                width: '100%',
                background: isActive
                  ? 'var(--accent-soft, rgba(212, 175, 55, 0.12))'
                  : 'var(--surface-2)',
                borderColor: isActive
                  ? 'var(--accent)'
                  : 'var(--border)',
                boxShadow: isActive
                  ? '0 0 14px var(--accent-glow, rgba(212, 175, 55, 0.25))'
                  : 'none',
              }}
            >
              {/* Row 1: English Name on Left, Arabic Name + Rak'at on Right */}
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-base shrink-0 select-none">{nafl.icon}</span>
                  <span
                    className="font-extrabold text-xs whitespace-nowrap"
                    style={{
                      color: isActive
                        ? 'var(--accent-text)'
                        : 'var(--text-primary)',
                    }}
                  >
                    {nafl.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className="font-arabic text-xs"
                    style={{ color: 'var(--accent-text)' }}
                    dir="rtl"
                  >
                    {nafl.arabicName}
                  </span>
                  <bdi
                    dir="ltr"
                    className="text-[10px] px-1.5 py-0.5 rounded font-semibold whitespace-nowrap ltr-num"
                    style={{
                      background: 'var(--surface)',
                      color: isActive ? 'var(--accent-text)' : 'var(--text-secondary)',
                      border: '1px solid var(--border)',
                      unicodeBidi: 'isolate',
                    }}
                  >
                    {nafl.rakaat}
                  </bdi>
                </div>
              </div>

              {/* Row 2: Window Times on Left, Active Countdown or Virtue on Right */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                  width: '100%',
                  paddingLeft: '2px',
                  minWidth: 0,
                  marginTop: '4px',
                }}
              >
                <span
                  className="font-mono tracking-tight shrink-0 ltr-num tabular-nums whitespace-nowrap"
                  dir="ltr"
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    color: isActive
                      ? 'var(--accent-text)'
                      : 'var(--text-primary)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  ⏰ {nafl.windowFormatted}
                </span>

                {isActive ? (
                  <span
                    className="font-mono rounded-full shrink-0 whitespace-nowrap animate-pulse"
                    style={{
                      background: 'var(--accent)',
                      color: 'var(--on-accent)',
                      boxShadow: '0 0 8px var(--accent-glow)',
                      fontSize: '0.62rem',
                      fontWeight: 800,
                      padding: '2px 7px',
                      borderRadius: '9999px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                    <span>{nafl.remainingFormatted} left</span>
                  </span>
                ) : (
                  <span
                    className="font-medium shrink-0 text-right whitespace-nowrap"
                    style={{
                      color: 'var(--text-secondary)',
                      opacity: 0.9,
                      fontSize: '0.68rem',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                    title={nafl.virtue}
                  >
                    {nafl.conciseVirtue}
                  </span>
                )}
              </div>
            </div>
          );

          if (!hasActive && !showAllNafl) {
            return (
              <button
                type="button"
                onClick={() => setShowAllNafl(true)}
                className="w-full mt-3 px-3.5 py-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)] transition-all flex items-center justify-between gap-2 select-none active:scale-[0.99] cursor-pointer"
                style={{
                  boxShadow: '0 4px 16px rgba(0, 0, 0, 0.18)',
                }}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
                  <span className="font-bold text-xs truncate text-[var(--text-primary)]">
                    ✨ Nafl Prayers (Ishraq, Chasht, Awwabin)
                  </span>
                </div>
                <span className="text-[10px] font-bold text-[var(--accent-text)] flex items-center gap-1 shrink-0">
                  Tap to view times <ChevronDown className="w-3 h-3" />
                </span>
              </button>
            );
          }

          return (
            <div
              className="w-full mt-3 p-3.5 sm:p-4 rounded-2xl border border-[var(--border)] transition-all select-none relative overflow-hidden"
              style={{
                background: 'var(--surface)',
                boxShadow: '0 4px 20px rgba(0, 0, 0, 0.22)',
              }}
            >
              {/* Header: Title + Active Badge / Toggle */}
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Sparkles className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
                  <span
                    className="font-extrabold tracking-wider uppercase truncate"
                    style={{ fontSize: '0.76rem', color: 'var(--accent-text)', letterSpacing: '0.05em' }}
                  >
                    NAFL PRAYERS
                  </span>
                </div>

                {hasActive ? (
                  <div
                    className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 animate-pulse"
                    style={{
                      background: 'var(--accent-soft, rgba(212, 175, 55, 0.15))',
                      border: '1px solid var(--accent)',
                      color: 'var(--accent-text)',
                    }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0" />
                    <span className="whitespace-nowrap">
                      {naflState.activeNafl?.shortName} Active Now
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAllNafl(false)}
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 flex items-center gap-1 transition-all hover:bg-[var(--surface-2)] cursor-pointer"
                    style={{
                      background: 'var(--surface-2)',
                      color: 'var(--text-secondary)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <span>Hide times</span>
                    <ChevronUp className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Prayers List */}
              <div className="space-y-2">
                {hasActive ? (
                  <>
                    {/* Prominent Active Nafl Card */}
                    {activeItem && renderNaflCard(activeItem, true)}

                    {/* Compact Toggle For Inactive Ones */}
                    <button
                      type="button"
                      onClick={() => setShowAllNafl((prev) => !prev)}
                      className="w-full py-1.5 px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[11px] font-semibold flex items-center justify-center gap-1 transition-all active:scale-98 cursor-pointer"
                    >
                      <span>{showAllNafl ? 'Hide inactive Nafl & Sunnah times' : 'Show all Nafl, Sunnah & Makruh times'}</span>
                      {showAllNafl ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>

                    {/* Inactive cards when expanded */}
                    {showAllNafl && inactiveItems.map((nafl) => renderNaflCard(nafl, false))}
                  </>
                ) : (
                  // All 3 cards when no active prayer and user clicked expand
                  naflState.prayers.map((nafl) => renderNaflCard(nafl, false))
                )}
              </div>

              {/* Enhanced Sunnah & Fasting Times + Static 3-Window Makruh Schedule (When Expanded) */}
              {(showAllNafl || !hasActive) && fullSchedule && (
                <div className="mt-3 pt-3 border-t border-[var(--border)] space-y-3">
                  {/* Sunnah & Fasting Times */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs select-none">🌙</span>
                      <span
                        className="font-extrabold uppercase tracking-wider"
                        style={{ fontSize: '0.72rem', color: 'var(--accent-text)', letterSpacing: '0.04em' }}
                      >
                        Sunnah & Fasting Times
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { label: 'Khatm Sehri', time: fullSchedule.sunnahTimes.khatmSehriFormatted, desc: 'Fasting threshold' },
                        { label: 'Ishraaq', time: fullSchedule.sunnahTimes.ishraaqFormatted, desc: 'Sunrise +20m' },
                        { label: 'Chaasht (Duha)', time: fullSchedule.sunnahTimes.chaashtFormatted, desc: 'Forenoon' },
                        { label: 'Zawaal (Noon)', time: fullSchedule.sunnahTimes.zawaalFormatted, desc: 'Meridian peak' },
                        { label: 'Guroob (Sunset)', time: fullSchedule.sunnahTimes.sunsetFormatted, desc: 'Astronomical' },
                        { label: 'Iftaar (Maghrib)', time: fullSchedule.sunnahTimes.iftaarFormatted, desc: 'Fast break' },
                        { label: 'Islamic Midnight', time: fullSchedule.sunnahTimes.islamicMidnightFormatted, desc: 'Night midpoint' },
                        {
                          label: 'Tahajjud (Last 1/6)',
                          time: fullSchedule.sunnahTimes.tahajjudFormatted,
                          desc: fullSchedule.sunnahTimes.tahajjudLastThirdFormatted
                            ? `Last 1/3: ${fullSchedule.sunnahTimes.tahajjudLastThirdFormatted}`
                            : 'Deep night',
                        },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="p-2 rounded-xl border flex flex-col justify-center"
                          style={{
                            background: 'var(--surface-2)',
                            borderColor: 'var(--border)',
                          }}
                        >
                          <span
                            className="font-medium text-[var(--text-secondary)] leading-tight"
                            style={{ fontSize: '0.68rem' }}
                          >
                            {item.label}
                          </span>
                          <span
                            className="font-mono font-bold text-[var(--text-primary)] ltr-num tabular-nums mt-0.5 leading-tight"
                            dir="ltr"
                            style={{ fontSize: '0.90rem' }}
                          >
                            {item.time}
                          </span>
                          <span
                            className="text-[var(--text-secondary)] opacity-75 leading-tight mt-0.5"
                            style={{ fontSize: '0.60rem' }}
                          >
                            {item.desc}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Static 3-Window Makruh Prohibited Schedule (Reference Table) */}
                  <div className="space-y-1.5 pt-2 border-t border-[var(--border)]">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#EF4444] shrink-0" />
                        <span
                          className="font-extrabold uppercase tracking-wider text-[#F87171]"
                          style={{ fontSize: '0.72rem', letterSpacing: '0.04em' }}
                        >
                          Daily Makruh Schedule (Reference)
                        </span>
                      </div>
                      <span className="text-[9px] text-[var(--text-secondary)] font-mono">
                        Sahih Muslim 831
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {fullSchedule.makruhWindows.map((win) => (
                        <div
                          key={win.id}
                          className="p-2.5 rounded-xl border flex flex-col gap-1 text-xs transition-colors"
                          style={{
                            background: 'rgba(239, 68, 68, 0.07)',
                            borderColor: 'rgba(239, 68, 68, 0.22)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-1 flex-wrap">
                            <span className="font-bold text-[var(--text-primary)] text-xs">
                              {win.title}
                            </span>
                            <span
                              className="font-mono font-bold text-[#FCA5A5] text-xs shrink-0 ltr-num tabular-nums"
                              dir="ltr"
                            >
                              {win.startFormatted} – {win.endFormatted}
                            </span>
                          </div>
                          <span className="text-[10.5px] text-[var(--text-secondary)] leading-tight">
                            {win.description}
                          </span>
                        </div>
                      ))}
                      {fullSchedule.maghribIhtiyatMin > 0 && (
                        <p className="text-[10.5px] text-[var(--text-secondary)] italic mt-2 px-1 leading-snug">
                          * Maghrib Awwal includes your active +{fullSchedule.maghribIhtiyatMin}m Ihtiyat precaution after Sunset.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* Full-Width Subtle Action Row: Monthly Prayer Timetable */}
        <button
          type="button"
          onClick={() => navigate('/timetable')}
          className="w-full mt-2 py-3 px-4 rounded-2xl flex items-center justify-between border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)] active:scale-[0.99] transition-all group cursor-pointer"
          style={{
            boxShadow: '0 4px 18px rgba(0, 0, 0, 0.25)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-base shrink-0">📅</span>
            <div className="flex flex-col text-left min-w-0">
              <span className="text-xs font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-text)] transition-colors truncate">
                {ui.monthlyTimetable}
              </span>
              <span className="text-[10px] text-[var(--text-secondary)] truncate">
                {ui.shareOrPrint}
              </span>
            </div>
          </div>
          <span className="text-xs font-bold text-[var(--accent-text)] flex items-center gap-1 shrink-0 whitespace-nowrap ml-2">
            {ui.view} {isRTL ? '←' : '→'}
          </span>
        </button>
      </div>
    </div>
  );
};

export const PrayerTimesSection = memo(PrayerTimesSectionComponent);
export default PrayerTimesSection;
