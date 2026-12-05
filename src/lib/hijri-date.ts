/**
 * Single Source of Truth for Hijri Date Conversion, Month Naming, and Hilal Offset.
 * Used identically across Today card, Monthly Calendar grid, Date-Details modal,
 * Date Converter (Gregorian <-> Hijri), and Royal Islamic Date Picker.
 */

export interface CanonicalHijriMonth {
  number: number;
  en: string;
  ar: string;
  ur: string;
}

export const CANONICAL_HIJRI_MONTHS: readonly CanonicalHijriMonth[] = [
  { number: 1, en: 'Muharram', ar: 'محرم', ur: 'محرم' },
  { number: 2, en: 'Safar', ar: 'صفر', ur: 'صفر' },
  { number: 3, en: 'Rabīʿ al-Awwal', ar: 'ربيع الأول', ur: 'ربیع الاول' },
  { number: 4, en: 'Rabīʿ al-Thānī', ar: 'ربيع الثاني', ur: 'ربیع الثانی' },
  { number: 5, en: 'Jumādā al-ūlā', ar: 'جمادى الأولى', ur: 'جمادی الاولیٰ' },
  { number: 6, en: 'Jumādā al-ākhirah', ar: 'جمادى الثانية', ur: 'جمادی الثانی' },
  { number: 7, en: 'Rajab', ar: 'رجب', ur: 'رجب' },
  { number: 8, en: 'Shaʿbān', ar: 'شعبان', ur: 'شعبان' },
  { number: 9, en: 'Ramaḍān', ar: 'رمضان', ur: 'رمضان' },
  { number: 10, en: 'Shawwāl', ar: 'شوال', ur: 'شوال' },
  { number: 11, en: 'Dhū al-Qaʿdah', ar: 'ذو القعدة', ur: 'ذوالقعدہ' },
  { number: 12, en: 'Dhū al-Ḥijjah', ar: 'ذو الحجة', ur: 'ذوالحجہ' },
] as const;

export const HIJRI_BASIS_STORAGE_KEY = 'siraj_hijri_basis';
export const LEGACY_HIJRI_OFFSET_KEY = 'hijri-date-offset';
export const HIJRI_BASIS_CHOSEN_KEY = 'siraj_hijri_basis_chosen';
export const HIJRI_NUDGE_DISMISSED_KEY = 'siraj_hijri_nudge_dismissed';

export type HijriBasisId = 'umalqura' | 'jantri' | 'custom';

export interface HijriBasisInfo {
  id: HijriBasisId;
  offset: number;
  label: string;
  labelEn: string;
  labelUr: string;
}

export function clampHijriOffset(offset: number): number {
  if (!Number.isFinite(offset)) return 0;
  return Math.max(-5, Math.min(5, Math.trunc(offset)));
}

export type HijriRegionBucket = 'south_asia_jantri' | 'saudi_gulf' | 'rest_of_world';

export interface LocaleDetectionInput {
  locale?: string;
  languages?: readonly string[];
  timeZone?: string;
  country?: string;
  locationName?: string;
}

