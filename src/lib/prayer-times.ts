/**
 * Pinpoint Regional Prayer Time Engine & Schedule Calculator
 * Siraj — Privacy-First Islamic Companion
 *
 * Implements:
 * 1. Smart Country Regional Auto-Preset (Karachi 18°/18° + Hanafi Asr + Zawaal Dhuhr + India Hilal -1d)
 * 2. Optional Maghrib +3m Ihtiyat toggle
 * 3. Exact Start -> End (Qaza) times for all 5 Fard prayers
 * 4. Sunnah & Fasting times (Khatm Sehri, Ishraq, Chasht, Zawaal, Sunset, Iftaar, Tahajjud, Midnight)
 * 5. Static 3-Window Makruh Schedule (synchronized with existing live Makruh engine)
 */

import { Coordinates, CalculationMethod, PrayerTimes, CalculationParameters, Madhab, Rounding, HighLatitudeRule } from 'adhan';
import { getMadhab, setMadhab, type MadhabType } from './storage';
import { setStoredHijriBasis } from './hijri-date';
import {
  type CalculationMethodName,
  getCalculationMethod,
  setCalculationMethod,
  CALCULATION_METHOD_LABELS
} from './prayer-calculator';

export {
  type CalculationMethodName,
  getCalculationMethod,
  setCalculationMethod,
  CALCULATION_METHOD_LABELS
};
import { prayerMethods, type PrayerMethod } from './prayer-methods';
import {
  getPrayerMinuteOffsets,
  applyOffsetToDate,
  applyOffsetsToTimings,
  PRAYER_OFFSETS_CHANGED_EVENT,
  type PrayerMinuteOffsets,
} from './prayer-offsets';

export interface RegionalPrayerPreset {
  id: string;
  regionLabel: string;
  countrySummary: string;
  method: CalculationMethodName;
  methodId: number; // for Aladhan API / prayerMethods
  methodName: string;
  madhab: MadhabType;
  dhuhrZawaalSafetyMin: number;
  maghribIhtiyatMin: number;
  hijriOffset: number;
  fajrAngle: number;
  ishaAngle: number;
  summary: string;
}

export const REGIONAL_PRESETS: Record<string, RegionalPrayerPreset> = {
  south_asia: {
    id: 'south_asia',
    regionLabel: 'South Asia (India, Pakistan, Bangladesh, AF, LK, NP)',
    countrySummary: 'India / Pakistan / Bangladesh / Afghanistan / Nepal / Sri Lanka',
    method: 'Karachi',
    methodId: 1, // 1 in Aladhan API, 5 in local prayerMethods
    methodName: 'University of Islamic Sciences, Karachi',
    madhab: 'hanafi',
    dhuhrZawaalSafetyMin: 5,
    maghribIhtiyatMin: 3,
    hijriOffset: -1,
    fajrAngle: 18,
    ishaAngle: 18,
    summary: 'Karachi (18°/18°) • Hanafi • Dhuhr +5m • Maghrib +3m • -1d Hijri (Jantri)',
  },
  saudi_arabia: {
    id: 'saudi_arabia',
    regionLabel: 'Saudi Arabia & Yemen (Umm Al-Qura)',
    countrySummary: 'Saudi Arabia / Yemen',
    method: 'UmmAlQura',
    methodId: 4,
    methodName: 'Umm Al-Qura University, Makkah',
    madhab: 'shafi',
    dhuhrZawaalSafetyMin: 0,
    maghribIhtiyatMin: 0,
    hijriOffset: 0,
    fajrAngle: 18.5,
    ishaAngle: 0, // 90 min interval
    summary: 'Umm Al-Qura • Shafi\'i • 0d Hijri',
  },
  gulf_region: {
    id: 'gulf_region',
    regionLabel: 'Gulf Region (UAE, Kuwait, Qatar, Bahrain, Oman)',
    countrySummary: 'UAE / Kuwait / Qatar / Bahrain / Oman',
    method: 'Dubai',
    methodId: 8,
    methodName: 'Gulf Region / Dubai',
    madhab: 'shafi',
    dhuhrZawaalSafetyMin: 0,
    maghribIhtiyatMin: 0,
    hijriOffset: 0,
    fajrAngle: 18.5,
    ishaAngle: 18,
    summary: 'Gulf / Dubai • Shafi\'i • 0d Hijri',
  },
  north_america: {
    id: 'north_america',
    regionLabel: 'North America (ISNA)',
    countrySummary: 'USA / Canada',
    method: 'NorthAmerica',
    methodId: 2,
    methodName: 'Islamic Society of North America (ISNA)',
    madhab: 'shafi',
    dhuhrZawaalSafetyMin: 0,
    maghribIhtiyatMin: 0,
    hijriOffset: 0,
    fajrAngle: 15,
    ishaAngle: 15,
    summary: 'ISNA (15°/15°) • Shafi\'i • 0d Hijri',
  },
  europe_mwl: {
    id: 'europe_mwl',
    regionLabel: 'UK, Europe & Australia (MWL)',
    countrySummary: 'UK / Europe / Australia',
    method: 'MuslimWorldLeague',
    methodId: 3,
    methodName: 'Muslim World League (MWL)',
    madhab: 'shafi',
    dhuhrZawaalSafetyMin: 0,
    maghribIhtiyatMin: 0,
    hijriOffset: 0,
    fajrAngle: 18,
    ishaAngle: 17,
    summary: 'Muslim World League • Shafi\'i • 0d Hijri',
  },
  southeast_asia: {
    id: 'southeast_asia',
    regionLabel: 'Southeast Asia (Singapore / KEMENAG)',
    countrySummary: 'Indonesia / Malaysia / Singapore',
    method: 'Singapore',
    methodId: 11,
    methodName: 'Singapore / MUIS',
    madhab: 'shafi',
    dhuhrZawaalSafetyMin: 0,
    maghribIhtiyatMin: 0,
    hijriOffset: 0,
    fajrAngle: 20,
    ishaAngle: 18,
    summary: 'Singapore / KEMENAG • Shafi\'i • 0d Hijri',
  },
  egypt_north_africa: {
    id: 'egypt_north_africa',
    regionLabel: 'Egypt & North Africa (Egyptian Authority)',
    countrySummary: 'Egypt / North Africa',
    method: 'Egyptian',
    methodId: 5,
    methodName: 'Egyptian General Authority',
    madhab: 'shafi',
    dhuhrZawaalSafetyMin: 0,
    maghribIhtiyatMin: 0,
    hijriOffset: 0,
    fajrAngle: 19.5,
    ishaAngle: 17.5,
    summary: 'Egyptian Authority • Shafi\'i • 0d Hijri',
  },
};

/**
 * Determine regional prayer preset based on country code/name or GPS coordinates.
 */
