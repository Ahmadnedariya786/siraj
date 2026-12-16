/**
 * widget-service.ts
 *
 * Single source of truth widget synchronization bridge between Siraj
 * (TypeScript) and native Android widgets.
 *
 * Computes exact prayer times and Qaza boundaries from `computeFullPrayerSchedule`,
 * ensuring 100% minute-for-minute sync between the in-app dashboard, widget preview,
 * and Android home screen widgets.
 */

import {
  syncPrayerData,
  syncDailyContent,
} from './widgetBridge';
import { computeFullPrayerSchedule, getCalculationMethod, getFastingWindows } from './prayer-times';
import { evaluateMakruhState } from './makruh-times';
import { getMadhab, get24HourTime } from './storage';
import { isNativePlatform } from './capacitor-utils';
import { getDailyHadith } from './daily-content';
import {
  loadWidgetStyleConfig,
  ACCENT_PRESETS,
  getActiveThemeHex,
  resolveCircadianWindow,
  resolveMaterialYouAccent,
  isFluidAnimationsEnabled,
} from './widget-customizer';
import { getTodayCheckInMap } from './widget-checkin-sync';
import { calculateQiblaBearing, calculateDistanceToKaabaKm } from './qibla';
import { computeRamadanWidgetSummary } from './widget-ramadan';
import { convertGregorianToHijri, getStoredHijriOffset } from './hijri-date';
import { getFallbackLocationByTimezone, LOCATION_STORAGE_KEY, readAuthoritativeSavedLocation } from './location-config';
import i18n from './i18n-new';
import type {
  PrayerPayload,
  PrayerEntry,
  DayPrayerSchedule,
  DailyContentPayload,
  AyahContent,
  HadithContent,
} from './widget-types';

// ─────────────────────────────────────────────────────────
// Date & Time Helpers
// ─────────────────────────────────────────────────────────

const CONCISE_HIJRI_MONTHS_EN = [
  'Muharram',
  'Safar',
  'Rabīʿ I',
  'Rabīʿ II',
  'Jumādā I',
  'Jumādā II',
  'Rajab',
  'Shaʿbān',
  'Ramaḍān',
  'Shawwāl',
  'Dhū al-Qaʿdah',
  'Dhū al-Ḥijjah',
] as const;

export function toEasternArabicDigits(num: number | string): string {
  const eastern = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num).replace(/\d/g, (d) => eastern[Number(d)] ?? d);
}

/**
 * Single Source of Truth Hijri date pair (Latin + Arabic/Urdu) using the
 * exact unified Hijri converter & stored Hilal offset used by Home & Calendar.
 */
export function getUnifiedWidgetHijri(
  forDate: Date = new Date(),
  overrideOffset?: number
): { hijriLatin: string; hijriArabic: string } {
  try {
    const offset = typeof overrideOffset === 'number' ? overrideOffset : getStoredHijriOffset();
    const unified = convertGregorianToHijri(forDate, offset);
    if (unified) {
      const monthEn =
        CONCISE_HIJRI_MONTHS_EN[unified.hijriMonthNumber - 1] || unified.hijriMonthEn;
      return {
        hijriLatin: `${unified.hijriDay} ${monthEn} ${unified.hijriYear}`,
        hijriArabic: `\u200F${toEasternArabicDigits(unified.hijriDay)} ${unified.hijriMonthAr} ${toEasternArabicDigits(unified.hijriYear)}`,
      };
    }
  } catch {
    // Fallback handled below
  }
  return {
    hijriLatin: '18 Jumādā II 1448',
    hijriArabic: '\u200F١٨ جمادى الثانية ١٤٤٨',
  };
}

function getGregorianDateString(forDate: Date = new Date()): string {
  try {
    return forDate.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'Sun, Nov 29';
  }
}

function getCurrentTimeString(): string {
  const is24h = get24HourTime();
  return new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: !is24h,
  });
}

function getCurrentLocale(): string {
  const stored = i18n.language || localStorage.getItem('i18nextLng');
  if (stored) {
    const code = stored.split('-')[0];
    return code === 'gu' || code === 'hi' ? 'en' : code;
  }
  const nav = (typeof navigator !== 'undefined'
    ? (navigator.language || 'en')
    : 'en').split('-')[0];
  return nav === 'gu' || nav === 'hi' ? 'en' : nav;
}

// ─────────────────────────────────────────────────────────
// Single Source of Truth Prayer Payload Builder
// ─────────────────────────────────────────────────────────

