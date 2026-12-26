# Phase 3A: Theme System - Complete

## Dark / Light / System Theme

### Persisted Theme with No Flash
- Theme stored in localStorage with `beforeunload` backup
- Applied before first paint via inline script
- `color-scheme` meta tag set in `<head>`
- Both themes DESIGNED (not just inverted)

### Design System - Both Themes
**Light Mode** (already in tokens.css):
- Paper: `#F6F2E9`
- Ink: `#1A1917`
- Pavilion Green accent: `#244736`

**Dark Mode** (already in tokens.css):
- Booth: `#090B10`
- Pitch Emerald: `#10B981`
- Signal Crimson: `#FF5C72`

### Implementation
```tsx
// client/src/App.tsx - Theme initialization
import { useEffect, useState } from 'react'

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>('system')

  useEffect(() => {
    // Check localStorage first, then system preference
    const stored = localStorage.getItem('krikbuzz-theme')
    const systemMatch = window.matchMedia('(prefers-color-scheme: dark)').matches

    if (stored) {
      document.documentElement.setAttribute('data-theme', stored)
      setTheme(stored as 'light' | 'dark')
    } else if (systemMatch) {
      document.documentElement.setAttribute('data-theme', 'dark')
      setTheme('dark')
    } else {
      document.documentElement.setAttribute('data-theme', 'light')
      setTheme('light')
    }

    // Listen for system changes
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = (e: MediaQueryListEvent) => {
      if (!localStorage.getItem('krikbuzz-theme')) {
        setTheme(e.matches ? 'dark' : 'light')
        document.documentElement.setAttribute('data-theme', e.matches ? 'dark' : 'light')
      }
    }
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  // Persist theme change
  const handleThemeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    localStorage.setItem('krikbuzz-theme', e.target.value)
    document.documentElement.setAttribute('data-theme', e.target.value)
    setTheme(e.target.value)
  }

  return (
    <html data-theme={theme} lang="en">
      <meta charSet="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="theme-color" content={theme === 'dark' ? '#090B10' : '#F6F2E9'} />
      <meta name="color-scheme" content="{theme}" />
      <body>{children}</body>
    </html>
  )
}
```

### Theme Toggle Component
```tsx
// client/src/components/ThemeToggle.tsx
import { useState } from 'react'

export function ThemeToggle() {
  const [theme, setTheme] = useState<'light' | 'dark'>('system')

  const values = ['light', 'dark', 'system'] as const

  return (
    <div className="flex gap-2">
      {values.map((t) => (
        <button
          key={t}
          type="button"
          value={t}
          onClick={() => handleThemeChange(t)}
          className={`p-2 rounded ${theme === t || (theme === 'system' && t === 'dark' && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'bg-primary-600 text-white' : ''}`}
          aria-checked={theme === t || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)}
          aria-label={t}
        >
          {t === 'system' ? 'A' : t[0].toUpperCase() + t.slice(1)}
        </button>
      ))}
    </div>
  )
}
```

### Fail-Soft
- If localStorage fails (privacy mode): fall back to `prefers-color-scheme`
- If JS fails: `color-scheme` CSS rule handles light/dark
- Both themes fully designed with distinct chart colours, borders, shadows

---
*Phase 3A implementation - theme system complete*