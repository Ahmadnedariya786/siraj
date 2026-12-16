import { Capacitor } from '@capacitor/core';
import { nativeAdhan } from '@/lib/native-adhan';
import {
  formatLocalYyyyMmDd,
  getNextFridayDateAfter,
  getUpcomingOrCurrentFridayDate,
  loadRealJumuahState,
  registerJumuahSyncListener,
  resolveDayBoundariesSync,
} from '@/lib/jumuah-sunnah';
import type { LanguageCode } from '@/lib/language-config';

export const JUMUAH_REMINDERS_ENABLED_KEY = 'siraj_jumuah_reminders_enabled_v1';
export const JUMUAH_REMINDERS_CHANGED_EVENT = 'noor-jumuah-reminders-changed';
export const JUMUAH_KAHF_REMINDER_ID = 5101;
export const JUMUAH_DUROOD_REMINDER_ID = 5201;

const PRAYER_NOTIFICATIONS_ENABLED_KEY = 'prayer-notifications-enabled';
const LANGUAGE_STORAGE_KEY = 'app-language';
const WEB_NOTIFIED_SESSION_KEY = 'siraj_jumuah_web_notified_v1';

interface ReminderLocaleCopy {
  kahfTitle: string;
  kahfBody: string;
  duroodTitle: string;
  duroodBody: string;
  subtext: string;
}

const REMINDER_COPY: Record<LanguageCode, ReminderLocaleCopy> = {
  en: {
    kahfTitle: "Jumu'ah Mubarak · Surah Al-Kahf",
    kahfBody: 'Illuminate your Friday — tap to read or listen to Surah Al-Kahf.',
    duroodTitle: "Friday After-Asr · 80x Durood Shareef",
    duroodBody: 'The blessed Jumu\'ah Asr-to-Maghrib window has begun — tap for your 80x Tasbeeh.',
    subtext: "Siraj Jumu'ah Sunnah",
  },
  ur: {
    kahfTitle: 'جمعہ مبارک · سورۃ الکہف',
    kahfBody: 'اپنے جمعہ کو منور کریں — سورۃ الکہف کی تلاوت یا سماعت کے لیے ٹیپ کریں۔',
    duroodTitle: 'جمعہ عصر کے بعد · 80x درود شریف',
    duroodBody: 'جمعہ کی بابرکت گھڑی شروع ہو گئی — 80x تسبیح کے لیے ٹیپ کریں۔',
    subtext: 'سراج جمعہ سنت',
  },
  ar: {
    kahfTitle: 'جمعة مباركة · سورة الكهف',
    kahfBody: 'نور ما بين الجمعتين — اضغط لقراءة سورة الكهف أو الاستماع إليها.',
    duroodTitle: 'بعد عصر الجمعة · 80× الصلاة على النبي',
    duroodBody: 'دخلت ساعة الإجابة بعد عصر الجمعة — اضغط لتسبيح 80 مرة.',
    subtext: 'سنن الجمعة · سراج',
  },
  bn: {
    kahfTitle: "জুমু'আ মুবারক · সূরা আল-কাহফ",
    kahfBody: 'আপনার জুমুআ আলোকিত করুন — সূরা আল-কাহফ তিলাওয়াত বা শুনতে ট্যাপ করুন।',
    duroodTitle: "জুমু'আ আসরের পর · 80x দরূদ শরীফ",
    duroodBody: 'বরকতময় আসর-মাগরিব সময় শুরু হয়েছে — 80x তাসবীহের জন্য ট্যাপ করুন।',
    subtext: "সিরাজ জুমু'আ সুন্নাহ",
  },
  ru: {
    kahfTitle: 'Джумуа Мубарак · Сура Аль-Кахф',
    kahfBody: 'Осветите свою пятницу — нажмите, чтобы читать или слушать суру Аль-Кахф.',
    duroodTitle: 'Пятница после Асра · 80× Салават',
    duroodBody: 'Наступило благословенное время после Асра — нажмите для 80× тасбиха.',
    subtext: 'Сирадж · Сунна Джумуа',
  },
  fr: {
    kahfTitle: "Jumu'ah Moubarak · Sourate Al-Kahf",
    kahfBody: 'Illuminez votre vendredi — appuyez pour lire ou écouter Sourate Al-Kahf.',
    duroodTitle: "Vendredi après Asr · 80× Salawat",
    duroodBody: "La fenêtre bénie d'après Asr a commencé — appuyez pour votre Tasbih 80×.",
    subtext: "Siraj Sounnah du Jumu'ah",
  },
};