export function buildPrayerPayload(
  latitude: number,
  longitude: number,
  locationLabel: string,
): PrayerPayload | null {
  try {
    const now = new Date();
    const is24h = get24HourTime();
    const activeMadhab = getMadhab();
    const methodName = getCalculationMethod();

    // Compute complete schedule snapshot from authoritative engine
    const schedule = computeFullPrayerSchedule(now, latitude, longitude, {
      method: methodName,
      madhab: activeMadhab,
      is24h,
    });

    const isFriday = now.getDay() === 5;
    const fard = schedule.fardPrayers;

    const fajrItem = fard.find((p) => p.id === 'fajr');
    const dhuhrItem = fard.find((p) => p.id === 'dhuhr');
    const asrItem = fard.find((p) => p.id === 'asr');
    const maghribItem = fard.find((p) => p.id === 'maghrib');
    const ishaItem = fard.find((p) => p.id === 'isha');

    const sunriseTime = schedule.sunrise.getTime();
    const sunriseFormatted = schedule.sunriseFormatted;
    const sunsetFormatted = schedule.sunnahTimes.sunsetFormatted;

    const entries: PrayerEntry[] = [
      {
        name: 'Fajr',
        time: fajrItem?.startTime.getTime() || now.getTime(),
        formattedTime: fajrItem?.startTimeFormatted || '--:--',
        endTime: fajrItem?.endTime?.getTime() || sunriseTime,
        formattedEndTime: fajrItem?.endTimeFormatted || sunriseFormatted,
      },
      {
        name: 'Sunrise',
        time: sunriseTime,
        formattedTime: sunriseFormatted,
      },
      {
        name: isFriday ? "Jumu'ah" : 'Dhuhr',
        time: dhuhrItem?.startTime.getTime() || now.getTime(),
        formattedTime: dhuhrItem?.startTimeFormatted || '--:--',
        endTime: dhuhrItem?.endTime?.getTime(),
        formattedEndTime: dhuhrItem?.endTimeFormatted,
      },
      {
        name: 'Asr',
        time: asrItem?.startTime.getTime() || now.getTime(),
        formattedTime: asrItem?.startTimeFormatted || '--:--',
        endTime: asrItem?.endTime?.getTime(),
        formattedEndTime: asrItem?.endTimeFormatted,
      },
      {
        name: 'Maghrib',
        time: maghribItem?.startTime.getTime() || now.getTime(),
        formattedTime: maghribItem?.startTimeFormatted || '--:--',
        endTime: maghribItem?.endTime?.getTime(),
        formattedEndTime: maghribItem?.endTimeFormatted,
      },
      {
        name: 'Isha',
        time: ishaItem?.startTime.getTime() || now.getTime(),
        formattedTime: ishaItem?.startTimeFormatted || '--:--',
        endTime: ishaItem?.endTime?.getTime(),
        formattedEndTime: ishaItem?.endTimeFormatted,
      },
    ];

    // Find next upcoming prayer
    const nowMs = now.getTime();
    let nextPrayerIndex = 0;
    for (let i = 0; i < entries.length; i++) {
      if (entries[i].time > nowMs) {
        nextPrayerIndex = i;
        break;
      }
    }
    // Loop completed without finding a future prayer -> all passed for today
    if (entries[nextPrayerIndex].time <= nowMs) {
      nextPrayerIndex = 0;
      const oneDayMs = 24 * 60 * 60 * 1000;
      for (const entry of entries) {
        entry.time += oneDayMs;
      }
    }

    // Load widget customizer style config
    const styleConfig = loadWidgetStyleConfig();
    const activePreset = ACCENT_PRESETS[styleConfig.accentPreset] || ACCENT_PRESETS.ivory;
    const themeHex = getActiveThemeHex();

        // Real-Time Makruh Windows Evaluation (Single Source of Truth via schedule)
    const makruhState = evaluateMakruhState(
      schedule,
      now,
      is24h ? '24h' : '12h'
    );
    const tuluWin = makruhState.allWindows.find((w) => w.id === 'tulu');
    const zawalWin = makruhState.allWindows.find((w) => w.id === 'zawal');
    const ghurubWin = makruhState.allWindows.find((w) => w.id === 'ghurub');

    const makruhSunriseStartMs = tuluWin?.start.getTime() || sunriseTime;
    const makruhSunriseEndMs = tuluWin?.end.getTime() || (sunriseTime + 20 * 60 * 1000);
    const makruhSunriseEndFormatted = tuluWin?.endFormatted || schedule.sunriseFormatted;

    const makruhZawaalStartMs = zawalWin?.start.getTime() || ((dhuhrItem?.startTime.getTime() || nowMs) - 5 * 60 * 1000);
    const makruhZawaalEndMs = zawalWin?.end.getTime() || (dhuhrItem?.startTime.getTime() || nowMs);
    const makruhZawaalEndFormatted = zawalWin?.endFormatted || dhuhrItem?.startTimeFormatted || '';

    const sunsetTimeMs = schedule.sunnahTimes.sunset.getTime();
    const makruhSunsetStartMs = ghurubWin?.start.getTime() || (sunsetTimeMs - 15 * 60 * 1000);
    const makruhSunsetEndMs = ghurubWin?.end.getTime() || sunsetTimeMs;
    const makruhSunsetEndFormatted = ghurubWin?.endFormatted || sunsetFormatted;

    // Precompute 7-Day Schedule (Today + Next 6 Days) for 100% Autonomous Native Refresh
    const upcomingDays: DayPrayerSchedule[] = [];
    const hijriScript = styleConfig.hijriScript || 'arabic';

    for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
      const dayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, 12, 0, 0, 0);
      const daySchedule = computeFullPrayerSchedule(dayDate, latitude, longitude, {
        method: methodName,
        madhab: activeMadhab,
        is24h,
      });

      const dayIsFriday = dayDate.getDay() === 5;
      const dayFard = daySchedule.fardPrayers;
      const dayFajr = dayFard.find((p) => p.id === 'fajr');
      const dayDhuhr = dayFard.find((p) => p.id === 'dhuhr');
      const dayAsr = dayFard.find((p) => p.id === 'asr');
      const dayMaghrib = dayFard.find((p) => p.id === 'maghrib');
      const dayIsha = dayFard.find((p) => p.id === 'isha');
      const daySunriseTime = daySchedule.sunrise.getTime();
      const daySunriseFormatted = daySchedule.sunriseFormatted;
      const daySunsetFormatted = daySchedule.sunnahTimes.sunsetFormatted;

      const dayEntries: PrayerEntry[] = [
        {
          name: 'Fajr',
          time: dayFajr?.startTime.getTime() || dayDate.getTime(),
          formattedTime: dayFajr?.startTimeFormatted || '--:--',
          endTime: dayFajr?.endTime?.getTime() || daySunriseTime,
          formattedEndTime: dayFajr?.endTimeFormatted || daySunriseFormatted,
        },
        {
          name: 'Sunrise',
          time: daySunriseTime,
          formattedTime: daySunriseFormatted,
        },
        {
          name: dayIsFriday ? "Jumu'ah" : 'Dhuhr',
          time: dayDhuhr?.startTime.getTime() || dayDate.getTime(),
          formattedTime: dayDhuhr?.startTimeFormatted || '--:--',
          endTime: dayDhuhr?.endTime?.getTime(),
          formattedEndTime: dayDhuhr?.endTimeFormatted,
        },
        {
          name: 'Asr',
          time: dayAsr?.startTime.getTime() || dayDate.getTime(),
          formattedTime: dayAsr?.startTimeFormatted || '--:--',
          endTime: dayAsr?.endTime?.getTime(),
          formattedEndTime: dayAsr?.endTimeFormatted,
        },
        {
          name: 'Maghrib',
          time: dayMaghrib?.startTime.getTime() || dayDate.getTime(),
          formattedTime: dayMaghrib?.startTimeFormatted || '--:--',
          endTime: dayMaghrib?.endTime?.getTime(),
          formattedEndTime: dayMaghrib?.endTimeFormatted,
        },
        {
          name: 'Isha',
          time: dayIsha?.startTime.getTime() || dayDate.getTime(),
          formattedTime: dayIsha?.startTimeFormatted || '--:--',
          endTime: dayIsha?.endTime?.getTime(),
          formattedEndTime: dayIsha?.endTimeFormatted,
        },
      ];

      const dayMakruhState = evaluateMakruhState(
        daySchedule,
        dayDate,
        is24h ? '24h' : '12h'
      );
      const dayTulu = dayMakruhState.allWindows.find((w) => w.id === 'tulu');
      const dayZawal = dayMakruhState.allWindows.find((w) => w.id === 'zawal');
      const dayGhurub = dayMakruhState.allWindows.find((w) => w.id === 'ghurub');

      const daySunsetMs = daySchedule.sunnahTimes.sunset.getTime();

      const year = dayDate.getFullYear();
      const month = String(dayDate.getMonth() + 1).padStart(2, '0');
      const dayNum = String(dayDate.getDate()).padStart(2, '0');
      const dateKey = `${year}-${month}-${dayNum}`;

      const dayHijri = getUnifiedWidgetHijri(dayDate);
      const dayFastWindows = getFastingWindows(dayDate, { latitude, longitude, locationName: locationLabel }, { is24h });

      upcomingDays.push({
        dateKey,
        hijriDate: hijriScript === 'latin' ? dayHijri.hijriLatin : dayHijri.hijriArabic,
        hijriLatin: dayHijri.hijriLatin,
        hijriArabic: dayHijri.hijriArabic,
        gregorianDate: getGregorianDateString(dayDate),
        prayers: dayEntries,
        fajrEndFormatted: dayFajr?.endTimeFormatted || daySunriseFormatted,
        dhuhrEndFormatted: dayDhuhr?.endTimeFormatted || dayAsr?.startTimeFormatted,
        asrEndFormatted: dayAsr?.endTimeFormatted || daySunsetFormatted,
        maghribEndFormatted: dayMaghrib?.endTimeFormatted || dayIsha?.startTimeFormatted,
        ishaEndFormatted: dayIsha?.endTimeFormatted,
        makruhSunriseStartMs: dayTulu?.start.getTime() || daySunriseTime,
        makruhSunriseEndMs: dayTulu?.end.getTime() || (daySunriseTime + 20 * 60 * 1000),
        makruhSunriseEndFormatted: dayTulu?.endFormatted || daySunriseFormatted,
        makruhZawaalStartMs: dayZawal?.start.getTime() || ((dayDhuhr?.startTime.getTime() || dayDate.getTime()) - 5 * 60 * 1000),
        makruhZawaalEndMs: dayZawal?.end.getTime() || (dayDhuhr?.startTime.getTime() || dayDate.getTime()),
        makruhZawaalEndFormatted: dayZawal?.endFormatted || dayDhuhr?.startTimeFormatted || '',
        makruhSunsetStartMs: dayGhurub?.start.getTime() || (daySunsetMs - 15 * 60 * 1000),
        makruhSunsetEndMs: dayGhurub?.end.getTime() || daySunsetMs,
        makruhSunsetEndFormatted: dayGhurub?.endFormatted || daySunsetFormatted,
        suhoorEpochMs: dayFastWindows.suhoorEnds.getTime(),
        iftarEpochMs: dayFastWindows.iftar.getTime(),
        suhoorFormatted: dayFastWindows.suhoorEndsFormatted,
        iftarFormatted: dayFastWindows.iftarFormatted,
      });
    }

    const todayHijri = upcomingDays[0]
      ? {
          hijriLatin: upcomingDays[0].hijriLatin || upcomingDays[0].hijriDate,
          hijriArabic: upcomingDays[0].hijriArabic || upcomingDays[0].hijriDate,
        }
      : getUnifiedWidgetHijri(now);

    const qiblaBearingDeg =
      typeof calculateQiblaBearing === 'function' ? Math.round(calculateQiblaBearing(latitude, longitude)) : undefined;
    const qiblaDistanceKm =
      typeof calculateDistanceToKaabaKm === 'function' ? Math.round(calculateDistanceToKaabaKm(latitude, longitude)) : undefined;
    const todayFastWindows = getFastingWindows(now, { latitude, longitude, locationName: locationLabel }, { is24h, now });
    const ramadanSummary =
      typeof computeRamadanWidgetSummary === 'function'
        ? computeRamadanWidgetSummary(now, { suhoorTime: todayFastWindows.suhoorEndsFormatted, iftarTime: todayFastWindows.iftarFormatted })
        : null;

    return {
      prayers: entries,
      nextPrayerIndex,
      hijriDate: hijriScript === 'latin' ? todayHijri.hijriLatin : todayHijri.hijriArabic,
      hijriLatin: todayHijri.hijriLatin,
      hijriArabic: todayHijri.hijriArabic,
      gregorianDate: getGregorianDateString(now),
      locationLabel: locationLabel || 'Chhapi, India',
      madhab: activeMadhab === 'shafi' ? 'SHAFI' : 'HANAFI',
      calculationMethod: methodName,
      currentTime24h: getCurrentTimeString(),
      lastUpdated: nowMs,

      // Qaza End Time boundaries
      fajrEndFormatted: fajrItem?.endTimeFormatted || sunriseFormatted,
      dhuhrEndFormatted: dhuhrItem?.endTimeFormatted || asrItem?.startTimeFormatted,
      asrEndFormatted: asrItem?.endTimeFormatted || sunsetFormatted,
      maghribEndFormatted: maghribItem?.endTimeFormatted || ishaItem?.startTimeFormatted,
      ishaEndFormatted: ishaItem?.endTimeFormatted,
      showQazaEndTime: styleConfig.showQazaEndTime ?? true,

      // Makruh (Prohibited) Windows Sync
      makruhSunriseStartMs,
      makruhSunriseEndMs,
      makruhSunriseEndFormatted,
      makruhZawaalStartMs,
      makruhZawaalEndMs,
      makruhZawaalEndFormatted,
      makruhSunsetStartMs,
      makruhSunsetEndMs,
      makruhSunsetEndFormatted,

      // 7-Day Precomputed Schedule for Autonomous Native Refresh
      upcomingDays,

      // Visual styling sync
      surfaceStyle: styleConfig.surfaceStyle,
      opacity: styleConfig.opacity,
      accentColorHex:
        styleConfig.accentPreset === 'circadian' && typeof resolveCircadianWindow === 'function'
          ? resolveCircadianWindow(entries, nowMs).accentHex
          : styleConfig.accentPreset === 'material_you' && typeof resolveMaterialYouAccent === 'function'
            ? resolveMaterialYouAccent().accentHex
            : activePreset.accentHex,
      bgColorHex: themeHex,
      fontScale: styleConfig.fontScale,
      showCity: styleConfig.showCity,
      showCountdown: styleConfig.showCountdown,
      showStrip: styleConfig.showFullStrip,
      hijriScript,
      tickMode: styleConfig.tickMode ?? 'adaptive',
      fluidAnimations: typeof isFluidAnimationsEnabled === 'function' ? isFluidAnimationsEnabled() : true,
      todayCheckIns: typeof getTodayCheckInMap === 'function' ? getTodayCheckInMap() : undefined,
      latitude,
      longitude,
      qiblaBearingDeg,
      qiblaDistanceKm,
      ramadanYear: ramadanSummary?.ramadanGregorianYear,
      daysUntilRamadan: ramadanSummary?.daysUntilRamadan,
      ramadanDay: ramadanSummary?.ramadanDay,
      isRamadanNow: ramadanSummary?.isRamadan,
      ramadanProgress: ramadanSummary?.ramadanProgress,
      upcomingEidName: ramadanSummary?.nextEid?.name,
      daysUntilEid: ramadanSummary?.nextEid?.daysRemaining,
      eidProgress: ramadanSummary?.nextEid?.progress,
      suhoorTime: todayFastWindows.suhoorEndsFormatted,
      iftarTime: todayFastWindows.iftarFormatted,
      suhoorEpochMs: todayFastWindows.suhoorEnds.getTime(),
      iftarEpochMs: todayFastWindows.iftar.getTime(),
      tomorrowSuhoorEpochMs: todayFastWindows.tomorrowSuhoorEnds.getTime(),
      suhoorPrecautionMin: todayFastWindows.precautionMinutes,
    };
  } catch (err) {
    console.warn('[WidgetService] buildPrayerPayload error:', err);
    return null;
  }
}

