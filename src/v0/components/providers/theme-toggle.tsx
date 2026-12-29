import { Moon, Sun } from 'lucide-react'

import { useTheme } from '@/context/ThemeContext'
import { cn } from '@/v0/lib/utils'

/**
 * Explicit light/dark switch backed by the app-wide ThemeProvider, so the v0
 * storefront and any legacy alias screens stay on the same theme state.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { isDark, toggleTheme } = useTheme()

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-pressed={isDark}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className={cn(
        'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border-2 border-line bg-surface px-2.5 text-sm font-bold text-foreground transition-colors hover:bg-gold hover:text-ink focus-visible:outline-gold',
        className,
      )}
    >
      {isDark ? (
        <Sun className="size-[18px]" aria-hidden="true" />
      ) : (
        <Moon className="size-[18px]" aria-hidden="true" />
      )}
      <span className="sr-only lg:not-sr-only">{isDark ? 'Light' : 'Dark'}</span>
    </button>
  )
}
