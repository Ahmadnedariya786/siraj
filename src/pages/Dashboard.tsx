import { useState, useEffect, useCallback, useMemo, useRef, Suspense, lazy, type MouseEvent, memo } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Moon, Sun, Sunset, Cloud, CloudMoon, Bell, Compass, LayoutGrid, Settings as SettingsIcon, Wallet, Calendar, MapPin } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { AppBar } from "@/components/AppBar";
import { EnhancedDailyAyah as DailyAyah } from "@/components/EnhancedDailyAyah";
import { EnhancedDailyHadith as DailyHadith } from "@/components/EnhancedDailyHadith";
import { PremiumDashboard } from "@/components/PremiumDashboard";
import { LocationSearch } from "@/components/LocationSearch";
import { LayoutManager } from "@/components/LayoutManager";
import { useLanguage } from "@/contexts/LanguageContext-new";
import { useI18n } from "@/hooks/useI18n";
import { shouldShowMenstrualFeatures } from "@/lib/gender-settings";
import { cn } from "@/lib/utils";
import { EidCelebrationOverlay } from "@/components/EidCelebrationOverlay";
import { CheckCircle, AlertTriangle } from "lucide-react";
import { getTodayPrayers, togglePrayer, resolvePrayerTimes, checkStreakReset, type PrayerName, type DailyPrayers } from "@/lib/salah-tracker";
import { syncMissedPrayersToQaza, syncUnmarkedDailySalahToQaza, syncPrayerCompletionToQaza, getLocalDateIso } from "@/lib/qaza-tracker";
import { BatteryOptimizationDialog } from "@/components/BatteryOptimizationDialog";
import { FeatureCards } from "@/components/DashboardFeatureCards";

import { usePrayerTimes } from "@/hooks/usePrayerTimes";
import { useIslamicCalendar } from "@/hooks/useIslamicCalendar";
import { useSettings } from "@/contexts/SettingsContext";
import { formatTime } from "@/utils/formatTime";
import { useLocationState } from "@/lib/location-state";
import { CURRENT_APP_VERSION } from "@/lib/constants";
import { AladhanAPI, type AladhanPrayerTime } from "@/lib/aladhan-api";
import { type PrayerTime } from "@/lib/local-notifications";
import { useToast } from "@/hooks/use-toast";
import { LocationCardSkeleton, LoadingSpinner } from "@/components/LoadingSkeleton";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { GeocodingService } from "@/lib/geocoding";
import { PageTransition } from "@/components/PageTransition";
import { widgetRefreshManager } from "@/lib/widget-refresh";
import { getPrayerDisplayName, isMatchingPrayer } from "@/lib/prayer-utils";
import { calculatePrayerTimes, formatPrayerTime } from "@/lib/prayer-calculator";
import {
  autoApplyRegionalPresetIfFirstMigration,
  getMaghribIhtiyatMin,
  getSuhoorPrecautionMin,
  getFastingWindows,
} from "@/lib/prayer-times";
import { loadStoredLocation } from "@/lib/location-state";
import { LOCATION_STORAGE_KEY } from "@/lib/location-config";

import { hasHomeEntranceCompleted, markHomeEntranceCompleted } from "@/lib/home-entrance";
import { getPrayerMinuteOffsets, applyOffsetsToTimings, applyOffsetToDate, PRAYER_OFFSETS_CHANGED_EVENT } from "@/lib/prayer-offsets";
import { readHomeLastStateSync, saveHomeLastState, buildHomeCountsAndPointers } from "@/lib/home-last-state";
import { markP0Interactive, traceBootJobSync, yieldToMainThread } from "@/lib/boot-scheduler";

// Persistent module-level cache so prayer times remain mounted across route transitions and clock style switches
let cachedDashboardPrayers: PrayerTime[] = [];
let cachedNextPrayerName: string = "";
let cachedNextPrayerTime: string = "";
let cachedTargetTime: Date | null = null;
let cachedRawTimings: AladhanPrayerTime | null = null;
let cachedOffsetsFingerprint: string = "";

function getLocalDatePartKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function computeTodayOfflineDashboardPrayersSync(): PrayerTime[] {
  try {
    const storedLoc = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!storedLoc) {
      // First ever launch with no saved location: keep loading state
      return [];
    }
    const loc = loadStoredLocation();
    if (!loc || typeof loc.latitude !== 'number' || typeof loc.longitude !== 'number' || isNaN(loc.latitude) || isNaN(loc.longitude)) {
      return [];
    }
    const today = new Date();
    const times = calculatePrayerTimes(loc.latitude, loc.longitude, today);
    const offsets = getPrayerMinuteOffsets();

    const fajr = applyOffsetToDate(times.fajr, 'fajr', offsets);
    const sunrise = applyOffsetToDate(times.sunrise, 'sunrise', offsets);
    const dhuhr = applyOffsetToDate(times.dhuhr, 'dhuhr', offsets);
    const asr = applyOffsetToDate(times.asr, 'asr', offsets);
    const maghrib = applyOffsetToDate(times.maghrib, 'maghrib', offsets);
    const isha = applyOffsetToDate(times.isha, 'isha', offsets);

    const list: PrayerTime[] = [
      { name: "Fajr", time: formatPrayerTime(fajr, '12h'), date: fajr },
      { name: "Sunrise", time: formatPrayerTime(sunrise, '12h'), date: sunrise },
      { name: "Dhuhr", time: formatPrayerTime(dhuhr, '12h'), date: dhuhr },
      { name: "Asr", time: formatPrayerTime(asr, '12h'), date: asr },
      { name: "Maghrib", time: formatPrayerTime(maghrib, '12h'), date: maghrib },
      { name: "Isha", time: formatPrayerTime(isha, '12h'), date: isha },
    ];
    cachedDashboardPrayers = list;
    return list;
  } catch (err) {
    console.warn('[DashboardBootGuard] computeTodayOfflineDashboardPrayersSync failed:', err);
    return [];
  }
}

