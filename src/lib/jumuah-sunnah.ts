import { computeFullPrayerSchedule } from '@/lib/prayer-times';
import { readAuthoritativeSavedLocation, getFallbackLocationByTimezone } from '@/lib/location-config';
import type { LanguageCode } from '@/lib/language-config';

export const JUMUAH_SUNNAH_STORAGE_KEY = 'siraj_jumuah_sunnah_v1';
export const JUMUAH_PREVIEW_SESSION_KEY = 'siraj_jumuah_preview_session';
export const JUMUAH_SUNNAH_CHANGED_EVENT = 'noor-jumuah-sunnah-changed';

export type JumuahPreviewMode = 'live' | 'fri-morning' | 'fri-after-asr';
export type JumuahWindowPhase =
  | 'hidden'
  | 'thursday-evening'
  | 'friday-pre-asr'
  | 'friday-after-asr';

export interface JumuahSunnahState {
  fridayDate: string;
  kahfDone: boolean;
  duroodDone: boolean;
  duroodCount: number;
  duroodToastShown: boolean;
}

interface JumuahPreviewSessionPayload {
  mode: Exclude<JumuahPreviewMode, 'live'>;
  state: JumuahSunnahState;
}

export interface JumuahWindowState {
  isActive: boolean;
  phase: JumuahWindowPhase;
  isKahfActive: boolean;
  isDuroodActive: boolean;
  isDuroodUpcoming: boolean;
  fridayDate: string;
  fajrTimeMs: number | null;
  asrTimeMs: number | null;
  maghribTimeMs: number | null;
  nextTransitionAtMs: number | null;
  isPreview: boolean;
  previewMode: JumuahPreviewMode;
}

export interface PrayerBoundaryPair {
  fajr: Date | null;
  asr: Date | null;
  maghrib: Date | null;
}

export interface PrayerLikeItem {
  name?: string;
  time?: string;
  timestamp?: number;
  rawTime?: Date | string;
}

/**
 * Callback invoked whenever real (non-preview) Jumu'ah state changes so the
 * reminder scheduler can cancel/re-arm without introducing a circular module dependency.
 */
type JumuahSyncListener = (state: JumuahSunnahState) => void;
const syncListeners = new Set<JumuahSyncListener>();

export function registerJumuahSyncListener(listener: JumuahSyncListener): () => void {
  syncListeners.add(listener);
  return () => {
    syncListeners.delete(listener);
  };
}

function notifyRealStateSync(state: JumuahSunnahState): void {
  syncListeners.forEach((listener) => {
    try {
      listener(state);
    } catch (err) {
      if (import.meta.env.DEV) {
        console.warn('[JumuahSunnah] sync listener error:', err);
      }
    }
  });
}

export function formatLocalYyyyMmDd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns the YYYY-MM-DD key for the Friday tied to `now`:
 * - On Thursday, maps to tomorrow's Friday YYYY-MM-DD (so Thursday post-Maghrib
 *   progress stays attached to the same Friday after midnight).
 * - On Friday, maps to today's YYYY-MM-DD.
 * - On other days, maps to the upcoming Friday.
 */
export function getUpcomingOrCurrentFridayDate(now: Date = new Date()): string {
  const day = now.getDay();
  const deltaDays = day === 5 ? 0 : (5 - day + 7) % 7;
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + deltaDays, 12, 0, 0);
  return formatLocalYyyyMmDd(target);
}

export function getNextFridayDateAfter(fridayDateStr: string): string {
  const parts = fridayDateStr.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return getUpcomingOrCurrentFridayDate(new Date(Date.now() + 7 * 86400000));
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2] + 7, 12, 0, 0);
  return formatLocalYyyyMmDd(d);
}

function parseClockTimeOnDate(baseDate: Date, raw: PrayerLikeItem | undefined): Date | null {
  if (!raw) return null;
  const targetYmd = formatLocalYyyyMmDd(baseDate);

  if (typeof raw.timestamp === 'number' && Number.isFinite(raw.timestamp) && raw.timestamp > 0) {
    const dt = new Date(raw.timestamp);
    if (!Number.isNaN(dt.getTime()) && formatLocalYyyyMmDd(dt) === targetYmd) {
      return dt;
    }
  }

  if (raw.rawTime) {
    const dt = raw.rawTime instanceof Date ? raw.rawTime : new Date(raw.rawTime);
    if (!Number.isNaN(dt.getTime()) && formatLocalYyyyMmDd(dt) === targetYmd) {
      return dt;
    }
  }

  if (typeof raw.time === 'string') {
    const trimmed = raw.time.trim();
    const match = trimmed.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
    if (match) {
      let hours = parseInt(match[1], 10);
      const mins = parseInt(match[2], 10);
      const meridiem = match[3]?.toUpperCase();
      if (meridiem === 'PM' && hours < 12) hours += 12;
      if (meridiem === 'AM' && hours === 12) hours = 0;
      if (hours >= 0 && hours <= 23 && mins >= 0 && mins <= 59) {
        return new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), hours, mins, 0, 0);
      }
    }
  }

  return null;
}

