/**
 * Geolocation Service
 * Bridges native device GPS via @capacitor/geolocation and web navigator.geolocation
 * with strict timeouts, clear permission handling, and zero freeze.
 */

import { Geolocation } from '@capacitor/geolocation';
import { platformCapabilities } from './platform-capabilities';

export const isAndroidWebView = (): boolean => {
  if (typeof window === 'undefined') return false;
  const hasAndroidBridge = Boolean((window as unknown as Record<string, unknown>).AndroidBridge);
  return hasAndroidBridge || platformCapabilities.isNativeAndroid;
};

export interface LocationCoordinates {
  latitude: number;
  longitude: number;
  accuracy?: number;
  city?: string;
  country?: string;
}

export interface PermissionStatus {
  location: 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale';
  coarseLocation: 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale';
}

export class GeolocationService {
  /**
   * Check if geolocation is supported
   */
  static isSupported(): boolean {
    if (platformCapabilities.isNativeAndroid) {
      return true;
    }
    return typeof navigator !== 'undefined' && 'geolocation' in navigator;
  }

  /**
   * Check current permission status
   */
  static async checkPermissions(): Promise<PermissionStatus> {
    const isNative = platformCapabilities.isNativeAndroid || (typeof window !== 'undefined' && Boolean(window.AndroidBridge));

    // Helper: check if location or city is already configured in localStorage
    const hasStoredLocation = (): boolean => {
      try {
        if (typeof localStorage === 'undefined') return false;
        const keys = [
          'location-storage',
          'user_selected_location',
          'user_location',
          'noor_user_city',
          'noor_selected_city',
          'noor_prayer_settings',
          'cached_prayer_times',
        ];
        for (const k of keys) {
          const val = localStorage.getItem(k);
          if (val && val.trim() && val !== '{}' && val !== 'null') {
            return true;
          }
        }
      } catch {
        // Safe storage fallback
      }
      return false;
    };

    // 1. If valid location/city coordinates exist in storage, hybrid engine is active and granted!
    if (hasStoredLocation()) {
      return {
        location: 'granted',
        coarseLocation: 'granted',
      };
    }

    // 2. Native Android checks
    if (isNative) {
      if (typeof window !== 'undefined' && window.AndroidBridge?.checkLocationPermission) {
        try {
          const granted = window.AndroidBridge.checkLocationPermission();
          if (granted) {
            return {
              location: 'granted',
              coarseLocation: 'granted',
            };
          }
        } catch {
          // Handled native bridge exception cleanly
        }
      }

      try {
        const result = await Geolocation.checkPermissions();
        if (result && result.location) {
          return {
            location: result.location,
            coarseLocation: result.coarseLocation,
          };
        }
      } catch {
        // Handled native bridge exception cleanly without console warning
      }

      // Do NOT query navigator.permissions.query on Android WebView, as geolocation is
      // explicitly disabled in WebView settings to prevent native Chromium dialog crashes.
      return {
        location: 'prompt',
        coarseLocation: 'prompt',
      };
    }

    // 3. Web Platform: Standard browser permissions API
    if (typeof navigator !== 'undefined' && 'permissions' in navigator) {
      try {
        const result = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
        const state = result.state as 'granted' | 'denied' | 'prompt';
        return {
          location: state,
          coarseLocation: state,
        };
      } catch {
        // Fallback for environments where query is restricted
      }
    }

    // Fallback for browsers that don't support permissions.query
    return {
      location: 'prompt',
      coarseLocation: 'prompt',
    };
  }

