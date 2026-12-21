import { useEffect, useRef, useState } from 'react';
import { Accessibility, Bell, Heart, Home, LayoutGrid, MessageSquare, Moon, Plus, ShoppingBag, Sun, User, X } from 'lucide-react';
import { CATEGORIES } from '../data/mockData';
import { useAccessibility } from '../context/AccessibilityContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { useMessaging } from '../context/MessagingContext';
import { useTheme } from '../context/ThemeContext';
import { Link, useRouter } from '../lib/router';
import { AndroidApkDownloadLink, PWAInstallButton } from './PWAInstallButton';
import { CATEGORY_THEMES, CategoryIllustration } from './ThriftedIllustrations';

export function MobileBottomNav() {
  const { cartCount, wishlist, unreadNotificationsCount } = useMarketplace();
  const { unreadMessagesCount } = useMessaging();
  const { openAccessibilityModal } = useAccessibility();
  const { isDark, toggleTheme } = useTheme();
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
        className="md:hidden fixed bottom-0 inset-x-0 z-40 pb-[env(safe-area-inset-bottom)] bg-brand-surface/96 backdrop-blur-md border-t border-brand-border grid grid-cols-5 items-center shadow-[0_-4px_18px_rgba(22,21,28,0.08)] dark:shadow-[0_-6px_22px_rgba(0,0,0,0.45)]"
      >
        <Link
          to="/"
          ariaCurrent={pathname === '/' ? 'page' : undefined}
          className={`relative flex flex-col items-center justify-center gap-0.5 h-[60px] text-[10.5px] transition-colors ${
            pathname === '/' ? 'text-brand-green font-bold' : 'text-brand-muted font-medium hover:text-brand-ink'
          }`}
        >
          <Home className={`w-[21px] h-[21px] ${pathname === '/' ? 'fill-current' : ''}`} aria-hidden="true" />
          <span>Home</span>
        </Link>

        <button
          type="button"
          onClick={() => setCategoriesOpen(true)}
          aria-expanded={categoriesOpen}
          aria-controls="mobile-categories-sheet"
          className={`relative flex flex-col items-center justify-center gap-0.5 h-[60px] text-[10.5px] transition-colors cursor-pointer ${
            categoriesOpen ? 'text-brand-green font-bold' : 'text-brand-muted font-medium hover:text-brand-ink'
          }`}
        >
          <LayoutGrid className="w-[21px] h-[21px]" aria-hidden="true" />
          <span>Browse</span>
        </button>

        <Link
          to="/seller/add"
          ariaCurrent={pathname === '/seller/add' ? 'page' : undefined}
          className="relative flex flex-col items-center justify-end pb-1.5 gap-0.5 h-[60px] text-[10.5px] font-semibold text-brand-ink"
        >
          <span className="w-11 h-11 -mt-4 rounded-full bg-brand-green text-white dark:text-[#071D15] inline-flex items-center justify-center shadow-[0_4px_14px_rgba(11,125,82,0.34)] dark:shadow-[0_4px_14px_rgba(52,211,153,0.3)] ring-4 ring-brand-surface transition-transform active:scale-95">
            <Plus className="w-5 h-5 stroke-[2.6]" aria-hidden="true" />
          </span>
          <span className={pathname === '/seller/add' ? 'text-brand-green font-bold' : 'text-brand-ink'}>
            Sell
          </span>
        </Link>

        <Link
          to="/wishlist"
          ariaLabel={`Wishlist (${wishlist.length} saved)`}
          ariaCurrent={pathname === '/wishlist' ? 'page' : undefined}
          className={`relative flex flex-col items-center justify-center gap-0.5 h-[60px] text-[10.5px] transition-colors ${
            pathname === '/wishlist' ? 'text-[#E11D48] dark:text-[#FB7185] font-bold' : 'text-brand-muted font-medium hover:text-brand-ink'
          }`}
        >
          <span className="relative inline-flex items-center justify-center">
            <Heart className={`w-[21px] h-[21px] ${pathname === '/wishlist' ? 'fill-current' : ''}`} aria-hidden="true" />
            {wishlist.length > 0 && (
              <span className="hidden absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EF4444] text-white text-[9.5px] font-mono font-bold items-center justify-center tabular-nums leading-none">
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
          className={`relative flex flex-col items-center justify-center gap-0.5 h-[60px] text-[10.5px] transition-colors ${
            pathname === '/messages' ? 'text-brand-green font-bold' : 'text-brand-muted font-medium hover:text-brand-ink'
          }`}
        >
          <span className="relative inline-flex items-center justify-center">
            <MessageSquare className="w-[21px] h-[21px]" aria-hidden="true" />
            {unreadMessagesCount > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EF4444] text-white text-[9.5px] font-mono font-bold flex items-center justify-center tabular-nums leading-none ring-2 ring-brand-surface">
                {unreadMessagesCount}
              </span>
            )}
          </span>
          <span>Chat</span>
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
          className="md:hidden fixed inset-0 z-50 flex items-end bg-black/55 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-brand-surface w-full rounded-t-2xl border-t border-brand-border p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 max-h-[85vh] overflow-y-auto shadow-2xl"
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
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-brand-ink hover:bg-brand-cream cursor-pointer"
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
                className="group min-h-[52px] p-2.5 rounded-xl border border-brand-border bg-brand-cream hover:border-brand-green flex items-center gap-2.5 text-left text-sm font-semibold text-brand-ink transition-colors cursor-pointer"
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
                      navigate(`/?category=${encodeURIComponent(cat)}`);
                    }}
                    className="group min-h-[52px] p-2.5 rounded-xl border border-brand-border bg-brand-cream hover:border-brand-green flex items-center gap-2.5 text-left text-sm font-semibold text-brand-ink transition-colors cursor-pointer"
                  >
                    <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${theme.tileBg}`}>
                      <CategoryIllustration category={cat} className="w-7 h-7" />
                    </span>
                    <span className="truncate">{cat}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-brand-border grid grid-cols-2 gap-2 text-xs">
              <Link
                to="/seller/add"
                onClick={() => setCategoriesOpen(false)}
                className="col-span-2 min-h-[44px] px-3 rounded-xl bg-brand-green text-white dark:text-[#071D15] flex items-center justify-center gap-1.5 font-bold"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                List a piece / Sell on THRIFTED
              </Link>
              <Link
                to="/orders"
                onClick={() => setCategoriesOpen(false)}
                className="min-h-[44px] px-3 rounded-xl border border-brand-border bg-brand-cream/60 hover:border-brand-green flex items-center justify-center font-semibold text-brand-ink"
              >
                My Orders
              </Link>
              <Link
                to="/seller/dashboard"
                onClick={() => setCategoriesOpen(false)}
                className="min-h-[44px] px-3 rounded-xl border border-brand-border bg-brand-cream/60 hover:border-brand-green flex items-center justify-center font-semibold text-brand-ink"
              >
                Seller Hub
              </Link>
              <Link
                to="/offers"
                onClick={() => setCategoriesOpen(false)}
                className="min-h-[44px] px-3 rounded-xl border border-brand-border bg-brand-cream/60 hover:border-brand-green flex items-center justify-center font-semibold text-brand-ink"
              >
                My Offers
              </Link>
              <Link
                to="/notifications"
                onClick={() => setCategoriesOpen(false)}
                className="min-h-[44px] px-3 rounded-xl border border-brand-border bg-brand-cream/60 hover:border-brand-green flex items-center justify-center gap-1.5 font-semibold text-brand-ink"
              >
                <Bell className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
                <span>Notifications</span>
                {unreadNotificationsCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-mono font-bold inline-flex items-center justify-center tabular-nums">
                    {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                  </span>
                )}
              </Link>
              <Link
                to="/cart"
                onClick={() => setCategoriesOpen(false)}
                className="col-span-2 min-h-[44px] px-3 rounded-xl border border-brand-border bg-brand-cream/60 hover:border-brand-green flex items-center justify-center gap-2 font-semibold text-brand-ink"
              >
                <ShoppingBag className="w-4 h-4 text-[#6D28D9] dark:text-[#A78BFA]" aria-hidden="true" />
                Shopping Bag {cartCount > 0 ? `(${cartCount})` : ''}
              </Link>
              <Link
                to="/profile"
                onClick={() => setCategoriesOpen(false)}
                className="col-span-2 min-h-[44px] px-3 rounded-xl border border-brand-border bg-brand-cream/60 hover:border-brand-green flex items-center justify-center gap-1.5 font-semibold text-brand-ink"
              >
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                Account
              </Link>

              <button
                type="button"
                onClick={toggleTheme}
                className="col-span-2 min-h-[44px] px-3.5 rounded-xl border border-brand-border bg-brand-cream hover:border-brand-green text-brand-ink font-semibold inline-flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  {isDark ? (
                    <Sun className="w-4 h-4 text-brand-yellow" aria-hidden="true" />
                  ) : (
                    <Moon className="w-4 h-4 text-brand-green" aria-hidden="true" />
                  )}
                  Appearance: {isDark ? 'Dark mode' : 'Light mode'}
                </span>
                <span className="text-[11px] font-bold text-brand-green">
                  Switch to {isDark ? 'light' : 'dark'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCategoriesOpen(false);
                  openAccessibilityModal();
                }}
                className="col-span-2 min-h-[44px] px-3 rounded-xl border border-brand-green/40 bg-brand-green-soft text-brand-green-dark dark:text-[#A9D5BE] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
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
