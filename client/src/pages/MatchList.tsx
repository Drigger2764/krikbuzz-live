import { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { apiFetch } from '../api/client';
import { getTeamAbbr } from '../api/scoring';
import type { MatchSummary } from '../api/types';
import { DURATION, EASE_OUT, SPRING_APPLE } from '../motion/tokens';
import { ChevronRightIcon, RefreshIcon, UsersIcon } from '../components/Icons';

interface MatchListProps {
  onSelectMatch: (id: string) => void;
}

export function MatchList({ onSelectMatch }: MatchListProps) {
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<{ matches: MatchSummary[] }>('/api/matches');
      setMatches(res.matches);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load fixtures');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 6000);
    return () => clearInterval(id);
  }, [load]);

  return (
    <main className="container" style={{ paddingTop: 32, paddingBottom: 56 }}>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: DURATION.base, ease: EASE_OUT }}
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          marginBottom: 24,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <div className="eyebrow" style={{ marginBottom: 4 }}>Today&apos;s Slate</div>
          <h1
            style={{
              margin: 0,
              fontFamily: 'var(--font-display)',
              fontSize: 'clamp(30px, 4.5vw, 44px)',
              fontWeight: 700,
              letterSpacing: '-0.035em',
              lineHeight: 1.05,
            }}
          >
            Matches
          </h1>
        </div>
        <button type="button" className="btn btn-sm" onClick={() => { setLoading(true); void load(); }}>
          <RefreshIcon size={13} /> Refresh
        </button>
      </motion.div>

      {loading && matches.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {[1, 2, 3].map((k) => (
            <div key={k} className="skeleton" style={{ height: 118, borderRadius: 20 }} />
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="card"
          style={{
            padding: 24,
            borderColor: 'var(--wicket-border)',
            background: 'var(--wicket-soft)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <span style={{ color: 'var(--wicket)', fontSize: 13.5, fontWeight: 500 }}>{error}</span>
          <button type="button" className="btn btn-sm" onClick={() => void load()}>
            Retry
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {matches.map((m, idx) => {
            const isLive = m.status === 'live';
            return (
              <motion.button
                key={m.id}
                type="button"
                initial={{ opacity: 0, y: 14, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: DURATION.base, delay: idx * 0.055, ease: EASE_OUT }}
                whileHover={{ y: -2, scale: 1.004 }}
                whileTap={{ scale: 0.988 }}
                onClick={() => onSelectMatch(m.id)}
                className="card"
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr auto',
                  gap: 20,
                  alignItems: 'center',
                  padding: '22px 24px',
                  textAlign: 'left',
                  borderRadius: '20px',
                  boxShadow: isLive ? 'var(--shadow-md)' : 'var(--shadow-sm)',
                  borderColor: isLive ? 'var(--accent-border)' : 'var(--hairline)',
                  transition: 'box-shadow 220ms var(--ease-out), border-color 220ms var(--ease-out)',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '3px 10px',
                        borderRadius: '999px',
                        fontSize: 11,
                        fontWeight: 600,
                        letterSpacing: '0.02em',
                        textTransform: 'uppercase',
                        background: isLive ? 'var(--accent-soft)' : 'var(--surface-2)',
                        color: isLive ? 'var(--accent)' : 'var(--ink-muted)',
                      }}
                    >
                      {isLive && <span className="live-dot" />}
                      {m.status}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--ink-muted)', fontWeight: 500 }}>
                      T20 · Game {m.current_game}
                    </span>
                    {isLive && (
                      <span className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--ink-muted)' }}>
                        <UsersIcon size={12} /> {m.viewers} watching
                      </span>
                    )}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'baseline',
                      justifyContent: 'space-between',
                      gap: 16,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: 'clamp(22px, 3vw, 28px)',
                        fontWeight: 700,
                        letterSpacing: '-0.025em',
                        lineHeight: 1.15,
                      }}
                    >
                      <span>{m.team_a}</span>
                      <span style={{ color: 'var(--ink-muted)', fontWeight: 400, margin: '0 8px', fontSize: '0.8em' }}>vs</span>
                      <span>{m.team_b}</span>
                    </div>
                  </div>

                  <div style={{ marginTop: 10, display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                    {m.status !== 'upcoming' ? (
                      <>
                        <span className="display-num" style={{ fontSize: 28, fontWeight: 800, color: 'var(--ink)' }}>
                          {getTeamAbbr(m.score.battingTeam)} {m.score.runs}/{m.score.wickets}
                        </span>
                        <span className="tabular" style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-muted)' }}>
                          {m.score.overs} ov · RR {m.score.runRate.toFixed(2)}
                        </span>
                        <span style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
                          {m.score.statusText}
                        </span>
                      </>
                    ) : (
                      <span style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                        Scheduled · Toss pending
                      </span>
                    )}
                  </div>
                </div>

                <motion.div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: '50%',
                    background: 'var(--surface-2)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--ink-secondary)',
                  }}
                  transition={SPRING_APPLE}
                >
                  <ChevronRightIcon size={16} />
                </motion.div>
              </motion.button>
            );
          })}
        </div>
      )}

      <div
        style={{
          marginTop: 32,
          paddingTop: 16,
          borderTop: '1px solid var(--hairline)',
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          fontSize: 12,
          color: 'var(--ink-muted)',
        }}
      >
        <span>Single-origin live WebSocket stream with sequence replay</span>
        <span>Every stat computed directly from Postgres</span>
      </div>
    </main>
  );
}
