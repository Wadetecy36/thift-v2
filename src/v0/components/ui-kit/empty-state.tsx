import type { ReactNode } from 'react'
import { Heart, type LucideIcon } from 'lucide-react'

import { cn } from '@/v0/lib/utils'

export function EmptyState({
  icon: Icon = Heart,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon
  title: string
  description: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center rounded-xl border-2 border-dashed border-line/30 bg-surface px-6 py-12 text-center',
        className,
      )}
    >
      <span className="grid size-12 place-items-center rounded-full border-2 border-line bg-surface-raised text-foreground">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-balance font-display text-xl font-extrabold tracking-[-0.01em]">
        {title}
      </h3>
      <p className="mt-1.5 max-w-sm text-pretty text-[15px] font-medium leading-relaxed text-muted-foreground">
        {description}
      </p>
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}
