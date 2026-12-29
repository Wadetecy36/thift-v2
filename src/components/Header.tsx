import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Accessibility,
  Heart,
  Menu,
  MessageSquare,
  Moon,
  Search,
  ShoppingBag,
  Sun,
  Tag,
  User,
  X,
} from 'lucide-react';
import { CATEGORIES } from '../data/mockData';
import { useAccessibility } from '../context/AccessibilityContext';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { useMessaging } from '../context/MessagingContext';
import { useTheme } from '../context/ThemeContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useSellerAuthorization } from '../hooks/useSellerAuthorization';
import { Link, useRouter } from '../lib/router';
import { BrandLogo } from './BrandLogo';
import { NotificationBellDropdown } from './NotificationBellDropdown';

function shortCategoryLabel(cat: string): string {
  return cat.replace("'s Clothing", '').replace('Clothing', '').trim();
}

export function Header() {
  const { user: firebaseUser, profile } = useFirebaseAuth();
  const { isDark, toggleTheme } = useTheme();
  const { openAccessibilityModal } = useAccessibility();
  const {
    products,
    cartCount,
    wishlist,
    orders,
    actionableBuyerOffersCount,
    pendingSellerOffersCount,
  } = useMarketplace();
  const { unreadMessagesCount } = useMessaging();
  const { isAuthorizedSeller } = useSellerAuthorization();
  const { pathname, query, navigate } = useRouter();

  const [headerQuery, setHeaderQuery] = useState(() => query.get('q') || '');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuCloseRef = useRef<HTMLButtonElement>(null);

  useFocusTrap({
    isOpen: menuOpen,
    containerRef: menuRef,
    initialFocusRef: menuCloseRef,
    onClose: () => setMenuOpen(false),
  });

  useEffect(() => {
    setAvatarFailed(false);
  }, [profile?.avatar_url]);

  useEffect(() => {
    setHeaderQuery(query.get('q') || '');
  }, [query]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const activeProducts = useMemo(
    () => products.filter((p) => p.active !== false),
    [products]
  );

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const cat of CATEGORIES) {
      map[cat] = activeProducts.filter((p) => p.category === cat).length;
    }
    return map;
  }, [activeProducts]);

  const activeCategory = query.get('category') || 'All';
  const totalOfferAlerts = actionableBuyerOffersCount + pendingSellerOffersCount;

  const handleHeaderSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = headerQuery.trim();
    if (!trimmed) {
      navigate('/shop');
      return;
    }
    navigate(`/shop?q=${encodeURIComponent(trimmed)}`);
  };

  return (
    <>
      {/* Slim dark announcement bar — matches v0 reference */}
      <div className="bg-brand-inverse text-brand-inverse-fg border-b border-brand-inverse-fg/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-9 flex items-center justify-between gap-4 text-xs font-semibold">
          <p className="flex items-center gap-2 truncate">
            <span
              className="inline-block w-1.5 h-1.5 rounded-full bg-brand-mustard shrink-0"
              aria-hidden="true"
            />
            <span className="truncate">Fresh thrift finds · Honest 4-tier condition grading</span>
          </p>
          <ul className="hidden md:flex items-center gap-5 text-brand-inverse-fg/85 shrink-0">
            <li>Cash on delivery</li>
            <li className="hidden lg:block">Pickup &amp; rider delivery</li>
            <li>Across Ghana</li>
          </ul>
        </div>
      </div>

      {/* Main Sticky Header */}
      <header className="sticky top-0 z-40 pt-[env(safe-area-inset-top)] bg-brand-cream text-brand-ink border-b-2 border-brand-border-strong">
        <div className="max-w-7xl mx-auto px-3 sm:px-6">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 py-2.5 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-x-5 lg:gap-y-0 lg:py-0">
            {/* Brand Logo */}
            <Link
              to="/"
              ariaLabel="THRIFTED Home"
              ariaCurrent={pathname === '/' ? 'page' : undefined}
              className="col-start-1 row-start-1 min-h-[44px] lg:h-16 inline-flex items-center whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
            >
              <span className="sm:hidden inline-flex items-center">
                <BrandLogo size="sm" tone={isDark ? 'light' : 'dark'} />
              </span>
              <span className="hidden sm:inline-flex items-center">
                <BrandLogo size="md" tone={isDark ? 'light' : 'dark'} />
              </span>
            </Link>

            {/* Centered Framed Search Box (matches v0 gold-offset shadow) */}
            <form
              role="search"
              onSubmit={handleHeaderSearch}
              className="col-span-2 row-start-2 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:mx-auto w-full min-w-0 lg:max-w-xl"
            >
              <div className="relative flex items-center w-full min-w-0">
                <Search
                  className="pointer-events-none w-4 h-4 sm:w-[18px] sm:h-[18px] text-brand-muted absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="header-search-input"
                  type="search"
                  value={headerQuery}
                  onChange={(e) => setHeaderQuery(e.target.value)}
                  placeholder="Search jeans, Nike, dresses, size L..."
                  aria-label="Search THRIFTED listings"
                  className="w-full min-w-0 h-11 lg:h-12 rounded-lg border-2 border-brand-border-strong bg-brand-surface pl-9 sm:pl-10 pr-12 sm:pr-24 text-sm sm:text-[15px] font-medium text-brand-ink placeholder:text-brand-muted shadow-[var(--th-shadow-gold)] transition-shadow duration-150 focus:shadow-[var(--th-shadow-md)]"
                />
                {headerQuery && (
                  <button
                    type="button"
                    onClick={() => setHeaderQuery('')}
                    aria-label="Clear search"
                    className="hidden sm:grid absolute right-[5.1rem] top-1/2 -translate-y-1/2 w-7 h-7 place-items-center rounded-md text-brand-muted hover:text-brand-ink hover:bg-brand-surface-alt cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="submit"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 lg:h-9 px-2.5 sm:px-3.5 rounded-md bg-brand-inverse text-brand-inverse-fg text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:opacity-90 active:translate-x-[1px] transition-transform cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5 sm:hidden" aria-hidden="true" />
                  <span className="hidden sm:inline">Search</span>
                  <span className="sr-only sm:hidden">Search</span>
                </button>
              </div>
            </form>

            {/* Right Utility Controls */}
            <div className="col-start-2 row-start-1 flex items-center gap-1 sm:gap-1.5 lg:col-start-3 lg:h-16 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="hidden sm:inline-flex w-10 h-10 rounded-lg border-2 border-transparent hover:border-brand-border-strong hover:bg-brand-surface items-center justify-center text-brand-ink transition-colors cursor-pointer"
              >
                {isDark ? (
                  <Sun className="w-[18px] h-[18px] text-brand-mustard" aria-hidden="true" />
                ) : (
                  <Moon className="w-[18px] h-[18px]" aria-hidden="true" />
                )}
              </button>

              <NotificationBellDropdown />

              <Link
                to="/messages"
                ariaLabel={`Messages (${unreadMessagesCount} unread)`}
                ariaCurrent={pathname === '/messages' ? 'page' : undefined}
                className={`hidden lg:inline-flex relative w-10 h-10 rounded-lg border-2 items-center justify-center transition-colors ${
                  pathname === '/messages'
                    ? 'border-brand-border-strong bg-brand-green-soft text-brand-primary-soft-ink'
                    : 'border-transparent hover:border-brand-border-strong hover:bg-brand-surface text-brand-ink'
                }`}
              >
                <MessageSquare className="w-[18px] h-[18px]" aria-hidden="true" />
                {unreadMessagesCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-md border border-brand-border-strong bg-brand-green text-brand-primary-fg text-[10px] font-mono font-bold flex items-center justify-center tabular-nums leading-none">
                    {unreadMessagesCount}
                  </span>
                )}
              </Link>

              <Link
                to="/cart"
                ariaLabel={`Cart (${cartCount})`}
                ariaCurrent={pathname === '/cart' ? 'page' : undefined}
                className={`relative w-11 h-11 lg:w-10 lg:h-10 rounded-lg border-2 inline-flex items-center justify-center transition-colors ${
                  pathname === '/cart'
                    ? 'border-brand-border-strong bg-brand-green-soft text-brand-primary-soft-ink'
                    : 'border-transparent hover:border-brand-border-strong hover:bg-brand-surface text-brand-ink'
                }`}
              >
                <ShoppingBag className="w-[18px] h-[18px]" aria-hidden="true" />
                {cartCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 lg:-top-1 lg:-right-1 min-w-[18px] h-[18px] px-1 rounded-md border border-brand-border-strong bg-brand-green text-brand-primary-fg text-[10px] font-mono font-bold flex items-center justify-center tabular-nums leading-none">
                    {cartCount}
                  </span>
                )}
              </Link>

              {/* Saved pill — signature v0 header button (mobile keeps Saved in bottom tab bar) */}
              <Link
                to="/wishlist"
                ariaLabel={wishlist.length > 0 ? `Saved items, ${wishlist.length} saved` : 'Saved items'}
                ariaCurrent={pathname === '/wishlist' ? 'page' : undefined}
                className="hidden sm:inline-flex relative h-10 items-center gap-1.5 rounded-lg border-2 border-brand-border-strong bg-brand-surface hover:bg-brand-mustard/65 px-2.5 text-sm font-bold text-brand-ink transition-colors whitespace-nowrap shrink-0"
              >
                <Heart
                  className={`w-[17px] h-[17px] ${
                    wishlist.length > 0 ? 'fill-brand-terracotta text-brand-terracotta' : ''
                  }`}
                  aria-hidden="true"
                />
                <span className="hidden xl:inline">Saved</span>
                <span
                  className={`grid h-5 min-w-5 place-items-center rounded px-1 text-[11px] font-extrabold tabular-nums ${
                    wishlist.length > 0
                      ? 'bg-brand-inverse text-brand-inverse-fg'
                      : 'bg-brand-surface-alt text-brand-ink'
                  }`}
                >
                  {wishlist.length}
                </span>
              </Link>

              {/* Account link (desktop) */}
              <div className="hidden lg:flex items-center shrink-0">
                {firebaseUser ? (
                  <Link
                    to="/profile"
                    ariaCurrent={pathname === '/profile' ? 'page' : undefined}
                    className={`h-10 px-2 rounded-lg border-2 inline-flex items-center gap-1.5 text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                      pathname === '/profile'
                        ? 'border-brand-border-strong bg-brand-green-soft text-brand-primary-soft-ink'
                        : 'border-transparent hover:border-brand-border-strong hover:bg-brand-surface text-brand-ink'
                    }`}
                  >
                    {profile?.avatar_url && !avatarFailed ? (
                      <img
                        src={profile.avatar_url}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarFailed(true)}
                        className="w-6 h-6 rounded-full object-cover border-[1.5px] border-brand-border-strong shrink-0"
                      />
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-brand-green-soft border border-brand-green/40 text-brand-primary-soft-ink inline-flex items-center justify-center shrink-0">
                        <User className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    )}
                    <span className="hidden xl:inline max-w-[84px] truncate">
                      {firebaseUser.displayName?.split(' ')[0] ||
                        firebaseUser.email?.split('@')[0] ||
                        'Account'}
                    </span>
                  </Link>
                ) : (
                  <Link
                    to="/login"
                    ariaCurrent={pathname === '/login' ? 'page' : undefined}
                    className="h-10 px-2.5 rounded-lg border-2 border-transparent hover:border-brand-border-strong hover:bg-brand-surface inline-flex items-center text-sm font-bold text-brand-ink transition-colors whitespace-nowrap shrink-0"
                  >
                    Sign in
                  </Link>
                )}
              </div>

              {/* Mobile & tablet menu drawer button */}
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Open menu"
                aria-expanded={menuOpen}
                className="lg:hidden grid w-11 h-11 place-items-center rounded-lg border-2 border-brand-border-strong bg-brand-surface text-brand-ink hover:bg-brand-mustard/65 transition-colors cursor-pointer shrink-0"
              >
                <Menu className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Row 2 Desktop Category Bar (matches v0 reference) */}
            <nav
              aria-label="Clothing categories"
              className="hidden lg:col-span-3 lg:row-start-2 lg:flex lg:h-11 lg:items-center lg:gap-1 border-t border-brand-border/60 overflow-x-auto no-scrollbar"
            >
              <Link
                to="/shop"
                ariaCurrent={pathname === '/shop' && activeCategory === 'All' ? 'page' : undefined}
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-bold transition-colors whitespace-nowrap ${
                  (pathname === '/' || pathname === '/shop') && activeCategory === 'All'
                    ? 'bg-brand-inverse text-brand-inverse-fg'
                    : 'text-brand-ink hover:bg-brand-surface-alt'
                }`}
              >
                All items
                <span
                  className={`text-[11px] font-bold tabular-nums ${
                    (pathname === '/' || pathname === '/shop') && activeCategory === 'All'
                      ? 'text-brand-mustard'
                      : 'text-brand-muted'
                  }`}
                >
                  {activeProducts.length}
                </span>
              </Link>

              {CATEGORIES.slice(0, 6).map((cat) => {
                const active = activeCategory === cat;
                const count = categoryCounts[cat] ?? 0;
                return (
                  <Link
                    key={cat}
                    to={`/shop?category=${encodeURIComponent(cat)}`}
                    ariaCurrent={active ? 'page' : undefined}
                    className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-bold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-brand-inverse text-brand-inverse-fg'
                        : 'text-brand-ink hover:bg-brand-surface-alt'
                    }`}
                  >
                    {shortCategoryLabel(cat)}
                    <span
                      className={`text-[11px] font-bold tabular-nums ${
                        active ? 'text-brand-mustard' : 'text-brand-muted'
                      }`}
                    >
                      {count}
                    </span>
                  </Link>
                );
              })}

              <div className="ml-auto flex items-center gap-3 pl-3 shrink-0 text-[13px] font-bold">
                <Link
                  to="/offers"
                  className={`inline-flex items-center gap-1 hover:underline underline-offset-4 decoration-brand-mustard decoration-2 whitespace-nowrap ${
                    pathname === '/offers' ? 'text-brand-green' : 'text-brand-ink'
                  }`}
                >
                  Offers
                  {totalOfferAlerts > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded border border-brand-border-strong bg-brand-mustard text-brand-mustard-fg text-[10px] font-mono font-extrabold inline-flex items-center justify-center tabular-nums">
                      {totalOfferAlerts}
                    </span>
                  )}
                </Link>
                <Link
                  to="/orders"
                  ariaLabel={`My Orders (${orders.length})`}
                  className={`hover:underline underline-offset-4 decoration-brand-mustard decoration-2 whitespace-nowrap ${
                    pathname === '/orders' ? 'text-brand-green' : 'text-brand-ink'
                  }`}
                >
                  Orders
                </Link>
                {isAuthorizedSeller && (
                  <Link
                    to="/seller/dashboard"
                    className={`hidden lg:inline-flex items-center gap-1.5 hover:underline underline-offset-4 decoration-brand-mustard decoration-2 whitespace-nowrap ${
                      pathname.startsWith('/seller') ? 'text-brand-green' : 'text-brand-ink'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-brand-green shrink-0" aria-hidden="true" />
                    Store Hub
                  </Link>
                )}
              </div>
            </nav>
          </div>
        </div>
      </header>

      {/* Mobile & Tablet Navigation Drawer */}
      {menuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-menu-title"
          className="fixed inset-0 z-50 lg:hidden flex"
        >
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            ref={menuRef}
            className="relative w-[min(88vw,22rem)] bg-brand-cream text-brand-ink h-full border-r-2 border-brand-border-strong shadow-[var(--th-shadow-lg)] flex flex-col overflow-y-auto"
          >
            <div className="px-4 py-3.5 border-b-2 border-brand-border-strong bg-brand-surface flex items-center justify-between gap-2">
              <span id="mobile-menu-title" className="inline-flex items-center">
                <BrandLogo size="sm" tone={isDark ? 'light' : 'dark'} />
              </span>
              <button
                ref={menuCloseRef}
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close menu"
                className="w-11 h-11 rounded-lg border-2 border-brand-border-strong bg-brand-cream grid place-items-center text-brand-ink cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 space-y-5 flex-1">
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to="/shop"
                  onClick={() => setMenuOpen(false)}
                  className="ui-btn-accent !w-full !text-xs"
                >
                  <Tag className="w-4 h-4" aria-hidden="true" />
                  Shop all
                </Link>
                <Link
                  to={firebaseUser ? '/profile' : '/login'}
                  onClick={() => setMenuOpen(false)}
                  className="ui-btn-secondary !w-full !text-xs"
                >
                  <User className="w-4 h-4" aria-hidden="true" />
                  {firebaseUser ? 'Account' : 'Sign in'}
                </Link>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-brand-muted px-1">
                  Shop categories
                </p>
                <ul className="space-y-1">
                  <li>
                    <Link
                      to="/shop"
                      onClick={() => setMenuOpen(false)}
                      className="min-h-[44px] px-3 rounded-lg border-2 border-brand-border bg-brand-surface flex items-center justify-between text-sm font-bold text-brand-ink hover:border-brand-border-strong"
                    >
                      <span>All items</span>
                      <span className="text-xs font-mono text-brand-muted tabular-nums">
                        {activeProducts.length}
                      </span>
                    </Link>
                  </li>
                  {CATEGORIES.map((cat) => (
                    <li key={cat}>
                      <Link
                        to={`/shop?category=${encodeURIComponent(cat)}`}
                        onClick={() => setMenuOpen(false)}
                        className="min-h-[44px] px-3 rounded-lg border border-brand-border bg-brand-surface flex items-center justify-between text-sm font-bold text-brand-ink hover:border-brand-border-strong"
                      >
                        <span>{cat}</span>
                        <span className="text-xs font-mono text-brand-muted tabular-nums">
                          {categoryCounts[cat] ?? 0}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-1.5 pt-3 border-t-2 border-brand-border">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-brand-muted px-1">
                  Marketplace
                </p>
                <div className="grid grid-cols-2 gap-2 text-sm font-bold">
                  <Link
                    to="/orders"
                    onClick={() => setMenuOpen(false)}
                    className="min-h-[44px] px-3 rounded-lg border-2 border-brand-border bg-brand-surface flex items-center justify-center"
                  >
                    Orders
                  </Link>
                  <Link
                    to="/offers"
                    onClick={() => setMenuOpen(false)}
                    className="min-h-[44px] px-3 rounded-lg border-2 border-brand-border bg-brand-surface flex items-center justify-center gap-1"
                  >
                    Offers {totalOfferAlerts > 0 ? `(${totalOfferAlerts})` : ''}
                  </Link>
                  {isAuthorizedSeller && (
                    <Link
                      to="/seller/dashboard"
                      onClick={() => setMenuOpen(false)}
                      className="min-h-[44px] px-3 rounded-lg border-2 border-brand-border bg-brand-surface flex items-center justify-center"
                    >
                      Store Hub
                    </Link>
                  )}
                  <Link
                    to="/help"
                    onClick={() => setMenuOpen(false)}
                    className="min-h-[44px] px-3 rounded-lg border-2 border-brand-border bg-brand-surface flex items-center justify-center"
                  >
                    Help centre
                  </Link>
                </div>
              </div>
            </div>

            <div className="p-4 border-t-2 border-brand-border bg-brand-surface-alt space-y-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={toggleTheme}
                className="ui-btn-secondary w-full !text-xs"
              >
                {isDark ? (
                  <>
                    <Sun className="w-4 h-4 text-brand-mustard" aria-hidden="true" />
                    Switch to light mode
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4" aria-hidden="true" />
                    Switch to dark mode
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  openAccessibilityModal();
                }}
                className="ui-btn-secondary w-full !text-xs"
              >
                <Accessibility className="w-4 h-4 text-brand-green" aria-hidden="true" />
                Accessibility options
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