function computeTodayOfflineNextPrayerSync(): { name: string; time: string; targetTime: Date | null } {
  try {
    const todayPrayers = cachedDashboardPrayers.length >= 5
      ? cachedDashboardPrayers
      : computeTodayOfflineDashboardPrayersSync();

    const now = new Date();
    const upcoming = todayPrayers.find(p => p.date instanceof Date && !isNaN(p.date.getTime()) && p.date.getTime() > now.getTime());
    if (upcoming && upcoming.date) {
      const displayName = getPrayerDisplayName(upcoming.name, upcoming.date);
      cachedNextPrayerName = displayName;
      cachedNextPrayerTime = upcoming.time;
      cachedTargetTime = upcoming.date;
      return { name: displayName, time: upcoming.time, targetTime: upcoming.date };
    }

    const fajr = todayPrayers.find(p => p.name?.toLowerCase() === 'fajr');
    if (fajr && fajr.date instanceof Date && !isNaN(fajr.date.getTime())) {
      const tomorrowFajr = new Date(fajr.date.getTime() + 24 * 3600 * 1000);
      const displayName = getPrayerDisplayName('Fajr', tomorrowFajr);
      cachedNextPrayerName = displayName;
      cachedNextPrayerTime = fajr.time;
      cachedTargetTime = tomorrowFajr;
      return { name: displayName, time: fajr.time, targetTime: tomorrowFajr };
    }
  } catch (err) {
    console.warn('[DashboardBootGuard] computeTodayOfflineNextPrayerSync failed:', err);
  }
  return { name: "", time: "", targetTime: null };
}

function getInitialCachedPrayers(): PrayerTime[] {
  const todayKey = getLocalDatePartKey(new Date());
  if (cachedDashboardPrayers.length > 0) {
    const first = cachedDashboardPrayers[0];
    if (first?.date && getLocalDatePartKey(first.date) === todayKey) {
      return cachedDashboardPrayers;
    }
  }
  const snap = readHomeLastStateSync();
  if (snap && snap.dateKey === todayKey && Array.isArray(snap.prayers) && snap.prayers.length >= 5) {
    const hydrated = snap.prayers.map(p => ({
      name: p.name,
      time: p.time,
      date: p.dateIso && !isNaN(new Date(p.dateIso).getTime()) ? new Date(p.dateIso) : undefined,
      icon: null,
    })) as PrayerTime[];
    cachedDashboardPrayers = hydrated;
    return hydrated;
  }
  try {
    const stored = localStorage.getItem('noor_cached_dashboard_prayers');
    if (stored) {
      const parsed = JSON.parse(stored) as PrayerTime[];
      if (Array.isArray(parsed) && parsed.length >= 5) {
        const fajrEntry = parsed.find(p => p.name?.toLowerCase() === 'fajr');
        const fajrDate = fajrEntry?.date ? new Date(fajrEntry.date) : null;
        if (fajrDate && !isNaN(fajrDate.getTime()) && getLocalDatePartKey(fajrDate) === todayKey) {
          const hydrated = parsed.map(p => ({
            ...p,
            date: p.date && !isNaN(new Date(p.date).getTime()) ? new Date(p.date) : undefined,
          }));
          cachedDashboardPrayers = hydrated;
          return hydrated;
        }
      }
    }
  } catch (err) {
    console.warn('[DashboardBootGuard] getInitialCachedPrayers parse fallback:', err);
  }
  // Stale or missing prayers from yesterday: calculate today's offline astronomical prayer times synchronously!
  return computeTodayOfflineDashboardPrayersSync();
}

function getInitialNextPrayer(): { name: string; time: string; targetTime: Date | null } {
  const now = new Date();
  const todayKey = getLocalDatePartKey(now);
  if (cachedNextPrayerName && cachedNextPrayerTime && cachedTargetTime) {
    if (cachedTargetTime.getTime() > now.getTime() && getLocalDatePartKey(cachedTargetTime) === todayKey) {
      return { name: cachedNextPrayerName, time: cachedNextPrayerTime, targetTime: cachedTargetTime };
    }
  }
  const snap = readHomeLastStateSync();
  if (snap && snap.dateKey === todayKey && snap.nextPrayer?.name && snap.nextPrayer?.targetTimeIso) {
    const targetDate = new Date(snap.nextPrayer.targetTimeIso);
    if (!isNaN(targetDate.getTime()) && targetDate.getTime() > now.getTime()) {
      cachedNextPrayerName = snap.nextPrayer.name;
      cachedNextPrayerTime = snap.nextPrayer.time;
      cachedTargetTime = targetDate;
      return { name: snap.nextPrayer.name, time: snap.nextPrayer.time, targetTime: targetDate };
    }
  }
  try {
    const stored = localStorage.getItem('noor_cached_next_prayer');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed?.name && parsed?.time && parsed.time !== '--:--' && parsed.targetTime) {
        const targetDate = new Date(parsed.targetTime);
        if (!isNaN(targetDate.getTime()) && getLocalDatePartKey(targetDate) === todayKey && targetDate.getTime() > now.getTime()) {
          cachedNextPrayerName = parsed.name;
          cachedNextPrayerTime = parsed.time;
          cachedTargetTime = targetDate;
          return { name: parsed.name, time: parsed.time, targetTime: cachedTargetTime };
        }
      }
    }
  } catch (err) {
    console.warn('[DashboardBootGuard] getInitialNextPrayer parse fallback:', err);
  }
  // Stale or past targetTime: synchronously compute today's next prayer on frame 1!
  return computeTodayOfflineNextPrayerSync();
}