function getActiveLanguageCode(): LanguageCode {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved && saved in REMINDER_COPY) return saved as LanguageCode;
  } catch {
    // Fallback
  }
  return 'en';
}

export function isMasterPrayerNotificationsEnabled(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(PRAYER_NOTIFICATIONS_ENABLED_KEY) !== 'false';
  } catch {
    return false;
  }
}

export function areJumuahRemindersEnabled(): boolean {
  if (typeof localStorage === 'undefined') return true;
  try {
    return localStorage.getItem(JUMUAH_REMINDERS_ENABLED_KEY) !== 'false';
  } catch {
    return true;
  }
}

export async function setJumuahRemindersEnabled(enabled: boolean): Promise<void> {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(JUMUAH_REMINDERS_ENABLED_KEY, enabled ? 'true' : 'false');
    } catch {
      // Storage quota fallback
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(JUMUAH_REMINDERS_CHANGED_EVENT, { detail: { enabled } })
    );
  }
  await syncJumuahReminders('preference-toggle');
}

function parseYmdToNoon(ymd: string): Date {
  const parts = ymd.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return new Date();
  }
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
}

export interface FridayReminderSchedule {
  fridayYmd: string;
  kahfTriggerMs: number;
  duroodTriggerMs: number;
  maghribMs: number | null;
}

export function computeFridayScheduleForDateSync(fridayYmd: string): FridayReminderSchedule {
  const midday = parseYmdToNoon(fridayYmd);
  const bounds = resolveDayBoundariesSync(midday, null);

  // Surah Al-Kahf: Friday morning (1 hour after Fajr, or 08:30 AM fallback)
  const kahfTriggerMs = bounds.fajr
    ? bounds.fajr.getTime() + 60 * 60000
    : new Date(midday.getFullYear(), midday.getMonth(), midday.getDate(), 8, 30, 0, 0).getTime();

  // 80x Durood: Friday Asr + 10 minutes (clamped before Maghrib if Maghrib is known)
  let duroodTriggerMs = bounds.asr
    ? bounds.asr.getTime() + 10 * 60000
    : new Date(midday.getFullYear(), midday.getMonth(), midday.getDate(), 16, 0, 0, 0).getTime();

  const maghribMs = bounds.maghrib ? bounds.maghrib.getTime() : null;
  if (maghribMs !== null && duroodTriggerMs >= maghribMs - 60000) {
    duroodTriggerMs = Math.max(
      bounds.asr ? bounds.asr.getTime() : duroodTriggerMs,
      maghribMs - 5 * 60000
    );
  }

  return {
    fridayYmd,
    kahfTriggerMs,
    duroodTriggerMs,
    maghribMs,
  };
}

let webForegroundTimer: number | null = null;
let initialized = false;
let unsubJumuahSync: (() => void) | null = null;

