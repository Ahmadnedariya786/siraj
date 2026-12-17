import { Capacitor } from '@capacitor/core';
import { platformCapabilities } from './platform-capabilities';
import { showExactAlarmRationale } from '@/components/ExactAlarmPermissionDialog';
import { recordAlarmArmed } from '@/lib/boot-scheduler';

export interface NativeAdhanAlarm {
  id: number;
  triggerAt: number;
  prayerName: string;
  prayerTime?: string;
  adhanUrl: string;
  overrideSilent?: boolean;
  maxVolume?: boolean;
  playAdhanAudio?: boolean;
}

export interface FardPrayerAlertMap {
  fajr: boolean;
  dhuhr: boolean;
  asr: boolean;
  maghrib: boolean;
  isha: boolean;
}

export interface AlarmKernelDiagnostics {
  osNextAlarmClock: string;
  osNextAlarmEpochMs: number;
  alarmMethod?: 'setAlarmClock' | 'exactIdle' | 'inexactIdle' | 'none';
  nextScheduledPrayer?: string;
  nextScheduledEpochMs?: number;
  canScheduleExactAlarms: boolean;
  notificationsEnabled: boolean;
  channelImportance: number;
  batteryUnrestricted: boolean;
  deviceManufacturer: string;
  deviceModel: string;
  androidApi: number;
  scheduledCount: number;
  enabled?: boolean;
  prayerAlerts?: FardPrayerAlertMap;
  nativeTraceLog: string[];
}

export interface JumuahReminderSyncPayload {
  enabled: boolean;
  fridayDate: string;
  kahfDone: boolean;
  duroodDone: boolean;
  kahfThisMs: number;
  kahfNextMs: number;
  duroodThisMs: number;
  duroodNextMs: number;
  thisFridayYmd: string;
  nextFridayYmd: string;
  kahfTitle: string;
  kahfBody: string;
  duroodTitle: string;
  duroodBody: string;
  subtext: string;
}

export interface JumuahReminderStatus {
  enabled: boolean;
  fridayDate: string;
  kahfDone: boolean;
  duroodDone: boolean;
  kahfArmedMs: number;
  duroodArmedMs: number;
}

interface NativeAdhanPlugin {
  schedule(options: {
    alarms: NativeAdhanAlarm[];
    enabled?: boolean;
    prayerAlerts?: FardPrayerAlertMap;
  }): Promise<{ scheduled: number; enabled: boolean }>;
  clear(options?: {
    disableMaster?: boolean;
    prayerAlerts?: FardPrayerAlertMap;
  }): Promise<{ status: string; count?: number }>;
  setEnabled(options: { enabled: boolean }): Promise<{ enabled: boolean; count: number }>;
  setPrayerAlerts(options: {
    masterEnabled: boolean;
    alerts?: FardPrayerAlertMap;
  }): Promise<{ synced: boolean; masterEnabled: boolean; count: number; prayerAlerts: FardPrayerAlertMap }>;
  getStatus(): Promise<{ enabled: boolean; count: number; prayerAlerts?: FardPrayerAlertMap }>;
  scheduleTest60sAlarm(options: {
    prayerName: string;
    prayerTime?: string;
    playAudio?: boolean;
  }): Promise<{ scheduled: boolean; triggerAtMs: number }>;
  getAlarmKernelDiagnostics(): Promise<AlarmKernelDiagnostics>;
  clearTraceLog(): Promise<{ cleared: boolean }>;
  canScheduleExactAlarms(): Promise<{ canSchedule: boolean }>;
  requestExactAlarmPermission(): Promise<{ opened: boolean; alreadyGranted?: boolean }>;
  syncJumuahReminders(options: JumuahReminderSyncPayload): Promise<JumuahReminderStatus>;
  getJumuahReminderStatus(): Promise<JumuahReminderStatus>;
}

