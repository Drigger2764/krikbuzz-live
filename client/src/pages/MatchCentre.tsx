import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../hooks/useAuth';
import { useAriaLive } from '../hooks/useAriaLive';
import { useMatchStream } from '../hooks/useMatchStream';
import { DURATION, EASE_OUT, SPRING_CRISP } from '../motion/tokens';
import { AdminPanel } from '../components/AdminPanel';
import { AskTab } from '../components/AskTab';
import { BallFeed } from '../components/BallFeed';
import { ChatTab } from '../components/ChatTab';
import { PlayerSheet, type SelectedPlayer } from '../components/PlayerSheet';
import { PredictTab } from '../components/PredictTab';
import { Scorebug } from '../components/Scorebug';
import { ScorecardTab } from '../components/ScorecardTab';
import { ThisOverStrip } from '../components/ThisOverStrip';
import { Header } from '../components/Header';
import { BellIcon, BellOffIcon } from '../components/Icons';
import { apiFetch } from '../api/client';

const WormChart = lazy(() => import('../components/WormChart'));
const ManhattanChart = lazy(() => import('../components/ManhattanChart'));

type TabKey = 'live' | 'scorecard' | 'predict' | 'chat' | 'ask';
const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'live', label: 'Live' },
  { key: 'scorecard', label: 'Scorecard' },
  { key: 'predict', label: 'Predict' },
  { key: 'chat', label: 'Chat' },
  { key: 'ask', label: 'Ask' },
];

interface MatchCentreProps {
  matchId: string;
  onHome: () => void;
  onOpenAuth: () => void;
}