const SOUTH_ASIA_JANTRI_COUNTRIES = new Set(['IN', 'PK', 'BD']);
const SAUDI_GULF_COUNTRIES = new Set(['SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'YE']);

function extractLocaleRegion(tag?: string): string | null {
  if (!tag || typeof tag !== 'string') return null;
  const cleaned = tag.trim();
  if (!cleaned) return null;
  const match = cleaned.match(/[-_]([A-Za-z]{2})(?:$|[-_])/);
  if (match) return match[1].toUpperCase();
  if (/^[A-Za-z]{2}$/.test(cleaned)) return cleaned.toUpperCase();
  return null;
}

export function detectDeviceHijriRegion(input?: LocaleDetectionInput): {
  region: HijriRegionBucket;
  defaultOffset: number;
  basisId: HijriBasisId;
} {
  const hasExplicitInput = Boolean(
    input &&
      (input.locale !== undefined ||
        input.languages !== undefined ||
        input.timeZone !== undefined ||
        input.country !== undefined ||
        input.locationName !== undefined)
  );

  const countryText = `${input?.country || ''} ${input?.locationName || ''}`.trim().toLowerCase();
  if (countryText) {
    if (
      /\bindia\b/.test(countryText) ||
      /\bpakistan\b/.test(countryText) ||
      /\bbangladesh\b/.test(countryText) ||
      /\bin\b/.test(countryText) ||
      /\bpk\b/.test(countryText) ||
      /\bbd\b/.test(countryText)
    ) {
      return { region: 'south_asia_jantri', defaultOffset: -1, basisId: 'jantri' };
    }
    if (
      /\bsaudi\b/.test(countryText) ||
      /\bmakkah\b/.test(countryText) ||
      /\briyadh\b/.test(countryText) ||
      /\bjeddah\b/.test(countryText) ||
      /\bemirates\b/.test(countryText) ||
      /\bdubai\b/.test(countryText) ||
      /\babu dhabi\b/.test(countryText) ||
      /\bkuwait\b/.test(countryText) ||
      /\bqatar\b/.test(countryText) ||
      /\bdoha\b/.test(countryText) ||
      /\bbahrain\b/.test(countryText) ||
      /\boman\b/.test(countryText) ||
      /\bmuscat\b/.test(countryText) ||
      /\byemen\b/.test(countryText) ||
      /\b(?:sa|ae|kw|qa|bh|om|ye)\b/.test(countryText)
    ) {
      return { region: 'saudi_gulf', defaultOffset: 0, basisId: 'umalqura' };
    }
  }

  const candidateTags: string[] = [];
  if (input?.languages?.length) candidateTags.push(...input.languages);
  if (input?.locale) candidateTags.push(input.locale);

  if (!hasExplicitInput) {
    if (typeof navigator !== 'undefined') {
      if (Array.isArray(navigator.languages)) candidateTags.push(...navigator.languages);
      if (navigator.language) candidateTags.push(navigator.language);
    }
    try {
      if (typeof Intl !== 'undefined') {
        const resolvedLocale = Intl.DateTimeFormat().resolvedOptions().locale;
        if (resolvedLocale) candidateTags.push(resolvedLocale);
      }
    } catch {
      // Ignore Intl fallback errors
    }
  }

  for (const tag of candidateTags) {
    const region = extractLocaleRegion(tag);
    if (!region) continue;
    if (SOUTH_ASIA_JANTRI_COUNTRIES.has(region)) {
      return { region: 'south_asia_jantri', defaultOffset: -1, basisId: 'jantri' };
    }
    if (SAUDI_GULF_COUNTRIES.has(region)) {
      return { region: 'saudi_gulf', defaultOffset: 0, basisId: 'umalqura' };
    }
    return { region: 'rest_of_world', defaultOffset: 0, basisId: 'umalqura' };
  }

  let tz = input?.timeZone;
  if (!tz && !hasExplicitInput) {
    try {
      if (typeof Intl !== 'undefined') {
        tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      }
    } catch {
      // Ignore Intl fallback errors
    }
  }

  if (tz) {
    const tzLower = tz.toLowerCase();
    if (
      tzLower === 'asia/kolkata' ||
      tzLower === 'asia/calcutta' ||
      tzLower === 'asia/karachi' ||
      tzLower === 'asia/dhaka' ||
      tzLower === 'asia/dacca'
    ) {
      return { region: 'south_asia_jantri', defaultOffset: -1, basisId: 'jantri' };
    }
    if (
      tzLower === 'asia/riyadh' ||
      tzLower === 'asia/dubai' ||
      tzLower === 'asia/kuwait' ||
      tzLower === 'asia/qatar' ||
      tzLower === 'asia/bahrain' ||
      tzLower === 'asia/muscat' ||
      tzLower === 'asia/aden'
    ) {
      return { region: 'saudi_gulf', defaultOffset: 0, basisId: 'umalqura' };
    }
  }

  return { region: 'rest_of_world', defaultOffset: 0, basisId: 'umalqura' };
}

export function detectDefaultHijriOffset(input?: LocaleDetectionInput): number {
  return detectDeviceHijriRegion(input).defaultOffset;
}

export const HIJRI_WEEKDAYS = [
  { en: 'Al-Ahad', ar: 'الأحد' },
  { en: 'Al-Ithnayn', ar: 'الإثنين' },
  { en: 'Al-Thulatha', ar: 'الثلاثاء' },
  { en: 'Al-Arbaa', ar: 'الأربعاء' },
  { en: 'Al-Khamis', ar: 'الخميس' },
  { en: 'Al-Jumuah', ar: 'الجمعة' },
  { en: 'As-Sabt', ar: 'السبت' },
] as const;

export function getStoredHijriOffset(): number {
  try {
    if (typeof localStorage === 'undefined') return detectDefaultHijriOffset();

    const basisRaw = localStorage.getItem(HIJRI_BASIS_STORAGE_KEY);
    if (basisRaw !== null && basisRaw !== '') {
      const parsedBasis = parseInt(basisRaw, 10);
      if (Number.isFinite(parsedBasis)) {
        return clampHijriOffset(parsedBasis);
      }
    }

    const legacyRaw = localStorage.getItem(LEGACY_HIJRI_OFFSET_KEY);
    if (legacyRaw !== null && legacyRaw !== '') {
      const parsedLegacy = parseInt(legacyRaw, 10);
      if (Number.isFinite(parsedLegacy)) {
        return clampHijriOffset(parsedLegacy);
      }
    }
    return detectDefaultHijriOffset();
  } catch {
    return detectDefaultHijriOffset();
  }
}

export function setStoredHijriBasis(offset: number, markExplicit: boolean = true): number {
  const clamped = clampHijriOffset(offset);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(HIJRI_BASIS_STORAGE_KEY, String(clamped));
      localStorage.setItem(LEGACY_HIJRI_OFFSET_KEY, String(clamped));
      if (markExplicit) {
        localStorage.setItem(HIJRI_BASIS_CHOSEN_KEY, 'true');
        localStorage.setItem(HIJRI_NUDGE_DISMISSED_KEY, 'true');
      }
    }
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new Event('hijri-date-offset-changed'));
    }
  } catch {
    // Safe storage fallback
  }
  return clamped;
}

