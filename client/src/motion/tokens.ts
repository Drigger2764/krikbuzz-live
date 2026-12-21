import { useEffect, useState } from 'react';

/**
 * Shared motion tokens tuned for fluid, Apple-like responsiveness.
 * Transform and opacity only for steady 60fps.
 */
export const DURATION = {
  instant: 0.14,
  fast: 0.22,
  base: 0.34,
  slow: 0.6,
} as const;

export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
export const EASE_SHARP = [0.4, 0, 0.2, 1] as const;

export const SPRING_CRISP = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.72,
};

export const SPRING_APPLE = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 28,
  mass: 0.85,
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
