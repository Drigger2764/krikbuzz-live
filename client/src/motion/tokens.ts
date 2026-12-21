import { useEffect, useState } from 'react';

/**
 * Shared motion tokens for Krikbuzz Live.
 * Four durations (120 / 200 / 320 / 600ms), two easings, one crisp spring.
 * All animations strictly stick to transform and opacity.
 */
export const DURATION = {
  instant: 0.12,
  fast: 0.2,
  base: 0.32,
  slow: 0.6,
} as const;

export const EASE_OUT = [0.16, 1, 0.3, 1] as const;
export const EASE_SHARP = [0.4, 0, 0.2, 1] as const;

export const SPRING_CRISP = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 32,
  mass: 0.7,
};

export function useReducedMotionPref(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return reduced;
}