const NativeAdhanPlugin = Capacitor.registerPlugin<NativeAdhanPlugin>('NativeAdhanPlugin');

const EXACT_ALARM_PROMPT_KEY = 'exact-alarm-prompted-session';

class NativeAdhanBridge {
  private isNative(): boolean {
    return platformCapabilities.supportsExactAlarms;
  }

  /**
   * Check if exact alarms can be scheduled (Android 12+ / API 31+)
   */
  async canScheduleExactAlarms(): Promise<boolean> {
    if (!this.isNative()) return true;

    try {
      const res = await NativeAdhanPlugin.canScheduleExactAlarms();
      return res?.canSchedule ?? true;
    } catch (error) {
      console.warn('Failed to check canScheduleExactAlarms:', error);
      return true;
    }
  }

  /**
   * Show the in-app rationale modal, then (if the user taps Allow)
   * fire ACTION_REQUEST_SCHEDULE_EXACT_ALARM intent for Siraj
   * which opens the system "Alarms & reminders" screen with the app focused.
   */
  async requestExactAlarmPermission(): Promise<boolean> {
    if (!this.isNative()) return false;

    const userAllowed = await showExactAlarmRationale();
    if (!userAllowed) return false;

    return this.openExactAlarmSettings();
  }

  /**
   * Directly open the system "Alarms & reminders" settings WITHOUT showing the
   * rationale modal first.
   */
  async openExactAlarmSettings(): Promise<boolean> {
    if (!this.isNative()) return false;

    try {
      const res = await NativeAdhanPlugin.requestExactAlarmPermission();
      return res?.opened ?? false;
    } catch (error) {
      console.warn('Failed to open exact alarm settings:', error);
      return false;
    }
  }

  /**
   * Check and ensure exact alarm permission politely.
   */
  async ensureExactAlarmPermission(forcePrompt: boolean = false): Promise<boolean> {
    if (!this.isNative()) return true;

    const canSchedule = await this.canScheduleExactAlarms();
    if (canSchedule) return true;

    if (forcePrompt) {
      await this.requestExactAlarmPermission();
      return false;
    }

    if (localStorage.getItem('onboarding_perms_v2_done') !== 'true') {
      return false;
    }

    const alreadyPrompted = sessionStorage.getItem(EXACT_ALARM_PROMPT_KEY);
    if (!alreadyPrompted) {
      sessionStorage.setItem(EXACT_ALARM_PROMPT_KEY, 'true');
      await this.requestExactAlarmPermission();
    }

    return false;
  }

  async schedule(
    alarms: NativeAdhanAlarm[],
    enabled: boolean,
    prayerAlerts?: FardPrayerAlertMap
  ): Promise<number> {
    if (!this.isNative()) return 0;

    try {
      const result = await NativeAdhanPlugin.schedule({ alarms, enabled, prayerAlerts });
      const count = result.scheduled ?? 0;
      if (count > 0) {
        recordAlarmArmed(count);
      }
      return count;
    } catch (error) {
      console.warn('Failed to schedule native adhan alarms:', error);
      return 0;
    }
  }

  async clear(options?: {
    disableMaster?: boolean;
    prayerAlerts?: FardPrayerAlertMap;
  }): Promise<void> {
    if (!this.isNative()) return;

    try {
      await NativeAdhanPlugin.clear(options);
    } catch (error) {
      console.warn('Failed to clear native adhan alarms:', error);
    }
  }

  async setEnabled(enabled: boolean): Promise<void> {
    if (!this.isNative()) return;

    try {
      await NativeAdhanPlugin.setEnabled({ enabled });
    } catch (error) {
      console.warn('Failed to update native adhan enabled state:', error);
    }
  }

  async setPrayerAlerts(masterEnabled: boolean, alerts: FardPrayerAlertMap): Promise<void> {
    if (!this.isNative()) return;

    try {
      await NativeAdhanPlugin.setPrayerAlerts({ masterEnabled, alerts });
    } catch (error) {
      console.warn('Failed to sync native per-prayer alerts:', error);
    }
  }

