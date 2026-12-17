/**
 * Local Notifications Service
 * Handles prayer time reminders using Capacitor Local Notifications
 * FOSS-friendly - no proprietary wake lock libraries
 */

import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { AladhanAPI, type AladhanPrayerTime } from './aladhan-api';
import { platformCapabilities } from './platform-capabilities';
import { recordAlarmArmed } from '@/lib/boot-scheduler';
import { getAdhanUrlForPrayer, type PrayerName } from './adhan-preferences';
import { nativeAdhan, type NativeAdhanAlarm, type FardPrayerAlertMap } from './native-adhan';
import { adhanService, type AdhanConfig } from './adhan-service';
import { PRAYER_QUOTES } from './prayer-quotes';
import { getPrayerDisplayName } from './prayer-utils';
import { calculatePrayerTimes } from './prayer-calculator';
import { getPrayerHadith, stripTrailingHadithRef } from './prayer-hadith-i18n';
import { getFallbackLocationByTimezone } from './location-config';
import { getPrayerMinuteOffsets, applyOffsetsToTimings } from './prayer-offsets';
import { getMaghribIhtiyatMin } from './prayer-times';
import { getSelectedLogoEdition } from '@/components/NoorDynamicLogo';
import { getNotificationLargeIconName, getNotificationSmallIconName } from './logo-spec';

// Task 2: Use SW registration for more robust Web notifications (never on Native Android APK)
let swRegistration: ServiceWorkerRegistration | null = null;
if ('serviceWorker' in navigator && !platformCapabilities.isNativeAndroid) {
  navigator.serviceWorker.ready.then(reg => {
    swRegistration = reg;
  }).catch(() => {});
}

import { LOCATION_STORAGE_KEY, readAuthoritativeSavedLocation } from './location-config';
const PRAYER_NOTIFICATIONS_ENABLED_KEY = 'prayer-notifications-enabled';
const DAILY_NOTIFICATION_BASE_ID = 1000;
export type FardPrayerName = 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';

export function buildNativePrayerAlertsMap(
  masterEnabled: boolean,
  adhanConfig: Pick<AdhanConfig, 'fajrEnabled' | 'dhuhrEnabled' | 'asrEnabled' | 'maghribEnabled' | 'ishaEnabled'>
): FardPrayerAlertMap {
  if (!masterEnabled) {
    return { fajr: false, dhuhr: false, asr: false, maghrib: false, isha: false };
  }
  return {
    fajr: adhanConfig.fajrEnabled !== false,
    dhuhr: adhanConfig.dhuhrEnabled !== false,
    asr: adhanConfig.asrEnabled !== false,
    maghrib: adhanConfig.maghribEnabled !== false,
    isha: adhanConfig.ishaEnabled !== false,
  };
}

export function isFardPrayerAlertEnabledForName(
  prayerName: string,
  masterEnabled: boolean,
  adhanConfig: Pick<AdhanConfig, 'fajrEnabled' | 'dhuhrEnabled' | 'asrEnabled' | 'maghribEnabled' | 'ishaEnabled'>
): boolean {
  const map = buildNativePrayerAlertsMap(masterEnabled, adhanConfig);
  const lower = String(prayerName || '').trim().toLowerCase();
  if (lower.startsWith('fajr')) return map.fajr;
  if (lower.startsWith('dhuhr') || lower.startsWith('zuhr') || lower.startsWith('jumu') || lower.startsWith('juma')) {
    return map.dhuhr;
  }
  if (lower.startsWith('asr')) return map.asr;
  if (lower.startsWith('maghrib')) return map.maghrib;
  if (lower.startsWith('isha')) return map.isha;
  return masterEnabled;
}
const PRAYER_ALARM_ENABLED_KEY = 'prayer-alarm-enabled';
const LAST_SCHEDULE_SIGNATURE_KEY = 'last-prayer-notification-signature';
const SCHEDULE_WINDOW_DAYS = 7; // 7-day rolling schedule for BootReceiver & self-chaining recovery
export const MIN_FUTURE_PRAYER_GUARD_MS = 15_000; // Strict > now + 15s guard (no past/retroactive fires)

if (localStorage.getItem(PRAYER_NOTIFICATIONS_ENABLED_KEY) === null) {
  localStorage.setItem(PRAYER_NOTIFICATIONS_ENABLED_KEY, 'true');
}

type NativeNotificationData = Record<string, unknown> & {
  url?: string;
  tag?: string;
};

type ServiceWorkerPrayerTimings = Record<string, { time: string }>;

const PRAYER_NAMES = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;

export const PRAYER_ARABIC_CALLIGRAPHY: Record<string, string> = {
  Fajr: 'صلاة الفجر',
  Sunrise: 'صلاة الشروق',
  Dhuhr: 'صلاة الظهر',
  Jummah: 'صلاة الجمعة',
  Asr: 'صلاة العصر',
  Maghrib: 'صلاة المغرب',
  Isha: 'صلاة العشاء',
};

export const PRAYER_RAKAH_BREAKDOWN: Record<string, string> = {
  Fajr: '2 Sunnah • 2 Fard — Tap to log prayer & read adhkar',
  Sunrise: 'Ishraq / Duha remembrance',
  Dhuhr: '4 Sunnah • 4 Fard • 2 Sunnah — Time for Dhuhr remembrance',
  Jummah: '4 Sunnah • 2 Fard • 4 Sunnah — Friday Jummah Mubarak',
  Asr: '4 Sunnah • 4 Fard — Guard the middle prayer',
  Maghrib: '3 Fard • 2 Sunnah — Blessed evening prayer',
  Isha: '4 Fard • 2 Sunnah • 3 Witr — Night peace & Surah Al-Mulk',
};

