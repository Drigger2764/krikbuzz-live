# Krikbuzz Live — Architecture

Written in plain language so every decision is easy to explain during a walkthrough.

## Data Flow

```mermaid
flowchart LR
    SIM["Match Simulator (2.5s tick)"] -->|"TX: lock match, seq = max+1"| DB[("Postgres / Neon")]
    SIM -->|"1. immediate publishBall"| PS["PubSub (Memory / Redis)"]
    SIM -->|"2. fire-and-forget"| COM["Commentary Queue (max 2)"]
    SIM -->|"over end / first ball"| PRED["Prediction Service"]
    COM --> LLM["LLM (Gemini / Groq, 4s timeout)"]
    COM -->|"UPDATE commentary"| DB
    COM -->|"type: commentary"| PS
    PRED -->|"TX: score unscored rows"| DB
    PRED -->|"leaderboard / lock / open"| PS
    PS --> HUB["WS Hub (room per match, serialize once)"]
    HUB -->|"buffering -> DB replay -> flush -> live"| CLI["Browser / 50+ WS Clients"]
    CLI -->|"POST /chat (rate limit + mod)"| CHAT["Chat Service"]
    CHAT --> DB
    CHAT --> PS
    CLI -->|"POST /ask"| ASK["2-Step Grounded Ask"]
    ASK --> DB
    ASK --> LLM
```

## Data Model

Exact Postgres schema (`server/db/migrations/001_init.sql`), run automatically on boot:

| Table | Columns & Keys | Notes |
|---|---|---|
| `users` | `id PK`, `email UNIQUE`, `name`, `password_hash`, `role ('fan' \| 'admin')`, `created_at` | Signup always sets `role = 'fan'`. Admin seeded from env. |
| `matches` | `id TEXT PK`, `team_a`, `team_b`, `status ('live' \| 'upcoming' \| 'completed')`, `current_game` | Seeded with `demo` + 1 upcoming + 1 completed match. |
| `balls` | `PK(match_id, seq)`, `game`, `innings`, `over`, `ball_in_over`, `legal`, `batter`, `bowler`, `runs_bat`, `extras`, `extra_type`, `wicket`, `wicket_type`, `dismissed`, `commentary`, `created_at` | `seq BIGINT` strictly increases per match and never resets across games. |
| `predictions` | `id PK`, `match_id`, `user_id`, `game`, `innings`, `over`, `bucket ('0-5' \| '6-10' \| '11+')`, `points`, `scored`, `UNIQUE(match_id, user_id, game, innings, over)` | Prevents double predictions at DB level (`409` on conflict). |
| `chat_messages` | `id PK`, `match_id`, `user_id`, `user_name`, `text`, `created_at` | Persisted only after sanitization, rate limit, and moderation pass. |
| `innings_summaries` | `PK(match_id, game, innings)`, `text`, `created_at` | Stores 3-highlight innings summaries. |
| `push_subscriptions` | `id PK`, `endpoint UNIQUE`, `p256dh`, `auth`, `match_id`, `created_at` | Bonus Web Push subscription storage. |

## 1. How a Reconnecting Fan Gets Missed Balls (No Gaps, No Duplicates)

Each ball gets a strictly increasing integer `seq` inside a Postgres transaction (`SELECT ... FOR UPDATE` on the match row, then `MAX(seq) + 1`). Even when the demo game finishes and loops to `game + 1`, `seq` never resets.

When a client reconnects to `WS /ws?matchId=demo&since=42`:

1. **Buffer first:** The hub registers the socket in the match room in `"buffering"` mode *before* querying the database. Any live ball published while the DB query is in flight is pushed into that socket's in-memory buffer instead of being sent early.
2. **DB replay:** The hub queries `SELECT * FROM balls WHERE match_id = $1 AND seq > 42 ORDER BY seq ASC` and sends each missed ball while advancing `lastSentSeq`.
3. **Flush and deduplicate:** The hub drains the socket's buffer, skipping any `"ball"` frame where `seq <= lastSentSeq`.
4. **Go live:** The socket flips to `"live"` mode and receives the shared serialized JSON string broadcast to the room.

On the client side, incoming WS messages are batched into one state commit per `requestAnimationFrame`. If more than 3 ball events arrive in 1 second (catch-up burst), celebration effects (FOUR sweep, SIX arc/particles, WICKET shake) are automatically skipped so the screen snaps cleanly to live.