const yieldWidgetSlice = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

/**
 * Chunked async variant of buildPrayerPayload that yields between each of the 7
 * upcoming days so boot-time widget sync stays well below LongTask (>50ms) thresholds.
 */
export async function buildPrayerPayloadChunked(
  latitude: number,
  longitude: number,
  locationLabel: string,
): Promise<PrayerPayload | null> {
  try {
    const now = new Date();
    const is24h = get24HourTime();
    const activeMadhab = getMadhab();
    const methodName = getCalculationMethod();

    const schedule = computeFullPrayerSchedule(now, latitude, longitude, {
      method: methodName,
      madhab: activeMadhab,
      is24h,
    });

    const isFriday = now.getDay() === 5;
    const fard = schedule.fardPrayers;
    const fajrItem = fard.find((p) => p.id === 'fajr');
    const dhuhrItem = fard.find((p) => p.id === 'dhuhr');
    const asrItem = fard.find((p) => p.id === 'asr');
    const maghribItem = fard.find((p) => p.id === 'maghrib');
    const ishaItem = fard.find((p) => p.id === 'isha');

    const sunriseTime = schedule.sunrise.getTime();
    const sunriseFormatted = schedule.sunriseFormatted;
    const sunsetFormatted = schedule.sunnahTimes.sunsetFormatted;

    const entries: PrayerEntry[] = [
      {
        name: 'Fajr',
        time: fajrItem?.startTime.getTime() || now.getTime(),
        formattedTime: fajrItem?.startTimeFormatted || '--:--',
        endTime: fajrItem?.endTime?.getTime() || sunriseTime,
        formattedEndTime: fajrItem?.endTimeFormatted || sunriseFormatted,
      },
      {
        name: 'Sunrise',
        time: sunriseTime,
        formattedTime: sunriseFormatted,
      },
      {
        name: isFriday ? "Jumu'ah" : 'Dhuhr',
        time: dhuhrItem?.startTime.getTime() || now.getTime(),
        formattedTime: dhuhrItem?.startTimeFormatted || '--:--',
        endTime: dhuhrItem?.endTime?.getTime(),
        formattedEndTime: dhuhrItem?.endTimeFormatted,
      },
      {
        name: 'Asr',
        time: asrItem?.startTime.getTime() || now.getTime(),
        formattedTime: asrItem?.startTimeFormatted || '--:--',
        endTime: asrItem?.endTime?.getTime(),
        formattedEndTime: asrItem?.endTimeFormatted,
      },
      {
        name: 'Maghrib',
        time: maghribItem?.startTime.getTime() || now.getTime(),
        formattedTime: maghribItem?.startTimeFormatted || '--:--',
        endTime: maghribItem?.endTime?.getTime(),
        formattedEndTime: maghribItem?.endTimeFormatted,
      },
      {
        name: 'Isha',
        time: ishaItem?.startTime.getTime() || now.getTime(),
        formattedTime: ishaItem?.startTimeFormatted || '--:--',
        endTime: ishaItem?.endTime?.getTime(),
        formattedEndTime: ishaItem?.endTimeFormatted,
      },
    ];

    const nowMs = now.getTime();
    let nextPrayerIndex = 0;
    for (let i = 0; i < entries.length; i++) {
      if (entries[i].time > nowMs) {
        nextPrayerIndex = i;
        break;
      }
    }
    if (entries[nextPrayerIndex].time <= nowMs) {
      nextPrayerIndex = 0;
      const oneDayMs = 24 * 60 * 60 * 1000;
      for (const entry of entries) {
        entry.time += oneDayMs;
      }
    }

    const styleConfig = loadWidgetStyleConfig();
    const activePreset = ACCENT_PRESETS[styleConfig.accentPreset] || ACCENT_PRESETS.ivory;
    const themeHex = getActiveThemeHex();
    const makruhState = evaluateMakruhState(schedule, now, is24h ? '24h' : '12h');
    const tuluWin = makruhState.allWindows.find((w) => w.id === 'tulu');
    const zawalWin = makruhState.allWindows.find((w) => w.id === 'zawal');
    const ghurubWin = makruhState.allWindows.find((w) => w.id === 'ghurub');

    const makruhSunriseStartMs = tuluWin?.start.getTime() || sunriseTime;
    const makruhSunriseEndMs = tuluWin?.end.getTime() || (sunriseTime + 20 * 60 * 1000);
    const makruhSunriseEndFormatted = tuluWin?.endFormatted || schedule.sunriseFormatted;
    const makruhZawaalStartMs = zawalWin?.start.getTime() || ((dhuhrItem?.startTime.getTime() || nowMs) - 5 * 60 * 1000);
    const makruhZawaalEndMs = zawalWin?.end.getTime() || (dhuhrItem?.startTime.getTime() || nowMs);
    const makruhZawaalEndFormatted = zawalWin?.endFormatted || dhuhrItem?.startTimeFormatted || '';
    const sunsetTimeMs = schedule.sunnahTimes.sunset.getTime();
    const makruhSunsetStartMs = ghurubWin?.start.getTime() || (sunsetTimeMs - 15 * 60 * 1000);
    const makruhSunsetEndMs = ghurubWin?.end.getTime() || sunsetTimeMs;
    const makruhSunsetEndFormatted = ghurubWin?.endFormatted || sunsetFormatted;

    const upcomingDays: DayPrayerSchedule[] = [];
    const hijriScript = styleConfig.hijriScript || 'arabic';

    for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
      await yieldWidgetSlice();
      const dayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, 12, 0, 0, 0);
      const daySchedule = computeFullPrayerSchedule(dayDate, latitude, longitude, {
        method: methodName,
        madhab: activeMadhab,
        is24h,
      });

      const dayIsFriday = dayDate.getDay() === 5;
      const dayFard = daySchedule.fardPrayers;
      const dayFajr = dayFard.find((p) => p.id === 'fajr');
      const dayDhuhr = dayFard.find((p) => p.id === 'dhuhr');
      const dayAsr = dayFard.find((p) => p.id === 'asr');
      const dayMaghrib = dayFard.find((p) => p.id === 'maghrib');
      const dayIsha = dayFard.find((p) => p.id === 'isha');
      const daySunriseTime = daySchedule.sunrise.getTime();
      const daySunriseFormatted = daySchedule.sunriseFormatted;
      const daySunsetFormatted = daySchedule.sunnahTimes.sunsetFormatted;

      const dayEntries: PrayerEntry[] = [
        {
          name: 'Fajr',
          time: dayFajr?.startTime.getTime() || dayDate.getTime(),
          formattedTime: dayFajr?.startTimeFormatted || '--:--',
          endTime: dayFajr?.endTime?.getTime() || daySunriseTime,
          formattedEndTime: dayFajr?.endTimeFormatted || daySunriseFormatted,
        },
        {
          name: 'Sunrise',
          time: daySunriseTime,
          formattedTime: daySunriseFormatted,
        },
        {
          name: dayIsFriday ? "Jumu'ah" : 'Dhuhr',
          time: dayDhuhr?.startTime.getTime() || dayDate.getTime(),
          formattedTime: dayDhuhr?.startTimeFormatted || '--:--',
          endTime: dayDhuhr?.endTime?.getTime(),
          formattedEndTime: dayDhuhr?.endTimeFormatted,
        },
        {
          name: 'Asr',
          time: dayAsr?.startTime.getTime() || dayDate.getTime(),
          formattedTime: dayAsr?.startTimeFormatted || '--:--',
          endTime: dayAsr?.endTime?.getTime(),
          formattedEndTime: dayAsr?.endTimeFormatted,
        },
        {
          name: 'Maghrib',
          time: dayMaghrib?.startTime.getTime() || dayDate.getTime(),
          formattedTime: dayMaghrib?.startTimeFormatted || '--:--',
          endTime: dayMaghrib?.endTime?.getTime(),
          formattedEndTime: dayMaghrib?.endTimeFormatted,
        },
        {
          name: 'Isha',
          time: dayIsha?.startTime.getTime() || dayDate.getTime(),
          formattedTime: dayIsha?.startTimeFormatted || '--:--',
          endTime: dayIsha?.endTime?.getTime(),
          formattedEndTime: dayIsha?.endTimeFormatted,
        },
      ];

      const dayMakruhState = evaluateMakruhState(daySchedule, dayDate, is24h ? '24h' : '12h');
      const dayTulu = dayMakruhState.allWindows.find((w) => w.id === 'tulu');
      const dayZawal = dayMakruhState.allWindows.find((w) => w.id === 'zawal');
      const dayGhurub = dayMakruhState.allWindows.find((w) => w.id === 'ghurub');
      const daySunsetMs = daySchedule.sunnahTimes.sunset.getTime();
      const year = dayDate.getFullYear();
      const month = String(dayDate.getMonth() + 1).padStart(2, '0');
      const dayNum = String(dayDate.getDate()).padStart(2, '0');
      const dateKey = `${year}-${month}-${dayNum}`;
      const dayHijri = getUnifiedWidgetHijri(dayDate);
      const dayFastWindows = getFastingWindows(dayDate, { latitude, longitude, locationName: locationLabel }, { is24h });

      upcomingDays.push({
        dateKey,
        hijriDate: hijriScript === 'latin' ? dayHijri.hijriLatin : dayHijri.hijriArabic,
        hijriLatin: dayHijri.hijriLatin,
        hijriArabic: dayHijri.hijriArabic,
        gregorianDate: getGregorianDateString(dayDate),
        prayers: dayEntries,
        fajrEndFormatted: dayFajr?.endTimeFormatted || daySunriseFormatted,
        dhuhrEndFormatted: dayDhuhr?.endTimeFormatted || dayAsr?.startTimeFormatted,
        asrEndFormatted: dayAsr?.endTimeFormatted || daySunsetFormatted,
        maghribEndFormatted: dayMaghrib?.endTimeFormatted || dayIsha?.startTimeFormatted,
        ishaEndFormatted: dayIsha?.endTimeFormatted,
        makruhSunriseStartMs: dayTulu?.start.getTime() || daySunriseTime,
        makruhSunriseEndMs: dayTulu?.end.getTime() || (daySunriseTime + 20 * 60 * 1000),
        makruhSunriseEndFormatted: dayTulu?.endFormatted || daySunriseFormatted,
        makruhZawaalStartMs: dayZawal?.start.getTime() || ((dayDhuhr?.startTime.getTime() || dayDate.getTime()) - 5 * 60 * 1000),
        makruhZawaalEndMs: dayZawal?.end.getTime() || (dayDhuhr?.startTime.getTime() || dayDate.getTime()),
        makruhZawaalEndFormatted: dayZawal?.endFormatted || dayDhuhr?.startTimeFormatted || '',
        makruhSunsetStartMs: dayGhurub?.start.getTime() || (daySunsetMs - 15 * 60 * 1000),
        makruhSunsetEndMs: dayGhurub?.end.getTime() || daySunsetMs,
        makruhSunsetEndFormatted: dayGhurub?.endFormatted || daySunsetFormatted,
        suhoorEpochMs: dayFastWindows.suhoorEnds.getTime(),
        iftarEpochMs: dayFastWindows.iftar.getTime(),
        suhoorFormatted: dayFastWindows.suhoorEndsFormatted,
        iftarFormatted: dayFastWindows.iftarFormatted,
      });
    }

    const todayHijri = upcomingDays[0]
      ? {
          hijriLatin: upcomingDays[0].hijriLatin || upcomingDays[0].hijriDate,
          hijriArabic: upcomingDays[0].hijriArabic || upcomingDays[0].hijriDate,
        }
      : getUnifiedWidgetHijri(now);

    const qiblaBearingDeg =
      typeof calculateQiblaBearing === 'function' ? Math.round(calculateQiblaBearing(latitude, longitude)) : undefined;
    const qiblaDistanceKm =
      typeof calculateDistanceToKaabaKm === 'function' ? Math.round(calculateDistanceToKaabaKm(latitude, longitude)) : undefined;
    const todayFastWindows = getFastingWindows(now, { latitude, longitude, locationName: locationLabel }, { is24h, now });
    const ramadanSummary =
      typeof computeRamadanWidgetSummary === 'function'
        ? computeRamadanWidgetSummary(now, { suhoorTime: todayFastWindows.suhoorEndsFormatted, iftarTime: todayFastWindows.iftarFormatted })
        : null;

    return {
      prayers: entries,
      nextPrayerIndex,
      hijriDate: hijriScript === 'latin' ? todayHijri.hijriLatin : todayHijri.hijriArabic,
      hijriLatin: todayHijri.hijriLatin,
      hijriArabic: todayHijri.hijriArabic,
      gregorianDate: getGregorianDateString(now),
      locationLabel: locationLabel || 'Chhapi, India',
      madhab: activeMadhab === 'shafi' ? 'SHAFI' : 'HANAFI',
      calculationMethod: methodName,
      currentTime24h: getCurrentTimeString(),
      lastUpdated: nowMs,
      fajrEndFormatted: fajrItem?.endTimeFormatted || sunriseFormatted,
      dhuhrEndFormatted: dhuhrItem?.endTimeFormatted || asrItem?.startTimeFormatted,
      asrEndFormatted: asrItem?.endTimeFormatted || sunsetFormatted,
      maghribEndFormatted: maghribItem?.endTimeFormatted || ishaItem?.startTimeFormatted,
      ishaEndFormatted: ishaItem?.endTimeFormatted,
      showQazaEndTime: styleConfig.showQazaEndTime ?? true,
      makruhSunriseStartMs,
      makruhSunriseEndMs,
      makruhSunriseEndFormatted,
      makruhZawaalStartMs,
      makruhZawaalEndMs,
      makruhZawaalEndFormatted,
      makruhSunsetStartMs,
      makruhSunsetEndMs,
      makruhSunsetEndFormatted,
      upcomingDays,
      surfaceStyle: styleConfig.surfaceStyle,
      opacity: styleConfig.opacity,
      accentColorHex:
        styleConfig.accentPreset === 'circadian' && typeof resolveCircadianWindow === 'function'
          ? resolveCircadianWindow(entries, nowMs).accentHex
          : styleConfig.accentPreset === 'material_you' && typeof resolveMaterialYouAccent === 'function'
            ? resolveMaterialYouAccent().accentHex
            : activePreset.accentHex,
      bgColorHex: themeHex,
      fontScale: styleConfig.fontScale,
      showCity: styleConfig.showCity,
      showCountdown: styleConfig.showCountdown,
      showStrip: styleConfig.showFullStrip,
      hijriScript,
      tickMode: styleConfig.tickMode ?? 'adaptive',
      fluidAnimations: typeof isFluidAnimationsEnabled === 'function' ? isFluidAnimationsEnabled() : true,
      todayCheckIns: typeof getTodayCheckInMap === 'function' ? getTodayCheckInMap() : undefined,
      latitude,
      longitude,
      qiblaBearingDeg,
      qiblaDistanceKm,
      ramadanYear: ramadanSummary?.ramadanGregorianYear,
      daysUntilRamadan: ramadanSummary?.daysUntilRamadan,
      ramadanDay: ramadanSummary?.ramadanDay,
      isRamadanNow: ramadanSummary?.isRamadan,
      ramadanProgress: ramadanSummary?.ramadanProgress,
      upcomingEidName: ramadanSummary?.nextEid?.name,
      daysUntilEid: ramadanSummary?.nextEid?.daysRemaining,
      eidProgress: ramadanSummary?.nextEid?.progress,
      suhoorTime: todayFastWindows.suhoorEndsFormatted,
      iftarTime: todayFastWindows.iftarFormatted,
      suhoorEpochMs: todayFastWindows.suhoorEnds.getTime(),
      iftarEpochMs: todayFastWindows.iftar.getTime(),
      tomorrowSuhoorEpochMs: todayFastWindows.tomorrowSuhoorEnds.getTime(),
      suhoorPrecautionMin: todayFastWindows.precautionMinutes,
    };
  } catch (err) {
    console.warn('[WidgetService] buildPrayerPayloadChunked error:', err);
    return null;
  }
}

