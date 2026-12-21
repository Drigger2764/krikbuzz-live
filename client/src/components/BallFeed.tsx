import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { BallRecord } from '../api/types';
import { DURATION, EASE_OUT, useReducedMotionPref } from '../motion/tokens';
import { BallChip } from './BallChip';
import { ArrowUpIcon } from './Icons';

interface BallFeedProps {
  balls: BallRecord[];
  onSelectPlayerName?: (name: string) => void;
}

export function BallFeed({ balls, onSelectPlayerName }: BallFeedProps) {
  const reduced = useReducedMotionPref();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrolledAway, setScrolledAway] = useState(false);

  // Reverse chronological (latest delivery at top).
  const ordered = [...balls].reverse().slice(0, 60);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => setScrolledAway(el.scrollTop > 140);
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const jumpToLive = () => {
    scrollRef.current?.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };

  if (ordered.length === 0) {
    return (
      <div
        style={{
          padding: '28px 16px',
          border: '1px solid var(--hairline)',
          background: 'var(--surface)',
          textAlign: 'center',
          color: 'var(--ink-muted)',
        }}
      >
        <div className="eyebrow" style={{ marginBottom: 4 }}>Ball-by-ball</div>
        <div>Waiting for the first delivery to be bowled.</div>
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', border: '1px solid var(--hairline)', background: 'var(--surface)', borderRadius: '2px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '9px 14px',
          borderBottom: '1px solid var(--hairline)',
          background: 'var(--surface-2)',
        }}
      >
        <span className="eyebrow">Commentary Feed</span>
        <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
          {balls.length} {balls.length === 1 ? 'delivery' : 'deliveries'}
        </span>
      </div>

      <div
        ref={scrollRef}
        style={{
          maxHeight: 460,
          overflowY: 'auto',
          overscrollBehavior: 'contain',
        }}
      >
        <AnimatePresence initial={false}>
          {ordered.map((ball, idx) => (
            <motion.article
              key={`${ball.match_id}-${ball.seq}`}
              initial={idx === 0 && !reduced ? { opacity: 0, y: -10 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: DURATION.base, ease: EASE_OUT }}
              style={{
                display: 'grid',
                gridTemplateColumns: '52px 44px 1fr',
                gap: 10,
                alignItems: 'start',
                padding: '10px 14px',
                borderBottom: '1px solid var(--hairline)',
                background: ball.wicket
                  ? 'var(--wicket-soft)'
                  : ball.runs_bat === 6 && !ball.extra_type
                    ? 'var(--six-soft)'
                    : 'transparent',
              }}
            >
              <div className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)', paddingTop: 4 }}>
                {ball.over - 1}.{ball.ball_in_over}
              </div>

              <div style={{ paddingTop: 1 }}>
                <BallChip ball={ball} size="sm" interactive />
              </div>

              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)', marginBottom: 3 }}>
                  <button
                    type="button"
                    onClick={() => onSelectPlayerName?.(ball.bowler)}
                    style={{ textDecoration: 'underline', textDecorationColor: 'var(--hairline-strong)', textUnderlineOffset: 2 }}
                  >
                    {ball.bowler}
                  </button>
                  <span style={{ color: 'var(--ink-muted)', fontWeight: 400 }}> to </span>
                  <button
                    type="button"
                    onClick={() => onSelectPlayerName?.(ball.batter)}
                    style={{ textDecoration: 'underline', textDecorationColor: 'var(--hairline-strong)', textUnderlineOffset: 2 }}
                  >
                    {ball.batter}
                  </button>
                  <span className="mono" style={{ fontSize: 10, color: 'var(--ink-muted)', marginLeft: 8 }}>
                    #{ball.seq}
                  </span>
                </div>

                {ball.commentary ? (
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: DURATION.fast, ease: EASE_OUT }}
                    style={{
                      margin: 0,
                      fontSize: 12.5,
                      color: 'var(--ink-secondary)',
                      lineHeight: 1.4,
                    }}
                  >
                    {ball.commentary}
                  </motion.p>
                ) : (
                  <div
                    className="skeleton"
                    aria-label="Loading commentary"
                    style={{ height: 13, width: '78%', marginTop: 3 }}
                  />
                )}
              </div>
            </motion.article>
          ))}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {scrolledAway && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: DURATION.instant, ease: EASE_OUT }}
            onClick={jumpToLive}
            className="btn btn-primary btn-sm"
            style={{
              position: 'absolute',
              bottom: 12,
              right: 12,
              zIndex: 10,
            }}
          >
            <ArrowUpIcon size={12} />
            Jump to live
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
