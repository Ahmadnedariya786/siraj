import { useCallback, useEffect, useRef, useState } from 'react';
import { useSettings } from '@/contexts/SettingsContext';

export type FadeThroughPhase = 'idle' | 'out' | 'swap' | 'in';

export function isMotionAllowed(animationEnabled: boolean): boolean {
  if (!animationEnabled) return false;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return false;
    }
  }
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (
      root.getAttribute('data-animations') === 'off' ||
      root.classList.contains('no-animations')
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Coordinates a strict ghost-free fade-through-scrim switch:
 *   80ms out-complete -> 0-opacity swap frame (key bump) -> 140ms new-in -> idle.
 * Transient scrim (`isScrimVisible`) is active ONLY during the 80ms out-phase.
 * Runs synchronously in a single tick when reduced-motion or Fluid animations are OFF.
 */
export function useFadeThroughSwitch() {
  const { animationEnabled } = useSettings();
  const [phase, setPhase] = useState<FadeThroughPhase>('idle');
  const [switchKey, setSwitchKey] = useState(0);
  const outTimerRef = useRef<number | null>(null);
  const inTimerRef = useRef<number | null>(null);
  const raf1Ref = useRef<number | null>(null);
  const raf2Ref = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (outTimerRef.current !== null) {
      window.clearTimeout(outTimerRef.current);
      outTimerRef.current = null;
    }
    if (inTimerRef.current !== null) {
      window.clearTimeout(inTimerRef.current);
      inTimerRef.current = null;
    }
    if (raf1Ref.current !== null) {
      cancelAnimationFrame(raf1Ref.current);
      raf1Ref.current = null;
    }
    if (raf2Ref.current !== null) {
      cancelAnimationFrame(raf2Ref.current);
      raf2Ref.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const triggerSwitch = useCallback(
    (applyUpdate: () => void) => {
      clearTimers();

      if (!isMotionAllowed(animationEnabled)) {
        applyUpdate();
        setSwitchKey((k) => k + 1);
        setPhase('idle');
        return;
      }

      setPhase('out');
      // Wait for CSS out-animation first paint frame, then 84ms so opacity:0 completes before swap
      raf1Ref.current = requestAnimationFrame(() => {
        raf1Ref.current = null;
        outTimerRef.current = window.setTimeout(() => {
          outTimerRef.current = null;
          setPhase('swap');
          applyUpdate();
          setSwitchKey((k) => k + 1);
          raf2Ref.current = requestAnimationFrame(() => {
            raf2Ref.current = null;
            setPhase('in');
            inTimerRef.current = window.setTimeout(() => {
              inTimerRef.current = null;
              setPhase('idle');
            }, 145);
          });
        }, 84);
      });
    },
    [animationEnabled, clearTimers]
  );

  const phaseClassName =
    phase === 'out'
      ? 'animate-route-scrim-out'
      : phase === 'swap'
        ? 'animate-route-scrim-hold-zero'
        : phase === 'in'
          ? 'animate-route-scrim-in'
          : '';

  return {
    phase,
    phaseClassName,
    switchKey,
    isScrimVisible: phase === 'out',
    triggerSwitch,
    motionAllowed: isMotionAllowed(animationEnabled),
  };
}