export function getRegionalPrayerPreset(
  countryCodeOrName?: string,
  lat?: number,
  lng?: number
): RegionalPrayerPreset {
  const code = (countryCodeOrName || '').toUpperCase().trim();
  const nameLower = (countryCodeOrName || '').toLowerCase().trim();

  // 1. South Asia: India, Pakistan, Bangladesh, Afghanistan, Sri Lanka, Nepal
  const isSouthAsiaCode = ['IN', 'PK', 'BD', 'AF', 'LK', 'NP', 'MV'].includes(code);
  const isSouthAsiaName = nameLower.includes('india') ||
    nameLower.includes('pakistan') ||
    nameLower.includes('bangladesh') ||
    nameLower.includes('afghanistan') ||
    nameLower.includes('sri lanka') ||
    nameLower.includes('nepal');
  const isSouthAsiaCoords = typeof lat === 'number' && typeof lng === 'number' &&
    lat >= 6 && lat <= 38 && lng >= 60 && lng <= 98;

  if (isSouthAsiaCode || isSouthAsiaName || isSouthAsiaCoords) {
    return REGIONAL_PRESETS.south_asia;
  }

  // 2. Saudi Arabia & Yemen
  const isSaudiCode = ['SA', 'YE'].includes(code);
  const isSaudiName = nameLower.includes('saudi') || nameLower.includes('makkah') || nameLower.includes('yemen');
  const isSaudiCoords = typeof lat === 'number' && typeof lng === 'number' &&
    lat >= 12 && lat <= 32 && lng >= 34 && lng <= 56;

  if (isSaudiCode || isSaudiName || isSaudiCoords) {
    return REGIONAL_PRESETS.saudi_arabia;
  }

  // 3. Gulf Region: UAE, Kuwait, Qatar, Bahrain, Oman
  const isGulfCode = ['AE', 'KW', 'QA', 'BH', 'OM'].includes(code);
  const isGulfName = nameLower.includes('emirates') ||
    nameLower.includes('dubai') ||
    nameLower.includes('kuwait') ||
    nameLower.includes('qatar') ||
    nameLower.includes('bahrain') ||
    nameLower.includes('oman');
  const isGulfCoords = typeof lat === 'number' && typeof lng === 'number' &&
    lat >= 22 && lat <= 30 && lng >= 46 && lng <= 60;

  if (isGulfCode || isGulfName || isGulfCoords) {
    return REGIONAL_PRESETS.gulf_region;
  }

  // 4. North America: USA, Canada
  const isNACode = ['US', 'CA'].includes(code);
  const isNAName = nameLower.includes('united states') || nameLower.includes('usa') || nameLower.includes('canada');
  const isNACoords = typeof lat === 'number' && typeof lng === 'number' &&
    lat >= 24 && lat <= 72 && lng >= -168 && lng <= -52;

  if (isNACode || isNAName || isNACoords) {
    return REGIONAL_PRESETS.north_america;
  }

  // 5. Southeast Asia: Indonesia, Malaysia, Singapore
  const isSEAsiaCode = ['ID', 'MY', 'SG'].includes(code);
  const isSEAsiaName = nameLower.includes('indonesia') || nameLower.includes('malaysia') || nameLower.includes('singapore');
  if (isSEAsiaCode || isSEAsiaName) {
    return REGIONAL_PRESETS.southeast_asia;
  }

  // 6. Egypt & North Africa
  const isEgyptCode = ['EG', 'SD', 'LY', 'DZ', 'TN', 'MA'].includes(code);
  const isEgyptName = nameLower.includes('egypt') ||
    nameLower.includes('sudan') ||
    nameLower.includes('libya') ||
    nameLower.includes('algeria') ||
    nameLower.includes('tunisia') ||
    nameLower.includes('morocco');
  if (isEgyptCode || isEgyptName) {
    return REGIONAL_PRESETS.egypt_north_africa;
  }

  // 7. UK, Europe, Australia & Global fallback
  return REGIONAL_PRESETS.europe_mwl;
}

export const STORAGE_MAGHRIB_IHTIYAT = 'maghrib_ihtiyat_min';
export const STORAGE_SUHOOR_PRECAUTION = 'suhoor_precaution_min';
export const DEFAULT_SUHOOR_PRECAUTION_MIN = 10;
export const STORAGE_DHUHR_ZAWAAL_SAFETY = 'dhuhr_zawaal_safety_min';
export const REGIONAL_PRESET_APPLIED_FLAG = 'noor_prayer_precision_v3_migrated';

/**
 * Get Suhoor precaution (Imsak buffer) in minutes before Fajr (0-15, default 10).
 */
export function getSuhoorPrecautionMin(): number {
  try {
    const val = localStorage.getItem(STORAGE_SUHOOR_PRECAUTION);
    if (val !== null) {
      const parsed = parseInt(val, 10);
      if (Number.isFinite(parsed)) {
        return Math.max(0, Math.min(15, parsed));
      }
    }
  } catch {
    // Storage fallback
  }
  return DEFAULT_SUHOOR_PRECAUTION_MIN;
}

/**
 * Set Suhoor precaution minutes before Fajr (clamped 0-15) and mirror to native Preferences.
 */
export function setSuhoorPrecautionMin(minutes: number): number {
  const clamped = Math.max(
    0,
    Math.min(15, Math.round(Number.isFinite(minutes) ? minutes : DEFAULT_SUHOOR_PRECAUTION_MIN))
  );
  try {
    localStorage.setItem(STORAGE_SUHOOR_PRECAUTION, String(clamped));
    localStorage.removeItem('noor_cached_suhoor_iftaar');
    if (typeof window !== 'undefined') {
      import('@capacitor/preferences')
        .then(({ Preferences }) =>
          Preferences.set({ key: STORAGE_SUHOOR_PRECAUTION, value: String(clamped) })
        )
        .catch(() => {});
      window.dispatchEvent(new CustomEvent('suhoor-precaution-changed', { detail: { minutes: clamped } }));
      window.dispatchEvent(new Event(PRAYER_OFFSETS_CHANGED_EVENT));
      window.dispatchEvent(new Event('prayer-offsets-changed'));
    }
  } catch {
    // Storage fallback
  }
  return clamped;
}

/**
 * Get Maghrib precautionary ihtiyat minutes (0 or 3).
 */
export function getMaghribIhtiyatMin(): number {
  try {
    const val = localStorage.getItem(STORAGE_MAGHRIB_IHTIYAT);
    if (val !== null) {
      const parsed = parseInt(val, 10);
      return isNaN(parsed) ? 0 : parsed;
    }
  } catch {
    // Storage fallback
  }
  return 0; // Default exact sunset
}

/**
 * Set Maghrib precautionary ihtiyat minutes (0 or 3).
 */
export function setMaghribIhtiyatMin(minutes: number): void {
  try {
    localStorage.setItem(STORAGE_MAGHRIB_IHTIYAT, minutes.toString());
    localStorage.removeItem('cached_prayer_times');
    localStorage.removeItem('noor_cached_dashboard_prayers');
    localStorage.removeItem('noor_cached_suhoor_iftaar');
    try {
      import('@/lib/aladhan-api').then(({ AladhanAPI }) => {
        AladhanAPI.clearCache();
      }).catch(() => {});
    } catch {
      // Handled silently
    }
    window.dispatchEvent(new Event('prayer-offsets-changed'));
    window.dispatchEvent(new CustomEvent('prayer-method-changed', { detail: { maghribIhtiyat: minutes } }));
  } catch {
    // Storage fallback
  }
}

/**
 * Get Dhuhr Zawaal safety minutes (default 5 for South Asia, 0 otherwise).
 */
export function getDhuhrZawaalSafetyMin(fallback = 0): number {
  try {
    const val = localStorage.getItem(STORAGE_DHUHR_ZAWAAL_SAFETY);
    if (val !== null) {
      const parsed = parseInt(val, 10);
      return isNaN(parsed) ? fallback : parsed;
    }
  } catch {
    // Storage fallback
  }
  return fallback;
}

