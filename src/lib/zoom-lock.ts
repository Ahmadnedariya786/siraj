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

export const ALLOW_PINCH_ZOOM_SELECTOR = '[data-allow-pinch-zoom="true"]';
export const ENUMERATED_PINCH_ZOOM_SURFACES: readonly string[] = [];

let zoomLockInstalled = false;

function isAllowedZoomTarget(target: EventTarget | null): boolean {
  if (!target || typeof Element === 'undefined' || !(target instanceof Element)) {
    return false;
  }
  return Boolean(target.closest(ALLOW_PINCH_ZOOM_SELECTOR));
}

export function installGlobalZoomLock(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => {};
  }
  if (zoomLockInstalled) {
    return () => {};
  }
  zoomLockInstalled = true;

  const handleTouchMove = (e: TouchEvent) => {
    if (e.touches && e.touches.length > 1 && !isAllowedZoomTarget(e.target)) {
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

  document.addEventListener('touchmove', handleTouchMove, { passive: false, capture: true });
  document.addEventListener('dblclick', handleDblClick, { passive: false, capture: true });
  document.addEventListener('gesturestart', handleGesture, { passive: false, capture: true });
  document.addEventListener('gesturechange', handleGesture, { passive: false, capture: true });
  document.addEventListener('gestureend', handleGesture, { passive: false, capture: true });
  document.addEventListener('wheel', handleWheel, { passive: false, capture: true });

  return () => {
    zoomLockInstalled = false;
    document.removeEventListener('touchmove', handleTouchMove, true);
    document.removeEventListener('dblclick', handleDblClick, true);
    document.removeEventListener('gesturestart', handleGesture, true);
    document.removeEventListener('gesturechange', handleGesture, true);
    document.removeEventListener('gestureend', handleGesture, true);
    document.removeEventListener('wheel', handleWheel, true);
  };
}
