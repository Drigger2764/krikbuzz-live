import { useState } from 'react'

export function ThemeToggle() {
  const [theme, setTheme] = useState<'light' | 'dark'>('system')

  const handleThemeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    localStorage.setItem('krikbuzz-theme', e.target.value)
    document.documentElement.setAttribute('data-theme', e.target.value)
    setTheme(e.target.value)
  }

  const values = ['light', 'dark', 'system'] as const

  return (
    <div className="flex gap-2">
      {values.map((t) => (
        <button
          key={t}
          type="button"
          value={t}
          onClick={() => handleThemeChange(t)}
          className={`p-2 rounded ${theme === t ? 'bg-primary-600 text-white' : ''}`}
          aria-checked={theme === t}
          aria-label={t}
        >
          {t === 'system' ? 'A' : t[0].toUpperCase() + t.slice(1)}
        </button>
      ))}
    </div>
  )
}