function extractBoundariesFromList(
  targetDate: Date,
  items: PrayerLikeItem[] | null | undefined
): PrayerBoundaryPair | null {
  if (!Array.isArray(items) || items.length === 0) return null;
  const findByName = (names: string[]) =>
    items.find((p) => names.includes((p?.name || '').trim().toLowerCase()));

  const fajr = parseClockTimeOnDate(targetDate, findByName(['fajr', 'subuh']));
  const asr = parseClockTimeOnDate(targetDate, findByName(['asr']));
  const maghrib = parseClockTimeOnDate(targetDate, findByName(['maghrib']));

  if (!asr || !maghrib) return null;
  return { fajr, asr, maghrib };
}

function readCachedPrayerListForDate(targetDate: Date): PrayerLikeItem[] | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem('cached_prayer_times');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { date?: string; prayers?: PrayerLikeItem[] };
    if (!parsed || !Array.isArray(parsed.prayers)) return null;
    if (parsed.date && parsed.date !== targetDate.toDateString()) {
      return null;
    }
    return parsed.prayers;
  } catch {
    return null;
  }
}

export function resolveCoordinatesSync(): { latitude: number; longitude: number } {
  const saved = readAuthoritativeSavedLocation();
  if (saved) {
    return { latitude: saved.latitude, longitude: saved.longitude };
  }
  const tz =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      : 'UTC';
  const fallback = getFallbackLocationByTimezone(tz);
  return { latitude: fallback.lat, longitude: fallback.lon };
}

/**
 * Synchronously resolves Fajr, Asr, and Maghrib Date instances for `targetDate`
 * from (1) live provided Dashboard/SurahList prayers if matching `targetDate`,
 * (2) `cached_prayer_times` in `localStorage` if matching `targetDate`, or
 * (3) offline local Adhan astronomy + offsets (zero async I/O, zero CLS).
 */
export function resolveDayBoundariesSync(
  targetDate: Date,
  providedPrayers?: PrayerLikeItem[] | null
): PrayerBoundaryPair {
  const sameDay = formatLocalYyyyMmDd(targetDate) === formatLocalYyyyMmDd(new Date());
  if (sameDay && providedPrayers) {
    const fromProvided = extractBoundariesFromList(targetDate, providedPrayers);
    if (fromProvided) return fromProvided;
  }

  const cachedList = readCachedPrayerListForDate(targetDate);
  if (cachedList) {
    const fromCached = extractBoundariesFromList(targetDate, cachedList);
    if (fromCached) return fromCached;
  }

  try {
    const coords = resolveCoordinatesSync();
    const midday = new Date(
      targetDate.getFullYear(),
      targetDate.getMonth(),
      targetDate.getDate(),
      12,
      0,
      0,
      0
    );
    const schedule = computeFullPrayerSchedule(midday, coords.latitude, coords.longitude);
    const fajrItem = schedule.fardPrayers.find((p) => p.id === 'fajr');
    const asrItem = schedule.fardPrayers.find((p) => p.id === 'asr');
    const maghribItem = schedule.fardPrayers.find((p) => p.id === 'maghrib');
    return {
      fajr: fajrItem?.startTime ?? null,
      asr: asrItem?.startTime ?? null,
      maghrib: maghribItem?.startTime ?? null,
    };
  } catch {
    const fallbackFajr = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 5, 30, 0, 0);
    const fallbackAsr = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 15, 45, 0, 0);
    const fallbackMaghrib = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 18, 0, 0, 0);
    return { fajr: fallbackFajr, asr: fallbackAsr, maghrib: fallbackMaghrib };
  }
}

