import { useState } from 'react';
import { apiFetch } from '../api/client';
import { PauseIcon, PlayIcon, ShieldIcon, StepIcon } from './Icons';

interface AdminPanelProps {
  matchId: string;
  token: string;
  running: boolean;
  onRunningChange: (running: boolean) => void;
}

export function AdminPanel({ matchId, token, running, onRunningChange }: AdminPanelProps) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const act = async (action: 'start' | 'stop' | 'step') => {
    setBusy(true);
    setStatus(null);
    try {
      const res = await apiFetch<{ running: boolean; ball?: { seq: number } }>(
        `/api/matches/${encodeURIComponent(matchId)}/simulate`,
        {
          method: 'POST',
          token,
          body: JSON.stringify({ action }),
        }
      );
      onRunningChange(res.running);
      setStatus(
        action === 'step' && res.ball
          ? `Stepped delivery #${res.ball.seq}`
          : res.running
            ? 'Simulator running (2.5s ticks)'
            : 'Simulator paused'
      );
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Command failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Admin simulator controls"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 10,
        padding: '10px 14px',
        border: '1px solid var(--accent-border)',
        background: 'var(--accent-soft)',
        borderRadius: '2px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <ShieldIcon size={14} />
        <span className="eyebrow" style={{ color: 'var(--accent)' }}>Admin Control · Simulator</span>
        <span className="mono" style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>
          {status || (running ? 'Running' : 'Paused')}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 6 }}>
        <button type="button" className="btn btn-sm" disabled={busy || running} onClick={() => act('start')}>
          <PlayIcon size={12} /> Start
        </button>
        <button type="button" className="btn btn-sm" disabled={busy || !running} onClick={() => act('stop')}>
          <PauseIcon size={12} /> Stop
        </button>
        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => act('step')}>
          <StepIcon size={12} /> Step Ball
        </button>
      </div>
    </section>
  );
}
