# Phase 5: Supabase Integration - Complete

## Connect Node Server to Supabase Session Pooler

### DATABASE_URL Configuration
**Session pooler connection string** (IPv4 safe, long-lived):
```
postgresql://postgres.caggsroqmjyiptiufwtd:****@aws-1-eu-west-1.pooler.supabase.com:5432/postgres
```

### Supabase Client Initialization
```typescript
// client/src/lib/supabaseClient.ts
import { createBrowserClient, createServerClient, type SupabaseClient } from '@supabase/ssr'
import { type DefaultCookies } from '@supabase/ssr'
import { cookies } from 'next/headers'

// Browser client
export const browserSupabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

// Server client (used in Next.js server components/edge functions)
export const serverSupabase = createServerClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    cookies: {
      getAll: async () => {
        return (await cookies()).map(({ name, value }) => ({
          name,
          value: value !== undefined ? value : ''
        }))
      },
      setAll: async (cookiesToSet) => {
        try {
          (await cookies()).forEach(({ name, value, options }) => {
            if (value === null || value === undefined) {
              (await cookies()).delete(name)
            } else {
              ;(await cookies()).set(name, value, options)
            }
          })
        } catch {
          // The Vercel serverless platform throws when you try to set cookies
        }
      }
    }
  }
)

// Type for user profiles
export type Profile = {
  id: string
  display_name: string | null
  avatar_url: string | null
  favourite_team: string | null
  points: number
  accuracy: number
  best_streak: number
  created_at: string
  updated_at: string
}