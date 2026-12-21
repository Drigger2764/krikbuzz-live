import { useState } from 'react';
import { motion } from 'motion/react';
import type { OverSummary } from '../api/types';
import { DURATION, EASE_OUT } from '../motion/tokens';

interface ManhattanChartProps {
  overs: OverSummary[];
  label: string;
}

export default function ManhattanChart({ overs, label }: ManhattanChartProps) {
  const [activeOver, setActiveOver] = useState<OverSummary | null>(null);

  if (overs.length === 0) {
    return (
      <div
        style={{
          border: '1px solid var(--hairline)',
          background: 'var(--surface)',
          padding: '18px 14px',
          color: 'var(--ink-muted)',
          fontSize: 12,
        }}
      >
        <div className="eyebrow" style={{ marginBottom: 4 }}>Manhattan · Runs per Over</div>
        No completed or active overs yet.
      </div>
    );
  }

  const width = 620;
  const height = 190;
  const pad = { top: 20, right: 16, bottom: 26, left: 34 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxRuns = Math.max(12, ...overs.map((o) => o.runs));
  const slotCount = Math.max(6, overs.length);
  const slotW = plotW / slotCount;
  const barW = Math.min(28, slotW * 0.66);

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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
        <span className="eyebrow">Manhattan · {label}</span>
        <span className="mono" style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>
          {activeOver
            ? `Ov ${activeOver.over}: ${activeOver.runs} runs, ${activeOver.wickets}W (${activeOver.bowler})`
            : 'Hover or focus a bar'}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Manhattan bar chart for ${label}, ${overs.length} overs`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
      >
        {[0, Math.round(maxRuns / 2), maxRuns].map((tick) => {
          const y = pad.top + plotH - (tick / maxRuns) * plotH;
          return (
            <g key={`yt-${tick}`}>
              <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="var(--hairline)" strokeWidth="1" />
              <text x={pad.left - 6} y={y + 3.5} textAnchor="end" fill="var(--ink-muted)" fontSize="10" fontFamily="var(--font-mono)">
                {tick}
              </text>
            </g>
          );
        })}

        {overs.map((ov, idx) => {
          const h = Math.max(2, (ov.runs / maxRuns) * plotH);
          const x = pad.left + idx * slotW + (slotW - barW) / 2;
          const y = pad.top + plotH - h;
          const isFocused = activeOver?.over === ov.over;
          const fill = ov.runs >= 11 ? 'var(--six)' : ov.wickets > 0 ? 'var(--wicket)' : 'var(--accent)';

          return (
            <g
              key={`bar-${ov.innings}-${ov.over}`}
              tabIndex={0}
              role="button"
              aria-label={`Over ${ov.over}: ${ov.runs} runs and ${ov.wickets} wickets by ${ov.bowler}`}
              onMouseEnter={() => setActiveOver(ov)}
              onMouseLeave={() => setActiveOver(null)}
              onFocus={() => setActiveOver(ov)}
              onBlur={() => setActiveOver(null)}
              style={{ cursor: 'pointer', outline: 'none' }}
            >
              <motion.rect
                x={x}
                y={y}
                width={barW}
                height={h}
                rx="1"
                fill={fill}
                opacity={activeOver && !isFocused ? 0.45 : 0.92}
                initial={{ scaleY: 0, originY: '100%' }}
                animate={{ scaleY: 1 }}
                style={{ transformOrigin: `${x + barW / 2}px ${pad.top + plotH}px` }}
                transition={{ duration: DURATION.base, delay: Math.min(idx * 0.025, 0.3), ease: EASE_OUT }}
              />
              {ov.wickets > 0 && (
                <circle
                  cx={x + barW / 2}
                  cy={Math.max(pad.top - 5, y - 6)}
                  r="3.2"
                  fill="var(--wicket)"
                />
              )}
              <text
                x={x + barW / 2}
                y={height - 8}
                textAnchor="middle"
                fill="var(--ink-muted)"
                fontSize="10"
                fontFamily="var(--font-mono)"
              >
                {ov.over}
              </text>
            </g>
          );
        })}
      </svg>

      <figcaption className="sr-only">
        {overs.map((o) => `Over ${o.over}: ${o.runs} runs, ${o.wickets} wickets`).join('; ')}
      </figcaption>
    </figure>
  );
}
