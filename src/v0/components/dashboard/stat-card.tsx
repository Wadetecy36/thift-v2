import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

import { cn } from '@/v0/lib/utils'

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default',
}: {
  label: string
  value: ReactNode
  hint?: string
  icon?: LucideIcon
  tone?: 'default' | 'gold' | 'green'
}) {
  return (
    <div
      className={cn(
        'rounded-xl border-2 border-line p-4',
        tone === 'default' && 'bg-surface',
        tone === 'gold' && 'bg-gold text-ink',
        tone === 'green' && 'bg-green text-green-foreground',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p
          className={cn(
            'text-[11px] font-extrabold uppercase tracking-[0.12em]',
            tone === 'default' ? 'text-muted-foreground' : 'opacity-80',
          )}
        >
          {label}
        </p>
        {Icon && (
          <span
            className={cn(
              'grid size-8 shrink-0 place-items-center rounded-lg border-2',
              tone === 'default' ? 'border-line/20 bg-surface-raised text-foreground' : 'border-current/20',
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <p className="mt-1 font-display text-3xl font-extrabold tracking-[-0.02em] tabular-nums">
        {value}
      </p>
      {hint && (
        <p
          className={cn(
            'mt-1 text-xs font-semibold',
            tone === 'default' ? 'text-muted-foreground' : 'opacity-80',
          )}
        >
          {hint}
        </p>
      )}
    </div>
  )
}
