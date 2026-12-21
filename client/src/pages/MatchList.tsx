import { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { apiFetch } from '../api/client';
import { getTeamAbbr } from '../api/scoring';
import type { MatchSummary } from '../api/types';
import { DURATION, EASE_OUT } from '../motion/tokens';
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
    <main className="container" style={{ paddingTop: 20, paddingBottom: 40 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          paddingBottom: 12,
          borderBottom: '1px solid var(--hairline-strong)',
          marginBottom: 16,
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div>
          <div className="eyebrow">Match Centre · T20 Feed</div>
          <h1 style={{ margin: '2px 0 0', fontFamily: 'var(--font-display)', fontSize: 34, fontWeight: 800, letterSpacing: '0.01em', lineHeight: 1 }}>
            Fixtures &amp; Live Scores
          </h1>
        </div>
        <button type="button" className="btn btn-sm" onClick={() => { setLoading(true); void load(); }}>
          <RefreshIcon size={12} /> Refresh
        </button>
      </div>

      {loading && matches.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[1, 2, 3].map((k) => (
            <div key={k} className="skeleton" style={{ height: 96, borderRadius: 2 }} />
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          style={{
            padding: 20,
            border: '1px solid var(--wicket-border)',
            background: 'var(--wicket-soft)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <span style={{ color: 'var(--wicket)', fontSize: 13 }}>{error}</span>
          <button type="button" className="btn btn-sm" onClick={() => void load()}>
            Retry
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', border: '1px solid var(--hairline)', background: 'var(--surface)' }}>
          {matches.map((m, idx) => {
            const isLive = m.status === 'live';
            const isDone = m.status === 'completed';
            return (
              <motion.button
                key={m.id}
                type="button"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: DURATION.fast, delay: idx * 0.04, ease: EASE_OUT }}
                onClick={() => onSelectMatch(m.id)}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr auto',
                  gap: 16,
                  alignItems: 'center',
                  padding: '16px 18px',
                  textAlign: 'left',
                  borderBottom: idx < matches.length - 1 ? '1px solid var(--hairline)' : 'none',
                  borderLeft: `3px solid ${isLive ? 'var(--accent)' : isDone ? 'var(--hairline-strong)' : 'transparent'}`,
                  transition: 'background-color var(--dur-instant) var(--ease-sharp)',
                }}
                whileHover={{ backgroundColor: 'var(--surface-2)' }}
                whileTap={{ scale: 0.996 }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}>
                    <span
                      className="mono"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 10.5,
                        fontWeight: 600,
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                        color: isLive ? 'var(--accent)' : 'var(--ink-muted)',
                      }}
                    >
                      {isLive && <span className="live-dot" />}
                      {m.status}
                    </span>
                    <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                      T20 · Game {m.current_game}
                    </span>
                    {isLive && (
                      <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, color: 'var(--ink-muted)' }}>
                        <UsersIcon size={11} /> {m.viewers}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, lineHeight: 1.05 }}>
                      <span>{getTeamAbbr(m.team_a)}</span>
                      <span style={{ color: 'var(--ink-muted)', fontWeight: 500, margin: '0 8px', fontSize: 20 }}>v</span>
                      <span>{getTeamAbbr(m.team_b)}</span>
                      <span style={{ marginLeft: 10, fontFamily: 'var(--font-sans)', fontSize: 13, fontWeight: 400, color: 'var(--ink-secondary)' }}>
                        {m.team_a} vs {m.team_b}
                      </span>
                    </div>
                  </div>

                  <div style={{ marginTop: 6, display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                    {m.status !== 'upcoming' ? (
                      <>
                        <span className="display-num" style={{ fontSize: 28, fontWeight: 800 }}>
                          {getTeamAbbr(m.score.battingTeam)} {m.score.runs}/{m.score.wickets}
                        </span>
                        <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                          ({m.score.overs} ov · RR {m.score.runRate.toFixed(2)})
                        </span>
                        <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                          {m.score.statusText}
                        </span>
                      </>
                    ) : (
                      <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        Scheduled · Toss pending
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ color: 'var(--ink-muted)', display: 'flex', alignItems: 'center' }}>
                  <ChevronRightIcon size={18} />
                </div>
              </motion.button>
            );
          })}
        </div>
      )}

      {/* Quiet footer index */}
      <div
        className="mono"
        style={{
          marginTop: 24,
          paddingTop: 12,
          borderTop: '1px solid var(--hairline)',
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          fontSize: 10.5,
          color: 'var(--ink-muted)',
        }}
      >
        <span>Single-origin live stream · WebSocket seq replay</span>
        <span>All figures computed from database deliveries</span>
      </div>
    </main>
  );
}
