/**
 * Service Worker Manager for PWA functionality
 * Handles notifications, periodic sync, and caching
 * Version: 2.1.0 - Fixed permission handling
 */

import { platformCapabilities } from './platform-capabilities';

// Extend Window interface for PWA install prompt
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    deferredPrompt: BeforeInstallPromptEvent | null;
  }
}

// Extend ServiceWorkerRegistration for periodicSync
interface PeriodicSyncManager {
  register(tag: string, options?: { minInterval: number }): Promise<void>;
}

interface ServiceWorkerRegistrationWithPeriodicSync extends ServiceWorkerRegistration {
  periodicSync?: PeriodicSyncManager;
}

export interface NotificationHistoryItem {
  type: 'prayer' | 'ramadan-countdown' | 'eid' | 'friday-kahf' | 'daily-hadith';
  title: string;
  body: string;
  timestamp: number;
}

export const SW_UPDATE_AVAILABLE_EVENT = 'siraj-sw-update-available';

class ServiceWorkerManager {
  private registration: ServiceWorkerRegistration | null = null;
  private messageChannel: MessageChannel | null = null;
  private notificationHistory: NotificationHistoryItem[] = [];
  private waitingWorker: ServiceWorker | null = null;

  constructor() {
    this.loadNotificationHistory();
    this.setupMessageListener();
  }

  private notifyUpdateAvailable(worker: ServiceWorker | null): void {
    if (!worker || typeof window === 'undefined') return;
    this.waitingWorker = worker;
    window.dispatchEvent(
      new CustomEvent(SW_UPDATE_AVAILABLE_EVENT, {
        detail: { worker },
      })
    );
  }

  /**
   * Sends SKIP_WAITING to the waiting Service Worker so it activates.
   * Returns true if a waiting worker was messaged.
   */
  applyUpdate(): boolean {
    const target = this.waitingWorker || this.registration?.waiting || null;
    if (!target) return false;
    try {
      target.postMessage({ type: 'SKIP_WAITING' });
      return true;
    } catch {
      return false;
    }
  }

  getWaitingWorker(): ServiceWorker | null {
    return this.waitingWorker || this.registration?.waiting || null;
  }