  async getStatus(): Promise<{ enabled: boolean; count: number; prayerAlerts?: FardPrayerAlertMap }> {
    if (!this.isNative()) {
      return { enabled: true, count: 0 };
    }

    try {
      return await NativeAdhanPlugin.getStatus();
    } catch (error) {
      console.warn('Failed to fetch native adhan status:', error);
      return { enabled: true, count: 0 };
    }
  }

  /**
   * Schedule a 60-second test alarm using the 100% identical AlarmManager.setAlarmClock() -> PrayerAlarmReceiver path.
   */
  async scheduleTest60sAlarm(
    prayerName: string,
    prayerTime?: string,
    playAudio: boolean = true
  ): Promise<{ scheduled: boolean; triggerAtMs: number }> {
    if (!this.isNative()) {
      return { scheduled: false, triggerAtMs: 0 };
    }

    try {
      return await NativeAdhanPlugin.scheduleTest60sAlarm({ prayerName, prayerTime, playAudio });
    } catch (error) {
      const bridge = typeof window !== 'undefined' ? (window as unknown as { AndroidBridge?: { scheduleTest60sAlarm?: (p: string, t: string) => number } }).AndroidBridge : undefined;
      if (bridge && typeof bridge.scheduleTest60sAlarm === 'function') {
        const triggerAtMs = Number(bridge.scheduleTest60sAlarm(prayerName, prayerTime || '')) || 0;
        return { scheduled: triggerAtMs > 0, triggerAtMs };
      }
      console.warn('Failed to schedule 60s test alarm:', error);
      return { scheduled: false, triggerAtMs: 0 };
    }
  }

  async getAlarmKernelDiagnostics(): Promise<AlarmKernelDiagnostics | null> {
    if (!this.isNative()) return null;

    try {
      return await NativeAdhanPlugin.getAlarmKernelDiagnostics();
    } catch (error) {
      const bridge = typeof window !== 'undefined' ? (window as unknown as { AndroidBridge?: { getAlarmKernelDiagnostics?: () => string } }).AndroidBridge : undefined;
      if (bridge && typeof bridge.getAlarmKernelDiagnostics === 'function') {
        try {
          const parsed = JSON.parse(bridge.getAlarmKernelDiagnostics());
          return parsed as AlarmKernelDiagnostics;
        } catch {
          return null;
        }
      }
      console.warn('Failed to read alarm kernel diagnostics:', error);
      return null;
    }
  }

  async clearTraceLog(): Promise<void> {
    if (!this.isNative()) return;
    try {
      await NativeAdhanPlugin.clearTraceLog();
    } catch (error) {
      console.warn('Failed to clear native trace log:', error);
    }
  }

  async syncJumuahReminders(payload: JumuahReminderSyncPayload): Promise<JumuahReminderStatus | null> {
    if (!this.isNative()) return null;
    try {
      return await NativeAdhanPlugin.syncJumuahReminders(payload);
    } catch (error) {
      console.warn('Failed to sync native Jumuah reminders:', error);
      return null;
    }
  }

  async getJumuahReminderStatus(): Promise<JumuahReminderStatus | null> {
    if (!this.isNative()) return null;
    try {
      return await NativeAdhanPlugin.getJumuahReminderStatus();
    } catch {
      return null;
    }
  }
}

export const nativeAdhan = new NativeAdhanBridge();

export async function checkAndRequestExactAlarms(force: boolean = false): Promise<boolean> {
  return nativeAdhan.ensureExactAlarmPermission(force);
}

export async function isExactAlarmPermissionGranted(): Promise<boolean> {
  return nativeAdhan.canScheduleExactAlarms();
}

export async function openExactAlarmSettings(): Promise<boolean> {
  return nativeAdhan.openExactAlarmSettings();
}