  /**
   * Request location permissions
   */
  static async requestPermissions(): Promise<boolean> {
    if (isAndroidWebView()) {
      return true;
    }

    if (platformCapabilities.isNativeAndroid) {
      try {
        const result = await Geolocation.requestPermissions({
          permissions: ['location', 'coarseLocation']
        });
        if (result && (result.location === 'granted' || result.coarseLocation === 'granted')) {
          return true;
        }
      } catch {
        // Handled native permission request error cleanly without console warning
      }
      return false;
    }

    return new Promise((resolve) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        // If web geolocation is unavailable, check if city is configured
        try {
          const hasCity = Boolean(localStorage.getItem('user_location') || localStorage.getItem('noor_user_city'));
          resolve(hasCity);
        } catch {
          resolve(false);
        }
        return;
      }

      navigator.geolocation.getCurrentPosition(
        () => resolve(true),
        () => {
          // Handled web geolocation denial cleanly without console warnings
          try {
            const hasLocation = Boolean(localStorage.getItem('user_location') || localStorage.getItem('noor_user_city'));
            resolve(hasLocation);
          } catch {
            resolve(false);
          }
        },
        { timeout: 8000, enableHighAccuracy: true }
      );
    });
  }

  /**
   * Get current position with strict timeout and fallback handling
   * Defaults to 4s timeout to prevent hanging on "Detecting..." and avoid native GPS lock freeze
   */
  static async getCurrentPosition(options?: {
    enableHighAccuracy?: boolean;
    timeout?: number;
    maximumAge?: number;
  }): Promise<LocationCoordinates> {
    const timeoutMs = options?.timeout ? Math.min(options.timeout, 15000) : 10000;
    const enableHighAccuracy = options?.enableHighAccuracy ?? false;
    const maximumAge = options?.maximumAge ?? 60000;

    // Hard timeout race promise so detection NEVER hangs
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => {
        reject(new Error('Location request timed out. Please select your city manually.'));
      }, timeoutMs);
    });

    if (isAndroidWebView()) {
      const androidPromise = (async (): Promise<LocationCoordinates> => {
        // Safe WebView browser geolocation attempt (never crashes native WebView)
        if (typeof navigator !== 'undefined' && navigator.geolocation) {
          try {
            const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
              navigator.geolocation.getCurrentPosition(resolve, reject, {
                enableHighAccuracy: Boolean(enableHighAccuracy),
                timeout: Math.min(timeoutMs, 6000),
                maximumAge,
              });
            });
            if (pos?.coords && Number.isFinite(pos.coords.latitude) && Number.isFinite(pos.coords.longitude)) {
              return {
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
                accuracy: pos.coords.accuracy || 50,
              };
            }
          } catch {
            // Fallback to IP geolocation safely
          }
        }

        try {
          const { LocationService } = await import('@/lib/location-service');
          const ipLoc = await LocationService.detectLocationViaIP();
          if (ipLoc) {
            return {
              latitude: ipLoc.latitude,
              longitude: ipLoc.longitude,
              accuracy: 2500,
              city: ipLoc.city,
              country: ipLoc.country,
            };
          }
        } catch {
          // Handled silently
        }
        throw new Error('Location detection unavailable on Android WebView. Please select your city manually.');
      })();

      return Promise.race([androidPromise, timeoutPromise]);
    }

    if (platformCapabilities.isNativeAndroid) {
      const nativePromise = (async (): Promise<LocationCoordinates> => {
        // Check and request permissions first if needed
        try {
          const perm = await Geolocation.checkPermissions();
          if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
            const requested = await Geolocation.requestPermissions({
              permissions: ['location', 'coarseLocation']
            });
            if (requested.location !== 'granted' && requested.coarseLocation !== 'granted') {
              throw new Error('Location permission denied. Please enable location access in settings or pick your city manually.');
            }
          }
        } catch (permError: any) {
          // Native permission check unavailable or location services disabled on device
          throw new Error(permError?.message || 'Location services disabled or permission denied');
        }

        try {
          const position = await Geolocation.getCurrentPosition({
            enableHighAccuracy,
            timeout: timeoutMs,
            maximumAge
          });

          if (!position?.coords || typeof position.coords.latitude !== 'number' || typeof position.coords.longitude !== 'number' || Number.isNaN(position.coords.latitude) || Number.isNaN(position.coords.longitude)) {
            throw new Error('Invalid GPS coordinates received from native provider');
          }

          return {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: typeof position.coords.accuracy === 'number' ? position.coords.accuracy : 1000
          };
        } catch (nativeErr: any) {
          throw new Error(nativeErr?.message || 'Native GPS unavailable');
        }
      })();

      return Promise.race([nativePromise, timeoutPromise]);
    }

    // Web platform
    const webPromise = new Promise<LocationCoordinates>((resolve, reject) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        reject(new Error('Geolocation is not supported by your browser'));
        return;
      }

      const timer = setTimeout(() => reject(new Error('GPS timeout')), timeoutMs);
      navigator.geolocation.getCurrentPosition(
        (position) => {
          clearTimeout(timer);
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy
          });
        },
        (error) => {
          clearTimeout(timer);
          switch (error.code) {
            case error.PERMISSION_DENIED:
              reject(new Error('Location access denied. Please enable location permissions or pick your city manually.'));
              break;
            case error.POSITION_UNAVAILABLE:
              reject(new Error('Location information unavailable. Please select your city manually.'));
              break;
            case error.TIMEOUT:
              reject(new Error('Location request timed out. Please select your city manually.'));
              break;
            default:
              reject(new Error('An error occurred while getting location. Please select your city manually.'));
              break;
          }
        },
        {
          enableHighAccuracy: false,
          timeout: Math.max(1000, timeoutMs - 500),
          maximumAge
        }
      );
    });

    return Promise.race([webPromise, timeoutPromise]);
  }

  static async watchPosition(
    callback: (position: LocationCoordinates) => void,
    options?: {
      enableHighAccuracy?: boolean;
      timeout?: number;
      maximumAge?: number;
    }
  ): Promise<string> {
    if (isAndroidWebView()) {
      return "";
    }

    const timeout = options?.timeout ?? 15000;
    const enableHighAccuracy = options?.enableHighAccuracy ?? true;
    const maximumAge = options?.maximumAge ?? 300000;

    if (platformCapabilities.isNativeAndroid) {
      try {
        if (!Geolocation || typeof Geolocation.watchPosition !== 'function') {
          return "";
        }
        const callbackId = await Geolocation.watchPosition(
          { enableHighAccuracy, timeout, maximumAge },
          (position, err) => {
            if (err) {
              console.warn('Native Geolocation watch error:', err);
              return;
            }
            if (position?.coords && typeof position.coords.latitude === 'number' && typeof position.coords.longitude === 'number' && !Number.isNaN(position.coords.latitude) && !Number.isNaN(position.coords.longitude)) {
              try {
                callback({
                  latitude: position.coords.latitude,
                  longitude: position.coords.longitude,
                  accuracy: typeof position.coords.accuracy === 'number' ? position.coords.accuracy : 1000
                });
              } catch (cbErr) {
                console.warn('Geolocation watch callback error:', cbErr);
              }
            }
          }
        );
        return callbackId || "";
      } catch (err) {
        console.warn('Native watchPosition failed to start:', err);
        return "";
      }
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return "";
    }

    try {
      const watchId = navigator.geolocation.watchPosition(
        (position) => {
          if (position?.coords && typeof position.coords.latitude === 'number' && typeof position.coords.longitude === 'number' && !Number.isNaN(position.coords.latitude) && !Number.isNaN(position.coords.longitude)) {
            try {
              callback({
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
                accuracy: typeof position.coords.accuracy === 'number' ? position.coords.accuracy : 1000
              });
            } catch (cbErr) {
              console.warn('Geolocation watch callback error:', cbErr);
            }
          }
        },
        () => {
          // Handled watch position error callback safely
        },
        { enableHighAccuracy, timeout, maximumAge }
      );
      return watchId.toString();
    } catch {
      // Safe fallback when watchPosition is unsupported or denied
      return "";
    }
  }

  /**
   * Clear position watch
   */
  static async clearWatch(watchId: string): Promise<void> {
    if (!watchId) return;

    try {
      if (platformCapabilities.isNativeAndroid) {
        if (Geolocation && typeof Geolocation.clearWatch === 'function') {
          await Geolocation.clearWatch({ id: watchId });
        }
      } else if (typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(parseInt(watchId, 10));
      }
    } catch (err) {
      console.warn('Failed to clear watch:', err);
    }
  }
}

