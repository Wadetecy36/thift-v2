import { ArrowLeft } from 'lucide-react'

import { cn } from '@/v0/lib/utils'
import { useBackNavigation } from '@/v0/lib/use-back-navigation'
import { BrandLogo, Logo, type BrandLogoSize, type BrandLogoTone } from './brand-logo'

/**
 * Unified header brand / back navigation control:
 * - On the homepage (`/`), renders the standard THRIFTED logo on both mobile and desktop.
 * - On nested pages:
 *   - Mobile (`< md`): replaces the logo with a clear Back button.
 *   - Desktop (`md+`, hover-capable): shows the THRIFTED logo and smoothly transforms
 *     into a Back button on hover.
 *   - Touch devices (`hover: none`) at `md+`: shows a visible Back button without relying on hover.
 */
export function HeaderBrandOrBack({
  size = 'md',
  tone = 'default',
  responsive = false,
  className,
}: {
  size?: BrandLogoSize
  tone?: BrandLogoTone
  responsive?: boolean
  className?: string
}) {
  const { isNested, goBack } = useBackNavigation()

  if (!isNested) {
    return <Logo size={size} tone={tone} responsive={responsive} className={className} />
  }

  return (
    <div className={cn('flex items-center', className)}>
      {/* Mobile (< md) and touch-only md+ devices: always-visible Back button */}
      <button
        type="button"
        onClick={goBack}
        aria-label="Go back"
        className="inline-flex h-10 items-center gap-1.5 rounded-lg border-2 border-line bg-surface px-3 text-sm font-extrabold text-foreground transition-colors hover:bg-gold hover:text-ink active:translate-x-0.5 active:translate-y-0.5 md:[@media(hover:hover)]:hidden"
      >
        <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
        <span>Back</span>
      </button>

      {/* Desktop hover-capable (md+ & hover:hover): logo transforms smoothly into Back on hover */}
      <button
        type="button"
        onClick={goBack}
        aria-label="Go back"
        className="group relative hidden h-10 items-center rounded-lg px-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:[@media(hover:hover)]:inline-flex"
      >
        <span className="inline-flex items-center transition-all duration-200 ease-out group-hover:scale-95 group-hover:opacity-0 group-focus-visible:scale-95 group-focus-visible:opacity-0">
          <BrandLogo size={size} tone={tone} responsive={responsive} />
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 inline-flex items-center justify-center gap-1.5 rounded-lg border-2 border-line bg-gold px-3 text-sm font-extrabold text-ink opacity-0 shadow-hard-sm transition-all duration-200 ease-out group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          <ArrowLeft className="size-4 shrink-0" />
          <span>Back</span>
        </span>
      </button>
    </div>
  )
}