export function hasExplicitHijriBasisChoice(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    if (localStorage.getItem(HIJRI_BASIS_CHOSEN_KEY) === 'true') return true;
    if (localStorage.getItem(HIJRI_NUDGE_DISMISSED_KEY) === 'true') return true;
    return false;
  } catch {
    return true;
  }
}

export function isSouthAsianJantriRegion(country?: string, locationName?: string): boolean {
  const haystack = `${country || ''} ${locationName || ''}`.trim().toLowerCase();
  if (haystack) {
    return (
      /\bindia\b/.test(haystack) ||
      /\bpakistan\b/.test(haystack) ||
      /\bbangladesh\b/.test(haystack) ||
      /\bin\b/.test(haystack) ||
      /\bpk\b/.test(haystack) ||
      /\bbd\b/.test(haystack)
    );
  }
  return detectDeviceHijriRegion().region === 'south_asia_jantri';
}

export function shouldShowHijriBasisNudge(country?: string, locationName?: string): boolean {
  return isSouthAsianJantriRegion(country, locationName) && !hasExplicitHijriBasisChoice();
}

export function dismissHijriBasisNudge(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(HIJRI_NUDGE_DISMISSED_KEY, 'true');
    }
  } catch {
    // Safe storage fallback
  }
}

export function getHijriBasisInfo(
  offset: number = getStoredHijriOffset(),
  lang: 'en' | 'ur' = 'en'
): HijriBasisInfo {
  const safeOffset = clampHijriOffset(offset);
  if (safeOffset === 0) {
    return {
      id: 'umalqura',
      offset: 0,
      labelEn: 'Umm al-Qura',
      labelUr: 'ام القریٰ',
      label: lang === 'ur' ? 'ام القریٰ' : 'Umm al-Qura',
    };
  }
  if (safeOffset === -1) {
    return {
      id: 'jantri',
      offset: -1,
      labelEn: 'Jantri',
      labelUr: 'جنتری',
      label: lang === 'ur' ? 'جنتری' : 'Jantri',
    };
  }
  const signed = safeOffset > 0 ? `+${safeOffset}` : `${safeOffset}`;
  return {
    id: 'custom',
    offset: safeOffset,
    labelEn: `Custom ${signed}`,
    labelUr: `کسٹم ${signed}`,
    label: lang === 'ur' ? `کسٹم ${signed}` : `Custom ${signed}`,
  };
}

