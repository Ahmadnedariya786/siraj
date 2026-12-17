/**
 * Huffaz Taraweeh Revision Hub — Unified State, Canonical 30-Juz Bounds & Sync Engine
 *
 * Persistence key: `siraj_huffaz_taraweeh_v1` (protected in cache-manager.ts & backed up in backup-service.ts)
 * Syncs bidirectionally with:
 * - Global Quran Progress (`noor_quran_read_pages`, `quran-reading-progress`, `quran-recitation-progress`, `noor-khatmah-plan`)
 * - Shared Worship / Taraweeh Log (`salah-tracker` via `src/lib/worship-log.ts`)
 * - Unified Hijri / Ramadan countdown engine (`src/lib/widget-ramadan.ts`)
 */

import { JUZ_LIST, type JuzItem } from '@/data/juz-data';
import { getSurahInfo, getAllSurahs } from '@/lib/quran-service';
import { quranFeaturesService } from '@/lib/quran-features';
import { getStoredHijriOffset } from '@/lib/hijri-date';
import { computeRamadanWidgetSummary, daysUntilRamadan } from '@/lib/widget-ramadan';
import { safeSetLocalStorageItem } from '@/lib/cache-manager';
import {
  formatDateKey,
  getRawWorshipDays,
  setTaraweehStatus,
} from '@/lib/worship-log';

export const HUFFAZ_STORAGE_KEY = 'siraj_huffaz_taraweeh_v1';
export const HUFFAZ_STATE_CHANGED_EVENT = 'siraj:huffaz-taraweeh-changed';

export type JuzMasteryStatus = 'not_started' | 'needs_work' | 'good' | 'ready';
export type PacePreset = '1' | '1.25' | '2' | '3' | 'auto_ramadan';
export type TaraweehFormat = 20 | 8;

export interface JuzMasteryEntry {
  status: JuzMasteryStatus;
  daurRounds: number;
  updatedAt: number;
}

export interface DailyRevisionState {
  dateKey: string;
  sabaq: boolean;
  sabqi: boolean;
  manzil: boolean;
  completedDates: string[];
}

export interface MutashabihEntry {
  id: string;
  juz: number;
  primarySurah: number;
  primaryAyah: number;
  pairSurah?: number;
  pairAyah?: number;
  note: string;
  mastered: boolean;
  createdAt: number;
}

export interface TaraweehNightStop {
  juz: number;
  surah: number;
  ayah: number;
  updatedAt: number;
}

export interface HuffazTaraweehState {
  version: 1;
  juzMastery: Record<number, JuzMasteryEntry>;
  pacePreset: PacePreset;
  dailyRevision: DailyRevisionState;
  mutashabihat: MutashabihEntry[];
  taraweehFormat: TaraweehFormat;
  shortSurahSplit29_30: boolean;
  nights: Record<number, TaraweehNightStop>;
}

export interface CanonicalJuzMeta extends JuzItem {
  endSurahNumber: number;
  endSurahName: string;
  endAyah: number;
  surahIds: number[];
}

function buildCanonicalJuzMeta(): CanonicalJuzMeta[] {
  return JUZ_LIST.map((juz, idx) => {
    const nextJuz = JUZ_LIST[idx + 1];
    let endSurahNumber = 114;
    let endAyah = 6;

    if (nextJuz) {
      if (nextJuz.startAyah > 1) {
        endSurahNumber = nextJuz.startSurahNumber;
        endAyah = nextJuz.startAyah - 1;
      } else {
        endSurahNumber = Math.max(juz.startSurahNumber, nextJuz.startSurahNumber - 1);
        endAyah = getSurahInfo(endSurahNumber)?.numberOfAyahs || 1;
      }
    }

    const endSurahName = getSurahInfo(endSurahNumber)?.englishName || `Surah ${endSurahNumber}`;
    const surahIds: number[] = [];
    for (let s = juz.startSurahNumber; s <= endSurahNumber; s++) {
      surahIds.push(s);
    }

    return {
      ...juz,
      endSurahNumber,
      endSurahName,
      endAyah,
      surahIds,
    };
  });
}

