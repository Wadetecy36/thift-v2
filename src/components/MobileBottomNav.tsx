import { useEffect, useRef, useState } from 'react';
import { Accessibility, Heart, Home, LayoutGrid, MessageSquare, Moon, Plus, Sun, User, X } from 'lucide-react';
import { CATEGORIES } from '../data/mockData';
import { useAccessibility } from '../context/AccessibilityContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { useTheme } from '../context/ThemeContext';
import { Link, useRouter } from '../lib/router';
import { AndroidApkDownloadLink, PWAInstallButton } from './PWAInstallButton';
import { CATEGORY_THEMES, CategoryIllustration } from './ThriftedIllustrations';

export function MobileBottomNav() {
  const { wishlist, unreadMessagesCount } = useMarketplace();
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
        className="md:hidden fixed bottom-0 inset-x-0 z-40 min-h-14 pb-[env(safe-area-inset-bottom)] bg-brand-surface/95 backdrop-blur-md border-t border-brand-border grid grid-cols-5 items-center shadow-[0_-4px_16px_rgba(46,16,101,0.06)] dark:shadow-[0_-4px_16px_rgba(0,0,0,0.35)]"
      >
        <Link
          to="/"
          ariaCurrent={pathname === '/' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[11px] font-medium ${
            pathname === '/' ? 'text-brand-green font-bold' : 'text-brand-muted'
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
          className="flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[11px] font-extrabold text-brand-ink"
        >
          <span className="w-9 h-7 rounded-lg bg-brand-yellow text-[#181424] inline-flex items-center justify-center shadow-xs">
            <Plus className="w-4 h-4 stroke-[2.75]" aria-hidden="true" />
          </span>
          <span>Sell</span>
        </Link>

        <Link
          to="/wishlist"
          ariaLabel={`Wishlist (${wishlist.length} saved)`}
          ariaCurrent={pathname === '/wishlist' ? 'page' : undefined}
          className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[11px] font-medium ${
            pathname === '/wishlist' ? 'text-brand-green font-bold' : 'text-brand-muted'
          }`}
        >
          <Heart className="w-5 h-5" aria-hidden="true" />
          <span>Saved</span>
          {wishlist.length > 0 && (
            <span className="absolute top-1.5 right-4 w-2 h-2 rounded-full bg-brand-orange" aria-hidden="true" />
          )}
        </Link>

        <Link
          to="/messages"
          ariaLabel={`Messages (${unreadMessagesCount} unread)`}
          ariaCurrent={pathname === '/messages' ? 'page' : undefined}
          className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[11px] font-medium ${
            pathname === '/messages' ? 'text-brand-green font-bold' : 'text-brand-muted'
          }`}
        >
          <MessageSquare className="w-5 h-5" aria-hidden="true" />
          <span>Chat</span>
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
                to="/profile"
                onClick={() => setCategoriesOpen(false)}
                className="min-h-[44px] px-3 rounded-xl border border-brand-border bg-brand-cream/60 hover:border-brand-green flex items-center justify-center gap-1.5 font-semibold text-brand-ink"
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
                className="col-span-2 min-h-[44px] px-3 rounded-xl border border-brand-green/40 bg-brand-green-soft text-brand-green-dark dark:text-violet-200 font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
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