export function format12HourTime(timeStr: string): string {
  if (!timeStr) return '';
  const match = timeStr.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return timeStr;
  let hours = parseInt(match[1], 10);
  const minutes = match[2];
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  const hoursStr = hours.toString().padStart(2, '0');
  return `${hoursStr}:${minutes} ${ampm}`;
}

export const getPrayerNotificationMessage = (prayerName: string, prayerTime: string, date?: Date): { title: string; body: string } => {
  const displayName = getPrayerDisplayName(prayerName, date);
  const arabic = PRAYER_ARABIC_CALLIGRAPHY[displayName] || PRAYER_ARABIC_CALLIGRAPHY[prayerName] || 'الصلاة';
  const time12h = format12HourTime(prayerTime);
  const rakah = PRAYER_RAKAH_BREAKDOWN[displayName] || PRAYER_RAKAH_BREAKDOWN[prayerName] || 'Obligatory Prayer';
  const quotes = PRAYER_QUOTES[displayName] || PRAYER_QUOTES[prayerName] || PRAYER_QUOTES['Default'];
  const randomQuote = quotes[Math.floor(Math.random() * quotes.length)];

  const timeFormatted = time12h ? ` (${time12h})` : (prayerTime ? ` (${prayerTime})` : '');
  const title = `🕌 ${displayName} • ${arabic}${timeFormatted}`;
  const body = `✨ Hayya 'ala-s-Salah • Hayya 'ala-l-Falah\n📿 ${rakah}\n${randomQuote}`;

  return { title, body };
};

export interface PrayerTime {
  name: string;
  time: string;
  date: Date;
}

export interface ScheduledNotification {
  id: number;
  title: string;
  body: string;
  scheduleTime: Date;
  prayerName: string;
}

export class LocalNotificationManager {
  private isInitialized: boolean = false;
  private static hasStarted: boolean = false; // Global flag to prevent multiple starts
  private scheduledNotifications: Map<number, ScheduledNotification> = new Map();
  private scheduleMutex: Promise<void> = Promise.resolve();

  constructor() {
    // Check if LocalNotifications plugin is available
    if (!LocalNotifications) {
      console.warn('LocalNotifications plugin not available');
      return;
    }
  }

  /**
   * Serialized mutex around all native/local alarm scheduling & clearing operations.
   * Guarantees concurrent startup, resume, city-change, and settings events NEVER
   * cancel alarms scheduled by a parallel call.
   */
  private runSerializedSchedule(task: () => Promise<void>): Promise<void> {
    const next = this.scheduleMutex.then(task, task);
    this.scheduleMutex = next.catch(() => {
      // Keep mutex chain alive after a handled error
    });
    return next;
  }

  async checkPermissions(): Promise<boolean> {
    try {
      if (platformCapabilities.isNativeAndroid) {
        const permission = await LocalNotifications.checkPermissions();
        return permission.display === 'granted' || permission.display === 'prompt' || permission.display === 'prompt-with-rationale';
      }
      return true;
    } catch (error) {
      console.error('Failed to check notification permissions:', error);
      return false;
    }
  }

  /**
   * Request notification permissions (call this only when user toggles switch)
   */
  async requestPermissions(): Promise<boolean> {
    try {
      // Step 1: On Android native, check if SCHEDULE_EXACT_ALARM is granted.
      // If NOT, immediately redirect user to system "Alarms & reminders" settings.
      if (platformCapabilities.isNativeAndroid) {
        const canSchedule = await nativeAdhan.canScheduleExactAlarms();
        if (!canSchedule) {
          await nativeAdhan.ensureExactAlarmPermission(true);
          return false;
        }
      }

      if (platformCapabilities.isWeb) {
        if (typeof Notification === 'undefined') return false;
        if (Notification.permission === 'granted') {
          this.isInitialized = true;
          return true;
        }
        const webPerm = await Notification.requestPermission();
        if (webPerm !== 'granted') return false;
        this.isInitialized = true;
        return true;
      }

      // Step 2: Once exact alarms are granted, request notification permissions via standard dialog
      const permission = await LocalNotifications.requestPermissions();

      if (permission.display !== 'granted') {
        console.warn('Notification permission not granted');
        return false;
      }

      this.isInitialized = true;
      return true;
    } catch (error) {
      console.error('Failed to request notification permissions:', error);
      return false;
    }
  }

  /**
   * Start the notification service (only runs once per app load)
   */
  async start(): Promise<void> {
    // Prevent multiple starts
    if (LocalNotificationManager.hasStarted) {
      return;
    }

    LocalNotificationManager.hasStarted = true;
    await this.initialize();
  }

  /**
   * Ensure high-importance notification channel exists on Android 8.0+
   */
  async ensureHadithChannel(): Promise<string> {
    const channelId = 'siraj_prayers_v3';
    if (platformCapabilities.isNativeAndroid) {
      try {
        await LocalNotifications.createChannel({
          id: channelId,
          name: 'Siraj Prayer Notifications',
          description: 'Authentic prayer time alerts and daily Hadith guidance for all 5 prayers',
          importance: 5,
          visibility: 1,
          sound: 'default',
          vibration: true,
          lights: true,
          lightColor: '#D4AF37',
        });
      } catch (e) {
        console.warn('Could not create prayer hadith notification channel:', e);
      }
    }
    return channelId;
  }

  /**
   * Initialize the local notifications service (without requesting permissions)
   */
  async initialize(): Promise<boolean> {
    try {
      // Only check permissions, don't request them
      const hasPermission = await this.checkPermissions();

      if (!hasPermission) {
        return false;
      }

      await this.ensureHadithChannel();
      this.isInitialized = true;
      return true;
    } catch (error) {
      console.error('Failed to initialize local notifications:', error);
      return false;
    }
  }

