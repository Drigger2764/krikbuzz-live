import { AnimatePresence, motion } from 'motion/react';
import type { LeaderboardEntry } from '../api/types';
import { DURATION, EASE_OUT, SPRING_CRISP } from '../motion/tokens';

interface LeaderboardProps {
  entries: LeaderboardEntry[];
  deltas: Record<number, number>;
  myUserId?: number;
}

export function Leaderboard({ entries, deltas, myUserId }: LeaderboardProps) {
  const myRow = myUserId ? entries.find((e) => e.userId === myUserId) ?? null : null;

  if (entries.length === 0) {
    return (
      <div
        style={{
          border: '1px solid var(--hairline)',
          background: 'var(--surface)',
          padding: '20px 14px',
          textAlign: 'center',
          color: 'var(--ink-muted)',
        }}
      >
        <div className="eyebrow" style={{ marginBottom: 4 }}>Leaderboard</div>
        No scored predictions yet. Pick an over bucket to enter.
      </div>
    );
  }

  return (
    <section
      aria-label="Prediction leaderboard"
      style={{
        border: '1px solid var(--hairline)',
        background: 'var(--surface)',
        borderRadius: '2px',
        overflow: 'hidden',
      }}
    >
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          padding: '9px 14px',
          background: 'var(--surface-2)',
          borderBottom: '1px solid var(--hairline)',
        }}
      >
        <span className="eyebrow">Leaderboard</span>
        <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
          10 exact · 3 near
        </span>
      </header>

      {/* Pinned highlight row for signed-in user */}
      {myRow && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '38px 1fr auto',
            alignItems: 'center',
            gap: 10,
            padding: '9px 14px',
            background: 'var(--accent-soft)',
            borderBottom: '1px solid var(--accent-border)',
          }}
        >
          <span className="display-num" style={{ fontSize: 18, fontWeight: 700, color: 'var(--accent)' }}>
            #{myRow.rank}
          </span>
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 700 }}>
              {myRow.name} <span className="mono" style={{ fontSize: 10, color: 'var(--accent)' }}>(YOU)</span>
            </div>
            <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
              {myRow.hits} exact · {myRow.nears} near
            </div>
          </div>
          <span className="display-num" style={{ fontSize: 22, fontWeight: 800, color: 'var(--accent)' }}>
            {myRow.points}
          </span>
        </div>
      )}

      <div>
        {entries.map((entry) => {
          const isMe = entry.userId === myUserId;
          const delta = deltas[entry.userId];
          return (
            <motion.div
              key={entry.userId}
              layout
              transition={SPRING_CRISP}
              style={{
                position: 'relative',
                display: 'grid',
                gridTemplateColumns: '38px 1fr auto',
                alignItems: 'center',
                gap: 10,
                padding: '9px 14px',
                borderBottom: '1px solid var(--hairline)',
                background: isMe ? 'var(--accent-soft)' : 'transparent',
              }}
            >
              <span
                className="mono"
                style={{
                  fontSize: 12,
                  fontWeight: entry.rank <= 3 ? 700 : 500,
                  color: entry.rank === 1 ? 'var(--six)' : 'var(--ink-muted)',
                }}
              >
                {entry.rank}
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: isMe ? 700 : 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {entry.name}
                </div>
                <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                  {entry.hits} exact · {entry.nears} near · {entry.totalPredictions} picks
                </div>
              </div>
              <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <AnimatePresence>
                  {typeof delta === 'number' && delta > 0 && (
                    <motion.span
                      key={`d-${entry.userId}-${entry.points}`}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: -12 }}
                      exit={{ opacity: 0, y: -22 }}
                      transition={{ duration: DURATION.slow, ease: EASE_OUT }}
                      className="mono"
                      style={{
                        position: 'absolute',
                        right: 34,
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: delta === 10 ? 'var(--accent)' : 'var(--six)',
                        pointerEvents: 'none',
                      }}
                    >
                      +{delta}
                    </motion.span>
                  )}
                </AnimatePresence>
                <span className="display-num" style={{ fontSize: 22, fontWeight: 700 }}>
                  {entry.points}
                </span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
