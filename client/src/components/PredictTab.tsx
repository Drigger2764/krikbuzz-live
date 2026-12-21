import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { apiFetch } from '../api/client';
import type { LeaderboardEntry, PredictionBucket, PredictionRow } from '../api/types';
import { useAuth } from '../hooks/useAuth';
import type { PredictionWindowEvent } from '../hooks/useMatchStream';
import { DURATION, EASE_OUT, SPRING_CRISP } from '../motion/tokens';
import { LockIcon } from './Icons';
import { Leaderboard } from './Leaderboard';

interface PredictTabProps {
  matchId: string;
  isLive: boolean;
  liveWindow: PredictionWindowEvent | null;
  currentOverBallsCount: number;
  currentOverNumber: number;
  currentInnings: number;
  leaderboard: LeaderboardEntry[];
  deltas: Record<number, number>;
  scoredEventCount: number;
  onOpenAuth: () => void;
}

const BUCKETS: Array<{ value: PredictionBucket; title: string; subtitle: string }> = [
  { value: '0-5', title: '0–5', subtitle: 'Tight over / wicket' },
  { value: '6-10', title: '6–10', subtitle: 'Par T20 return' },
  { value: '11+', title: '11+', subtitle: 'Big boundary over' },
];

export function PredictTab({
  matchId,
  isLive,
  liveWindow,
  currentOverBallsCount,
  currentOverNumber,
  currentInnings,
  leaderboard,
  deltas,
  scoredEventCount,
  onOpenAuth,
}: PredictTabProps) {
  const { user, token } = useAuth();
  const [openWindow, setOpenWindow] = useState<{ game: number; innings: number; over: number; locked: boolean } | null>(null);
  const [myPredictions, setMyPredictions] = useState<PredictionRow[]>([]);
  const [streak, setStreak] = useState(0);
  const [selected, setSelected] = useState<PredictionBucket | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadState = useCallback(async () => {
    try {
      const res = await apiFetch<{
        openWindow: { game: number; innings: number; over: number; locked: boolean } | null;
        myPredictions: PredictionRow[];
        streak: number;
      }>(`/api/matches/${encodeURIComponent(matchId)}/predictions`, { token });
      setOpenWindow(res.openWindow);
      setMyPredictions(res.myPredictions);
      setStreak(res.streak);
    } catch {
      // ignore transient errors
    }
  }, [matchId, token]);

  useEffect(() => {
    void loadState();
  }, [loadState, currentOverNumber, currentInnings, scoredEventCount]);

  useEffect(() => {
    if (liveWindow) {
      setOpenWindow(liveWindow);
      if (!liveWindow.locked) {
        setFeedback(null);
        setSelected(null);
      }
    }
  }, [liveWindow]);

  const effectiveLocked = openWindow ? openWindow.locked || (openWindow.over === currentOverNumber && openWindow.innings === currentInnings && currentOverBallsCount > 0) : true;
  const existingForOpen = openWindow
    ? myPredictions.find(
        (p) => p.game === openWindow.game && p.innings === openWindow.innings && p.over === openWindow.over
      )
    : undefined;

  const submitPick = async (bucket: PredictionBucket) => {
    if (!user || !token) {
      onOpenAuth();
      return;
    }
    if (!openWindow || effectiveLocked || existingForOpen) return;
    setSelected(bucket);
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ prediction: PredictionRow }>(
        `/api/matches/${encodeURIComponent(matchId)}/predictions`,
        {
          method: 'POST',
          token,
          body: JSON.stringify({
            innings: openWindow.innings,
            over: openWindow.over,
            bucket,
          }),
        }
      );
      setMyPredictions((prev) => [res.prediction, ...prev]);
      setFeedback({ kind: 'ok', text: `Locked in ${bucket} runs for Over ${openWindow.over}.` });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Could not submit pick' });
      void loadState();
    } finally {
      setBusy(false);
    }
  };

  // Visual progress ring for current over completion until next prediction opens.
  const ringProgress = Math.min(1, currentOverBallsCount / 6);
  const r = 18;
  const circ = 2 * Math.PI * r;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 0.85fr)', gap: 16 }} className="predict-grid">
      <style>{`
        @media (max-width: 820px) {
          .predict-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Prediction Card */}
        <section
          aria-label="Over prediction"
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
              alignItems: 'center',
              padding: '10px 14px',
              background: 'var(--surface-2)',
              borderBottom: '1px solid var(--hairline)',
            }}
          >
            <div>
              <div className="eyebrow">Next-Over Call</div>
              <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>
                {openWindow
                  ? `Innings ${openWindow.innings} · Over ${openWindow.over}`
                  : isLive
                    ? 'Awaiting next over'
                    : 'Match not live'}
              </div>
            </div>

            {/* Countdown ring until over lock / next window */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {streak > 0 && (
                <span
                  className="mono"
                  style={{
                    fontSize: 11,
                    padding: '2px 7px',
                    border: '1px solid var(--accent-border)',
                    background: 'var(--accent-soft)',
                    color: 'var(--accent)',
                    borderRadius: '2px',
                  }}
                >
                  Streak {streak}
                </span>
              )}
              <svg width="44" height="44" viewBox="0 0 44 44" aria-label={`Over progress ${currentOverBallsCount} of 6 balls`}>
                <circle cx="22" cy="22" r={r} fill="none" stroke="var(--hairline)" strokeWidth="3" />
                <motion.circle
                  cx="22"
                  cy="22"
                  r={r}
                  fill="none"
                  stroke={effectiveLocked ? 'var(--wicket)' : 'var(--accent)'}
                  strokeWidth="3"
                  strokeDasharray={circ}
                  animate={{ strokeDashoffset: circ * (1 - ringProgress) }}
                  transition={{ duration: DURATION.base, ease: EASE_OUT }}
                  transform="rotate(-90 22 22)"
                  strokeLinecap="round"
                />
                <text x="22" y="26" textAnchor="middle" fill="var(--ink)" fontSize="11" fontFamily="var(--font-mono)" fontWeight="600">
                  {effectiveLocked ? `${currentOverBallsCount}/6` : 'OPEN'}
                </text>
              </svg>
            </div>
          </header>

          <div style={{ padding: 14, position: 'relative' }}>
            {!user && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '9px 12px',
                  marginBottom: 12,
                  background: 'var(--bg)',
                  border: '1px solid var(--hairline)',
                  fontSize: 12.5,
                }}
              >
                <span style={{ color: 'var(--ink-secondary)' }}>Sign in to lock predictions and rank on the leaderboard.</span>
                <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAuth}>
                  Sign in
                </button>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              {BUCKETS.map((b) => {
                const isChosen = existingForOpen?.bucket === b.value || selected === b.value;
                const disabled = !isLive || !openWindow || effectiveLocked || Boolean(existingForOpen) || busy;
                return (
                  <motion.button
                    key={b.value}
                    type="button"
                    disabled={disabled && !isChosen}
                    onClick={() => void submitPick(b.value)}
                    whileTap={!disabled ? { scale: 0.96 } : undefined}
                    transition={SPRING_CRISP}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                      padding: '18px 10px',
                      border: `1.5px solid ${isChosen ? 'var(--accent)' : 'var(--hairline-strong)'}`,
                      background: isChosen ? 'var(--accent-soft)' : 'var(--bg)',
                      borderRadius: '2px',
                      cursor: disabled ? 'default' : 'pointer',
                      opacity: disabled && !isChosen ? 0.5 : 1,
                    }}
                  >
                    <span className="display-num" style={{ fontSize: 32, fontWeight: 800, color: isChosen ? 'var(--accent)' : 'var(--ink)' }}>
                      {b.title}
                    </span>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--ink-muted)', textAlign: 'center' }}>
                      {b.subtitle}
                    </span>
                  </motion.button>
                );
              })}
            </div>

            {/* Lock shutter banner */}
            <AnimatePresence>
              {effectiveLocked && openWindow && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: DURATION.fast, ease: EASE_OUT }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    marginTop: 12,
                    padding: '8px 12px',
                    background: 'var(--bg)',
                    border: '1px solid var(--hairline-strong)',
                    fontSize: 12,
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <LockIcon size={13} />
                  <span>
                    {existingForOpen
                      ? `Locked with your pick: ${existingForOpen.bucket} runs. Waiting for Over ${openWindow.over} to finish.`
                      : `Over ${openWindow.over} is locked in progress. Window reopens for Over ${Math.min(20, openWindow.over + 1)} when this over completes.`}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>

            {feedback && (
              <div
                role="status"
                style={{
                  marginTop: 10,
                  fontSize: 12,
                  color: feedback.kind === 'ok' ? 'var(--accent)' : 'var(--wicket)',
                }}
              >
                {feedback.text}
              </div>
            )}

            <div className="mono" style={{ marginTop: 12, fontSize: 10.5, color: 'var(--ink-muted)' }}>
              Scoring: 10 pts exact bucket · 3 pts adjacent bucket · 0 pts opposite. Locks on first ball of the over.
            </div>
          </div>
        </section>

        {/* Recent Prediction Results */}
        {myPredictions.length > 0 && (
          <section
            style={{
              border: '1px solid var(--hairline)',
              background: 'var(--surface)',
              borderRadius: '2px',
              overflow: 'hidden',
            }}
          >
            <div style={{ padding: '9px 14px', background: 'var(--surface-2)', borderBottom: '1px solid var(--hairline)' }}>
              <span className="eyebrow">My Picks</span>
            </div>
            <div>
              {myPredictions.slice(0, 8).map((p) => {
                const outcome = !p.scored ? 'pending' : p.points === 10 ? 'hit' : p.points === 3 ? 'near' : 'miss';
                const badgeColor =
                  outcome === 'hit'
                    ? 'var(--accent)'
                    : outcome === 'near'
                      ? 'var(--six)'
                      : outcome === 'miss'
                        ? 'var(--wicket)'
                        : 'var(--ink-muted)';
                return (
                  <motion.div
                    key={p.id}
                    initial={{ opacity: 0, rotateX: -20 }}
                    animate={{ opacity: 1, rotateX: 0 }}
                    transition={{ duration: DURATION.base, ease: EASE_OUT }}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr auto auto',
                      gap: 12,
                      alignItems: 'center',
                      padding: '8px 14px',
                      borderBottom: '1px solid var(--hairline)',
                      fontSize: 12.5,
                    }}
                  >
                    <span className="mono">
                      G{p.game} · I{p.innings} · Ov {p.over} · <strong>{p.bucket}</strong>
                    </span>
                    <span
                      className="mono"
                      style={{
                        fontSize: 10.5,
                        textTransform: 'uppercase',
                        fontWeight: 600,
                        color: badgeColor,
                      }}
                    >
                      {outcome}
                    </span>
                    <span className="display-num" style={{ fontSize: 18, fontWeight: 700, minWidth: 34, textAlign: 'right', color: badgeColor }}>
                      {p.scored ? `+${p.points}` : '—'}
                    </span>
                  </motion.div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      <Leaderboard entries={leaderboard} deltas={deltas} myUserId={user?.id} />
    </div>
  );
}