export function getJumuahPreviewMode(): JumuahPreviewMode {
  if (typeof sessionStorage === 'undefined') return 'live';
  try {
    const raw = sessionStorage.getItem(JUMUAH_PREVIEW_SESSION_KEY);
    if (!raw) return 'live';
    const parsed = JSON.parse(raw) as Partial<JumuahPreviewSessionPayload>;
    if (parsed?.mode === 'fri-morning' || parsed?.mode === 'fri-after-asr') {
      return parsed.mode;
    }
    return 'live';
  } catch {
    return 'live';
  }
}

export function createFreshJumuahState(fridayDate: string): JumuahSunnahState {
  return {
    fridayDate,
    kahfDone: false,
    duroodDone: false,
    duroodCount: 0,
    duroodToastShown: false,
  };
}

function sanitizeState(raw: unknown, fridayDate: string): JumuahSunnahState {
  if (!raw || typeof raw !== 'object') {
    return createFreshJumuahState(fridayDate);
  }
  const obj = raw as Partial<JumuahSunnahState>;
  if (obj.fridayDate !== fridayDate) {
    return createFreshJumuahState(fridayDate);
  }
  const count =
    typeof obj.duroodCount === 'number' && Number.isFinite(obj.duroodCount) && obj.duroodCount >= 0
      ? Math.floor(obj.duroodCount)
      : 0;
  return {
    fridayDate,
    kahfDone: Boolean(obj.kahfDone),
    duroodDone: Boolean(obj.duroodDone),
    duroodCount: count,
    duroodToastShown: Boolean(obj.duroodToastShown),
  };
}

function dispatchJumuahChanged(isPreview: boolean, mode: JumuahPreviewMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(JUMUAH_SUNNAH_CHANGED_EVENT, {
        detail: { isPreview, mode },
      })
    );
  } catch {
    // CustomEvent dispatch guard
  }
}

/**
 * Sets Owner Vault Jumu'ah preview mode strictly inside `sessionStorage`.
 * NEVER touches `localStorage` (`siraj_jumuah_sunnah_v1`) or native OS alarms.
 */
export function setJumuahPreviewMode(mode: JumuahPreviewMode): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    if (mode === 'live') {
      sessionStorage.removeItem(JUMUAH_PREVIEW_SESSION_KEY);
      dispatchJumuahChanged(false, 'live');
      return;
    }
    const activeFriday = getUpcomingOrCurrentFridayDate(new Date());
    let existingState: JumuahSunnahState | null = null;
    try {
      const prevRaw = sessionStorage.getItem(JUMUAH_PREVIEW_SESSION_KEY);
      if (prevRaw) {
        const prev = JSON.parse(prevRaw) as Partial<JumuahPreviewSessionPayload>;
        if (prev?.state) {
          existingState = sanitizeState(prev.state, activeFriday);
        }
      }
    } catch {
      existingState = null;
    }
    const payload: JumuahPreviewSessionPayload = {
      mode,
      state: existingState ?? createFreshJumuahState(activeFriday),
    };
    sessionStorage.setItem(JUMUAH_PREVIEW_SESSION_KEY, JSON.stringify(payload));
    dispatchJumuahChanged(true, mode);
  } catch {
    // sessionStorage unavailable
  }
}

/**
 * Unified single source of truth for Jumu'ah timing across Home (`PremiumDashboard`)
 * and Quran (`SurahList` + `sunnah-spotlight`):
 * - Surah Al-Kahf window: Thursday post-Maghrib through Friday Maghrib.
 * - 80x Durood active window: Friday Asr start through Friday Maghrib.
 */
