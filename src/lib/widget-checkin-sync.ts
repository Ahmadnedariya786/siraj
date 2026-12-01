/**
 * Bidirectional 6-Prayer Strip Check-In Sync & 5s Undo Queue
 *
 * Uses the exact same 'salah-tracker' localStorage store as Daily Salah journal
 * (salah-tracker.ts & worship-log.ts) so Home Dashboard, Worship Journal,
 * and Home Screen 6-Prayer Strip widgets stay 100% in sync in both directions.
 */

import type { PrayerName, DailyPrayers } from './salah-tracker';
import { syncPrayerCompletionToQaza } from './qaza-tracker';
import {
  syncPrayerCheckIns,
  consumePendingWidgetCheckIns,
  type NativePendingWidgetCheckIn,
} from './widgetBridge';

const SALAH_STORAGE_KEY = 'salah-tracker';
const PENDING_UNDO_STORAGE_KEY = 'noor_widget_checkin_undo_v1';

export const FARD_PRAYERS: readonly PrayerName[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const WIDGET_CHECKIN_TOAST_EVENT = 'siraj-widget-checkin-toast';

export type StripCheckInMap = Record<PrayerName, boolean>;

export interface WidgetCheckInUndoItem {
  id: string;
  dateKey: string;
  prayer: PrayerName;
  previousCompleted: boolean;
  newCompleted: boolean;
  timestamp: number;
}

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayCheckInMap(dateKey: string = getLocalDateKey()): StripCheckInMap {
  try {
    const raw = localStorage.getItem(SALAH_STORAGE_KEY);
    if (!raw) {
      return { fajr: false, dhuhr: false, asr: false, maghrib: false, isha: false };
    }
    const days = JSON.parse(raw) as Record<string, Partial<DailyPrayers>>;
    const day = days[dateKey];
    return {
      fajr: Boolean(day?.fajr),
      dhuhr: Boolean(day?.dhuhr),
      asr: Boolean(day?.asr),
      maghrib: Boolean(day?.maghrib),
      isha: Boolean(day?.isha),
    };
  } catch (err) {
    console.debug('[WidgetCheckInSync] Failed reading salah-tracker:', err);
    return { fajr: false, dhuhr: false, asr: false, maghrib: false, isha: false };
  }
}

export function setPrayerCheckInForDate(
  prayer: PrayerName,
  completed: boolean,
  dateKey: string = getLocalDateKey(),
  opts?: { silentUndoEvent?: boolean }
): WidgetCheckInUndoItem {
  let days: Record<string, any> = {};
  try {
    const raw = localStorage.getItem(SALAH_STORAGE_KEY);
    days = raw ? JSON.parse(raw) : {};
  } catch (err) {
    console.debug('[WidgetCheckInSync] Re-initializing malformed salah-tracker JSON:', err);
    days = {};
  }

  const existingDay = days[dateKey] || {
    date: dateKey,
    fajr: false,
    dhuhr: false,
    asr: false,
    maghrib: false,
    isha: false,
  };

  const previousCompleted = Boolean(existingDay[prayer]);
  const existingStatuses = existingDay.statuses || {};
  const nextStatuses = {
    ...existingStatuses,
    [prayer]: completed ? 'ontime' : 'none',
  };

  days[dateKey] = {
    ...existingDay,
    date: dateKey,
    [prayer]: completed,
    statuses: nextStatuses,
  };

  try {
    localStorage.setItem(SALAH_STORAGE_KEY, JSON.stringify(days));
  } catch (err) {
    console.warn('[WidgetCheckInSync] Failed persisting salah-tracker:', err);
  }

  if (completed && !previousCompleted) {
    try {
      syncPrayerCompletionToQaza(dateKey, prayer);
    } catch (err) {
      console.debug('[WidgetCheckInSync] syncPrayerCompletionToQaza skipped:', err);
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('salah-updated'));
  }

  const item: WidgetCheckInUndoItem = {
    id: `${dateKey}-${prayer}-${Date.now()}`,
    dateKey,
    prayer,
    previousCompleted,
    newCompleted: completed,
    timestamp: Date.now(),
  };

  if (!opts?.silentUndoEvent && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(WIDGET_CHECKIN_TOAST_EVENT, { detail: item }));
  }

  pushTodayCheckInsToNative(dateKey).catch((err) => {
    console.debug('[WidgetCheckInSync] pushTodayCheckInsToNative skipped:', err);
  });

  return item;
}

export function togglePrayerCheckInFromWidget(
  prayer: PrayerName,
  dateKey: string = getLocalDateKey(),
  opts?: { enqueueUndo?: boolean }
): WidgetCheckInUndoItem {
  const current = getTodayCheckInMap(dateKey);
  const nextCompleted = !current[prayer];
  const item = setPrayerCheckInForDate(prayer, nextCompleted, dateKey, {
    silentUndoEvent: opts?.enqueueUndo === false,
  });
  return item;
}

export function undoWidgetCheckIn(item: WidgetCheckInUndoItem): void {
  setPrayerCheckInForDate(item.prayer, item.previousCompleted, item.dateKey, {
    silentUndoEvent: true,
  });
}

export async function pushTodayCheckInsToNative(
  dateKey: string = getLocalDateKey()
): Promise<void> {
  const map = getTodayCheckInMap(dateKey);
  await syncPrayerCheckIns(dateKey, map);
}

export function persistPendingUndoItem(item: WidgetCheckInUndoItem): void {
  try {
    const existing = readPersistedUndoItems();
    const next = [...existing, item].slice(-5);
    localStorage.setItem(PENDING_UNDO_STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.debug('[WidgetCheckInSync] persistPendingUndoItem skipped:', err);
  }
}

export function readPersistedUndoItems(): WidgetCheckInUndoItem[] {
  try {
    const raw = localStorage.getItem(PENDING_UNDO_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.debug('[WidgetCheckInSync] readPersistedUndoItems skipped:', err);
    return [];
  }
}

export function clearPersistedUndoItems(): void {
  try {
    localStorage.removeItem(PENDING_UNDO_STORAGE_KEY);
  } catch (err) {
    console.debug('[WidgetCheckInSync] clearPersistedUndoItems skipped:', err);
  }
}

/**
 * Drain any check-ins tapped on the native Android 6-Prayer Strip widget while
 * the app was backgrounded/closed, apply them to 'salah-tracker', and emit
 * a toast event so the user gets a 5s Undo banner on opening the app.
 */
export async function syncNativePendingCheckInsOnOpen(): Promise<WidgetCheckInUndoItem[]> {
  const nativeItems: NativePendingWidgetCheckIn[] = await consumePendingWidgetCheckIns();
  const applied: WidgetCheckInUndoItem[] = [];

  for (const entry of nativeItems) {
    if (!FARD_PRAYERS.includes(entry.prayer)) continue;
    const item = setPrayerCheckInForDate(entry.prayer, entry.newCompleted, entry.dateKey, {
      silentUndoEvent: true,
    });
    item.id = entry.id || item.id;
    item.previousCompleted = entry.previousCompleted;
    applied.push(item);
  }

  // Also check any web-queued undo items (e.g. deferred while navigating)
  const persisted = readPersistedUndoItems();
  if (persisted.length > 0) {
    clearPersistedUndoItems();
    applied.push(...persisted);
  }

  if (applied.length > 0 && typeof window !== 'undefined') {
    const latest = applied[applied.length - 1];
    window.dispatchEvent(new CustomEvent(WIDGET_CHECKIN_TOAST_EVENT, { detail: latest }));
  }

  // Always push authoritative web state back so widget & journal stay 100% aligned
  await pushTodayCheckInsToNative();
  return applied;
}
