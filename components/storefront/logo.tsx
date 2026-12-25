import { Star } from 'lucide-react'

import { cn } from '@/lib/utils'

type LogoProps = {
  tone?: 'ink' | 'paper'
  className?: string
  onClick?: () => void
}

export function Logo({ tone = 'ink', className, onClick }: LogoProps) {
  return (
    <a
      href="#top"
      onClick={onClick}
      aria-label="THRIFTED — back to top"
      className={cn('inline-flex shrink-0 items-center gap-2', className)}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-[8px] border-2 border-ink bg-gold shadow-hard-sm sm:size-10">
        <Star className="size-[18px] fill-ink text-ink sm:size-5" strokeWidth={0} aria-hidden="true" />
      </span>
      <span
        className={cn(
          'font-display text-[22px] font-extrabold leading-none tracking-[-0.035em] sm:text-2xl',
          tone === 'paper' ? 'text-paper' : 'text-ink',
        )}
      >
        THRIFTED
      </span>
    </a>
  )
}