export function getJumuahWindowState(
  now: Date = new Date(),
  providedPrayers?: PrayerLikeItem[] | null,
  options?: { ignorePreview?: boolean }
): JumuahWindowState {
  const previewMode = options?.ignorePreview ? 'live' : getJumuahPreviewMode();
  const activeFriday = getUpcomingOrCurrentFridayDate(now);

  if (previewMode === 'fri-morning') {
    const fridayBoundaries = resolveDayBoundariesSync(
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((5 - now.getDay() + 7) % 7), 12, 0, 0),
      now.getDay() === 5 ? providedPrayers : null
    );
    return {
      isActive: true,
      phase: 'friday-pre-asr',
      isKahfActive: true,
      isDuroodActive: false,
      isDuroodUpcoming: true,
      fridayDate: activeFriday,
      fajrTimeMs: fridayBoundaries.fajr?.getTime() ?? null,
      asrTimeMs: fridayBoundaries.asr?.getTime() ?? null,
      maghribTimeMs: fridayBoundaries.maghrib?.getTime() ?? null,
      nextTransitionAtMs: null,
      isPreview: true,
      previewMode,
    };
  }

  if (previewMode === 'fri-after-asr') {
    const fridayBoundaries = resolveDayBoundariesSync(
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((5 - now.getDay() + 7) % 7), 12, 0, 0),
      now.getDay() === 5 ? providedPrayers : null
    );
    return {
      isActive: true,
      phase: 'friday-after-asr',
      isKahfActive: true,
      isDuroodActive: true,
      isDuroodUpcoming: false,
      fridayDate: activeFriday,
      fajrTimeMs: fridayBoundaries.fajr?.getTime() ?? null,
      asrTimeMs: fridayBoundaries.asr?.getTime() ?? null,
      maghribTimeMs: fridayBoundaries.maghrib?.getTime() ?? null,
      nextTransitionAtMs: null,
      isPreview: true,
      previewMode,
    };
  }

  const nowMs = now.getTime();
  const day = now.getDay();

  // Thursday post-Maghrib -> belongs to Friday (`activeFriday`)
  if (day === 4) {
    const thursBounds = resolveDayBoundariesSync(now, providedPrayers);
    const thursMaghribMs = thursBounds.maghrib?.getTime() ?? null;

    if (thursMaghribMs !== null && nowMs >= thursMaghribMs) {
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12, 0, 0);
      const friBounds = resolveDayBoundariesSync(tomorrow, null);
      const nextMidnightMs = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1,
        0
      ).getTime();
      return {
        isActive: true,
        phase: 'thursday-evening',
        isKahfActive: true,
        isDuroodActive: false,
        isDuroodUpcoming: true,
        fridayDate: formatLocalYyyyMmDd(tomorrow),
        fajrTimeMs: friBounds.fajr?.getTime() ?? null,
        asrTimeMs: friBounds.asr?.getTime() ?? null,
        maghribTimeMs: friBounds.maghrib?.getTime() ?? null,
        nextTransitionAtMs: nextMidnightMs,
        isPreview: false,
        previewMode: 'live',
      };
    }

    return {
      isActive: false,
      phase: 'hidden',
      isKahfActive: false,
      isDuroodActive: false,
      isDuroodUpcoming: false,
      fridayDate: activeFriday,
      fajrTimeMs: thursBounds.fajr?.getTime() ?? null,
      asrTimeMs: thursBounds.asr?.getTime() ?? null,
      maghribTimeMs: thursMaghribMs,
      nextTransitionAtMs: thursMaghribMs,
      isPreview: false,
      previewMode: 'live',
    };
  }

  // Friday until Maghrib
  if (day === 5) {
    const friBounds = resolveDayBoundariesSync(now, providedPrayers);
    const fajrMs = friBounds.fajr?.getTime() ?? null;
    const asrMs = friBounds.asr?.getTime() ?? null;
    const maghribMs = friBounds.maghrib?.getTime() ?? null;
    const fridayDate = formatLocalYyyyMmDd(now);

    if (maghribMs !== null && nowMs >= maghribMs) {
      return {
        isActive: false,
        phase: 'hidden',
        isKahfActive: false,
        isDuroodActive: false,
        isDuroodUpcoming: false,
        fridayDate,
        fajrTimeMs: fajrMs,
        asrTimeMs: asrMs,
        maghribTimeMs: maghribMs,
        nextTransitionAtMs: null,
        isPreview: false,
        previewMode: 'live',
      };
    }

    if (asrMs !== null && nowMs >= asrMs) {
      return {
        isActive: true,
        phase: 'friday-after-asr',
        isKahfActive: true,
        isDuroodActive: true,
        isDuroodUpcoming: false,
        fridayDate,
        fajrTimeMs: fajrMs,
        asrTimeMs: asrMs,
        maghribTimeMs: maghribMs,
        nextTransitionAtMs: maghribMs,
        isPreview: false,
        previewMode: 'live',
      };
    }

    return {
      isActive: true,
      phase: 'friday-pre-asr',
      isKahfActive: true,
      isDuroodActive: false,
      isDuroodUpcoming: true,
      fridayDate,
      fajrTimeMs: fajrMs,
      asrTimeMs: asrMs,
      maghribTimeMs: maghribMs,
      nextTransitionAtMs: asrMs ?? maghribMs,
      isPreview: false,
      previewMode: 'live',
    };
  }

  return {
    isActive: false,
    phase: 'hidden',
    isKahfActive: false,
    isDuroodActive: false,
    isDuroodUpcoming: false,
    fridayDate: activeFriday,
    fajrTimeMs: null,
    asrTimeMs: null,
    maghribTimeMs: null,
    nextTransitionAtMs: null,
    isPreview: false,
    previewMode: 'live',
  };
}