function getInitialSuhoorIftaar(): { suhoorTime: string; suhoorLabel: string; iftaarTime: string; iftaarLabel: string } | undefined {
  const is24h = typeof localStorage !== 'undefined' && localStorage.getItem('time-format') === '24h';
  if (cachedDashboardPrayers.length >= 5) {
    const f = cachedDashboardPrayers.find((p) => p.name === 'Fajr');
    const m = cachedDashboardPrayers.find((p) => p.name === 'Maghrib');
    if (f && m) {
      const loc = loadStoredLocation() || { latitude: 23.0225, longitude: 72.5714 };
      const fw = getFastingWindows(new Date(), loc, {
        fajr: f.date || f.time,
        maghrib: m.date || m.time,
        is24h,
      });
      return {
        suhoorTime: fw.suhoorEndsFormatted,
        suhoorLabel: 'Suhoor',
        iftaarTime: fw.iftarFormatted,
        iftaarLabel: 'Iftaar',
      };
    }
  }
  const snap = readHomeLastStateSync();
  if (snap?.suhoorIftaar?.suhoorTime && snap?.suhoorIftaar?.iftaarTime) {
    return snap.suhoorIftaar;
  }
  try {
    const stored = localStorage.getItem('noor_cached_suhoor_iftaar');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed && typeof parsed === 'object' && parsed.suhoorTime && parsed.iftaarTime) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('[DashboardBootGuard] getInitialSuhoorIftaar parse fallback:', err);
  }
  return undefined;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const { t: ti18n } = useI18n();
  const { timeFormat, animationEnabled } = useSettings();
  const isFirstMount = !hasHomeEntranceCompleted();
  const initialHomeSnapshot = useMemo(
    () => traceBootJobSync('cache-hydrate', 'P0', () => readHomeLastStateSync()),
    [],
  );
  const didInitialIdlePrayerSyncRef = useRef(false);

  const [minuteTick, setMinuteTick] = useState(0);
  const [greeting, setGreeting] = useState("");

  const initialCached = useMemo(() => getInitialCachedPrayers(), []);
  const initialNext = useMemo(() => getInitialNextPrayer(), []);
  const initialSuhoor = useMemo(() => getInitialSuhoorIftaar(), []);

  useEffect(() => {
    markHomeEntranceCompleted();
    markP0Interactive({
      homeCacheHit: Boolean(initialHomeSnapshot && initialCached.length >= 5),
    });
  }, [initialCached.length, initialHomeSnapshot]);

  const [prayers, setPrayers] = useState<PrayerTime[]>(() => initialCached);
  const [loading, setLoading] = useState(() => initialCached.length === 0);
  // Use Islamic calendar hook for accurate Hijri dates
  const { hijriDate, isEidAlFitr, isEidAlAdha } = useIslamicCalendar();
  const isEid = isEidAlFitr || isEidAlAdha;
  const [nextPrayerName, setNextPrayerName] = useState<string>(() => initialNext.name);
  const [nextPrayerTime, setNextPrayerTime] = useState<string>(() => initialNext.time);
  const [loadingAPI, setLoadingAPI] = useState(false);
  const [timezone, setTimezone] = useState<string>("");
  const [initialLoad, setInitialLoad] = useState(() => initialCached.length === 0);
  const [targetTime, setTargetTime] = useState<Date | null>(() => initialNext.targetTime);
  const [suhoorIftaar, setSuhoorIftaar] = useState<typeof initialSuhoor>(() => initialSuhoor);
  const { toast } = useToast();

  // Memoized prayer icons - themed with var(--accent-text) for 100% contrast across all 8 themes
  const prayerIcons = useMemo((): Record<string, React.ReactNode> => ({
    Fajr: <Moon className="w-5 h-5 text-[var(--accent-text)]" />,
    Sunrise: <Sun className="w-5 h-5 text-[var(--accent-text)]" />,
    Dhuhr: <Sun className="w-5 h-5 text-[var(--accent-text)]" />,
    Asr: <Cloud className="w-5 h-5 text-[var(--accent-text)]" />,
    Maghrib: <Sunset className="w-5 h-5 text-[var(--accent-text)]" />,
    Isha: <CloudMoon className="w-5 h-5 text-[var(--accent-text)]" />,
  }), []);

  // Global location state
  const location = useLocationState();

  const [showManualLocationDialog, setShowManualLocationDialog] = useState(false);
  const [showBatteryOptDialog, setShowBatteryOptDialog] = useState(false);
  const [todayPrayers, setTodayPrayers] = useState<DailyPrayers | null>(null);

  // Initialize and listen for prayer tracking updates
  useEffect(() => {
    setTodayPrayers(getTodayPrayers());
    
    const handleSalahUpdated = () => {
      setTodayPrayers(getTodayPrayers());
    };
    
    window.addEventListener('salah-updated', handleSalahUpdated);
    return () => window.removeEventListener('salah-updated', handleSalahUpdated);
  }, []);

  // Bridge: sync missed prayers to qaza when prayer times are available
  useEffect(() => {
    if (todayPrayers && prayers.length > 0) {
      const resolvedTimes = resolvePrayerTimes();
      if (resolvedTimes) {
        const syncData = {
          fajr: todayPrayers.fajr,
          dhuhr: todayPrayers.dhuhr,
          asr: todayPrayers.asr,
          maghrib: todayPrayers.maghrib,
          isha: todayPrayers.isha,
        };
        syncMissedPrayersToQaza(syncData, resolvedTimes);
        syncUnmarkedDailySalahToQaza(resolvedTimes);
      }
    }
  }, [todayPrayers, prayers]);

  // Reset streak check when app comes to foreground
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkStreakReset();
        setTodayPrayers(getTodayPrayers());
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);


  const prayerTimesHook = usePrayerTimes();
  // Note: useWidgetSync is registered globally in App.tsx (AppShell) — a
  // second registration here would double-fire widget bridge pushes.

  const prayerLocation = prayerTimesHook.location;

  // Priority: GPS location > VPN/API location
  // If GPS location is set, use it regardless of whether it's default
  const locationLabel = useMemo(() => {
    // If GPS location has coordinates, use it (even if default Karachi)
    if (location.latitude && location.longitude) {
      return location.locationName;
    }

    // Otherwise, use VPN/API location if available
    if (prayerLocation?.city && prayerLocation?.country) {
      return `${prayerLocation.city}, ${prayerLocation.country}`;
    }

    // Fallback to default location
    return location.locationName;
  }, [location, prayerLocation]);

  // Similar priority for timezone
  const timezoneLabel = useMemo(() => {
    // If GPS location is set, use it (even if default Karachi)
    if (location.latitude && location.longitude && location.timeZone) {
      return location.timeZone;
    }

    // Otherwise, use VPN/API location if available
    if (prayerLocation?.timeZone) {
      return prayerLocation.timeZone;
    }

    // Fallback to default location timezone
    return location.timeZone;
  }, [location, prayerLocation]);


  // Helper function to format time from API using global formatter
  const formatTimeFromAPI = useCallback((timeStr: string): string => {
    return formatTime(timeStr, timeFormat);
  }, [timeFormat]);

  // Helper function to parse time string to Date (handles "HH:MM (TZ)" from Aladhan API)
  const parseTimeToDate = useCallback((timeStr: string): Date => {
    const cleaned = timeStr.replace(/\s*\(.*?\)\s*/g, '').trim();
    const parts = cleaned.split(':');
    const hours = parseInt(parts[0], 10);
    const minutes = parseInt(parts[1], 10);
    const date = new Date();
    if (isNaN(hours) || isNaN(minutes)) return date;
    date.setHours(hours, minutes, 0, 0);
    return date;
  }, []);

  // Load prayer times using global location
  const loadPrayerTimes = useCallback(async () => {
    if (!location.latitude || !location.longitude) return;
    setLoadingAPI(true);

    try {
      // Auto-apply regional preset on first migration if not already set
      autoApplyRegionalPresetIfFirstMigration(location.locationName, location.latitude, location.longitude);
      const resolvedMethodId = AladhanAPI.getResolvedMethodId();
      const resolvedSchool = AladhanAPI.getResolvedSchool();

      // Check if we have cached data for this specific location, school, and method
      const hasValidCache = AladhanAPI.isCachedDataValid(location.latitude, location.longitude, resolvedSchool, resolvedMethodId);

      if (!hasValidCache) {
        // Fetch fresh data for current month with resolved school
        await AladhanAPI.fetchMonthlyCalendar(
          location.latitude,
          location.longitude,
          undefined,
          undefined,
          resolvedMethodId,
          resolvedSchool
        );
      }

      // Get today's prayer times and metadata (including timezone and school)
      const { timings: rawTimings, timezone: fetchedTimezone } = await AladhanAPI.getTodaysPrayerTimes(
        location.latitude,
        location.longitude,
        resolvedMethodId,
        resolvedSchool
      );
      cachedRawTimings = rawTimings;
      const offsets = getPrayerMinuteOffsets();
      cachedOffsetsFingerprint = `${JSON.stringify(offsets)}_ih${getMaghribIhtiyatMin()}`;
      const timings = applyOffsetsToTimings(rawTimings, offsets);

      // Update global location state with the fetched timezone if it's different or not set
      if (fetchedTimezone && fetchedTimezone !== location.timeZone) {
        location.setLocation(location.latitude, location.longitude, location.locationName, fetchedTimezone);
      }

      // Prayer times are loaded, Hijri date comes from useIslamicCalendar hook

      const prayerList: PrayerTime[] = [
        { name: "Fajr", time: formatTimeFromAPI(timings.Fajr), date: parseTimeToDate(timings.Fajr) },
        { name: "Sunrise", time: formatTimeFromAPI(timings.Sunrise), date: parseTimeToDate(timings.Sunrise) },
        { name: "Dhuhr", time: formatTimeFromAPI(timings.Dhuhr), date: parseTimeToDate(timings.Dhuhr) },
        { name: "Asr", time: formatTimeFromAPI(timings.Asr), date: parseTimeToDate(timings.Asr) },
        { name: "Maghrib", time: formatTimeFromAPI(timings.Maghrib), date: parseTimeToDate(timings.Maghrib) },
        { name: "Isha", time: formatTimeFromAPI(timings.Isha), date: parseTimeToDate(timings.Isha) },
      ];

      const isPrayersDiff = prayers.length !== prayerList.length || prayerList.some((p, i) => p.name !== prayers[i]?.name || p.time !== prayers[i]?.time);
      if (isPrayersDiff) {
        setPrayers(prayerList);
      }
      cachedDashboardPrayers = prayerList;

      // Suhoor & Iftaar times derived via single shared Fiqh-safe getFastingWindows helper
      const fastingWindows = getFastingWindows(
        new Date(),
        { latitude: location.latitude, longitude: location.longitude },
        {
          fajr: timings.Fajr,
          maghrib: timings.Maghrib,
          is24h: timeFormat === '24h',
        }
      );
      const sTime = fastingWindows.suhoorEndsFormatted;
      const sLabel = "Suhoor";
      const iTime = fastingWindows.iftarFormatted;
      setSuhoorIftaar(prev => (prev?.suhoorTime === sTime && prev?.iftaarTime === iTime) ? prev : {
        suhoorTime: sTime,
        suhoorLabel: sLabel,
        iftaarTime: iTime,
        iftaarLabel: "Iftaar",
      });

      // Get next prayer countdown with resolved school
      const nextEvent = await AladhanAPI.getNextEventCountdown(location.latitude, location.longitude, resolvedMethodId, false, resolvedSchool);
      if (nextEvent) {
        const displayName = getPrayerDisplayName(nextEvent.name, nextEvent.targetDate);
        cachedNextPrayerName = displayName;
        if (nextPrayerName !== displayName) {
          setNextPrayerName(displayName);
        }
        const formattedTime = nextEvent.targetDate
          ? formatTime(nextEvent.targetDate, timeFormat)
          : (nextEvent.time ? formatTimeFromAPI(nextEvent.time) : "--:--");
        cachedNextPrayerTime = formattedTime;
        if (nextPrayerTime !== formattedTime) {
          setNextPrayerTime(formattedTime);
        }
        if (nextEvent.targetDate) {
          cachedTargetTime = nextEvent.targetDate;
          setTargetTime(prev => (!prev || prev.getTime() !== nextEvent.targetDate!.getTime()) ? nextEvent.targetDate! : prev);
        }
      }

      try {
        localStorage.setItem('noor_cached_dashboard_prayers', JSON.stringify(prayerList));
        localStorage.setItem('noor_cached_suhoor_iftaar', JSON.stringify({
          suhoorTime: sTime,
          suhoorLabel: sLabel,
          iftaarTime: iTime,
          iftaarLabel: "Iftaar",
        }));
        if (nextEvent) {
          localStorage.setItem('noor_cached_next_prayer', JSON.stringify({
            name: cachedNextPrayerName,
            time: cachedNextPrayerTime,
            targetTime: nextEvent.targetDate ? nextEvent.targetDate.toISOString() : null,
          }));
        }
      } catch {
        // Safe storage fallback
      }
    } catch (error) {
      console.error('Failed to load API prayer times:', error);
      // Fallback to offline calculation honoring active school
      const { calculatePrayerTimes } = await import('@/lib/prayer-calculator');
      const targetMadhab = AladhanAPI.getResolvedSchool() === 1 ? 'hanafi' : 'shafi';
      const times = calculatePrayerTimes(location.latitude, location.longitude, new Date(), targetMadhab);
      const offsets = getPrayerMinuteOffsets();
      const rawOfflineTimings = {
        Fajr: times.fajr.toTimeString().slice(0, 5),
        Sunrise: times.sunrise.toTimeString().slice(0, 5),
        Dhuhr: times.dhuhr.toTimeString().slice(0, 5),
        Asr: times.asr.toTimeString().slice(0, 5),
        Maghrib: times.maghrib.toTimeString().slice(0, 5),
        Isha: times.isha.toTimeString().slice(0, 5),
      };
      const fallbackTimings = applyOffsetsToTimings(rawOfflineTimings, offsets);

      const fallbackPrayers: PrayerTime[] = [
        { name: "Fajr", time: formatTimeFromAPI(fallbackTimings.Fajr), date: parseTimeToDate(fallbackTimings.Fajr) },
        { name: "Sunrise", time: formatTimeFromAPI(fallbackTimings.Sunrise), date: parseTimeToDate(fallbackTimings.Sunrise) },
        { name: "Dhuhr", time: formatTimeFromAPI(fallbackTimings.Dhuhr), date: parseTimeToDate(fallbackTimings.Dhuhr) },
        { name: "Asr", time: formatTimeFromAPI(fallbackTimings.Asr), date: parseTimeToDate(fallbackTimings.Asr) },
        { name: "Maghrib", time: formatTimeFromAPI(fallbackTimings.Maghrib), date: parseTimeToDate(fallbackTimings.Maghrib) },
        { name: "Isha", time: formatTimeFromAPI(fallbackTimings.Isha), date: parseTimeToDate(fallbackTimings.Isha) },
      ];
      cachedDashboardPrayers = fallbackPrayers;
      setPrayers(fallbackPrayers);

      // Offline Suhoor & Iftaar via single shared Fiqh-safe getFastingWindows helper
      const offlineFastWindows = getFastingWindows(
        new Date(),
        { latitude: location.latitude, longitude: location.longitude },
        {
          fajr: fallbackTimings.Fajr,
          maghrib: fallbackTimings.Maghrib,
          is24h: timeFormat === '24h',
        }
      );
      const offlineSuhoor = {
        suhoorTime: offlineFastWindows.suhoorEndsFormatted,
        suhoorLabel: "Suhoor",
        iftaarTime: offlineFastWindows.iftarFormatted,
        iftaarLabel: "Iftaar",
      };
      setSuhoorIftaar(offlineSuhoor);

      const { getNextPrayer } = await import('@/lib/prayer-calculator');
      const nextPrayer = getNextPrayer(location.latitude, location.longitude);
      if (nextPrayer) {
        const displayName = getPrayerDisplayName(nextPrayer.name, nextPrayer.time);
        cachedNextPrayerName = displayName;
        setNextPrayerName(displayName);
        const formattedTime = formatTimeFromAPI(nextPrayer.time.toTimeString().slice(0, 5));
        cachedNextPrayerTime = formattedTime;
        setNextPrayerTime(formattedTime);
        cachedTargetTime = nextPrayer.time;
        setTargetTime(nextPrayer.time);
      }

      try {
        localStorage.setItem('noor_cached_dashboard_prayers', JSON.stringify(fallbackPrayers));
        localStorage.setItem('noor_cached_suhoor_iftaar', JSON.stringify(offlineSuhoor));
        if (nextPrayer) {
          localStorage.setItem('noor_cached_next_prayer', JSON.stringify({
            name: cachedNextPrayerName,
            time: cachedNextPrayerTime,
            targetTime: nextPrayer.time ? nextPrayer.time.toISOString() : null,
          }));
        }
      } catch {
        // Safe storage fallback
      }
    } finally {
      setLoadingAPI(false);
      setInitialLoad(false);
    }
  }, [location.latitude, location.longitude, location.timeZone, location.locationName, location.setLocation, formatTimeFromAPI, parseTimeToDate, timeFormat]);

  // Reactive subscription to prayer offsets, madhab, and calculation method changes
  useEffect(() => {
    const handleOffsetsChange = () => {
      const offsets = getPrayerMinuteOffsets();
      cachedOffsetsFingerprint = JSON.stringify(offsets);
      cachedDashboardPrayers = [];
      cachedNextPrayerName = "";
      cachedNextPrayerTime = "";
      cachedTargetTime = null;

      // Instant local synchronous re-derivation if raw timings exist in memory
      if (cachedRawTimings) {
        const timings = applyOffsetsToTimings(cachedRawTimings, offsets);
        const prayerList: PrayerTime[] = [
          { name: "Fajr", time: formatTimeFromAPI(timings.Fajr), date: parseTimeToDate(timings.Fajr) },
          { name: "Sunrise", time: formatTimeFromAPI(timings.Sunrise), date: parseTimeToDate(timings.Sunrise) },
          { name: "Dhuhr", time: formatTimeFromAPI(timings.Dhuhr), date: parseTimeToDate(timings.Dhuhr) },
          { name: "Asr", time: formatTimeFromAPI(timings.Asr), date: parseTimeToDate(timings.Asr) },
          { name: "Maghrib", time: formatTimeFromAPI(timings.Maghrib), date: parseTimeToDate(timings.Maghrib) },
          { name: "Isha", time: formatTimeFromAPI(timings.Isha), date: parseTimeToDate(timings.Isha) },
        ];
        cachedDashboardPrayers = prayerList;
        setPrayers(prayerList);

        const fastWindows = getFastingWindows(
          new Date(),
          { latitude: location.latitude, longitude: location.longitude },
          {
            fajr: timings.Fajr,
            maghrib: timings.Maghrib,
            is24h: timeFormat === '24h',
          }
        );
        const sTime = fastWindows.suhoorEndsFormatted;
        const iTime = fastWindows.iftarFormatted;
        setSuhoorIftaar({
          suhoorTime: sTime,
          suhoorLabel: "Suhoor",
          iftaarTime: iTime,
          iftaarLabel: "Iftaar",
        });
      }

      loadPrayerTimes();
    };

    const handleSettingsChange = () => {
      AladhanAPI.clearCachedData();
      cachedRawTimings = null;
      cachedDashboardPrayers = [];
      cachedNextPrayerName = "";
      cachedNextPrayerTime = "";
      cachedTargetTime = null;
      loadPrayerTimes();
    };

    window.addEventListener('prayer-offsets-changed', handleOffsetsChange);
    window.addEventListener('suhoor-precaution-changed', handleOffsetsChange);
    window.addEventListener(PRAYER_OFFSETS_CHANGED_EVENT, handleOffsetsChange);
    window.addEventListener('madhab-changed', handleSettingsChange);
    window.addEventListener('prayer-method-changed', handleSettingsChange);
    window.addEventListener('focus', handleOffsetsChange);

    return () => {
      window.removeEventListener('prayer-offsets-changed', handleOffsetsChange);
      window.removeEventListener('suhoor-precaution-changed', handleOffsetsChange);
      window.removeEventListener(PRAYER_OFFSETS_CHANGED_EVENT, handleOffsetsChange);
      window.removeEventListener('madhab-changed', handleSettingsChange);
      window.removeEventListener('prayer-method-changed', handleSettingsChange);
      window.removeEventListener('focus', handleOffsetsChange);
    };
  }, [loadPrayerTimes, formatTimeFromAPI, parseTimeToDate, location.latitude, location.longitude, timeFormat]);

  // Re-read offsets on mount or route transition
  const lastOffsetsRef = useRef(cachedOffsetsFingerprint || "");
  useEffect(() => {
    const currentOffsetsStr = `${JSON.stringify(getPrayerMinuteOffsets())}_ih${getMaghribIhtiyatMin()}_sp${getSuhoorPrecautionMin()}`;
    if (lastOffsetsRef.current !== currentOffsetsStr) {
      lastOffsetsRef.current = currentOffsetsStr;
      cachedOffsetsFingerprint = currentOffsetsStr;
      cachedDashboardPrayers = [];
      cachedNextPrayerName = "";
      cachedNextPrayerTime = "";
      cachedTargetTime = null;
      loadPrayerTimes();
    }
  }, [loadPrayerTimes]);

  useEffect(() => {
    // Add online listener to refresh prayer times as soon as internet is back
    const handleOnline = () => {
      loadPrayerTimes();
      widgetRefreshManager.refreshAll(); // Refresh all widgets when online
    };

    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [loadPrayerTimes]);

  // Update greeting (special for Eid)
  useEffect(() => {
    if (isEidAlFitr) setGreeting("Eid al-Fitr Mubarak");
    else if (isEidAlAdha) setGreeting("Eid al-Adha Mubarak");
    else setGreeting("As-salamu alaykum");
  }, [isEidAlFitr, isEidAlAdha]);

  // Handle location detection
  const handleDetectLocation = async () => {
    try {
      const matchedCity = await location.detectLocation();
      if (matchedCity) {
        if ((matchedCity as any).isPreservedSavedTown) {
          toast({
            title: "✓ Location verified",
            description: matchedCity.locationName || `${matchedCity.city}, ${matchedCity.country}`,
          });
        } else if (location.isIpBased) {
          toast({
            title: ti18n('locationDetected'),
            description: `Location detected: ${matchedCity.city}, ${matchedCity.country}`,
          });
        } else {
          toast({ title: ti18n('locationDetected'), description: `Updated to ${matchedCity.city}, ${matchedCity.country}` });
        }

        // Reload prayer times with new location
        await loadPrayerTimes();
      } else {
        toast({
          title: "GPS Location Needed",
          description: "Please select your town name below or try again.",
          variant: "destructive",
        });
      }
    } catch (err) {
      console.debug('[Dashboard] Location detection fallback:', err);
    }
  };


// Initialize / refresh prayer times: yield initial boot fetch to P1 idle (t + 1500ms) when cached prayers already painted frame 1
   useEffect(() => {
     if (!(location.latitude && location.longitude)) return;
     if (!didInitialIdlePrayerSyncRef.current && initialCached.length >= 5) {
       didInitialIdlePrayerSyncRef.current = true;
       let cancelled = false;
       const timer = setTimeout(() => {
         yieldToMainThread(true, 400).then(() => {
           if (!cancelled) loadPrayerTimes();
         });
       }, 1500);
       return () => {
         cancelled = true;
         clearTimeout(timer);
       };
     }
     didInitialIdlePrayerSyncRef.current = true;
     loadPrayerTimes();
   }, [location.latitude, location.longitude, loadPrayerTimes, initialCached.length]);

  // Clear stale location data on mount to prevent ISTRES issue
  useEffect(() => {
    // Helper function to handle ISTRES cleanup without hard reload
    const cleanupIstres = (reason: string) => {
      localStorage.removeItem('user-location-data');
      localStorage.removeItem('location-storage');
      console.log('Cleared location data due to ISTRES:', reason);
      if (location.locationName?.includes('Istres') || location.locationName?.includes('ISTRES')) {
        location.resetToDefault();
      }
    };

    // Clear any stale IP-based location that might show wrong city
    const staleKeys = ['user-location-data', 'location-storage'];
    staleKeys.forEach(key => {
      try {
        const data = localStorage.getItem(key);
        if (data) {
          const parsed = JSON.parse(data);
          if (parsed && typeof parsed === 'object') {
            if (parsed.city === 'Istres' || parsed.locationName?.includes('Istres') ||
              parsed.city === 'ISTRES' || parsed.locationName?.includes('ISTRES')) {
              cleanupIstres('localStorage contains ISTRES');
            }
          }
        }
      } catch (error) {
        console.warn('Failed to check location data:', error);
      }
    });

    if (location.locationName?.includes('Istres') || location.locationName?.includes('ISTRES')) {
      cleanupIstres('location state contains ISTRES');
    }
  }, []);

  // Safe street GPS auto-refresh on app boot if not locked to manual city (deferred past P1 idle)
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      yieldToMainThread(true, 600).then(() => {
        if (cancelled) return;
        try {
          const mode = localStorage.getItem('noor_location_mode');
          if (mode === 'manual') return;

          if (typeof navigator !== 'undefined' && navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                if (pos?.coords && Number.isFinite(pos.coords.latitude) && Number.isFinite(pos.coords.longitude)) {
                  const curLat = location.latitude;
                  const curLon = location.longitude;
                  const diffLat = Math.abs(pos.coords.latitude - curLat);
                  const diffLon = Math.abs(pos.coords.longitude - curLon);
                  // If street coordinates differ by > ~100m, refresh to exact street GPS
                  if (diffLat > 0.001 || diffLon > 0.001) {
                    location.setLocation(pos.coords.latitude, pos.coords.longitude, location.locationName, location.timeZone);
                  }
                }
              },
              (err) => {
                console.debug('[Dashboard] Passive GPS auto-refresh skipped:', err?.message || err);
              },
              { enableHighAccuracy: true, timeout: 6000, maximumAge: 60000 }
            );
          }
        } catch (err) {
          console.debug('[Dashboard] Passive GPS check skipped:', err);
        }
      });
    }, 1800);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);


  // Stable minute tick ref for nextPrayerInfo to avoid depending on currentTime directly
  const minuteTickRef = useRef(0);
  useEffect(() => {
    const id = setInterval(() => {
      minuteTickRef.current = (minuteTickRef.current + 1) % 60;
      setMinuteTick(t => t + 1);
    }, 60000);
    return () => clearInterval(id);
  }, []);

