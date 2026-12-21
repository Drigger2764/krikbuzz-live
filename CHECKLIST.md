# Krikbuzz Live — Verification Checklist

Honest status of every requirement. Local verification is complete; live-URL checks are marked ready to run once deployed to Render + Neon.

## Mandatory Requirements (M1–M7)

- [x] **M1 — Auth & Roles:** Zod validation, bcrypt hashing, 7-day JWT Bearer auth, signup always forces `role='fan'`, admin seeded from `ADMIN_EMAIL`/`ADMIN_PASSWORD`, auth IP rate limit, WS optional `?token=` check (`4401` on invalid JWT). _Evidence: `tests/api.contract.test.ts` passed (401/403/409/201/200)._
- [x] **M2 — Scoring Engine:** Pure `computeScore(balls)` with legal vs illegal ball rules (wides/no-balls re-bowled, byes/legbyes not charged to bowler, run-outs not credited to bowler), zero-guarded RR, batter/bowler stats, 4s/6s, current over chips, target, RRR, result text. _Evidence: `tests/scoring.test.ts` (5/5 passed)._
- [x] **M3 — Real-Time WS Hub & Replay:** Rooms per match, serialize-once broadcast, heartbeat ping/pong, slow-client backpressure drop, buffering reconnect protocol (`seq > since` DB replay -> deduplicated buffer flush -> live). _Evidence: `tests/hub.test.ts` (2/2 passed) & `scripts/loadtest.ts` (50 clients, `maxSpread=2ms < 1000ms`, 10/10 reconnect replay passed with zero gaps/dupes)._
- [x] **M4 — Over Predictions:** Buckets `'0-5' | '6-10' | '11+'`, server-side lock on first ball of over, UNIQUE constraint (`409` duplicate), reject past/locked/invalid, idempotent tx scoring (`10` exact / `3` adjacent / `0` opposite), WS `leaderboard` + `prediction_open` + `prediction_locked`. _Evidence: `tests/predictions.test.ts` (2/2) & `tests/features.test.ts` passed._
- [x] **M5 — Fan Chat:** Auth required, 300-char cap, HTML stripped, sliding-window `5 msg / 10s / user` (`429` + `Retry-After`), local blocklist + LLM moderation BEFORE save/broadcast (`422` when blocked). _Evidence: `tests/rateLimiter.test.ts` (1/1) & `tests/features.test.ts` passed._
- [x] **M6 — AI Commentary & Grounded Ask:**
  - Async commentary queue (concurrency 2), 1 line <= 20 words, deterministic template fallback, never blocks ball delivery.
  - Two-step grounded `/ask` with 12 whitelisted intents + `unsupported` refusal, parameterized queries, strict numeric firewall discarding hallucinated numbers. _Evidence: `tests/ask.test.ts` (3/3 passed — verified LLM hallucination `77` is blocked and replaced with exact `10 runs`)._
- [x] **M7 — Production UI, Motion & Accessibility:** Editorial broadcast scorebug + printed scorecard aesthetic (no purple gradients, no glassmorphism, no emojis), `Barlow Condensed` + `IBM Plex Sans` + `IBM Plex Mono`, tabular-nums, dark/light theme toggle, motion tokens (`120/200/320/600ms`), odometer digits, spring over chips, FOUR boundary sweep, lazy SIX arc + canvas burst (<=40 particles, <=900ms), WICKET shake + edge flash, 50/100 milestone ring, lazy SVG Worm & Manhattan charts w/ text alternatives, FLIP leaderboard, optimistic chat + 422 shake + 429 countdown, word-by-word Ask reveal, burst skip (>3 balls/s), `prefers-reduced-motion`, throttled `aria-live="polite"`.

## Stretch Goals (G1, G2) & Bonus

- [x] **G1 — Redis Pub/Sub Adapter:** `PubSub` interface with `MemoryPubSub` and `RedisPubSub` activated automatically by `REDIS_URL`.
- [x] **G2 — AI Innings Summary:** 3-highlight innings summary built from computed facts, persisted in `innings_summaries`, pushed over WS as `"innings_summary"`.
- [x] **Bonus 1 — PWA:** `manifest.webmanifest`, `sw.js` shell caching, and `localStorage` last scorecard fallback.
- [x] **Bonus 2 — Voice Ask:** Web Speech API mic input in `AskTab` with graceful fallback when unsupported.
- [x] **Bonus 3 — Wicket Push Alerts:** Opt-in notification toggle + VAPID-ready `/api/push/config` and `/api/push/subscribe` endpoints.

## Verification Results

### Local (Passed)
- `npm test`: **7/7 test files, 24/24 tests passed**
- `npm run build`: **Server + Client built cleanly** (zero TypeScript errors on strict check)
  - Lazy chunks: `SixCelebration` 0.97 kB gz, `ManhattanChart` 1.35 kB gz, `WormChart` 2.05 kB gz
  - CSS: 3.40 kB gz, Main JS: 112.22 kB gz
- `npm run loadtest -- http://localhost:3000`: **PASS (`maxSpread=2ms < 1000ms`, 10/10 reconnect replay exact order)**
- `npm start`: **Single-origin server boots cleanly on `:3000`** with auto-migrated SQL schema and idempotent seed

### Pending Final User / Live-URL Checks
- [ ] Deploy to Render/Railway/Fly with Neon `DATABASE_URL` + keep-alive ping every 5m on `/api/health`.
- [ ] Run `npm run loadtest -- https://<live-url>` against the deployed HTTPS/WSS URL.
- [ ] Capture desktop (1440px) & 360px mobile screenshots into `docs/screens/` and record short demo clip (six, wicket, prediction lock, reconnect replay) — automated browser review was paused when you took over the tab at `http://localhost:3000`.
- [ ] Run Lighthouse accessibility audit against the live URL.