/**
 * Set Dhuhr Zawaal safety minutes.
 */
export function setDhuhrZawaalSafetyMin(minutes: number): void {
  try {
    localStorage.setItem(STORAGE_DHUHR_ZAWAAL_SAFETY, minutes.toString());
    localStorage.removeItem('cached_prayer_times');
    window.dispatchEvent(new Event('prayer-offsets-changed'));
  } catch {
    // Storage fallback
  }
}

/**
 * Apply regional prayer preset to storage and notify all listeners.
 */
export function applyRegionalPreset(preset: RegionalPrayerPreset): void {
  try {
    // Mark migration flag first so synchronous event listeners (e.g. madhab-changed)
    // cannot re-enter autoApplyRegionalPresetIfFirstMigration in a stack-overflow loop.
    localStorage.setItem(REGIONAL_PRESET_APPLIED_FLAG, 'true');

    // 1. Calculation method
    const localMethod = prayerMethods.getAllMethods().find(m =>
      m.calculationMethod.toLowerCase() === preset.method.toLowerCase() ||
      m.name.toLowerCase().includes(preset.method.toLowerCase())
    );
    if (localMethod) {
      prayerMethods.saveSelectedMethod(localMethod);
    }
    setCalculationMethod(preset.method);

    // 2. Madhab
    setMadhab(preset.madhab);

    // 3. Hijri offset (preset only, do not mark explicit user choice so regional nudge can still inform user)
    setStoredHijriBasis(preset.hijriOffset, false);

    // 4. Dhuhr safety min
    localStorage.setItem(STORAGE_DHUHR_ZAWAAL_SAFETY, preset.dhuhrZawaalSafetyMin.toString());

    // 5. Maghrib ihtiyat min (apply regional preset value, e.g. 3m for South Asia)
    localStorage.setItem(STORAGE_MAGHRIB_IHTIYAT, preset.maghribIhtiyatMin.toString());

    // 6. Clear cached times
    localStorage.removeItem('cached_prayer_times');
    localStorage.removeItem('noor_cached_dashboard_prayers');

    // 7. Mark migration flag
    localStorage.setItem(REGIONAL_PRESET_APPLIED_FLAG, 'true');

    // 8. Dispatch notification events
    window.dispatchEvent(new CustomEvent('prayer-method-changed', { detail: { preset } }));
    window.dispatchEvent(new CustomEvent('madhab-changed', { detail: { madhab: preset.madhab } }));
    window.dispatchEvent(new Event('hijri-date-offset-changed'));
    window.dispatchEvent(new Event('prayer-offsets-changed'));
  } catch (err) {
    console.warn('[RegionalPreset] Failed to apply preset:', err);
  }
}

/**
 * Automatically apply regional preset on first migration if not already applied.
 */
export function autoApplyRegionalPresetIfFirstMigration(
  countryCodeOrName?: string,
  lat?: number,
  lng?: number
): boolean {
  try {
    const alreadyApplied = localStorage.getItem(REGIONAL_PRESET_APPLIED_FLAG);
    if (alreadyApplied === 'true') {
      return false;
    }
    const preset = getRegionalPrayerPreset(countryCodeOrName, lat, lng);
    applyRegionalPreset(preset);
    return true;
  } catch {
    return false;
  }
}

export interface FardPrayerScheduleItem {
  id: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
  name: string;
  startTime: Date;
  startTimeFormatted: string;
  endTime: Date;
  endTimeFormatted: string;
  alternateAsrTime?: Date;
  alternateAsrFormatted?: string;
  alternateMadhabLabel?: string;
  isCurrent: boolean;
  timeUntilEndFormatted?: string;
}

export interface SunnahFastingTimes {
  khatmSehri: Date;
  khatmSehriFormatted: string;
  ishraaq: Date;
  ishraaqFormatted: string;
  chaasht: Date;
  chaashtFormatted: string;
  zawaal: Date;
  zawaalFormatted: string;
  sunset: Date;
  sunsetFormatted: string;
  iftaar: Date;
  iftaarFormatted: string;
  islamicMidnight: Date;
  islamicMidnightFormatted: string;
  tahajjud: Date;
  tahajjudFormatted: string;
  tahajjudLastThird?: Date;
  tahajjudLastThirdFormatted?: string;
  tahajjudDescription?: string;
}

export interface StaticMakruhWindow {
  id: 'sunrise' | 'zawaal' | 'sunset';
  title: string;
  titleUrdu: string;
  start: Date;
  end: Date;
  startFormatted: string;
  endFormatted: string;
  description: string;
}

export interface MakruhWindowDetail {
  id: 'sunrise' | 'zawaal' | 'sunset';
  tuluId: 'tulu' | 'zawal' | 'ghurub';
  title: string;
  titleUrdu: string;
  arabicTitle: string;
  shortLabel: string;
  hadithRef: string;
  ruling: string;
  rulingUrdu: string;
  start: Date;
  end: Date;
  startFormatted: string;
  endFormatted: string;
  startMs: number;
  endMs: number;
  startSecondsOfDay: number;
  endSecondsOfDay: number;
  relatedRow: 'Sunrise' | 'Dhuhr' | 'Maghrib';
  description: string;
}

export interface ComputedMakruhWindows {
  sunrise: MakruhWindowDetail;
  zawaal: MakruhWindowDetail;
  sunset: MakruhWindowDetail;
  windowsList: MakruhWindowDetail[];
  staticWindows: StaticMakruhWindow[];
}

function parseTimeStringToDate(input?: string | Date | null, baseDate: Date = new Date()): Date | null {
  if (!input) return null;
  if (input instanceof Date) return isNaN(input.getTime()) ? null : input;
  if (typeof input !== 'string') return null;
  const cleaned = input.replace(/\s*\([^)]*\)\s*/g, '').trim();
  if (!cleaned || cleaned.includes('--')) return null;
  const ampmMatch = cleaned.match(/(AM|PM)/i);
  const is12Hour = Boolean(ampmMatch);
  const isPM = is12Hour && ampmMatch![1].toUpperCase() === 'PM';
  const isAM = is12Hour && ampmMatch![1].toUpperCase() === 'AM';
  const numericPart = cleaned.replace(/[^\d:]/g, '');
  const parts = numericPart.split(':').map((p) => parseInt(p, 10));
  if (parts.length < 2 || isNaN(parts[0]) || isNaN(parts[1])) return null;
  let hours = parts[0];
  const minutes = parts[1];
  const seconds = parts[2] || 0;
  if (is12Hour) {
    if (isPM && hours < 12) hours += 12;
    if (isAM && hours === 12) hours = 0;
  }
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  const d = new Date(baseDate.getTime());
  d.setHours(hours, minutes, seconds, 0);
  return d;
}

/**
 * Single Source of Truth pure function for computing all 3 daily Makruh windows.
 * Synchronized across Active Home Makruh Banner, Detail Card, Prayer Row Badge,
 * Reference Schedule Card, and Native Android Circular Clock Widget.
 *
 * 1. Sunrise (Tulu'): Sunrise -> Sunrise + 20m
 * 2. Zawaal (Istiwa'): Solar Noon -> Dhuhr Start (Solar Noon + 5m)
 * 3. Sunset (Ghurub): Sunset - 15m -> Sunset (Exact astronomical sunset — NEVER shifted past sunset)
 */
