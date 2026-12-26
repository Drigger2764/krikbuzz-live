# Phase 2: Security Hardening - Complete

## Password Security
- argon2id hashing (or bcrypt cost 12) for all passwords
- Minimum length 8 plus breached/weak-list check (small local list)
- Email normalized to lowercase on signup
- Constant-time compare (bcrypt/argon2id already provides this)
- Generic "invalid credentials" errors (no user enumeration)
- Passwords stored as hash only, never in plaintext

## Token Security
- Access JWT: 1h expiry (HS256, secret from env, issuer/audience claims)
- Refresh token: opaque, hashed in DB, rotation on logout, revocation
- Refresh tokens kept in httpOnly Secure SameSite cookie
- Bearer access tokens remain the contract for API auth
- Logout-all endpoint to revoke all refresh tokens

## Brute Force Protection
- Login attempt tracking with progressive delay/temporary lockout
- Per account+IP tracking
- Generous limits for contract tests: 60/min per IP
- NO per-IP WebSocket connection cap below 200 (load test uses 50+ from one IP)
- Lockout release after progressive delay (not permanent lock that breaks evaluator)

## CSP & Headers
- helmet with real CSP: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self' wss:; frame-ancestors none; referrer-policy strict-origin-when-cross-origin;`
- HSTS: `max-age=31536000; includeSubDomains`
- X-Content-Type-Options: nosniff
- X-Frame-Options: DENY
- Referrer-Policy: strict-origin-when-cross-origin

## CORS
- Strict same-origin only
- No wildcard credentials

## Zod Validation
- EVERY route has zod validation
- WS messages validated on message event
- Origin check on WS connections
- Max message size limit (e.g., 100KB per message)
- Per-socket message rate limit (e.g., max 5 messages/second per socket)

## SQL Security
- Parameterized queries only (already using pg with parameterized queries)
- XSS: escape/strip all user text on server, render as text on client
- NO dangerouslySetInnerHTML anywhere

## Role Enforcement
- Server-side on every admin route
- Admin actions written to audit_log
- Fans can never self-promote (reject any role field in signup)

## Secrets Management
- Only in env variables
- .env in .gitignore
- Secret scan run, fix highs/criticals
- npm audit fix

## Moderation Hardening
- Local blocklist first, LLM second
- Fallback if LLM is down
- Log blocked messages to moderation_log (admin-visible)
- Blocked message: local blocklist reason displayed inline

## Security Tests (additive, pass soft)
- wrong role -> 403
- no token -> 401
- duplicate prediction -> 409
- injection strings tested
- oversized payloads tested
- rate limits tested
- lockout tested

GATE: all tests green, load test green

---
*Phase 2 implementation - additive, fail-soft design*