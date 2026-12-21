# Krikbuzz Live — Execution Plan

Solo hackathon build: real-time cricket match centre with AI, served from one Node origin (API + WebSocket + built React SPA).

## Non-Negotiables
- Every number on screen originates from the API / WebSocket / Postgres database. Zero hardcoded UI metrics.
- `seq` is per-match, strictly increasing (`BIGINT` serialized as JS integer), assigned transactionally, never reset on demo loop.
- Realtime delivery is never blocked by AI calls (insert ball -> broadcast immediately -> fire-and-forget commentary).
- Clean, small modules with plain names and "WHY" comments explainable in a 20-minute walkthrough.
- Broadcast scorebug meets printed scorecard aesthetic: editorial typography (`Barlow Condensed` + `IBM Plex Sans` + `IBM Plex Mono`), 1px hairline borders, dark/light themes, zero emojis, zero SaaS/vibecoded tropes.
- Purposeful, 60fps transform/opacity-only motion obeying `prefers-reduced-motion` and skipping celebrations during catch-up bursts (>3 events/sec).

## Phases & Gates

### Phase 1 — Backend Core
**Scope:**
1. Project scaffold (`package.json`, `tsconfig.json`, `vitest.config.ts`, `.env.example`, `.gitignore`).
2. Database layer (`pg` pool + SQL migrations on boot + idempotent seed for `demo` + 2 static matches + admin from env). Support PGlite in tests/local zero-config when `DATABASE_URL` is absent.
3. Auth & roles (`M1`): zod validation, bcrypt, JWT 7d, server-side role middleware, auth rate limit, WS optional token verification.
4. Pure scoring engine (`M2`): `computeScore(balls)` with legal/illegal ball rules, strike/bowler tables, fours, sixes, current-over chips, target, required rate, partnerships, fall of wickets, result text.
5. Match simulator: 20-over, 2-innings T20 with fictional 11-player squads, powerplay/middle/death weighted model, strike rotation, wickets, ~10s inter-game pause, infinite loop (`game+1`, `seq` monotonic), idempotent DB resume, admin `start`/`stop`/`step`.
6. WebSocket Hub (`M3`): rooms per match, serialize-once broadcast, ping/pong heartbeat, backpressure eviction, buffering reconnect replay (`seq > since` from DB then flush live buffer skipping `seq <= lastSent`), `PubSub` interface (`MemoryPubSub` + `RedisPubSub`).
7. Core routes: `/api/health`, `/api/auth/signup`, `/api/auth/login`, `/api/matches`, `/api/matches/:id/balls?since=`, `/api/matches/:id/simulate`, `/ws`.

**Gate 1:** All Phase 1 unit tests (`scoring`, `hub` replay/ordering/dedupe) and core API contract tests green locally. Commit per step.

### Phase 2 — Game & AI Features
**Scope:**
1. Predictions (`M4`): bucket `'0-5' | '6-10' | '11+'`, opens for over `N+1` after over `N` ends (and over `1` before first ball), locks server-side on first ball of the over, UNIQUE constraint (`409` on duplicate), reject past/locked/invalid, idempotent scoring transaction (10 exact / 3 adjacent), live `leaderboard`, `prediction_open`, `prediction_locked` WS events.
2. Chat (`M5`): auth required, 300-char cap, HTML stripping, sliding-window rate limit (`5 / 10s / user`, `429` + `Retry-After`), local blocklist + LLM moderation BEFORE save/broadcast (`422` when blocked), persisted & broadcast as `"chat"`.
3. AI module (`M6` & `G2`):
   - `llm.ts`: Gemini free flash (`GEMINI_API_KEY`) or Groq (`GROQ_API_KEY` via `LLM_PROVIDER`), 4s timeout, deterministic fallback when unavailable.
   - `commentary.ts`: async bounded queue (concurrency 2), 1 line <= 20 words, facts from that ball + score snapshot only, persisted & broadcast as `"commentary"`.
   - `ask.ts`: two-step grounded Q&A (intent classification from whitelist -> parameterized SQL fact computation -> phrased answer -> number-grounding verification against fact numbers with template fallback). Polite refusal listing supported questions for unsupported intents.
   - `summary.ts` (`G2`): 3-highlight innings summary from computed facts, stored in `innings_summaries` & pushed as `"innings_summary"`.

