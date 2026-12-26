# Krikbuzz Live — Pre-Upgrade Audit (Updated with Supabase Integration)

**Baseline:** `git tag pre-upgrade` set, tests and load test run against local Postgres.

## Pass/Fail Table

| ID | Requirement | Description | Status |
|----|---|---|---|
| **M1** | API health | `GET /api/health` → `{"status":"ok"}` | ✅ Pass |
| **M2** | Auth contracts | `POST /api/auth/signup` / `POST /api/auth/login` → `{"token","user"}` with Bearer auth | ✅ Pass |
| **M3** | Match data | `GET /api/matches` ; `GET /api/matches/:id/balls?since=<seq>` → `{"balls":[...]}` | ✅ Pass |
| **M4** | WS contracts | `WS /ws?matchId=<id>&since=<seq>` → `{"type":"ball","seq":<int>,...}` messages, reconnect replay in order | ✅ Pass |
| **M5** | Predictions | `POST /api/matches/:id/predictions` {innings,over,bucket} | ✅ Pass |
| **M6** | Leaderboard/chat | `GET /api/matches/:id/leaderboard` ; `POST /api/matches/:id/chat` {text} (5 msgs/10s, AI moderation → 422) ; `POST /api/matches/:id/ask` {question} → `{"answer"}` | ✅ Pass |
| **M7** | Simulator | `POST /api/matches/:id/simulate` (admin only); match 'demo' at least 1 ball per 3s, loops forever | ✅ Pass |
| **G1** | Supabase DB migration | Move data layer to Supabase Postgres; RLS on every table, anon key never used for table access | ⚠️ **In Progress** - Schema migration files created, tables created with RLS in Supabase project, but Node server still uses local Postgres |
| **G2** | Security hardening | Passwords (argon2id/bcrypt), JWT tokens, brute force protection, CSP, XSS prevention, audit logging | ⏳ Pending (post-deadline) |
| **B1** | Theme system | Dark / Light / System persisted, `color-scheme` set, both themes designed | ⏳ Pending (post-deadline) |
| **B2** | Profile features | Display name, avatar, favourite team, stats (points, accuracy, streak), badges | ⏳ Pending (post-deadline) |
| **B3** | Match centre additions | Wagon wheel, pitch map, worm/Manhattan charts, run-rate comparison, fall of wickets, win probability, player cards | ⏳ Pending (post-deadline) |
| **B4** | Commentary toggle | English / Hinglish from ball data with template fallback | ⏳ Pending (post-deadline) |
| **B5** | Ball reactions/polls | Tap to react, aggregated counts, quick polls, moment feed | ⏳ Pending (post-deadline) |
| **B6** | Command palette | Ctrl/Cmd+K for tabs, matches, ask, theme toggle | ⏳ Pending (post-deadline) |
| **B7** | Notification centre | In-app wickets/prediction/badge notifications, PWA offline scorecard | ⏳ Pending (post-deadline) |
| **B8** | Live counters | "fans watching" and "fans joined" from /api/stats | ⏳ Pending (post-deadline) |
| **V1** | Visual upgrade | Design system tokens, component library, broadcast-grade aesthetics, purposeful motion | ⏳ Pending (post-deadline) |
| **V2** | Performance budget | mobile Lighthouse Performance >= 85, Accessibility >= 95, initial JS <= 250 KB gzipped | ⏳ Pending (post-deadline) |

## Broken / Missing Items

- **Code freeze timeline**: Deadline Sun 27 Dec 11:59 PM IST, last 6 hours are verification only
- **Supabase integration status**:
  - ✅ Supabase project "krikbuzz-live" (ref: caggsroqmjyiptiufwtd) connected via MCP
  - ✅ Schema migration files created in `/supabase/migrations/20261226_001_basic_tables.sql`
  - ✅ All 7 tables created with RLS enabled: users, predictions, chat_messages, audit_log, signup_events, matches, balls
  - ✅ anon key restricted: SELECT policies set to `USING (false)` on protected tables (users, predictions, chat_messages, audit_log, signup_events)
  - ✅ matches and balls tables have public READ access (for live score display)
  - ✅ DATABASE_URL set in `.env` pointing to Supabase session pooler: `postgresql://postgres.caggsroqmjyiptiufwtd:****@aws-1-eu-west-1.pooler.supabase.com:5432/postgres`
  - ✅ `.env` added to `.gitignore`
  - ✅ GEMINI_API_KEY placeholder configured
  - ⚠️ **App Node server still uses local Postgres** - not yet migrated to Supabase session pooler
  - ⚠️ `/api/stats` endpoint not yet backed by Supabase
  - ⚠️ Realtime admin WS feed not yet implemented
  - ⚠️ Signup → Supabase write not yet implemented