export function isWithinJumuahKahfWindow(
  now: Date = new Date(),
  providedPrayers?: PrayerLikeItem[] | null,
  options?: { ignorePreview?: boolean }
): boolean {
  return getJumuahWindowState(now, providedPrayers, options).isKahfActive;
}

export function loadRealJumuahState(fridayDate: string): JumuahSunnahState {
  if (typeof localStorage === 'undefined') return createFreshJumuahState(fridayDate);
  try {
    const raw = localStorage.getItem(JUMUAH_SUNNAH_STORAGE_KEY);
    if (!raw) return createFreshJumuahState(fridayDate);
    return sanitizeState(JSON.parse(raw), fridayDate);
  } catch {
    return createFreshJumuahState(fridayDate);
  }
}

export function loadJumuahSunnahState(
  fridayDate: string,
  options?: { ignorePreview?: boolean }
): JumuahSunnahState {
  const previewMode = options?.ignorePreview ? 'live' : getJumuahPreviewMode();
  if (previewMode !== 'live' && typeof sessionStorage !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(JUMUAH_PREVIEW_SESSION_KEY);
      if (!raw) return createFreshJumuahState(fridayDate);
      const parsed = JSON.parse(raw) as Partial<JumuahPreviewSessionPayload>;
      return sanitizeState(parsed?.state, fridayDate);
    } catch {
      return createFreshJumuahState(fridayDate);
    }
  }
  return loadRealJumuahState(fridayDate);
}

/**
 * If a previous Friday's record sits in `localStorage` and a new Friday has arrived,
 * eagerly overwrite `siraj_jumuah_sunnah_v1` with a clean zeroed state for `fridayDate`.
 * Never runs while Preview mode is active.
 */
export function reconcileStaleJumuahStorage(fridayDate: string): void {
  if (getJumuahPreviewMode() !== 'live') return;
  if (typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(JUMUAH_SUNNAH_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<JumuahSunnahState>;
    if (!parsed || parsed.fridayDate !== fridayDate) {
      const fresh = createFreshJumuahState(fridayDate);
      localStorage.setItem(JUMUAH_SUNNAH_STORAGE_KEY, JSON.stringify(fresh));
      dispatchJumuahChanged(false, 'live');
      notifyRealStateSync(fresh);
    }
  } catch {
    // Ignore storage error
  }
}

function writeJumuahSunnahState(
  next: JumuahSunnahState,
  options?: { ignorePreview?: boolean }
): JumuahSunnahState {
  const previewMode = options?.ignorePreview ? 'live' : getJumuahPreviewMode();
  if (previewMode !== 'live' && typeof sessionStorage !== 'undefined') {
    try {
      const payload: JumuahPreviewSessionPayload = {
        mode: previewMode,
        state: next,
      };
      sessionStorage.setItem(JUMUAH_PREVIEW_SESSION_KEY, JSON.stringify(payload));
    } catch {
      // sessionStorage unavailable
    }
    dispatchJumuahChanged(true, previewMode);
    return next;
  }

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(JUMUAH_SUNNAH_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Quota guard
    }
  }
  dispatchJumuahChanged(false, 'live');
  notifyRealStateSync(next);
  return next;
}

export function setJumuahKahfDone(
  fridayDate: string,
  done: boolean,
  options?: { ignorePreview?: boolean }
): JumuahSunnahState {
  const current = loadJumuahSunnahState(fridayDate, options);
  return writeJumuahSunnahState({ ...current, fridayDate, kahfDone: done }, options);
}

export function toggleJumuahKahfDone(
  fridayDate: string,
  options?: { ignorePreview?: boolean }
): JumuahSunnahState {
  const current = loadJumuahSunnahState(fridayDate, options);
  return writeJumuahSunnahState({ ...current, fridayDate, kahfDone: !current.kahfDone }, options);
}

export function toggleJumuahDuroodDone(
  fridayDate: string,
  options?: { ignorePreview?: boolean }
): JumuahSunnahState {
  const current = loadJumuahSunnahState(fridayDate, options);
  // Manual untick intentionally preserves `duroodCount` and `duroodToastShown`
  return writeJumuahSunnahState({ ...current, fridayDate, duroodDone: !current.duroodDone }, options);
}

