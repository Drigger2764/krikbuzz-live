import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ApiError, apiFetch } from '../api/client';
import type { ChatMessageRecord } from '../api/types';
import { useAuth } from '../hooks/useAuth';
import { DURATION, EASE_OUT } from '../motion/tokens';
import { ArrowDownIcon, SendIcon } from './Icons';

interface ChatTabProps {
  matchId: string;
  messages: ChatMessageRecord[];
  onOptimisticAdd: (msg: ChatMessageRecord) => void;
  onOptimisticUpdate: (tempId: number, patch: Partial<ChatMessageRecord> | null) => void;
  onOpenAuth: () => void;
}

export function ChatTab({
  matchId,
  messages,
  onOptimisticAdd,
  onOptimisticUpdate,
  onOpenAuth,
}: ChatTabProps) {
  const { user, token } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [unreadBelow, setUnreadBelow] = useState(0);

  const listRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const prevLenRef = useRef(messages.length);
  const tempIdRef = useRef(-1);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (messages.length > prevLenRef.current) {
      if (atBottomRef.current) {
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
        setUnreadBelow(0);
      } else {
        setUnreadBelow((n) => n + (messages.length - prevLenRef.current));
      }
    }
    prevLenRef.current = messages.length;
  }, [messages.length]);

  const onScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    atBottomRef.current = nearBottom;
    if (nearBottom) setUnreadBelow(0);
  };

  const scrollToBottom = () => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    setUnreadBelow(0);
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !token) {
      onOpenAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed || sending || cooldown > 0) return;

    setFormError(null);
    setSending(true);
    const tempId = tempIdRef.current--;
    onOptimisticAdd({
      id: tempId,
      match_id: matchId,
      user_id: user.id,
      user_name: user.name,
      text: trimmed,
      created_at: new Date().toISOString(),
      clientState: 'sending',
    });
    setText('');

    try {
      const res = await apiFetch<{ message: ChatMessageRecord }>(
        `/api/matches/${encodeURIComponent(matchId)}/chat`,
        {
          method: 'POST',
          token,
          body: JSON.stringify({ text: trimmed }),
        }
      );
      onOptimisticUpdate(tempId, { ...res.message, clientState: 'delivered' });
      scrollToBottom();
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        onOptimisticUpdate(tempId, { clientState: 'blocked', blockReason: err.message });
      } else if (err instanceof ApiError && err.status === 429) {
        onOptimisticUpdate(tempId, null);
        setText(trimmed);
        setCooldown(err.retryAfter ?? 5);
        setFormError(err.message);
      } else {
        onOptimisticUpdate(tempId, null);
        setText(trimmed);
        setFormError(err instanceof Error ? err.message : 'Failed to send');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-label="Live fan chat"
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        border: '1px solid var(--hairline)',
        background: 'var(--surface)',
        borderRadius: '2px',
        overflow: 'hidden',
        height: 490,
      }}
    >
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '9px 14px',
          background: 'var(--surface-2)',
          borderBottom: '1px solid var(--hairline)',
        }}
      >
        <span className="eyebrow">Fan Box · Moderated Chat</span>
        <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
          5 msg / 10s · 300 max
        </span>
      </header>

      <div
        ref={listRef}
        onScroll={onScroll}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '10px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        {messages.length === 0 ? (
          <div style={{ margin: 'auto', textAlign: 'center', color: 'var(--ink-muted)', fontSize: 12.5 }}>
            No messages yet. Say something about the match.
          </div>
        ) : (
          messages.map((m) => {
            const isMine = user?.id === m.user_id;
            const isBlocked = m.clientState === 'blocked';
            return (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 6 }}
                animate={
                  isBlocked
                    ? { opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] }
                    : { opacity: m.clientState === 'sending' ? 0.65 : 1, y: 0, x: 0 }
                }
                transition={{ duration: isBlocked ? 0.4 : DURATION.fast, ease: EASE_OUT }}
                style={{
                  alignSelf: isMine ? 'flex-end' : 'flex-start',
                  maxWidth: '82%',
                  padding: '8px 11px',
                  border: `1px solid ${
                    isBlocked ? 'var(--wicket-border)' : isMine ? 'var(--accent-border)' : 'var(--hairline)'
                  }`,
                  background: isBlocked ? 'var(--wicket-soft)' : isMine ? 'var(--accent-soft)' : 'var(--bg)',
                  borderRadius: '2px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginBottom: 2 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: isBlocked ? 'var(--wicket)' : isMine ? 'var(--accent)' : 'var(--ink)' }}>
                    {m.user_name}
                  </span>
                  <span className="mono" style={{ fontSize: 10, color: 'var(--ink-muted)' }}>
                    {isBlocked
                      ? 'blocked'
                      : m.clientState === 'sending'
                        ? 'sending'
                        : new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--ink)', wordBreak: 'break-word' }}>{m.text}</div>
                {isBlocked && m.blockReason && (
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--wicket)', marginTop: 4 }}>
                    Not posted: {m.blockReason}
                  </div>
                )}
              </motion.div>
            );
          })
        )}
      </div>

      <AnimatePresence>
        {unreadBelow > 0 && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            onClick={scrollToBottom}
            className="btn btn-primary btn-sm"
            style={{ position: 'absolute', bottom: 64, left: '50%', transform: 'translateX(-50%)', zIndex: 10 }}
          >
            <ArrowDownIcon size={12} />
            {unreadBelow} new {unreadBelow === 1 ? 'message' : 'messages'}
          </motion.button>
        )}
      </AnimatePresence>

      {formError && (
        <div role="alert" className="mono" style={{ padding: '6px 14px', fontSize: 11, color: 'var(--wicket)', background: 'var(--wicket-soft)', borderTop: '1px solid var(--wicket-border)' }}>
          {formError}
        </div>
      )}

      <form
        onSubmit={handleSend}
        style={{
          display: 'flex',
          gap: 8,
          padding: 10,
          borderTop: '1px solid var(--hairline)',
          background: 'var(--surface-2)',
        }}
      >
        {user ? (
          <>
            <input
              className="input"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write a message..."
              maxLength={300}
              aria-label="Chat message"
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={sending || cooldown > 0 || text.trim().length === 0}
              style={{ minWidth: 82 }}
            >
              {cooldown > 0 ? `${cooldown}s` : (
                <>
                  <SendIcon size={13} /> Send
                </>
              )}
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-primary" onClick={onOpenAuth} style={{ width: '100%' }}>
            Sign in to join fan chat
          </button>
        )}
      </form>
    </section>
  );
}
