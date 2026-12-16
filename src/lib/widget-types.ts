/**
 * Type definitions for the Siraj widget bridge.
 *
 * These types MUST stay in sync with the Kotlin data classes in
 * android/app/src/main/java/com/siraj/app/widgets/WidgetPayloads.kt.
 *
 * If you change a field on one side, change it on the other.
 */

export interface PrayerEntry {
  /** "Fajr" | "Sunrise" | "Dhuhr" | "Asr" | "Maghrib" | "Isha" */
  name: string;
  /** epoch milliseconds */
  time: number;
  /** "05:15" — already localized for display */
  formattedTime: string;
  /** Qaza end time in epoch milliseconds (optional) */
  endTime?: number;
  /** "06:45" — formatted Qaza end time for display (optional) */
  formattedEndTime?: string;
}

export interface DayPrayerSchedule {
  dateKey: string;                 // "2026-11-24"
  hijriDate: string;               // "9 Jumādā II 1448"
  hijriLatin?: string;             // "18 Jumādā II 1448"
  hijriArabic?: string;            // "18 جمادى الثانية ١٤٤٨"
  gregorianDate: string;           // "Sun, Nov 29"
  prayers: PrayerEntry[];          // exactly 6 entries for this day
  fajrEndFormatted?: string;
  dhuhrEndFormatted?: string;
  asrEndFormatted?: string;
  maghribEndFormatted?: string;
  ishaEndFormatted?: string;
  makruhSunriseStartMs: number;
  makruhSunriseEndMs: number;
  makruhSunriseEndFormatted: string;
  makruhZawaalStartMs: number;
  makruhZawaalEndMs: number;
  makruhZawaalEndFormatted: string;
  makruhSunsetStartMs: number;
  makruhSunsetEndMs: number;
  makruhSunsetEndFormatted: string;
  suhoorEpochMs?: number;
  iftarEpochMs?: number;
  suhoorFormatted?: string;
  iftarFormatted?: string;
}

export interface PrayerPayload {
  prayers: PrayerEntry[];          // exactly 6 entries
  nextPrayerIndex: number;         // 0..5
  hijriDate: string;               // "5 Rajab 1447"
  hijriLatin?: string;             // "18 Jumādā II 1448"
  hijriArabic?: string;            // "18 جمادى الثانية ١٤٤٨"
  gregorianDate: string;           // "Sun, Nov 29"
  locationLabel: string;           // "Karachi, Pakistan"
  madhab: 'HANAFI' | 'SHAFI';
  calculationMethod: string;       // 'KARACHI' | 'MWL' | 'ISNA' | ...
  currentTime24h: string;          // "14:35"
  lastUpdated: number;             // epoch millis
  dstOffset?: number;              // DST offset in hours (0 or usually 1)

  // Flagship Qaza End Time boundaries & customization sync
  fajrEndFormatted?: string;
  dhuhrEndFormatted?: string;
  asrEndFormatted?: string;
  maghribEndFormatted?: string;
  ishaEndFormatted?: string;
  showQazaEndTime?: boolean;

  // Real-Time Makruh (Prohibited) Windows Sync
  makruhSunriseStartMs?: number;
  makruhSunriseEndMs?: number;
  makruhSunriseEndFormatted?: string;
  makruhZawaalStartMs?: number;
  makruhZawaalEndMs?: number;
  makruhZawaalEndFormatted?: string;
  makruhSunsetStartMs?: number;
  makruhSunsetEndMs?: number;
  makruhSunsetEndFormatted?: string;

  // 7-Day Precomputed Schedule for 100% Autonomous Native Refresh
  upcomingDays?: DayPrayerSchedule[];

  // Widget visual settings cache
  surfaceStyle?: string;
  opacity?: number;
  accentColorHex?: string;
  bgColorHex?: string;
  fontScale?: number;
  showCity?: boolean;
  showCountdown?: boolean;
  showStrip?: boolean;
  hijriScript?: 'arabic' | 'latin';
  tickMode?: 'premium_1s' | 'adaptive' | 'saver_1m';
  fluidAnimations?: boolean;
  todayCheckIns?: Record<string, boolean>;

  // Widget Pass W2: Qibla Compass & Ramadan/Eid offline snapshot
  latitude?: number;
  longitude?: number;
  qiblaBearingDeg?: number;
  qiblaDistanceKm?: number;
  ramadanYear?: number;
  daysUntilRamadan?: number;
  ramadanDay?: number;
  isRamadanNow?: boolean;
  ramadanProgress?: number;
  upcomingEidName?: string;
  daysUntilEid?: number;
  eidProgress?: number;
  suhoorTime?: string;
  iftarTime?: string;
  suhoorEpochMs?: number;
  iftarEpochMs?: number;
  tomorrowSuhoorEpochMs?: number;
  suhoorPrecautionMin?: number;
}

export interface WidgetInstanceSummary {
  widgetId: number;
  widgetType: string;
  hasCustomConfig?: boolean;
}

export interface AyahContent {
  arabic: string;
  translation: string;
  transliteration: string;
  reference: string;               // "Al-Baqarah 2:255"
  surahNumber: number;
  ayahNumber: number;
  lastUpdated: number;             // epoch millis
}

export interface HadithContent {
  arabic: string;
  translation: string;
  narrator: string;
  source: string;                  // "Sahih Bukhari 1:1"
  grade: string;                   // "Sahih" | "Hasan" | "Daif"
  collection: string;              // "bukhari" | "muslim" | ...
  bookNumber: number;
  hadithNumber: number;
  lastUpdated: number;             // epoch millis
}

export interface DailyAyahQueueItem extends AyahContent {
  dateKey: string;                 // "2026-11-30"
}

export interface DailyHadithQueueItem extends HadithContent {
  dateKey: string;                 // "2026-11-30"
}

export interface DailyContentPayload {
  ayah: AyahContent;
  hadith: HadithContent;
  dailyAyahs?: DailyAyahQueueItem[];
  dailyHadiths?: DailyHadithQueueItem[];
  locale: string;                  // "en" | "ur"
  lastUpdated: number;             // epoch millis
}

export interface QuranProgressPayload {
  currentSurah: number;            // 1-114
  currentAyah: number;
  currentJuz: number;              // 1-30
  totalPagesRead: number;          // 0-604
  totalPercent: number;            // 0.0 - 100.0
  dailyStreak: number;
  lastReadTimestamp: number;
  lastReadLabel: string;           // "Al-Baqarah 2:255"
  goalPercent: number;             // 0.0 - 100.0
  lastUpdated: number;             // epoch millis
}