// ─────────────────────────────────────────────────────────
// Daily Content (Ayah & Hadith) Serializer
// ─────────────────────────────────────────────────────────

function getStoredQuranVerse(): AyahContent {
  try {
    const raw = localStorage.getItem('daily-ayah-cache') || localStorage.getItem('enhanced-daily-ayah');
    if (raw) {
      const parsed = JSON.parse(raw);
      const arabic = (parsed.arabic || parsed.text_arabic || parsed.textArabic || '').trim();
      const translation = (parsed.translation || parsed.englishTranslation || parsed.english || '').trim();
      const transliteration = (parsed.translit || parsed.transliteration || '').trim();
      let reference = (parsed.reference || parsed.ref || '').trim();
      if (!reference || reference === '-' || reference === '—') {
        const surah = parsed.surahName || (parsed.surahNumber ? `Surah ${parsed.surahNumber}` : 'Al-Baqarah');
        reference = `${surah} • ${parsed.surahNumber || 2}:${parsed.ayahNumber || 286}`;
      }
      const surahNumber = parsed.surahNumber || parsed.surah_number || 2;
      const ayahNumber = parsed.ayahNumber || parsed.ayah_number || 286;
      if (arabic && translation) {
        return {
          arabic,
          translation,
          transliteration,
          reference,
          surahNumber,
          ayahNumber,
          lastUpdated: parsed.lastUpdated || Date.now(),
        };
      }
    }
  } catch (err) {
    console.warn('[WidgetService] getStoredQuranVerse parse error:', err);
  }

  // Hardcoded authentic fallback — NEVER blank or '-'!
  return {
    arabic: 'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا • إِنَّ مَعَ الْعُسْرِ يُسْرًا',
    translation: 'For indeed, with hardship [will be] ease. Indeed, with hardship [will be] ease.',
    transliteration: "Fa inna ma'al 'usri yusra",
    reference: 'Al-Inshirah • 94:5-6',
    surahNumber: 94,
    ayahNumber: 5,
    lastUpdated: Date.now(),
  };
}