  /**
   * Schedule prayer time notifications using Aladhan API + local offsets/method/madhab.
   * Serialized via scheduleMutex so concurrent events never clobber alarms.
   */
  getNativePrayerAlertsMap(): FardPrayerAlertMap {
    return buildNativePrayerAlertsMap(
      this.arePrayerNotificationsEnabled(),
      adhanService.getAdhanConfig()
    );
  }

  async schedulePrayerNotificationsFromAPI(): Promise<void> {
    return this.runSerializedSchedule(async () => {
      const masterEnabled = this.arePrayerNotificationsEnabled();
      const anyFardEnabled = this.hasAnyFardPrayerAlertEnabled();
      const prayerAlerts = this.getNativePrayerAlertsMap();

      if (!masterEnabled || !anyFardEnabled) {
        // Layer A/B: Purge ALL pending + native + rolling/legacy alarms BEFORE returning
        await this.clearPrayerNotificationsInternal(true, prayerAlerts, true);
        localStorage.removeItem(LAST_SCHEDULE_SIGNATURE_KEY);
        this.syncWithServiceWorker({});
        recordAlarmArmed(0, 'user-disabled');
        return;
      }

      if (platformCapabilities.isNativeAndroid) {
        await nativeAdhan.setPrayerAlerts(true, prayerAlerts);
      }

      const osAllowed = await this.areOsNotificationsAllowed();

      if (!this.isInitialized) {
        const initialized = await this.initialize();
        // On native Android, AlarmManager.setAlarmClock() must still arm alarms even if
        // POST_NOTIFICATIONS is granted later during onboarding.
        if (!initialized && !platformCapabilities.isNativeAndroid) {
          if (!osAllowed) {
            recordAlarmArmed(0, 'os-notifications-off');
          }
          return;
        }
      }

      try {
        let locationData = { latitude: 23.985, longitude: 72.482, source: 'default' };
        const savedLoc = readAuthoritativeSavedLocation();
        if (savedLoc) {
          locationData = {
            latitude: savedLoc.latitude,
            longitude: savedLoc.longitude,
            source: savedLoc.source || 'stored',
          };
        } else {
          const tz =
            typeof Intl !== 'undefined'
              ? Intl.DateTimeFormat().resolvedOptions().timeZone
              : 'Asia/Kolkata';
          const fallback = getFallbackLocationByTimezone(tz);
          locationData = {
            latitude: fallback.lat,
            longitude: fallback.lon,
            source: 'timezone-fallback',
          };
        }

        const now = new Date();
        const method = AladhanAPI.getResolvedMethodId();
        const school = AladhanAPI.getResolvedSchool();
        const offsets = getPrayerMinuteOffsets();
        const maghribIhtiyat = getMaghribIhtiyatMin();
        const adhanPreferenceSignature = localStorage.getItem('adhan-preferences') || 'default';
        const adhanConfigText = localStorage.getItem('adhan-config') || '{}';
        const adhanEnabledSignature = this.isPrayerAlarmEnabled() ? 'adhan-on' : 'adhan-off';
        const signature = [
          now.toDateString(),
          locationData.latitude.toFixed(3),
          locationData.longitude.toFixed(3),
          locationData.source || 'unknown',
          `m-${method}-s-${school}-mi-${maghribIhtiyat}`,
          JSON.stringify(offsets),
          `window-${SCHEDULE_WINDOW_DAYS}`,
          adhanPreferenceSignature,
          adhanEnabledSignature,
          adhanConfigText
        ].join('|');

        const previousSignature = localStorage.getItem(LAST_SCHEDULE_SIGNATURE_KEY);
        if (previousSignature === signature) {
          if (platformCapabilities.isNativeAndroid) {
            const nativeStatus = await nativeAdhan.getStatus();
            const nativeAlerts = nativeStatus.prayerAlerts;
            const alertsSynced = Boolean(
              nativeAlerts &&
              nativeAlerts.fajr === prayerAlerts.fajr &&
              nativeAlerts.dhuhr === prayerAlerts.dhuhr &&
              nativeAlerts.asr === prayerAlerts.asr &&
              nativeAlerts.maghrib === prayerAlerts.maghrib &&
              nativeAlerts.isha === prayerAlerts.isha
            );
            if (nativeStatus.count > 0 && nativeStatus.enabled && alertsSynced) {
              recordAlarmArmed(nativeStatus.count, 'armed');
              void import('@/lib/jumuah-reminders')
                .then(({ syncJumuahReminders }) => syncJumuahReminders('native-cached-sig'))
                .catch(() => {});
              return;
            }
          } else {
            recordAlarmArmed(PRAYER_NAMES.length, 'armed');
            return;
          }
        }

        await this.clearPrayerNotificationsInternal(false);
        // Yield before per-day alarm batching so clear + day 0 never coalesce into one long task
        await new Promise<void>((resolve) => setTimeout(resolve, 0));

        const notifications: LocalNotificationSchema[] = [];
        const nativeAlarms: NativeAdhanAlarm[] = [];
        const monthsPrefetched = new Set<string>();
        const syncTimings: ServiceWorkerPrayerTimings = {};
        const playAdhanAudio = this.isPrayerAlarmEnabled();
        const adhanConfig = adhanService.getAdhanConfig();
        const prayerToggleMap: Record<string, keyof AdhanConfig> = {
          'Fajr': 'fajrEnabled',
          'Dhuhr': 'dhuhrEnabled',
          'Asr': 'asrEnabled',
          'Maghrib': 'maghribEnabled',
          'Isha': 'ishaEnabled'
        };

        for (let dayOffset = 0; dayOffset < SCHEDULE_WINDOW_DAYS; dayOffset += 1) {
          if (dayOffset > 0) {
            // Yield between multi-day prayer math iterations to keep startup LongTasks <= 20ms
            await new Promise<void>((resolve) => setTimeout(resolve, 0));
          }
          const targetDate = new Date(now);
          targetDate.setDate(now.getDate() + dayOffset);
          targetDate.setHours(0, 0, 0, 0);

          const year = targetDate.getFullYear();
          const month = targetDate.getMonth() + 1;
          const monthKey = `${year}-${month}`;

          const dayData = AladhanAPI.getPrayerTimesForDate(
            targetDate,
            locationData.latitude,
            locationData.longitude,
            school
          );

          // Non-blocking background calendar warmup on cache miss (never stalls P1 boot alarm arming)
          if (!dayData && !monthsPrefetched.has(monthKey)) {
            monthsPrefetched.add(monthKey);
            if (typeof navigator === 'undefined' || navigator.onLine !== false) {
              void AladhanAPI.fetchMonthlyCalendar(
                locationData.latitude,
                locationData.longitude,
                year,
                month,
                method,
                school
              ).catch((fetchErr) => {
                console.debug('[LocalNotifications] Background monthly calendar warmup skipped:', fetchErr);
              });
            }
          }

          let rawTimings: AladhanPrayerTime;
          if (dayData && dayData.timings) {
            rawTimings = dayData.timings;
          } else {
            const localTimes = calculatePrayerTimes(locationData.latitude, locationData.longitude, targetDate);
            const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
            const formatTime = (d: Date) => (d instanceof Date && !isNaN(d.getTime())) ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '00:00';
            rawTimings = {
              Fajr: formatTime(localTimes.fajr),
              Sunrise: formatTime(localTimes.sunrise),
              Dhuhr: formatTime(localTimes.dhuhr),
              Asr: formatTime(localTimes.asr),
              Maghrib: formatTime(localTimes.maghrib),
              Isha: formatTime(localTimes.isha),
              Imsak: formatTime(localTimes.fajr),
              Midnight: '00:00',
              Firstthird: '00:00',
              Lastthird: '00:00',
            };
          }

          const timings = applyOffsetsToTimings(rawTimings, offsets);

          for (const prayerName of PRAYER_NAMES) {
            const toggleKey = prayerToggleMap[prayerName];
            if (toggleKey && adhanConfig[toggleKey] === false) {
              continue;
            }

            const prayerTime = timings[prayerName as keyof AladhanPrayerTime];
            if (!prayerTime) continue;
            const cleaned = prayerTime.replace(/\s*\(.*?\)\s*/g, '').trim();
            const timeMatch = cleaned.match(/^(\d{1,2}):(\d{2})/);
            if (!timeMatch) continue;
            const hours = Number(timeMatch[1]);
            const minutes = Number(timeMatch[2]);
            if (
              !Number.isFinite(hours) ||
              !Number.isFinite(minutes) ||
              hours < 0 ||
              hours > 23 ||
              minutes < 0 ||
              minutes > 59
            ) {
              continue;
            }

            // Construct explicit local timezone epoch timestamp (never UTC-shifted)
            const prayerDate = new Date(
              targetDate.getFullYear(),
              targetDate.getMonth(),
              targetDate.getDate(),
              hours,
              minutes,
              0,
              0,
            );

            // Strict Future-Only Guard: triggerAtMs > now + 15000ms
            if (prayerDate.getTime() <= now.getTime() + MIN_FUTURE_PRAYER_GUARD_MS) {
              continue;
            }

            const notificationId = this.getNotificationId(prayerName, prayerDate, dayOffset);
            const hadithData = getPrayerHadith(prayerName);
            const time12h = format12HourTime(cleaned);
            const cleanTranslation = stripTrailingHadithRef(hadithData.translation, hadithData.reference);
            const title = `🕌 ${prayerName} • ${time12h}`;
            const body = `${hadithData.arabic} — ${cleanTranslation} (${hadithData.reference})`;
            const largeBody = `Hayya 'alas-Salah — Time for ${prayerName}\n${hadithData.arabic}\n${cleanTranslation}\n— ${hadithData.reference} • ${hadithData.rakah}`;

            const notification: LocalNotificationSchema = {
              id: notificationId,
              title,
              body,
              largeBody,
              summaryText: `${prayerName} Prayer • Siraj`,
              channelId: 'siraj_prayers_v3',
              schedule: {
                at: prayerDate,
                allowWhileIdle: true,
                repeats: false,
              },
              sound: 'default',
              smallIcon: getNotificationSmallIconName(getSelectedLogoEdition()),
              largeIcon: getNotificationLargeIconName(getSelectedLogoEdition()),
              iconColor: '#D4AF37',
              extra: {
                prayerName,
                prayerKey: prayerName.toLowerCase(),
                prayerTime: cleaned,
                time12h,
                type: 'prayer_reminder',
                location: locationData,
                scheduledDate: targetDate.toISOString(),
              },
            };

            notifications.push(notification);
            this.scheduledNotifications.set(notificationId, {
              id: notificationId,
              title,
              body,
              scheduleTime: prayerDate,
              prayerName,
            });

            nativeAlarms.push({
              id: notificationId,
              triggerAt: prayerDate.getTime(),
              prayerName,
              prayerTime: time12h,
              adhanUrl: await getAdhanUrlForPrayer(prayerName as PrayerName),
              overrideSilent: adhanConfig.overrideSilentMode,
              maxVolume: adhanConfig.playAtMaxVolume,
              playAdhanAudio,
            });

            if (dayOffset === 0) {
              syncTimings[prayerName.toLowerCase()] = { time: cleaned };
            }
          }
        }

        if (platformCapabilities.isNativeAndroid) {
          // Yield after 7-day prayer batch construction before native bridge serialization
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
          // Native Android Single-Pipeline: NativeAdhanScheduler (AlarmManager.setAlarmClock) is the sole
          // authoritative scheduler for all Fard prayers (both OS drawer alerts & Adhan audio).
          if (nativeAlarms.length > 0) {
            try {
              const scheduledCount = await nativeAdhan.schedule(nativeAlarms, true, prayerAlerts);
              const effectiveCount = scheduledCount > 0 ? scheduledCount : nativeAlarms.length;
              recordAlarmArmed(effectiveCount, osAllowed ? 'armed' : 'os-notifications-off');
              localStorage.setItem(LAST_SCHEDULE_SIGNATURE_KEY, signature);
            } catch (error) {
              console.warn('Failed to schedule native adhan alarms:', error);
              if (!osAllowed) {
                recordAlarmArmed(0, 'os-notifications-off');
              }
            }
          } else {
            await nativeAdhan.clear({
              disableMaster: !this.hasAnyFardPrayerAlertEnabled(),
              prayerAlerts,
            });
            recordAlarmArmed(0, !this.hasAnyFardPrayerAlertEnabled() ? 'user-disabled' : (osAllowed ? 'pending' : 'os-notifications-off'));
            localStorage.removeItem(LAST_SCHEDULE_SIGNATURE_KEY);
          }

          if (Object.keys(syncTimings).length > 0) {
            this.syncWithServiceWorker(syncTimings);
          }
          void import('@/lib/jumuah-reminders')
            .then(({ syncJumuahReminders }) => syncJumuahReminders('api-reschedule'))
            .catch(() => {});
        } else {
          // Web / browser platform: sync timings cleanly with in-tab & SW timers without Capacitor plugin calls
          if (notifications.length > 0) {
            recordAlarmArmed(notifications.length, osAllowed ? 'armed' : 'os-notifications-off');
            localStorage.setItem(LAST_SCHEDULE_SIGNATURE_KEY, signature);
            if (Object.keys(syncTimings).length > 0) {
              this.syncWithServiceWorker(syncTimings);
            }
          } else {
            recordAlarmArmed(0, !this.hasAnyFardPrayerAlertEnabled() ? 'user-disabled' : (osAllowed ? 'pending' : 'os-notifications-off'));
            localStorage.removeItem(LAST_SCHEDULE_SIGNATURE_KEY);
          }
        }
      } catch (err) {
        console.warn('[LocalNotifications] schedulePrayerNotificationsFromAPI error:', err);
      }
    });
  }
  async schedulePrayerNotifications(prayerTimes: PrayerTime[]): Promise<void> {
    return this.runSerializedSchedule(async () => {
      const prayerAlerts = this.getNativePrayerAlertsMap();
      if (!this.arePrayerNotificationsEnabled() || !this.hasAnyFardPrayerAlertEnabled()) {
        await this.clearPrayerNotificationsInternal(true, prayerAlerts, true);
        localStorage.removeItem(LAST_SCHEDULE_SIGNATURE_KEY);
        this.syncWithServiceWorker({});
        recordAlarmArmed(0, 'user-disabled');
        return;
      }

      if (!this.isInitialized) {
        const initialized = await this.initialize();
        // On native Android, AlarmManager.setAlarmClock() must still arm alarms even if
        // POST_NOTIFICATIONS is granted later during onboarding.
        if (!initialized && !platformCapabilities.isNativeAndroid) return;
      }

      try {
        await this.clearPrayerNotificationsInternal(false);
        // Yield before per-day alarm batching so clear + day 0 never coalesce into one long task
        await new Promise<void>((resolve) => setTimeout(resolve, 0));

        const now = new Date();
        const notifications: LocalNotificationSchema[] = [];
        const playAdhanAudio = this.isPrayerAlarmEnabled();
        const adhanConfig = adhanService.getAdhanConfig();
        const prayerToggleMap: Record<string, keyof AdhanConfig> = {
          'Fajr': 'fajrEnabled',
          'Dhuhr': 'dhuhrEnabled',
          'Asr': 'asrEnabled',
          'Maghrib': 'maghribEnabled',
          'Isha': 'ishaEnabled'
        };

        for (const prayer of prayerTimes) {
          const toggleKey = prayerToggleMap[prayer.name];
          if (toggleKey && adhanConfig[toggleKey] === false) continue;

          if (prayer.date.getTime() > now.getTime() + MIN_FUTURE_PRAYER_GUARD_MS) {
            const notificationId = this.getNotificationId(prayer.name, prayer.date, 0);
            const displayName = getPrayerDisplayName(prayer.name, prayer.date);
            const message = getPrayerNotificationMessage(prayer.name, prayer.time, prayer.date);
            const notification = {
              id: notificationId,
              title: message.title,
              body: message.body,
              schedule: {
                at: prayer.date,
                allowWhileIdle: true,
                repeats: false,
              },
              sound: 'default',
              smallIcon: getNotificationSmallIconName(getSelectedLogoEdition()),
              largeIcon: getNotificationLargeIconName(getSelectedLogoEdition()),
              iconColor: '#D4AF37',
              extra: {
                prayerName: displayName,
                originalPrayerName: prayer.name,
                prayerTime: prayer.time,
                type: 'prayer_reminder'
              }
            };

            notifications.push(notification);
            this.scheduledNotifications.set(notificationId, {
              id: notificationId,
              title: notification.title,
              body: notification.body,
              scheduleTime: prayer.date,
              prayerName: prayer.name
            });
          }
        }

        if (platformCapabilities.isNativeAndroid) {
          const nativeAlarms: NativeAdhanAlarm[] = [];
          for (const prayer of prayerTimes) {
            const key = prayerToggleMap[prayer.name];
            if (key && adhanConfig[key] === false) continue;

            if (prayer.date.getTime() > now.getTime() + MIN_FUTURE_PRAYER_GUARD_MS) {
              const validPrayerNames = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;
              if (!validPrayerNames.includes(prayer.name as typeof validPrayerNames[number])) {
                continue;
              }

              nativeAlarms.push({
                id: this.getNotificationId(prayer.name, prayer.date, 0),
                triggerAt: prayer.date.getTime(),
                prayerName: prayer.name,
                prayerTime: format12HourTime(prayer.time),
                adhanUrl: await getAdhanUrlForPrayer(prayer.name as PrayerName),
                overrideSilent: adhanConfig.overrideSilentMode,
                maxVolume: adhanConfig.playAtMaxVolume,
                playAdhanAudio,
              });
            }
          }

          if (nativeAlarms.length > 0) {
            try {
              await nativeAdhan.schedule(nativeAlarms, true, prayerAlerts);
            } catch (error) {
              console.warn('Failed to schedule native adhan alarms:', error);
            }
          } else {
            await nativeAdhan.clear({
              disableMaster: !this.hasAnyFardPrayerAlertEnabled(),
              prayerAlerts,
            });
          }

          const swTimings: Record<string, { time: string }> = {};
          for (const p of prayerTimes) {
            swTimings[p.name.toLowerCase()] = { time: p.time };
          }
          this.syncWithServiceWorker(swTimings);
        } else {
          if (notifications.length > 0) {
            await LocalNotifications.schedule({
              notifications
            });

            const swTimings: Record<string, { time: string }> = {};
            for (const p of prayerTimes) {
              swTimings[p.name.toLowerCase()] = { time: p.time };
            }
            this.syncWithServiceWorker(swTimings);
          }
        }
      } catch (err) {
        console.warn('[LocalNotifications] schedulePrayerNotifications error:', err);
      }
    });
  }

