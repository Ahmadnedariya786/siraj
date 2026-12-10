import { Capacitor } from '@capacitor/core';

/**
 * Siraj — Central Platform Capability Layer
 *
 * Single source of truth for runtime platform & browser capability detection.
 * Powered exclusively by `Capacitor.isNativePlatform()` and pure browser feature
 * detection — ZERO User-Agent sniffing.
 */

export const ANDROID_APK_RELEASE_URL =
  'https://github.com/Ahmadnedariya786/siraj/releases/tag/nightly';

export interface PlatformCapabilities {
  readonly isNativeAndroid: boolean;
  readonly isWeb: boolean;
  readonly supportsWidgets: boolean;
  readonly supportsExactAlarms: boolean;
  readonly supportsOtaApk: boolean;
  readonly supportsLauncherAlias: boolean;
  readonly supportsMediaStore: boolean;
  readonly supportsHaptics: boolean;
  readonly supportsShareFiles: boolean;
  readonly supportsMediaSession: boolean;
  readonly supportsDeviceOrientation: boolean;
  supportsMediaRecorder(mimeType?: string): boolean;
}

/**
 * Pure feature detection for MediaRecorder and optional MIME type support.
 */
export function supportsMediaRecorder(mimeType?: string): boolean {
  if (
    typeof MediaRecorder === 'undefined' ||
    typeof MediaRecorder.isTypeSupported !== 'function'
  ) {
    return false;
  }
  if (!mimeType) {
    return true;
  }
  try {
    return MediaRecorder.isTypeSupported(mimeType);
  } catch {
    return false;
  }
}

/**
 * Pure feature detection for iOS Safari's explicit DeviceOrientation permission gate.
 */
export function canRequestDeviceOrientationPermission(): boolean {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
    return false;
  }
  const ctor = window.DeviceOrientationEvent as unknown as {
    requestPermission?: () => Promise<string>;
  };
  return typeof ctor?.requestPermission === 'function';
}

/**
 * Evaluates a fresh snapshot of platform capabilities from runtime state.
 * Useful both at runtime and in unit tests when `Capacitor.isNativePlatform` is stubbed.
 */
export function getPlatformCapabilities(overrideNative?: boolean): PlatformCapabilities {
  const native =
    typeof overrideNative === 'boolean'
      ? overrideNative
      : Capacitor.isNativePlatform();
  const web = !native;

  const hasVibrate =
    typeof navigator !== 'undefined' && 'vibrate' in navigator;
  const hasShareFiles =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function';
  const hasMediaSession =
    typeof navigator !== 'undefined' && 'mediaSession' in navigator;
  const hasDeviceOrientation =
    typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;

  return {
    isNativeAndroid: native,
    isWeb: web,
    supportsWidgets: native,
    supportsExactAlarms: native,
    supportsOtaApk: native,
    supportsLauncherAlias: native,
    supportsMediaStore: native,
    supportsHaptics: native || hasVibrate,
    supportsShareFiles: hasShareFiles,
    supportsMediaSession: hasMediaSession,
    supportsDeviceOrientation: hasDeviceOrientation,
    supportsMediaRecorder,
  };
}

/**
 * Live getter-backed capability facade so consumers reading properties
 * always reflect the current `Capacitor.isNativePlatform()` state.
 */
export const platformCapabilities: PlatformCapabilities = {
  get isNativeAndroid(): boolean {
    return Capacitor.isNativePlatform();
  },
  get isWeb(): boolean {
    return !Capacitor.isNativePlatform();
  },
  get supportsWidgets(): boolean {
    return Capacitor.isNativePlatform();
  },
  get supportsExactAlarms(): boolean {
    return Capacitor.isNativePlatform();
  },
  get supportsOtaApk(): boolean {
    return Capacitor.isNativePlatform();
  },
  get supportsLauncherAlias(): boolean {
    return Capacitor.isNativePlatform();
  },
  get supportsMediaStore(): boolean {
    return Capacitor.isNativePlatform();
  },
  get supportsHaptics(): boolean {
    return (
      Capacitor.isNativePlatform() ||
      (typeof navigator !== 'undefined' && 'vibrate' in navigator)
    );
  },
  get supportsShareFiles(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function'
    );
  },
  get supportsMediaSession(): boolean {
    return typeof navigator !== 'undefined' && 'mediaSession' in navigator;
  },
  get supportsDeviceOrientation(): boolean {
    return typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
  },
  supportsMediaRecorder,
};

export const isNativeAndroid: boolean = platformCapabilities.isNativeAndroid;
export const isWeb: boolean = platformCapabilities.isWeb;
export const supportsWidgets: boolean = platformCapabilities.supportsWidgets;
export const supportsExactAlarms: boolean = platformCapabilities.supportsExactAlarms;
export const supportsOtaApk: boolean = platformCapabilities.supportsOtaApk;
export const supportsLauncherAlias: boolean = platformCapabilities.supportsLauncherAlias;
export const supportsMediaStore: boolean = platformCapabilities.supportsMediaStore;
export const supportsHaptics: boolean = platformCapabilities.supportsHaptics;
export const supportsShareFiles: boolean = platformCapabilities.supportsShareFiles;
export const supportsMediaSession: boolean = platformCapabilities.supportsMediaSession;
export const supportsDeviceOrientation: boolean =
  platformCapabilities.supportsDeviceOrientation;

/**
 * Checks if any video recording MIME type is supported by MediaRecorder for Clip Studio.
 */
export function hasSupportedClipVideoRecorder(): boolean {
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp9,opus',
    'video/webm',
    'video/mp4',
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  ];
  return candidates.some((mime) => supportsMediaRecorder(mime));
}

/**
 * Triggers a Safari-safe web vibration pulse (15ms default) when supported,
 * and silently no-ops on browsers without `navigator.vibrate`.
 */
export function triggerWebVibrate(pattern: number | number[] = 15): boolean {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.vibrate !== 'function'
  ) {
    return false;
  }
  try {
    return navigator.vibrate(pattern);
  } catch {
    return false;
  }
}

/**
 * Web export helper: uses `navigator.share({ files })` when `navigator.canShare({ files })`
 * is supported, otherwise triggers a direct `<a download>` preserving the filename.
 */
export async function exportWebFileWithShareFallback(params: {
  blob: Blob;
  filename: string;
  mimeType: string;
  title?: string;
  text?: string;
}): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const { blob, filename, mimeType, title, text } = params;

  if (
    platformCapabilities.supportsShareFiles &&
    typeof File !== 'undefined'
  ) {
    try {
      const file = new File([blob], filename, { type: mimeType });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          ...(title ? { title } : {}),
          ...(text ? { text } : {}),
        });
        return 'shared';
      }
    } catch (err) {
      if (
        err instanceof DOMException &&
        (err.name === 'AbortError' || err.name === 'NotAllowedError')
      ) {
        return 'cancelled';
      }
      // Fall through to direct browser download
    }
  }

  const blobUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return 'downloaded';
  } finally {
    setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
  }
}
