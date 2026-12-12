import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import { platformCapabilities } from '@/lib/platform-capabilities';

let activeLockCount = 0;
let savedScrollY = 0;
let savedMainScrollTop = 0;
let savedMainOverflowY = '';
let savedMainOverscrollBehavior = '';
let savedHtmlOverflow = '';
let savedHtmlOverscrollBehavior = '';
const activeLockOwners: string[] = [];

export function getActiveModalScrollLockCount(): number {
  return activeLockCount;
}

export function getActiveModalScrollLockOwners(): string[] {
  return [...activeLockOwners];
}

function captureCallerTag(): string {
  try {
    const lines = (new Error().stack || '').split('\n').slice(2, 8);
    const match = lines.find(
      (l) => !l.includes('useModalScrollLock') && !l.includes('lockModalScroll') && !l.includes('react-dom')
    );
    return (match || lines[0] || 'unknown').trim().slice(0, 90);
  } catch {
    return 'unknown';
  }
}

function restoreBackgroundScrollStyles(restoreOffsets: boolean): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const html = document.documentElement;
  const body = document.body;
  const mainEl = document.getElementById('main-content');

  try {
    html.style.overflow = savedHtmlOverflow === 'hidden' ? '' : savedHtmlOverflow;
    html.style.overscrollBehavior = savedHtmlOverscrollBehavior;
    html.removeAttribute('data-modal-scroll-lock');

    body.style.overflow = '';
    body.style.overscrollBehavior = '';
    body.style.paddingRight = '';
    body.classList.remove('modal-scroll-locked');
    body.removeAttribute('data-modal-scroll-lock');

    if (mainEl) {
      mainEl.style.overflowY = savedMainOverflowY === 'hidden' ? '' : savedMainOverflowY;
      mainEl.style.overscrollBehavior = savedMainOverscrollBehavior;
      mainEl.removeAttribute('data-modal-scroll-lock');
    }

    if (restoreOffsets) {
      // Flush layout before restoring exact scroll offset so zero jump occurs
      void html.offsetHeight;
      const prevScrollBehavior = html.style.scrollBehavior;
      html.style.scrollBehavior = 'auto';
      window.scrollTo(0, Number.isFinite(savedScrollY) ? savedScrollY : 0);
      if (mainEl) {
        mainEl.scrollTop = savedMainScrollTop;
      }
      html.style.scrollBehavior = prevScrollBehavior;
    }
  } finally {
    savedHtmlOverflow = '';
    savedHtmlOverscrollBehavior = '';
    savedMainOverflowY = '';
    savedMainOverscrollBehavior = '';
  }
}

/**
 * Unconditionally resets any leftover scroll lock state and DOM attributes.
 * Safe to invoke on app boot, error recovery, or when confirming zero overlays are open.
 */
export function forceResetModalScrollLocks(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  try {
    activeLockCount = 0;
    activeLockOwners.length = 0;
    (window as unknown as Record<string, unknown>).__MODAL_LOCK_OWNERS__ = [];
  } finally {
    restoreBackgroundScrollStyles(false);
  }
}

/**
 * Locks background scrolling on <html>, <body>, and #main-content while preserving
 * the exact scroll offset and restoring it with zero jump on close.
 * Ref-counted so nested overlays keep the background locked until all close.
 */
export function lockModalScroll(ownerLabel?: string): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const tag = ownerLabel || captureCallerTag();
  activeLockOwners.push(tag);
  (window as unknown as Record<string, unknown>).__MODAL_LOCK_OWNERS__ = [...activeLockOwners];

  try {
    if (activeLockCount === 0) {
      const html = document.documentElement;
      const body = document.body;
      const mainEl = document.getElementById('main-content');

      savedScrollY =
        window.scrollY || window.pageYOffset || html.scrollTop || 0;
      const scrollbarWidth = window.innerWidth - html.clientWidth;

      savedHtmlOverflow = html.style.overflow === 'hidden' ? '' : html.style.overflow;
      savedHtmlOverscrollBehavior = html.style.overscrollBehavior;

      html.style.overflow = 'hidden';
      html.style.overscrollBehavior = 'none';
      html.setAttribute('data-modal-scroll-lock', 'true');

      body.style.overflow = 'hidden';
      body.style.overscrollBehavior = 'none';
      if (scrollbarWidth > 0) {
        body.style.paddingRight = `${scrollbarWidth}px`;
      }
      body.classList.add('modal-scroll-locked');
      body.setAttribute('data-modal-scroll-lock', 'true');

      if (mainEl) {
        savedMainScrollTop = mainEl.scrollTop;
        savedMainOverflowY = mainEl.style.overflowY === 'hidden' ? '' : mainEl.style.overflowY;
        savedMainOverscrollBehavior = mainEl.style.overscrollBehavior;
        mainEl.style.overflowY = 'hidden';
        mainEl.style.overscrollBehavior = 'none';
        mainEl.setAttribute('data-modal-scroll-lock', 'true');
      }
    }
    activeLockCount++;
  } catch (err) {
    const idx = activeLockOwners.lastIndexOf(tag);
    if (idx !== -1) activeLockOwners.splice(idx, 1);
    (window as unknown as Record<string, unknown>).__MODAL_LOCK_OWNERS__ = [...activeLockOwners];
    if (activeLockCount === 0) {
      restoreBackgroundScrollStyles(false);
    }
    throw err;
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    try {
      const idx = activeLockOwners.indexOf(tag);
      if (idx !== -1) activeLockOwners.splice(idx, 1);
      (window as unknown as Record<string, unknown>).__MODAL_LOCK_OWNERS__ = [...activeLockOwners];
      activeLockCount = Math.max(0, activeLockCount - 1);
    } finally {
      if (activeLockCount === 0) {
        restoreBackgroundScrollStyles(true);
      }
    }
  };
}

