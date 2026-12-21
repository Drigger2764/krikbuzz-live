import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import type { BallRecord } from '../api/types';
import { DURATION, EASE_OUT } from '../motion/tokens';

interface WormPoint {
  innings: 1 | 2;
  ballIndex: number;
  overLabel: string;
  runs: number;
  wickets: number;
  wicketHere: boolean;
  seq: number;
}

function buildPoints(balls: BallRecord[], innings: 1 | 2): WormPoint[] {
  const innBalls = balls.filter((b) => b.innings === innings);
  const pts: WormPoint[] = [
    { innings, ballIndex: 0, overLabel: '0.0', runs: 0, wickets: 0, wicketHere: false, seq: 0 },
  ];
  let runs = 0;
  let wickets = 0;
  let legal = 0;
  for (const b of innBalls) {
    runs += b.runs_bat + b.extras;
    if (b.wicket) wickets += 1;
    if (b.legal) legal += 1;
    pts.push({
      innings,
      ballIndex: legal,
      overLabel: `${Math.floor(legal / 6)}.${legal % 6}`,
      runs,
      wickets,
      wicketHere: b.wicket,
      seq: b.seq,
    });
  }
  return pts;
}

interface WormChartProps {
  balls: BallRecord[];
  teamA: string;
  teamB: string;
}

