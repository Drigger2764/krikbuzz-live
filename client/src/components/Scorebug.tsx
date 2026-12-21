import { lazy, Suspense, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { getTeamAbbr } from '../api/scoring';
import type { BatterStats, BowlerStats, MatchScoreSnapshot } from '../api/types';
import type { CelebrationEvent } from '../hooks/useMatchStream';
import { useTheme } from '../hooks/useTheme';
import { DURATION, EASE_OUT, useReducedMotionPref } from '../motion/tokens';
import { UsersIcon } from './Icons';
import { Odometer } from './Odometer';
import styles from './Scorebug.module.css';

const SixCelebration = lazy(() => import('./SixCelebration'));

interface ScorebugProps {
  snapshot: MatchScoreSnapshot;
  teamA: string;
  teamB: string;
  viewers: number;
  celebration: CelebrationEvent | null;
  onClearCelebration: () => void;
  onSelectPlayer: (player: { kind: 'batter'; data: BatterStats } | { kind: 'bowler'; data: BowlerStats }) => void;
}

function MilestoneRing({ runs }: { runs: number }) {
  const target = runs >= 100 ? 100 : 50;
  const pct = Math.min(1, runs / target);
  const r = 9;
  const circ = 2 * Math.PI * r;
  const strokeColor = runs >= 100 ? 'var(--six)' : runs >= 50 ? 'var(--accent)' : 'var(--hairline-strong)';

  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-label={`${runs} towards ${target}`} style={{ flexShrink: 0 }}>
      <circle cx="12" cy="12" r={r} fill="none" stroke="var(--hairline)" strokeWidth="2.5" />
      <motion.circle
        cx="12"
        cy="12"
        r={r}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2.5"
        strokeDasharray={circ}
        initial={false}
        animate={{ strokeDashoffset: circ * (1 - pct) }}
        transition={{ duration: DURATION.slow, ease: EASE_OUT }}
        transform="rotate(-90 12 12)"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Scorebug({
  snapshot,
  teamA,
  teamB,
  viewers,
  celebration,
  onClearCelebration,
  onSelectPlayer,
}: ScorebugProps) {
  const reduced = useReducedMotionPref();
  const { muteEffects } = useTheme();

  const activeFx = celebration && !muteEffects && !reduced ? celebration : null;

  useEffect(() => {
    if (!celebration) return;
    const t = setTimeout(() => onClearCelebration(), celebration.kind === 'six' ? 920 : 880);
    return () => clearTimeout(t);
  }, [celebration, onClearCelebration]);

  const edgeClass =
    activeFx?.kind === 'wicket'
      ? styles.bugWicketEdge
      : activeFx?.kind === 'six'
        ? styles.bugSixEdge
        : activeFx?.kind === 'four'
          ? styles.bugFourEdge
          : '';

  const phaseClass =
    snapshot.phase === 'powerplay'
      ? styles.phasePowerplay
      : snapshot.phase === 'death'
        ? styles.phaseDeath
        : '';

  const inn1Abbr = getTeamAbbr(teamA);
  const inn2Abbr = getTeamAbbr(teamB);
  const batAbbr = getTeamAbbr(snapshot.active.battingTeam);

  return (
    <motion.section
      aria-label="Live scorebug"
      className={`${styles.bug} ${edgeClass}`}
      animate={
        activeFx?.kind === 'wicket'
          ? { x: [0, -7, 7, -5, 4, -2, 0] }
          : { x: 0 }
      }
      transition={{ duration: 0.45, ease: EASE_OUT }}
    >
      {/* Top Broadcast Meta Strip */}
      <div className={styles.topStrip}>
        <div className={styles.topLeft}>
          <span>Game {snapshot.game}</span>
          <span>·</span>
          <span>Inn {snapshot.currentInnings}/2</span>
          <span className={`${styles.phaseBadge} ${phaseClass}`}>
            {snapshot.phase}
          </span>
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <UsersIcon size={12} />
          <span className="tabular">{viewers}</span>
        </div>
      </div>

      {/* Main Score Row */}
      <div className={styles.mainRow}>
        {/* Boundary sweep on FOUR */}
        <AnimatePresence>
          {activeFx?.kind === 'four' && (
            <motion.div
              key={`four-${activeFx.id}`}
              className={styles.sweep}
              initial={{ x: '-100%', opacity: 0.9 }}
              animate={{ x: '100%', opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: DURATION.slow, ease: EASE_OUT }}
            />
          )}
        </AnimatePresence>

        {/* Wicket edge flash */}
        <AnimatePresence>
          {activeFx?.kind === 'wicket' && (
            <motion.div
              key={`wk-${activeFx.id}`}
              aria-hidden="true"
              initial={{ opacity: 0.35 }}
              animate={{ opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: DURATION.slow, ease: EASE_OUT }}
              style={{
                position: 'absolute',
                inset: 0,
                background: 'var(--wicket)',
                pointerEvents: 'none',
                zIndex: 5,
              }}
            />
          )}
        </AnimatePresence>

        {/* Lazy-loaded SVG arc + canvas burst on SIX */}
        {activeFx?.kind === 'six' && (
          <Suspense fallback={null}>
            <SixCelebration key={`six-${activeFx.id}`} triggerId={activeFx.id} />
          </Suspense>
        )}

        {/* Stamp badge */}
        <AnimatePresence>
          {activeFx && (
            <motion.div
              key={`stamp-${activeFx.id}`}
              className={`${styles.eventStamp} ${
                activeFx.kind === 'four'
                  ? styles.stampFour
                  : activeFx.kind === 'six'
                    ? styles.stampSix
                    : styles.stampWicket
              }`}
              initial={{ opacity: 0, scale: 0.85, y: -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: -4 }}
              transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            >
              {activeFx.label}
            </motion.div>
          )}
        </AnimatePresence>

        <div className={styles.teamBlock}>
          <div className={styles.teamLine}>
            <span className={styles.teamAbbr}>{batAbbr}</span>
            <span className={styles.scoreBig}>
              <Odometer value={snapshot.active.runs} />
              <span style={{ color: 'var(--ink-muted)', margin: '0 2px', fontSize: '0.8em' }}>/</span>
              <Odometer value={snapshot.active.wickets} />
            </span>
            <span className={styles.oversBig}>
              (<Odometer value={snapshot.active.overs} />)
            </span>
          </div>

          <div className={styles.statusText}>
            {snapshot.currentInnings === 2 && (
              <span className="mono" style={{ color: 'var(--ink-muted)', marginRight: 8, fontSize: 11.5 }}>
                {inn1Abbr} {snapshot.innings1.runs}/{snapshot.innings1.wickets} ({snapshot.innings1.overs}) · {inn2Abbr} target {snapshot.target}
              </span>
            )}
            <span>{snapshot.statusText}</span>
          </div>
        </div>

        {/* Key Match Numbers Grid */}
        <div className={styles.metricsStrip}>
          <div className={styles.metricCell}>
            <span className={styles.metricLabel}>CRR</span>
            <span className={styles.metricVal}>
              <Odometer value={snapshot.active.runRate.toFixed(2)} />
            </span>
          </div>
          <div className={styles.metricCell}>
            <span className={styles.metricLabel}>
              {snapshot.currentInnings === 2 ? 'RRR' : '4s / 6s'}
            </span>
            <span className={styles.metricVal}>
              {snapshot.currentInnings === 2 && snapshot.requiredRate !== null ? (
                <Odometer value={snapshot.requiredRate.toFixed(2)} />
              ) : (
                <>
                  {snapshot.active.fours}
                  <span style={{ color: 'var(--ink-muted)', fontSize: '0.75em', margin: '0 2px' }}>/</span>
                  {snapshot.active.sixes}
                </>
              )}
            </span>
          </div>
          <div className={styles.metricCell}>
            <span className={styles.metricLabel}>P&apos;ship</span>
            <span className={styles.metricVal}>
              {snapshot.active.currentPartnership ? (
                <>
                  {snapshot.active.currentPartnership.runs}
                  <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', marginLeft: 3 }}>
                    ({snapshot.active.currentPartnership.balls})
                  </span>
                </>
              ) : (
                '—'
              )}
            </span>
          </div>
          <div className={styles.metricCell}>
            <span className={styles.metricLabel}>Extras</span>
            <span className={styles.metricVal}>
              <Odometer value={snapshot.active.extras.total} />
            </span>
          </div>
        </div>
      </div>

      {/* Wicket dismissal toast strip */}
      <AnimatePresence>
        {celebration?.kind === 'wicket' && celebration.detail && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            style={{
              background: 'var(--wicket-soft)',
              borderTop: '1px solid var(--wicket-border)',
              color: 'var(--wicket)',
              padding: '6px 16px',
              fontFamily: 'var(--font-mono)',
              fontSize: 11.5,
              fontWeight: 500,
              overflow: 'hidden',
            }}
          >
            OUT · {celebration.detail}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Crease Row: Striker, Non-striker, Bowler */}
      <div className={styles.creaseRow}>
        {[snapshot.striker, snapshot.nonStriker].map((batter, idx) =>
          batter ? (
            <button
              key={`bat-${batter.name}`}
              type="button"
              className={styles.creaseCard}
              onClick={() => onSelectPlayer({ kind: 'batter', data: batter })}
            >
              <div>
                <div className={styles.playerName}>
                  {idx === 0 && <span className={styles.strikeDot} title="On strike" />}
                  <span>{batter.name}</span>
                </div>
                <div className={styles.playerMeta}>
                  {batter.fours}×4 · {batter.sixes}×6 · SR {batter.strikeRate.toFixed(1)}
                </div>
              </div>
              <div className={styles.playerFig}>
                <MilestoneRing runs={batter.runs} />
                <div>
                  <Odometer value={batter.runs} />
                  <span className={styles.playerSub}> ({batter.balls})</span>
                </div>
              </div>
            </button>
          ) : (
            <div key={`empty-bat-${idx}`} className={styles.creaseCard} style={{ color: 'var(--ink-muted)' }}>
              <span className="eyebrow">{idx === 0 ? 'Waiting for batter' : 'No non-striker'}</span>
            </div>
          )
        )}

        {snapshot.currentBowler ? (
          <button
            type="button"
            className={styles.creaseCard}
            onClick={() => onSelectPlayer({ kind: 'bowler', data: snapshot.currentBowler! })}
          >
            <div>
              <div className={styles.playerName}>
                <span className="eyebrow" style={{ color: 'var(--ink-muted)' }}>Bowl</span>
                <span>{snapshot.currentBowler.name}</span>
              </div>
              <div className={styles.playerMeta}>
                {snapshot.currentBowler.overs} ov · Econ {snapshot.currentBowler.economy.toFixed(2)}
              </div>
            </div>
            <div className={styles.playerFig}>
              <span style={{ color: snapshot.currentBowler.wickets > 0 ? 'var(--wicket)' : 'var(--ink)' }}>
                {snapshot.currentBowler.wickets}
              </span>
              <span style={{ color: 'var(--ink-muted)' }}>/</span>
              <span>{snapshot.currentBowler.runs}</span>
            </div>
          </button>
        ) : (
          <div className={styles.creaseCard} style={{ color: 'var(--ink-muted)' }}>
            <span className="eyebrow">Opening over</span>
          </div>
        )}
      </div>
    </motion.section>
  );
}