  /**
   * Schedule a single prayer notification
   */
  async scheduleSinglePrayerNotification(
    prayerName: string,
    prayerTime: string,
    prayerDate: Date
  ): Promise<void> {
    if (!this.arePrayerNotificationsEnabled()) {
      return;
    }

    if (!this.isInitialized) {
      const initialized = await this.initialize();
      if (!initialized) return;
    }

    try {
      if (prayerDate.getTime() <= Date.now() + MIN_FUTURE_PRAYER_GUARD_MS) {
        return;
      }
      const notificationId = this.getNotificationId(prayerName, prayerDate);
      const displayName = getPrayerDisplayName(prayerName, prayerDate);

      const message = getPrayerNotificationMessage(prayerName, prayerTime, prayerDate);

      await LocalNotifications.schedule({
        notifications: [{
          id: notificationId,
          title: message.title,
          body: message.body,
          schedule: {
            at: prayerDate,
            allowWhileIdle: true, // Wake up device
            repeats: false,
          },
          sound: 'default',
          smallIcon: getNotificationSmallIconName(getSelectedLogoEdition()),
          largeIcon: getNotificationLargeIconName(getSelectedLogoEdition()),
          iconColor: '#D4AF37',
          extra: {
            prayerName: displayName,
            originalPrayerName: prayerName,
            prayerTime,
            type: 'prayer_reminder'
          }
        }]
      });

      this.scheduledNotifications.set(notificationId, {
        id: notificationId,
        title: `${displayName} Prayer Time`,
        body: `It's time for ${displayName} prayer. ${prayerTime}`,
        scheduleTime: prayerDate,
        prayerName: displayName
      });
    } catch (error) {
      console.error(`Failed to schedule ${prayerName} notification:`, error);
    }
  }