function getStoredHadith(): HadithContent {
  try {
    const raw = localStorage.getItem('daily-hadith-cache') || localStorage.getItem('enhanced-daily-hadith');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.arabic || parsed.translation || parsed.englishTranslation || parsed.english) {
        return {
          arabic: parsed.arabic ?? '',
          translation: parsed.englishTranslation || parsed.translation || parsed.english || '',
          narrator: parsed.narrator ?? '',
          source: parsed.source ?? parsed.reference ?? 'Sahih al-Bukhari',
          grade: parsed.grade || 'Sahih',
          collection: parsed.collection ?? 'bukhari',
          bookNumber: Number(parsed.bookNumber ?? 0),
          hadithNumber: Number(parsed.hadithNumber ?? 0),
          lastUpdated: parsed.lastUpdated || Date.now(),
        };
      }
    }
  } catch (err) {
    console.warn('[WidgetService] getStoredHadith parse error:', err);
  }

  const fallback = getDailyHadith();
  return {
    arabic: fallback.arabic,
    translation: fallback.translation,
    narrator: (fallback as any).narrator || '',
    source: fallback.reference || 'Sahih al-Bukhari',
    grade: 'Sahih',
    collection: 'bukhari',
    bookNumber: 1,
    hadithNumber: 1,
    lastUpdated: Date.now(),
  };
}

