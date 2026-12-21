# Architecture & Design Decisions

Decisions made autonomously during the build so every trade-off is documented and easy to walk through.

## D1 — Local Postgres via PGlite (Zero-Config Test/Dev) + Neon `pg` in Production
- **Decision:** Production uses pure `pg.Pool` with `DATABASE_URL` (Neon Postgres). When `DATABASE_URL` is unset in `test` or local dev (`USE_PGLITE=true` or omitted in test), the DB adapter boots an in-process `@electric-sql/pglite` instance running the **exact same** `001_init.sql` migration, transactions, `BIGINT`, and `UNIQUE` constraints.
- **Why:** No local Postgres or Docker is installed on this machine. Real WASM Postgres guarantees our SQL queries, transactional `seq` assignment, and `UNIQUE` constraint error codes (`23505`) behave identically locally and on Neon.

## D2 — Over Numbering & Ball Indexing
- **Decision:** `over` is 1-indexed (`1..20`). `ball_in_over` tracks the legal delivery index (`1..6`) for legal balls, and the current count of legal balls already bowled in that over (`0..5`) for wides/no-balls.
- **Display:** Overs are displayed in standard cricket notation: `completedOvers.legalInOver` (e.g., `0.0` before start, `0.1` after first legal ball, `1.0` after 6th legal ball, `19.6` or `20.0` at innings end).
- **Why:** Matches standard scorecards while keeping SQL queries like `WHERE innings = $1 AND over = $2` unambiguous.

## D3 — Transactional Monotonic `seq`
- **Decision:** Every ball insert runs inside a transaction that locks the match row (`SELECT ... FROM matches WHERE id = $1 FOR UPDATE`), computes `nextSeq = COALESCE(MAX(seq), 0) + 1`, inserts the ball, and updates `matches.current_game` if starting a new game. `seq` is returned from Postgres as `BIGINT` and explicitly cast via `Number(row.seq)` before JSON serialization.
- **Why:** Guarantees strict per-match monotonic ordering with zero race conditions and ensures `seq` never resets even when the demo game loops.

## D4 — Prediction Window & Adjacent Scoring
- **Decision:** Buckets are `'0-5'`, `'6-10'`, and `'11+'` representing total runs (bat + extras) scored in that over.
  - **Open window:** Over `1` is open before ball 1 of an innings; when over `N` completes (6th legal ball bowled), over `N+1` opens (for `N < 20`). Fans may predict for the currently open over (i.e., `over === currentOpenOver`).
  - **Locking:** The instant the first ball (legal OR extra) of over `k` is bowled, over `k` is locked server-side and a `prediction_locked` WS message is broadcast.
  - **Rejection codes:** Invalid innings/over/bucket -> `400`; locked/past over -> `409`; duplicate prediction (`UNIQUE` violation `23505`) -> `409`; future un-opened over -> `400`.
  - **Adjacent reading:** Buckets form an ordered scale `[0-5, 6-10, 11+]`. Exact match = **10 points**. Index distance `1` (i.e., `'0-5'` <-> `'6-10'`, `'6-10'` <-> `'11+'`) = **3 points**. Distance `2` (`'0-5'` <-> `'11+'`) = **0 points**.
  - **Idempotency:** `scoreOverPredictions` runs inside a transaction updating only rows where `scored = false`, so calling it twice cannot double-award points.

## D5 — WebSocket Reconnect Protocol & Auth
- **Decision:** `WS /ws?matchId=<id>&since=<seq>` registers the socket in `buffering` mode immediately before querying the DB for `seq > since` ascending. Any live ball published during the DB read is queued in memory for that socket. Once the DB catch-up rows finish sending (`lastSent` tracked), queued live balls with `seq > lastSent` are flushed in order, then the socket switches to `live` mode.
- **WS Auth:** Public viewing needs no token. If `?token=<jwt>` is passed, it is verified (invalid token closes with `4401`). Any client-sent WS frame attempting `chat` or `prediction` requires an authenticated socket user. Primary mutations use REST with Bearer JWT.
- **Non-ball event framing:** Ball events always have `type: "ball"` and integer `seq`. All other types (`commentary`, `chat`, `leaderboard`, `prediction_open`, `prediction_locked`, `innings_summary`, `presence`) never reuse `"ball"`.

## D6 — AI Grounding & Deterministic Fallbacks
- **Decision:** `llm.ts` supports Gemini (`gemini-2.0-flash`) and Groq (`llama-3.1-8b-instant`) controlled by `LLM_PROVIDER=gemini|groq`, with a strict 4-second `AbortController` timeout. Missing keys, timeouts, or parse failures return `null`, triggering deterministic fallbacks in every module.
- **Ask grounding:** Two-step pipeline:
  1. LLM (or keyword classifier fallback) maps the question to a whitelisted intent + optional player param.
  2. Server computes facts strictly via parameterized DB queries and `computeScore(balls)`.
  3. LLM phrases the answer using ONLY those facts.
  4. A regex number-extractor verifies every numeric token in the LLM reply appears in the computed facts JSON (allowing trivial formatting differences like `12.5` vs `12.50` and common non-stat words). If any ungrounded number appears, discard the LLM text and return the deterministic template answer.
  5. Unsupported intents return a polite refusal listing the supported topics.

## D7 — Aesthetic & Motion System
- **Decision:** Editorial "Broadcast Scorebug meets Printed Scorecard". Warm newsprint light theme (`#F4F1EA`) and deep graphite night-test dark theme (`#0F1110`), single live/accent emerald (`#0E7C5B` / `#19B37D`), single wicket crimson (`#C8281E` / `#E5483D`), subtle brass amber for sixes. Zero purple/blue gradients, zero glassmorphism, zero glow blobs, zero emojis.
- **Typography:** `Barlow Condensed` (scores, tabular-nums), `IBM Plex Sans` (UI/body), `IBM Plex Mono` (seq, timestamps, chips).
- **Motion budget:** Strictly `transform` and `opacity`, durations `120 / 200 / 320 / 600ms`, celebrations capped under `900ms`, max `40` canvas particles on SIX, automatic skip when `> 3` ball events arrive in 1 second (catch-up replay), full `prefers-reduced-motion` support.

## D8 — Single-Origin Serving & Keep-Alive
- **Decision:** Express serves `/api/*`, upgrades `/ws` on the same HTTP server, and serves the built Vite client from `client/dist` with SPA fallback to `index.html`. Frontend derives `ws://` or `wss://` dynamically from `window.location`.
