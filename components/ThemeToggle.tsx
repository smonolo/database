'use client'

import { useEffect, useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  applyThemePreference,
  cycleThemePreference,
  readThemePreference,
  type ThemePreference,
} from '@/lib/theme'

export function ThemeToggle() {
  const [preference, setPreference] = useState<ThemePreference>('system')

  useEffect(() => {
    setPreference(readThemePreference())
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => {
      if (readThemePreference() === 'system') {
        applyThemePreference('system')
      }
    }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const label =
    preference === 'light'
      ? 'Light theme'
      : preference === 'dark'
        ? 'Dark theme'
        : 'System theme'

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={`Switch theme (${label})`}
      title={`Theme: ${label}`}
      onClick={() => {
        const next = cycleThemePreference(preference)
        applyThemePreference(next)
        setPreference(next)
      }}
    >
      {preference === 'light' ? (
        <Sun className="size-4" strokeWidth={1.75} />
      ) : preference === 'dark' ? (
        <Moon className="size-4" strokeWidth={1.75} />
      ) : (
        <Monitor className="size-4" strokeWidth={1.75} />
      )}
    </Button>
  )
}
