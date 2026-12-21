import { AnimatePresence, motion } from 'motion/react';
import type { ConnectionState } from '../api/types';
import { DURATION, EASE_OUT } from '../motion/tokens';

interface ConnectionPillProps {
  state: ConnectionState;
  recoveringCount: number;
}

export function ConnectionPill({ state, recoveringCount }: ConnectionPillProps) {
  const color =
    state === 'live' ? 'var(--accent)' : state === 'reconnecting' ? 'var(--six)' : 'var(--wicket)';
  const label =
    state === 'live' ? 'Live' : state === 'reconnecting' ? 'Reconnecting' : 'Offline';

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span
        role="status"
        aria-live="polite"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          height: 24,
          padding: '0 10px',
          borderRadius: '999px',
          background:
            state === 'live'
              ? 'var(--accent-soft)'
              : state === 'reconnecting'
                ? 'var(--six-soft)'
                : 'var(--wicket-soft)',
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: '0.01em',
          color,
        }}
      >
        <span
          className={state === 'live' ? 'live-dot' : undefined}
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            background: color,
            display: 'inline-block',
          }}
        />
        {label}
      </span>
      <AnimatePresence>
        {recoveringCount > 0 && (
          <motion.span
            initial={{ opacity: 0, x: -6, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -6 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            style={{
              fontSize: 11.5,
              fontWeight: 500,
              color: 'var(--six)',
              whiteSpace: 'nowrap',
            }}
          >
            Recovering {recoveringCount} {recoveringCount === 1 ? 'ball' : 'balls'}...
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}
