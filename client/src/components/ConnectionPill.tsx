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
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span
        role="status"
        aria-live="polite"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          height: 22,
          padding: '0 8px',
          borderRadius: '2px',
          border: `1px solid ${state === 'live' ? 'var(--accent-border)' : state === 'reconnecting' ? 'var(--six)' : 'var(--wicket-border)'}`,
          background:
            state === 'live'
              ? 'var(--accent-soft)'
              : state === 'reconnecting'
                ? 'var(--six-soft)'
                : 'var(--wicket-soft)',
          fontFamily: 'var(--font-mono)',
          fontSize: 10.5,
          fontWeight: 500,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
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
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -6 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            className="mono"
            style={{
              fontSize: 10.5,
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
