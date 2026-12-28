import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'
import {
  OFFER_STATUS_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from '@/lib/format'
import type { Condition, OfferStatus, OrderStatus, PaymentStatus } from '@/lib/types'

const chipBase =
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border-2 px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.06em] leading-5'

const CONDITION_CLASS: Record<Condition, string> = {
  'Like new': 'border-line bg-green text-green-foreground',
  Great: 'border-line bg-gold text-ink',
  Good: 'border-line bg-surface text-foreground',
}

export function ConditionBadge({
  condition,
  className,
}: {
  condition: Condition
  className?: string
}) {
  return (
    <span className={cn(chipBase, CONDITION_CLASS[condition], className)}>{condition}</span>
  )
}

const ORDER_CLASS: Record<OrderStatus, string> = {
  pending: 'border-line/25 bg-muted text-foreground',
  confirmed: 'border-line bg-gold text-ink',
  packed: 'border-line/25 bg-surface-raised text-foreground',
  shipped: 'border-line/25 bg-surface-raised text-foreground',
  delivered: 'border-line bg-green text-green-foreground',
  cancelled: 'border-line bg-red text-red-foreground',
}

export function OrderStatusBadge({
  status,
  className,
}: {
  status: OrderStatus
  className?: string
}) {
  return (
    <span className={cn(chipBase, ORDER_CLASS[status], className)}>
      {ORDER_STATUS_LABELS[status]}
    </span>
  )
}

const OFFER_CLASS: Record<OfferStatus, string> = {
  pending: 'border-line bg-gold text-ink',
  accepted: 'border-line bg-green text-green-foreground',
  rejected: 'border-line bg-red text-red-foreground',
  expired: 'border-line/25 bg-muted text-muted-foreground',
}

export function OfferStatusBadge({
  status,
  className,
}: {
  status: OfferStatus
  className?: string
}) {
  return (
    <span className={cn(chipBase, OFFER_CLASS[status], className)}>
      {OFFER_STATUS_LABELS[status]}
    </span>
  )
}

export function PaymentBadge({
  status,
  className,
}: {
  status: PaymentStatus
  className?: string
}) {
  return (
    <span
      className={cn(
        chipBase,
        status === 'paid_on_delivery'
          ? 'border-line bg-green text-green-foreground'
          : 'border-line/25 bg-muted text-foreground',
        className,
      )}
    >
      {PAYMENT_STATUS_LABELS[status]}
    </span>
  )
}

export function CountBadge({
  count,
  tone = 'default',
  className,
}: {
  count: number
  tone?: 'default' | 'gold' | 'inverse'
  className?: string
}) {
  return (
    <span
      className={cn(
        'grid h-5 min-w-5 place-items-center rounded-md px-1 text-xs font-extrabold tabular-nums',
        tone === 'gold' && 'bg-gold text-ink',
        tone === 'inverse' && 'bg-inverse text-inverse-foreground',
        tone === 'default' && 'bg-line/10 text-foreground',
        className,
      )}
    >
      {count}
    </span>
  )
}

export function DemoTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border border-dashed border-line/40 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground',
        className,
      )}
    >
      Demo data
    </span>
  )
}

export function Pill({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border-2 border-line bg-surface px-2.5 py-0.5 text-xs font-bold text-foreground',
        className,
      )}
    >
      {children}
    </span>
  )
}
