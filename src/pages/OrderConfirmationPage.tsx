import { CheckCircle2, MapPin, ShoppingBag } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatCedi } from '../lib/format';
import { Link } from '../lib/router';
import { ProductMedia } from '../components/ProductMedia';
import { SupabaseOrderConfirmationPage } from './SupabaseOrdersPages';

export function OrderConfirmationPage({ reference }: { reference: string }) {
  const { orders, catalogSource } = useMarketplace();
  if (catalogSource === 'supabase') {
    return <SupabaseOrderConfirmationPage reference={reference} />;
  }
  const order = orders.find((o) => o.reference === reference) || orders[0];

  if (!order) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <h1 className="font-display font-bold text-2xl text-brand-ink">Order not found</h1>
        <Link
          to="/shop"
          className="inline-flex items-center px-5 py-2.5 rounded-lg bg-brand-green text-white text-sm font-semibold"
        >
          Return to shop
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="bg-brand-surface border border-brand-border rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-3.5">
          <CheckCircle2 className="w-8 h-8 text-brand-green shrink-0" />
          <div>
            <p className="text-xs font-semibold text-brand-green">Demo Order Confirmed</p>
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-brand-ink mt-0.5">
              Thank you, {order.customerName}
            </h1>
            <p className="text-sm text-brand-muted mt-1">
              Reference <span className="font-mono font-semibold text-brand-ink">{order.reference}</span> has been saved locally.
            </p>
          </div>
        </div>

        <div className="rounded-lg bg-brand-stone border border-brand-border p-3.5 text-xs sm:text-sm text-brand-ink">
          <strong>Simulation reminder:</strong> No actual mobile money transaction or charge was processed. This receipt is stored in your browser for demo testing.
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 border-y border-brand-border text-sm">
          <div>
            <p className="text-xs text-brand-muted">Payment option</p>
            <p className="font-semibold text-brand-ink mt-0.5">{order.paymentMethod}</p>
          </div>
          <div>
            <p className="text-xs text-brand-muted">Delivery area</p>
            <p className="font-semibold text-brand-ink mt-0.5 inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-brand-green" />
              {order.deliveryLocation}
            </p>
          </div>
          <div>
            <p className="text-xs text-brand-muted">Phone</p>
            <p className="font-semibold text-brand-ink mt-0.5 tabular-nums">{order.phone}</p>
          </div>
        </div>

        <div className="text-sm space-y-1">
          <p className="text-xs text-brand-muted">Delivery address / pickup note</p>
          <p className="font-medium text-brand-ink">{order.deliveryAddress}</p>
          {order.deliveryInstructions && (
            <p className="text-xs text-brand-muted">Instructions: {order.deliveryInstructions}</p>
          )}
        </div>

        <div className="space-y-3 pt-2">
          <h2 className="font-display font-bold text-base text-brand-ink">Items in this order</h2>
          <div className="divide-y divide-brand-border border border-brand-border rounded-xl overflow-hidden">
            {order.items.map((item) => (
              <div key={`${item.productId}-${item.size}`} className="p-3.5 flex items-center gap-3 bg-brand-cream/40">
                <div className="w-16 aspect-[4/3] rounded-md overflow-hidden bg-brand-stone shrink-0 border border-brand-border">
                  <ProductMedia
                    imageUrl={item.imageUrl}
                    garmentArt={item.garmentArt}
                    title={item.title}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-brand-ink truncate">{item.title}</p>
                  <p className="text-xs text-brand-muted">
                    Size {item.size} · Qty {item.quantity} · {item.location}
                  </p>
                  {item.originalPrice && (
                    <p className="text-[11px] font-semibold text-brand-green">
                      Agreed offer price (Asking: {formatCedi(item.originalPrice)})
                    </p>
                  )}
                </div>
                <span className="text-sm font-bold text-brand-ink tabular-nums shrink-0">
                  {formatCedi(item.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 text-sm pt-2">
          <div className="flex justify-between text-brand-muted">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatCedi(order.subtotal)}</span>
          </div>
          <div className="flex justify-between text-brand-muted">
            <span>Delivery fee</span>
            <span className="tabular-nums">{order.deliveryFee === 0 ? 'Free' : formatCedi(order.deliveryFee)}</span>
          </div>
          <div className="flex justify-between font-display font-bold text-lg text-brand-ink pt-2 border-t border-brand-border">
            <span>Total (Simulated)</span>
            <span className="tabular-nums text-brand-green">{formatCedi(order.total)}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            to="/orders"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-sm font-semibold transition-colors"
          >
            View all my orders
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-brand-border text-brand-ink text-sm font-semibold hover:bg-brand-cream transition-colors"
          >
            <ShoppingBag className="w-4 h-4" />
            Keep shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