  // Register Service Worker (Web only)
  async register(): Promise<boolean> {
    if (platformCapabilities.isNativeAndroid) {
      // Service workers are web-only; skip silently on native platforms
      return false;
    }

    if (!('serviceWorker' in navigator)) {
      console.warn('Service Worker not supported');
      return false;
    }

    try {
      this.registration = await navigator.serviceWorker.register('/sw.js', {
        scope: '/'
      });

      console.log('Service Worker registered successfully:', this.registration.scope);

      // If an updated SW is already waiting from a previous visit, notify UI immediately
      if (this.registration.waiting && navigator.serviceWorker.controller) {
        this.notifyUpdateAvailable(this.registration.waiting);
      }

      // Listen for future SW updates entering the installed/waiting state
      this.registration.addEventListener('updatefound', () => {
        const installing = this.registration?.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            this.notifyUpdateAvailable(installing);
          }
        });
      });

      // Wait for the Service Worker to be active
      await this.waitForActivation();

      return true;
    } catch (error) {
      console.warn('Service Worker registration failed:', error);
      return false;
    }
  }

  // Wait for Service Worker to be active
  private async waitForActivation(): Promise<void> {
    if (!this.registration) return;

    if (this.registration.active) {
      return;
    }

    return new Promise((resolve) => {
      const serviceWorker = this.registration!.installing || this.registration!.waiting;
      
      if (serviceWorker) {
        serviceWorker.addEventListener('statechange', () => {
          if (serviceWorker.state === 'activated') {
            resolve();
          }
        });
      } else {
        resolve();
      }
    });
  }

  // Request notification permission
  async requestNotificationPermission(): Promise<boolean> {
    if (!('Notification' in window)) {
      console.warn('Notifications not supported');
      return false;
    }

    if (Notification.permission === 'granted') {
      return true;
    }

    if (Notification.permission === 'denied') {
      return false;
    }

    try {
      const permission = await Notification.requestPermission();
      return permission === 'granted';
    } catch (error) {
      console.error('Failed to request notification permission:', error);
      return false;
    }
  }

  // Setup periodic sync for background checks
  private async setupPeriodicSync(): Promise<void> {
    const reg = this.registration as ServiceWorkerRegistrationWithPeriodicSync | null;
    if (!reg || !reg.periodicSync) {
      console.log('Periodic Sync not supported');
      return;
    }

    try {
      // Register periodic sync for prayer times (every hour)
      await reg.periodicSync.register('prayer-times-check', {
        minInterval: 60 * 60 * 1000 // 1 hour
      });

      // Register periodic sync for Islamic events (every 6 hours)
      await reg.periodicSync.register('islamic-events-check', {
        minInterval: 6 * 60 * 60 * 1000 // 6 hours
      });

      console.log('Periodic Sync registered successfully');
    } catch (error) {
      console.error('Failed to register Periodic Sync:', error);
    }
  }

  // Setup message listener for Service Worker communication
  private setupMessageListener(): void {
    if (platformCapabilities.isNativeAndroid || !('serviceWorker' in navigator)) return;

    navigator.serviceWorker.addEventListener('message', (event) => {
      const data = event.data;

      switch (data.type) {
        case 'NOTIFICATION_HISTORY_UPDATE':
          this.notificationHistory = data.data;
          this.saveNotificationHistory();
          this.dispatchHistoryUpdate();
          break;
      }
    });
  }

  // Get notification history from Service Worker (or merge native Android history)
  async getNotificationHistory(): Promise<NotificationHistoryItem[]> {
    const mergeNativeHistory = (base: NotificationHistoryItem[]): NotificationHistoryItem[] => {
      if (!platformCapabilities.isNativeAndroid) return base;
      try {
        const rawNative = (window as unknown as {
          AndroidBridge?: { getNativeNotificationHistory?: () => string };
        }).AndroidBridge?.getNativeNotificationHistory?.();
        if (!rawNative) return base;
        const parsed = JSON.parse(rawNative);
        if (!Array.isArray(parsed)) return base;

        const combined: NotificationHistoryItem[] = [...base];
        const seen = new Set(
          combined.map((item) => `${item.title}|${Math.floor((item.timestamp || 0) / 60000)}`),
        );
        for (const item of parsed) {
          if (!item || typeof item.title !== 'string') continue;
          const ts = typeof item.timestamp === 'number' ? item.timestamp : Date.now();
          const dedupKey = `${item.title}|${Math.floor(ts / 60000)}`;
          if (seen.has(dedupKey)) continue;
          seen.add(dedupKey);
          combined.push({
            type: item.type || 'prayer',
            title: item.title,
            body: typeof item.body === 'string' ? item.body : '',
            timestamp: ts,
          });
        }
        return combined.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 50);
      } catch (err) {
        console.debug('Failed to merge native notification history:', err);
        return base;
      }
    };

    if (!this.registration) {
      this.loadNotificationHistory();
      return mergeNativeHistory(this.notificationHistory);
    }

    try {
      const messageChannel = new MessageChannel();
      
      return new Promise((resolve) => {
        messageChannel.port1.onmessage = (event) => {
          if (event.data.type === 'NOTIFICATION_HISTORY') {
            this.notificationHistory = event.data.data;
            this.saveNotificationHistory();
            resolve(mergeNativeHistory(this.notificationHistory));
          }
        };

        this.registration!.active?.postMessage({
          type: 'GET_NOTIFICATION_HISTORY'
        }, [messageChannel.port2]);
      });
    } catch (error) {
      console.error('Failed to get notification history:', error);
      return mergeNativeHistory(this.notificationHistory);
    }
  }

  // Clear notification history
  async clearNotificationHistory(): Promise<void> {
    if (platformCapabilities.isNativeAndroid) {
      try {
        (window as unknown as {
          AndroidBridge?: { clearNativeNotificationHistory?: () => void };
        }).AndroidBridge?.clearNativeNotificationHistory?.();
      } catch (err) {
        console.debug('Failed to clear native notification history:', err);
      }
    }

    if (!this.registration) {
      this.notificationHistory = [];
      this.saveNotificationHistory();
      this.dispatchHistoryUpdate();
      return;
    }

    try {
      const messageChannel = new MessageChannel();
      
      messageChannel.port1.onmessage = (event) => {
        if (event.data.type === 'NOTIFICATION_HISTORY_CLEARED') {
          this.notificationHistory = [];
          this.saveNotificationHistory();
          this.dispatchHistoryUpdate();
        }
      };

      this.registration.active?.postMessage({
        type: 'CLEAR_NOTIFICATION_HISTORY'
      }, [messageChannel.port2]);
    } catch (error) {
      console.error('Failed to clear notification history:', error);
    }
  }

  // Trigger manual prayer time check
  async triggerPrayerCheck(): Promise<void> {
    if (!this.registration) return;

    try {
      this.registration.active?.postMessage({
        type: 'TRIGGER_PRAYER_CHECK'
      });
    } catch (error) {
      console.error('Failed to trigger prayer check:', error);
    }
  }

  // Trigger manual Islamic events check
  async triggerIslamicEventsCheck(): Promise<void> {
    if (!this.registration) return;

    try {
      this.registration.active?.postMessage({
        type: 'TRIGGER_ISLAMIC_EVENTS_CHECK'
      });
    } catch (error) {
      console.error('Failed to trigger Islamic events check:', error);
    }
  }

  // Load notification history from localStorage
  private loadNotificationHistory(): void {
    try {
      const stored = localStorage.getItem('notification-history');
      if (stored) {
        this.notificationHistory = JSON.parse(stored);
      }
    } catch (error) {
      console.error('Failed to load notification history:', error);
      this.notificationHistory = [];
    }
  }

  // Save notification history to localStorage
  private saveNotificationHistory(): void {
    try {
      localStorage.setItem('notification-history', JSON.stringify(this.notificationHistory));
    } catch (error) {
      console.error('Failed to save notification history:', error);
    }
  }

  // Dispatch custom event for history updates
  private dispatchHistoryUpdate(): void {
    window.dispatchEvent(new CustomEvent('notificationHistoryUpdate', {
      detail: this.notificationHistory
    }));
  }

  // Get current registration status
  getRegistrationStatus(): {
    isSupported: boolean;
    isRegistered: boolean;
    isActive: boolean;
    hasNotifications: boolean;
  } {
    return {
      isSupported: 'serviceWorker' in navigator,
      isRegistered: !!this.registration,
      isActive: this.registration?.active?.state === 'activated',
      hasNotifications: 'Notification' in window && Notification.permission === 'granted'
    };
  }

  // Check if app is installable
  async isInstallable(): Promise<boolean> {
    if (!this.registration) return false;

    // Check if the app can be installed
    const promptEvent = window.deferredPrompt;
    return !!promptEvent;
  }

  // Prompt for app installation
  async promptInstall(): Promise<boolean> {
    const promptEvent = window.deferredPrompt;
    if (!promptEvent) return false;

    try {
      promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      window.deferredPrompt = null;
      return outcome === 'accepted';
    } catch (error) {
      console.error('Failed to prompt for installation:', error);
      return false;
    }
  }
}

// Singleton instance
export const serviceWorkerManager = new ServiceWorkerManager();

// Export for use in components
export default serviceWorkerManager;