const CURATED_7_DAY_AYAHS: Array<{
  arabic: string;
  en: string;
  ur: string;
  reference: string;
  surahNumber: number;
  ayahNumber: number;
}> = [
  {
    arabic: 'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا • إِنَّ مَعَ الْعُسْرِ يُسْرًا',
    en: 'For indeed, with hardship [will be] ease. Indeed, with hardship [will be] ease.',
    ur: 'بے شک مشکل کے ساتھ آسانی ہے۔ بے شک مشکل کے ساتھ آسانی ہے۔',
    reference: 'Al-Inshirah 94:5-6',
    surahNumber: 94,
    ayahNumber: 5,
  },
  {
    arabic: 'لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا',
    en: 'Allah does not burden a soul beyond that it can bear.',
    ur: 'اللہ کسی جان پر اس کی طاقت سے زیادہ بوجھ نہیں ڈالتا۔',
    reference: 'Al-Baqarah 2:286',
    surahNumber: 2,
    ayahNumber: 286,
  },
  {
    arabic: 'أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ',
    en: 'Unquestionably, by the remembrance of Allah hearts are assured.',
    ur: 'جان لو کہ اللہ کے ذکر ہی سے دلوں کو اطمینان نصیب ہوتا ہے۔',
    reference: "Ar-Ra'd 13:28",
    surahNumber: 13,
    ayahNumber: 28,
  },
  {
    arabic: 'فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ',
    en: 'So remember Me; I will remember you. And be grateful to Me and do not deny Me.',
    ur: 'پس تم مجھے یاد کرو میں تمہیں یاد کروں گا اور میرا شکر ادا کرو اور ناشکری نہ کرو۔',
    reference: 'Al-Baqarah 2:152',
    surahNumber: 2,
    ayahNumber: 152,
  },
  {
    arabic: 'وَإِذَا سَأَلَكَ عِبَادِي عَنِّي فَإِنِّي قَرِيبٌ',
    en: 'And when My servants ask you concerning Me, indeed I am near.',
    ur: 'اور جب میرے بندے آپ سے میرے متعلق پوچھیں تو بے شک میں قریب ہوں۔',
    reference: 'Al-Baqarah 2:186',
    surahNumber: 2,
    ayahNumber: 186,
  },
  {
    arabic: 'وَمَن يَتَوَكَّلْ عَلَى اللَّهِ فَهُوَ حَسْبُهُ',
    en: 'And whoever relies upon Allah — then He is sufficient for him.',
    ur: 'اور جو شخص اللہ پر بھروسہ کرے تو وہ اس کے لیے کافی ہے۔',
    reference: 'At-Talaq 65:3',
    surahNumber: 65,
    ayahNumber: 3,
  },
  {
    arabic: 'لَئِن شَكَرْتُمْ لَأَزِيدَنَّكُمْ',
    en: 'If you are grateful, I will surely increase you [in favor].',
    ur: 'اگر تم شکر ادا کرو گے تو میں تمہیں اور زیادہ دوں گا۔',
    reference: 'Ibrahim 14:7',
    surahNumber: 14,
    ayahNumber: 7,
  },
];