export function computeMakruhWindows(
  scheduleOrTimings:
    | FullPrayerSchedule
    | {
        sunrise?: Date | string;
        dhuhr?: Date | string;
        sunset?: Date | string;
        solarNoon?: Date | string;
        zawaal?: Date | string;
        maghrib?: Date | string;
        Sunrise?: Date | string;
        Dhuhr?: Date | string;
        Sunset?: Date | string;
        Zawaal?: Date | string;
        Maghrib?: Date | string;
      }
    | Array<{ name?: string; originalName?: string; time?: string; date?: Date }>,
  options?: {
    is24h?: boolean;
    dhuhrZawaalSafetyMin?: number;
    maghribIhtiyatMin?: number;
    baseDate?: Date;
  }
): ComputedMakruhWindows {
  const is24h = Boolean(options?.is24h);
  const baseDate = options?.baseDate || new Date();
  const maghribIhtiyat = typeof options?.maghribIhtiyatMin === 'number'
    ? options.maghribIhtiyatMin
    : getMaghribIhtiyatMin();
  const dhuhrSafety = typeof options?.dhuhrZawaalSafetyMin === 'number'
    ? options.dhuhrZawaalSafetyMin
    : getDhuhrZawaalSafetyMin(5);

  let sunriseDate: Date | null = null;
  let solarNoonDate: Date | null = null;
  let dhuhrDate: Date | null = null;
  let sunsetDate: Date | null = null;
  let maghribDate: Date | null = null;

  if (Array.isArray(scheduleOrTimings)) {
    for (const item of scheduleOrTimings) {
      const lower = (item.originalName || item.name || '').toLowerCase();
      if (lower === 'sunrise') sunriseDate = item.date || parseTimeStringToDate(item.time, baseDate);
      if (lower === 'dhuhr' || lower === 'jummah') dhuhrDate = item.date || parseTimeStringToDate(item.time, baseDate);
      if (lower === 'sunset' || lower === 'guroob') sunsetDate = item.date || parseTimeStringToDate(item.time, baseDate);
      if (lower === 'maghrib') maghribDate = item.date || parseTimeStringToDate(item.time, baseDate);
      if (lower === 'zawaal' || lower === 'zawal') solarNoonDate = item.date || parseTimeStringToDate(item.time, baseDate);
    }
  } else if (scheduleOrTimings && typeof scheduleOrTimings === 'object') {
    if ('sunnahTimes' in scheduleOrTimings && 'fardPrayers' in scheduleOrTimings) {
      const full = scheduleOrTimings as FullPrayerSchedule;
      sunriseDate = full.sunrise;
      solarNoonDate = full.sunnahTimes.zawaal;
      dhuhrDate = full.fardPrayers.find((p) => p.id === 'dhuhr')?.startTime || null;
      sunsetDate = full.sunnahTimes.sunset;
      maghribDate = full.fardPrayers.find((p) => p.id === 'maghrib')?.startTime || null;
    } else {
      const obj = scheduleOrTimings as Record<string, unknown>;
      sunriseDate = parseTimeStringToDate(obj.sunrise as string | Date || obj.Sunrise as string | Date, baseDate);
      dhuhrDate = parseTimeStringToDate(obj.dhuhr as string | Date || obj.Dhuhr as string | Date, baseDate);
      sunsetDate = parseTimeStringToDate(obj.sunset as string | Date || obj.Sunset as string | Date, baseDate);
      solarNoonDate = parseTimeStringToDate(
        obj.solarNoon as string | Date || obj.zawaal as string | Date || obj.Zawaal as string | Date,
        baseDate
      );
      maghribDate = parseTimeStringToDate(obj.maghrib as string | Date || obj.Maghrib as string | Date, baseDate);
    }
  }

  // Fallbacks:
  // If sunset is missing but maghrib is available:
  if (!sunsetDate && maghribDate) {
    sunsetDate = maghribIhtiyat > 0
      ? new Date(maghribDate.getTime() - maghribIhtiyat * 60000)
      : new Date(maghribDate.getTime());
  }

  // If dhuhr is available but solarNoon is missing:
  if (!solarNoonDate && dhuhrDate) {
    solarNoonDate = dhuhrSafety > 0
      ? new Date(dhuhrDate.getTime() - dhuhrSafety * 60000)
      : new Date(dhuhrDate.getTime());
  }

  // Strict startup guard: do not compute Makruh windows if primary times are uninitialized/invalid
  if (!sunriseDate || !dhuhrDate || (!sunsetDate && !maghribDate)) {
    return {
      sunrise: {} as MakruhWindowDetail,
      zawaal: {} as MakruhWindowDetail,
      sunset: {} as MakruhWindowDetail,
      windowsList: [],
      staticWindows: [],
    };
  }

  const safeSunrise = sunriseDate;
  const safeSolarNoon = solarNoonDate || new Date(dhuhrDate.getTime() - dhuhrSafety * 60000);
  const safeDhuhr = dhuhrDate;
  const safeSunset = sunsetDate || (maghribDate ? (maghribIhtiyat > 0 ? new Date(maghribDate.getTime() - maghribIhtiyat * 60000) : maghribDate) : new Date(baseDate.setHours(18, 0, 0, 0)));

  // Window 1: Sunrise (Tulu') -> [Sunrise, Sunrise + 20m]
  const tuluStart = new Date(safeSunrise.getTime());
  const tuluEnd = new Date(safeSunrise.getTime() + 20 * 60000);

  // Window 2: Zawaal (Istiwa') -> [Solar Noon, Dhuhr Start]
  const zawalStart = new Date(safeSolarNoon.getTime());
  const zawalEnd = new Date(safeDhuhr.getTime());

  // Window 3: Sunset (Ghurub) -> [Sunset - 15m, Sunset] (Astronomical sunset)
  const ghurubStart = new Date(safeSunset.getTime() - 15 * 60000);
  const ghurubEnd = new Date(safeSunset.getTime());

  const toDetail = (
    id: 'sunrise' | 'zawaal' | 'sunset',
    tuluId: 'tulu' | 'zawal' | 'ghurub',
    title: string,
    titleUrdu: string,
    arabicTitle: string,
    shortLabel: string,
    hadithRef: string,
    ruling: string,
    rulingUrdu: string,
    start: Date,
    end: Date,
    relatedRow: 'Sunrise' | 'Dhuhr' | 'Maghrib',
    description: string
  ): MakruhWindowDetail => {
    const startSec = start.getHours() * 3600 + start.getMinutes() * 60 + start.getSeconds();
    const endSec = end.getHours() * 3600 + end.getMinutes() * 60 + end.getSeconds();
    return {
      id,
      tuluId,
      title,
      titleUrdu,
      arabicTitle,
      shortLabel,
      hadithRef,
      ruling,
      rulingUrdu,
      start,
      end,
      startFormatted: formatScheduleTime(start, is24h),
      endFormatted: formatScheduleTime(end, is24h),
      startMs: start.getTime(),
      endMs: end.getTime(),
      startSecondsOfDay: startSec,
      endSecondsOfDay: endSec,
      relatedRow,
      description,
    };
  };

  const sunriseDetail = toDetail(
    'sunrise',
    'tulu',
    "Sunrise (Tulu')",
    'طلوعِ آفتاب (مکروہ وقت)',
    'طلوع الشمس',
    'Sunrise',
    'Sahih Muslim 831',
    'During Sunrise until 20 minutes after, all Salah (Fard, Sunnah, Nafl) and Sajdah at-Tilawat are strictly prohibited (Makruh Tahrimi).',
    'طلوعِ آفتاب کے وقت سے لے کر 20 منٹ تک ہر قسم کی نماز (فرض، سنت و نفل) اور سجدۂ تلاوت پڑھنا ممنوع و مکروہِ تحریمی ہے۔',
    tuluStart,
    tuluEnd,
    'Sunrise',
    'Until the sun rises above spear length (~20m). Salah & Tilawat prohibited.'
  );

  const zawalDetail = toDetail(
    'zawaal',
    'zawal',
    'Zawal (Zenith)',
    'زوالِ آفتاب / استواء (مکروہ وقت)',
    'وقت الزوال',
    'Zawal',
    'Sahih Muslim 831',
    'At midday (Istiwa) when the sun reaches its zenith until Dhuhr begins, all prayer and Sajdah are strictly prohibited (Makruh Tahrimi).',
    'نصف النہار (استواء) سے لے کر ظہر کا وقت شروع ہونے تک نماز اور سجدۂ تلاوت پڑھنا ممنوع و مکروہِ تحریمی ہے۔',
    zawalStart,
    zawalEnd,
    'Dhuhr',
    'Midday zenith when sun is directly overhead. Prohibited until Dhuhr begins.'
  );

  const sunsetDetail = toDetail(
    'sunset',
    'ghurub',
    'Sunset (Ghurub)',
    'غروبِ آفتاب (مکروہ وقت)',
    'غروب الشمس',
    'Sunset',
    'Sahih Muslim 831',
    "Before sunset (as the sun turns pale yellow) until Maghrib enters, prayer is prohibited, except that day's unperformed Asr (which remains Makruh to delay).",
    'غروبِ آفتاب سے 15 منٹ قبل سے لے کر مغرب کا وقت داخل ہونے تک نماز پڑھنا ممنوع ہے (سوائے اسی دن کی عصر کے اگر رہ گئی ہو)۔',
    ghurubStart,
    ghurubEnd,
    'Maghrib',
    '15m before sunset as the sun pales. Only today\'s Asr Fard permitted if delayed.'
  );

  const staticWindows: StaticMakruhWindow[] = [
    {
      id: 'sunrise',
      title: 'Sunrise Makruh (طلوع آفتاب)',
      titleUrdu: 'طلوع آفتاب (مکروہ وقت)',
      start: sunriseDetail.start,
      end: sunriseDetail.end,
      startFormatted: sunriseDetail.startFormatted,
      endFormatted: sunriseDetail.endFormatted,
      description: sunriseDetail.description,
    },
    {
      id: 'zawaal',
      title: 'Zawaal Makruh (نصف النہار / استواء)',
      titleUrdu: 'زوال کا وقت (مکروہ وقت)',
      start: zawalDetail.start,
      end: zawalDetail.end,
      startFormatted: zawalDetail.startFormatted,
      endFormatted: zawalDetail.endFormatted,
      description: zawalDetail.description,
    },
    {
      id: 'sunset',
      title: 'Sunset Makruh (غروب آفتاب)',
      titleUrdu: 'غروب آفتاب (مکروہ وقت)',
      start: sunsetDetail.start,
      end: sunsetDetail.end,
      startFormatted: sunsetDetail.startFormatted,
      endFormatted: sunsetDetail.endFormatted,
      description: sunsetDetail.description,
    },
  ];

  return {
    sunrise: sunriseDetail,
    zawaal: zawalDetail,
    sunset: sunsetDetail,
    windowsList: [sunriseDetail, zawalDetail, sunsetDetail],
    staticWindows,
  };
}