export const CANONICAL_JUZ_META: CanonicalJuzMeta[] = buildCanonicalJuzMeta();

export function getCanonicalJuz(juzNumber: number): CanonicalJuzMeta {
  const idx = Math.max(0, Math.min(29, Math.trunc(juzNumber) - 1));
  return CANONICAL_JUZ_META[idx];
}

export function getDefaultHuffazState(todayKey: string = formatDateKey(new Date())): HuffazTaraweehState {
  return {
    version: 1,
    juzMastery: {},
    pacePreset: '1',
    dailyRevision: {
      dateKey: todayKey,
      sabaq: false,
      sabqi: false,
      manzil: false,
      completedDates: [],
    },
    mutashabihat: [],
    taraweehFormat: 20,
    shortSurahSplit29_30: true,
    nights: {},
  };
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

function sanitizeMutashabih(raw: unknown): MutashabihEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const primarySurah = clampInt(r.primarySurah, 1, 114, 0);
  if (!primarySurah) return null;
  const maxPrimaryAyah = getSurahInfo(primarySurah)?.numberOfAyahs || 286;
  const primaryAyah = clampInt(r.primaryAyah, 1, maxPrimaryAyah, 1);

  let pairSurah: number | undefined;
  let pairAyah: number | undefined;
  const rawPairSurah = clampInt(r.pairSurah, 1, 114, 0);
  if (rawPairSurah >= 1 && rawPairSurah <= 114) {
    pairSurah = rawPairSurah;
    const maxPairAyah = getSurahInfo(rawPairSurah)?.numberOfAyahs || 286;
    pairAyah = clampInt(r.pairAyah, 1, maxPairAyah, 1);
  }

  return {
    id: typeof r.id === 'string' && r.id ? r.id : `mut_${Date.now()}_${primarySurah}_${primaryAyah}`,
    juz: clampInt(r.juz, 1, 30, 1),
    primarySurah,
    primaryAyah,
    pairSurah,
    pairAyah,
    note: typeof r.note === 'string' ? r.note.slice(0, 280) : '',
    mastered: Boolean(r.mastered),
    createdAt: typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : Date.now(),
  };
}

export function loadHuffazState(todayKey: string = formatDateKey(new Date())): HuffazTaraweehState {
  const fallback = getDefaultHuffazState(todayKey);
  try {
    const raw = localStorage.getItem(HUFFAZ_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<HuffazTaraweehState> | null;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const juzMastery: Record<number, JuzMasteryEntry> = {};
    if (parsed.juzMastery && typeof parsed.juzMastery === 'object') {
      for (let j = 1; j <= 30; j++) {
        const entry = (parsed.juzMastery as Record<string, unknown>)[String(j)];
        if (entry && typeof entry === 'object') {
          const e = entry as Record<string, unknown>;
          const status =
            e.status === 'needs_work' || e.status === 'good' || e.status === 'ready'
              ? e.status
              : 'not_started';
          juzMastery[j] = {
            status,
            daurRounds: clampInt(e.daurRounds, 0, 999, 0),
            updatedAt: typeof e.updatedAt === 'number' ? e.updatedAt : Date.now(),
          };
        }
      }
    }

    const pacePreset: PacePreset =
      parsed.pacePreset === '1.25' ||
      parsed.pacePreset === '2' ||
      parsed.pacePreset === '3' ||
      parsed.pacePreset === 'auto_ramadan'
        ? parsed.pacePreset
        : '1';

    const drRaw = (parsed.dailyRevision || {}) as Partial<DailyRevisionState>;
    const isSameDay = drRaw.dateKey === todayKey;
    const completedDates = Array.isArray(drRaw.completedDates)
      ? Array.from(new Set(drRaw.completedDates.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))))
          .sort()
          .slice(-90)
      : [];

    const dailyRevision: DailyRevisionState = {
      dateKey: todayKey,
      sabaq: isSameDay ? Boolean(drRaw.sabaq) : false,
      sabqi: isSameDay ? Boolean(drRaw.sabqi) : false,
      manzil: isSameDay ? Boolean(drRaw.manzil) : false,
      completedDates,
    };

    const mutashabihat: MutashabihEntry[] = Array.isArray(parsed.mutashabihat)
      ? parsed.mutashabihat.map(sanitizeMutashabih).filter((x): x is MutashabihEntry => x !== null)
      : [];

    const nights: Record<number, TaraweehNightStop> = {};
    if (parsed.nights && typeof parsed.nights === 'object') {
      for (let n = 1; n <= 30; n++) {
        const rawNight = (parsed.nights as Record<string, unknown>)[String(n)];
        if (rawNight && typeof rawNight === 'object') {
          const r = rawNight as Record<string, unknown>;
          const surah = clampInt(r.surah, 1, 114, getCanonicalJuz(n).startSurahNumber);
          const maxAyah = getSurahInfo(surah)?.numberOfAyahs || 286;
          nights[n] = {
            juz: clampInt(r.juz, 1, 30, n),
            surah,
            ayah: clampInt(r.ayah, 1, maxAyah, 1),
            updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : Date.now(),
          };
        }
      }
    }

    return {
      version: 1,
      juzMastery,
      pacePreset,
      dailyRevision,
      mutashabihat,
      taraweehFormat: parsed.taraweehFormat === 8 ? 8 : 20,
      shortSurahSplit29_30: parsed.shortSurahSplit29_30 !== false,
      nights,
    };
  } catch {
    return fallback;
  }
}

