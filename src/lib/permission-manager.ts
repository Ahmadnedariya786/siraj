/**
 * Unified Permission Manager
 * Centralized permission handling for web and mobile platforms
 */

import { unifiedNotifications } from './unified-notifications';
import { GeolocationService } from './geolocation-service';
import { openDeviceAppSettings } from './device-settings';
import { platformCapabilities } from './platform-capabilities';

export type PermissionType = 'location' | 'notifications';

export type PermissionStatus = 'granted' | 'denied' | 'prompt' | 'not-supported';

export type PlatformType = 'web' | 'mobile';

export interface PermissionInfo {
  type: PermissionType;
  status: PermissionStatus;
  platform: PlatformType;
  title: string;
  description: string;
  rationale: string;
  benefits: string[];
  instructions?: {
    web?: string;
    mobile?: string;
  };
}

export interface PermissionRequestOptions {
  type: PermissionType;
  rationale?: string;
  onSuccess?: () => void;
  onError?: (error: Error) => void;
}

class PermissionManager {
  private platform: PlatformType;
  private permissionCache: Map<PermissionType, PermissionStatus> = new Map();
  private permissionCheckTimestamp: Map<PermissionType, number> = new Map();
  private inFlightChecks: Map<PermissionType, Promise<PermissionStatus>> = new Map();
  private subscribers: Set<() => void> = new Set();

  constructor() {
    this.platform = this.detectPlatform();
    this.initializeCache();
  }

  private detectPlatform(): PlatformType {
    if (platformCapabilities.isNativeAndroid) {
      return 'mobile';
    }
    return 'web';
  }

  private initializeCache(): void {
    // Initialize cache with default values
    this.permissionCache.set('location', 'prompt');
    this.permissionCache.set('notifications', 'prompt');
  }

  private updateCache(type: PermissionType, status: PermissionStatus): void {
    const prev = this.permissionCache.get(type);
    this.permissionCache.set(type, status);
    this.permissionCheckTimestamp.set(type, Date.now());
    // Only notify if status actually transitioned to avoid re-render storms
    if (prev !== status) {
      this.notifySubscribers();
    }
  }

  private notifySubscribers(): void {
    this.subscribers.forEach(sub => sub());
  }

  subscribe(callback: () => void): () => void {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  }

  getPlatform(): PlatformType {
    return this.platform;
  }

  // Get permission information
  getPermissionInfo(type: PermissionType): PermissionInfo {
    const status = this.permissionCache.get(type) || 'prompt';
    
    const permissionMap: Record<PermissionType, Omit<PermissionInfo, 'type'>> = {
      location: {
        status,
        platform: this.platform,
        title: 'Location Access',
        description: 'Access your device location to provide accurate prayer times based on your current position.',
        rationale: 'Siraj needs location access to calculate accurate prayer times for your specific location and provide Qibla direction.',
        benefits: [
          'Accurate prayer times for your location',
          'Automatic Qibla direction',
          'Location-based prayer reminders',
          'Hijri calendar adjustments'
        ],
        instructions: {
          web: 'Click the location icon in your browser address bar and allow location access.',
          mobile: 'Go to Settings → Apps → Siraj → Permissions → Location and allow access.'
        }
      },
      notifications: {
        status,
        platform: this.platform,
        title: 'Notification Access',
        description: 'Receive prayer time reminders and Islamic event notifications.',
        rationale: 'Siraj needs notification access to remind you of prayer times, Ramadan alerts, and important Islamic events.',
        benefits: [
          'Prayer time reminders (Fajr to Isha)',
          'Ramadan countdowns and alerts',
          'Eid greetings and reminders',
          'Friday Surah Al-Kahf alerts',
          'Daily Hadith notifications'
        ],
        instructions: {
          web: 'Click the lock icon in your browser address bar and allow notifications.',
          mobile: 'Go to Settings → Apps → Siraj → Notifications and allow access.'
        }
      }
    };

    return { type, ...permissionMap[type] };
  }

  async getPermissionStatus(type: PermissionType, forceRefresh = false): Promise<PermissionStatus> {
    const lastCheck = this.permissionCheckTimestamp.get(type) || 0;
    const cached = this.permissionCache.get(type);

    // If checked recently (within 60s) and not forced, return cached status immediately
    if (!forceRefresh && cached && (Date.now() - lastCheck < 60000)) {
      return cached;
    }

    if (this.inFlightChecks.has(type)) {
      return this.inFlightChecks.get(type)!;
    }

    const checkPromise = (async () => {
      try {
        let status: PermissionStatus;

        if (type === 'location') {
          status = await this.checkLocationPermission();
        } else if (type === 'notifications') {
          status = await this.checkNotificationPermission();
        } else {
          status = 'not-supported';
        }

        this.updateCache(type, status);
        return status;
      } catch {
        this.updateCache(type, 'denied');
        return 'denied';
      } finally {
        this.inFlightChecks.delete(type);
      }
    })();

    this.inFlightChecks.set(type, checkPromise);
    return checkPromise;
  }

  async requestPermission(type: PermissionType): Promise<boolean> {
    try {
      let granted = false;

      if (type === 'location') {
        granted = await this.requestLocationPermission();
      } else if (type === 'notifications') {
        granted = await this.requestNotificationPermission();
      } else {
        throw new Error(`Unsupported permission type: ${type}`);
      }

      this.updateCache(type, granted ? 'granted' : 'denied');
      return granted;
    } catch {
      this.updateCache(type, 'denied');
      return false;
    }
  }

  // Check location permission
  private async checkLocationPermission(): Promise<PermissionStatus> {
    try {
      const status = await GeolocationService.checkPermissions();
      return status.location as PermissionStatus;
    } catch {
      return 'prompt';
    }
  }

  // Request location permission
  private async requestLocationPermission(): Promise<boolean> {
    try {
      const granted = await GeolocationService.requestPermissions();
      return granted;
    } catch {
      return false;
    }
  }

  // Check notification permission
  private async checkNotificationPermission(): Promise<PermissionStatus> {
    if (this.platform === 'mobile') {
      const status = await unifiedNotifications.getPermissionStatus();
      return status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'prompt';
    } else {
      // Web - check if notifications are supported
      if (!('Notification' in window)) return 'not-supported';
      
      if (Notification.permission === 'granted') return 'granted';
      if (Notification.permission === 'denied') return 'denied';
      
      return 'prompt';
    }
  }

  // Request notification permission
  private async requestNotificationPermission(): Promise<boolean> {
    return await unifiedNotifications.requestPermission();
  }

  // Get all permissions status
  async getAllPermissions(forceRefresh = false): Promise<PermissionInfo[]> {
    const permissions: PermissionInfo[] = [];
    
    for (const type of ['location', 'notifications'] as PermissionType[]) {
      await this.getPermissionStatus(type, forceRefresh);
      permissions.push(this.getPermissionInfo(type));
    }

    return permissions;
  }

  // Open settings
  openSettings(type: PermissionType): void {
    openDeviceAppSettings(type).catch((err) => {
      console.warn('Failed to open app settings:', err);
    });
  }
}

// Singleton instance
export const permissionManager = new PermissionManager();
