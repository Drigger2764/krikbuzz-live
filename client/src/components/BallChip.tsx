import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { getBallChipKind, getBallChipLabel } from '../api/scoring';
import type { BallRecord } from '../api/types';
import { DURATION, EASE_OUT, SPRING_CRISP } from '../motion/tokens';

interface BallChipProps {
  ball: BallRecord;
  size?: 'sm' | 'md' | 'lg';
  animateIn?: boolean;
  interactive?: boolean;
}

const KIND_STYLES = {
  wicket: { bg: 'var(--wicket)', color: 'var(--wicket-ink)', border: 'var(--wicket)' },
  six: { bg: 'var(--six)', color: 'var(--six-ink)', border: 'var(--six)' },
  four: { bg: 'var(--accent)', color: 'var(--accent-ink)', border: 'var(--accent)' },
  extra: { bg: 'var(--extra-soft)', color: 'var(--extra)', border: 'var(--extra)' },
  dot: { bg: 'var(--dot)', color: 'var(--dot-ink)', border: 'transparent' },
  run: { bg: 'var(--run-chip-bg)', color: 'var(--run-chip-ink)', border: 'var(--hairline-strong)' },
} as const;

export function BallChip({ ball, size = 'md', animateIn = false, interactive = true }: BallChipProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const kind = getBallChipKind(ball);
  const label = getBallChipLabel(ball);
  const st = KIND_STYLES[kind];

  const dims = size === 'sm' ? { h: 22, minW: 22, fs: 10.5 } : size === 'lg' ? { h: 32, minW: 32, fs: 13 } : { h: 28, minW: 28, fs: 11.5 };

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const chipStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: dims.h,
    minWidth: dims.minW,
    padding: label.length > 1 ? '0 8px' : '0 4px',
    borderRadius: '999px',
    border: `1px solid ${st.border}`,
    background: st.bg,
    color: st.color,
    fontFamily: 'var(--font-sans)',
    fontSize: dims.fs,
    fontWeight: 700,
    lineHeight: 1,
    letterSpacing: '-0.02em',
  } as const;

  const content = (
    <motion.button
      type="button"
      onClick={interactive ? () => setOpen((v) => !v) : undefined}
      onMouseEnter={interactive ? () => setOpen(true) : undefined}
      onMouseLeave={interactive ? () => setOpen(false) : undefined}
      initial={animateIn ? { scale: 0.4, opacity: 0, y: 6 } : false}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      transition={SPRING_CRISP}
      whileTap={interactive ? { scale: 0.92 } : undefined}
      style={chipStyle}
      aria-label={`Over ${ball.over}.${ball.ball_in_over}: ${label}, ${ball.batter} off ${ball.bowler}`}
      aria-expanded={interactive ? open : undefined}
    >
      {label}
    </motion.button>
  );

  if (!interactive) return content;

  return (
    <div ref={wrapRef} style={{ position: 'relative', display: 'inline-flex' }}>
      {content}
      <AnimatePresence>
        {open && (
          <motion.div
            role="tooltip"
            initial={{ opacity: 0, y: 4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: DURATION.instant, ease: EASE_OUT }}
            style={{
              position: 'absolute',
              bottom: 'calc(100% + 6px)',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 60,
              width: 210,
              padding: '8px 10px',
              background: 'var(--surface)',
              border: '1px solid var(--hairline-strong)',
              borderRadius: '3px',
              color: 'var(--ink)',
              pointerEvents: 'none',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                {ball.over - 1}.{ball.ball_in_over} · #{ball.seq}
              </span>
              <span className="mono" style={{ fontSize: 10.5, fontWeight: 600, color: st.bg === 'var(--dot)' ? 'var(--ink-muted)' : st.bg }}>
                {label}
              </span>
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600 }}>
              {ball.batter}
            </div>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginBottom: 4 }}>
              off {ball.bowler}
            </div>
            <div style={{ fontSize: 11, color: 'var(--ink-secondary)', lineHeight: 1.35 }}>
              {ball.commentary || (ball.wicket ? `${ball.wicket_type || 'out'}` : `${ball.runs_bat + ball.extras} run(s)`)}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
