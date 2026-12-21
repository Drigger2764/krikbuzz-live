import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../hooks/useAuth';
import { DURATION, EASE_OUT } from '../motion/tokens';
import { XIcon } from './Icons';

interface AuthSheetProps {
  open: boolean;
  onClose: () => void;
}

export function AuthSheet({ open, onClose }: AuthSheetProps) {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await signup(email, password, name);
      }
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={mode === 'login' ? 'Sign in' : 'Create fan account'}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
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
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: DURATION.base, ease: EASE_OUT }}
            style={{
              position: 'relative',
              width: 'min(420px, 100%)',
              background: 'var(--surface)',
              border: '1px solid var(--hairline)',
              borderRadius: '22px',
              boxShadow: 'var(--shadow-lg)',
              padding: 26,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <div className="eyebrow">{mode === 'login' ? 'Account Access' : 'New Fan Pass'}</div>
                <h2 style={{ margin: '2px 0 0', fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 700 }}>
                  {mode === 'login' ? 'Sign in to Krikbuzz' : 'Create fan account'}
                </h2>
              </div>
              <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close auth dialog">
                <XIcon size={14} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', border: '1px solid var(--hairline)', marginBottom: 16 }}>
              {(['login', 'signup'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    setError(null);
                  }}
                  style={{
                    height: 34,
                    fontSize: 12.5,
                    fontWeight: 600,
                    background: mode === m ? 'var(--surface-2)' : 'transparent',
                    color: mode === m ? 'var(--ink)' : 'var(--ink-muted)',
                    borderBottom: mode === m ? '2px solid var(--accent)' : '2px solid transparent',
                  }}
                >
                  {m === 'login' ? 'Sign in' : 'Sign up'}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {mode === 'signup' && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span className="eyebrow">Display Name</span>
                  <input
                    className="input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rohan"
                    required
                    maxLength={60}
                  />
                </label>
              )}

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span className="eyebrow">Email</span>
                <input
                  className="input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span className="eyebrow">Password</span>
                <input
                  className="input"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  required
                  minLength={6}
                />
              </label>

              {error && (
                <div
                  role="alert"
                  style={{
                    padding: '8px 10px',
                    fontSize: 12,
                    color: 'var(--wicket)',
                    background: 'var(--wicket-soft)',
                    border: '1px solid var(--wicket-border)',
                  }}
                >
                  {error}
                </div>
              )}

              <button type="submit" className="btn btn-primary" disabled={busy} style={{ height: 38 }}>
                {busy ? 'Working...' : mode === 'login' ? 'Sign in' : 'Create account'}
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
