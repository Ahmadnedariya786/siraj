import { useCallback, useEffect, useRef, useState } from 'react';
import { useSettings } from '@/contexts/SettingsContext';

export type FadeThroughPhase = 'idle' | 'out' | 'in';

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
 * Coordinates a ghost-free fade-through-scrim switch (80ms out -> swap -> 140ms in).
 * Runs synchronously in a single tick when reduced-motion or Fluid animations are OFF.
 */
export function useFadeThroughSwitch() {
  const { animationEnabled } = useSettings();
  const [phase, setPhase] = useState<FadeThroughPhase>('idle');
  const outTimerRef = useRef<number | null>(null);
  const inTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (outTimerRef.current !== null) {
      window.clearTimeout(outTimerRef.current);
      outTimerRef.current = null;
    }
    if (inTimerRef.current !== null) {
      window.clearTimeout(inTimerRef.current);
      inTimerRef.current = null;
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
        setPhase('idle');
        return;
      }

      setPhase('out');
      outTimerRef.current = window.setTimeout(() => {
        outTimerRef.current = null;
        applyUpdate();
        setPhase('in');
        inTimerRef.current = window.setTimeout(() => {
          inTimerRef.current = null;
          setPhase('idle');
        }, 145);
      }, 80);
    },
    [animationEnabled, clearTimers]
  );

  const phaseClassName =
    phase === 'out'
      ? 'animate-route-scrim-out'
      : phase === 'in'
        ? 'animate-route-scrim-in'
        : '';

  return {
    phase,
    phaseClassName,
    triggerSwitch,
    motionAllowed: isMotionAllowed(animationEnabled),
  };
}
