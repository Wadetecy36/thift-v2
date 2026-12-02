import { useEffect, useRef, useState } from 'react';
import { Accessibility, Heart, Home, LayoutGrid, MessageSquare, PlusCircle, User, X } from 'lucide-react';
import { CATEGORIES } from '../data/mockData';
import { useAccessibility } from '../context/AccessibilityContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { Link, useRouter } from '../lib/router';
import { AndroidApkDownloadLink, PWAInstallButton } from './PWAInstallButton';

export function MobileBottomNav() {
  const { wishlist, unreadMessagesCount } = useMarketplace();
  const { openAccessibilityModal } = useAccessibility();
  const { pathname, navigate } = useRouter();
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const closeSheetRef = useRef<HTMLButtonElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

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
        className="md:hidden fixed bottom-0 inset-x-0 z-40 min-h-14 pb-[env(safe-area-inset-bottom)] bg-brand-surface border-t border-brand-border grid grid-cols-5 items-center"
      >
        <Link
          to="/"
          ariaCurrent={pathname === '/' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[11px] font-medium ${
            pathname === '/' ? 'text-brand-green font-semibold' : 'text-brand-muted'
          }`}
        >
          <Home className="w-5 h-5" aria-hidden="true" />
          <span>Home</span>
        </Link>

        <button
          type="button"
          onClick={() => setCategoriesOpen(true)}
          aria-expanded={categoriesOpen}
          aria-controls="mobile-categories-sheet"
          className="flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[11px] font-medium text-brand-muted hover:text-brand-green cursor-pointer"
        >
          <LayoutGrid className="w-5 h-5" aria-hidden="true" />
          <span>Menu</span>
        </button>

        <Link
          to="/seller/add"
          ariaCurrent={pathname === '/seller/add' ? 'page' : undefined}
          className="flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[11px] font-semibold text-brand-orange"
        >
          <PlusCircle className="w-5 h-5" aria-hidden="true" />
          <span>Sell</span>
        </Link>

        <Link
          to="/wishlist"
          ariaLabel={`Wishlist (${wishlist.length} saved)`}
          ariaCurrent={pathname === '/wishlist' ? 'page' : undefined}
          className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[11px] font-medium ${
            pathname === '/wishlist' ? 'text-brand-green font-semibold' : 'text-brand-muted'
          }`}
        >
          <Heart className="w-5 h-5" aria-hidden="true" />
          <span>Wishlist</span>
          {wishlist.length > 0 && (
            <span className="absolute top-1.5 right-4 w-2 h-2 rounded-full bg-brand-orange" aria-hidden="true" />
          )}
        </Link>

        <Link
          to="/messages"
          ariaLabel={`Messages (${unreadMessagesCount} unread)`}
          ariaCurrent={pathname === '/messages' ? 'page' : undefined}
          className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[11px] font-medium ${
            pathname === '/messages' ? 'text-brand-green font-semibold' : 'text-brand-muted'
          }`}
        >
          <MessageSquare className="w-5 h-5" aria-hidden="true" />
          <span>Messages</span>
          {unreadMessagesCount > 0 && (
            <span className="absolute top-1 right-3.5 min-w-[16px] h-4 px-1 rounded-full bg-brand-orange text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
              {unreadMessagesCount}
            </span>
          )}
        </Link>
      </nav>

      {/* Mobile Categories & Tools Quick Sheet */}
      {categoriesOpen && (
        <div
          id="mobile-categories-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-categories-title"
          onClick={() => setCategoriesOpen(false)}
          className="md:hidden fixed inset-0 z-50 flex items-end bg-black/45"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-brand-surface w-full rounded-t-2xl border-t border-brand-border p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 max-h-[82vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 id="mobile-categories-title" className="font-display font-bold text-lg text-brand-ink">
                Browse Categories
              </h2>
              <button
                ref={closeSheetRef}
                type="button"
                onClick={() => setCategoriesOpen(false)}
                aria-label="Close categories menu"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-brand-ink hover:bg-brand-cream cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCategoriesOpen(false);
                  navigate('/');
                }}
                className="min-h-[44px] p-3 rounded-xl border border-brand-border bg-brand-cream text-left text-sm font-semibold text-brand-ink cursor-pointer"
              >
                All Items
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategoriesOpen(false);
                    navigate(`/?category=${encodeURIComponent(cat)}`);
                  }}
                  className="min-h-[44px] p-3 rounded-xl border border-brand-border bg-brand-cream hover:border-brand-green text-left text-sm font-semibold text-brand-ink cursor-pointer"
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="pt-2 border-t border-brand-border grid grid-cols-2 gap-2 text-xs">
              <Link
                to="/orders"
                onClick={() => setCategoriesOpen(false)}
                className="min-h-[44px] px-3 rounded-lg border border-brand-border flex items-center justify-center font-semibold text-brand-ink"
              >
                My Orders
              </Link>
              <Link
                to="/seller/dashboard"
                onClick={() => setCategoriesOpen(false)}
                className="min-h-[44px] px-3 rounded-lg border border-brand-border flex items-center justify-center font-semibold text-brand-ink"
              >
                Seller Hub
              </Link>
              <Link
                to="/offers"
                onClick={() => setCategoriesOpen(false)}
                className="min-h-[44px] px-3 rounded-lg border border-brand-border flex items-center justify-center font-semibold text-brand-ink"
              >
                My Offers
              </Link>
              <Link
                to="/profile"
                onClick={() => setCategoriesOpen(false)}
                className="min-h-[44px] px-3 rounded-lg border border-brand-border flex items-center justify-center gap-1 font-semibold text-brand-ink"
              >
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                Account
              </Link>
              <button
                type="button"
                onClick={() => {
                  setCategoriesOpen(false);
                  openAccessibilityModal();
                }}
                className="col-span-2 min-h-[44px] px-3 rounded-lg border border-brand-green/40 bg-brand-green-soft/50 text-brand-green-dark font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Accessibility className="w-4 h-4" aria-hidden="true" />
                Accessibility options (Contrast, Text Size, Motion)
              </button>
              <div className="col-span-2 flex flex-col gap-2">
                <AndroidApkDownloadLink variant="card" label="Download Android App (.apk)" />
                <PWAInstallButton variant="card" label="Install Web App" />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
