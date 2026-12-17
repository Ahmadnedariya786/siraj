import { useMemo, useState, useEffect, memo, useCallback } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { goBackOrFallback } from "@/lib/navigation";
import { AppBar } from "@/components/AppBar";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Calendar,
  Moon,
  Sun,
  TrendingUp,
  ArrowLeft,
  MapPin,
  Clock,
  RefreshCw,
  Flame,
  Check,
  BookOpen,
  Minus,
  Plus,
  Star,
  Heart,
  Gift,
  Trophy,
  Droplet,
  ChevronDown,
  RotateCcw,
} from "lucide-react";
import { LayoutManager } from "@/components/LayoutManager";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useLocationState } from "@/lib/location-state";
import { AladhanAPI } from "@/lib/aladhan-api";
import { IslamicRamadanAPI } from "@/lib/islamic-fasting-api";
import { useIslamicCalendar } from "@/hooks/useIslamicCalendar";
import { RamadanNotifications } from "@/lib/ramadan-notifications";
import { convertGregorianToHijri, getStoredHijriOffset } from "@/lib/hijri-date";
import {
  computeRamadanWidgetSummary,
  daysUntilRamadan as getCanonicalDaysUntilRamadan,
  formatUrduDateLabel,
} from "@/lib/widget-ramadan";
import {
  getFastingWindows,
  getSuhoorPrecautionMin,
  setSuhoorPrecautionMin,
  formatFastingFormulaText,
  STORAGE_SUHOOR_PRECAUTION,
} from "@/lib/prayer-times";
import { applyOffsetsToTimings, getPrayerMinuteOffsets, PRAYER_OFFSETS_CHANGED_EVENT } from "@/lib/prayer-offsets";
import { useSettings } from "@/contexts/SettingsContext";
import { useContentLanguage } from "@/lib/content-translator";
import { getRamadanStrings, type RamadanModeStrings } from "@/lib/ramadan-i18n";
import {
  formatDateKey,
  getDayWorshipLog,
  getRawWorshipDays,
  toggleFastingStatus,
  toggleTaraweehStatus,
  getLoggedFastingDateKeys,
  getLoggedTaraweehDateKeys,
  migrateLegacyRamadanRecordsToWorshipLog,
} from "@/lib/worship-log";
import { quranFeaturesService } from "@/lib/quran-features";
import {
  getSavedCurrency,
  saveCurrency,
  getCurrencyConfig,
  formatCurrencyAmount,
  getCharityQuickChips,
} from "@/lib/zakat-market-api";
import { CurrencyPickerModal } from "@/components/CurrencyPickerModal";
import { useModalScrollLock } from "@/hooks/useModalScrollLock";

const RAMADAN_STORAGE = "ramadan-data";

export interface StoredRamadanData {
  dailyQuranGoal: number;
  goodDeeds: number;
  waterRemindersEnabled: boolean;
  currency: string;
  totalsByCurrency: Record<string, number>;
  // Legacy migration flags (kept optional only so re-reads don't fail)
  charityAmount?: number;
  quranProgress?: number;
  fastingDays?: string[];
  tarawihPrayers?: string[];
}

function loadAndMigrateRamadanData(): StoredRamadanData {
  const defaultCurrency = getSavedCurrency() || "INR";
  const base: StoredRamadanData = {
    dailyQuranGoal: 20,
    goodDeeds: 0,
    waterRemindersEnabled: true,
    currency: defaultCurrency,
    totalsByCurrency: {},
  };

  try {
    const raw = localStorage.getItem(RAMADAN_STORAGE);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<StoredRamadanData>;
    let mutated = false;

    const totalsByCurrency: Record<string, number> =
      parsed.totalsByCurrency && typeof parsed.totalsByCurrency === "object"
        ? { ...parsed.totalsByCurrency }
        : {};

    // Migrate legacy flat USD charityAmount safely into totalsByCurrency.USD
    if (typeof parsed.charityAmount === "number" && parsed.charityAmount > 0 && totalsByCurrency.USD === undefined) {
      totalsByCurrency.USD = Math.max(0, parsed.charityAmount);
      mutated = true;
    }

    // Migrate legacy local fasting/tarawih arrays idempotently into single-source worship log
    if (
      (Array.isArray(parsed.fastingDays) && parsed.fastingDays.length > 0) ||
      (Array.isArray(parsed.tarawihPrayers) && parsed.tarawihPrayers.length > 0)
    ) {
      migrateLegacyRamadanRecordsToWorshipLog(parsed.fastingDays || [], parsed.tarawihPrayers || []);
      mutated = true;
    }

    // Migrate legacy local quranProgress if global store has 0 pages read
    if (typeof parsed.quranProgress === "number" && parsed.quranProgress > 0) {
      const currentGlobal = quranFeaturesService.getPagesReadCountSync();
      if (currentGlobal === 0) {
        quranFeaturesService.adjustPagesReadCount(Math.min(604, parsed.quranProgress));
      }
      mutated = true;
    }

    const activeCurrency =
      typeof parsed.currency === "string" && parsed.currency.trim()
        ? parsed.currency.toUpperCase()
        : defaultCurrency;

    const clean: StoredRamadanData = {
      dailyQuranGoal:
        typeof parsed.dailyQuranGoal === "number" && parsed.dailyQuranGoal > 0
          ? parsed.dailyQuranGoal
          : 20,
      goodDeeds:
        typeof parsed.goodDeeds === "number" && parsed.goodDeeds >= 0 ? parsed.goodDeeds : 0,
      waterRemindersEnabled:
        typeof parsed.waterRemindersEnabled === "boolean" ? parsed.waterRemindersEnabled : true,
      currency: activeCurrency,
      totalsByCurrency,
    };

    if (mutated || !parsed.totalsByCurrency || !parsed.currency) {
      localStorage.setItem(RAMADAN_STORAGE, JSON.stringify(clean));
    }

    return clean;
  } catch {
    return base;
  }
}

interface NextEventCountdownCardProps {
  enabled: boolean;
  suhoorEndsEpochMs: number;
  iftarEpochMs: number;
  tomorrowSuhoorEpochMs: number;
  suhoorTime: string;
  iftarTime: string;
  strings: RamadanModeStrings;
  isRtl: boolean;
}

const NextEventCountdownCard = memo(function NextEventCountdownCard({
  enabled,
  suhoorEndsEpochMs,
  iftarEpochMs,
  tomorrowSuhoorEpochMs,
  suhoorTime,
  iftarTime,
  strings,
  isRtl,
}: NextEventCountdownCardProps) {
  const [event, setEvent] = useState<{ name: string; time: string; countdown: string } | null>(null);

  useEffect(() => {
    if (!enabled || !suhoorEndsEpochMs || !iftarEpochMs) {
      setEvent(null);
      return;
    }

    const update = () => {
      const nowMs = Date.now();
      let name = strings.nextEventSuhoor;
      let time = suhoorTime;
      let targetMs = suhoorEndsEpochMs;

      if (nowMs < suhoorEndsEpochMs) {
        name = strings.nextEventSuhoor;
        time = suhoorTime;
        targetMs = suhoorEndsEpochMs;
      } else if (nowMs < iftarEpochMs) {
        name = strings.nextEventIftar;
        time = iftarTime;
        targetMs = iftarEpochMs;
      } else {
        name = strings.nextEventSuhoor;
        time = suhoorTime;
        targetMs = tomorrowSuhoorEpochMs || suhoorEndsEpochMs + 86_400_000;
      }

      const diff = Math.max(0, targetMs - nowMs);
      const hours = Math.floor(diff / 3_600_000);
      const minutes = Math.floor((diff % 3_600_000) / 60_000);
      const countdown = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;

      setEvent((prev) => {
        if (prev && prev.name === name && prev.time === time && prev.countdown === countdown) {
          return prev;
        }
        return { name, time, countdown };
      });
    };

    update();
    const handle = setInterval(update, 1000);
    return () => clearInterval(handle);
  }, [enabled, suhoorEndsEpochMs, iftarEpochMs, tomorrowSuhoorEpochMs, suhoorTime, iftarTime, strings]);

  if (!event) return null;

  return (
    <Card
      className="p-4 border"
      style={{
        background: "var(--accent-soft)",
        borderColor: "var(--border)",
      }}
    >
      <div className="flex items-center justify-between gap-2.5 min-w-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
            style={{ background: "var(--surface)", color: "var(--accent-text)" }}
          >
            <Clock className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className={`text-sm font-semibold whitespace-normal break-words ${
                isRtl ? "leading-[1.9] py-0.5" : "leading-snug"
              }`}
              style={{ color: "var(--accent-text)" }}
            >
              {event.name}
            </p>
            <p className={`text-xs text-[var(--text-secondary)] whitespace-normal break-words ${isRtl ? "leading-[1.9]" : ""}`}>
              {strings.inCountdown(event.countdown)}
            </p>
          </div>
        </div>
        <div className={isRtl ? "text-left shrink-0" : "text-right shrink-0"}>
          <p
            dir="ltr"
            className="text-lg font-bold tabular-nums whitespace-nowrap"
            style={{ color: "var(--accent-text)", direction: "ltr", unicodeBidi: "isolate" }}
          >
            {event.time}
          </p>
        </div>
      </div>
    </Card>
  );
});