/**
 * Observes a Radix Portal Content element's `data-state` attribute so scroll-lock
 * is active ONLY while the portal content is actually mounted AND open (`data-state !== 'closed'`).
 */
export function useRadixContentScrollLock(
  contentRef: RefObject<HTMLElement | null>,
  ownerLabel?: string
): void {
  const [isOpenState, setIsOpenState] = useState(true);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) {
      setIsOpenState(false);
      return;
    }

    const syncState = () => {
      const state = el.getAttribute('data-state');
      setIsOpenState(state !== 'closed');
    };

    syncState();
    const observer = new MutationObserver(syncState);
    observer.observe(el, { attributes: true, attributeFilter: ['data-state'] });

    return () => {
      observer.disconnect();
    };
  }, [contentRef]);

  useModalScrollLock(isOpenState, undefined, ownerLabel);
}

/**
 * Shared modal scroll-lock hook for every overlay (sheets, dialogs, pickers, drawers).
 * - Locks background (html, body, #main-content) on open and restores exact scroll position on close.
 * - Optionally attaches overscroll-behavior: contain + touch-action: pan-y and boundary
 *   scroll-chaining prevention to the modal's own scrollable container ref.
 */
export function useModalScrollLock(
  isLocked: boolean,
  scrollContainerRef?: RefObject<HTMLElement | null>,
  ownerLabel?: string
): void {
  useLayoutEffect(() => {
    if (!isLocked) return;
    const unlock = lockModalScroll(ownerLabel);
    return () => {
      try {
        unlock();
      } catch {
        forceResetModalScrollLocks();
      }
    };
  }, [isLocked, ownerLabel]);

  useEffect(() => {
    if (!isLocked) return;
    const container = scrollContainerRef?.current;
    if (!container) return;

    const prevOverscroll = container.style.overscrollBehavior;
    const prevTouchAction = container.style.touchAction;
    container.style.overscrollBehavior = 'contain';
    container.style.touchAction = platformCapabilities.isNativeAndroid ? 'pan-y' : 'pan-y pinch-zoom';
    container.setAttribute('data-modal-scroll-container', 'true');

    let touchStartY = 0;

    const findScrollableTarget = (startEl: EventTarget | null, deltaY: number): HTMLElement | null => {
      let node = startEl instanceof HTMLElement ? startEl : null;
      while (node && node !== container) {
        const style = window.getComputedStyle(node);
        const oy = style.overflowY;
        if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 1) {
          const canScrollUp = deltaY < 0 && node.scrollTop > 0;
          const canScrollDown = deltaY > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 1;
          if (canScrollUp || canScrollDown) {
            return node;
          }
        }
        node = node.parentElement;
      }
      return null;
    };

    const onWheel = (e: WheelEvent) => {
      if (findScrollableTarget(e.target, e.deltaY)) {
        e.stopPropagation();
        return;
      }
      const { scrollTop, scrollHeight, clientHeight } = container;
      const isScrollable = scrollHeight > clientHeight + 1;
      if (!isScrollable) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const atTop = scrollTop <= 0 && e.deltaY < 0;
      const atBottom = scrollTop + clientHeight >= scrollHeight - 1 && e.deltaY > 0;
      if (atTop || atBottom) {
        e.preventDefault();
      }
      e.stopPropagation();
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        touchStartY = e.touches[0].clientY;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 0) return;
      const currentY = e.touches[0].clientY;
      const deltaY = touchStartY - currentY; // > 0 means scrolling down
      if (findScrollableTarget(e.target, deltaY)) {
        e.stopPropagation();
        return;
      }
      const { scrollTop, scrollHeight, clientHeight } = container;
      const isScrollable = scrollHeight > clientHeight + 1;
      if (!isScrollable) {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        return;
      }
      const atTop = scrollTop <= 0 && deltaY < 0;
      const atBottom = scrollTop + clientHeight >= scrollHeight - 1 && deltaY > 0;
      if ((atTop || atBottom) && e.cancelable) {
        e.preventDefault();
      }
      e.stopPropagation();
    };

    container.addEventListener('wheel', onWheel, { passive: false });
    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchmove', onTouchMove, { passive: false });

    return () => {
      container.removeEventListener('wheel', onWheel);
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.style.overscrollBehavior = prevOverscroll;
      container.style.touchAction = prevTouchAction;
      container.removeAttribute('data-modal-scroll-container');
    };
  }, [isLocked, scrollContainerRef]);
}

export default useModalScrollLock;