  /**
   * Deterministic requestCode per (dayOffset, prayerIndex):
   * 4101..4105 today, 4201..4205 tomorrow, ..., 4701..4705 day +6.
   */
  private getNotificationId(prayerName: string, prayerDate?: Date, dayOffset?: number): number {
    const prayerIndex: Record<string, number> = {
      Fajr: 1,
      Dhuhr: 2,
      Asr: 3,
      Maghrib: 4,
      Isha: 5,
    };

    const index = prayerIndex[prayerName] || 9;
    if (typeof dayOffset === 'number' && dayOffset >= 0 && dayOffset < 30) {
      return 4000 + (dayOffset + 1) * 100 + index;
    }

    if (prayerDate) {
      const year = prayerDate.getFullYear();
      const month = String(prayerDate.getMonth() + 1).padStart(2, '0');
      const day = String(prayerDate.getDate()).padStart(2, '0');
      const dateNumber = parseInt(`${year}${month}${day}`, 10);
      return (dateNumber % 100000) * 10 + index;
    }

    return 4100 + index;
  }

  /**
   * Clear all prayer notifications (public serialized entry point)
   */
  async clearPrayerNotifications(clearNative: boolean = true): Promise<void> {
    return this.runSerializedSchedule(() =>
      this.clearPrayerNotificationsInternal(
        clearNative,
        this.getNativePrayerAlertsMap(),
        !this.arePrayerNotificationsEnabled() || !this.hasAnyFardPrayerAlertEnabled()
      )
    );
  }

