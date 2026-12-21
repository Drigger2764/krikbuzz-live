# Krikbuzz Live

Real-time T20 cricket match centre with grounded AI commentary, over predictions, moderated fan chat, and grounded match Q&A — served from a single Node origin (REST API + WebSocket hub + React SPA).

## Live URL & Test Credentials
- **Live URL:** _Pending deploy — push to Render using [`render.yaml`](render.yaml) or [`Dockerfile`](Dockerfile) and record the URL here._
- **Admin test account (seeded from env):**
  - Default local: `ADMIN_EMAIL=admin@krikbuzz.live` / `ADMIN_PASSWORD=Admin123!`
  - Fans can create accounts freely via **Sign up** (`role` is always `'fan'`).

## Stack
- **Backend:** Node 20+, TypeScript, Express, `ws`, `zod`, `bcrypt`, `jsonwebtoken`, `helmet`, `pg` (Neon Postgres with plain SQL migrations on boot; embedded PGlite fallback when `DATABASE_URL` is omitted locally/in tests).
- **Frontend:** React 18, Vite, TypeScript, CSS Variables + CSS Modules, `motion` (Framer Motion), hand-written SVG charts (lazy-loaded). Zero component kits, zero Tailwind bloat.
- **AI:** `server/ai/llm.ts` supports Gemini free flash (`gemini-2.0-flash`) and Groq (`llama-3.1-8b-instant`) with a 4s timeout and deterministic fallback for every use.
- **Tests:** Vitest + supertest + `/scripts/loadtest.ts` (50 concurrent WS clients + 10-client reconnect replay).

## Local Setup

```bash
# 1. Install server and client dependencies
npm install
npm --prefix client install

# 2. Optional: configure .env (leave DATABASE_URL blank to run embedded PGlite locally)
cp .env.example .env

# 3. Build server + client and start single-origin server on http://localhost:3000
npm run build
npm start
```

For hot-reloading development:
```bash
npm run dev          # Express + WS + simulator on :3000
npm run dev:client   # Vite dev server on :5173 (proxies /api and /ws to :3000)
```

## Environment Variables

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `PORT` | No | `3000` | HTTP + WS listening port |
| `DATABASE_URL` | Prod | `""` | Postgres (Neon) connection string. Blank uses embedded PGlite locally. |
| `JWT_SECRET` | Yes | dev fallback | Signs 7-day Bearer JWTs |
| `ADMIN_EMAIL` | Yes | `admin@krikbuzz.live` | Seeded admin email |
| `ADMIN_PASSWORD` | Yes | `Admin123!` | Seeded admin password |
| `REDIS_URL` | No | `""` | Enables `RedisPubSub` for multi-node WS fan-out |
| `LLM_PROVIDER` | No | `gemini` | `gemini` or `groq` |
| `GEMINI_API_KEY` | No | `""` | Gemini API key (free flash model) |
| `GEMINI_MODEL` | No | `gemini-2.0-flash` | Gemini model ID |
| `GROQ_API_KEY` | No | `""` | Groq API key when `LLM_PROVIDER=groq` |
| `GROQ_MODEL` | No | `llama-3.1-8b-instant` | Groq model ID |
| `SIM_TICK_MS` | No | `2500` | Ms between simulator balls on `demo` |
| `SIM_INTER_GAME_MS` | No | `10000` | Pause between finished game and `game + 1` |
| `SIM_AUTOSTART` | No | `true` | Auto-start the `demo` simulator on boot |

## API Contract

| Method | Path | Auth | Notes |
|---|---|---|---|
| `GET` | `/api/health` | Public | Returns `{"status":"ok"}` |
| `POST` | `/api/auth/signup` | Public | Creates `'fan'` account, returns `{"token","user"}` |
| `POST` | `/api/auth/login` | Public | Verifies bcrypt hash, returns `{"token","user"}` |
| `GET` | `/api/auth/me` | Bearer | Current user profile |
| `GET` | `/api/matches` | Public | Live + upcoming + completed match summaries |
| `GET` | `/api/matches/:id` | Public | Full snapshot, innings summaries, viewers |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | All balls with `seq > since`, ascending (`seq` as int) |
| `POST` | `/api/matches/:id/predictions` | Bearer | `{innings,over,bucket}` (`0-5`/`6-10`/`11+`); `409` duplicate/locked |
| `GET` | `/api/matches/:id/leaderboard` | Optional | Ranked leaderboard |
| `GET` | `/api/matches/:id/chat` | Public | Recent persisted chat messages |
| `POST` | `/api/matches/:id/chat` | Bearer | 300-char cap, HTML stripped, 5/10s (`429`+`Retry-After`), moderated (`422`) |
| `POST` | `/api/matches/:id/ask` | Public | Grounded Q&A returning `{"answer":"..."}` + facts disclosure |
| `POST` | `/api/matches/:id/simulate` | Admin | `{action:"start"|"stop"|"step"}`; `401` no token, `403` fan |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Public (opt `?token=`) | Ball frames always `{"type":"ball","seq":<int>,...}` |

## Test & Verification Commands

```bash
npm test                                    # Unit + contract + feature tests (Vitest + supertest)
npm run build                               # Typecheck & bundle server + client
npm run loadtest -- http://localhost:3000   # 50 WS clients + 10-client reconnect replay check
```

## Deploy (Single Web Service)

1. Push this repo to GitHub and connect it to Render (auto-detects [`render.yaml`](render.yaml) and [`Dockerfile`](Dockerfile)).
2. Provision a free Neon Postgres database and paste its connection string into `DATABASE_URL`.
3. Set `ADMIN_PASSWORD` and optionally `GEMINI_API_KEY` (or `GROQ_API_KEY` with `LLM_PROVIDER=groq`).
4. **Keep-alive (important on free tiers):** Render free services spin down after 15 minutes of inactivity, which pauses the in-process simulator. Configure an external uptime ping (e.g., cron-job.org or UptimeRobot) hitting `GET https://<your-app>/api/health` every 5 minutes.
5. Verify against the live URL:
   ```bash
   npm run loadtest -- https://<your-app>
   ```

## How AI Tools Were Used
An AI coding agent assisted with scaffolding, iterative implementation of the scoring/hub/motion modules, automated test writing, and browser-based UI verification. All architectural choices and trade-offs are recorded in [`DECISIONS.md`](DECISIONS.md) and [`ARCHITECTURE.md`](ARCHITECTURE.md).
