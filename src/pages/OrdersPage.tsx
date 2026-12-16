import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Handshake,
  MapPin,
  MessageSquare,
  Package,
  PackageCheck,
  Receipt,
  Search,
  Star,
  Truck,
} from 'lucide-react';
import { ProductMedia } from '../components/ProductMedia';
import { ReviewModal } from '../components/ReviewModal';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatCedi, formatRelativeDate } from '../lib/format';
import { Link } from '../lib/router';
import { Order, OrderItem } from '../types/marketplace';
import { SupabaseOrdersPage } from './SupabaseOrdersPages';

type OrderFilter = 'all' | 'active' | 'delivered';

const STATUS_STEPS: { status: Order['status']; label: string }[] = [
  { status: 'Confirmed (Demo)', label: 'Confirmed' },
  { status: 'Preparing Rider (Demo)', label: 'Preparing rider' },
  { status: 'Delivered (Demo)', label: 'Delivered' },
];

function getStepIndex(status: Order['status']): number {
  const idx = STATUS_STEPS.findIndex((s) => s.status === status);
  return idx === -1 ? 0 : idx;
}

export function OrdersPage() {
  const { orders, getSellerById, advanceOrderStatus, getReviewForOrderItem, catalogSource } =
    useMarketplace();
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [reviewTarget, setReviewTarget] = useState<{ orderReference: string; item: OrderItem } | null>(
    null
  );

  if (catalogSource === 'supabase') return <SupabaseOrdersPage />;

  const counts = useMemo(() => {
    const delivered = orders.filter((o) => o.status === 'Delivered (Demo)').length;
    const active = orders.length - delivered;
    return { all: orders.length, active, delivered };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...orders]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .filter((order) => {
        if (filter === 'active' && order.status === 'Delivered (Demo)') return false;
        if (filter === 'delivered' && order.status !== 'Delivered (Demo)') return false;
        if (q) {
          const itemTitles = order.items.map((i) => i.title).join(' ');
          const haystack =
            `${order.reference} ${order.deliveryLocation} ${order.paymentMethod} ${order.customerName} ${itemTitles}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      });
  }, [orders, filter, searchTerm]);

  const statusBadgeClass = (status: Order['status']) => {
    if (status === 'Delivered (Demo)') {
      return 'bg-brand-green-soft text-brand-green-dark';
    }
    if (status === 'Preparing Rider (Demo)') {
      return 'bg-brand-yellow/35 text-brand-ink';
    }
    return 'bg-brand-stone text-brand-ink';
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-brand-border">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-brand-ink">My Orders</h1>
          <p className="text-sm text-brand-muted mt-1">
            Track your simulated Ghana MoMo &amp; local pickup orders saved in your browser.
          </p>
        </div>

        <Link
          to="/"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:border-brand-green whitespace-nowrap self-start sm:self-auto"
        >
          Browse more finds
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Filter Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 bg-brand-surface border border-brand-border rounded-xl p-1 self-start">
          {(
            [
              { id: 'all', label: 'All orders', count: counts.all },
              { id: 'active', label: 'In progress', count: counts.active },
              { id: 'delivered', label: 'Delivered', count: counts.delivered },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                filter === tab.id
                  ? 'bg-brand-green text-white'
                  : 'text-brand-ink hover:text-brand-green'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums ${
                  filter === tab.id ? 'bg-white/20 text-white' : 'bg-brand-cream text-brand-muted'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-brand-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search reference or item..."
            aria-label="Search orders"
            className="w-full min-h-[44px] sm:min-h-0 pl-9 pr-3 py-2 rounded-lg border border-brand-border bg-brand-surface text-base sm:text-xs text-brand-ink placeholder:text-brand-muted focus:outline-none focus:border-brand-green"
          />
        </div>
      </div>

      {/* Order Cards */}
      {orders.length === 0 ? (
        <div className="bg-brand-surface border border-brand-border rounded-xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-brand-green-soft text-brand-green flex items-center justify-center mx-auto">
            <Package className="w-6 h-6" />
          </div>
          <h2 className="font-display font-bold text-lg text-brand-ink">No orders placed yet</h2>
          <p className="text-sm text-brand-muted max-w-md mx-auto">
            Add thrift pieces to your cart and complete the simulated MoMo checkout to see your orders here.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-green text-white text-sm font-semibold"
          >
            Start shopping
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-brand-surface border border-brand-border rounded-xl p-8 text-center space-y-2">
          <p className="font-display font-bold text-base text-brand-ink">No matching orders</p>
          <p className="text-xs text-brand-muted">
            Try switching the status tab or clearing your search query.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setSearchTerm('');
            }}
            className="mt-1 min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg border border-brand-border text-xs font-semibold text-brand-ink hover:border-brand-green cursor-pointer"
          >
            Show all orders
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const stepIndex = getStepIndex(order.status);
            const isDelivered = order.status === 'Delivered (Demo)';
            const nextActionLabel =
              order.status === 'Confirmed (Demo)'
                ? 'Simulate rider dispatch'
                : 'Mark as delivered (Demo)';

            return (
              <article
                key={order.reference}
                className="bg-brand-surface border border-brand-border rounded-xl overflow-hidden"
              >
                {/* Order Summary Top Bar */}
                <div className="px-4 sm:px-5 py-3.5 bg-brand-cream/60 border-b border-brand-border flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <div>
                      <span className="text-[11px] text-brand-muted block">Order ref</span>
                      <span className="font-mono text-xs font-bold text-brand-green">
                        {order.reference}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-brand-muted block">Placed</span>
                      <span className="text-xs font-medium text-brand-ink">
                        {formatRelativeDate(order.createdAt)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-brand-muted block">Payment</span>
                      <span className="text-xs font-medium text-brand-ink">{order.paymentMethod}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`px-2.5 py-1 rounded-md text-xs font-bold ${statusBadgeClass(order.status)}`}
                    >
                      {order.status}
                    </span>
                    <div className="text-right">
                      <span className="text-[11px] text-brand-muted block">Total</span>
                      <span className="font-display font-extrabold text-base text-brand-ink tabular-nums">
                        {formatCedi(order.total)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Body: Tracking Stepper + Line Items */}
                <div className="p-4 sm:p-5 space-y-4">
                  {/* Compact 3-Step Order Progress */}
                  <div className="grid grid-cols-3 gap-2">
                    {STATUS_STEPS.map((step, idx) => {
                      const reached = idx <= stepIndex;
                      const StepIcon =
                        idx === 0 ? CheckCircle2 : idx === 1 ? Truck : PackageCheck;
                      return (
                        <div
                          key={step.status}
                          className={`rounded-lg border px-2.5 py-2 flex items-center gap-2 text-xs ${
                            reached
                              ? 'border-brand-green/40 bg-brand-green-soft/60 text-brand-green-dark font-semibold'
                              : 'border-brand-border bg-brand-cream/40 text-brand-muted'
                          }`}
                        >
                          <StepIcon
                            className={`w-3.5 h-3.5 shrink-0 ${
                              reached ? 'text-brand-green' : 'text-brand-muted/70'
                            }`}
                          />
                          <span className="truncate">{step.label}</span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Items */}
                  <div className="divide-y divide-brand-border border border-brand-border rounded-xl overflow-hidden">
                    {order.items.map((item) => {
                      const seller = getSellerById(item.sellerId);
                      const existingReview = getReviewForOrderItem(order.reference, item.productId);
                      return (
                        <div
                          key={`${order.reference}-${item.productId}-${item.size}`}
                          className="p-3 bg-brand-surface space-y-2.5"
                        >
                          <div className="flex items-center gap-3">
                            <Link
                              to={`/product/${item.productId}`}
                              className="w-16 aspect-[4/3] rounded-lg overflow-hidden bg-brand-stone border border-brand-border shrink-0"
                            >
                              <ProductMedia
                                imageUrl={item.imageUrl}
                                garmentArt={item.garmentArt}
                                title={item.title}
                              />
                            </Link>

                            <div className="flex-1 min-w-0">
                              <Link
                                to={`/product/${item.productId}`}
                                className="font-display font-semibold text-sm text-brand-ink hover:text-brand-green truncate block"
                              >
                                {item.title}
                              </Link>
                              <p className="text-xs text-brand-muted mt-0.5">
                                Size {item.size} · Qty {item.quantity} · {item.location}
                              </p>
                              {item.originalPrice && (
                                <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-green mt-0.5">
                                  <Handshake className="w-3 h-3" />
                                  Agreed offer price (Asking: {formatCedi(item.originalPrice)})
                                </p>
                              )}
                            </div>

                            <div className="text-right shrink-0 space-y-1">
                              <span className="text-sm font-bold text-brand-ink tabular-nums block">
                                {formatCedi(item.price * item.quantity)}
                              </span>
                              {seller && (
                                <Link
                                  to={`/messages?seller=${encodeURIComponent(seller.id)}&product=${encodeURIComponent(item.productId)}`}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-green hover:underline"
                                >
                                  <MessageSquare className="w-3 h-3" />
                                  Message {seller.name.split(' ')[0]}
                                </Link>
                              )}
                            </div>
                          </div>

                          {/* Verified Delivery Review Bar */}
                          <div className="pt-2 border-t border-brand-border/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                            {isDelivered ? (
                              existingReview ? (
                                <>
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    <span
                                      className="inline-flex items-center gap-0.5 text-brand-yellow shrink-0"
                                      aria-label={`${existingReview.rating} out of 5 stars`}
                                    >
                                      {Array.from({ length: 5 }).map((_, idx) => (
                                        <Star
                                          key={idx}
                                          className={`w-3.5 h-3.5 ${
                                            idx < existingReview.rating
                                              ? 'fill-brand-yellow text-brand-yellow'
                                              : 'text-brand-border'
                                          }`}
                                        />
                                      ))}
                                    </span>
                                    <span className="text-brand-muted truncate">
                                      “{existingReview.comment}”
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReviewTarget({ orderReference: order.reference, item })
                                    }
                                    className="min-h-[44px] sm:min-h-0 inline-flex items-center px-2 sm:px-0 text-xs font-semibold text-brand-green hover:underline cursor-pointer shrink-0"
                                  >
                                    Edit review
                                  </button>
                                </>
                              ) : (
                                <>
                                  <span className="text-brand-muted">
                                    Delivered — share how the fit and condition turned out.
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReviewTarget({ orderReference: order.reference, item })
                                    }
                                    className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-xs font-semibold cursor-pointer transition-colors shrink-0"
                                  >
                                    <Star className="w-3.5 h-3.5 fill-brand-yellow text-brand-yellow" aria-hidden="true" />
                                    Leave a review
                                  </button>
                                </>
                              )
                            ) : (
                              <span className="text-[11px] text-brand-muted">
                                Review unlocks once this order is marked delivered.
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Delivery Info & Actions */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 text-xs">
                    <div className="flex items-start gap-2 text-brand-muted">
                      <MapPin className="w-3.5 h-3.5 text-brand-green shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-brand-ink">{order.deliveryLocation}:</strong>{' '}
                        {order.deliveryAddress}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!isDelivered && (
                        <button
                          type="button"
                          onClick={() => advanceOrderStatus(order.reference)}
                          className="min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-lg border border-brand-green bg-brand-green-soft/60 hover:bg-brand-green-soft text-brand-green-dark font-semibold cursor-pointer transition-colors"
                        >
                          {nextActionLabel}
                        </button>
                      )}
                      <Link
                        to={`/order-confirmation/${encodeURIComponent(order.reference)}`}
                        className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg border border-brand-border bg-brand-cream hover:border-brand-green font-semibold text-brand-ink transition-colors"
                      >
                        <Receipt className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
                        View receipt
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ReviewModal
        open={reviewTarget !== null}
        onClose={() => setReviewTarget(null)}
        orderReference={reviewTarget?.orderReference || ''}
        item={reviewTarget?.item || null}
        sellerName={reviewTarget ? getSellerById(reviewTarget.item.sellerId)?.shopName : undefined}
        existingReview={
          reviewTarget
            ? getReviewForOrderItem(reviewTarget.orderReference, reviewTarget.item.productId)
            : undefined
        }
      />
    </div>
  );
}