  private async clearPrayerNotificationsInternal(
    clearNative: boolean,
    prayerAlerts?: FardPrayerAlertMap,
    disableMaster?: boolean
  ): Promise<void> {
    try {
      const pending = await LocalNotifications.getPending();
      const prayerNotificationIds = pending.notifications
        .filter((n) => {
          if (
            n.id === 1099 ||
            n.id === 5101 ||
            n.id === 5201 ||
            n.channelId === 'siraj_reminders_v3' ||
            n.extra?.type === 'sajdah_reminder' ||
            n.extra?.type === 'jumuah_reminder'
          ) {
            return false;
          }
          return (
            n.extra?.type === 'prayer_reminder' ||
            n.channelId === 'siraj_prayers_v3' ||
            n.id >= 1000 ||
            n.id === 9901 ||
            n.id === 99999 ||
            n.id === 99998
          );
        })
        .map(n => n.id);

      if (prayerNotificationIds.length > 0) {
        await LocalNotifications.cancel({
          notifications: prayerNotificationIds.map(id => ({ id }))
        });

        // Clear from our tracking
        prayerNotificationIds.forEach(id => this.scheduledNotifications.delete(id));
      }
    } catch (error) {
      console.error('Failed to clear prayer notifications:', error);
    } finally {
      if (clearNative && platformCapabilities.isNativeAndroid) {
        const resolvedAlerts = prayerAlerts ?? this.getNativePrayerAlertsMap();
        const shouldDisableMaster = disableMaster ?? (!this.arePrayerNotificationsEnabled() || !this.hasAnyFardPrayerAlertEnabled());
        await nativeAdhan.clear({
          disableMaster: shouldDisableMaster,
          prayerAlerts: resolvedAlerts,
        });
      }
    }
  }