export default function RamadanMode() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const location = useLocationState();
  const { timeFormat } = useSettings();
  const is24h = timeFormat === "24h";

  const { contentLang, setContentLang, isRtl } = useContentLanguage();
  const strings = useMemo(() => getRamadanStrings(contentLang), [contentLang]);

  const [hijriOffset, setHijriOffset] = useState<number>(() => getStoredHijriOffset());
  const [suhoorPrecaution, setSuhoorPrecaution] = useState<number>(() => getSuhoorPrecautionMin());

  // Persistent Ramadan session state (per-currency Charity, Good Deeds, Water toggle)
  const [data, setData] = useState<StoredRamadanData>(() => loadAndMigrateRamadanData());
  const [customCharityInput, setCustomCharityInput] = useState<string>("");
  const [showCurrencyModal, setShowCurrencyModal] = useState<boolean>(false);
  const [showResetModal, setShowResetModal] = useState<boolean>(false);

  // Synced Single-Source Trackers
  const [todayFasted, setTodayFasted] = useState<boolean>(() => getDayWorshipLog(formatDateKey(new Date())).fasted);
  const [tonightTarawih, setTonightTarawih] = useState<boolean>(() =>
    Boolean(getDayWorshipLog(formatDateKey(new Date())).taraweeh)
  );
  const [worshipVersion, setWorshipVersion] = useState<number>(0);
  const [quranPagesRead, setQuranPagesRead] = useState<number>(() => quranFeaturesService.getPagesReadCountSync());

  // Synchronous Prayer / Fasting Windows state
  const [resolvedApiTimes, setResolvedApiTimes] = useState<{ fajr?: string; maghrib?: string }>({});
  const [loadingTimes, setLoadingTimes] = useState<boolean>(false);
  const [apiSource, setApiSource] = useState<"islamic" | "aladhan" | "fallback">("fallback");
  const [dailyDua, setDailyDua] = useState<{
    title: string;
    arabic: string;
    translation: string;
    transliteration: string;
    reference: string;
  } | null>(null);
  const [dailyHadith, setDailyHadith] = useState<{
    arabic: string;
    english: string;
    source: string;
    grade: string;
  } | null>(null);

  useModalScrollLock(showResetModal);

  // Single-source fasting windows derived identically to Home Dashboard & Native Widget
  const fastingWindows = useMemo(() => {
    return getFastingWindows(
      new Date(),
      { latitude: location.latitude, longitude: location.longitude },
      {
        fajr: resolvedApiTimes.fajr,
        maghrib: resolvedApiTimes.maghrib,
        precautionMinutes: suhoorPrecaution,
        is24h,
      }
    );
  }, [location.latitude, location.longitude, resolvedApiTimes.fajr, resolvedApiTimes.maghrib, suhoorPrecaution, is24h]);

  const formulaText = useMemo(
    () => formatFastingFormulaText(suhoorPrecaution, contentLang),
    [suhoorPrecaution, contentLang]
  );

  // Synchronous Hijri & Ramadan season calculations
  const unifiedHijri = useMemo(() => convertGregorianToHijri(new Date(), hijriOffset), [hijriOffset]);
  const syncRamadanSummary = useMemo(
    () => computeRamadanWidgetSummary(new Date(), { hijriOffset }),
    [hijriOffset]
  );
  const { isRamadan, ramadanDay, error: islamicError } = useIslamicCalendar();

  const effectiveIsRamadan = syncRamadanSummary.isRamadan || isRamadan;
  const effectiveRamadanDay = syncRamadanSummary.isRamadan ? syncRamadanSummary.ramadanDay : ramadanDay;
  // IMPORTANT (Part 3.1): Before Ramadan starts, activeRamadanDay MUST be 0 (never highlight Day 1 as "today")
  const activeRamadanDay = effectiveIsRamadan && effectiveRamadanDay > 0 ? effectiveRamadanDay : 0;
  const effectiveDaysUntilRamadan = effectiveIsRamadan
    ? 0
    : getCanonicalDaysUntilRamadan(new Date(), hijriOffset);
  const nextRamadanHijriYear = syncRamadanSummary.ramadanHijriYear;

  const effectiveHijriDate = useMemo(() => {
    if (!unifiedHijri) return "";
    return contentLang === "ur" ? unifiedHijri.formattedHijriUr : unifiedHijri.formattedHijri;
  }, [unifiedHijri, contentLang]);

  const headerStatusPill = useMemo(() => {
    if (effectiveIsRamadan) {
      return strings.dayOf30Pill(activeRamadanDay || 1, nextRamadanHijriYear);
    }
    return strings.preRamadanPill(
      effectiveDaysUntilRamadan,
      syncRamadanSummary.ramadanStartShortMonthYear
    );
  }, [
    effectiveIsRamadan,
    activeRamadanDay,
    nextRamadanHijriYear,
    strings,
    effectiveDaysUntilRamadan,
    syncRamadanSummary.ramadanStartShortMonthYear,
  ]);

  // Predicted Gregorian start date for the 30-day Ramadan grid
  const ramadanStartDate = useMemo(() => {
    const iso = syncRamadanSummary.ramadanStartDateIso;
    const [y, m, d] = iso.split("-").map(Number);
    if (y && m && d) {
      return new Date(y, m - 1, d, 12, 0, 0, 0);
    }
    const fallback = new Date();
    fallback.setHours(12, 0, 0, 0);
    return fallback;
  }, [syncRamadanSummary.ramadanStartDateIso]);

  const ramadanStartDateLabel = useMemo(() => {
    if (contentLang === "ur") {
      return formatUrduDateLabel(ramadanStartDate);
    }
    return ramadanStartDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }, [ramadanStartDate, contentLang]);

  // Listen to Hijri basis, Suhoor precaution, Prayer offsets, Currency, Worship Journal, and Global Quran progress
  useEffect(() => {
    const syncOffset = () => setHijriOffset(getStoredHijriOffset());
    const syncPrecaution = () => setSuhoorPrecaution(getSuhoorPrecautionMin());
    const syncWorship = () => {
      const todayKey = formatDateKey(new Date());
      const log = getDayWorshipLog(todayKey);
      setTodayFasted(log.fasted);
      setTonightTarawih(Boolean(log.taraweeh));
      setWorshipVersion((v) => v + 1);
    };
    const syncQuran = () => {
      setQuranPagesRead(quranFeaturesService.getPagesReadCountSync());
    };
    const syncCurrency = (e: Event) => {
      const custom = e as CustomEvent<{ currency?: string }>;
      const nextCode = custom?.detail?.currency || getSavedCurrency();
      if (nextCode) {
        setData((prev) => {
          if (prev.currency === nextCode) return prev;
          const next = { ...prev, currency: nextCode };
          try {
            localStorage.setItem(RAMADAN_STORAGE, JSON.stringify(next));
          } catch {
            // Safe storage fallback
          }
          return next;
        });
      }
    };

    window.addEventListener("hijri-date-offset-changed", syncOffset);
    window.addEventListener("suhoor-precaution-changed", syncPrecaution);
    window.addEventListener(PRAYER_OFFSETS_CHANGED_EVENT, syncPrecaution);
    window.addEventListener("salah-updated", syncWorship);
    window.addEventListener("noorconnect:quran-progress-changed", syncQuran);
    window.addEventListener("noor-currency-updated", syncCurrency);

    return () => {
      window.removeEventListener("hijri-date-offset-changed", syncOffset);
      window.removeEventListener("suhoor-precaution-changed", syncPrecaution);
      window.removeEventListener(PRAYER_OFFSETS_CHANGED_EVENT, syncPrecaution);
      window.removeEventListener("salah-updated", syncWorship);
      window.removeEventListener("noorconnect:quran-progress-changed", syncQuran);
      window.removeEventListener("noor-currency-updated", syncCurrency);
    };
  }, []);

  const loadRamadanTimes = useCallback(async () => {
    setLoadingTimes(true);
    try {
      const resolvedMethodId = AladhanAPI.getResolvedMethodId();
      const resolvedSchool = AladhanAPI.getResolvedSchool();

      const hasValidCache = AladhanAPI.isCachedDataValid(
        location.latitude,
        location.longitude,
        resolvedSchool,
        resolvedMethodId
      );

      if (!hasValidCache) {
        await AladhanAPI.fetchMonthlyCalendar(
          location.latitude,
          location.longitude,
          undefined,
          undefined,
          resolvedMethodId,
          resolvedSchool
        );
      }

      const result = await AladhanAPI.getTodaysPrayerTimes(
        location.latitude,
        location.longitude,
        resolvedMethodId,
        resolvedSchool
      );
      const offsets = getPrayerMinuteOffsets();
      const timings = applyOffsetsToTimings(result.timings, offsets);

      // Single source rule: Home Fajr & Home Maghrib (with Ihtiyat, never earlier Sunset)
      setResolvedApiTimes({
        fajr: timings.Fajr,
        maghrib: timings.Maghrib,
      });
      setApiSource("aladhan");

      try {
        const ramadanData = await IslamicRamadanAPI.getTodaysRamadanTimes(
          location.latitude,
          location.longitude,
          resolvedMethodId
        );
        if (ramadanData.fullData.status === "success" && ramadanData.fullData.resource) {
          setDailyDua(ramadanData.fullData.resource.dua);
          setDailyHadith(ramadanData.fullData.resource.hadith);
        }
      } catch {
        // Optional enrichment skipped silently offline
      }

      if (effectiveIsRamadan && activeRamadanDay > 0) {
        const ramadanNotifications = RamadanNotifications.getInstance();
        await ramadanNotifications.scheduleDailyRamadanNotifications(
          timings.Fajr,
          timings.Maghrib,
          timings.Isha,
          location.locationName || "Your City",
          activeRamadanDay,
          data.waterRemindersEnabled
        );
      }
    } catch {
      setResolvedApiTimes({});
      setApiSource("fallback");
    } finally {
      setLoadingTimes(false);
    }
  }, [
    location.latitude,
    location.longitude,
    location.locationName,
    effectiveIsRamadan,
    activeRamadanDay,
    data.waterRemindersEnabled,
  ]);

  useEffect(() => {
    loadRamadanTimes();
  }, [loadRamadanTimes]);

  // Save helper for persistent Ramadan preferences/charity/deeds
  const saveData = useCallback((newData: StoredRamadanData) => {
    setData(newData);
    try {
      localStorage.setItem(RAMADAN_STORAGE, JSON.stringify(newData));
    } catch {
      // Safe storage fallback
    }
  }, []);

  // Toggle precaution between 10m & 0m right inside Ramadan Mode
  const handleQuickPrecaution = (minutes: number) => {
    const next = setSuhoorPrecautionMin(minutes);
    setSuhoorPrecaution(next);
    try {
      localStorage.setItem(STORAGE_SUHOOR_PRECAUTION, String(next));
    } catch {
      // Safe fallback
    }
  };

  // Single-source Fasting toggle ('salah-tracker' via worship-log.ts)
  const toggleTodayFast = () => {
    const todayKey = formatDateKey(new Date());
    const updated = toggleFastingStatus(todayKey, effectiveIsRamadan ? "ramadan" : "sunnah");
    setTodayFasted(updated.fasted);
    setWorshipVersion((v) => v + 1);
    toast({
      title: updated.fasted ? strings.toastFastMarked : strings.toastFastUnmarked,
    });
  };

  // Single-source Taraweeh toggle ('salah-tracker' via worship-log.ts)
  const toggleTarawih = () => {
    const todayKey = formatDateKey(new Date());
    const updated = toggleTaraweehStatus(todayKey);
    const completed = Boolean(updated.taraweeh);
    setTonightTarawih(completed);
    setWorshipVersion((v) => v + 1);
    toast({
      title: completed ? strings.toastTarawihMarked : strings.toastTarawihUnmarked,
    });
  };

  // Single-source Global Quran Reading updater
  const updateQuranProgress = (delta: number) => {
    const updatedCount = quranFeaturesService.adjustPagesReadCount(delta);
    setQuranPagesRead(updatedCount);
  };

  // Per-currency Charity actions
  const activeCurrency = (data.currency || getSavedCurrency() || "INR").toUpperCase();
  const activeCurrencyConfig = useMemo(() => getCurrencyConfig(activeCurrency), [activeCurrency]);
  const activeCurrencyTotal = Math.max(0, Number(data.totalsByCurrency?.[activeCurrency] || 0));
  const quickChips = useMemo(() => getCharityQuickChips(activeCurrency), [activeCurrency]);

  const handleSelectCurrency = (code: string) => {
    const upper = code.toUpperCase();
    saveCurrency(upper);
    saveData({
      ...data,
      currency: upper,
    });
  };

  const addCharity = (amount: number) => {
    const current = Math.max(0, Number(data.totalsByCurrency?.[activeCurrency] || 0));
    const nextTotal = Math.max(0, current + amount);
    const nextTotals = {
      ...data.totalsByCurrency,
      [activeCurrency]: nextTotal,
    };
    saveData({
      ...data,
      currency: activeCurrency,
      totalsByCurrency: nextTotals,
    });
    if (amount > 0) {
      toast({
        title: strings.toastCharityAdded(formatCurrencyAmount(amount, activeCurrency)),
        description: strings.toastCharityDesc,
      });
    }
  };

  const handleCustomCharitySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customCharityInput.replace(/[^0-9.]/g, "");
    const parsed = parseFloat(cleaned);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    addCharity(Math.round(parsed));
    setCustomCharityInput("");
  };

  const addGoodDeed = () => {
    saveData({
      ...data,
      goodDeeds: data.goodDeeds + 1,
    });
    toast({
      title: strings.toastGoodDeed,
      description: strings.toastGoodDeedDesc,
    });
  };

  const toggleWaterReminders = () => {
    const nextEnabled = !data.waterRemindersEnabled;
    saveData({
      ...data,
      waterRemindersEnabled: nextEnabled,
    });
    toast({
      title: nextEnabled ? strings.toastWaterEnabled : strings.toastWaterDisabled,
      description: nextEnabled ? strings.toastWaterEnabledDesc : strings.toastWaterDisabledDesc,
    });
  };

  const confirmResetRamadan = () => {
    saveData({
      dailyQuranGoal: data.dailyQuranGoal,
      goodDeeds: 0,
      waterRemindersEnabled: true,
      currency: activeCurrency, // Keep chosen currency intact!
      totalsByCurrency: {}, // Zero out all per-currency charity totals cleanly
    });
    setCustomCharityInput("");
    setShowResetModal(false);
    toast({ title: strings.toastResetDone });
  };

  // Compute Ramadan window days & synced journal counts from worship-log.ts
  const { ramadanDayEntries, fastedCount, tarawihCount } = useMemo(() => {
    void worshipVersion;
    const rawDays = getRawWorshipDays();
    const entries = Array.from({ length: 30 }).map((_, idx) => {
      const d = new Date(ramadanStartDate);
      d.setDate(ramadanStartDate.getDate() + idx);
      const key = formatDateKey(d);
      const rec = rawDays[key] || {};
      return {
        dayNum: idx + 1,
        key,
        isFasted: Boolean(rec.fasted),
        isTarawih: Boolean(rec.taraweeh),
      };
    });

    if (effectiveIsRamadan) {
      return {
        ramadanDayEntries: entries,
        fastedCount: entries.filter((e) => e.isFasted).length,
        tarawihCount: entries.filter((e) => e.isTarawih).length,
      };
    }

    // Off-season / preparation: reflect live synced counts from 'salah-tracker'
    const allFasted = getLoggedFastingDateKeys(false).length;
    const allTarawih = getLoggedTaraweehDateKeys().length;
    return {
      ramadanDayEntries: entries,
      fastedCount: allFasted,
      tarawihCount: allTarawih,
    };
  }, [worshipVersion, ramadanStartDate, effectiveIsRamadan]);

  const fastingPercentage = Math.min(100, Math.round((fastedCount / 30) * 100));
  const tarawihPercentage = Math.min(100, Math.round((tarawihCount / 30) * 100));
  const quranPercentage = Math.min(100, (quranPagesRead / 604) * 100);
  const juzCompleted = Math.min(30, Math.floor(quranPagesRead / 20));
  const eidDaysRemaining = Math.max(0, 30 - (activeRamadanDay || 1));

  return (
    <LayoutManager>
      <div
        dir={isRtl ? "rtl" : "ltr"}
        className={`min-h-screen w-full min-w-0 overflow-x-clip bg-transparent relative z-10 ${isRtl ? "font-urdu" : ""}`}
        style={{ fontFamily: isRtl ? "var(--font-urdu), serif" : undefined }}
        data-testid="ramadan-page-root"
      >
        <AppBar title={strings.pageTitle} />

        <div className="max-w-lg mx-auto w-full min-w-0 px-3 sm:px-4 pt-3 pb-8 space-y-4">
          {/* ── Clean 2-Row Responsive Header (320px–480px safe, zero overflow/clipping) ── */}
          <header className="space-y-2 min-w-0">
            {/* Row 1: Back | Title + Subtitle (no truncate) | English / اردو Toggle */}
            <div
              data-testid="ramadan-header-row"
              className="flex items-center justify-between gap-2 min-w-0"
            >
              <Button
                variant="ghost"
                size="icon"
                onClick={() => goBackOrFallback(navigate, "/dashboard")}
                className="w-8 h-8 rounded-full shrink-0 border border-[var(--border)] bg-[var(--surface)]"
                aria-label={isRtl ? "واپس" : "Back"}
              >
                <ArrowLeft className={`w-4 h-4 ${isRtl ? "rotate-180" : ""}`} />
              </Button>

              <div className="flex-1 min-w-0">
                <h1
                  className="text-sm sm:text-base font-bold font-arabic leading-[1.7] py-0.5 whitespace-normal break-words text-[var(--text-primary)]"
                  dir="rtl"
                  style={{ textAlign: isRtl ? "right" : "left" }}
                >
                  رمضان مبارك
                </h1>
                <p
                  className={`text-[11px] text-[var(--text-secondary)] whitespace-normal break-words ${
                    isRtl ? "leading-[1.9] py-0.5" : "leading-tight"
                  }`}
                >
                  {strings.mubarakSubtitle}
                </p>
              </div>

              {/* Segmented English | اردو Toggle */}
              <div
                className="inline-flex items-center gap-0.5 p-0.5 rounded-full border border-[var(--border)] select-none shrink-0"
                style={{ background: "var(--surface-2)" }}
                role="radiogroup"
                aria-label="Language toggle"
                data-testid="ramadan-lang-toggle"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={contentLang === "en"}
                  data-testid="ramadan-lang-en"
                  onClick={() => setContentLang("en")}
                  className="px-2 py-1 rounded-full text-[10px] sm:text-[11px] font-semibold cursor-pointer transition-colors leading-normal"
                  style={{
                    background: contentLang === "en" ? "var(--accent)" : "transparent",
                    color: contentLang === "en" ? "var(--on-accent)" : "var(--text-secondary)",
                    fontFamily: "var(--font-sans, sans-serif)",
                  }}
                >
                  English
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={contentLang === "ur"}
                  data-testid="ramadan-lang-ur"
                  onClick={() => setContentLang("ur")}
                  className="px-2 py-1 rounded-full text-[10px] sm:text-[11px] font-semibold cursor-pointer transition-colors font-urdu leading-normal"
                  style={{
                    background: contentLang === "ur" ? "var(--accent)" : "transparent",
                    color: contentLang === "ur" ? "var(--on-accent)" : "var(--text-secondary)",
                    fontFamily: "var(--font-urdu), serif",
                  }}
                >
                  اردو
                </button>
              </div>
            </div>

            {/* Row 2: Full-width wrapping metadata pill row */}
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span
                data-testid="ramadan-header-counter"
                className={`text-[11px] font-bold px-2.5 py-1 rounded-full border tabular-nums whitespace-normal break-words max-w-full ${
                  isRtl ? "leading-[1.9]" : "leading-normal"
                }`}
                style={{
                  background: "var(--accent-soft)",
                  borderColor: "var(--border)",
                  color: "var(--accent-text)",
                }}
              >
                {isRtl ? (
                  effectiveIsRamadan ? (
                    <span>
                      دن <bdi dir="ltr">{activeRamadanDay || 1}</bdi> · رمضان{" "}
                      <bdi dir="ltr">{nextRamadanHijriYear}</bdi>
                    </span>
                  ) : (
                    <span>
                      <bdi dir="ltr">{effectiveDaysUntilRamadan}</bdi> دن باقی
                      {syncRamadanSummary.ramadanStartMonthYearUr ? (
                        <>
                          {" · "}
                          <span>{syncRamadanSummary.ramadanStartMonthYearUr}</span>
                        </>
                      ) : null}
                    </span>
                  )
                ) : (
                  headerStatusPill
                )}
              </span>
            </div>
          </header>

          {/* ── Ramadan Status Card (Theme Harmonized) ── */}
          <Card
            className="p-4 border"
            style={{
              background: effectiveIsRamadan ? "var(--accent-soft)" : "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <div className="text-center space-y-1.5">
              {effectiveIsRamadan ? (
                <>
                  <div className="flex items-center justify-center gap-2">
                    <Moon className="w-4 h-4 text-[var(--accent-text)]" />
                    <p className="font-semibold text-sm text-[var(--accent-text)]">
                      {strings.ramadanActive}
                    </p>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {strings.dayXof30(activeRamadanDay || 1)}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">{effectiveHijriDate}</p>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-center gap-2">
                    <Calendar className="w-4 h-4 text-[var(--accent-text)]" />
                    <p className="font-semibold text-sm text-[var(--text-primary)]">
                      {strings.ramadanNotStarted}
                    </p>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {strings.startsInBanner(
                      effectiveDaysUntilRamadan,
                      isRtl
                        ? syncRamadanSummary.ramadanStartMonthYearUr
                        : syncRamadanSummary.ramadanStartMonthYear
                    )}
                  </p>
                  {effectiveHijriDate && (
                    <p className="text-xs text-[var(--text-secondary)]">
                      {strings.currentDatePrefix}: {effectiveHijriDate}
                    </p>
                  )}
                </>
              )}
              {islamicError && (
                <p className="text-xs text-[var(--text-secondary)]">{islamicError}</p>
              )}
            </div>
          </Card>

          {/* Eid Countdown (only inside Ramadan) */}
          {effectiveIsRamadan && (
            <Card
              className="p-4 border"
              style={{
                background: "var(--accent-soft)",
                borderColor: "var(--accent)",
              }}
            >
              <div className="text-center space-y-1.5">
                <div className="flex items-center justify-center gap-2">
                  <Gift className="w-5 h-5 text-[var(--accent-text)]" />
                  <p className="font-semibold text-[var(--accent-text)]">{strings.eidCountdown}</p>
                </div>
                <p className="text-3xl font-bold tabular-nums text-[var(--accent-text)]">
                  {eidDaysRemaining}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {strings.daysUntilEid(eidDaysRemaining)}
                </p>
                <div className="flex items-center justify-center gap-1 text-xs text-[var(--text-secondary)]">
                  <Star className="w-3 h-3 text-[var(--accent)]" />
                  <span>{strings.prepareForEid}</span>
                  <Star className="w-3 h-3 text-[var(--accent)]" />
                </div>
              </div>
            </Card>
          )}

          {/* Location Info */}
          <Card className="p-3 bg-[var(--surface)] border border-[var(--border)] min-w-0">
            <div className="flex items-start gap-2 text-xs sm:text-sm text-[var(--text-secondary)] min-w-0">
              <MapPin className="w-4 h-4 shrink-0 text-[var(--accent)] mt-0.5" />
              <span
                className={`min-w-0 flex-1 whitespace-normal break-words ${
                  isRtl ? "leading-[2.0] py-0.5" : "leading-snug"
                }`}
              >
                {strings.locationPrefix}:{" "}
                <bdi dir="ltr">{location.locationName || "Ahmedabad, India"}</bdi>
              </span>
            </div>
          </Card>

          {/* ── Suhoor Ends & Iftar Time Cards (Single-source getFastingWindows + 1-line times) ── */}
          <div className="space-y-3 min-w-0">
            <div className="grid grid-cols-2 gap-2 sm:gap-3 min-w-0">
              <Card
                className="p-2.5 sm:p-4 border min-w-0"
                style={{
                  background: "var(--surface)",
                  borderColor: "var(--border)",
                }}
              >
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                  <div
                    className="w-8 h-8 sm:w-11 sm:h-11 rounded-full flex items-center justify-center shrink-0"
                    style={{ background: "var(--accent-soft)", color: "var(--accent-text)" }}
                  >
                    <Moon className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[11px] sm:text-xs text-[var(--text-secondary)] whitespace-normal break-words ${
                        isRtl ? "leading-[1.9] py-0.5" : "leading-tight"
                      }`}
                    >
                      {strings.suhoorEnds}
                    </p>
                    <p
                      dir="ltr"
                      data-testid="ramadan-suhoor-time"
                      className="text-[15px] sm:text-xl font-bold tabular-nums whitespace-nowrap text-[var(--text-primary)]"
                      style={{ direction: "ltr", unicodeBidi: "isolate" }}
                    >
                      {fastingWindows.suhoorEndsFormatted}
                    </p>
                  </div>
                </div>
              </Card>

              <Card
                className="p-2.5 sm:p-4 border min-w-0"
                style={{
                  background: "var(--surface)",
                  borderColor: "var(--border)",
                }}
              >
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                  <div
                    className="w-8 h-8 sm:w-11 sm:h-11 rounded-full flex items-center justify-center shrink-0"
                    style={{ background: "var(--accent-soft)", color: "var(--accent-text)" }}
                  >
                    <Sun className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[11px] sm:text-xs text-[var(--text-secondary)] whitespace-normal break-words ${
                        isRtl ? "leading-[1.9] py-0.5" : "leading-tight"
                      }`}
                    >
                      {strings.iftarTime}
                    </p>
                    <p
                      dir="ltr"
                      data-testid="ramadan-iftar-time"
                      className="text-[15px] sm:text-xl font-bold tabular-nums whitespace-nowrap text-[var(--text-primary)]"
                      style={{ direction: "ltr", unicodeBidi: "isolate" }}
                    >
                      {fastingWindows.iftarFormatted}
                    </p>
                  </div>
                </div>
              </Card>
            </div>

            {/* Formula Chip + Quick 10m / 0m Precaution Toggle */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] min-w-0">
              <p
                className={`text-[11px] text-center sm:text-start text-[var(--text-secondary)] whitespace-normal break-words min-w-0 w-full sm:w-auto sm:flex-1 ${
                  isRtl ? "leading-[2.0] py-0.5" : "leading-relaxed"
                }`}
                data-testid="suhoor-iftar-caption"
              >
                {formulaText}
              </p>

              <div
                className="inline-flex items-center gap-1 p-0.5 rounded-full border border-[var(--border)] shrink-0"
                style={{ background: "var(--surface)" }}
                role="group"
                aria-label={strings.precautionLabel}
              >
                {[10, 0].map((val) => {
                  const isActive = suhoorPrecaution === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      data-testid={`precaution-pill-${val}`}
                      onClick={() => handleQuickPrecaution(val)}
                      className="px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer transition-colors whitespace-nowrap leading-normal"
                      style={{
                        background: isActive ? "var(--accent)" : "transparent",
                        color: isActive ? "var(--on-accent)" : "var(--text-secondary)",
                      }}
                    >
                      {val === 10 ? strings.precaution10m : strings.precaution0m}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Fasting Duration */}
            <Card className="p-3 bg-[var(--surface)] border border-[var(--border)] min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Clock className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                  <span className={`text-xs sm:text-sm font-medium whitespace-normal break-words ${isRtl ? "leading-[1.9]" : ""}`}>
                    {strings.fastingDuration}
                  </span>
                </div>
                <span
                  dir="ltr"
                  className="text-xs sm:text-sm font-bold tabular-nums text-[var(--accent-text)] shrink-0"
                >
                  {fastingWindows.fastingDurationFormatted}
                </span>
              </div>
            </Card>

            {/* Hijri Date */}
            <Card className="p-3 bg-[var(--surface)] border border-[var(--border)] min-w-0" data-testid="ramadan-hijri-row">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Calendar className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                  <span className={`text-xs sm:text-sm font-medium whitespace-normal break-words ${isRtl ? "leading-[1.9]" : ""}`}>
                    {strings.hijriDate}
                  </span>
                </div>
                <span className={`text-xs sm:text-sm text-[var(--text-secondary)] whitespace-normal break-words min-w-0 ${isRtl ? "leading-[1.9]" : ""}`}>
                  {effectiveHijriDate}
                </span>
              </div>
            </Card>

            {/* Source Indicator */}
            <Card className="p-3 bg-[var(--surface)] border border-[var(--border)]" data-testid="ramadan-source-row">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      background: apiSource === "aladhan" ? "var(--success)" : "var(--accent)",
                    }}
                  />
                  <span className="text-xs sm:text-sm font-medium">{strings.dataSource}</span>
                </div>
                <div className={isRtl ? "text-left" : "text-right"}>
                  <span className="text-xs block font-medium text-[var(--accent-text)]">
                    {apiSource === "islamic"
                      ? strings.sourceIslamicApi
                      : apiSource === "aladhan"
                        ? strings.sourceAladhanSynced
                        : strings.sourceOfflineEngine}
                  </span>
                  <span className="text-[11px] text-[var(--text-secondary)] block" data-testid="ramadan-data-source-year">
                    {isRtl ? `رمضان ${nextRamadanHijriYear} ھ` : `Ramadan ${nextRamadanHijriYear} AH`}
                  </span>
                </div>
              </div>
            </Card>

            {/* Next Event Countdown */}
            <NextEventCountdownCard
              enabled={effectiveIsRamadan}
              suhoorEndsEpochMs={fastingWindows.suhoorEnds.getTime()}
              iftarEpochMs={fastingWindows.iftar.getTime()}
              tomorrowSuhoorEpochMs={fastingWindows.tomorrowSuhoorEnds.getTime()}
              suhoorTime={fastingWindows.suhoorEndsFormatted}
              iftarTime={fastingWindows.iftarFormatted}
              strings={strings}
              isRtl={isRtl}
            />

            {/* Refresh Button */}
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                IslamicRamadanAPI.clearCache();
                AladhanAPI.clearCachedData();
                loadRamadanTimes();
              }}
              disabled={loadingTimes}
            >
              <RefreshCw className={`w-4 h-4 me-2 ${loadingTimes ? "animate-spin" : ""}`} />
              {loadingTimes ? strings.updatingTimes : strings.refreshTimes}
            </Button>
          </div>

          {/* ── Fasting Progress Tracker (Synced with Worship & Fasting Journal) ── */}
          <Card className="p-4 space-y-4 bg-[var(--surface)] border border-[var(--border)] min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <Flame className="w-5 h-5 text-[var(--accent)] shrink-0" />
                <div className="min-w-0 flex-1">
                  <span className={`font-medium block whitespace-normal break-words ${isRtl ? "leading-[1.9] py-0.5" : ""}`}>
                    {strings.fastingProgress}
                  </span>
                  <span className={`text-[10px] text-[var(--text-secondary)] block whitespace-normal break-words ${isRtl ? "leading-[1.9]" : ""}`}>
                    {strings.syncedWithJournal}
                  </span>
                </div>
              </div>
              <span className="text-xs sm:text-sm text-[var(--text-secondary)] shrink-0 tabular-nums">
                {isRtl ? (
                  <>
                    <bdi dir="ltr">{fastedCount}/30</bdi> دن
                  </>
                ) : (
                  strings.daysRatio(fastedCount)
                )}
              </span>
            </div>

            <Progress value={fastingPercentage} className="h-3" data-testid="ramadan-fasting-progress" />

            <div className="grid grid-cols-10 gap-1" data-testid="ramadan-fasting-grid">
              {ramadanDayEntries.map((entry) => {
                const isTodayCell = activeRamadanDay > 0 && entry.dayNum === activeRamadanDay;
                return (
                  <div
                    key={entry.dayNum}
                    data-day={entry.dayNum}
                    data-today={isTodayCell ? "true" : "false"}
                    className="aspect-square rounded flex items-center justify-center text-center text-xs font-medium p-0"
                    style={
                      entry.isFasted
                        ? { background: "var(--success)", color: "#ffffff" }
                        : isTodayCell
                          ? {
                              background: "var(--accent-soft)",
                              color: "var(--accent-text)",
                              border: "2px solid var(--accent)",
                            }
                          : {
                              background: "var(--surface-2)",
                              color: "var(--text-secondary)",
                              border: "1px solid var(--border)",
                            }
                    }
                  >
                    <span dir="ltr" className="inline-block font-sans tabular-nums leading-none text-center">
                      {entry.dayNum}
                    </span>
                  </div>
                );
              })}
            </div>

            <Button
              className="w-full min-h-[42px] h-auto py-2 whitespace-normal leading-normal"
              data-testid="ramadan-mark-fasted-btn"
              variant={todayFasted ? "outline" : "default"}
              onClick={toggleTodayFast}
            >
              {todayFasted ? (
                <>
                  <Check className="w-4 h-4 me-2" />
                  {strings.todayFastedBtn}
                </>
              ) : (
                strings.markTodayFastedBtn
              )}
            </Button>
          </Card>

          {/* Daily Dua */}
          {dailyDua && (
            <Card className="p-4 space-y-4 bg-[var(--surface)] border border-[var(--border)]">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[var(--accent)]" />
                <span className="font-medium text-[var(--accent-text)]">{strings.dailyDua}</span>
              </div>

              <div className="space-y-3">
                <div>
                  <h4 className="text-sm font-semibold text-[var(--text-primary)] mb-2">{dailyDua.title}</h4>
                  <p className="text-right text-lg arabic-text leading-loose mb-2" dir="rtl">
                    {dailyDua.arabic}
                  </p>
                </div>

                <div className="text-xs text-[var(--text-secondary)] space-y-1">
                  <p>
                    <strong>{strings.transliterationLabel}</strong> {dailyDua.transliteration}
                  </p>
                  <p>
                    <strong>{strings.translationLabel}</strong> {dailyDua.translation}
                  </p>
                  <p>
                    <strong>{strings.referenceLabel}</strong> {dailyDua.reference}
                  </p>
                </div>
              </div>
            </Card>
          )}

          {/* Daily Hadith */}
          {dailyHadith && (
            <Card className="p-4 space-y-4 bg-[var(--surface)] border border-[var(--border)]">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[var(--accent)]" />
                <span className="font-medium text-[var(--accent-text)]">{strings.dailyHadith}</span>
              </div>

              <div className="space-y-3">
                <p className="text-right text-lg arabic-text leading-loose" dir="rtl">
                  {dailyHadith.arabic}
                </p>

                <div className="text-xs text-[var(--text-secondary)] space-y-1">
                  <p>
                    <strong>{strings.englishLabel}</strong> {dailyHadith.english}
                  </p>
                  <p>
                    <strong>{strings.sourceLabel}</strong> {dailyHadith.source}
                  </p>
                  <p>
                    <strong>{strings.gradeLabel}</strong> {dailyHadith.grade}
                  </p>
                </div>
              </div>
            </Card>
          )}

          {/* ── Tarawih Prayers Tracker (Synced with Worship Log) ── */}
          <Card className="p-4 space-y-4 bg-[var(--surface)] border border-[var(--border)] min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <Star className="w-5 h-5 text-[var(--accent)] shrink-0" />
                <span className={`font-medium whitespace-normal break-words ${isRtl ? "leading-[1.9] py-0.5" : ""}`}>
                  {strings.tarawihPrayers}
                </span>
              </div>
              <span className="text-xs sm:text-sm text-[var(--text-secondary)] shrink-0 tabular-nums">
                {isRtl ? (
                  <>
                    <bdi dir="ltr">{tarawihCount}/30</bdi> راتیں
                  </>
                ) : (
                  strings.nightsRatio(tarawihCount)
                )}
              </span>
            </div>

            <Progress value={tarawihPercentage} className="h-3" data-testid="ramadan-tarawih-progress" />

            <div className="grid grid-cols-10 gap-1" data-testid="ramadan-tarawih-grid">
              {ramadanDayEntries.map((entry) => {
                const isTonightCell = activeRamadanDay > 0 && entry.dayNum === activeRamadanDay;
                return (
                  <div
                    key={entry.dayNum}
                    data-day={entry.dayNum}
                    data-today={isTonightCell ? "true" : "false"}
                    className="aspect-square rounded flex items-center justify-center text-center text-xs font-medium p-0"
                    style={
                      entry.isTarawih
                        ? { background: "var(--accent)", color: "var(--on-accent)" }
                        : isTonightCell
                          ? {
                              background: "var(--accent-soft)",
                              color: "var(--accent-text)",
                              border: "2px solid var(--accent)",
                            }
                          : {
                              background: "var(--surface-2)",
                              color: "var(--text-secondary)",
                              border: "1px solid var(--border)",
                            }
                    }
                  >
                    <span dir="ltr" className="inline-block font-sans tabular-nums leading-none text-center">
                      {entry.dayNum}
                    </span>
                  </div>
                );
              })}
            </div>

            <Button
              className="w-full min-h-[42px] h-auto py-2 whitespace-normal leading-normal"
              data-testid="ramadan-mark-tarawih-btn"
              variant={tonightTarawih ? "outline" : "default"}
              onClick={toggleTarawih}
            >
              {tonightTarawih ? (
                <>
                  <Check className="w-4 h-4 me-2" />
                  {strings.tonightTarawihDone}
                </>
              ) : (
                <>
                  <Star className="w-4 h-4 me-2" />
                  {strings.markTonightTarawih}
                </>
              )}
            </Button>
          </Card>

          {/* ── Water Reminders Settings ── */}
          <Card className="p-4 space-y-4 bg-[var(--surface)] border border-[var(--border)] min-w-0">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <Droplet className="w-5 h-5 text-[var(--accent)] shrink-0" />
                <span className={`font-medium whitespace-normal break-words ${isRtl ? "leading-[1.9] py-0.5" : ""}`}>
                  {strings.waterReminders}
                </span>
              </div>
              <Switch
                checked={data.waterRemindersEnabled}
                onCheckedChange={toggleWaterReminders}
                aria-label={strings.waterReminders}
              />
            </div>

            <div className={`text-xs sm:text-sm text-[var(--text-secondary)] space-y-2 ${isRtl ? "leading-[2.05]" : ""}`}>
              <p>
                <strong>{strings.afterIftarHeading}</strong>
              </p>
              <ul className={`ms-3 space-y-1.5 text-xs ${isRtl ? "leading-[2.0]" : ""}`}>
                {strings.waterAfterList.map((line, i) => (
                  <li key={i} className="break-words">{line}</li>
                ))}
              </ul>

              <p className="mt-2">
                <strong>{strings.beforeSuhoorHeading}</strong>
              </p>
              <ul className={`ms-3 space-y-1.5 text-xs ${isRtl ? "leading-[2.0]" : ""}`}>
                <li className="break-words">{strings.waterBeforeNote}</li>
              </ul>

              <p className={`mt-2 text-xs text-[var(--text-secondary)] break-words ${isRtl ? "leading-[2.0]" : ""}`}>
                {strings.waterHelpText}
              </p>
            </div>
          </Card>

          {/* ── Multi-Currency Charity & Good Deeds ── */}
          <div className="space-y-3 min-w-0">
            {/* Full-width or clean Charity Card with Shared Picker, Per-Currency Totals & Custom Input */}
            <Card
              className="p-3.5 sm:p-4 border space-y-3 min-w-0"
              style={{
                background: "var(--surface)",
                borderColor: "var(--border)",
              }}
              data-testid="ramadan-charity-card"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <Heart className="w-5 h-5 text-[var(--accent)] shrink-0" />
                  <span className={`font-medium text-[var(--accent-text)] whitespace-normal break-words ${isRtl ? "leading-[1.9] py-0.5" : ""}`}>
                    {strings.charity}
                  </span>
                </div>

                <button
                  type="button"
                  data-testid="charity-currency-picker-btn"
                  onClick={() => setShowCurrencyModal(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-xs font-bold text-[var(--text-primary)] hover:border-[var(--accent)] cursor-pointer shrink-0"
                >
                  <span>{activeCurrencyConfig.flag}</span>
                  <span dir="ltr">{activeCurrency}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                </button>
              </div>

              <div className="text-center space-y-1 min-w-0">
                <p
                  dir="ltr"
                  data-testid="charity-total-display"
                  className="text-2xl sm:text-3xl font-bold tabular-nums text-[var(--text-primary)]"
                  style={{ direction: "ltr", unicodeBidi: "isolate" }}
                >
                  {formatCurrencyAmount(activeCurrencyTotal, activeCurrency)}
                </p>
                <p className={`text-xs text-[var(--text-secondary)] whitespace-normal break-words ${isRtl ? "leading-[1.9]" : ""}`}>
                  {strings.totalGivenInCurrency(activeCurrency)}
                </p>
              </div>

              {/* Currency-aware Quick Adjustment Chips */}
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2 min-w-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="charity-chip-dec"
                  onClick={() => addCharity(-quickChips.decrement)}
                  disabled={activeCurrencyTotal < quickChips.decrement}
                  className="min-w-0 min-h-[38px] h-auto px-1.5 sm:px-3 py-1.5 tabular-nums text-xs leading-normal"
                >
                  <span dir="ltr">-{activeCurrencyConfig.symbol}{quickChips.decrement}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="charity-chip-add-small"
                  onClick={() => addCharity(quickChips.addSmall)}
                  className="min-w-0 min-h-[38px] h-auto px-1.5 sm:px-3 py-1.5 tabular-nums text-xs leading-normal"
                >
                  <span dir="ltr">+{activeCurrencyConfig.symbol}{quickChips.addSmall}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="charity-chip-add-large"
                  onClick={() => addCharity(quickChips.addLarge)}
                  className="min-w-0 min-h-[38px] h-auto px-1.5 sm:px-3 py-1.5 tabular-nums text-xs leading-normal"
                >
                  <span dir="ltr">+{activeCurrencyConfig.symbol}{quickChips.addLarge}</span>
                </Button>
              </div>

              {/* Custom Amount Form (Nastaliq-safe 44px min-height) */}
              <form onSubmit={handleCustomCharitySubmit} className="flex items-stretch gap-2 min-w-0 w-full">
                <input
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  data-testid="charity-custom-input"
                  value={customCharityInput}
                  onChange={(e) => setCustomCharityInput(e.target.value)}
                  placeholder={strings.customAmountPlaceholder}
                  className={`flex-1 min-w-0 min-h-[44px] py-2 px-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent)] tabular-nums ${
                    isRtl ? "leading-[1.9]" : "leading-normal"
                  }`}
                />
                <Button
                  type="submit"
                  size="sm"
                  data-testid="charity-custom-submit"
                  disabled={!customCharityInput || Number(customCharityInput) <= 0}
                  className="min-h-[44px] h-auto py-2 px-3 sm:px-4 shrink-0 text-xs font-bold leading-normal whitespace-nowrap"
                >
                  {strings.addCustomBtn}
                </Button>
              </form>
            </Card>

            {/* Good Deeds Card (Theme Harmonized) */}
            <Card className="p-4 bg-[var(--surface)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-2.5 min-w-0">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: "var(--accent-soft)", color: "var(--accent-text)" }}
                >
                  <Trophy className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`font-medium text-sm text-[var(--text-primary)] whitespace-normal break-words ${isRtl ? "leading-[1.9] py-0.5" : ""}`}>
                    {strings.goodDeeds}
                  </p>
                  <p className={`text-xs text-[var(--text-secondary)] whitespace-normal break-words ${isRtl ? "leading-[1.9]" : ""}`}>
                    <span className="font-bold tabular-nums text-[var(--accent-text)]">
                      <bdi dir="ltr">{data.goodDeeds}</bdi>
                    </span>{" "}
                    · {strings.thisRamadan}
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                data-testid="add-good-deed-btn"
                onClick={addGoodDeed}
                className="shrink-0 min-h-[36px] h-auto py-1.5 px-3 text-xs leading-normal"
              >
                {strings.addDeedBtn}
              </Button>
            </Card>
          </div>

          {/* ── Quran Reading Card (Synced with Global Quran Progress) ── */}
          <Card className="p-4 space-y-4 bg-[var(--surface)] border border-[var(--border)] min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <BookOpen className="w-5 h-5 text-[var(--accent)] shrink-0" />
                <div className="min-w-0 flex-1">
                  <span className={`font-medium block whitespace-normal break-words ${isRtl ? "leading-[1.9] py-0.5" : ""}`}>
                    {strings.quranReading}
                  </span>
                  <span className={`text-[10px] text-[var(--text-secondary)] block whitespace-normal break-words ${isRtl ? "leading-[1.9]" : ""}`}>
                    {strings.syncedWithQuranProgress}
                  </span>
                </div>
              </div>
              <span className="text-xs sm:text-sm text-[var(--text-secondary)] shrink-0 tabular-nums">
                {isRtl ? (
                  <>
                    پارہ <bdi dir="ltr">{juzCompleted}/30</bdi>
                  </>
                ) : (
                  strings.juzProgress(juzCompleted)
                )}
              </span>
            </div>

            <Progress value={quranPercentage} className="h-3" />

            <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
              <div className="min-w-0 flex-1">
                <p
                  data-testid="ramadan-quran-pages"
                  className="text-3xl font-bold tabular-nums text-[var(--accent-text)]"
                >
                  <bdi dir="ltr">{quranPagesRead}</bdi>
                </p>
                <p
                  data-testid="ramadan-quran-pages-sub"
                  className={`text-xs text-[var(--text-secondary)] whitespace-normal break-words ${isRtl ? "leading-[1.9]" : ""}`}
                >
                  {isRtl ? (
                    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <bdi
                        dir="ltr"
                        className="inline-block font-sans tabular-nums whitespace-nowrap shrink-0"
                        style={{ direction: "ltr", unicodeBidi: "isolate" }}
                      >
                        {`${quranPagesRead} / 604`}
                      </bdi>
                      <span className="whitespace-nowrap">
                        {quranPagesRead === 1 ? "صفحہ تلاوت" : "صفحات تلاوت"}
                      </span>
                    </span>
                  ) : (
                    strings.pagesReadCount(quranPagesRead)
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="icon"
                  data-testid="ramadan-quran-dec"
                  onClick={() => updateQuranProgress(-1)}
                  disabled={quranPagesRead <= 0}
                  aria-label="Decrease pages read"
                >
                  <Minus className="w-4 h-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  data-testid="ramadan-quran-inc"
                  onClick={() => updateQuranProgress(1)}
                  aria-label="Increase pages read"
                >
                  <Plus className="w-4 h-4" />
                </Button>
                <Button
                  variant="default"
                  data-testid="ramadan-quran-add-goal"
                  onClick={() => updateQuranProgress(data.dailyQuranGoal)}
                  className="inline-flex items-center justify-center"
                >
                  <span
                    dir="ltr"
                    className="inline-block font-sans tabular-nums leading-none"
                    style={{ direction: "ltr", unicodeBidi: "isolate" }}
                  >
                    {`+${data.dailyQuranGoal}`}
                  </span>
                </Button>
              </div>
            </div>

            <p
              className={`text-xs text-[var(--text-secondary)] text-center whitespace-normal break-words min-w-0 ${
                isRtl ? "leading-[2.05] py-0.5" : "leading-relaxed"
              }`}
            >
              {strings.dailyGoalDesc(data.dailyQuranGoal, Math.round(604 / 30))}
            </p>
          </Card>

          {/* ── Huffaz Taraweeh Revision Entry Card ── */}
          <button
            type="button"
            data-testid="ramadan-huffaz-entry-card"
            onClick={() => navigate("/huffaz-taraweeh")}
            className="w-full min-w-0 p-3.5 rounded-2xl border flex items-center justify-between gap-2.5 text-left rtl:text-right transition-colors hover:border-[var(--accent)] active:scale-[0.99]"
            style={{
              background: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: "var(--accent-soft)", color: "var(--accent-text)" }}
              >
                <BookOpen className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p
                  data-testid="ramadan-huffaz-card-title"
                  className={`text-xs sm:text-sm font-bold text-[var(--text-primary)] min-w-0 whitespace-normal break-words ${isRtl ? "leading-[1.9] py-0.5" : "leading-snug"}`}
                >
                  {strings.huffazCardTitle}
                </p>
                <p className={`text-[11px] text-[var(--text-secondary)] whitespace-normal break-words ${isRtl ? "leading-[1.95]" : "leading-snug"}`}>
                  {strings.huffazCardSub}
                </p>
              </div>
            </div>
            <span
              className="text-[11px] font-bold px-2.5 py-1.5 rounded-full shrink-0 whitespace-nowrap leading-normal"
              style={{
                background: "var(--accent-soft)",
                color: "var(--accent-text)",
              }}
            >
              {strings.huffazCardAction}
            </span>
          </button>

          {/* ── Ramadan Progress Summary (Theme Harmonized) ── */}
          <Card
            className="p-4 border"
            style={{
              background: "var(--accent-soft)",
              borderColor: "var(--border)",
            }}
          >
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp className="w-5 h-5 text-[var(--accent-text)]" />
              <span className="font-medium text-[var(--accent-text)]">
                {strings.ramadanProgressSummary}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold tabular-nums text-[var(--accent-text)]">
                  {fastingPercentage}%
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{strings.fastingLabel}</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold tabular-nums text-[var(--accent-text)]">
                  {tarawihPercentage}%
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{strings.tarawihLabel}</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold tabular-nums text-[var(--accent-text)]">
                  {Math.round(quranPercentage)}%
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{strings.quranLabel}</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold tabular-nums text-[var(--accent-text)]">
                  {data.goodDeeds}
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{strings.goodDeedsLabel}</p>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-[var(--border)]">
              <p className="text-center text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">
                {strings.hadithQuote}
              </p>
              <p className="text-center text-xs text-[var(--text-secondary)] mt-1">
                {strings.hadithAttribution}
              </p>
            </div>
          </Card>

          {/* ── 30-Day Ramadan Calendar (Neutral Pre-Ramadan Preview) ── */}
          <Card className="p-4 space-y-3 bg-[var(--surface)] border border-[var(--border)]">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[var(--accent)]" />
                <span className="font-medium">{strings.ramadanCalendar}</span>
              </div>
              {!effectiveIsRamadan && (
                <span
                  data-testid="ramadan-calendar-preview-chip"
                  className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full border"
                  style={{
                    background: "var(--accent-soft)",
                    borderColor: "var(--border)",
                    color: "var(--accent-text)",
                  }}
                >
                  {strings.previewStartChip(ramadanStartDateLabel, nextRamadanHijriYear)}
                </span>
              )}
            </div>

            <div data-testid="ramadan-calendar-weekdays" className="grid grid-cols-7 gap-1 text-center min-w-0">
              {strings.weekdayShort.map((day, i) => (
                <div
                  key={i}
                  className={`text-[10px] sm:text-xs text-center text-[var(--text-secondary)] font-medium py-1 min-w-0 whitespace-nowrap ${
                    isRtl ? "leading-[1.95]" : "leading-tight"
                  }`}
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1" data-testid="ramadan-month-calendar">
              {Array.from({ length: ramadanStartDate.getDay() }).map((_, i) => (
                <div key={`empty-${i}`} className="aspect-square" />
              ))}
              {ramadanDayEntries.map((entry) => {
                const isTodayCell = activeRamadanDay > 0 && entry.dayNum === activeRamadanDay;
                const isPastCell = activeRamadanDay > 0 && entry.dayNum < activeRamadanDay;

                return (
                  <div
                    key={entry.dayNum}
                    data-day={entry.dayNum}
                    data-today={isTodayCell ? "true" : "false"}
                    className="aspect-square rounded-full flex items-center justify-center text-center text-xs p-0"
                    style={
                      entry.isFasted
                        ? { background: "var(--success)", color: "#ffffff", fontWeight: 700 }
                        : isTodayCell
                          ? {
                              background: "var(--accent)",
                              color: "var(--on-accent)",
                              fontWeight: 700,
                            }
                          : isPastCell
                            ? {
                                background: "var(--surface-2)",
                                color: "var(--text-secondary)",
                              }
                            : {
                                background: "var(--surface-2)",
                                color: "var(--text-primary)",
                                border: "1px solid var(--border)",
                              }
                    }
                  >
                    <span dir="ltr" className="inline-block font-sans tabular-nums leading-none text-center">
                      {entry.dayNum}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Reset Tracker Button */}
          <Button
            variant="outline"
            data-testid="ramadan-reset-btn"
            className="w-full"
            onClick={() => setShowResetModal(true)}
          >
            <RotateCcw className="w-4 h-4 me-2" />
            {strings.resetTrackerBtn}
          </Button>
        </div>
      </div>

      {/* Shared Searchable Currency Picker Modal (capped max-w-[420px]) */}
      <CurrencyPickerModal
        open={showCurrencyModal}
        selectedCurrency={activeCurrency}
        onSelect={handleSelectCurrency}
        onClose={() => setShowCurrencyModal(false)}
        subtitle={strings.currencyPickerSubtitle}
        isUrdu={isRtl}
        testId="ramadan-currency-scroll"
      />

      {/* Reset Confirmation Modal (EN/UR + max-w-[420px]) */}
      {showResetModal &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-[rgba(2,4,10,0.80)]"
            onClick={() => setShowResetModal(false)}
            role="dialog"
            aria-modal="true"
            aria-label={strings.resetModalTitle}
          >
            <div
              dir={isRtl ? "rtl" : "ltr"}
              className={`w-full max-w-[420px] bg-[var(--bg-elev,var(--surface))] border border-[var(--border)] rounded-2xl p-5 shadow-2xl space-y-4 ${
                isRtl ? "font-urdu" : ""
              }`}
              style={{ fontFamily: isRtl ? "var(--font-urdu), serif" : undefined }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="space-y-1.5">
                <h3 className="font-bold text-base text-[var(--text-primary)]">
                  {strings.resetModalTitle}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {strings.resetModalDesc}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowResetModal(false)}
                  data-testid="cancel-reset-ramadan"
                  className="h-9 text-xs font-semibold"
                >
                  {strings.resetModalCancel}
                </Button>
                <Button
                  type="button"
                  onClick={confirmResetRamadan}
                  data-testid="confirm-reset-ramadan"
                  className="h-9 text-xs font-bold"
                >
                  {strings.resetModalConfirm}
                </Button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </LayoutManager>
  );
}
