import { useCallback, useRef, useState } from 'react';

/**
 * Throttled aria-live="polite" announcer so screen readers receive wickets,
 * milestones, and over ends cleanly without getting flooded during bursts.
 */
export function useAriaLive(minGapMs = 2000) {
  const [announcement, setAnnouncement] = useState('');
  const lastSpokenRef = useRef(0);

  const announce = useCallback(
    (text: string, priority = false) => {
      const now = Date.now();
      if (!priority && now - lastSpokenRef.current < minGapMs) return;
      lastSpokenRef.current = now;
      // Clear first so identical consecutive strings still re-trigger AT.
      setAnnouncement('');
      requestAnimationFrame(() => setAnnouncement(text));
    },
    [minGapMs]
  );

  return { announcement, announce };
}