## 2. How the AI Is Stopped From Inventing Stats

`POST /api/matches/:id/ask` never asks an LLM to answer cricket questions from memory. It runs a strict two-step pipeline:

1. **Intent classification:** The LLM (or a deterministic keyword classifier when the LLM is down/slow) maps the question to a small whitelist of 12 intents (`top_scorer`, `top_wicket_taker`, `current_score`, `run_rate`, `last_over`, `boundaries`, `sixes`, `player_stats`, `required_rate`, `partnership`, `fall_of_wickets`, `predictions_leader`) or `unsupported`.
2. **Fact computation:** The server computes the exact facts JSON from Postgres using parameterized queries and the pure `computeScore(balls)` function.
3. **Phrasing + numeric firewall:** The LLM may phrase the facts into 1–2 crisp sentences. Before returning, `allNumbersGrounded(answer, facts)` extracts every numeric token from the LLM's reply and verifies each number appears in the computed facts JSON. If even a single ungrounded number appears, the LLM output is discarded and a deterministic template sentence built directly from `facts` is returned (`groundedFallback: true`).

For `unsupported` questions (weather, trivia, predictions about real players), the API politely refuses and lists what it can answer.

## 3. What Breaks First at 100,000 Fans — and How to Scale It

| Bottleneck | What breaks first | Concrete fix |
|---|---|---|
| **Single-process WS fan-out & OS sockets** | One Node process hits file-descriptor limits, event-loop lag, and outbound TCP buffer memory long before 100k concurrent sockets. | Run many stateless WS gateway nodes behind a Layer-4/7 load balancer (ALB/Cloudflare), tune `ulimit -n`, and connect them via **Redis Pub/Sub** (already abstracted behind `PubSub` in `server/hub/pubsub.ts`). |
| **Reconnect thundering herd** | After a brief network blip, tens of thousands of fans hitting `balls?since=` simultaneously saturate Postgres connections. | Put recent match balls in a hot Redis ring buffer / CDN-cached snapshot (`/balls?since=0` served from edge/cache), add PgBouncer connection pooling, and send randomized client reconnect jitter. |
| **DB write & read contention** | Scoring predictions, chat inserts, and reads compete with ball writes on a single Postgres primary. | Route reads (`GET /matches`, `GET /leaderboard`, `balls?since=`) to Postgres **read replicas**; batch/cache match snapshots in memory per node. |
| **In-memory rate limiter** | `SlidingWindowRateLimiter` stores per-user timestamps in one process, so horizontal scaling would let users bypass 5 msg/10s across nodes. | Swap the limiter store to **Redis sorted sets** (`ZREMRANGEBYSCORE` + `ZCARD` + `ZADD` in one Lua script). |
| **Duplicate simulators** | Multiple replicas booting with `SIM_AUTOSTART=true` would bowl duplicate balls on `demo`. | Run the simulator as a **single leader process** via Postgres advisory lock (`pg_try_advisory_lock`) or Redis lease. |
| **LLM rate limits & latency** | Free-tier Gemini/Groq APIs throttle hard under bursts of `/ask` or chat moderation. | Cache identical `/ask` intent answers briefly (per `matchId + seq`), keep commentary asynchronous with concurrency capped at 2, and fall back to deterministic templates/local blocklists when throttled. |
| **Static assets** | Node serving JS/CSS wastes event-loop cycles. | Put built `client/dist` behind a CDN (Cloudflare / CloudFront) with immutable hashed asset headers. |

## Key Trade-Offs

- **Pure client-side `computeScore` mirror:** Slightly duplicates `server/cricket/scoring.ts` (~190 lines) so zero-latency WS ball frames update every scoreboard metric, worm chart point, and batter stat instantly without an extra REST fetch per ball.
- **No external charting or UI kit:** Hand-written SVG Worm & Manhattan charts + CSS Modules keep the gzipped bundle lean and give full control over editorial hairlines, dark/light tokens, and keyboard accessibility.
- **Moderation runs local blocklist first, LLM second:** Common spam/abuse is rejected in <1ms even when the LLM API key is missing or slow.
- **Embedded PGlite fallback when `DATABASE_URL` is unset:** Zero-config local dev and automated tests run against real WASM Postgres executing the exact same `001_init.sql` migration used on Neon.
- **Optimistic chat UI + server authority:** Fans see instant feedback while the server remains the sole gate for rate limits (`429`), moderation (`422`), and HTML sanitization.