export function normalizeHijriMonth(val: string, monthNumber?: number): string {
  if (typeof monthNumber === 'number' && monthNumber >= 1 && monthNumber <= 12) {
    return CANONICAL_HIJRI_MONTHS[monthNumber - 1].en;
  }
  const clean = (val || '')
    .replace(/[\u014d\u014c\u00f4\u00d4]/g, 'ū')
    .replace(/al-ola/gi, 'al-ūlā')
    .replace(/al-ōlā/gi, 'al-ūlā')
    .replace(/ō/g, 'ū')
    .trim();

  const lower = clean.toLowerCase();
  if (!lower) return CANONICAL_HIJRI_MONTHS[0].en;
  if (lower.includes('muharram') || lower.includes('muḥarram')) return CANONICAL_HIJRI_MONTHS[0].en;
  if (lower.includes('safar') || lower.includes('ṣafar')) return CANONICAL_HIJRI_MONTHS[1].en;
  if (lower.includes('rabi') || lower.includes('rabī')) {
    return (lower.includes('thani') || lower.includes('thānī') || lower.includes('ii') || lower.includes('2'))
      ? CANONICAL_HIJRI_MONTHS[3].en
      : CANONICAL_HIJRI_MONTHS[2].en;
  }
  if (lower.includes('jumad') || lower.includes('jumād')) {
    return (lower.includes('thani') || lower.includes('thānī') || lower.includes('akhir') || lower.includes('ākhir') || lower.includes('ii') || lower.includes('2'))
      ? CANONICAL_HIJRI_MONTHS[5].en
      : CANONICAL_HIJRI_MONTHS[4].en;
  }
  if (lower.includes('rajab')) return CANONICAL_HIJRI_MONTHS[6].en;
  if (lower.includes('sha') && lower.includes('ban')) return CANONICAL_HIJRI_MONTHS[7].en;
  if (lower.includes('ramad') || lower.includes('ramaḍ')) return CANONICAL_HIJRI_MONTHS[8].en;
  if (lower.includes('shaww')) return CANONICAL_HIJRI_MONTHS[9].en;
  if (lower.includes('qa') && lower.includes('da')) return CANONICAL_HIJRI_MONTHS[10].en;
  if (lower.includes('hijj') || lower.includes('ḥijj')) return CANONICAL_HIJRI_MONTHS[11].en;
  return clean;
}

function isTabularHijriLeapYear(year: number): boolean {
  return [2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29].includes(((year % 30) + 30) % 30);
}

function getTabularMonthLength(month: number, year: number): number {
  if (month % 2 === 1) return 30;
  if (month === 12) return isTabularHijriLeapYear(year) ? 30 : 29;
  return 29;
}

function calculateTabularFallback(date: Date): { day: number; month: number; year: number } {
  const a = Math.floor((14 - (date.getMonth() + 1)) / 12);
  const y = date.getFullYear() + 4800 - a;
  const m = date.getMonth() + 1 + 12 * a - 3;
  const julianDay =
    date.getDate() +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;

  const hijriEpoch = 1948438.5;
  const daysSinceEpoch = Math.floor(julianDay - hijriEpoch);
  const yearLength = (yr: number) => (isTabularHijriLeapYear(yr) ? 355 : 354);

  let year = 1;
  let accumulatedDays = 0;
  while (accumulatedDays + yearLength(year) <= daysSinceEpoch) {
    accumulatedDays += yearLength(year);
    year++;
  }

  const dayOfYear = daysSinceEpoch - accumulatedDays;
  let month = 1;
  let monthStart = 1;
  for (let mm = 1; mm <= 12; mm++) {
    const ml = getTabularMonthLength(mm, year);
    if (dayOfYear < monthStart + ml - 1) {
      month = mm;
      break;
    }
    monthStart += ml;
  }

  const day = dayOfYear - monthStart + 2;
  return { day, month, year };
}