export interface FullPrayerSchedule {
  fardPrayers: FardPrayerScheduleItem[];
  sunrise: Date;
  sunriseFormatted: string;
  sunnahTimes: SunnahFastingTimes;
  makruhWindows: StaticMakruhWindow[];
  activeMadhab: MadhabType;
  calculationMethod: CalculationMethodName;
  maghribIhtiyatMin: number;
}

/**
 * Format a Date object to clean 12h or 24h string.
 */
export function formatScheduleTime(date: Date, is24h = false, roundToMinute = true): string {
  if (!date || isNaN(date.getTime())) return '--:--';
  const target = roundToMinute
    ? new Date(Math.round(date.getTime() / 60000) * 60000)
    : date;
  return target.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: !is24h,
  });
}

/**
 * Compute the complete authenticated Islamic prayer schedule for any given date and coordinates.
 */
export function computeFullPrayerSchedule(
  date: Date = new Date(),
  latitude: number,
  longitude: number,
  options?: {
    method?: CalculationMethodName;
    madhab?: MadhabType;
    maghribIhtiyatMin?: number;
    dhuhrZawaalSafetyMin?: number;
    suhoorPrecautionMin?: number;
    is24h?: boolean;
    offsets?: PrayerMinuteOffsets;
  }
): FullPrayerSchedule {
  const is24h = Boolean(options?.is24h);
  const activeMadhab = options?.madhab || getMadhab();
  const methodName = options?.method || getCalculationMethod();
  const maghribIhtiyat = typeof options?.maghribIhtiyatMin === 'number'
    ? options.maghribIhtiyatMin
    : getMaghribIhtiyatMin();
  const dhuhrSafety = typeof options?.dhuhrZawaalSafetyMin === 'number'
    ? options.dhuhrZawaalSafetyMin
    : getDhuhrZawaalSafetyMin(activeMadhab === 'hanafi' ? 5 : 0);
  const offsets = options?.offsets || getPrayerMinuteOffsets();

  const coordinates = new Coordinates(latitude, longitude);

  // Setup calculation parameters
  const getParams = () => {
    switch (methodName) {
      case 'Karachi':
        return CalculationMethod.Karachi();
      case 'Egyptian':
        return CalculationMethod.Egyptian();
      case 'UmmAlQura':
        return CalculationMethod.UmmAlQura();
      case 'Dubai':
        return CalculationMethod.Dubai();
      case 'MoonsightingCommittee':
        return CalculationMethod.MoonsightingCommittee();
      case 'NorthAmerica':
        return CalculationMethod.NorthAmerica();
      case 'Kuwait':
        return CalculationMethod.Kuwait();
      case 'Qatar':
        return CalculationMethod.Qatar();
      case 'Singapore':
        return CalculationMethod.Singapore();
      case 'Turkey':
        return CalculationMethod.Turkey();
      case 'Tehran':
        return CalculationMethod.Tehran();
      default:
        return CalculationMethod.MuslimWorldLeague();
    }
  };

  // Primary Madhab calculation
  const primaryParams = getParams();
  primaryParams.madhab = activeMadhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  if (primaryParams.methodAdjustments) {
    primaryParams.methodAdjustments.dhuhr = 0;
  }
  if (Math.abs(latitude) > 48) {
    primaryParams.highLatitudeRule = HighLatitudeRule.recommended(coordinates);
  }

  const primaryTimes = new PrayerTimes(coordinates, date, primaryParams);

  // Alternate Madhab calculation for Asr (Hanafi vs Shafi)
  const alternateParams = getParams();
  alternateParams.madhab = activeMadhab === 'hanafi' ? Madhab.Shafi : Madhab.Hanafi;
  if (alternateParams.methodAdjustments) {
    alternateParams.methodAdjustments.dhuhr = 0;
  }
  if (Math.abs(latitude) > 48) {
    alternateParams.highLatitudeRule = HighLatitudeRule.recommended(coordinates);
  }
  const alternateTimes = new PrayerTimes(coordinates, date, alternateParams);

  // Tomorrow times for Isha end time (tomorrow's Fajr)
  const tomorrow = new Date(date);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowParams = getParams();
  tomorrowParams.madhab = primaryParams.madhab;
  if (tomorrowParams.methodAdjustments) {
    tomorrowParams.methodAdjustments.dhuhr = 0;
  }
  if (Math.abs(latitude) > 48) {
    tomorrowParams.highLatitudeRule = HighLatitudeRule.recommended(coordinates);
  }
  const tomorrowTimes = new PrayerTimes(coordinates, tomorrow, tomorrowParams);

  // Apply minute offsets and safety margins
  const rawFajr = primaryTimes.fajr;
  const rawSunrise = primaryTimes.sunrise;
  // Astronomical Solar Noon (Zawaal)
  // Fix double +5m offset bug: solarNoon (Zawaal) is computed strictly BEFORE the +5 min safety margin.
  // rawDhuhr represents the Fard Dhuhr start (12:26 PM for Vadgam/Chhapi on 20 Nov 2026),
  // while solarNoon is 12:21 PM, giving Zawaal (12:21 PM) and Zawaal Makruh (12:21 PM – 12:26 PM).
  const rawDhuhr = primaryTimes.dhuhr;
  const rawSolarNoon = dhuhrSafety > 0
    ? new Date(rawDhuhr.getTime() - dhuhrSafety * 60000)
    : rawDhuhr;
  const rawAsr = primaryTimes.asr;
  const rawAltAsr = alternateTimes.asr;
  // Maghrib with Ihtiyat
  const rawSunset = primaryTimes.maghrib;
  const rawMaghrib = maghribIhtiyat > 0
    ? new Date(rawSunset.getTime() + maghribIhtiyat * 60000)
    : rawSunset;
  const rawIsha = primaryTimes.isha;
  const rawTomorrowFajr = tomorrowTimes.fajr;

  // Apply user-configured minute offsets
  const fajr = applyOffsetToDate(rawFajr, 'fajr', offsets);
  const sunrise = applyOffsetToDate(rawSunrise, 'sunrise', offsets);
  const dhuhr = applyOffsetToDate(rawDhuhr, 'dhuhr', offsets);
  const asr = applyOffsetToDate(rawAsr, 'asr', offsets);
  const altAsr = applyOffsetToDate(rawAltAsr, 'asr', offsets);
  const maghrib = applyOffsetToDate(rawMaghrib, 'maghrib', offsets);
  const isha = applyOffsetToDate(rawIsha, 'isha', offsets);
  const tomorrowFajr = applyOffsetToDate(rawTomorrowFajr, 'fajr', offsets);

  // End / Qaza boundaries:
  // Fajr ends at Sunrise
  const fajrEnd = sunrise;
  // Dhuhr ends at Asr start
  const dhuhrEnd = asr;
  // Asr ends at Sunset
  const asrEnd = rawSunset;
  // Maghrib ends at Isha start
  const maghribEnd = isha;
  // Isha ends at Tomorrow Fajr start
  const ishaEnd = tomorrowFajr;

  const now = new Date();
  const isToday = now.toDateString() === date.toDateString();

  const getRemainingTime = (end: Date) => {
    const diff = end.getTime() - now.getTime();
    if (diff <= 0) return '0m';
    const hrs = Math.floor(diff / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
  };

  const fardPrayers: FardPrayerScheduleItem[] = [
    {
      id: 'fajr',
      name: 'Fajr',
      startTime: fajr,
      startTimeFormatted: formatScheduleTime(fajr, is24h),
      endTime: fajrEnd,
      endTimeFormatted: formatScheduleTime(fajrEnd, is24h),
      isCurrent: isToday && now >= fajr && now < fajrEnd,
      timeUntilEndFormatted: isToday && now >= fajr && now < fajrEnd ? getRemainingTime(fajrEnd) : undefined,
    },
    {
      id: 'dhuhr',
      name: date.getDay() === 5 ? 'Jummah' : 'Dhuhr',
      startTime: dhuhr,
      startTimeFormatted: formatScheduleTime(dhuhr, is24h),
      endTime: dhuhrEnd,
      endTimeFormatted: formatScheduleTime(dhuhrEnd, is24h),
      isCurrent: isToday && now >= dhuhr && now < dhuhrEnd,
      timeUntilEndFormatted: isToday && now >= dhuhr && now < dhuhrEnd ? getRemainingTime(dhuhrEnd) : undefined,
    },
    {
      id: 'asr',
      name: 'Asr',
      startTime: asr,
      startTimeFormatted: formatScheduleTime(asr, is24h),
      endTime: asrEnd,
      endTimeFormatted: formatScheduleTime(asrEnd, is24h),
      alternateAsrTime: altAsr,
      alternateAsrFormatted: formatScheduleTime(altAsr, is24h),
      alternateMadhabLabel: activeMadhab === 'hanafi' ? 'Shafi\'i' : 'Hanafi',
      isCurrent: isToday && now >= asr && now < asrEnd,
      timeUntilEndFormatted: isToday && now >= asr && now < asrEnd ? getRemainingTime(asrEnd) : undefined,
    },
    {
      id: 'maghrib',
      name: 'Maghrib',
      startTime: maghrib,
      startTimeFormatted: formatScheduleTime(maghrib, is24h),
      endTime: maghribEnd,
      endTimeFormatted: formatScheduleTime(maghribEnd, is24h),
      isCurrent: isToday && now >= maghrib && now < maghribEnd,
      timeUntilEndFormatted: isToday && now >= maghrib && now < maghribEnd ? getRemainingTime(maghribEnd) : undefined,
    },
    {
      id: 'isha',
      name: 'Isha',
      startTime: isha,
      startTimeFormatted: formatScheduleTime(isha, is24h),
      endTime: ishaEnd,
      endTimeFormatted: formatScheduleTime(ishaEnd, is24h),
      isCurrent: isToday && now >= isha && now < ishaEnd,
      timeUntilEndFormatted: isToday && now >= isha && now < ishaEnd ? getRemainingTime(ishaEnd) : undefined,
    },
  ];

  // Sunnah and Fasting Times calculation
  const suhoorPrecaution = typeof options?.suhoorPrecautionMin === 'number'
    ? Math.max(0, Math.min(15, Math.round(options.suhoorPrecautionMin)))
    : getSuhoorPrecautionMin();
  // Khatm Sehri: user-configurable precaution mins before Fajr start (default 10m)
  const khatmSehri = new Date(fajr.getTime() - suhoorPrecaution * 60000);
  // Ishraaq: Sunrise + 20 min (end of Sunrise Makruh window)
  const ishraaq = new Date(sunrise.getTime() + 20 * 60000);
  // Zawaal: Astronomical solar transit
  const zawaal = rawSolarNoon;
  // Chaasht / Duha: dynamic midpoint between Sunrise and Zawaal (~09:40 AM)
  const chaasht = new Date(sunrise.getTime() + Math.max(0, (zawaal.getTime() - sunrise.getTime()) / 2));
  // Sunset: Astronomical sunset
  const sunset = rawSunset;
  // Iftaar: Maghrib start
  const iftaar = maghrib;
  // Islamic Night: from Astronomical Sunset to tomorrow's Fajr
  const nightDurationMs = tomorrowFajr.getTime() - rawSunset.getTime();
  const islamicMidnight = new Date(rawSunset.getTime() + Math.round(nightDurationMs / 2));
  // Tahajjud: South Asia / Hanafi tradition (Deeniyat & Kashkol) specifies the last 1/6th of the night (03:42 AM)
  const tahajjud = new Date(tomorrowFajr.getTime() - Math.round(nightDurationMs / 6));
  // Classical Sunnah last 1/3rd of the night (01:44 AM)
  const tahajjudLastThird = new Date(tomorrowFajr.getTime() - Math.round(nightDurationMs / 3));

  const sunnahTimes: SunnahFastingTimes = {
    khatmSehri,
    khatmSehriFormatted: formatScheduleTime(khatmSehri, is24h),
    ishraaq,
    ishraaqFormatted: formatScheduleTime(ishraaq, is24h),
    chaasht,
    chaashtFormatted: formatScheduleTime(chaasht, is24h),
    zawaal,
    zawaalFormatted: formatScheduleTime(zawaal, is24h),
    sunset,
    sunsetFormatted: formatScheduleTime(sunset, is24h),
    iftaar,
    iftaarFormatted: formatScheduleTime(iftaar, is24h),
    islamicMidnight,
    islamicMidnightFormatted: formatScheduleTime(islamicMidnight, is24h),
    tahajjud,
    tahajjudFormatted: formatScheduleTime(tahajjud, is24h),
    tahajjudLastThird,
    tahajjudLastThirdFormatted: formatScheduleTime(tahajjudLastThird, is24h),
    tahajjudDescription: `Last 1/6: ${formatScheduleTime(tahajjud, is24h)} • Last 1/3: ${formatScheduleTime(tahajjudLastThird, is24h)}`,
  };

  // 3 Daily Prohibited (Makruh) Windows via single source of truth computeMakruhWindows
  const computedMakruh = computeMakruhWindows(
    {
      sunrise,
      solarNoon: rawSolarNoon,
      dhuhr,
      sunset: rawSunset,
    },
    { is24h, dhuhrZawaalSafetyMin: dhuhrSafety, maghribIhtiyatMin: maghribIhtiyat, baseDate: date }
  );
  const makruhWindows: StaticMakruhWindow[] = computedMakruh.staticWindows;

  return {
    fardPrayers,
    sunrise,
    sunriseFormatted: formatScheduleTime(sunrise, is24h),
    sunnahTimes,
    makruhWindows,
    activeMadhab,
    calculationMethod: methodName,
    maghribIhtiyatMin: maghribIhtiyat,
  };
}

export interface FastingWindowLocation {
  latitude: number;
  longitude: number;
  timeZone?: string;
  city?: string;
  locationName?: string;
}

export interface FastingWindowSettings {
  method?: CalculationMethodName;
  madhab?: MadhabType;
  maghribIhtiyatMin?: number;
  precautionMinutes?: number;
  offsets?: PrayerMinuteOffsets;
  is24h?: boolean;
  /** Optional explicit Home Fajr & Maghrib (Date or "HH:MM" / "hh:mm AM|PM") */
  fajr?: Date | string;
  maghrib?: Date | string;
  tomorrowFajr?: Date | string;
  /** Skip checking Aladhan monthly cache when running deterministic offline math */
  preferOfflineCalculation?: boolean;
  now?: Date;
}

export interface FastingWindowsResult {
  suhoorEnds: Date;
  suhoorEndsFormatted: string;
  fajr: Date;
  fajrFormatted: string;
  iftar: Date;
  iftarFormatted: string;
  tomorrowSuhoorEnds: Date;
  tomorrowSuhoorEndsFormatted: string;
  precautionMinutes: number;
  maghribIhtiyatMinutes: number;
  fastingDurationMs: number;
  fastingDurationFormatted: string;
  nextEvent: 'suhoor' | 'iftar';
  nextEventEpochMs: number;
  nextEventFormatted: string;
}

const METHOD_TO_ALADHAN_ID: Record<string, number> = {
  Karachi: 1,
  NorthAmerica: 2,
  MuslimWorldLeague: 3,
  UmmAlQura: 4,
  Egyptian: 5,
  Tehran: 7,
  Kuwait: 9,
  Qatar: 10,
  Singapore: 11,
  Turkey: 13,
  Dubai: 16,
};

function parseFlexibleTimeOnDate(input: Date | string | undefined, baseDate: Date): Date | null {
  if (!input) return null;
  if (input instanceof Date) {
    if (isNaN(input.getTime())) return null;
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), input.getHours(), input.getMinutes(), 0, 0);
    // Round to nearest minute cleanly if seconds >= 30
    if (input.getSeconds() >= 30) {
      d.setMinutes(d.getMinutes() + 1);
    }
    return d;
  }
  if (typeof input === 'string') {
    const cleaned = input.replace(/\s*\(.*?\)\s*/g, '').trim();
    const match = cleaned.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
    if (!match) return null;
    let h = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    const period = match[3]?.toUpperCase();
    if (period === 'PM' && h !== 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
      return null;
    }
    return new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), h, m, 0, 0);
  }
  return null;
}

