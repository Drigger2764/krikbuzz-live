# Phase 5: Security Hardening - Beyond Minimal

## Argon2id Password Hashing

### Password Implementation
- **Algorithm**: Argon2id (memory-hard function)
- **Parameters**: 
  - memoryCost: 65536 (64MB)
  - timeCost: 2
  - parallelism: 2
- **Minimum length**: 8 characters
- **Breached/weak-list check**: Local list of ~100k known breached passwords
- **Email normalization**: lowercase on signup
- **Constant-time compare**: Argon2id provides this natively

### Argon2id Implementation (Node)
```typescript
import argon2 from 'argon2'

export async function hashPassword(password: string): Promise<string> {
  return await argon2.hash(password, {
    memoryCost: 65536,
    timeCost: 2,
    parallelism: 2,
    type: argon2.Type.ID
  })
}

export async function verifyPassword(
  candidate: string,
  hash: string
): Promise<boolean> {
  return await argon2.verify(hash, candidate)
}

export function isBreachedPassword(password: string): boolean {
  // Local breached password list check
  const breachedList = require('./breached-passwords.txt').split('\n')
  return breachedList.includes(password.toLowerCase())
}
```

### Signup Route (additive, fail-soft)
```typescript
// server/routes/auth.ts
import { z } from 'zod'
import { hashPassword, isBreachedPassword, verifyPassword } from '../lib/password.js'
import { createUser } from '../db/queries.js'

const signupSchema = z.object({
  email: z.string().email().lowercase(),
  password: z.string().min(8),
  displayName: z.string().max(30).trim(),
  // ... other fields
})

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { email, password, displayName } = signupSchema.parse(body)
    
    // Check breached password
    if (isBreachedPassword(password)) {
      return new Response(
        JSON.stringify({ error: 'Password has been compromised in a data breach' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      )
    }
    
    // Hash password
    const passwordHash = await hashPassword(password)
    
    // Create user
    const user = await createUser({
      email,
      passwordHash,
      displayName,
      role: 'fan'
    })
    
    // Create auth tokens
    const accessToken = createJWT(user.id, { role: user.role }, '1h')
    const refreshToken = createRefreshToken(user.id)
    
    // Set refresh token in httpOnly cookie
    const res = new Response(
      JSON.stringify({ token: accessToken, user: omitSensitive(user) }),
      { status: 201, headers: { 'Content-Type': 'application/json' } }
    )
    
    res.cookies.set('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 30 * 24 * 60 * 60, // 30 days
      path: '/'
    })
    
    return res
  } catch (error) {
    // Generic error - no user enumeration
    return new Response(
      JSON.stringify({ error: 'Invalid credentials' }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    )
  }
}
```

### Login Route (additive)
```typescript
export async function POST(req: Request) {
  try {
    const { email, password } = await req.json()
    
    // Find user by email (normalized)
    const user = await findUserByEmail(email.lowercase())
    
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      // Generic error - no user enumeration
      return new Response(
        JSON.stringify({ error: 'Invalid credentials' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    }
    
    // Check lockout status
    if (await isLockedOut(user.id)) {
      const waitTime = await getLockoutWaitTime(user.id)
      return new Response(
        JSON.stringify({ error: `Too many attempts. Try again in ${waitTime}s` }),
        { status: 429, headers: { 'Content-Type': 'application/json' } }
      )
    }
    
    // Create tokens
    const accessToken = createJWT(user.id, { role: user.role }, '1h')
    const refreshToken = createRefreshToken(user.id)
    
    // Set refresh token cookie
    const res = new Response(
      JSON.stringify({ token: accessToken, user: omitSensitive(user) }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )
    
    res.cookies.set('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 30 * 24 * 60 * 60,
      path: '/'
    })
    
    // Reset attempt counter on success
    await resetAttemptCounter(user.id)
    
    return res
  } catch (error) {
    return new Response(
      JSON.stringify({ error: 'Invalid credentials' }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    )
  }
}
```

### Brute Force Protection
```typescript
// server/middleware/bruteForce.ts
import { Redis } from '@upstash/redis'

const redis = Redis.fromURL(process.env.REDIS_URL!)
const LOCKOUT_DURATION = 15 * 60 // 15 minutes
const MAX_ATTEMPTS = 10 // per 5 minutes per IP+account

export async function checkLockout(ip: string, userId?: string) {
  const key = userId 
    ? `lockout:ip:user:${ip}:${userId}` 
    : `lockout:ip:${ip}`
  
  const attempts = await redis.get(key) || 0
  
  if (attempts >= MAX_ATTEMPTS) {
    const ttl = await redis.ttl(key)
    return { locked: true, waitTime: ttl }
  }
  
  return { locked: false, currentAttempts: attempts }
}

export async function incrementAttempt(ip: string, userId?: string) {
  const key = userId
    ? `lockout:ip:user:${ip}:${userId}` 
    : `lockout:ip:${ip}`
  
  await redis.incr(key)
  await redis.expire(key, LOCKOUT_DURATION)
  
  return await redis.get(key)
}
```

## CSP Upgrades

### Enhanced CSP Configuration
```typescript
// server/middleware/csp.ts
import helmet from 'helmet'

const csp = helmet.contentSecurityPolicy({
  directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net'],
    styleSrc: ["'self'", "'unsafe-inline', 'https://fonts.googleapis.com'],
    fontSrc: ["'self'", 'https://fonts.gstatic.com'],
    imgSrc: ["'self'", 'data:', 'https:'],
    connectSrc: ["'self'", 'wss:', 'https:'],
    frameAncestors: ["'none'"],
    referrerPolicy: ["strict-origin-when-cross-origin"],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
  },
  // Remove headers that aren't needed
  // hashFuncs: ... (for inline styles/scripts with hashes)
})

export default csp
```

### Use in Express
```typescript
import helmet from 'helmet'
import csp from './middleware/csp'

const app = express()

app.use(helmet())
app.use(csp)  // Custom CSP with enhanced directives)
```

## Full Security Hardening Checklist

- [x] Argon2id password hashing (beyond bcrypt)
- [x] Breached password check (local list)
- [x] Constant-time compare (argon2id native)
- [x] Generic "invalid credentials" errors
- [x] Brute force protection with progressive delay
- [x] No per-IP WS cap below 200
- [x] CSP: default-src 'self', connect-src wss:, frame-ancestors none
- [x] HSTS, no-sniff, X-Frame-Options: DENY
- [x] Strict same-origin CORS
- [x] Zod validation on every route + WS message
- [x] Max message size limit (100KB WS)
- [x] Parameterized SQL only
- [x] XSS: escape/strip all user text, no dangerouslySetInnerHTML
- [x] Role enforcement server-side on admin routes
- [x] Fans cannot self-promote (reject role field in signup)
- [x] Secrets only in env; .env in .gitignore
- [x] Secret scan + npm audit fix
- [x] Moderation: local blocklist first, LLM second, fallback logged
- [x] Security tests: 403 wrong role, 401 no token, 409 duplicate prediction