const CURATED_7_DAY_HADITHS: Array<{
  arabic: string;
  en: string;
  ur: string;
  narratorEn: string;
  narratorUr: string;
  source: string;
  collection: string;
  bookNumber: number;
  hadithNumber: number;
}> = [
  {
    arabic: 'إِنَّمَا الْأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى',
    en: 'Actions are judged by intentions, and every person shall have what they intended.',
    ur: 'اعمال کا دارومدار نیتوں پر ہے اور ہر شخص کو وہی ملے گا جس کی اس نے نیت کی۔',
    narratorEn: 'Umar ibn al-Khattab (RA)',
    narratorUr: 'حضرت عمر بن خطابؓ',
    source: 'Sahih al-Bukhari 1',
    collection: 'bukhari',
    bookNumber: 1,
    hadithNumber: 1,
  },
  {
    arabic: 'خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ',
    en: 'The best among you are those who learn the Quran and teach it.',
    ur: 'تم میں سے بہترین وہ ہے جو قرآن سیکھے اور سکھائے۔',
    narratorEn: 'Uthman ibn Affan (RA)',
    narratorUr: 'حضرت عثمان بن عفانؓ',
    source: 'Sahih al-Bukhari 5027',
    collection: 'bukhari',
    bookNumber: 66,
    hadithNumber: 5027,
  },
  {
    arabic: 'إِنَّ مِنْ خِيَارِكُمْ أَحْسَنَكُمْ أَخْلَاقًا',
    en: 'The best among you are those who have the best manners and character.',
    ur: 'تم میں سے سب سے اچھے وہ ہیں جن کے اخلاق سب سے اچھے ہوں۔',
    narratorEn: 'Abdullah ibn Amr (RA)',
    narratorUr: 'حضرت عبداللہ بن عمروؓ',
    source: 'Sahih al-Bukhari 3559',
    collection: 'bukhari',
    bookNumber: 61,
    hadithNumber: 3559,
  },
  {
    arabic: 'لَا يُؤْمِنُ أَحَدُكُمْ حَتَّى يُحِبَّ لِأَخِيهِ مَا يُحِبُّ لِنَفْسِهِ',
    en: 'None of you truly believes until he loves for his brother what he loves for himself.',
    ur: 'تم میں سے کوئی اس وقت تک مومن نہیں ہو سکتا جب تک اپنے بھائی کے لیے وہی پسند نہ کرے جو اپنے لیے پسند کرتا ہے۔',
    narratorEn: 'Anas ibn Malik (RA)',
    narratorUr: 'حضرت انس بن مالکؓ',
    source: 'Sahih al-Bukhari 13',
    collection: 'bukhari',
    bookNumber: 2,
    hadithNumber: 13,
  },
  {
    arabic: 'الطُّهُورُ شَطْرُ الْإِيمَانِ وَالْحَمْدُ لِلَّهِ تَمْلَأُ الْمِيزَانَ',
    en: 'Cleanliness is half of faith, and Alhamdulillah fills the scale.',
    ur: 'پاکیزگی نصف ایمان ہے اور الحمدللہ میزان کو بھر دیتا ہے۔',
    narratorEn: 'Abu Malik al-Ashari (RA)',
    narratorUr: 'حضرت ابومالک اشعریؓ',
    source: 'Sahih Muslim 223',
    collection: 'muslim',
    bookNumber: 2,
    hadithNumber: 223,
  },
  {
    arabic: 'مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ طَرِيقًا إِلَى الْجَنَّةِ',
    en: 'Whoever treads a path in pursuit of knowledge, Allah makes easy for him a path to Paradise.',
    ur: 'جو شخص علم کی تلاش میں کسی راستے پر چلتا ہے، اللہ اس کے لیے جنت کا راستہ آسان فرما دیتا ہے۔',
    narratorEn: 'Abu Hurairah (RA)',
    narratorUr: 'حضرت ابوہریرہؓ',
    source: 'Sahih Muslim 2699',
    collection: 'muslim',
    bookNumber: 48,
    hadithNumber: 2699,
  },
  {
    arabic: 'الْكَلِمَةُ الطَّيِّبَةُ صَدَقَةٌ',
    en: 'A good word is charity.',
    ur: 'اچھی بات کہنا بھی صدقہ ہے۔',
    narratorEn: 'Abu Hurairah (RA)',
    narratorUr: 'حضرت ابوہریرہؓ',
    source: 'Sahih al-Bukhari 2989',
    collection: 'bukhari',
    bookNumber: 56,
    hadithNumber: 2989,
  },
];