const handleCheckIn = useCallback((pKey: PrayerName) => {
    const resolvedTimes = resolvePrayerTimes();
    const result = togglePrayer(pKey, resolvedTimes || undefined);
    if (result.success && result.completed) {
      const todayIso = getLocalDateIso();
      syncPrayerCompletionToQaza(todayIso, pKey);
    }
    toast({
      title: result.success ? "Check-in Updated" : "Cannot Check-in",
      description: result.message,
      variant: result.success ? "default" : "destructive",
    });
  }, [toast, resolvePrayerTimes]);  const dashboardPrayers = useMemo(() => {
    void minuteTick;
    const now = new Date();
    return prayers.map(p => {
      const prayerDate = p.date;
      const isUpcoming = prayerDate && prayerDate > now;
      const lower = p.name.toLowerCase();
      const isObligatory = lower !== 'sunrise';
      const pKey = lower as PrayerName;
      const isCompleted = isObligatory && todayPrayers ? !!todayPrayers[pKey] : false;

      // Consistent Jummah on Fridays via shared display-name helper
      const displayName = getPrayerDisplayName(p.name, prayerDate || now);

      return {
        name: displayName,
        originalName: p.name,
        time: p.time,
        date: p.date,
        icon: prayerIcons[p.name] || <Sun className="w-5 h-5" />,
        isActive: isMatchingPrayer(nextPrayerName, p.name) || isMatchingPrayer(nextPrayerName, displayName),
        isUpcoming: isUpcoming,
        isCompleted,
        onCheckIn: isObligatory ? () => handleCheckIn(pKey) : undefined,
      };
    });
  }, [prayers, minuteTick, todayPrayers, nextPrayerName, handleCheckIn, prayerIcons]);

  const previousPrayerInfo = useMemo(() => {
    if (prayers.length === 0) return { name: '', time: '--:--' };
    const nextIdx = prayers.findIndex(p =>
      isMatchingPrayer(p.name, nextPrayerName) ||
      isMatchingPrayer(p.originalName, nextPrayerName)
    );
    if (nextIdx > 0) {
      const p = prayers[nextIdx - 1];
      return {
        name: getPrayerDisplayName(p.name, p.date),
        time: p.time,
        date: p.date,
      };
    }
    if (nextIdx === 0 && prayers.length > 0) {
      const p = prayers[prayers.length - 1];
      return {
        name: getPrayerDisplayName(p.name, p.date),
        time: p.time,
        date: p.date,
      };
    }
    return { name: '', time: '--:--' };
  }, [prayers, nextPrayerName]);

  const nextPrayerInfo = useMemo(() => {
    const nextIdx = prayers.findIndex(p =>
      isMatchingPrayer(p.name, nextPrayerName) ||
      isMatchingPrayer(p.originalName, nextPrayerName)
    );
    const prevPrayer = nextIdx > 0 ? prayers[nextIdx - 1] : (nextIdx === 0 && prayers.length > 0 ? prayers[prayers.length - 1] : null);
    const prevDate = prevPrayer?.date;
    const resolvedDisplayName = nextPrayerName ? getPrayerDisplayName(nextPrayerName, targetTime) : "Loading...";
    const matchingPrayer = nextIdx !== -1 ? prayers[nextIdx] : null;
    const resolvedTime = matchingPrayer?.time || (targetTime ? formatTime(targetTime, timeFormat) : (nextPrayerTime || "--:--"));

    if (!prevDate || !targetTime) return {
      name: resolvedDisplayName,
      time: resolvedTime,
      targetTime: targetTime,
      progress: 0,
    };
    const start = prevDate.getTime();
    const end = targetTime.getTime();
    // Use minuteTickRef to trigger recalculation without depending on currentTime directly
    void minuteTickRef.current;
    const now = Date.now();
    if (end <= start) return {
      name: resolvedDisplayName,
      time: resolvedTime,
      targetTime: targetTime,
      progress: 0,
    };
    const progress = Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100));
    return {
      name: resolvedDisplayName,
      time: resolvedTime,
      targetTime: targetTime,
      progress,
    };
  }, [prayers, nextPrayerName, nextPrayerTime, targetTime, timeFormat]);

  // Persist compact Last-State snapshot cleanly whenever Home state mutates
  useEffect(() => {
    if (prayers.length < 5) return;
    const counts = buildHomeCountsAndPointers();
    saveHomeLastState({
      ...counts,
      dateKey: getLocalDatePartKey(new Date()),
      locationLabel: locationLabel || '',
      hijriDate: hijriDate || initialHomeSnapshot?.hijriDate || '',
      prayers: prayers.map((p) => ({
        name: p.name,
        time: p.time,
        dateIso: p.date instanceof Date && !isNaN(p.date.getTime()) ? p.date.toISOString() : undefined,
      })),
      nextPrayer: {
        name: nextPrayerName,
        time: nextPrayerTime,
        targetTimeIso: targetTime instanceof Date && !isNaN(targetTime.getTime()) ? targetTime.toISOString() : null,
      },
      suhoorIftaar,
    });
  }, [prayers, nextPrayerName, nextPrayerTime, targetTime, suhoorIftaar, locationLabel, hijriDate, initialHomeSnapshot?.hijriDate]);

  // Stable callbacks for PremiumDashboard props
  const onServiceClick = useCallback((route: string) => navigate(route, { replace: true }), [navigate]);
  const onVerseClick = useCallback(() => navigate('/quran', { replace: true }), [navigate]);
  const onHadithClick = useCallback(() => navigate('/hadith/collections', { replace: true }), [navigate]);
  const onNotificationClick = useCallback(() => navigate('/notification-history', { replace: true }), [navigate]);
  const onLocationClick = useCallback(() => {
    try {
      const mode = localStorage.getItem('noor_location_mode');
      if (mode !== 'manual' && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (pos?.coords && Number.isFinite(pos.coords.latitude) && Number.isFinite(pos.coords.longitude)) {
              location.setLocation(pos.coords.latitude, pos.coords.longitude, location.locationName, location.timeZone);
            }
          },
          (err) => {
            console.debug('[Dashboard] Modal open GPS lookup skipped:', err?.message || err);
          },
          { enableHighAccuracy: true, timeout: 5000, maximumAge: 30000 }
        );
      }
    } catch (err) {
      console.debug('[Dashboard] Modal GPS pre-check skipped:', err);
    }
    setShowManualLocationDialog(true);
  }, [location, setShowManualLocationDialog]);

return (
    <PageTransition skipTransition={!isFirstMount || !animationEnabled}>
      <PremiumDashboard
        hijriDate={hijriDate || initialHomeSnapshot?.hijriDate || ""}
        nextPrayer={nextPrayerInfo}
        previousPrayer={previousPrayerInfo}
        prayers={dashboardPrayers}
        locationLabel={locationLabel}
        onServiceClick={onServiceClick}
        onVerseClick={onVerseClick}
        onHadithClick={onHadithClick}
        onNotificationClick={onNotificationClick}
        onLocationClick={onLocationClick}
        showManualLocationDialog={showManualLocationDialog}
        setShowManualLocationDialog={setShowManualLocationDialog}
        LocationSearch={LocationSearch}
        GeocodingService={GeocodingService}
        AladhanAPI={AladhanAPI}
        location={location}
        prayerTimesHook={prayerTimesHook}
        loadingAPI={loadingAPI}
        setLoadingAPI={setLoadingAPI}
        toast={toast}
        suhoorIftaar={suhoorIftaar}
      />
    </PageTransition>
  );
}