**Gate 2:** All Phase 2 unit + feature contract tests green (predictions, duplicate 409, locked rejection, 422 moderation, 429 rate limit, ask grounding with no invented numbers). Commit per step.

### Phase 3 — Frontend with Motion & Interaction
**Scope:**
1. Vite + React + TypeScript setup, CSS variables (`tokens.css`) dark/light theme, `Barlow Condensed` + `IBM Plex Sans` + `IBM Plex Mono`, favicon, meta tags, 404 route.
2. Motion tokens (`client/src/motion/tokens.ts`): durations `120 / 200 / 320 / 600ms`, 2 easings, 1 spring, `prefers-reduced-motion` hook.
3. Resilient WS client: rAF batching, `since=lastSeq` reconnect, buffering indicator (`Recovering N balls...`), connection pill (`Live / Reconnecting / Offline`), catch-up burst suppression (>3 events/sec).
4. Match List page: live card pulse, upcoming & completed states, skeleton loaders, error retry.
5. Match Centre page with animated sliding tab underline + mobile swipe (`Live`, `Scorecard`, `Predict`, `Chat`, `Ask`):
   - Broadcast `Scorebug` with `Odometer` digit rolls, boundary sweep (FOUR), lazy-loaded SVG arc + canvas particle burst (SIX, <=40 particles, <=900ms), horizontal shake + edge flash + dismissal slide (WICKET), mute celebrations toggle.
   - `ThisOverStrip` (spring ball chips, wipe at over end, summary slide-in).
   - `BallFeed` (height-animated top insertion, commentary shimmer -> fade, tap/hover popover, jump-to-live button).
   - `PlayerSheet` (batter/bowler details, 50/100 ring-fill milestone animation).
   - Lazy-loaded `WormChart` (live SVG draw, hover/touch scrub tooltip, text alternative) & `ManhattanChart` (staggered bar grow, keyboard-accessible tooltips).
   - `ScorecardTab` (dense printed batting/bowling tables, fall of wickets, innings summaries).
   - `PredictTab` (tappable bucket cards, countdown ring, lock animation, flip result hit/near/miss, count-up points, my streak).
   - `Leaderboard` (FLIP/layout reorder, floating `+10`/`+3` deltas, pinned user row).
   - `ChatTab` (optimistic send, delivered/blocked shake on 422, 429 countdown on button, new messages jump pill).
   - `AskTab` (suggestion chips, word-by-word reveal, grounded facts disclosure, Web Speech API mic with graceful fallback).
   - `AuthSheet` & admin-only `AdminPanel` (start/stop/step).
6. Accessibility: semantic HTML, visible focus rings, contrast AA, throttled `aria-live="polite"`, keyboard controls, text alternatives for charts.

**Gate 3:** Production client build passes, full browser verification on desktop (1440px) and mobile (360px) viewports covering Live, Scorecard, Predict, Chat, Ask, Match List, Light/Dark themes, with screenshots saved to `/docs/screens/`. Commit per step.

### Phase 4 — Load Test, Docs, Bonus & Deployment Prep
**Scope:**
1. `/scripts/loadtest.ts`: 50 concurrent WS clients, per-seq latency tracking (assert max < 1000ms), drop 10 clients and reconnect with `lastSeq`, verify missed balls arrive strictly in order BEFORE live balls.
2. Deployment config: `Dockerfile`, `render.yaml`, single-origin static serving, `wss://` auto-derivation, keep-alive ping instructions.
3. Bonus (after Gates 1–3 pass):
   - PWA (`manifest.webmanifest` + `sw.js` caching shell and last scorecard).
   - Voice "Ask the match" (integrated in `AskTab`).
   - Web Push wicket notifications (VAPID endpoints + opt-in toggle).
4. Docs: `README.md`, `ARCHITECTURE.md` (with Mermaid data-flow diagram, plain-language answers to reconnect/grounding/100k scaling, trade-offs), `CHECKLIST.md`.
5. Run full test suite + load test locally against live server process; verify everything green and document deployment command / live URL status clearly.

**Gate 4:** All unit tests, contract tests, 50-client WS load test, client build, and browser checks pass. Screenshots saved in `/docs/screens/`. Clean git history.
