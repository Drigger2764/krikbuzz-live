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
      className="card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '12px 18px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="eyebrow" style={{ minWidth: 62 }}>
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
                style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}
              >
                New over starting…
              </motion.span>
            ) : (
              currentOverBalls.map((ball) => (
                <BallChip key={ball.seq} ball={ball} size="md" animateIn />
              ))
            )}
          </AnimatePresence>
        </div>

        <span className="tabular" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink-secondary)' }}>
          {currentOverBalls.reduce((s, b) => s + b.runs_bat + b.extras, 0)} runs
        </span>
      </div>

      {recentOvers.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 18px',
            borderTop: '1px solid var(--hairline)',
            background: 'var(--surface-2)',
            overflowX: 'auto',
          }}
        >
          <span className="eyebrow" style={{ flexShrink: 0, marginRight: 2 }}>
            Recent
          </span>
          <AnimatePresence initial={false}>
            {recentOvers.map((ov) => (
              <motion.div
                key={`ov-${ov.innings}-${ov.over}`}
                layout
                initial={{ opacity: 0, x: -12, scale: 0.94 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                transition={{ duration: DURATION.base, ease: EASE_OUT }}
                className="tabular"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 10px',
                  background: 'var(--surface)',
                  border: '1px solid var(--hairline)',
                  borderRadius: '999px',
                  flexShrink: 0,
                  fontSize: 12,
                }}
              >
                <span style={{ color: 'var(--ink-muted)' }}>Ov {ov.over}</span>
                <span style={{ fontWeight: 700, color: ov.runs >= 11 ? 'var(--six)' : 'var(--ink)' }}>
                  {ov.runs}
                </span>
                {ov.wickets > 0 && (
                  <span style={{ color: 'var(--wicket)', fontWeight: 700 }}>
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