export function MatchCentre({ matchId, onHome, onOpenAuth }: MatchCentreProps) {
  const { user, token } = useAuth();
  const stream = useMatchStream(matchId, token);
  const { announcement, announce } = useAriaLive(2200);
  const [tab, setTab] = useState<TabKey>('live');
  const [selectedPlayer, setSelectedPlayer] = useState<SelectedPlayer | null>(null);
  const [pushOn, setPushOn] = useState(false);
  const [pushStatus, setPushStatus] = useState<string | null>(null);
  const touchStartX = useRef<number | null>(null);

  // Throttled polite screen-reader announcements for wickets & over ends.
  useEffect(() => {
    if (stream.celebration?.kind === 'wicket') {
      announce(`Wicket! ${stream.celebration.detail ?? ''}`, true);
    }
  }, [stream.celebration, announce]);

  useEffect(() => {
    if (stream.overJustEnded) {
      announce(`End of over ${stream.overJustEnded.over}`);
    }
  }, [stream.overJustEnded, announce]);

  const handleSelectPlayerName = (name: string) => {
    if (!stream.snapshot) return;
    const allBat = [...stream.snapshot.innings1.batters, ...(stream.snapshot.innings2?.batters ?? [])];
    const allBowl = [...stream.snapshot.innings1.bowlers, ...(stream.snapshot.innings2?.bowlers ?? [])];
    const bat = allBat.find((b) => b.name === name);
    if (bat) {
      setSelectedPlayer({ kind: 'batter', data: bat });
      return;
    }
    const bw = allBowl.find((b) => b.name === name);
    if (bw) setSelectedPlayer({ kind: 'bowler', data: bw });
  };

  const togglePush = async () => {
    setPushStatus(null);
    if (pushOn) {
      setPushOn(false);
      setPushStatus('Wicket alerts paused');
      return;
    }
    if (!('Notification' in window)) {
      setPushStatus('Notifications unavailable in this browser');
      return;
    }
    try {
      const res = await Notification.requestPermission();
      if (res !== 'granted') {
        setPushStatus('Permission denied');
        return;
      }
      // Register against backend if VAPID keys are configured (bonus).
      await apiFetch('/api/push/config').catch(() => null);
      setPushOn(true);
      setPushStatus('Wicket alerts enabled');
    } catch {
      setPushStatus('Could not enable alerts');
    }
  };

  // Notify locally on wickets when opted in.
  useEffect(() => {
    if (pushOn && stream.celebration?.kind === 'wicket' && 'Notification' in window && Notification.permission === 'granted') {
      new Notification('WICKET · Krikbuzz Live', { body: stream.celebration.detail || 'A wicket just fell!' });
    }
  }, [pushOn, stream.celebration]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) < 60) return;
    const idx = TABS.findIndex((t) => t.key === tab);
    if (dx < 0 && idx < TABS.length - 1) setTab(TABS[idx + 1].key);
    if (dx > 0 && idx > 0) setTab(TABS[idx - 1].key);
  };

  return (
    <>
      <Header
        showBack
        onHome={onHome}
        connState={stream.connState}
        recoveringCount={stream.recoveringCount}
        onOpenAuth={onOpenAuth}
      />

      {/* Polite aria-live region */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      <main className="container" style={{ paddingTop: 14, paddingBottom: 40, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {stream.loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="skeleton" style={{ height: 180 }} />
            <div className="skeleton" style={{ height: 52 }} />
            <div className="skeleton" style={{ height: 320 }} />
          </div>
        ) : stream.error || !stream.match || !stream.snapshot ? (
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
            <span style={{ color: 'var(--wicket)' }}>{stream.error || 'Match unavailable'}</span>
            <button type="button" className="btn btn-sm" onClick={() => void stream.reload()}>
              Retry
            </button>
          </div>
        ) : (
          <>
            {/* Admin-only simulator controls */}
            {user?.role === 'admin' && token && stream.match.id === 'demo' && (
              <AdminPanel
                matchId={stream.match.id}
                token={token}
                running={stream.simRunning}
                onRunningChange={stream.setSimRunning}
              />
            )}

            {/* Match header + opt-in wicket push */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                <h1 className="editorial-title" style={{ margin: 0, fontSize: 'clamp(22px, 2.8vw, 28px)', fontWeight: 600 }}>
                  {stream.match.team_a} <span style={{ fontStyle: 'italic', fontWeight: 400, color: 'var(--ink-muted)' }}>v</span> {stream.match.team_b}
                </h1>
                <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
                  {stream.match.status}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {pushStatus && (
                  <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>{pushStatus}</span>
                )}
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void togglePush()}
                  aria-pressed={pushOn}
                  title="Toggle wicket notifications"
                >
                  {pushOn ? <BellIcon size={12} /> : <BellOffIcon size={12} />}
                  <span>{pushOn ? 'Alerts on' : 'Wicket alerts'}</span>
                </button>
              </div>
            </div>

            {/* Flagship Broadcast Scorebug */}
            <Scorebug
              snapshot={stream.snapshot}
              teamA={stream.match.team_a}
              teamB={stream.match.team_b}
              viewers={stream.viewers}
              celebration={stream.celebration}
              onClearCelebration={stream.clearCelebration}
              onSelectPlayer={setSelectedPlayer}
            />

            {/* Apple-style Segmented Control Tabs */}
            <div style={{ display: 'flex', justifyContent: 'center', overflowX: 'auto', padding: '4px 0' }}>
              <nav
                role="tablist"
                aria-label="Match centre sections"
                style={{
                  display: 'inline-flex',
                  padding: 4,
                  borderRadius: '999px',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--hairline)',
                  gap: 2,
                }}
              >
                {TABS.map((t) => {
                  const active = tab === t.key;
                  return (
                    <button
                      key={t.key}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => setTab(t.key)}
                      style={{
                        position: 'relative',
                        padding: '8px 18px',
                        fontSize: 13,
                        fontWeight: active ? 600 : 500,
                        color: active ? 'var(--ink)' : 'var(--ink-muted)',
                        whiteSpace: 'nowrap',
                        borderRadius: '999px',
                        zIndex: 1,
                        transition: 'color var(--dur-instant) var(--ease-out)',
                      }}
                    >
                      {active && (
                        <motion.span
                          layoutId="apple-segment-pill"
                          transition={SPRING_CRISP}
                          style={{
                            position: 'absolute',
                            inset: 0,
                            borderRadius: '999px',
                            background: 'var(--surface)',
                            boxShadow: 'var(--shadow-sm)',
                            zIndex: -1,
                          }}
                        />
                      )}
                      {t.label}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Swipeable Tab Panels */}
            <div onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={tab}
                  initial={{ opacity: 0, y: 10, scale: 0.992 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.995 }}
                  transition={{ duration: DURATION.fast, ease: EASE_OUT }}
                >
                  {tab === 'live' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      <ThisOverStrip
                        currentOverNumber={stream.snapshot.currentOverNumber}
                        currentOverBalls={stream.snapshot.currentOverBalls}
                        overSummaries={stream.snapshot.active.overSummaries}
                      />

                      {/* Subtle interactive hook from Stitch designs: Over Prediction prompt */}
                      {stream.match.status === 'live' && (
                        <motion.button
                          type="button"
                          onClick={() => setTab('predict')}
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.994 }}
                          className="card"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 12,
                            padding: '11px 18px',
                            textAlign: 'left',
                            borderColor: 'var(--accent-border)',
                            background: 'var(--accent-soft)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <span className="live-dot" />
                            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
                              Call Over {stream.snapshot.currentOverNumber < 20 ? stream.snapshot.currentOverNumber + (stream.snapshot.currentOverBalls.filter((b) => b.legal).length > 0 ? 1 : 0) : 20} runs
                            </span>
                            <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                              0–5 · 6–10 · 11+ &nbsp;(10 pts exact · 3 pts adjacent)
                            </span>
                          </div>
                          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                            Predict →
                          </span>
                        </motion.button>
                      )}

                      <div className="live-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 0.95fr)', gap: 14 }}>
                        <style>{`
                          @media (max-width: 900px) {
                            .live-grid { grid-template-columns: 1fr !important; }
                          }
                        `}</style>
                        <BallFeed
                          balls={stream.gameBalls}
                          onSelectPlayerName={handleSelectPlayerName}
                        />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                          <Suspense fallback={<div className="skeleton" style={{ height: 220 }} />}>
                            <WormChart
                              balls={stream.gameBalls}
                              teamA={stream.match.team_a}
                              teamB={stream.match.team_b}
                            />
                          </Suspense>
                          <Suspense fallback={<div className="skeleton" style={{ height: 190 }} />}>
                            <ManhattanChart
                              overs={stream.snapshot.active.overSummaries}
                              label={`Innings ${stream.snapshot.currentInnings}`}
                            />
                          </Suspense>
                        </div>
                      </div>
                    </div>
                  )}

                  {tab === 'scorecard' && (
                    <ScorecardTab
                      innings1={stream.snapshot.innings1}
                      innings2={stream.snapshot.innings2}
                      summaries={stream.summaries}
                      onSelectPlayer={setSelectedPlayer}
                    />
                  )}

                  {tab === 'predict' && (
                    <PredictTab
                      matchId={stream.match.id}
                      isLive={stream.match.status === 'live'}
                      liveWindow={stream.predWindow}
                      currentOverBallsCount={stream.snapshot.currentOverBalls.filter((b) => b.legal).length}
                      currentOverNumber={stream.snapshot.currentOverNumber}
                      currentInnings={stream.snapshot.currentInnings}
                      leaderboard={stream.leaderboard}
                      deltas={stream.leaderboardDeltas}
                      scoredEventCount={stream.scoredEventCount}
                      onOpenAuth={onOpenAuth}
                    />
                  )}

                  {tab === 'chat' && (
                    <ChatTab
                      matchId={stream.match.id}
                      messages={stream.chatMessages}
                      onOptimisticAdd={stream.appendOptimisticChat}
                      onOptimisticUpdate={stream.updateOptimisticChat}
                      onOpenAuth={onOpenAuth}
                    />
                  )}

                  {tab === 'ask' && <AskTab matchId={stream.match.id} />}
                </motion.div>
              </AnimatePresence>
            </div>
          </>
        )}
      </main>

      <PlayerSheet player={selectedPlayer} onClose={() => setSelectedPlayer(null)} />
    </>
  );
}