export function saveHuffazState(state: HuffazTaraweehState): void {
  try {
    safeSetLocalStorageItem(HUFFAZ_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Graceful quota guard
  }
  try {
    window.dispatchEvent(new CustomEvent(HUFFAZ_STATE_CHANGED_EVENT));
  } catch {
    // Safe fallback
  }
}

/**
 * Computes consecutive revision days ending at `todayKey` (or yesterday if today isn't completed yet).
 */
export function computeRevisionStreak(completedDates: string[], todayKey: string = formatDateKey(new Date())): number {
  if (!completedDates.length) return 0;
  const set = new Set(completedDates);
  const parseKey = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
  };

  const cursor = parseKey(todayKey);
  if (!set.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!set.has(formatDateKey(cursor))) return 0;
  }

  let streak = 0;
  while (set.has(formatDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/**
 * Reads existing Global Quran progress stores (`noor_quran_read_pages`, `quran-reading-progress`,
 * `noor-khatmah-plan`, and `quran-recitation-progress`) and returns the set of Juz (1..30) whose
 * pages or Surahs have been read so the Hafiz sees a 1-tap `Suggested Ready` badge.
 */
export function getSuggestedReadyJuzSet(): Set<number> {
  const suggested = new Set<number>();

  try {
    const readPages = quranFeaturesService.getReadPages();
    const readPageSet = new Set(readPages);

    if (readPageSet.size > 0) {
      for (const juz of CANONICAL_JUZ_META) {
        const span = Math.max(1, juz.endPage - juz.startPage + 1);
        let covered = 0;
        for (let p = juz.startPage; p <= juz.endPage; p++) {
          if (readPageSet.has(p)) covered++;
        }
        // >= 70% pages read in this Juz triggers Suggested Ready
        if (covered >= Math.ceil(span * 0.7)) {
          suggested.add(juz.number);
        }
      }
    }

    const wpRaw = localStorage.getItem('quran-reading-progress');
    if (wpRaw) {
      const wp = JSON.parse(wpRaw);
      if (Number(wp?.completedKhatmahs) >= 1) {
        for (let j = 1; j <= 30; j++) suggested.add(j);
        return suggested;
      }
      if (readPageSet.size === 0) {
        const totalPagesRead = Number(wp?.totalPagesRead || 0);
        const currentJuz = Number(wp?.currentJuz || 0);
        for (const juz of CANONICAL_JUZ_META) {
          if ((totalPagesRead > 0 && totalPagesRead >= juz.endPage) || currentJuz > juz.number) {
            suggested.add(juz.number);
          }
        }
      }
    }

    const khatmahRaw = localStorage.getItem('noor-khatmah-plan');
    if (khatmahRaw && readPageSet.size === 0) {
      const kp = JSON.parse(khatmahRaw);
      const currentPage = Number(kp?.currentPage || 0);
      if (currentPage > 0) {
        for (const juz of CANONICAL_JUZ_META) {
          if (currentPage >= juz.endPage) {
            suggested.add(juz.number);
          }
        }
      }
    }

    // Check Surah/Ayah recitation progress entries too
    const recRaw = localStorage.getItem('quran-recitation-progress');
    if (recRaw) {
      const records = JSON.parse(recRaw);
      if (Array.isArray(records) && records.length > 0) {
        const bySurah = new Map<number, { completedAyahs: number; lastReadAyah: number; totalAyahs: number; isCompleted: boolean }>();
        for (const r of records) {
          if (r && typeof r.surahNumber === 'number') {
            bySurah.set(r.surahNumber, {
              completedAyahs: Number(r.completedAyahs || 0),
              lastReadAyah: Number(r.lastReadAyah || 0),
              totalAyahs: Number(r.totalAyahs || getSurahInfo(r.surahNumber)?.numberOfAyahs || 1),
              isCompleted: Boolean(r.isCompleted),
            });
          }
        }

        for (const juz of CANONICAL_JUZ_META) {
          if (suggested.has(juz.number)) continue;
          let allSegmentsCovered = true;
          for (const sId of juz.surahIds) {
            const rec = bySurah.get(sId);
            if (!rec) {
              allSegmentsCovered = false;
              break;
            }
            const requiredEnd =
              sId === juz.endSurahNumber
                ? juz.endAyah
                : getSurahInfo(sId)?.numberOfAyahs || rec.totalAyahs;
            const progressCount = Math.max(rec.completedAyahs, rec.lastReadAyah);
            if (!rec.isCompleted && progressCount < requiredEnd) {
              allSegmentsCovered = false;
              break;
            }
          }
          if (allSegmentsCovered) {
            suggested.add(juz.number);
          }
        }
      }
    }
  } catch {
    // Graceful fallback if storage unavailable
  }

  return suggested;
}

export interface PaceCalculation {
  juzPerDay: number;
  remainingJuz: number;
  estimatedDaysToComplete: number;
  daysLeftToRamadan: number;
  isRamadan: boolean;
  ramadanDay: number;
  ramadanStartLabel: string;
  ramadanStartLabelUr: string;
}

export function computeHuffazPace(
  preset: PacePreset,
  readyJuzCount: number,
  nowDate: Date = new Date()
): PaceCalculation {
  const offset = getStoredHijriOffset();
  const summary = computeRamadanWidgetSummary(nowDate, { hijriOffset: offset });
  const daysLeft = summary.isRamadan ? 0 : daysUntilRamadan(nowDate, offset);
  const remainingJuz = Math.max(0, 30 - Math.max(0, Math.min(30, readyJuzCount)));
  const remainingForEstimate = remainingJuz > 0 ? remainingJuz : 30;

  let juzPerDay = 1;
  if (preset === '1') juzPerDay = 1;
  else if (preset === '1.25') juzPerDay = 1.25;
  else if (preset === '2') juzPerDay = 2;
  else if (preset === '3') juzPerDay = 3;
  else {
    // Auto-Pace to Ramadan (or finish cleanly inside remaining Ramadan days)
    if (summary.isRamadan) {
      const remRamadanNights = Math.max(1, 30 - summary.ramadanDay + 1);
      juzPerDay = Math.max(1, Math.min(5, Math.ceil((remainingForEstimate / remRamadanNights) * 4) / 4));
    } else {
      const horizon = Math.max(1, daysLeft);
      juzPerDay = Math.max(0.25, Math.min(5, Math.ceil((remainingForEstimate / horizon) * 4) / 4));
    }
  }

  const estimatedDaysToComplete = Math.max(1, Math.ceil(remainingForEstimate / Math.max(0.25, juzPerDay)));

  return {
    juzPerDay,
    remainingJuz,
    estimatedDaysToComplete,
    daysLeftToRamadan: daysLeft,
    isRamadan: summary.isRamadan,
    ramadanDay: summary.ramadanDay,
    ramadanStartLabel: summary.ramadanStartShortMonthYear,
    ramadanStartLabelUr: summary.ramadanStartMonthYearUr,
  };
}

/**
 * Returns the canonical Gregorian YYYY-MM-DD key for Ramadan Night `1..30`, matching RamadanMode.tsx
 * so toggling a Taraweeh night in `/huffaz-taraweeh` reflects 1:1 in RamadanMode & Worship Journal.
 */
export function getRamadanNightDateKey(nightNumber: number, nowDate: Date = new Date()): string {
  const clampedNight = Math.max(1, Math.min(30, Math.trunc(nightNumber)));
  const offset = getStoredHijriOffset();
  const summary = computeRamadanWidgetSummary(nowDate, { hijriOffset: offset });
  const [y, m, d] = summary.ramadanStartDateIso.split('-').map(Number);
  const baseDate = y && m && d ? new Date(y, m - 1, d, 12, 0, 0, 0) : new Date(nowDate);
  baseDate.setHours(12, 0, 0, 0);
  baseDate.setDate(baseDate.getDate() + (clampedNight - 1));
  return formatDateKey(baseDate);
}

/**
 * Builds synchronized Night 1..30 Taraweeh status flags directly from `salah-tracker` (`worship-log.ts`).
 */
export function getSyncedTaraweehNightsStatus(nowDate: Date = new Date()): Record<number, boolean> {
  const rawDays = getRawWorshipDays();
  const map: Record<number, boolean> = {};
  for (let n = 1; n <= 30; n++) {
    const key = getRamadanNightDateKey(n, nowDate);
    map[n] = Boolean(rawDays[key]?.taraweeh);
  }
  return map;
}

/**
 * Toggles or sets a Ramadan Taraweeh night directly inside the shared `worship-log.ts` store (`salah-tracker`).
 */
export function setSyncedTaraweehNightDone(
  nightNumber: number,
  completed: boolean,
  nowDate: Date = new Date()
): void {
  const key = getRamadanNightDateKey(nightNumber, nowDate);
  setTaraweehStatus(key, completed);
}

/**
 * Computes default target ending (Juz, Surah, Ayah) suggestion for a Taraweeh night
 * respecting 20 vs 8 Rak'at cadence and optional Short-Surah Split for Nights 29-30.
 */
export function getSuggestedNightStop(nightNumber: number, shortSplit29_30: boolean): {
  juz: number;
  surah: number;
  ayah: number;
} {
  const n = Math.max(1, Math.min(30, Math.trunc(nightNumber)));
  if (shortSplit29_30 && n === 29) {
    // Classic Huffaz split: Night 29 reaches ~Al-A'la / Al-Fajr (Surah 89)
    return { juz: 30, surah: 89, ayah: 30 };
  }
  if (shortSplit29_30 && n === 30) {
    return { juz: 30, surah: 114, ayah: 6 };
  }
  const jMeta = getCanonicalJuz(n);
  return {
    juz: jMeta.number,
    surah: jMeta.endSurahNumber,
    ayah: jMeta.endAyah,
  };
}

export function getAllSurahSummaries(): Array<{ number: number; englishName: string; name: string; numberOfAyahs: number }> {
  return getAllSurahs().map((s) => ({
    number: s.number,
    englishName: s.englishName,
    name: s.name,
    numberOfAyahs: s.numberOfAyahs,
  }));
}
