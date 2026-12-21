import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { apiFetch } from '../api/client';
import { useVoiceAsk } from '../hooks/useVoiceAsk';
import { DURATION, EASE_OUT } from '../motion/tokens';
import { ChevronDownIcon, MicIcon, SparkleIcon } from './Icons';

interface AskEntry {
  id: number;
  question: string;
  answer: string;
  intent: string;
  factsUsed: string[];
  facts: Record<string, unknown>;
  groundedFallback: boolean;
}

const SUGGESTIONS = [
  'Who is the top scorer?',
  'What is the current run rate?',
  'Who has the most wickets?',
  'How many sixes so far?',
  'Summarize the last over',
  'Who leads predictions?',
];

function WordReveal({ text }: { text: string }) {
  const words = text.split(' ');
  const [visibleCount, setVisibleCount] = useState(1);

  useEffect(() => {
    setVisibleCount(1);
    const id = setInterval(() => {
      setVisibleCount((c) => {
        if (c >= words.length) {
          clearInterval(id);
          return c;
        }
        return c + 2;
      });
    }, 30);
    return () => clearInterval(id);
  }, [text, words.length]);

  return <span>{words.slice(0, visibleCount).join(' ')}</span>;
}

export function AskTab({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<AskEntry[]>([]);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const askQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    setQuestion('');
    try {
      const res = await apiFetch<{
        answer: string;
        intent?: string;
        factsUsed?: string[];
        facts?: Record<string, unknown>;
        groundedFallback?: boolean;
      }>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
        method: 'POST',
        body: JSON.stringify({ question: trimmed }),
      });
      setHistory((prev) => [
        {
          id: Date.now(),
          question: trimmed,
          answer: res.answer,
          intent: res.intent ?? 'unknown',
          factsUsed: res.factsUsed ?? [],
          facts: res.facts ?? {},
          groundedFallback: Boolean(res.groundedFallback),
        },
        ...prev,
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not ask match');
      setQuestion(trimmed);
    } finally {
      setBusy(false);
    }
  };

  const voice = useVoiceAsk((transcript) => {
    setQuestion(transcript);
    void askQuestion(transcript);
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askQuestion(question);
  };

  return (
    <section
      aria-label="Ask the match"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      <div
        style={{
          border: '1px solid var(--hairline)',
          background: 'var(--surface)',
          borderRadius: '2px',
          padding: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
          <SparkleIcon size={14} />
          <span className="eyebrow">Grounded Match Desk · Zero Hallucination</span>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 8 }}>
          <input
            className="input"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about score, run rate, top scorer, last over..."
            maxLength={300}
            aria-label="Ask a question about the match"
          />
          {voice.supported && (
            <button
              type="button"
              className={`btn ${voice.listening ? 'btn-danger' : ''}`}
              onClick={voice.toggle}
              aria-label={voice.listening ? 'Stop voice input' : 'Ask by voice'}
              title={voice.listening ? 'Listening...' : 'Voice question'}
            >
              <MicIcon size={14} />
            </button>
          )}
          <button type="submit" className="btn btn-primary" disabled={busy || !question.trim()}>
            {busy ? 'Checking...' : 'Ask'}
          </button>
        </form>

        {/* Quick suggestions */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              className="btn btn-sm"
              style={{ fontWeight: 500, fontSize: 11.5 }}
              disabled={busy}
              onClick={() => void askQuestion(s)}
            >
              {s}
            </button>
          ))}
        </div>

        {error && (
          <div role="alert" className="mono" style={{ marginTop: 10, fontSize: 11.5, color: 'var(--wicket)' }}>
            {error}
          </div>
        )}
      </div>

      {/* Answer History */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {history.length === 0 ? (
          <div
            style={{
              padding: '28px 16px',
              border: '1px solid var(--hairline)',
              background: 'var(--surface)',
              textAlign: 'center',
              color: 'var(--ink-muted)',
              fontSize: 12.5,
            }}
          >
            Every answer is computed from live database rows and validated so no stat can be invented.
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {history.map((item, idx) => {
              const isOpen = expandedId === item.id;
              return (
                <motion.article
                  key={item.id}
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: DURATION.base, ease: EASE_OUT }}
                  style={{
                    border: '1px solid var(--hairline)',
                    background: 'var(--surface)',
                    borderRadius: '2px',
                    padding: 14,
                  }}
                >
                  <div className="eyebrow" style={{ marginBottom: 4 }}>{item.question}</div>
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: 'var(--ink)' }}>
                    {idx === 0 ? <WordReveal text={item.answer} /> : item.answer}
                  </p>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : item.id)}
                      className="mono"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: 11,
                        color: 'var(--ink-muted)',
                      }}
                    >
                      <ChevronDownIcon
                        size={12}
                        className={undefined}
                      />
                      <span>
                        Grounded in: {item.factsUsed.length > 0 ? item.factsUsed.join(', ') : 'scope rules'}
                      </span>
                    </button>
                    {item.groundedFallback && (
                      <span className="mono" style={{ fontSize: 10, color: 'var(--six)' }}>
                        Verified template fallback
                      </span>
                    )}
                  </div>

                  <AnimatePresence>
                    {isOpen && Object.keys(item.facts).length > 0 && (
                      <motion.pre
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: DURATION.fast, ease: EASE_OUT }}
                        className="mono"
                        style={{
                          margin: '8px 0 0',
                          padding: 10,
                          background: 'var(--bg)',
                          border: '1px solid var(--hairline)',
                          fontSize: 11,
                          overflowX: 'auto',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        {JSON.stringify(item.facts, null, 2)}
                      </motion.pre>
                    )}
                  </AnimatePresence>
                </motion.article>
              );
            })}
          </AnimatePresence>
        )}
      </div>
    </section>
  );
}
