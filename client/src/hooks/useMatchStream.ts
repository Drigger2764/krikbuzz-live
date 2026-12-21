import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch, buildWsUrl } from '../api/client';
import { computeClientScore } from '../api/scoring';
import type {
  BallRecord,
  ChatMessageRecord,
  ConnectionState,
  InningsSummaryItem,
  LeaderboardEntry,
  MatchDetailResponse,
  MatchScoreSnapshot,
  WsEvent,
} from '../api/types';

export interface CelebrationEvent {
  id: number;
  kind: 'four' | 'six' | 'wicket' | 'milestone';
  label: string;
  detail?: string;
}

export interface PredictionWindowEvent {
  game: number;
  innings: number;
  over: number;
  locked: boolean;
}

const CACHE_PREFIX = 'krikbuzz:lastMatch:';

export function useMatchStream(matchId: string, token: string | null) {
  const [match, setMatch] = useState<MatchDetailResponse['match'] | null>(null);
  const [allBalls, setAllBalls] = useState<BallRecord[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardDeltas, setLeaderboardDeltas] = useState<Record<number, number>>({});
  const [summaries, setSummaries] = useState<InningsSummaryItem[]>([]);
  const [predWindow, setPredWindow] = useState<PredictionWindowEvent | null>(null);
  const [viewers, setViewers] = useState(0);
  const [simRunning, setSimRunning] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connState, setConnState] = useState<ConnectionState>('offline');
  const [recoveringCount, setRecoveringCount] = useState(0);
  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null);
  const [lastUpdatedSeq, setLastUpdatedSeq] = useState(0);
  const [overJustEnded, setOverJustEnded] = useState<{ over: number; runs: number; wickets: number } | null>(null);
  const [scoredEventCount, setScoredEventCount] = useState(0);

  const lastSeqRef = useRef(0);
  const pendingEventsRef = useRef<WsEvent[]>([]);
  const rafRef = useRef<number | null>(null);
  const ballTimestampsRef = useRef<number[]>([]);
  const recoveringTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const celebCounterRef = useRef(0);
  const matchRef = useRef(match);
  matchRef.current = match;

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [detail, ballsRes, chatRes, lbRes] = await Promise.all([
        apiFetch<MatchDetailResponse>(`/api/matches/${encodeURIComponent(matchId)}`, { token }),
        apiFetch<{ balls: BallRecord[] }>(`/api/matches/${encodeURIComponent(matchId)}/balls?since=0`, { token }),
        apiFetch<{ messages: ChatMessageRecord[] }>(`/api/matches/${encodeURIComponent(matchId)}/chat`, { token }),
        apiFetch<{ leaderboard: LeaderboardEntry[] }>(`/api/matches/${encodeURIComponent(matchId)}/leaderboard`, { token }),
      ]);

      setMatch(detail.match);
      setSimRunning(detail.simRunning);
      setViewers(detail.viewers);
      setSummaries(detail.summaries);
      setAllBalls(ballsRes.balls);
      setChatMessages(chatRes.messages);
      setLeaderboard(lbRes.leaderboard);

      const maxSeq = ballsRes.balls.length > 0 ? ballsRes.balls[ballsRes.balls.length - 1].seq : 0;
      lastSeqRef.current = maxSeq;
      setLastUpdatedSeq(maxSeq);

      // Save latest snapshot for offline PWA shell viewing.
      try {
        localStorage.setItem(`${CACHE_PREFIX}${matchId}`, JSON.stringify({ detail, balls: ballsRes.balls.slice(-40) }));
      } catch {
        // ignore quota
      }
    } catch (err) {
      // Attempt offline cached fallback before surfacing hard error.
      let restored = false;
      try {
        const raw = localStorage.getItem(`${CACHE_PREFIX}${matchId}`);
        if (raw) {
          const cached = JSON.parse(raw) as { detail: MatchDetailResponse; balls: BallRecord[] };
          setMatch(cached.detail.match);
          setSummaries(cached.detail.summaries);
          setAllBalls(cached.balls);
          restored = true;
        }
      } catch {
        // ignore
      }
      if (!restored) {
        setError(err instanceof Error ? err.message : 'Failed to load match');
      }
    } finally {
      setLoading(false);
    }
  }, [matchId, token]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  // Flush queued WS frames once per animation frame to guarantee 60fps under bursts.
  const flushEvents = useCallback(() => {
    rafRef.current = null;
    const batch = pendingEventsRef.current;
    if (batch.length === 0) return;
    pendingEventsRef.current = [];

    const now = Date.now();
    const newBalls: BallRecord[] = [];
    const commentaryUpdates = new Map<number, string>();
    const newChats: ChatMessageRecord[] = [];

    for (const evt of batch) {
      if (evt.type === 'ball') {
        if (evt.seq > lastSeqRef.current) {
          lastSeqRef.current = evt.seq;
          newBalls.push(evt);
          ballTimestampsRef.current.push(now);
        }
      } else if (evt.type === 'commentary') {
        commentaryUpdates.set(evt.seq, evt.commentary);
      } else if (evt.type === 'chat') {
        newChats.push(evt.message);
      } else if (evt.type === 'leaderboard') {
        setLeaderboard(evt.entries);
        setLeaderboardDeltas(evt.deltas);
        setScoredEventCount((c) => c + 1);
        setTimeout(() => setLeaderboardDeltas({}), 2200);
      } else if (evt.type === 'prediction_open') {
        setPredWindow({ game: evt.game, innings: evt.innings, over: evt.over, locked: false });
      } else if (evt.type === 'prediction_locked') {
        setPredWindow((prev) =>
          prev && prev.game === evt.game && prev.innings === evt.innings && prev.over === evt.over
            ? { ...prev, locked: true }
            : { game: evt.game, innings: evt.innings, over: evt.over, locked: true }
        );
      } else if (evt.type === 'innings_summary') {
        setSummaries((prev) => {
          const rest = prev.filter((s) => s.innings !== evt.innings);
          return [...rest, { innings: evt.innings, text: evt.text }].sort((a, b) => a.innings - b.innings);
        });
      } else if (evt.type === 'presence') {
        setViewers(evt.viewers);
      }
    }

    // Keep only timestamps in the last 1000ms to detect catch-up bursts (>3 events/sec).
    ballTimestampsRef.current = ballTimestampsRef.current.filter((t) => now - t < 1000);
    const isBurst = ballTimestampsRef.current.length > 3 || newBalls.length > 3;

    if (newBalls.length > 1) {
      setRecoveringCount((c) => c + newBalls.length);
      if (recoveringTimerRef.current) clearTimeout(recoveringTimerRef.current);
      recoveringTimerRef.current = setTimeout(() => setRecoveringCount(0), 2200);
    }

    if (newBalls.length > 0 || commentaryUpdates.size > 0) {
      setAllBalls((prev) => {
        const bySeq = new Map<number, BallRecord>();
        for (const b of prev) bySeq.set(b.seq, b);
        for (const nb of newBalls) {
          bySeq.set(nb.seq, { ...nb });
        }
        for (const [seq, text] of commentaryUpdates) {
          const existing = bySeq.get(seq);
          if (existing) bySeq.set(seq, { ...existing, commentary: text });
        }
        const next = Array.from(bySeq.values()).sort((a, b) => a.seq - b.seq);
        return next;
      });
      if (newBalls.length > 0) {
        const latest = newBalls[newBalls.length - 1];
        setLastUpdatedSeq(latest.seq);
        setMatch((prev) => (prev && latest.game > prev.current_game ? { ...prev, current_game: latest.game } : prev));
        if (latest.game !== matchRef.current?.current_game) {
          setSummaries([]);
        }
        if (latest.legal && latest.ball_in_over === 6) {
          setOverJustEnded({ over: latest.over, runs: latest.runs_bat + latest.extras, wickets: latest.wicket ? 1 : 0 });
        }

        // Skip celebratory effects during catch-up replay bursts (>3 balls/sec).
        if (!isBurst) {
          if (latest.wicket) {
            celebCounterRef.current += 1;
            setCelebration({
              id: celebCounterRef.current,
              kind: 'wicket',
              label: 'WICKET',
              detail: `${latest.dismissed || latest.batter} ${latest.wicket_type || 'out'} b ${latest.bowler}`,
            });
          } else if (latest.runs_bat === 6 && latest.extra_type !== 'bye' && latest.extra_type !== 'legbye') {
            celebCounterRef.current += 1;
            setCelebration({
              id: celebCounterRef.current,
              kind: 'six',
              label: 'SIX',
              detail: `${latest.batter} off ${latest.bowler}`,
            });
          } else if (latest.runs_bat === 4 && latest.extra_type !== 'bye' && latest.extra_type !== 'legbye') {
            celebCounterRef.current += 1;
            setCelebration({
              id: celebCounterRef.current,
              kind: 'four',
              label: 'FOUR',
              detail: `${latest.batter} off ${latest.bowler}`,
            });
          }
        }
      }
    }

    if (newChats.length > 0) {
      setChatMessages((prev) => {
        const seen = new Set(prev.filter((m) => m.id > 0).map((m) => m.id));
        const next = [...prev];
        for (const m of newChats) {
          if (!seen.has(m.id)) {
            seen.add(m.id);
            next.push({ ...m, clientState: 'delivered' });
          }
        }
        return next.slice(-120);
      });
    }
  }, []);

  // Resilient WebSocket lifecycle with exponential backoff & seq replay.
  useEffect(() => {
    if (loading || !match) return;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closedByUser = false;
    let attempt = 0;

    const connect = () => {
      if (closedByUser) return;
      setConnState(attempt === 0 ? 'reconnecting' : 'reconnecting');
      const url = buildWsUrl(matchId, lastSeqRef.current, token);
      ws = new WebSocket(url);

      ws.onopen = () => {
        attempt = 0;
        setConnState('live');
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(String(event.data)) as WsEvent;
          pendingEventsRef.current.push(parsed);
          if (rafRef.current === null) {
            rafRef.current = requestAnimationFrame(flushEvents);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (closedByUser) return;
        attempt += 1;
        setConnState(attempt >= 4 ? 'offline' : 'reconnecting');
        const delay = Math.min(8000, 1000 * Math.pow(1.6, attempt - 1));
        reconnectTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    const onOnline = () => {
      attempt = 0;
      if (!ws || ws.readyState === WebSocket.CLOSED) connect();
    };
    const onOffline = () => setConnState('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (recoveringTimerRef.current) clearTimeout(recoveringTimerRef.current);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      ws?.close();
    };
  }, [matchId, match?.id, loading, token, flushEvents]);

  // Derived active-game balls & live computed snapshot.
  const currentGame = useMemo(() => {
    if (allBalls.length > 0) return allBalls[allBalls.length - 1].game;
    return match?.current_game ?? 1;
  }, [allBalls, match?.current_game]);

  const gameBalls = useMemo(
    () => allBalls.filter((b) => b.game === currentGame),
    [allBalls, currentGame]
  );

  const snapshot: MatchScoreSnapshot | null = useMemo(() => {
    if (!match) return null;
    return computeClientScore(gameBalls, match.team_a, match.team_b, currentGame);
  }, [match, gameBalls, currentGame]);

  const clearCelebration = useCallback(() => setCelebration(null), []);

  const appendOptimisticChat = useCallback((msg: ChatMessageRecord) => {
    setChatMessages((prev) => [...prev, msg]);
  }, []);

  const updateOptimisticChat = useCallback((tempId: number, patch: Partial<ChatMessageRecord> | null) => {
    setChatMessages((prev) => {
      if (patch === null) return prev.filter((m) => m.id !== tempId);
      return prev.map((m) => {
        if (m.id !== tempId) return m;
        // If server confirmed with real ID already delivered via WS, remove temp duplicate.
        if (patch.id && prev.some((x) => x.id === patch.id && x.id !== tempId)) {
          return null as unknown as ChatMessageRecord;
        }
        return { ...m, ...patch };
      }).filter(Boolean);
    });
  }, []);

  return {
    match,
    gameBalls,
    allBalls,
    snapshot,
    chatMessages,
    appendOptimisticChat,
    updateOptimisticChat,
    leaderboard,
    leaderboardDeltas,
    summaries,
    predWindow,
    viewers,
    simRunning,
    setSimRunning,
    loading,
    error,
    reload: loadInitial,
    connState,
    recoveringCount,
    celebration,
    clearCelebration,
    lastUpdatedSeq,
    overJustEnded,
    scoredEventCount,
  };
}
