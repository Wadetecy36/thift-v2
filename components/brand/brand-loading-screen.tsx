'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import { useMarketplace } from '@/components/providers/marketplace-provider'
import { BRAND_TAGLINE, INTRO_COOKIE } from '@/lib/brand'
import { cn } from '@/lib/utils'
import { BrandLogo } from './brand-logo'
import { GarmentRail } from './garment-rail'

const FULL_VISIBLE_MS = 1500
const REDUCED_VISIBLE_MS = 350
const EXIT_MS = 520

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * One short branded intro per browser session. The cookie is read on the server
 * so repeat visits never flash the overlay, and it is set again only when the
 * intro is actually shown.
 */
export function BrandLoadingScreen({ initialVisible }: { initialVisible: boolean }) {
  const { hydrated } = useMarketplace()
  const [visible, setVisible] = useState(initialVisible)
  const [leaving, setLeaving] = useState(false)
  const leavingRef = useRef(false)
  const startedAtRef = useRef<number | null>(null)

  const dismiss = useCallback(() => {
    if (leavingRef.current) return
    leavingRef.current = true
    document.cookie = `${INTRO_COOKIE}=1; path=/; samesite=lax`
    setLeaving(true)
  }, [])

  useEffect(() => {
    if (!visible) return

    if (startedAtRef.current === null) startedAtRef.current = performance.now()

    if (leaving) {
      const reduced = prefersReducedMotion()
      const timer = window.setTimeout(() => setVisible(false), reduced ? 60 : EXIT_MS)
      return () => window.clearTimeout(timer)
    }

    if (!hydrated) return

    const minimum = prefersReducedMotion() ? REDUCED_VISIBLE_MS : FULL_VISIBLE_MS
    const elapsed = performance.now() - startedAtRef.current
    const timer = window.setTimeout(dismiss, Math.max(0, minimum - elapsed))
    return () => window.clearTimeout(timer)
  }, [visible, leaving, hydrated, dismiss])

  useEffect(() => {
    if (!visible || leaving) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [visible, leaving, dismiss])

  if (!visible) return null

  return (
    <div
      className={cn(
        'brand-loading-screen fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-background px-6 text-foreground transition-transform duration-500 ease-[cubic-bezier(0.76,0,0.24,1)] motion-reduce:transition-none',
        leaving ? '-translate-y-full' : 'translate-y-0',
      )}
    >
      <div
        role="status"
        aria-live="polite"
        aria-label="Loading THRIFTED"
        className="flex w-full max-w-sm flex-col items-center"
      >
        <span className="sr-only">
          Loading THRIFTED — {BRAND_TAGLINE}
        </span>

        <div aria-hidden="true" className="flex w-full flex-col items-center">
          <BrandLogo size="lg" className="brand-loader-rise" />
          <GarmentRail className="brand-loader-rise mt-7 w-full max-w-[19rem]" />
          <p
            className="brand-loader-rise mt-5 text-center text-sm font-semibold text-muted-foreground"
            style={{ animationDelay: '160ms' }}
          >
            {BRAND_TAGLINE}
          </p>
          <p className="mt-3 hidden text-xs font-extrabold uppercase tracking-[0.16em] text-muted-foreground motion-reduce:block">
            Loading…
          </p>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 flex justify-center pb-[calc(env(safe-area-inset-bottom)+1.75rem)] motion-reduce:hidden"
      >
        <div className="h-1 w-40 overflow-hidden rounded-full bg-foreground/10">
          <div className="brand-loader-progress h-full w-full rounded-full bg-[var(--brand-logo-tile)]" />
        </div>
      </div>

      <button
        type="button"
        onClick={dismiss}
        className="absolute bottom-[calc(env(safe-area-inset-bottom)+3.25rem)] right-5 rounded-full border-2 border-line/20 bg-surface px-3 py-1.5 text-xs font-extrabold text-muted-foreground transition-colors hover:text-foreground sm:right-8"
      >
        Skip intro
      </button>
    </div>
  )
}