export default function WormChart({ balls, teamA, teamB }: WormChartProps) {
  const [hoverX, setHoverX] = useState<number | null>(null);

  const inn1 = useMemo(() => buildPoints(balls, 1), [balls]);
  const inn2 = useMemo(() => buildPoints(balls, 2), [balls]);

  const width = 620;
  const height = 220;
  const pad = { top: 18, right: 16, bottom: 28, left: 38 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxBalls = Math.max(12, inn1[inn1.length - 1]?.ballIndex ?? 0, inn2[inn2.length - 1]?.ballIndex ?? 0, 30);
  const maxOversX = Math.max(5, Math.ceil(maxBalls / 6));
  const xDomain = maxOversX * 6;
  const maxRuns = Math.max(20, ...inn1.map((p) => p.runs), ...inn2.map((p) => p.runs));
  const yMax = Math.ceil(maxRuns / 10) * 10 + 10;

  const sx = (ballIdx: number) => pad.left + (ballIdx / xDomain) * plotW;
  const sy = (runs: number) => pad.top + plotH - (runs / yMax) * plotH;

  const toPath = (pts: WormPoint[]) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(p.ballIndex).toFixed(1)} ${sy(p.runs).toFixed(1)}`).join(' ');

  const hovered = useMemo(() => {
    if (hoverX === null) return null;
    const ballTarget = Math.max(0, Math.min(xDomain, ((hoverX - pad.left) / plotW) * xDomain));
    const nearest = (pts: WormPoint[]) =>
      pts.reduce((best, p) =>
        Math.abs(p.ballIndex - ballTarget) < Math.abs(best.ballIndex - ballTarget) ? p : best
      );
    return {
      b1: inn1.length > 1 ? nearest(inn1) : null,
      b2: inn2.length > 1 ? nearest(inn2) : null,
      x: sx(ballTarget),
    };
  }, [hoverX, inn1, inn2, plotW, xDomain]);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(yMax * t));
  const xStep = maxOversX <= 6 ? 1 : maxOversX <= 12 ? 2 : 4;
  const xTicks: number[] = [];
  for (let o = 0; o <= maxOversX; o += xStep) xTicks.push(o);

  const inn1Last = inn1[inn1.length - 1];
  const inn2Last = inn2[inn2.length - 1];

  return (
    <figure
      style={{
        margin: 0,
        border: '1px solid var(--hairline)',
        background: 'var(--surface)',
        borderRadius: '2px',
        padding: '12px 14px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
        <span className="eyebrow">Worm Chart · Runs vs Overs</span>
        <div style={{ display: 'flex', gap: 12, fontSize: 11 }} className="mono">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 10, height: 2, background: 'var(--accent)', display: 'inline-block' }} />
            {teamA} ({inn1Last?.runs ?? 0})
          </span>
          {inn2.length > 1 && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 10, height: 2, background: 'var(--six)', display: 'inline-block' }} />
              {teamB} ({inn2Last?.runs ?? 0})
            </span>
          )}
        </div>
      </div>

      <div style={{ position: 'relative', width: '100%' }}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Worm chart showing ${teamA} at ${inn1Last?.runs ?? 0} runs${inn2.length > 1 ? ` and ${teamB} at ${inn2Last?.runs ?? 0} runs` : ''}`}
          style={{ width: '100%', height: 'auto', display: 'block', touchAction: 'pan-y' }}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * width;
            setHoverX(relX);
          }}
          onPointerLeave={() => setHoverX(null)}
        >
          {/* Horizontal gridlines */}
          {yTicks.map((val) => (
            <g key={`y-${val}`}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={sy(val)}
                y2={sy(val)}
                stroke="var(--hairline)"
                strokeWidth="1"
              />
              <text
                x={pad.left - 6}
                y={sy(val) + 3.5}
                textAnchor="end"
                fill="var(--ink-muted)"
                fontSize="10"
                fontFamily="var(--font-mono)"
              >
                {val}
              </text>
            </g>
          ))}

          {/* X-axis over ticks */}
          {xTicks.map((ov) => (
            <text
              key={`x-${ov}`}
              x={sx(ov * 6)}
              y={height - 8}
              textAnchor="middle"
              fill="var(--ink-muted)"
              fontSize="10"
              fontFamily="var(--font-mono)"
            >
              {ov}
            </text>
          ))}

          {/* Innings 1 curve */}
          {inn1.length > 1 && (
            <motion.path
              d={toPath(inn1)}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.2"
              strokeLinejoin="round"
              initial={{ pathLength: 0.92, opacity: 0.7 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: DURATION.base, ease: EASE_OUT }}
            />
          )}

          {/* Innings 2 curve */}
          {inn2.length > 1 && (
            <motion.path
              d={toPath(inn2)}
              fill="none"
              stroke="var(--six)"
              strokeWidth="2.2"
              strokeLinejoin="round"
              initial={{ pathLength: 0.92, opacity: 0.7 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: DURATION.base, ease: EASE_OUT }}
            />
          )}

          {/* Wicket markers */}
          {[...inn1, ...inn2]
            .filter((p) => p.wicketHere)
            .map((p) => (
              <circle
                key={`wk-${p.innings}-${p.seq}`}
                cx={sx(p.ballIndex)}
                cy={sy(p.runs)}
                r="3.8"
                fill="var(--wicket)"
                stroke="var(--surface)"
                strokeWidth="1.2"
              />
            ))}

          {/* Scrub crosshair */}
          {hovered && (
            <g pointerEvents="none">
              <line
                x1={hovered.x}
                x2={hovered.x}
                y1={pad.top}
                y2={height - pad.bottom}
                stroke="var(--ink-muted)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              {hovered.b1 && (
                <circle cx={sx(hovered.b1.ballIndex)} cy={sy(hovered.b1.runs)} r="4" fill="var(--accent)" />
              )}
              {hovered.b2 && (
                <circle cx={sx(hovered.b2.ballIndex)} cy={sy(hovered.b2.runs)} r="4" fill="var(--six)" />
              )}
            </g>
          )}
        </svg>

        {hovered && (hovered.b1 || hovered.b2) && (
          <div
            className="mono"
            style={{
              position: 'absolute',
              top: 8,
              left: 46,
              background: 'var(--bg)',
              border: '1px solid var(--hairline-strong)',
              padding: '5px 8px',
              fontSize: 10.5,
              borderRadius: '2px',
              pointerEvents: 'none',
            }}
          >
            {hovered.b1 && (
              <div style={{ color: 'var(--accent)' }}>
                Inn 1 · {hovered.b1.overLabel}: {hovered.b1.runs}/{hovered.b1.wickets}
              </div>
            )}
            {hovered.b2 && (
              <div style={{ color: 'var(--six)' }}>
                Inn 2 · {hovered.b2.overLabel}: {hovered.b2.runs}/{hovered.b2.wickets}
              </div>
            )}
          </div>
        )}
      </div>

      <figcaption className="sr-only">
        {teamA} scored {inn1Last?.runs ?? 0} runs for {inn1Last?.wickets ?? 0} wickets in {inn1Last?.overLabel ?? '0.0'} overs.
        {inn2.length > 1
          ? ` ${teamB} scored ${inn2Last?.runs ?? 0} runs for ${inn2Last?.wickets ?? 0} wickets in ${inn2Last?.overLabel ?? '0.0'} overs.`
          : ''}
      </figcaption>
    </figure>
  );
}
