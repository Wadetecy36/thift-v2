import { Heart, Handshake, MessageSquare, Package, ShoppingBag, User } from 'lucide-react';
import { motion } from 'motion/react';
import { useMarketplace } from '../context/MarketplaceContext';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { Link, useRouter } from '../lib/router';
import { BrandLogo } from './BrandLogo';

export function Header() {
  const { user: firebaseUser } = useFirebaseAuth();
  const {
    cartCount,
    wishlist,
    orders,
    actionableBuyerOffersCount,
    pendingSellerOffersCount,
    unreadMessagesCount,
  } = useMarketplace();
  const { pathname } = useRouter();

  const totalOfferAlerts = actionableBuyerOffersCount + pendingSellerOffersCount;

  return (
    <header className="md:sticky md:top-0 z-40 bg-brand-surface border-b border-brand-border">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: THRIFTED Brand Logo */}
        <Link
          to="/"
          ariaLabel="THRIFTED Home"
          ariaCurrent={pathname === '/' ? 'page' : undefined}
          className="min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0 transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98]"
        >
          <BrandLogo size="md" tone="dark" />
        </Link>

        {/* Center: Quiet Marketplace Tagline */}
        <p className="hidden lg:block type-support text-brand-muted whitespace-nowrap">
          Second-hand fashion across Ghana
        </p>

        {/* Right: Clean Text Links + Essential Icons + Orange SELL Button */}
        <div className="flex items-center gap-1 sm:gap-4 shrink-0">
          <Link
            to="/orders"
            ariaLabel={`My Orders (${orders.length})`}
            ariaCurrent={pathname === '/orders' ? 'page' : undefined}
            className={`hidden sm:inline-flex items-center gap-1 text-xs sm:text-sm font-medium whitespace-nowrap hover:text-brand-green transition-colors ${
              pathname === '/orders' ? 'text-brand-green font-semibold' : 'text-brand-ink'
            }`}
          >
            <Package className="w-4 h-4" aria-hidden="true" />
            <span>Orders</span>
          </Link>

          <Link
            to="/messages"
            ariaLabel={`Messages (${unreadMessagesCount} unread)`}
            ariaCurrent={pathname === '/messages' ? 'page' : undefined}
            className={`relative min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center gap-1 text-xs sm:text-sm font-medium whitespace-nowrap hover:text-brand-green transition-colors ${
              pathname === '/messages' ? 'text-brand-green font-semibold' : 'text-brand-ink'
            }`}
          >
            <MessageSquare className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Messages</span>
            {unreadMessagesCount > 0 && (
              <span className="min-w-[16px] h-4 px-1 rounded-full bg-brand-orange text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadMessagesCount}
              </span>
            )}
          </Link>

          <Link
            to="/offers"
            ariaLabel={`Offers (${totalOfferAlerts} updates)`}
            ariaCurrent={pathname === '/offers' ? 'page' : undefined}
            className={`relative min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center gap-1 text-xs sm:text-sm font-medium whitespace-nowrap hover:text-brand-green transition-colors ${
              pathname === '/offers' ? 'text-brand-green font-semibold' : 'text-brand-ink'
            }`}
          >
            <Handshake className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Offers</span>
            {totalOfferAlerts > 0 && (
              <span className="min-w-[16px] h-4 px-1 rounded-full bg-brand-orange text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {totalOfferAlerts}
              </span>
            )}
          </Link>

          <Link
            to="/wishlist"
            ariaLabel={`Wishlist (${wishlist.length})`}
            ariaCurrent={pathname === '/wishlist' ? 'page' : undefined}
            className="hidden sm:inline-flex relative items-center gap-1 text-sm font-medium text-brand-ink hover:text-brand-green transition-colors"
          >
            <Heart className="w-4 h-4" aria-hidden="true" />
            <span className="tabular-nums text-xs text-brand-muted">({wishlist.length})</span>
          </Link>

          <Link
            to="/cart"
            ariaLabel={`Cart (${cartCount})`}
            ariaCurrent={pathname === '/cart' ? 'page' : undefined}
            className="relative min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center gap-1 text-xs sm:text-sm font-medium text-brand-ink hover:text-brand-green transition-colors whitespace-nowrap"
          >
            <ShoppingBag className="w-4 h-4 text-brand-green" aria-hidden="true" />
            <span className="hidden sm:inline">Cart</span>
            <span className="tabular-nums text-xs font-bold text-brand-green">({cartCount})</span>
          </Link>

          <div className="hidden md:flex items-center gap-1.5 text-xs text-brand-muted whitespace-nowrap">
            {firebaseUser ? (
              <Link
                to="/profile"
                ariaCurrent={pathname === '/profile' ? 'page' : undefined}
                className={`inline-flex items-center gap-1 text-sm font-medium hover:text-brand-green transition-colors ${
                  pathname === '/profile' ? 'text-brand-green font-semibold' : 'text-brand-ink'
                }`}
              >
                <User className="w-4 h-4" aria-hidden="true" />
                <span>{firebaseUser.displayName?.split(' ')[0] || firebaseUser.email?.split('@')[0] || 'Account'}</span>
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  ariaCurrent={pathname === '/login' ? 'page' : undefined}
                  className="hover:text-brand-green text-brand-ink font-medium"
                >
                  Sign in
                </Link>
                <span aria-hidden="true">|</span>
                <Link
                  to="/register"
                  ariaCurrent={pathname === '/register' ? 'page' : undefined}
                  className="hover:text-brand-green text-brand-ink font-medium"
                >
                  Registration
                </Link>
              </>
            )}
          </div>

          <motion.div whileTap={{ scale: 0.96 }} className="shrink-0">
            <Link
              to="/seller/add"
              ariaCurrent={pathname === '/seller/add' ? 'page' : undefined}
              className="type-btn min-h-[44px] sm:min-h-0 inline-flex items-center justify-center px-3.5 sm:px-5 py-2 rounded-lg bg-brand-yellow hover:bg-brand-yellow/90 text-brand-ink transition-colors whitespace-nowrap shrink-0"
            >
              Sell
            </Link>
          </motion.div>
        </div>
      </div>
    </header>
  );
}
