import Link from 'next/link'
import { Star } from 'lucide-react'

import { cn } from '@/lib/utils'

export function Logo({
  className,
  tone = 'default',
  href = '/',
}: {
  className?: string
  tone?: 'default' | 'inverse'
  href?: string
}) {
  return (
    <Link
      href={href}
      aria-label="THRIFTED — home"
      className={cn('inline-flex shrink-0 items-center gap-2', className)}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-[8px] border-2 border-ink bg-gold shadow-hard-sm sm:size-10">
        <Star className="size-[18px] fill-ink text-ink sm:size-5" strokeWidth={0} aria-hidden="true" />
      </span>
      <span
        className={cn(
          'font-display text-[22px] font-extrabold leading-none tracking-[-0.035em] sm:text-2xl',
          tone === 'inverse' ? 'text-inverse-foreground' : 'text-foreground',
        )}
      >
        THRIFTED
      </span>
    </Link>
  )
}