function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildDailyContentPayload(): DailyContentPayload {
  const locale = getCurrentLocale() === 'ur' ? 'ur' : 'en';
  const ayah = getStoredQuranVerse();
  const hadith = getStoredHadith();
  const now = new Date();
  const nowMs = now.getTime();
  const dayOfYear = Math.floor((nowMs - new Date(now.getFullYear(), 0, 0).getTime()) / 86400000);

  const dailyAyahs = Array.from({ length: 7 }, (_, offset) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const dateKey = formatLocalDateKey(d);
    if (offset === 0) {
      return { ...ayah, dateKey };
    }
    const item = CURATED_7_DAY_AYAHS[(dayOfYear + offset) % CURATED_7_DAY_AYAHS.length];
    return {
      arabic: item.arabic,
      translation: locale === 'ur' ? item.ur : item.en,
      transliteration: '',
      reference: item.reference,
      surahNumber: item.surahNumber,
      ayahNumber: item.ayahNumber,
      lastUpdated: nowMs,
      dateKey,
    };
  });

  const dailyHadiths = Array.from({ length: 7 }, (_, offset) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const dateKey = formatLocalDateKey(d);
    if (offset === 0) {
      return { ...hadith, dateKey };
    }
    const item = CURATED_7_DAY_HADITHS[(dayOfYear + offset) % CURATED_7_DAY_HADITHS.length];
    return {
      arabic: item.arabic,
      translation: locale === 'ur' ? item.ur : item.en,
      narrator: locale === 'ur' ? item.narratorUr : item.narratorEn,
      source: item.source,
      grade: 'Sahih',
      collection: item.collection,
      bookNumber: item.bookNumber,
      hadithNumber: item.hadithNumber,
      lastUpdated: nowMs,
      dateKey,
    };
  });

  return {
    ayah,
    hadith,
    dailyAyahs,
    dailyHadiths,
    locale,
    lastUpdated: nowMs,
  };
}

// ─────────────────────────────────────────────────────────
// Shared Widget Sync Scheduler (Battery-Safe 800ms Coalescing)
// ─────────────────────────────────────────────────────────

export class WidgetSyncScheduler {
  private static instance: WidgetSyncScheduler;
  private timer: NodeJS.Timeout | null = null;
  private pendingUpdateFn: (() => Promise<void>) | null = null;
  private readonly DEBOUNCE_MS = 800;
  private coalescedCallCount = 0;
  private lastExecutedAt = 0;

  static getInstance(): WidgetSyncScheduler {
    if (!WidgetSyncScheduler.instance) {
      WidgetSyncScheduler.instance = new WidgetSyncScheduler();
    }
    return WidgetSyncScheduler.instance;
  }

  schedule(updateFn: () => Promise<void>): void {
    this.coalescedCallCount++;
    this.pendingUpdateFn = updateFn;
    if (this.timer) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(async () => {
      this.timer = null;
      const fn = this.pendingUpdateFn;
      this.pendingUpdateFn = null;
      if (fn) {
        try {
          await fn();
          this.lastExecutedAt = Date.now();
        } catch {
          // Handled silent fallback
        }
      }
    }, this.DEBOUNCE_MS);
  }

  isPending(): boolean {
    return this.timer !== null;
  }

  getStats() {
    return {
      debounceMs: this.DEBOUNCE_MS,
      coalescedCallCount: this.coalescedCallCount,
      lastExecutedAt: this.lastExecutedAt,
      isPending: this.isPending(),
    };
  }
}

export const widgetSyncScheduler = WidgetSyncScheduler.getInstance();

// ─────────────────────────────────────────────────────────
// Public WidgetService API
// ─────────────────────────────────────────────────────────

export class WidgetService {
  /**
   * Battery-safe coalesced widget sync (~800ms debounce).
   * Rapid calls from sliders/pickers are collapsed into a single native bridge update.
   */
  static coalesceSyncWidgets(
    latitude?: number,
    longitude?: number,
    locationName?: string
  ): void {
    widgetSyncScheduler.schedule(async () => {
      if (latitude !== undefined && longitude !== undefined) {
        await WidgetService.updateWidget(latitude, longitude, locationName);
      } else {
        await WidgetService.syncAllWidgets();
      }
    });
  }
  /**
   * Authoritative widget update — pushes single-source-of-truth prayer
   * + daily content to all native widgets.
   */
  static async updateWidget(
    latitude: number,
    longitude: number,
    locationName?: string,
  ): Promise<void> {
    if (!isNativePlatform()) return;
    try {
      const locationLabel = locationName || 'Vadgām, India';

      // 1. Push prayer data snapshot (chunked 7-day build + per-provider yield)
      const prayerPayload = await buildPrayerPayloadChunked(latitude, longitude, locationLabel);
      if (prayerPayload) {
        await yieldWidgetSlice();
        await syncPrayerData(prayerPayload);
      }

      // Yield between prayer widget sync and daily content hydration to keep slices <= 20ms
      await yieldWidgetSlice();

      // 2. Push daily content (ayah + hadith)
      const dailyPayload = buildDailyContentPayload();
      if (dailyPayload) {
        await yieldWidgetSlice();
        await syncDailyContent(dailyPayload);
      }
    } catch (err) {
      console.warn('[WidgetService] updateWidget error:', err);
    }
  }

  /**
   * Sync all widgets immediately from stored location and preferences.
   */
  static async syncAllWidgets(): Promise<void> {
    try {
      const saved = readAuthoritativeSavedLocation();
      let lat: number;
      let lon: number;
      let name: string;
      if (saved) {
        lat = saved.latitude;
        lon = saved.longitude;
        name = saved.locationName || saved.city || `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
      } else {
        const tz = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'Asia/Kolkata';
        const fb = getFallbackLocationByTimezone(tz);
        lat = fb.lat;
        lon = fb.lon;
        name = `${fb.name} (fallback)`;
      }
      await WidgetService.updateWidget(lat, lon, name);
    } catch (err) {
      console.warn('[WidgetService] syncAllWidgets error:', err);
    }
  }

  /**
   * Start 30-minute auto-update background interval.
   */
  static startAutoUpdate(
    latitude: number,
    longitude: number,
    locationName?: string,
  ): ReturnType<typeof setInterval> {
    WidgetService.updateWidget(latitude, longitude, locationName).catch(() => {});
    return setInterval(
      () => WidgetService.updateWidget(latitude, longitude, locationName).catch(() => {}),
      30 * 60 * 1000,
    );
  }
}
