import { useRef, useState } from 'react';
import {
  ArrowRight,
  Heart,
  Home,
  LayoutGrid,
  MessageSquare,
  ShoppingBag,
  Store,
  Tag,
  User,
  X,
} from 'lucide-react';
import { CATEGORIES } from '../data/mockData';
import { useMarketplace } from '../context/MarketplaceContext';
import { useMessaging } from '../context/MessagingContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useSellerAuthorization } from '../hooks/useSellerAuthorization';
import { Link, useRouter } from '../lib/router';
import { CATEGORY_THEMES, CategoryIllustration } from './ThriftedIllustrations';

export function MobileBottomNav() {
  const { wishlist, orders, actionableBuyerOffersCount, pendingSellerOffersCount } = useMarketplace();
  const { unreadMessagesCount } = useMessaging();
  const { isAuthorizedSeller } = useSellerAuthorization();
  const { pathname, navigate } = useRouter();
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeSheetRef = useRef<HTMLButtonElement>(null);

  const totalOffers = actionableBuyerOffersCount + pendingSellerOffersCount;

  useFocusTrap({
    isOpen: categoriesOpen,
    containerRef: sheetRef,
    initialFocusRef: closeSheetRef,
    onClose: () => setCategoriesOpen(false),
  });

  return (
    <>
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 pb-[env(safe-area-inset-bottom)] bg-brand-cream border-t-2 border-brand-border-strong grid grid-cols-5 items-center"
      >
        <Link
          to="/"
          ariaCurrent={pathname === '/' ? 'page' : undefined}
          className={`relative flex flex-col items-center justify-center gap-0.5 h-[58px] text-[10.5px] transition-colors ${
            pathname === '/' ? 'text-brand-green font-bold' : 'text-brand-muted font-medium hover:text-brand-ink'
          }`}
        >
          <Home className={`w-5 h-5 ${pathname === '/' ? 'fill-current' : ''}`} aria-hidden="true" />
          <span>Home</span>
        </Link>

        <button
          type="button"
          onClick={() => setCategoriesOpen(true)}
          aria-expanded={categoriesOpen}
          aria-controls="mobile-categories-sheet"
          className={`relative flex flex-col items-center justify-center gap-0.5 h-[58px] text-[10.5px] transition-colors cursor-pointer ${
            categoriesOpen || pathname === '/shop'
              ? 'text-brand-green font-bold'
              : 'text-brand-muted font-medium hover:text-brand-ink'
          }`}
        >
          <LayoutGrid className="w-5 h-5" aria-hidden="true" />
          <span>Browse</span>
        </button>

        <Link
          to="/orders"
          ariaLabel={`My Orders (${orders.length})`}
          ariaCurrent={pathname === '/orders' ? 'page' : undefined}
          className="relative flex flex-col items-center justify-end pb-1.5 gap-0.5 h-[62px] text-[10.5px] font-extrabold text-brand-ink"
        >
          <span className="w-10 h-10 -mt-2 rounded-lg bg-brand-mustard text-brand-mustard-fg border-2 border-brand-border-strong inline-flex items-center justify-center shadow-[var(--th-shadow-sm)] transition-transform duration-150 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none">
            <ShoppingBag className="w-5 h-5 stroke-[2.25]" aria-hidden="true" />
          </span>
          <span className={pathname === '/orders' ? 'text-brand-green font-extrabold' : 'text-brand-ink'}>
            Orders
          </span>
        </Link>

        <Link
          to="/wishlist"
          ariaLabel={`Wishlist (${wishlist.length} saved)`}
          ariaCurrent={pathname === '/wishlist' ? 'page' : undefined}
          className={`relative flex flex-col items-center justify-center gap-0.5 h-[58px] text-[10.5px] transition-colors ${
            pathname === '/wishlist'
              ? 'text-brand-terracotta font-bold'
              : 'text-brand-muted font-medium hover:text-brand-ink'
          }`}
        >
          <span className="relative inline-flex items-center justify-center">
            <Heart className={`w-5 h-5 ${pathname === '/wishlist' ? 'fill-current' : ''}`} aria-hidden="true" />
            {wishlist.length > 0 && (
              <span className="absolute -top-1 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-brand-terracotta-surface text-brand-terracotta-surface-fg text-[9.5px] font-mono font-bold flex items-center justify-center tabular-nums leading-none">
                {wishlist.length}
              </span>
            )}
          </span>
          <span>Saved</span>
        </Link>

        <Link
          to="/messages"
          ariaLabel={`Messages (${unreadMessagesCount} unread)`}
          ariaCurrent={pathname === '/messages' ? 'page' : undefined}
          className={`relative flex flex-col items-center justify-center gap-0.5 h-[58px] text-[10.5px] transition-colors ${
            pathname === '/messages'
              ? 'text-brand-green font-bold'
              : 'text-brand-muted font-medium hover:text-brand-ink'
          }`}
        >
          <span className="relative inline-flex items-center justify-center">
            <MessageSquare className="w-5 h-5" aria-hidden="true" />
            {unreadMessagesCount > 0 && (
              <span className="absolute -top-1 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-brand-green text-brand-primary-fg text-[9.5px] font-mono font-bold flex items-center justify-center tabular-nums leading-none ring-2 ring-brand-surface">
                {unreadMessagesCount}
              </span>
            )}
          </span>
          <span>Chat</span>
        </Link>
      </nav>

      {/* Focused Mobile Browse & Quick Shortcuts Sheet */}
      {categoriesOpen && (
        <div
          id="mobile-categories-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-categories-title"
          onClick={() => setCategoriesOpen(false)}
          className="md:hidden fixed inset-0 z-50 flex items-end bg-black/60"
        >
          <div
            ref={sheetRef}
            onClick={(e) => e.stopPropagation()}
            className="bg-brand-surface w-full rounded-t-2xl border-t-[1.5px] border-brand-border-strong p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 id="mobile-categories-title" className="font-display font-bold text-lg text-brand-ink">
                Browse Marketplace
              </h2>
              <button
                ref={closeSheetRef}
                type="button"
                onClick={() => setCategoriesOpen(false)}
                aria-label="Close browse menu"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[0.625rem] border-[1.5px] border-transparent text-brand-ink hover:bg-brand-surface-alt hover:border-brand-border cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
                Categories
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setCategoriesOpen(false);
                    navigate('/shop');
                  }}
                  className="min-h-[50px] p-2.5 rounded-xl border-[1.5px] border-brand-border bg-brand-cream hover:border-brand-border-strong flex items-center gap-2.5 text-left text-sm font-semibold text-brand-ink transition-colors cursor-pointer"
                >
                  <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${CATEGORY_THEMES.All.tileBg}`}>
                    <CategoryIllustration category="All" className="w-7 h-7" />
                  </span>
                  <span className="truncate">All Items</span>
                </button>
                {CATEGORIES.map((cat) => {
                  const theme = CATEGORY_THEMES[cat];
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCategoriesOpen(false);
                        navigate(`/shop?category=${encodeURIComponent(cat)}`);
                      }}
                      className="min-h-[50px] p-2.5 rounded-xl border-[1.5px] border-brand-border bg-brand-cream hover:border-brand-border-strong flex items-center gap-2.5 text-left text-sm font-semibold text-brand-ink transition-colors cursor-pointer"
                    >
                      <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${theme.tileBg}`}>
                        <CategoryIllustration category={cat} className="w-7 h-7" />
                      </span>
                      <span className="truncate">{cat}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-brand-border">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
                Quick Shortcuts
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <Link
                  to="/orders"
                  onClick={() => setCategoriesOpen(false)}
                  className="min-h-[44px] px-3 rounded-xl border-[1.5px] border-brand-border bg-brand-surface-alt hover:border-brand-border-strong flex items-center justify-center gap-1.5 font-semibold text-brand-ink transition-colors"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
                  My Orders
                </Link>
                <Link
                  to="/offers"
                  onClick={() => setCategoriesOpen(false)}
                  className="min-h-[44px] px-3 rounded-xl border-[1.5px] border-brand-border bg-brand-surface-alt hover:border-brand-border-strong flex items-center justify-center gap-1.5 font-semibold text-brand-ink transition-colors"
                >
                  <Tag className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
                  My Offers {totalOffers > 0 ? `(${totalOffers})` : ''}
                </Link>
                {isAuthorizedSeller && (
                  <Link
                    to="/seller/dashboard"
                    onClick={() => setCategoriesOpen(false)}
                    className="min-h-[44px] px-3 rounded-xl border-[1.5px] border-brand-border bg-brand-surface-alt hover:border-brand-border-strong flex items-center justify-center gap-1.5 font-semibold text-brand-ink transition-colors"
                  >
                    <Store className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
                    Store Hub
                  </Link>
                )}
                <Link
                  to="/profile"
                  onClick={() => setCategoriesOpen(false)}
                  className="min-h-[44px] px-3 rounded-xl border-[1.5px] border-brand-border bg-brand-surface-alt hover:border-brand-border-strong flex items-center justify-center gap-1.5 font-semibold text-brand-ink transition-colors"
                >
                  <User className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
                  Account &amp; Settings
                </Link>
              </div>
            </div>

            <Link
              to="/shop"
              onClick={() => setCategoriesOpen(false)}
              className="ui-btn-primary w-full"
            >
              <span>Explore Full Catalog</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </>
  );
}