function computeUmmAlQuraParts(effectiveDate: Date): { day: number; month: number; year: number } {
  for (const locale of ['en-u-ca-islamic-umalqura-nu-latn', 'en-u-ca-islamic-umalqura']) {
    try {
      const fmt = new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
      });
      const parts = fmt.formatToParts(effectiveDate);
      const day = parseInt((parts.find((p) => p.type === 'day')?.value || '').replace(/[^0-9]/g, ''), 10);
      const month = parseInt((parts.find((p) => p.type === 'month')?.value || '').replace(/[^0-9]/g, ''), 10);
      const year = parseInt((parts.find((p) => p.type === 'year')?.value || '').replace(/[^0-9]/g, ''), 10);
      if (
        Number.isFinite(day) && day >= 1 && day <= 30 &&
        Number.isFinite(month) && month >= 1 && month <= 12 &&
        Number.isFinite(year) && year >= 1300 && year <= 1600
      ) {
        return { day, month, year };
      }
    } catch {
      // Try next locale or tabular fallback
    }
  }
  return calculateTabularFallback(effectiveDate);
}

export interface UnifiedHijriResult {
  gregorianDate: Date;
  gregorianIso: string;
  formattedGregorian: string;
  weekday: string;
  hijriDay: number;
  hijriMonthNumber: number;
  hijriMonthEn: string;
  hijriMonthAr: string;
  hijriMonthUr: string;
  hijriYear: number;
  formattedHijri: string;
  formattedHijriUr: string;
  isAyyamAlBeed: boolean;
  isSunnahFastingDay: boolean;
  isRamadan: boolean;
}

function parseGregorianInput(input: Date | string): Date | null {
  if (input instanceof Date) {
    if (isNaN(input.getTime())) return null;
    return new Date(input.getFullYear(), input.getMonth(), input.getDate(), 12, 0, 0, 0);
  }
  if (typeof input === 'string') {
    const parts = input.trim().split('-');
    if (parts.length !== 3) return null;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
    const d = new Date(year, month, day, 12, 0, 0, 0);
    if (isNaN(d.getTime())) return null;
    return d;
  }
  return null;
}

export function convertGregorianToHijri(
  dateInput: Date | string,
  offset: number = getStoredHijriOffset()
): UnifiedHijriResult | null {
  const d = parseGregorianInput(dateInput);
  if (!d) return null;

  const safeOffset = Number.isFinite(offset) ? Math.trunc(offset) : 0;
  const eff = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0, 0);
  if (safeOffset !== 0) {
    eff.setDate(eff.getDate() + safeOffset);
  }

  const { day: hijriDay, month: hijriMonthNumber, year: hijriYear } = computeUmmAlQuraParts(eff);
  const monthInfo = CANONICAL_HIJRI_MONTHS[hijriMonthNumber - 1] || CANONICAL_HIJRI_MONTHS[0];
  const pad = (n: number) => String(n).padStart(2, '0');

  return {
    gregorianDate: d,
    gregorianIso: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    formattedGregorian: d.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }),
    weekday: d.toLocaleDateString('en-US', { weekday: 'long' }),
    hijriDay,
    hijriMonthNumber,
    hijriMonthEn: monthInfo.en,
    hijriMonthAr: monthInfo.ar,
    hijriMonthUr: monthInfo.ur,
    hijriYear,
    formattedHijri: `${hijriDay} ${monthInfo.en} ${hijriYear} AH`,
    formattedHijriUr: `${hijriDay} ${monthInfo.ur} ${hijriYear} ھ`,
    isAyyamAlBeed: hijriDay >= 13 && hijriDay <= 15,
    isSunnahFastingDay: d.getDay() === 1 || d.getDay() === 4,
    isRamadan: hijriMonthNumber === 9,
  };
}