  /**
   * Get all scheduled prayer notifications
   */
  async getScheduledPrayerNotifications(): Promise<ScheduledNotification[]> {
    try {
      const pending = await LocalNotifications.getPending();
      const prayerNotifications = pending.notifications
        .filter(n => n.extra?.type === 'prayer_reminder')
        .map(n => ({
          id: n.id,
          title: n.title || '',
          body: n.body || '',
          scheduleTime: n.schedule?.at || new Date(),
          prayerName: n.extra?.prayerName || ''
        }));

      return prayerNotifications;
    } catch (error) {
      console.error('Failed to get scheduled notifications:', error);
      return [];
    }
  }

  /**
   * Check if notifications are enabled (Capacitor permission check)
   */
  async areNotificationsEnabled(): Promise<boolean> {
    try {
      const permission = await LocalNotifications.checkPermissions();
      return permission.display === 'granted';
    } catch (error) {
      console.error('Failed to check notification permissions:', error);
      return false;
    }
  }

  /**
   * Authoritative OS-level notification check (respects Android NotificationManagerCompat
   * via AndroidBridge / native alarm kernel diagnostics as well as Capacitor permissions).
   */
  async areOsNotificationsAllowed(): Promise<boolean> {
    if (!platformCapabilities.isNativeAndroid) {
      return true;
    }
    try {
      const bridge = typeof window !== 'undefined'
        ? (window as Window & { AndroidBridge?: { areNotificationsEnabled?: () => boolean } }).AndroidBridge
        : undefined;
      if (bridge && typeof bridge.areNotificationsEnabled === 'function') {
        const allowed = bridge.areNotificationsEnabled();
        if (typeof allowed === 'boolean') {
          return allowed;
        }
      }
    } catch (bridgeErr) {
      console.debug('[LocalNotifications] AndroidBridge.areNotificationsEnabled fallback:', bridgeErr);
    }

    try {
      const diag = await nativeAdhan.getAlarmKernelDiagnostics();
      if (diag && typeof diag.notificationsEnabled === 'boolean') {
        return diag.notificationsEnabled;
      }
    } catch (diagErr) {
      console.debug('[LocalNotifications] AlarmKernelDiagnostics notificationsEnabled fallback:', diagErr);
    }

    return this.areNotificationsEnabled();
  }

  arePrayerNotificationsEnabled(): boolean {
    return localStorage.getItem(PRAYER_NOTIFICATIONS_ENABLED_KEY) !== 'false';
  }

  hasAnyFardPrayerAlertEnabled(): boolean {
    const cfg = adhanService.getAdhanConfig();
    return (
      cfg.fajrEnabled !== false ||
      cfg.dhuhrEnabled !== false ||
      cfg.asrEnabled !== false ||
      cfg.maghribEnabled !== false ||
      cfg.ishaEnabled !== false
    );
  }

  private isPrayerAlarmEnabled(): boolean {
    return localStorage.getItem(PRAYER_ALARM_ENABLED_KEY) !== 'false';
  }

  async ensureExactAlarmPermission(): Promise<boolean> {
    if (!platformCapabilities.isNativeAndroid) return true;

    try {
      const status = await LocalNotifications.checkExactNotificationSetting() as { exact_alarm?: string };
      if (status.exact_alarm === 'granted') {
        return true;
      }

      const changed = await LocalNotifications.changeExactNotificationSetting() as { exact_alarm?: string };
      return changed.exact_alarm === 'granted';
    } catch (error) {
      console.warn('Unable to verify exact alarm permission, using fallback scheduling:', error);
      return false;
    }
  }

  async setPrayerNotificationsEnabled(enabled: boolean): Promise<void> {
    localStorage.setItem(PRAYER_NOTIFICATIONS_ENABLED_KEY, enabled ? 'true' : 'false');

    if (!enabled) {
      await this.clearPrayerNotifications();
      localStorage.removeItem(LAST_SCHEDULE_SIGNATURE_KEY);
      void import('@/lib/jumuah-reminders')
        .then(({ syncJumuahReminders }) => syncJumuahReminders('master-disabled'))
        .catch(() => {});
      return;
    }

    await this.ensureExactAlarmPermission();
    await this.schedulePrayerNotificationsFromAPI();
    void import('@/lib/jumuah-reminders')
      .then(({ syncJumuahReminders }) => syncJumuahReminders('master-enabled'))
      .catch(() => {});
  }