export interface JumuahDuroodIncrementResult {
  state: JumuahSunnahState;
  justCompletedGoal: boolean;
}

export function incrementJumuahDuroodCount(
  fridayDate: string,
  goal: number = 80,
  options?: { ignorePreview?: boolean }
): JumuahDuroodIncrementResult {
  const current = loadJumuahSunnahState(fridayDate, options);
  const prevCount = current.duroodCount;
  const nextCount = prevCount + 1;
  const justCompletedGoal =
    prevCount === goal - 1 && nextCount === goal && !current.duroodToastShown;

  const nextState: JumuahSunnahState = {
    ...current,
    fridayDate,
    duroodCount: nextCount,
    duroodDone: justCompletedGoal ? true : current.duroodDone,
    duroodToastShown: justCompletedGoal ? true : current.duroodToastShown,
  };

  writeJumuahSunnahState(nextState, options);
  return { state: nextState, justCompletedGoal };
}

export function resetJumuahDuroodCount(
  fridayDate: string,
  options?: { ignorePreview?: boolean }
): JumuahSunnahState {
  const current = loadJumuahSunnahState(fridayDate, options);
  return writeJumuahSunnahState(
    {
      ...current,
      fridayDate,
      duroodCount: 0,
      duroodDone: false,
      duroodToastShown: false,
    },
    options
  );
}

