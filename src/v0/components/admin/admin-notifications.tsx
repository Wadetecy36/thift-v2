
import { useMemo, useState } from 'react'
import Link from '@/v0/shims/link'
import {
  Bell,
  CircleAlert,
  Megaphone,
  MessageCircle,
  Package,
  Send,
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
import { PageHeading } from '@/v0/components/dashboard/page-heading'

const KIND_ICON: Record<NotificationKind, LucideIcon> = {
  order: Package,
  offer: Tag,
  message: MessageCircle,
  promo: Megaphone,
  alert: CircleAlert,
}

export function AdminNotifications() {
  const { state, backend } = useMarketplace()
  const { toast } = useToast()
  const [filter, setFilter] = useState<'all' | 'unread'>('all')

  const notifications = useMemo(
    () =>
      state.notifications
        .filter((notification) => notification.audience === 'admin')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.notifications],
  )

  const unread = notifications.filter((notification) => !notification.read)
  const visible = filter === 'unread' ? unread : notifications

  async function markAllRead() {
    await backend.markAllNotificationsRead('admin')
    toast('Platform notifications marked as read', 'info')
  }

  return (
    <div>
      <PageHeading
        eyebrow="Notifications"
        title="Platform notifications"
        description="Order alerts, offer alerts, customer messages and low-stock warnings for the store."
        actions={
          <Button variant="outline" size="md" onClick={markAllRead} disabled={unread.length === 0}>
            Mark all as read
          </Button>
        }
      />

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <section aria-labelledby="admin-notifications-feed-heading">
          <h2 id="admin-notifications-feed-heading" className="sr-only">
            Notification feed
          </h2>
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Filter notifications"
          >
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
                  ? 'Every platform notification has been read. Switch to All to see the history.'
                  : 'New orders, offers, messages and low-stock alerts will land here.'
              }
              className="mt-4"
              action={
                filter === 'unread' ? (
                  <Button variant="outline" onClick={() => setFilter('all')}>
                    Show all notifications
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="mt-4 space-y-3">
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
        </section>

        <section
          aria-labelledby="admin-announcement-heading"
          className="rounded-xl border-2 border-dashed border-line/40 bg-surface p-4 sm:p-5 lg:sticky lg:top-6"
        >
          <h2
            id="admin-announcement-heading"
            className="flex items-center gap-2 font-display text-xl font-extrabold tracking-[-0.01em]"
          >
            <Megaphone className="size-5 text-green-text" aria-hidden="true" />
            Announcements
          </h2>
          <p className="mt-1 text-sm font-medium leading-relaxed text-muted-foreground">
            Platform-wide broadcast announcements are not available from this dashboard. Customer
            notifications come from real order, offer and message activity.
          </p>
                </section>
      </div>
    </div>
  )
}
