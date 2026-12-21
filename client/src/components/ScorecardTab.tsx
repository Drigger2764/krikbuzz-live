import type { BatterStats, BowlerStats, InningsScore, InningsSummaryItem } from '../api/types';
import { SparkleIcon } from './Icons';

interface ScorecardTabProps {
  innings1: InningsScore;
  innings2: InningsScore | null;
  summaries: InningsSummaryItem[];
  onSelectPlayer: (p: { kind: 'batter'; data: BatterStats } | { kind: 'bowler'; data: BowlerStats }) => void;
}

function InningsBlock({
  inn,
  summary,
  onSelectPlayer,
}: {
  inn: InningsScore;
  summary?: string;
  onSelectPlayer: ScorecardTabProps['onSelectPlayer'];
}) {
  return (
    <section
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
          alignItems: 'baseline',
          padding: '10px 14px',
          background: 'var(--surface-2)',
          borderBottom: '1px solid var(--hairline)',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div>
          <span className="eyebrow" style={{ marginRight: 8 }}>Innings {inn.innings}</span>
          <strong style={{ fontSize: 15 }}>{inn.battingTeam}</strong>
        </div>
        <div className="display-num" style={{ fontSize: 24, fontWeight: 700 }}>
          {inn.runs}/{inn.wickets}{' '}
          <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)', fontWeight: 500 }}>
            ({inn.overs} ov · RR {inn.runRate.toFixed(2)})
          </span>
        </div>
      </header>

      {/* AI 3-highlight innings summary (G2) */}
      {summary && (
        <div
          style={{
            padding: '10px 14px',
            borderBottom: '1px solid var(--hairline)',
            background: 'var(--accent-soft)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, color: 'var(--accent)' }} className="eyebrow">
            <SparkleIcon size={12} />
            Innings Summary
          </div>
          <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12.5, color: 'var(--ink)', display: 'flex', flexDirection: 'column', gap: 2 }}>
            {summary.split('\n').filter(Boolean).map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Batting Table */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--hairline)', color: 'var(--ink-muted)', textAlign: 'left' }}>
              <th className="eyebrow" style={{ padding: '8px 14px', fontWeight: 500 }}>Batter</th>
              <th className="eyebrow tabular" style={{ padding: '8px 8px', textAlign: 'right' }}>R</th>
              <th className="eyebrow tabular" style={{ padding: '8px 8px', textAlign: 'right' }}>B</th>
              <th className="eyebrow tabular" style={{ padding: '8px 8px', textAlign: 'right' }}>4s</th>
              <th className="eyebrow tabular" style={{ padding: '8px 8px', textAlign: 'right' }}>6s</th>
              <th className="eyebrow tabular" style={{ padding: '8px 14px', textAlign: 'right' }}>SR</th>
            </tr>
          </thead>
          <tbody>
            {inn.batters.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: 14, color: 'var(--ink-muted)' }}>No batters yet.</td>
              </tr>
            ) : (
              inn.batters.map((b) => (
                <tr key={b.name} style={{ borderBottom: '1px solid var(--hairline)' }}>
                  <td style={{ padding: '8px 14px' }}>
                    <button
                      type="button"
                      onClick={() => onSelectPlayer({ kind: 'batter', data: b })}
                      style={{ fontWeight: 600, textAlign: 'left', textDecoration: 'underline', textDecorationColor: 'var(--hairline-strong)', textUnderlineOffset: 2 }}
                    >
                      {b.name}
                    </button>
                    <div className="mono" style={{ fontSize: 10.5, color: b.out ? 'var(--ink-muted)' : 'var(--accent)' }}>
                      {b.out ? b.dismissal : 'not out'}
                    </div>
                  </td>
                  <td className="mono" style={{ padding: '8px 8px', textAlign: 'right', fontWeight: 600 }}>{b.runs}</td>
                  <td className="mono" style={{ padding: '8px 8px', textAlign: 'right', color: 'var(--ink-secondary)' }}>{b.balls}</td>
                  <td className="mono" style={{ padding: '8px 8px', textAlign: 'right', color: 'var(--ink-secondary)' }}>{b.fours}</td>
                  <td className="mono" style={{ padding: '8px 8px', textAlign: 'right', color: 'var(--ink-secondary)' }}>{b.sixes}</td>
                  <td className="mono" style={{ padding: '8px 14px', textAlign: 'right', color: 'var(--ink-secondary)' }}>{b.strikeRate.toFixed(1)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Extras + FOW */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          padding: '8px 14px',
          borderBottom: '1px solid var(--hairline)',
          background: 'var(--bg)',
          fontSize: 11.5,
        }}
        className="mono"
      >
        <span>
          Extras: <strong>{inn.extras.total}</strong> (w {inn.extras.wides}, nb {inn.extras.noBalls}, b {inn.extras.byes}, lb {inn.extras.legByes})
        </span>
        {inn.fallOfWickets.length > 0 && (
          <span style={{ color: 'var(--ink-muted)' }}>
            FOW: {inn.fallOfWickets.map((f) => `${f.wicketNumber}-${f.runs} (${f.overs})`).join(' · ')}
          </span>
        )}
      </div>

      {/* Bowling Table */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--hairline)', color: 'var(--ink-muted)', textAlign: 'left' }}>
              <th className="eyebrow" style={{ padding: '8px 14px', fontWeight: 500 }}>Bowler</th>
              <th className="eyebrow tabular" style={{ padding: '8px 8px', textAlign: 'right' }}>O</th>
              <th className="eyebrow tabular" style={{ padding: '8px 8px', textAlign: 'right' }}>R</th>
              <th className="eyebrow tabular" style={{ padding: '8px 8px', textAlign: 'right' }}>W</th>
              <th className="eyebrow tabular" style={{ padding: '8px 8px', textAlign: 'right' }}>Wd</th>
              <th className="eyebrow tabular" style={{ padding: '8px 14px', textAlign: 'right' }}>Econ</th>
            </tr>
          </thead>
          <tbody>
            {inn.bowlers.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: 14, color: 'var(--ink-muted)' }}>No bowlers yet.</td>
              </tr>
            ) : (
              inn.bowlers.map((bw) => (
                <tr key={bw.name} style={{ borderBottom: '1px solid var(--hairline)' }}>
                  <td style={{ padding: '8px 14px' }}>
                    <button
                      type="button"
                      onClick={() => onSelectPlayer({ kind: 'bowler', data: bw })}
                      style={{ fontWeight: 600, textDecoration: 'underline', textDecorationColor: 'var(--hairline-strong)', textUnderlineOffset: 2 }}
                    >
                      {bw.name}
                    </button>
                  </td>
                  <td className="mono" style={{ padding: '8px 8px', textAlign: 'right' }}>{bw.overs}</td>
                  <td className="mono" style={{ padding: '8px 8px', textAlign: 'right' }}>{bw.runs}</td>
                  <td className="mono" style={{ padding: '8px 8px', textAlign: 'right', fontWeight: 700, color: bw.wickets > 0 ? 'var(--wicket)' : 'var(--ink)' }}>{bw.wickets}</td>
                  <td className="mono" style={{ padding: '8px 8px', textAlign: 'right', color: 'var(--ink-muted)' }}>{bw.wides}</td>
                  <td className="mono" style={{ padding: '8px 14px', textAlign: 'right' }}>{bw.economy.toFixed(2)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function ScorecardTab({ innings1, innings2, summaries, onSelectPlayer }: ScorecardTabProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <InningsBlock
        inn={innings1}
        summary={summaries.find((s) => s.innings === 1)?.text}
        onSelectPlayer={onSelectPlayer}
      />
      {innings2 && (
        <InningsBlock
          inn={innings2}
          summary={summaries.find((s) => s.innings === 2)?.text}
          onSelectPlayer={onSelectPlayer}
        />
      )}
    </div>
  );
}
