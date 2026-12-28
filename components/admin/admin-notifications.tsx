'use client'

import { useMemo, useState, type FormEvent } from 'react'
import Link from 'next/link'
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

import { cn } from '@/lib/utils'
import { formatDateTime } from '@/lib/format'
import type { NotificationKind } from '@/lib/types'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { useToast } from '@/components/providers/toast-provider'
import { Button } from '@/components/ui-kit/button'
import { EmptyState } from '@/components/ui-kit/empty-state'
import { Field, inputClass, textareaClass } from '@/components/ui-kit/field'
import { PageHeading } from '@/components/dashboard/page-heading'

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
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [composerError, setComposerError] = useState<string | undefined>(undefined)
  const [sending, setSending] = useState(false)

  const notifications = useMemo(
    () =>
      state.notifications
        .filter((notification) => notification.audience === 'admin')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.notifications],
  )

  const unread = notifications.filter((notification) => !notification.read)
  const visible = filter === 'unread' ? unread : notifications
  const activeCustomers = state.customers.filter((customer) => customer.status === 'active').length

  async function markAllRead() {
    await backend.markAllNotificationsRead('admin')
    toast('Platform notifications marked as read', 'info')
  }

  async function handleAnnounce(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (title.trim().length < 3) {
      setComposerError('Give the announcement a short title.')
      return
    }
    if (body.trim().length < 10) {
      setComposerError('Write a slightly longer message (at least 10 characters).')
      return
    }
    setComposerError(undefined)
    setSending(true)
    try {
      await backend.broadcastAnnouncement(title, body)
      toast(`Announcement sent to ${activeCustomers} active customers`)
      setTitle('')
      setBody('')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not send the announcement.'
      setComposerError(message)
      toast(message, 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <div>
      <PageHeading
        eyebrow="Notifications"
        title="Platform notifications"
        description="Order alerts, offer alerts, customer messages and low-stock warnings — plus announcements you send to every active customer."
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
          className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5 lg:sticky lg:top-6"
        >
          <h2
            id="admin-announcement-heading"
            className="flex items-center gap-2 font-display text-xl font-extrabold tracking-[-0.01em]"
          >
            <Megaphone className="size-5 text-green-text" aria-hidden="true" />
            Send an announcement
          </h2>
          <p className="mt-1 text-sm font-medium leading-relaxed text-muted-foreground">
            Adds a notification to every active customer ({activeCustomers}) — for a Friday drop,
            a pick-up day change or a holiday note. They see it on their Notifications page.
          </p>

          <form onSubmit={handleAnnounce} noValidate className="mt-4 space-y-4">
            {composerError && (
              <p
                role="alert"
                className="rounded-lg border-2 border-red-text/40 bg-red-text/10 p-3 text-sm font-bold text-red-text"
              >
                {composerError}
              </p>
            )}
            <Field label="Title" htmlFor="announcement-title">
              <input
                id="announcement-title"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value)
                  setComposerError(undefined)
                }}
                placeholder="e.g. Friday drop: new denim and knits"
                className={inputClass}
              />
            </Field>
            <Field label="Message" htmlFor="announcement-body">
              <textarea
                id="announcement-body"
                value={body}
                onChange={(event) => {
                  setBody(event.target.value)
                  setComposerError(undefined)
                }}
                placeholder="e.g. New pieces land Friday at 9am — free pick-up in Accra and Kumasi."
                className={`${textareaClass} min-h-28`}
              />
            </Field>
            <Button type="submit" size="lg" className="w-full" disabled={sending}>
              <Send className="size-4" aria-hidden="true" />
              {sending ? 'Sending…' : `Send to ${activeCustomers} customers`}
            </Button>
            <p className="text-xs font-semibold text-muted-foreground">
              Demo broadcast — delivered as in-app notifications in this browser only. Production
              fan-out belongs in a backend function, not the client.
            </p>
          </form>
        </section>
      </div>
    </div>
  )
}
