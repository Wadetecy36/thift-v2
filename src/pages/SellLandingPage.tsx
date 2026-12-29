import { ArrowRight, MessageSquare, ShoppingBag } from 'lucide-react';
import { Link } from '../lib/router';
import { EmptyStateCard } from '../components/ui/Primitives';

/**
 * Third-party seller onboarding is intentionally closed while THRIFTED operates
 * as a single-owner curated thrift store. Existing route structure is preserved
 * cleanly for future expansion without exposing public seller registration.
 */
export function SellLandingPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-6">
      <EmptyStateCard
        icon={ShoppingBag}
        title="Third-party selling is not open yet"
        description="THRIFTED currently sells its own curated thrift inventory directly to shoppers across Ghana with Cash on Delivery. Public seller registration is paused while we focus on store quality and fast fulfilment."
        primaryAction={{ label: 'Browse the catalog', to: '/shop' }}
        secondaryAction={{ label: 'Message our store', to: '/messages' }}
      />
      <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-semibold text-brand-muted">
        <Link to="/orders" className="inline-flex items-center gap-1 hover:text-brand-ink hover:underline">
          <span>View your orders</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
        <Link to="/messages" className="inline-flex items-center gap-1 hover:text-brand-ink hover:underline">
          <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Questions about a piece? Chat with us</span>
        </Link>
      </div>
    </div>
  );
}
