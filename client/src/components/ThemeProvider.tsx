import { useEffect, useState } from 'react'

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>('system')

  useEffect(() => {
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