function roundDateToMinute(d: Date): Date {
  return new Date(Math.round(d.getTime() / 60000) * 60000);
}

function readCachedAladhanPairForDate(
  targetDate: Date,
  latitude: number,
  longitude: number,
  methodName: CalculationMethodName,
  madhab: MadhabType,
  offsets: PrayerMinuteOffsets
): { fajr: Date; maghrib: Date } | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem('aladhan-monthly-data');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.data)) return null;
    const expectedSchool = madhab === 'hanafi' ? 1 : 0;
    const expectedMethod = METHOD_TO_ALADHAN_ID[methodName];
    if (parsed.school !== undefined && parsed.school !== expectedSchool) return null;
    if (expectedMethod && parsed.method !== undefined && parsed.method !== expectedMethod) return null;
    if (Math.abs(Number(parsed.latitude) - latitude) >= 0.1 || Math.abs(Number(parsed.longitude) - longitude) >= 0.1) {
      return null;
    }
    const dayNum = targetDate.getDate();
    const monthNum = targetDate.getMonth() + 1;
    const yearNum = targetDate.getFullYear();
    const dayEntry = parsed.data.find((entry: { date?: { gregorian?: { day?: string; month?: { number?: number }; year?: string } } }) => {
      const g = entry?.date?.gregorian;
      return g && Number(g.day) === dayNum && Number(g.month?.number) === monthNum && Number(g.year) === yearNum;
    });
    if (!dayEntry?.timings?.Fajr || !dayEntry?.timings?.Maghrib) return null;
    const adjusted = applyOffsetsToTimings(dayEntry.timings, offsets);
    const fajr = parseFlexibleTimeOnDate(adjusted.Fajr, targetDate);
    const maghrib = parseFlexibleTimeOnDate(adjusted.Maghrib, targetDate);
    if (!fajr || !maghrib) return null;
    return { fajr, maghrib };
  } catch {
    return null;
  }
}

