import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Heart,
  Home,
  LayoutGrid,
  MessageSquare,
  Plus,
  ShoppingBag,
  Store,
  Tag,
  User,
  X,
} from 'lucide-react';
import { CATEGORIES } from '../data/mockData';
import { useMarketplace } from '../context/MarketplaceContext';
import { useMessaging } from '../context/MessagingContext';
import { Link, useRouter } from '../lib/router';
import { CATEGORY_THEMES, CategoryIllustration } from './ThriftedIllustrations';

export function MobileBottomNav() {
  const { wishlist, actionableBuyerOffersCount, pendingSellerOffersCount } = useMarketplace();
  const { unreadMessagesCount } = useMessaging();
  const { pathname, navigate } = useRouter();
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const closeSheetRef = useRef<HTMLButtonElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  const totalOffers = actionableBuyerOffersCount + pendingSellerOffersCount;

  useEffect(() => {
    if (!categoriesOpen) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const timer = window.setTimeout(() => closeSheetRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCategoriesOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      prevFocusRef.current?.focus();
    };
  }, [categoriesOpen]);

  return (
    <>
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 pb-[env(safe-area-inset-bottom)] bg-brand-surface/96 backdrop-blur-md border-t border-brand-border grid grid-cols-5 items-center shadow-[0_-4px_18px_rgba(22,21,28,0.08)] dark:shadow-[0_-6px_22px_rgba(0,0,0,0.45)]"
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
          to="/seller/add"
          ariaCurrent={pathname === '/seller/add' ? 'page' : undefined}
          className="relative flex flex-col items-center justify-end pb-1.5 gap-0.5 h-[58px] text-[10.5px] font-semibold text-brand-ink"
        >
          <span className="w-10 h-10 -mt-3 rounded-full bg-brand-green text-white dark:text-[#071D15] inline-flex items-center justify-center shadow-[0_4px_12px_rgba(11,125,82,0.3)] ring-3 ring-brand-surface transition-transform active:scale-95">
            <Plus className="w-5 h-5 stroke-[2.5]" aria-hidden="true" />
          </span>
          <span className={pathname === '/seller/add' ? 'text-brand-green font-bold' : 'text-brand-ink'}>
            Sell
          </span>
        </Link>

        <Link
          to="/wishlist"
          ariaLabel={`Wishlist (${wishlist.length} saved)`}
          ariaCurrent={pathname === '/wishlist' ? 'page' : undefined}
          className={`relative flex flex-col items-center justify-center gap-0.5 h-[58px] text-[10.5px] transition-colors ${
            pathname === '/wishlist'
              ? 'text-brand-danger font-bold'
              : 'text-brand-muted font-medium hover:text-brand-ink'
          }`}
        >
          <span className="relative inline-flex items-center justify-center">
            <Heart className={`w-5 h-5 ${pathname === '/wishlist' ? 'fill-current' : ''}`} aria-hidden="true" />
            {wishlist.length > 0 && (
              <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-brand-danger text-white text-[9px] font-mono font-bold flex items-center justify-center tabular-nums leading-none">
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
              <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-brand-green text-white dark:text-[#071D15] text-[9px] font-mono font-bold flex items-center justify-center tabular-nums leading-none ring-2 ring-brand-surface">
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
          className="md:hidden fixed inset-0 z-50 flex items-end bg-black/55 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-brand-surface w-full rounded-t-2xl border-t border-brand-border p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5 max-h-[85vh] overflow-y-auto shadow-2xl"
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
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-brand-ink hover:bg-brand-cream cursor-pointer"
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
                  className="min-h-[50px] p-2.5 rounded-xl border border-brand-border bg-brand-cream hover:border-brand-green flex items-center gap-2.5 text-left text-sm font-semibold text-brand-ink transition-colors cursor-pointer"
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
                      className="min-h-[50px] p-2.5 rounded-xl border border-brand-border bg-brand-cream hover:border-brand-green flex items-center gap-2.5 text-left text-sm font-semibold text-brand-ink transition-colors cursor-pointer"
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
                  className="min-h-[44px] px-3 rounded-xl border border-brand-border bg-brand-cream/60 hover:border-brand-green flex items-center justify-center gap-1.5 font-semibold text-brand-ink"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
                  My Orders
                </Link>
                <Link
                  to="/offers"
                  onClick={() => setCategoriesOpen(false)}
                  className="min-h-[44px] px-3 rounded-xl border border-brand-border bg-brand-cream/60 hover:border-brand-green flex items-center justify-center gap-1.5 font-semibold text-brand-ink"
                >
                  <Tag className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
                  My Offers {totalOffers > 0 ? `(${totalOffers})` : ''}
                </Link>
                <Link
                  to="/seller/dashboard"
                  onClick={() => setCategoriesOpen(false)}
                  className="min-h-[44px] px-3 rounded-xl border border-brand-border bg-brand-cream/60 hover:border-brand-green flex items-center justify-center gap-1.5 font-semibold text-brand-ink"
                >
                  <Store className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
                  Seller Hub
                </Link>
                <Link
                  to="/profile"
                  onClick={() => setCategoriesOpen(false)}
                  className="min-h-[44px] px-3 rounded-xl border border-brand-border bg-brand-cream/60 hover:border-brand-green flex items-center justify-center gap-1.5 font-semibold text-brand-ink"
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