export function convertHijriToGregorian(
  hYear: number,
  hMonth: number,
  hDay: number,
  offset: number = getStoredHijriOffset()
): UnifiedHijriResult | null {
  if (!Number.isFinite(hYear) || !Number.isFinite(hMonth) || !Number.isFinite(hDay)) {
    return null;
  }
  const safeMonth = Math.max(1, Math.min(12, Math.trunc(hMonth)));
  const safeDay = Math.max(1, Math.min(30, Math.trunc(hDay)));
  const safeYear = Math.trunc(hYear);
  const safeOffset = Number.isFinite(offset) ? Math.trunc(offset) : 0;

  // Approximate Gregorian date via tabular epoch, then refine cleanly against convertGregorianToHijri
  let days = 0;
  for (let y = 1; y < safeYear; y++) {
    days += isTabularHijriLeapYear(y) ? 355 : 354;
  }
  for (let m = 1; m < safeMonth; m++) {
    days += m % 2 === 1 ? 30 : 29;
  }
  days += safeDay - 1;
  const epoch = 1948438.5;
  const jdn = Math.round(epoch + days);
  const l = jdn + 68569;
  const n = Math.floor((4 * l) / 146097);
  const l2 = l - Math.floor((146097 * n + 3) / 4);
  const i = Math.floor((4000 * (l2 + 1)) / 1461001);
  const l3 = l2 - Math.floor((1461 * i) / 4) + 31;
  const j = Math.floor((80 * l3) / 2447);
  const gDay = l3 - Math.floor((2447 * j) / 80);
  const l4 = Math.floor(j / 11);
  const gMonth = j + 2 - 12 * l4;
  const gYear = 100 * (n - 49) + i + l4;

  const approx = new Date(gYear, gMonth - 1, gDay, 12, 0, 0, 0);
  if (safeOffset !== 0) {
    approx.setDate(approx.getDate() - safeOffset);
  }

  // Exact match scan within +/- 40 days so Umm al-Qura round-trips with 0-day drift
  for (let delta = 0; delta <= 40; delta++) {
    const offsetsToTry = delta === 0 ? [0] : [-delta, delta];
    for (const dShift of offsetsToTry) {
      const candidate = new Date(approx.getFullYear(), approx.getMonth(), approx.getDate() + dShift, 12, 0, 0, 0);
      const converted = convertGregorianToHijri(candidate, safeOffset);
      if (
        converted &&
        converted.hijriYear === safeYear &&
        converted.hijriMonthNumber === safeMonth &&
        converted.hijriDay === safeDay
      ) {
        return converted;
      }
    }
  }

  // Fallback for 30th day of a 29-day Umm al-Qura month: resolve cleanly to day 29
  if (safeDay === 30) {
    const resolvedLastDay = convertHijriToGregorian(safeYear, safeMonth, 29, safeOffset);
    if (resolvedLastDay) return resolvedLastDay;
  }

  const monthInfo = CANONICAL_HIJRI_MONTHS[safeMonth - 1] || CANONICAL_HIJRI_MONTHS[0];
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    gregorianDate: approx,
    gregorianIso: `${approx.getFullYear()}-${pad(approx.getMonth() + 1)}-${pad(approx.getDate())}`,
    formattedGregorian: approx.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }),
    weekday: approx.toLocaleDateString('en-US', { weekday: 'long' }),
    hijriDay: safeDay,
    hijriMonthNumber: safeMonth,
    hijriMonthEn: monthInfo.en,
    hijriMonthAr: monthInfo.ar,
    hijriMonthUr: monthInfo.ur,
    hijriYear: safeYear,
    formattedHijri: `${safeDay} ${monthInfo.en} ${safeYear} AH`,
    formattedHijriUr: `${safeDay} ${monthInfo.ur} ${safeYear} ھ`,
    isAyyamAlBeed: safeDay >= 13 && safeDay <= 15,
    isSunnahFastingDay: approx.getDay() === 1 || approx.getDay() === 4,
    isRamadan: safeMonth === 9,
  };
}
