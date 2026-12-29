
import { useMemo, useState } from 'react'
import Link from '@/v0/shims/link'
import {
  Bell,
  CircleAlert,
  Megaphone,
  MessageCircle,
  Package,
  Tag,
  type LucideIcon,
} from 'lucide-react'

import { cn } from '@/v0/lib/utils'
import { formatDateTime } from '@/v0/lib/format'
import type { NotificationKind } from '@/v0/lib/types'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { Button } from '@/v0/components/ui-kit/button'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'

const KIND_ICON: Record<NotificationKind, LucideIcon> = {
  order: Package,
  offer: Tag,
  message: MessageCircle,
  promo: Megaphone,
  alert: CircleAlert,
}

export function NotificationsView() {
  const { state, backend } = useMarketplace()
  const { toast } = useToast()
  const session = state.session
  const [filter, setFilter] = useState<'all' | 'unread'>('all')

  const notifications = useMemo(
    () =>
      state.notifications
        .filter(
          (notification) =>
            notification.audience === 'customer' &&
            session?.role === 'customer' &&
            notification.customerId === session.id,
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.notifications, session],
  )

  const unread = notifications.filter((notification) => !notification.read)
  const visible = filter === 'unread' ? unread : notifications

  async function markAllRead() {
    if (!session || session.role !== 'customer') return
    await backend.markAllNotificationsRead('customer', session.id)
    toast('All notifications marked as read', 'info')
  }

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
            Notifications
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl">
            Notifications
          </h1>
          <p className="mt-2 max-w-xl text-[15px] font-medium leading-relaxed text-muted-foreground">
            Order updates, offer answers and messages from THRIFTED. Open one to jump straight to
            the order, offer or conversation.
          </p>
        </div>
        <Button variant="outline" size="md" onClick={markAllRead} disabled={unread.length === 0}>
          Mark all as read
        </Button>
      </header>

      <div className="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label="Filter notifications">
        {(['all', 'unread'] as const).map((option) => {
          const active = filter === option
          const count = option === 'all' ? notifications.length : unread.length
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(option)}
              className={cn(
                'inline-flex h-10 items-center gap-1.5 rounded-full border-2 px-3.5 text-sm font-bold transition-colors',
                active
                  ? 'border-line bg-inverse text-inverse-foreground'
                  : 'border-line bg-surface text-foreground hover:bg-gold hover:text-ink',
              )}
            >
              {option === 'all' ? 'All' : 'Unread'}
              <span
                className={cn(
                  'text-xs font-extrabold tabular-nums',
                  active ? 'text-gold' : 'text-muted-foreground',
                )}
              >
                {count}
              </span>
            </button>
          )
        })}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={filter === 'unread' ? 'You are all caught up' : 'No notifications yet'}
          description={
            filter === 'unread'
              ? 'Every notification has been read. Switch to All to see the history.'
              : 'Order updates, offer answers and messages from the store will appear here.'
          }
          className="mt-5"
          action={
            filter === 'unread' ? (
              <Button variant="outline" onClick={() => setFilter('all')}>
                Show all notifications
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="mt-5 space-y-3">
          {visible.map((notification) => {
            const Icon = KIND_ICON[notification.kind]
            const markRead = () => {
              if (!notification.read) void backend.markNotificationRead(notification.id)
            }
            return (
              <li
                key={notification.id}
                className={cn(
                  'rounded-xl border-2 p-4',
                  notification.read
                    ? 'border-line/15 bg-surface'
                    : 'border-line bg-surface shadow-hard-sm',
                )}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      'grid size-9 shrink-0 place-items-center rounded-lg border-2',
                      notification.read
                        ? 'border-line/20 bg-surface-raised text-muted-foreground'
                        : 'border-line bg-gold text-ink',
                    )}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {notification.href ? (
                        <Link
                          href={notification.href}
                          onClick={markRead}
                          className="font-display text-[17px] font-extrabold leading-snug tracking-[-0.01em] hover:underline"
                        >
                          {notification.title}
                        </Link>
                      ) : (
                        <p className="font-display text-[17px] font-extrabold leading-snug tracking-[-0.01em]">
                          {notification.title}
                        </p>
                      )}
                      {!notification.read && (
                        <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.08em] text-ink">
                          New
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-medium leading-relaxed text-muted-foreground">
                      {notification.body}
                    </p>
                    <p className="mt-1.5 text-[11px] font-semibold text-muted-foreground">
                      {formatDateTime(notification.createdAt)}
                    </p>
                  </div>
                  {!notification.read && (
                    <button
                      type="button"
                      onClick={markRead}
                      className="shrink-0 rounded-md border-2 border-line bg-surface px-2.5 py-1 text-xs font-extrabold transition-colors hover:bg-gold hover:text-ink"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