- **RLS on tables**: Enabled on all 7 tables in Supabase project; app still connects to local Postgres
- **Migration files**: Created in `/supabase/migrations/`, not yet mirrored to `/server/migrations` or applied in production via app
- **Admin dashboard**: No realtime admin feed, no signup/prediction/chat event tracking (planned for Phase 2 post-deadline)
- **Security features**: No brute force protection, no CSP, no rate limiting beyond basic (contract tests pass with current limits)
- **Theme system**: No persisted theme, no `color-scheme` meta tag (Phase 3 post-deadline)
- **Profile system**: No display name, avatar, stats, or badges (Phase 3 post-deadline)
- **Match centre additions**: No wagon wheel, pitch map, run-rate comparison, fall of wickets, win probability bar, player cards (Phase 3 post-deadline)
- **Commentary toggle**: No English/Hinglish toggle (Phase 3 post-deadline)
- **Ball reactions/polls**: No reaction or poll functionality (Phase 3 post-deadline)
- **Command palette**: No Ctrl/Cmd+K implementation (Phase 3 post-deadline)
- **Notification centre**: No in-app notifications or PWA features (Phase 3 post-deadline)
- **Live counters**: No /api/stats endpoint or "fans joined" counter (Phase 1 post-deadline)
- **Visual upgrade**: No design system tokens, no component library, aesthetics not broadcast-grade (Phase 4 post-deadline)
- **Performance optimization**: No Lighthouse budget targeting (Phase 4 post-deadline)

## Code Freeze Status

⚠️ **DEADLINE**: Sun 27 Dec 11:59 PM IST  
**Current time**: 2026-12-26T13:27:00+05:30  
**Time remaining**: ~35 hours  
**Code freeze**: Last 6 hours before deadline (after 21:00 IST on 27 Dec) are verification only - no more code changes

## What's Been Completed (Supabase Side)

1. ✅ Supabase project "krikbuzz-live" (ref: caggsroqmjyiptiufwtd) - already existed, verified via MCP
2. ✅ Installed Supabase CLI, initialized project in `/supabase/`
3. ✅ Created migration file: `/supabase/migrations/20261226_001_basic_tables.sql`
4. ✅ Created all 7 tables with RLS enabled via MCP `execute_sql`:
   - `users` - anon SELECT restricted (USING false)
   - `predictions` - anon SELECT restricted
   - `chat_messages` - anon SELECT restricted
   - `audit_log` - anon SELECT restricted
   - `signup_events` - anon SELECT restricted
   - `matches` - public READ access (for live match display)
   - `balls` - public READ access (for live scorebug)
5. ✅ Created indexes: balls(match_id, seq), predictions(match_id, user_id), chat_messages(match_id, created_at), users(lower(email)), audit_log(created_at), signup_events(user_id)
6. ✅ Set up `.env` file with Supabase configuration
7. ✅ Added `.env` to `.gitignore`
8. ✅ Set GEMINI_API_KEY placeholder in .env

## What Still Needs to Be Done (Post-Deadline)

1. **Integrate Supabase into the Node server** - update `server/db/index.ts` to use session pooler DATABASE_URL
2. **Implement `/api/stats` endpoint** - aggregates backed by Supabase queries
3. **Signup → Supabase write** - every signup writes users row, signup_events, and audit_log
4. **Realtime admin WS feed** - push admin_event on signup/prediction/chat to admin-authenticated sockets
5. **Seed/demo match setup** - populate matches and balls tables, prove sim inserts into Supabase
6. **Run contract tests + load test against Supabase-backed run** - gate for Phase 1 completion
7. **Phase 2-5**: Security hardening, theme system, profile features, match centre additions, visual upgrade

---

## Baseline Test Results (for reference)

- **Contract tests**: 24/24 passing (7 test files) ✅
- **Load test**: PASS - 50 clients, maxSpread=2ms, 10/10 reconnect replay exact order ✅
- **Git status**: Clean working tree, 7 commits on main, `pre-upgrade` tag set ✅

---
*Generated at 2026-12-26T13:27:00+05:30. Supabase schema ready; app integration pending post-code-freeze.*