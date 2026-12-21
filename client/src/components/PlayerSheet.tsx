import { AnimatePresence, motion } from 'motion/react';
import type { BatterStats, BowlerStats } from '../api/types';
import { DURATION, EASE_OUT } from '../motion/tokens';
import { XIcon } from './Icons';

export type SelectedPlayer =
  | { kind: 'batter'; data: BatterStats }
  | { kind: 'bowler'; data: BowlerStats };

interface PlayerSheetProps {
  player: SelectedPlayer | null;
  onClose: () => void;
}

export function PlayerSheet({ player, onClose }: PlayerSheetProps) {
  return (
    <AnimatePresence>
      {player && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${player.data.name} statistics`}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 90,
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION.fast }}
            onClick={onClose}
            style={{ position: 'absolute', inset: 0, background: 'var(--scrim)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
          />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: DURATION.base, ease: EASE_OUT }}
            style={{
              position: 'relative',
              width: 'min(380px, 100vw)',
              height: '100%',
              background: 'var(--surface)',
              borderLeft: '1px solid var(--hairline)',
              boxShadow: 'var(--shadow-lg)',
              padding: 26,
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
              <div>
                <div className="eyebrow" style={{ marginBottom: 4 }}>
                  {player.kind === 'batter' ? 'Batter Record' : 'Bowler Figures'}
                </div>
                <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 700 }}>
                  {player.data.name}
                </h2>
              </div>
              <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close player sheet">
                <XIcon size={14} />
              </button>
            </div>

            {player.kind === 'batter' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', border: '1px solid var(--hairline)' }}>
                  {[
                    ['Runs', player.data.runs],
                    ['Balls', player.data.balls],
                    ['Fours', player.data.fours],
                    ['Sixes', player.data.sixes],
                    ['Strike Rate', player.data.strikeRate.toFixed(1)],
                    ['Status', player.data.out ? 'Out' : 'Not out'],
                  ].map(([label, val]) => (
                    <div
                      key={String(label)}
                      style={{
                        padding: 12,
                        borderBottom: '1px solid var(--hairline)',
                        borderRight: '1px solid var(--hairline)',
                      }}
                    >
                      <div className="eyebrow">{label}</div>
                      <div className="display-num" style={{ fontSize: 28, fontWeight: 700, marginTop: 2 }}>
                        {val}
                      </div>
                    </div>
                  ))}
                </div>
                {player.data.dismissal && (
                  <div className="mono" style={{ fontSize: 12, color: 'var(--wicket)', padding: 10, border: '1px solid var(--wicket-border)', background: 'var(--wicket-soft)' }}>
                    {player.data.dismissal}
                  </div>
                )}
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', border: '1px solid var(--hairline)' }}>
                {[
                  ['Overs', player.data.overs],
                  ['Wickets', player.data.wickets],
                  ['Runs', player.data.runs],
                  ['Economy', player.data.economy.toFixed(2)],
                  ['Wides', player.data.wides],
                  ['No-Balls', player.data.noBalls],
                ].map(([label, val]) => (
                  <div
                    key={String(label)}
                    style={{
                      padding: 12,
                      borderBottom: '1px solid var(--hairline)',
                      borderRight: '1px solid var(--hairline)',
                    }}
                  >
                    <div className="eyebrow">{label}</div>
                    <div className="display-num" style={{ fontSize: 28, fontWeight: 700, marginTop: 2 }}>
                      {val}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
