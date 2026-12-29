import Link from '@/v0/shims/link'

import { cn } from '@/v0/lib/utils'

export type BrandLogoSize = 'sm' | 'md' | 'lg'
export type BrandLogoTone = 'default' | 'inverse'

const SIZE_STYLES: Record<BrandLogoSize, { mark: string; word: string; gap: string }> = {
  sm: { mark: 'size-7', word: 'text-[17px]', gap: 'gap-2' },
  md: { mark: 'size-8', word: 'text-[20px]', gap: 'gap-2.5' },
  lg: { mark: 'size-12', word: 'text-[30px] sm:text-[34px]', gap: 'gap-3' },
}

// Keeps the store header lockup inside very narrow phones without distorting it:
// mark only under 360px, compact lockup 360–399px, full lockup from 400px up.
const RESPONSIVE_STYLES = {
  mark: 'size-7 min-[400px]:size-8',
  word: 'hidden text-[17px] min-[360px]:inline min-[400px]:text-[20px]',
  gap: 'gap-2 min-[400px]:gap-2.5',
}

function BrandMarkSvg({ className, tone }: { className: string; tone: BrandLogoTone }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={cn(className, 'shrink-0', tone === 'inverse' && 'brand-logo-inverse')}
    >
      <rect x="2" y="2" width="36" height="36" rx="8" fill="var(--brand-logo-tile)" />
      <path
        d="M17.5 13.8C17.5 12 18.7 10.6 20.3 10.6C21.9 10.6 23 11.7 23 13.1C23 14.4 22 15.2 20 16.3"
        stroke="var(--brand-logo-stroke)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M20 16.5L10.2 23.2C9.5 23.7 9.8 24.8 10.7 24.8H29.3C30.2 24.8 30.5 23.7 29.8 23.2L20 16.5Z"
        stroke="var(--brand-logo-stroke)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <line
        x1="14"
        y1="29.4"
        x2="26"
        y2="29.4"
        stroke="var(--brand-logo-accent)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function BrandMark({
  size = 'md',
  tone = 'default',
  className,
}: {
  size?: BrandLogoSize
  tone?: BrandLogoTone
  className?: string
}) {
  return <BrandMarkSvg tone={tone} className={cn(SIZE_STYLES[size].mark, className)} />
}

export function BrandLogo({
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
  const styles = responsive ? RESPONSIVE_STYLES : SIZE_STYLES[size]

  return (
    <span
      className={cn(
        'inline-flex select-none items-center whitespace-nowrap',
        styles.gap,
        tone === 'inverse' && 'brand-logo-inverse',
        className,
      )}
    >
      <BrandMarkSvg tone={tone} className={styles.mark} />
      <span
        style={{ color: 'var(--brand-logo-word)' }}
        className={cn('font-serif font-bold leading-none tracking-[-0.03em]', styles.word)}
      >
        THRIFTED
      </span>
    </span>
  )
}

export function Logo({
  href = '/',
  size = 'md',
  tone = 'default',
  responsive = false,
  className,
  onClick,
  ariaLabel = 'THRIFTED — home',
}: {
  href?: string
  size?: BrandLogoSize
  tone?: BrandLogoTone
  responsive?: boolean
  className?: string
  onClick?: () => void
  ariaLabel?: string
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-label={ariaLabel}
      className={cn('inline-flex shrink-0 items-center rounded-sm', className)}
    >
      <BrandLogo size={size} tone={tone} responsive={responsive} />
    </Link>
  )
}
