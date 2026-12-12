/**
 * Global Pinch-Zoom & Double-Tap Zoom Lock
 *
 * Enumerated zoom-capable surfaces in Siraj today:
 * - None of the current surfaces use native pinch-zoom:
 *   * Quran Mushaf & book readers (QuranReader, InteractiveMushafPage, HadithDetail,
 *     SeerahReader, QisasReader) strictly use Aa typography controls.
 *   * PDF viewers (NativePdfViewer, EnhancedNativePdfViewer) strictly use +/- zoom buttons.
 *
 * Any future surface that intentionally requires pinch-zoom must explicitly opt in
 * with `[data-allow-pinch-zoom="true"]`.
 */

import { platformCapabilities } from './platform-capabilities';

export const ALLOW_PINCH_ZOOM_SELECTOR = '[data-allow-pinch-zoom="true"]';
export const ENUMERATED_PINCH_ZOOM_SURFACES: readonly string[] = [];

export const WEB_ACCESSIBLE_VIEWPORT =
  'width=device-width, initial-scale=1.0, viewport-fit=cover';
export const ANDROID_LOCKED_VIEWPORT =
  'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';

/**
 * Programmatically enforces the pinch-zoom viewport lock on Capacitor Android
 * while keeping static HTML accessible (`user-scalable` unrestricted) on Web.
 */
export function applyNativeAndroidViewportLock(isNativeAndroid: boolean = platformCapabilities.isNativeAndroid): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  const meta = document.querySelector('meta[name="viewport"]');
  if (!meta) return false;
  if (!isNativeAndroid) {
    meta.setAttribute('content', WEB_ACCESSIBLE_VIEWPORT);
    return false;
  }
  meta.setAttribute('content', ANDROID_LOCKED_VIEWPORT);
  return true;
}

let zoomLockInstalled = false;

function isAllowedZoomTarget(target: EventTarget | null): boolean {
  if (!target || typeof Element === 'undefined' || !(target instanceof Element)) {
    return false;
  }
  return Boolean(target.closest(ALLOW_PINCH_ZOOM_SELECTOR));
}

export function installGlobalZoomLock(isNativeAndroid: boolean = platformCapabilities.isNativeAndroid): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => {};
  }
  // Never block standard two-finger pinch-to-zoom or accessibility zoom on Web
  if (!isNativeAndroid) {
    if (document.documentElement.style.touchAction === 'pan-x pan-y') {
      document.documentElement.style.touchAction = '';
    }
    return () => {};
  }
  if (zoomLockInstalled) {
    return () => {};
  }
  zoomLockInstalled = true;

  const handleTouchStart = (e: TouchEvent) => {
    if (e.touches && e.touches.length >= 2 && !isAllowedZoomTarget(e.target)) {
      if (e.cancelable) {
        e.preventDefault();
      }
    }
  };

  const handleTouchMove = (e: TouchEvent) => {
    if (e.touches && e.touches.length >= 2 && !isAllowedZoomTarget(e.target)) {
      if (e.cancelable) {
        e.preventDefault();
      }
    }
  };

  const handleDblClick = (e: MouseEvent) => {
    if (!isAllowedZoomTarget(e.target)) {
      if (e.cancelable) {
        e.preventDefault();
      }
    }
  };

  const handleGesture = (e: Event) => {
    if (!isAllowedZoomTarget(e.target)) {
      if (e.cancelable) {
        e.preventDefault();
      }
    }
  };

  const handleWheel = (e: WheelEvent) => {
    if ((e.ctrlKey || e.metaKey) && !isAllowedZoomTarget(e.target)) {
      if (e.cancelable) {
        e.preventDefault();
      }
    }
  };

  // Disable compositor-thread pinch-zoom on root while keeping single-finger pan-x/pan-y & Aa controls intact
  const prevTouchAction = document.documentElement.style.touchAction;
  document.documentElement.classList.add('siraj-native-zoom-lock');
  document.documentElement.style.touchAction = 'pan-x pan-y';

  document.addEventListener('touchstart', handleTouchStart, { passive: false, capture: true });
  document.addEventListener('touchmove', handleTouchMove, { passive: false, capture: true });
  document.addEventListener('dblclick', handleDblClick, { passive: false, capture: true });
  document.addEventListener('gesturestart', handleGesture, { passive: false, capture: true });
  document.addEventListener('gesturechange', handleGesture, { passive: false, capture: true });
  document.addEventListener('gestureend', handleGesture, { passive: false, capture: true });
  document.addEventListener('wheel', handleWheel, { passive: false, capture: true });

  return () => {
    zoomLockInstalled = false;
    document.documentElement.style.touchAction = prevTouchAction;
    document.removeEventListener('touchstart', handleTouchStart, true);
    document.removeEventListener('touchmove', handleTouchMove, true);
    document.removeEventListener('dblclick', handleDblClick, true);
    document.removeEventListener('gesturestart', handleGesture, true);
    document.removeEventListener('gesturechange', handleGesture, true);
    document.removeEventListener('gestureend', handleGesture, true);
    document.removeEventListener('wheel', handleWheel, true);
  };
}
