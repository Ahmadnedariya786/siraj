// Offline-First Ramadan, Suhoor/Iftar, and Eid Countdown Helpers for Siraj Widgets

import { convertGregorianToHijri, convertHijriToGregorian, getStoredHijriOffset } from './hijri-date.ts';

export interface EidCountdownCard {
  id: 'eid_fitr' | 'eid_adha';
  name: string;
  nameUr: string;
  hijriDateLabel: string;
  daysRemaining: number;
  progress: number; // 0..1 within 60-day window
  gregorianIso: string;
}

export const URDU_GREGORIAN_MONTHS = [
  'جنوری',
  'فروری',
  'مارچ',
  'اپریل',
  'مئی',
  'جون',
  'جولائی',
  'اگست',
  'ستمبر',
  'اکتوبر',
  'نومبر',
  'دسمبر',
] as const;

export function formatUrduMonthYear(date: Date): string {
  return `${URDU_GREGORIAN_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatUrduDateLabel(date: Date): string {
  return `${date.getDate()} ${URDU_GREGORIAN_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export interface RamadanWidgetSummary {
  isRamadan: boolean;
  ramadanDay: number; // 1..30 when in Ramadan, else 0
  ramadanHijriYear: number;
  ramadanGregorianYear: number;
  ramadanStartMonthYear: string; // e.g. "February 2027"
  ramadanStartShortMonthYear: string; // e.g. "Feb 2027"
  ramadanStartMonthYearUr: string; // e.g. "فروری 2027"
  ramadanStartDateIso: string; // YYYY-MM-DD of 1 Ramadan
  daysUntilRamadan: number;
  ramadanProgress: number; // 0..1 year progress or day/30 during Ramadan
  headline: string; // e.g. "Ramadan 2027 • 142 days" or "Ramadan Day 12/30"
  suhoorTime: string;
  iftarTime: string;
  upcomingEids: EidCountdownCard[]; // Eid al-Fitr / Eid al-Adha within next 60 days
  nextEid: EidCountdownCard | null;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function stripTimeMeridiem(raw: string): string {
  return raw.replace(/\s*(?:AM|PM|am|pm)\b/g, '').trim();
}

function stripToNoon(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0, 0);
}

export function diffCalendarDays(fromDate: Date, toDate: Date): number {
  const a = stripToNoon(fromDate).getTime();
  const b = stripToNoon(toDate).getTime();
  return Math.max(0, Math.round((b - a) / MS_PER_DAY));
}

/**
 * Single canonical source for the countdown until 1 Ramadan.
 *
 * Rule (eliminates 70-vs-69 off-by-one drift):
 *   Count whole calendar days from TOMORROW through 1 Ramadan INCLUSIVE.
 *   Mathematically: if tomorrow === 1 Ramadan, diff(tomorrow, ramadan1) + 1 === 1 day.
 *   When today is already inside Ramadan (Hijri month 9), returns 0.
 *
 * Consumed directly by RamadanMode (/ramadan header + status card),
 * WidgetSettings live preview, and WidgetService -> Android PrayerPayload.
 */
export function daysUntilRamadan(
  nowDate: Date = new Date(),
  hijriOffset: number = getStoredHijriOffset()
): number {
  const todayHijri = convertGregorianToHijri(nowDate, hijriOffset);
  const currentMonth = todayHijri?.hijriMonthNumber ?? 1;
  const currentYear = todayHijri?.hijriYear ?? 1448;
  if (currentMonth === 9) return 0;

  const targetRamadanYear = currentMonth < 9 ? currentYear : currentYear + 1;
  const nextRamadanStart = convertHijriToGregorian(targetRamadanYear, 9, 1, hijriOffset);
  if (!nextRamadanStart) {
    return Math.max(1, ((9 - currentMonth + 12) % 12) * 29);
  }

  const tomorrowNoon = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate() + 1,
    12,
    0,
    0,
    0
  );
  const ramadanNoon = stripToNoon(nextRamadanStart.gregorianDate);
  const inclusiveDaysFromTomorrow = Math.round((ramadanNoon.getTime() - tomorrowNoon.getTime()) / MS_PER_DAY) + 1;
  return Math.max(0, inclusiveDaysFromTomorrow);
}

export function formatRamadanStartBanner(days: number, startMonthYear: string): string {
  const unit = days === 1 ? 'day' : 'days';
  const cleanMonthYear = (startMonthYear || '').trim();
  return cleanMonthYear ? `Starts in ${days} ${unit} · ${cleanMonthYear}` : `Starts in ${days} ${unit}`;
}

export function computeRamadanWidgetSummary(
  nowDate: Date = new Date(),
  options?: {
    hijriOffset?: number;
    suhoorTime?: string;
    iftarTime?: string;
  }
): RamadanWidgetSummary {
  const offset = options?.hijriOffset ?? getStoredHijriOffset();
  const todayHijri = convertGregorianToHijri(nowDate, offset);
  const currentMonth = todayHijri?.hijriMonthNumber ?? 1;
  const currentDay = todayHijri?.hijriDay ?? 1;
  const currentYear = todayHijri?.hijriYear ?? 1448;

  const isRamadan = currentMonth === 9;
  const ramadanDay = isRamadan ? currentDay : 0;
  const targetRamadanYear = currentMonth <= 9 ? currentYear : currentYear + 1;
  const nextRamadanStart = convertHijriToGregorian(targetRamadanYear, 9, 1, offset);
  const daysRemaining = daysUntilRamadan(nowDate, offset);

  const ramadanGregorianYear = isRamadan
    ? nowDate.getFullYear()
    : nextRamadanStart?.gregorianDate.getFullYear() ?? nowDate.getFullYear();

  const startRefDate = isRamadan ? nowDate : (nextRamadanStart?.gregorianDate ?? nowDate);
  const ramadanStartMonthYear = startRefDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  const ramadanStartShortMonthYear = startRefDate.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });
  const ramadanStartMonthYearUr = formatUrduMonthYear(startRefDate);
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const ramadanStartDateIso =
    nextRamadanStart?.gregorianIso ||
    `${startRefDate.getFullYear()}-${pad2(startRefDate.getMonth() + 1)}-${pad2(startRefDate.getDate())}`;

  const ramadanProgress = isRamadan
    ? Math.max(0.03, Math.min(1, ramadanDay / 30))
    : Math.max(0.04, Math.min(1, (354 - Math.min(354, daysRemaining)) / 354));

  const headline = isRamadan
    ? `Ramadan Day ${ramadanDay}/30`
    : `Ramadan ${ramadanGregorianYear} • ${daysRemaining} day${daysRemaining === 1 ? '' : 's'}`;

  // Evaluate Eid al-Fitr (1 Shawwal) & Eid al-Adha (10 Dhul Hijjah) within next 60 days
  const eidsToCheck: Array<{
    id: 'eid_fitr' | 'eid_adha';
    name: string;
    nameUr: string;
    month: number;
    day: number;
    hijriDateLabel: string;
  }> = [
    {
      id: 'eid_fitr',
      name: 'Eid al-Fitr',
      nameUr: 'عید الفطر',
      month: 10,
      day: 1,
      hijriDateLabel: '1 Shawwāl',
    },
    {
      id: 'eid_adha',
      name: 'Eid al-Adha',
      nameUr: 'عید الاضحیٰ',
      month: 12,
      day: 10,
      hijriDateLabel: '10 Dhul-Hijjah',
    },
  ];

  const upcomingEids: EidCountdownCard[] = [];
  for (const eid of eidsToCheck) {
    const candidateYears = [currentYear, currentYear + 1];
    let bestDays: number | null = null;
    let bestIso = '';
    for (const yr of candidateYears) {
      const converted = convertHijriToGregorian(yr, eid.month, eid.day, offset);
      if (!converted) continue;
      const diff = diffCalendarDays(nowDate, converted.gregorianDate);
      if (diff >= 0 && diff <= 60 && (bestDays === null || diff < bestDays)) {
        bestDays = diff;
        bestIso = converted.gregorianIso;
      }
    }
    if (bestDays !== null) {
      upcomingEids.push({
        id: eid.id,
        name: eid.name,
        nameUr: eid.nameUr,
        hijriDateLabel: eid.hijriDateLabel,
        daysRemaining: bestDays,
        progress: Math.max(0.05, Math.min(1, (60 - bestDays) / 60)),
        gregorianIso: bestIso,
      });
    }
  }

  upcomingEids.sort((a, b) => a.daysRemaining - b.daysRemaining);

  return {
    isRamadan,
    ramadanDay,
    ramadanHijriYear: targetRamadanYear,
    ramadanGregorianYear,
    ramadanStartMonthYear,
    ramadanStartShortMonthYear,
    ramadanStartMonthYearUr,
    ramadanStartDateIso,
    daysUntilRamadan: daysRemaining,
    ramadanProgress,
    headline,
    suhoorTime: stripTimeMeridiem(options?.suhoorTime || '05:46'),
    iftarTime: stripTimeMeridiem(options?.iftarTime || '05:55'),
    upcomingEids,
    nextEid: upcomingEids[0] ?? null,
  };
}
