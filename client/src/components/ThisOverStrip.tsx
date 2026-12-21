import { AnimatePresence, motion } from 'motion/react';
import type { BallRecord, OverSummary } from '../api/types';
import { DURATION, EASE_OUT } from '../motion/tokens';
import { BallChip } from './BallChip';

interface ThisOverStripProps {
  currentOverNumber: number;
  currentOverBalls: BallRecord[];
  overSummaries: OverSummary[];
}

export function ThisOverStrip({
  currentOverNumber,
  currentOverBalls,
  overSummaries,
}: ThisOverStripProps) {
  const recentOvers = overSummaries.slice(-4).reverse();

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        border: '1px solid var(--hairline)',
        borderRadius: '2px',
        background: 'var(--surface)',
      }}
    >
      {/* Active over chips */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '10px 14px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="eyebrow" style={{ minWidth: 70 }}>
            Over {currentOverNumber}
          </span>
          <AnimatePresence mode="popLayout">
            {currentOverBalls.length === 0 ? (
              <motion.span
                key={`empty-${currentOverNumber}`}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                transition={{ duration: DURATION.fast, ease: EASE_OUT }}
                className="mono"
                style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}
              >
                New over starting...
              </motion.span>
            ) : (
              currentOverBalls.map((ball) => (
                <BallChip key={ball.seq} ball={ball} size="md" animateIn />
              ))
            )}
          </AnimatePresence>
        </div>

        <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
          {currentOverBalls.reduce((s, b) => s + b.runs_bat + b.extras, 0)} runs
        </span>
      </div>

      {/* Over history rail */}
      {recentOvers.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '7px 14px',
            borderTop: '1px solid var(--hairline)',
            background: 'var(--bg)',
            overflowX: 'auto',
          }}
        >
          <span className="eyebrow" style={{ flexShrink: 0, marginRight: 4 }}>
            History
          </span>
          <AnimatePresence initial={false}>
            {recentOvers.map((ov) => (
              <motion.div
                key={`ov-${ov.innings}-${ov.over}`}
                layout
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: DURATION.base, ease: EASE_OUT }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '3px 8px',
                  border: '1px solid var(--hairline)',
                  background: 'var(--surface)',
                  borderRadius: '2px',
                  flexShrink: 0,
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                }}
              >
                <span style={{ color: 'var(--ink-muted)' }}>Ov {ov.over}</span>
                <span style={{ fontWeight: 600, color: ov.runs >= 11 ? 'var(--six)' : 'var(--ink)' }}>
                  {ov.runs}
                </span>
                {ov.wickets > 0 && (
                  <span style={{ color: 'var(--wicket)', fontWeight: 600 }}>
                    {ov.wickets}W
                  </span>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