  /**
   * Schedule a custom notification (for Islamic events, etc.)
   */
  async scheduleNotification(
    id: string,
    title: string,
    body: string,
    scheduleTime: Date
  ): Promise<void> {
    if (!this.isInitialized) {
      const initialized = await this.initialize();
      if (!initialized) return;
    }

    try {
      const notificationId = this.generateCustomNotificationId(id);

      await LocalNotifications.schedule({
        notifications: [{
          id: notificationId,
          title,
          body,
          schedule: {
            at: scheduleTime,
            allowWhileIdle: true,
            repeats: false,
          },
          sound: 'default',
          smallIcon: getNotificationSmallIconName(getSelectedLogoEdition()),
          largeIcon: getNotificationLargeIconName(getSelectedLogoEdition()),
          iconColor: '#D4AF37',
          extra: {
            type: 'islamic_event',
            eventId: id
          }
        }]
      });

    } catch (error) {
      console.error(`Failed to schedule custom notification ${id}:`, error);
    }
  }

  /**
   * Cancel a specific notification by ID
   */
  async cancelNotification(id: string): Promise<void> {
    try {
      const notificationId = this.generateCustomNotificationId(id);

      await LocalNotifications.cancel({
        notifications: [{ id: notificationId }]
      });

    } catch (error) {
      console.error(`Failed to cancel notification ${id}:`, error);
    }
  }

  /**
   * Generate numeric ID for custom notifications
   */
  private generateCustomNotificationId(id: string): number {
    // Generate a consistent numeric ID from string
    let hash = 0;
    for (let i = 0; i < id.length; i++) {
      const char = id.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    // Use high range to avoid conflicts with prayer notifications
    return Math.abs(hash) + 100000;
  }

  /**
   * Show an immediate notification using Service Worker Registration
   * Task 2: Native Push Notifications logic
   */
  /**
   * Helper to get the active SW registration
   */
  private async getSWRegistration(): Promise<ServiceWorkerRegistration | null> {
    if (swRegistration) return swRegistration;
    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.ready;
        swRegistration = reg;
        return reg;
      } catch (e) {
        console.error('Error getting SW registration:', e);
      }
    }
    return null;
  }

  /**
   * Show an immediate notification using Service Worker Registration
   * Task 2: Native Push Notifications logic
   */
  async showNativeNotification(
    title: string,
    body: string,
    data: NativeNotificationData = {}
  ): Promise<void> {
    try {
      const reg = await this.getSWRegistration();

      if (!reg) {
        // Fallback for Safari/No-SW environments
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification(title, {
            body,
            icon: '/icon-192x192.png',
            badge: '/icon-192x192.png',
            requireInteraction: true,
            data: { ...data, url: data.url || '/dashboard' }
          });
        }
        return;
      }

      const options: NotificationOptions = {
        body,
        icon: '/icon-192x192.png',
        badge: '/icon-192x192.png',
        requireInteraction: true, // task 2 requirement
        data: {
          ...data,
          url: data.url || '/dashboard' // opens dashboard by default
        },
        tag: data.tag || 'prayer-reminder'
      };

      await reg.showNotification(title, options);
    } catch (error) {
      console.error('Failed to show native notification:', error);
    }
  }

  /**
   * Schedule daily notification reset (for next day's prayers)
   */
  async scheduleDailyReset(): Promise<void> {
    // Daily reset is handled on app open — no visible notification needed
  }

  /**
   * Sync prayer times to Service Worker for persistent background checks
   */
  private syncWithServiceWorker(timings: ServiceWorkerPrayerTimings): void {
    if ('serviceWorker' in navigator && navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'UPDATE_PRAYER_TIMES',
        data: { timings }
      });
    } else if (swRegistration?.active) {
      swRegistration.active.postMessage({
        type: 'UPDATE_PRAYER_TIMES',
        data: { timings }
      });
    }
  }
}

export const localNotifications = new LocalNotificationManager();

// If the user changes Adhan preferences, reschedule future alarms so each prayer
// uses the newly selected sound (especially important for native background alarms).
declare global {
  interface Window {
    __noorConnectAdhanPrefsListenerAttached?: boolean;
    __noorConnectAdhanPrefsRescheduleTimer?: number;
  }
}

if (typeof window !== 'undefined' && !window.__noorConnectAdhanPrefsListenerAttached) {
  window.__noorConnectAdhanPrefsListenerAttached = true;

  // Listen for preference or config changes to reschedule background tasks
  const handleReschedule = () => {
    if (window.__noorConnectAdhanPrefsRescheduleTimer) {
      window.clearTimeout(window.__noorConnectAdhanPrefsRescheduleTimer);
    }
    window.__noorConnectAdhanPrefsRescheduleTimer = window.setTimeout(() => {
      localNotifications.schedulePrayerNotificationsFromAPI().catch((error) => {
        console.warn('Failed to reschedule after setting change:', error);
      });
    }, 600);
  };

  window.addEventListener('adhan-preferences-changed', handleReschedule);
  window.addEventListener('adhan-config-changed', handleReschedule);
  window.addEventListener('prayer-method-changed', handleReschedule);
  window.addEventListener('madhab-changed', handleReschedule);
  window.addEventListener('prayer-minute-offsets-changed', handleReschedule);
  window.addEventListener('prayer-offsets-changed', handleReschedule);
  window.addEventListener('maghrib-ihtiyat-changed', handleReschedule);
  window.addEventListener('focus', () => {
    if (platformCapabilities.isNativeAndroid) {
      nativeAdhan.getStatus().then((st) => {
        if (st.count === 0 && localNotifications.arePrayerNotificationsEnabled() && localNotifications.hasAnyFardPrayerAlertEnabled()) {
          handleReschedule();
        }
      }).catch((err) => {
        console.debug('Focus alarm status check skipped:', err);
      });
    }
  });
}