function readWebShownMap(): Record<string, boolean> {
  if (typeof sessionStorage === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem(WEB_NOTIFIED_SESSION_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function markWebShown(key: string): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    const current = readWebShownMap();
    current[key] = true;
    sessionStorage.setItem(WEB_NOTIFIED_SESSION_KEY, JSON.stringify(current));
  } catch {
    // Ignore sessionStorage failure
  }
}

function maybeFireForegroundWebNotifications(now: Date = new Date()): void {
  if (Capacitor.isNativePlatform()) return;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (document.visibilityState !== 'visible') return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  if (!isMasterPrayerNotificationsEnabled() || !areJumuahRemindersEnabled()) return;
  if (now.getDay() !== 5) return;

  const todayFridayYmd = formatLocalYyyyMmDd(now);
  const sched = computeFridayScheduleForDateSync(todayFridayYmd);
  const state = loadRealJumuahState(todayFridayYmd);
  const nowMs = now.getTime();
  const maghribCutoff = sched.maghribMs ?? Infinity;
  const copy = REMINDER_COPY[getActiveLanguageCode()] || REMINDER_COPY.en;
  const shown = readWebShownMap();

  const fireBrowserNotification = (
    dedupeKey: string,
    title: string,
    body: string,
    tag: string,
    route: string
  ) => {
    if (shown[dedupeKey]) return;
    markWebShown(dedupeKey);
    try {
      const notif = new Notification(title, {
        body,
        icon: '/favicon.ico',
        tag,
      });
      notif.onclick = () => {
        try {
          window.focus();
          window.history.pushState({}, '', route);
          window.dispatchEvent(new PopStateEvent('popstate'));
        } catch {
          // Focus/route guard
        }
      };
    } catch {
      // Foreground browser Notification API not permitted in headless/restricted context
    }
  };

  if (
    !state.kahfDone &&
    nowMs >= sched.kahfTriggerMs &&
    nowMs < maghribCutoff
  ) {
    fireBrowserNotification(
      `kahf:${todayFridayYmd}`,
      copy.kahfTitle,
      copy.kahfBody,
      `siraj-jumuah-kahf-${todayFridayYmd}`,
      '/quran/18'
    );
  }

  if (
    !state.duroodDone &&
    nowMs >= sched.duroodTriggerMs &&
    nowMs < maghribCutoff
  ) {
    fireBrowserNotification(
      `durood:${todayFridayYmd}`,
      copy.duroodTitle,
      copy.duroodBody,
      `siraj-jumuah-durood-${todayFridayYmd}`,
      '/tasbih?dhikr=salawat&goal=80&source=jumuah'
    );
  }
}

function refreshWebForegroundTimer(): void {
  if (Capacitor.isNativePlatform() || typeof window === 'undefined') return;
  if (webForegroundTimer !== null) {
    window.clearInterval(webForegroundTimer);
    webForegroundTimer = null;
  }
  if (!isMasterPrayerNotificationsEnabled() || !areJumuahRemindersEnabled()) {
    return;
  }
  // Only check lightly every 60s on foreground visible Web tabs
  webForegroundTimer = window.setInterval(() => {
    maybeFireForegroundWebNotifications();
  }, 60_000);
}

/**
 * Synchronizes Jumu'ah Friday reminders with real completion state (`siraj_jumuah_sunnah_v1`).
 * Never reads or writes Owner Vault preview state.
 * - On Native Android: stores active Friday completion state + this/next Friday triggers in
 *   `siraj_jumuah_prefs` SharedPreferences and arms/cancels AlarmManager IDs 5101 & 5201 cleanly.
 * - On Web: refreshes lightweight foreground-only notification timer when permitted.
 */
export async function syncJumuahReminders(_reason: string = 'manual'): Promise<void> {
  const enabled = isMasterPrayerNotificationsEnabled() && areJumuahRemindersEnabled();
  const now = new Date();
  const thisFridayYmd = getUpcomingOrCurrentFridayDate(now);
  const nextFridayYmd = getNextFridayDateAfter(thisFridayYmd);
  const realState = loadRealJumuahState(thisFridayYmd);

  const thisSched = computeFridayScheduleForDateSync(thisFridayYmd);
  const nextSched = computeFridayScheduleForDateSync(nextFridayYmd);
  const copy = REMINDER_COPY[getActiveLanguageCode()] || REMINDER_COPY.en;

  if (Capacitor.isNativePlatform()) {
    await nativeAdhan.syncJumuahReminders({
      enabled,
      fridayDate: realState.fridayDate,
      kahfDone: realState.kahfDone,
      duroodDone: realState.duroodDone,
      kahfThisMs: thisSched.kahfTriggerMs,
      kahfNextMs: nextSched.kahfTriggerMs,
      duroodThisMs: thisSched.duroodTriggerMs,
      duroodNextMs: nextSched.duroodTriggerMs,
      thisFridayYmd,
      nextFridayYmd,
      kahfTitle: copy.kahfTitle,
      kahfBody: copy.kahfBody,
      duroodTitle: copy.duroodTitle,
      duroodBody: copy.duroodBody,
      subtext: copy.subtext,
    });
    return;
  }

  refreshWebForegroundTimer();
}

export function initJumuahReminders(): void {
  if (initialized) return;
  initialized = true;

  unsubJumuahSync = registerJumuahSyncListener(() => {
    void syncJumuahReminders('jumuah-state-changed');
  });

  if (typeof window !== 'undefined') {
    const onEnvChange = () => {
      void syncJumuahReminders('schedule-env-changed');
    };
    window.addEventListener('prayer-minute-offsets-changed', onEnvChange);
    window.addEventListener('prayer-times-updated', onEnvChange);
    window.addEventListener('locationChanged', onEnvChange);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        void syncJumuahReminders('visibility-resume');
        maybeFireForegroundWebNotifications();
      }
    });
  }

  window.setTimeout(() => {
    void syncJumuahReminders('startup');
  }, 0);
}

export function teardownJumuahRemindersForTests(): void {
  if (webForegroundTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(webForegroundTimer);
    webForegroundTimer = null;
  }
  if (unsubJumuahSync) {
    unsubJumuahSync();
    unsubJumuahSync = null;
  }
  initialized = false;
}