export function subscribeJumuahSunnah(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  const storageHandler = (e: StorageEvent) => {
    if (!e.key || e.key === JUMUAH_SUNNAH_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener(JUMUAH_SUNNAH_CHANGED_EVENT, handler);
  window.addEventListener('storage', storageHandler);
  return () => {
    window.removeEventListener(JUMUAH_SUNNAH_CHANGED_EVENT, handler);
    window.removeEventListener('storage', storageHandler);
  };
}

export interface JumuahSunnahCopy {
  title: string;
  subtitle: string;
  donePill: string;
  progressPill: string;
  previewBadge: string;
  kahfTitle: string;
  kahfMeta: string;
  readBtn: string;
  listenBtn: string;
  duroodTitle: string;
  duroodUpcoming: string;
  duroodActive: string;
  duroodCtaStart: string;
  duroodCtaContinue: string;
  duroodCtaDone: string;
  tasbeehPill: string;
  duroodCompleteToastTitle: string;
  duroodCompleteToastDesc: string;
  markKahfAria: string;
  markDuroodAria: string;
  reminderToggleTitle: string;
  reminderToggleDesc: string;
  previewCardTitle: string;
  previewCardDesc: string;
  previewLiveLabel: string;
  previewMorningLabel: string;
  previewAfterAsrLabel: string;
}

const COPY: Record<LanguageCode, JumuahSunnahCopy> = {
  en: {
    title: "Jumu'ah Sunnah",
    subtitle: "Blessed Friday Checklist",
    donePill: "{done}/2 Done",
    progressPill: "{done}/2",
    previewBadge: "Preview",
    kahfTitle: "Surah Al-Kahf",
    kahfMeta: "Jumu'ah Light · Until Maghrib",
    readBtn: "Read",
    listenBtn: "Listen",
    duroodTitle: "80x Durood Shareef",
    duroodUpcoming: "After Asr · 80x",
    duroodActive: "Active Now · After Asr",
    duroodCtaStart: "80x Tasbeeh",
    duroodCtaContinue: "{count}/80 · Continue",
    duroodCtaDone: "80/80 Done",
    tasbeehPill: "Jumu'ah After-Asr · 80x",
    duroodCompleteToastTitle: "MashaAllah! 80x Durood Shareef Completed",
    duroodCompleteToastDesc: "Marked done on your Jumu'ah Sunnah checklist.",
    markKahfAria: "Mark Surah Al-Kahf as completed",
    markDuroodAria: "Mark 80x Durood Shareef as completed",
    reminderToggleTitle: "Jumu'ah Sunnah Reminders",
    reminderToggleDesc: "Surah Al-Kahf morning + 80x Durood after Asr on Fridays",
    previewCardTitle: "Preview Jumu'ah Card",
    previewCardDesc: "Isolated preview on Home (session-only; zero saved data or OS alarm changes)",
    previewLiveLabel: "Live (Auto)",
    previewMorningLabel: "Fri Morning",
    previewAfterAsrLabel: "Fri After-Asr",
  },
  ur: {
    title: "جمعہ کی سنتیں",
    subtitle: "مبارک جمعہ کا معمول",
    donePill: "{done}/2 مکمل",
    progressPill: "{done}/2",
    previewBadge: "پیش نظارہ",
    kahfTitle: "سورۃ الکہف",
    kahfMeta: "جمعہ کا نور · مغرب تک",
    readBtn: "تلاوت",
    listenBtn: "سنیں",
    duroodTitle: "80x درود شریف",
    duroodUpcoming: "عصر کے بعد · 80x",
    duroodActive: "ابھی جاری · عصر کے بعد",
    duroodCtaStart: "80x تسبیح",
    duroodCtaContinue: "{count}/80 · جاری رکھیں",
    duroodCtaDone: "80/80 مکمل",
    tasbeehPill: "جمعہ عصر کے بعد · 80x",
    duroodCompleteToastTitle: "ماشاءاللہ! 80x درود شریف مکمل",
    duroodCompleteToastDesc: "آپ کی جمعہ کی سنت فہرست میں مکمل نشان زد کر دیا گیا۔",
    markKahfAria: "سورۃ الکہف مکمل نشان زد کریں",
    markDuroodAria: "80x درود شریف مکمل نشان زد کریں",
    reminderToggleTitle: "جمعہ کی سنت یاددہانی",
    reminderToggleDesc: "جمعہ کی صبح سورۃ الکہف اور عصر کے بعد 80x درود",
    previewCardTitle: "جمعہ کارڈ پیش نظارہ",
    previewCardDesc: "صرف سیشن پیش نظارہ — حقیقی ڈیٹا یا الارم میں کوئی تبدیلی نہیں",
    previewLiveLabel: "لائیو (خودکار)",
    previewMorningLabel: "جمعہ صبح",
    previewAfterAsrLabel: "جمعہ عصر کے بعد",
  },
  ar: {
    title: "سنن الجمعة",
    subtitle: "قائمة يوم الجمعة المبارك",
    donePill: "{done}/2 مكتمل",
    progressPill: "{done}/2",
    previewBadge: "معاينة",
    kahfTitle: "سورة الكهف",
    kahfMeta: "نور الجمعة · حتى المغرب",
    readBtn: "قراءة",
    listenBtn: "استماع",
    duroodTitle: "80× الصلاة على النبي",
    duroodUpcoming: "بعد العصر · 80x",
    duroodActive: "نشط الآن · بعد العصر",
    duroodCtaStart: "80x تسبيح",
    duroodCtaContinue: "{count}/80 · متابعة",
    duroodCtaDone: "80/80 تم",
    tasbeehPill: "بعد عصر الجمعة · 80x",
    duroodCompleteToastTitle: "ما شاء الله! اكتملت 80 صلاة على النبي",
    duroodCompleteToastDesc: "تم التحديث في قائمة سنن الجمعة.",
    markKahfAria: "تحديد سورة الكهف كمكتملة",
    markDuroodAria: "تحديد 80 صلاة كمكتملة",
    reminderToggleTitle: "تذكيرات سنن الجمعة",
    reminderToggleDesc: "تذكير سورة الكهف صباحاً و80 صلاة بعد العصر",
    previewCardTitle: "معاينة بطاقة الجمعة",
    previewCardDesc: "معاينة معزولة في الجلسة فقط دون تغيير البيانات أو المنبهات",
    previewLiveLabel: "مباشر (تلقائي)",
    previewMorningLabel: "صباح الجمعة",
    previewAfterAsrLabel: "بعد عصر الجمعة",
  },
  bn: {
    title: "জুমু'আর সুন্নাহ",
    subtitle: "বরকতময় জুমু'আর আমল",
    donePill: "{done}/2 সম্পন্ন",
    progressPill: "{done}/2",
    previewBadge: "প্রিভিউ",
    kahfTitle: "সূরা আল-কাহফ",
    kahfMeta: "জুমু'আর নূর · মাগরিব পর্যন্ত",
    readBtn: "পড়ুন",
    listenBtn: "শুনুন",
    duroodTitle: "80x দরূদ শরীফ",
    duroodUpcoming: "আসরের পর · 80x",
    duroodActive: "এখন চলছে · আসরের পর",
    duroodCtaStart: "80x তাসবীহ",
    duroodCtaContinue: "{count}/80 · চালিয়ে যান",
    duroodCtaDone: "80/80 সম্পন্ন",
    tasbeehPill: "জুমু'আ আসরের পর · 80x",
    duroodCompleteToastTitle: "মাশাআল্লাহ! 80x দরূদ শরীফ সম্পন্ন",
    duroodCompleteToastDesc: "জুমু'আর সুন্নাহ তালিকায় যুক্ত হয়েছে।",
    markKahfAria: "সূরা আল-কাহফ সম্পন্ন হিসেবে চিহ্নিত করুন",
    markDuroodAria: "80x দরূদ সম্পন্ন হিসেবে চিহ্নিত করুন",
    reminderToggleTitle: "জুমু'আর সুন্নাহ অনুস্মারক",
    reminderToggleDesc: "শুক্রবার সকালে সূরা কাহফ ও আসরের পর 80x দরূদ",
    previewCardTitle: "জুমু'আ কার্ড প্রিভিউ",
    previewCardDesc: "সেশন-ভিত্তিক প্রিভিউ; কোনো ডেটা বা অ্যালার্ম পরিবর্তন হবে না",
    previewLiveLabel: "লাইভ (স্বয়ংক্রিয়)",
    previewMorningLabel: "শুক্রবার সকাল",
    previewAfterAsrLabel: "আসরের পর",
  },
  ru: {
    title: "Сунны Джумуа",
    subtitle: "Благословенная пятница",
    donePill: "{done}/2 готово",
    progressPill: "{done}/2",
    previewBadge: "Предпросмотр",
    kahfTitle: "Сура Аль-Кахф",
    kahfMeta: "Свет пятницы · до Магриба",
    readBtn: "Читать",
    listenBtn: "Слушать",
    duroodTitle: "80× Салават",
    duroodUpcoming: "После Асра · 80x",
    duroodActive: "Сейчас · после Асра",
    duroodCtaStart: "80x Тасбих",
    duroodCtaContinue: "{count}/80 · Далее",
    duroodCtaDone: "80/80 готово",
    tasbeehPill: "Джумуа после Асра · 80x",
    duroodCompleteToastTitle: "МашаАллах! 80× Салават завершён",
    duroodCompleteToastDesc: "Отмечено в вашем списке сунн Джумуа.",
    markKahfAria: "Отметить суру Аль-Кахф выполненной",
    markDuroodAria: "Отметить 80× салават выполненным",
    reminderToggleTitle: "Напоминания сунн Джумуа",
    reminderToggleDesc: "Сура Аль-Кахф утром и 80× салават после Асра в пятницу",
    previewCardTitle: "Предпросмотр Джумуа",
    previewCardDesc: "Изолировано в сессии без изменения данных и будильников",
    previewLiveLabel: "Авто",
    previewMorningLabel: "Утро Пт",
    previewAfterAsrLabel: "После Асра Пт",
  },
  fr: {
    title: "Sounnah du Jumu'ah",
    subtitle: "Liste du vendredi béni",
    donePill: "{done}/2 fait",
    progressPill: "{done}/2",
    previewBadge: "Aperçu",
    kahfTitle: "Sourate Al-Kahf",
    kahfMeta: "Lumière du vendredi · jusqu'au Maghrib",
    readBtn: "Lire",
    listenBtn: "Écouter",
    duroodTitle: "80× Salawat",
    duroodUpcoming: "Après Asr · 80x",
    duroodActive: "Actif · Après Asr",
    duroodCtaStart: "80x Tasbih",
    duroodCtaContinue: "{count}/80 · Continuer",
    duroodCtaDone: "80/80 fait",
    tasbeehPill: "Jumu'ah après Asr · 80x",
    duroodCompleteToastTitle: "MashaAllah ! 80× Salawat accomplis",
    duroodCompleteToastDesc: "Validé dans votre liste du Jumu'ah.",
    markKahfAria: "Marquer Sourate Al-Kahf comme terminée",
    markDuroodAria: "Marquer 80× Salawat comme terminé",
    reminderToggleTitle: "Rappels Sounnah du Jumu'ah",
    reminderToggleDesc: "Sourate Al-Kahf le matin + 80× Salawat après Asr",
    previewCardTitle: "Aperçu carte Jumu'ah",
    previewCardDesc: "Session uniquement — aucune donnée ou alarme modifiée",
    previewLiveLabel: "Auto (Direct)",
    previewMorningLabel: "Ven. Matin",
    previewAfterAsrLabel: "Ven. Après-Asr",
  },
};

export function getJumuahSunnahCopy(lang: LanguageCode | string): JumuahSunnahCopy {
  return COPY[lang as LanguageCode] || COPY.en;
}