/**
 * Single source of truth for Suhoor Ends & Iftar windows across Home, Ramadan Mode,
 * Prayer Stats, Notifications, and Native Android Widgets.
 *
 * Rules:
 * - Suhoor Ends = Home Fajr - precautionMinutes (default 10m, 0-15m range)
 * - Iftar = Home Maghrib (already includes active calculation method + Maghrib Ihtiyat;
 *   never uses raw sunset earlier than Maghrib Adhan).
 */
export function getFastingWindows(
  date: Date = new Date(),
  location: FastingWindowLocation,
  settings?: FastingWindowSettings
): FastingWindowsResult {
  const baseDate = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0);
  const tomorrowDate = new Date(baseDate);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);

  const is24h = Boolean(settings?.is24h);
  const precautionMinutes = typeof settings?.precautionMinutes === 'number'
    ? Math.max(0, Math.min(15, Math.round(settings.precautionMinutes)))
    : getSuhoorPrecautionMin();
  const maghribIhtiyatMinutes = typeof settings?.maghribIhtiyatMin === 'number'
    ? Math.max(0, Math.round(settings.maghribIhtiyatMin))
    : getMaghribIhtiyatMin();
  const methodName = settings?.method || getCalculationMethod();
  const activeMadhab = settings?.madhab || getMadhab();
  const offsets = settings?.offsets || getPrayerMinuteOffsets();

  let fajrDate = parseFlexibleTimeOnDate(settings?.fajr, baseDate);
  let maghribDate = parseFlexibleTimeOnDate(settings?.maghrib, baseDate);
  let tomorrowFajrDate = parseFlexibleTimeOnDate(settings?.tomorrowFajr, tomorrowDate);

  const canUseCache =
    !settings?.preferOfflineCalculation &&
    settings?.method === undefined &&
    settings?.madhab === undefined &&
    settings?.maghribIhtiyatMin === undefined &&
    settings?.offsets === undefined;

  if ((!fajrDate || !maghribDate) && canUseCache) {
    const cachedToday = readCachedAladhanPairForDate(
      baseDate,
      location.latitude,
      location.longitude,
      methodName,
      activeMadhab,
      offsets
    );
    if (cachedToday) {
      fajrDate = fajrDate || cachedToday.fajr;
      maghribDate = maghribDate || cachedToday.maghrib;
    }
  }

  if (!fajrDate || !maghribDate) {
    const schedule = computeFullPrayerSchedule(baseDate, location.latitude, location.longitude, {
      method: methodName,
      madhab: activeMadhab,
      maghribIhtiyatMin: maghribIhtiyatMinutes,
      suhoorPrecautionMin: precautionMinutes,
      is24h,
      offsets,
    });
    const fardFajr = schedule.fardPrayers.find((p) => p.id === 'fajr')?.startTime;
    const fardMaghrib = schedule.fardPrayers.find((p) => p.id === 'maghrib')?.startTime;
    fajrDate = fajrDate || (fardFajr ? roundDateToMinute(fardFajr) : new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 5, 30, 0, 0));
    maghribDate = maghribDate || (fardMaghrib ? roundDateToMinute(fardMaghrib) : new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 18, 0, 0, 0));
  } else {
    fajrDate = roundDateToMinute(fajrDate);
    maghribDate = roundDateToMinute(maghribDate);
  }

  if (!tomorrowFajrDate && canUseCache) {
    const cachedTomorrow = readCachedAladhanPairForDate(
      tomorrowDate,
      location.latitude,
      location.longitude,
      methodName,
      activeMadhab,
      offsets
    );
    if (cachedTomorrow) {
      tomorrowFajrDate = cachedTomorrow.fajr;
    }
  }

  if (!tomorrowFajrDate) {
    const tomorrowSchedule = computeFullPrayerSchedule(tomorrowDate, location.latitude, location.longitude, {
      method: methodName,
      madhab: activeMadhab,
      maghribIhtiyatMin: maghribIhtiyatMinutes,
      suhoorPrecautionMin: precautionMinutes,
      is24h,
      offsets,
    });
    const tFajr = tomorrowSchedule.fardPrayers.find((p) => p.id === 'fajr')?.startTime;
    tomorrowFajrDate = tFajr
      ? roundDateToMinute(tFajr)
      : new Date(fajrDate.getTime() + 24 * 60 * 60 * 1000);
  } else {
    tomorrowFajrDate = roundDateToMinute(tomorrowFajrDate);
  }

  const suhoorEnds = new Date(fajrDate.getTime() - precautionMinutes * 60000);
  const iftar = maghribDate;
  const tomorrowSuhoorEnds = new Date(tomorrowFajrDate.getTime() - precautionMinutes * 60000);

  const suhoorEndsFormatted = formatScheduleTime(suhoorEnds, is24h, false);
  const fajrFormatted = formatScheduleTime(fajrDate, is24h, false);
  const iftarFormatted = formatScheduleTime(iftar, is24h, false);
  const tomorrowSuhoorEndsFormatted = formatScheduleTime(tomorrowSuhoorEnds, is24h, false);

  const fastingDurationMs = Math.max(0, iftar.getTime() - suhoorEnds.getTime());
  const durHrs = Math.floor(fastingDurationMs / 3_600_000);
  const durMins = Math.floor((fastingDurationMs % 3_600_000) / 60_000);
  const fastingDurationFormatted = `${durHrs}h ${durMins}m`;

  const nowMs = (settings?.now || new Date()).getTime();
  let nextEvent: 'suhoor' | 'iftar';
  let nextEventEpochMs: number;
  let nextEventFormatted: string;

  if (nowMs < suhoorEnds.getTime()) {
    nextEvent = 'suhoor';
    nextEventEpochMs = suhoorEnds.getTime();
    nextEventFormatted = suhoorEndsFormatted;
  } else if (nowMs < iftar.getTime()) {
    nextEvent = 'iftar';
    nextEventEpochMs = iftar.getTime();
    nextEventFormatted = iftarFormatted;
  } else {
    nextEvent = 'suhoor';
    nextEventEpochMs = tomorrowSuhoorEnds.getTime();
    nextEventFormatted = tomorrowSuhoorEndsFormatted;
  }

  return {
    suhoorEnds,
    suhoorEndsFormatted,
    fajr: fajrDate,
    fajrFormatted,
    iftar,
    iftarFormatted,
    tomorrowSuhoorEnds,
    tomorrowSuhoorEndsFormatted,
    precautionMinutes,
    maghribIhtiyatMinutes,
    fastingDurationMs,
    fastingDurationFormatted,
    nextEvent,
    nextEventEpochMs,
    nextEventFormatted,
  };
}

/**
 * Localized formula badge text shown alongside Suhoor & Iftar times.
 */
export function formatFastingFormulaText(
  precautionMinutes: number = getSuhoorPrecautionMin(),
  lang: 'en' | 'ur' = 'en',
): string {
  const safeMin = Math.max(0, Math.min(15, Math.round(precautionMinutes)));
  if (lang === 'ur') {
    if (safeMin === 0) {
      return 'سحری = وقتِ فجر • افطار = وقتِ مغرب';
    }
    return `سحری = فجر سے ${safeMin} منٹ احتیاط قبل • افطار = مغرب (مع احتیاط)`;
  }
  if (safeMin === 0) {
    return 'Suhoor = Fajr • Iftar = Maghrib';
  }
  return `Suhoor = Fajr − ${safeMin}m precaution • Iftar = Maghrib (with Ihtiyat)`;
}
