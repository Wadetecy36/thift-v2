'use client'

import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

import { cn } from '@/lib/utils'

const COOKIE = 'thrifted-theme'

/**
 * Explicit light/dark switch. The root layout reads the same cookie on the
 * server so there is no flash, and the cookie lasts a year.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const [dark, setDark] = useState(false)

  useEffect(() => {
    setDark(document.documentElement.dataset.theme === 'dark')
  }, [])

  function toggle() {
    const next = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    document.cookie = `${COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
    setDark(next === 'dark')
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={dark}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      className={cn(
        'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border-2 border-line bg-surface px-2.5 text-sm font-bold text-foreground transition-colors hover:bg-gold hover:text-ink focus-visible:outline-gold',
        className,
      )}
    >
      {dark ? (
        <Sun className="size-[18px]" aria-hidden="true" />
      ) : (
        <Moon className="size-[18px]" aria-hidden="true" />
      )}
      <span className="sr-only lg:not-sr-only">{dark ? 'Light' : 'Dark'}</span>
    </button>
  )
}
