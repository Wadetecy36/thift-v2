
import Link from '@/v0/shims/link'
import {
  ArrowRight,
  Banknote,
  Bell,
  CircleAlert,
  CircleCheck,
  Package,
  ShoppingBag,
  Users,
} from 'lucide-react'

import {
  CATEGORIES,
  CATEGORY_LABELS,
  ORDER_STATUS_LABELS,
  formatDateTime,
  formatDay,
  formatPrice,
} from '@/v0/lib/format'
import type { OrderStatus } from '@/v0/lib/types'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { BarList, ColumnChart, type ChartDatum } from '@/v0/components/ui-kit/charts'
import { OrderStatusBadge, PaymentBadge } from '@/v0/components/ui-kit/badge'
import { textLinkClass } from '@/v0/components/ui-kit/button'
import { PageHeading } from '@/v0/components/dashboard/page-heading'
import { StatCard } from '@/v0/components/dashboard/stat-card'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000
const ALL_STATUSES = Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]

export function AdminOverview() {
  const { state, adminData } = useMarketplace()
  const { orders, products } = adminData
  const { customers, notifications } = state

  const delivered = orders.filter((order) => order.status === 'delivered')
  const revenue = delivered.reduce((sum, order) => sum + order.total, 0)
  const inProgress = orders.filter(
    (order) => order.status !== 'delivered' && order.status !== 'cancelled',
  )
  const pendingOrders = orders.filter((order) =>
    ['pending', 'confirmed', 'packed'].includes(order.status),
  ).length

  const live = products.filter((product) => product.published && !product.archived)
  const outOfStock = live.filter((product) => product.stock < 1).length
  const activeCustomers = customers.filter((customer) => customer.status === 'active').length
  const stockOnHand = live.reduce((sum, product) => sum + product.stock, 0)

  const anchor = orders.reduce(
    (latest, order) => Math.max(latest, new Date(order.createdAt).getTime()),
    Date.now(),
  )
  const weeklyRevenue: ChartDatum[] = Array.from({ length: 6 }, (_, index) => {
    const end = anchor - (5 - index) * WEEK_MS
    const start = end - WEEK_MS
    const value = delivered
      .filter((order) => {
        const time = new Date(order.createdAt).getTime()
        return time > start && time <= end
      })
      .reduce((sum, order) => sum + order.total, 0)
    return { label: formatDay(new Date(end).toISOString()), value }
  })

  const statusData: ChartDatum[] = ALL_STATUSES.map((status) => ({
    label: ORDER_STATUS_LABELS[status],
    value: orders.filter((order) => order.status === status).length,
  }))

  const categoryData: ChartDatum[] = CATEGORIES.map((category) => ({
    label: CATEGORY_LABELS[category],
    value: live.filter((product) => product.category === category).length,
  }))

  const recentOrders = [...orders]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5)
  const recentActivity = notifications
    .filter((notification) => notification.audience === 'admin')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5)

  return (
    <div>
      <PageHeading
        eyebrow="Super admin"
        title="Platform overview"
        description="Revenue, orders, customers and inventory at a glance. Cash is only counted as revenue once a cash-on-delivery order is marked delivered."
      />

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Total revenue"
          value={formatPrice(revenue)}
          hint={`${delivered.length} delivered orders · cash collected`}
          icon={Banknote}
          tone="green"
        />
        <StatCard
          label="Total orders"
          value={orders.length}
          hint={`${inProgress.length} in progress`}
          icon={ShoppingBag}
        />
        <StatCard
          label="Total customers"
          value={customers.length}
          hint={`${activeCustomers} active accounts`}
          icon={Users}
        />
        <StatCard
          label="Total products"
          value={products.length}
          hint={`${products.length - live.length} drafts, sold or archived`}
          icon={Package}
        />
        <StatCard
          label="Active inventory"
          value={live.length}
          hint={`${stockOnHand} pieces in stock`}
          icon={Package}
          tone="gold"
        />
        <StatCard
          label="Out of stock"
          value={outOfStock}
          hint="Live listings showing as sold"
          icon={CircleAlert}
        />
        <StatCard
          label="Pending orders"
          value={pendingOrders}
          hint="Pending, confirmed or packed"
          icon={ShoppingBag}
        />
        <StatCard
          label="Delivered orders"
          value={delivered.length}
          hint={`${formatPrice(revenue)} paid on delivery`}
          icon={CircleCheck}
        />
      </div>

      <section aria-labelledby="admin-analytics-heading" className="mt-6">
        <h2 id="admin-analytics-heading" className="sr-only">
          Analytics
        </h2>
        <div className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5">
          <ColumnChart
            title="Cash collected per week — delivered orders (GH₵)"
            data={weeklyRevenue}
            formatValue={(value) => (value === 0 ? '0' : value.toLocaleString('en-US'))}
          />
        </div>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5">
            <BarList title="Orders by fulfilment status" data={statusData} />
          </div>
          <div className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5">
            <BarList title="Live listings by category" data={categoryData} tone="green" />
          </div>
        </div>
      </section>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
        <section
          aria-labelledby="admin-recent-transactions-heading"
          className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2
                id="admin-recent-transactions-heading"
                className="font-display text-xl font-extrabold tracking-[-0.01em]"
              >
                Recent transactions
              </h2>
              <p className="mt-0.5 text-sm font-medium text-muted-foreground">
                The five newest orders across the store.
              </p>
            </div>
            <Link href="/admin/orders" className={`${textLinkClass} inline-flex items-center gap-1 text-sm`}>
              All orders
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <p className="mt-4 rounded-lg border-2 border-dashed border-line/30 p-4 text-sm font-medium text-muted-foreground">
              No orders recorded yet.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {recentOrders.map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/admin/orders/${order.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-line/20 bg-surface-raised px-3.5 py-3 transition-colors hover:border-line"
                  >
                    <span className="min-w-0">
                      <span className="block break-words text-sm font-extrabold">
                        {order.reference || order.id} · {order.customerName}
                      </span>
                      <span className="block truncate text-xs font-semibold text-muted-foreground">
                        {order.items.map((item) => item.name).join(', ')} · {formatDay(order.createdAt)}
                      </span>
                    </span>
                    <span className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
                      <PaymentBadge status={order.paymentStatus} />
                      <OrderStatusBadge status={order.status} />
                      <span className="min-w-16 text-right text-sm font-extrabold tabular-nums">
                        {formatPrice(order.total)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="admin-activity-heading"
          className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2
              id="admin-activity-heading"
              className="flex items-center gap-2 font-display text-xl font-extrabold tracking-[-0.01em]"
            >
              <Bell className="size-5 text-green-text" aria-hidden="true" />
              Recent platform activity
            </h2>
            <Link
              href="/admin/notifications"
              className={`${textLinkClass} inline-flex items-center gap-1 text-sm`}
            >
              All
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
          {recentActivity.length === 0 ? (
            <p className="mt-4 rounded-lg border-2 border-dashed border-line/30 p-4 text-sm font-medium text-muted-foreground">
              No platform notifications yet.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {recentActivity.map((notification) => (
                <li key={notification.id} className="flex gap-2.5">
                  <span
                    className={
                      notification.read
                        ? 'mt-1.5 size-2 shrink-0 rounded-full bg-line/25'
                        : 'mt-1.5 size-2 shrink-0 rounded-full bg-gold'
                    }
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold leading-snug">{notification.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs font-medium leading-relaxed text-muted-foreground">
                      {notification.body}
                    </p>
                    <p className="mt-0.5 text-[10px] font-semibold text-muted-foreground">
                      {formatDateTime(notification.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
