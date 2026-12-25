import React, { useEffect, useRef, useState } from 'react';
import { Heart, MessageSquare, Moon, Plus, Search, ShoppingBag, Sun, User } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { useMessaging } from '../context/MessagingContext';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { useTheme } from '../context/ThemeContext';
import { Link, useRouter } from '../lib/router';
import { BrandLogo } from './BrandLogo';
import { NotificationBellDropdown } from './NotificationBellDropdown';

export function Header() {
  const { user: firebaseUser, profile } = useFirebaseAuth();
  const { isDark, toggleTheme } = useTheme();
  const {
    cartCount,
    wishlist,
    orders,
    actionableBuyerOffersCount,
    pendingSellerOffersCount,
  } = useMarketplace();
  const { unreadMessagesCount } = useMessaging();
  const { pathname, query, navigate } = useRouter();
  const [headerQuery, setHeaderQuery] = useState(() => query.get('q') || '');
  const [logoExpanded, setLogoExpanded] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const logoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setAvatarFailed(false);
  }, [profile?.avatar_url]);

  useEffect(() => {
    setHeaderQuery(query.get('q') || '');
  }, [query]);

  useEffect(() => {
    return () => {
      if (logoTimerRef.current !== null) {
        window.clearTimeout(logoTimerRef.current);
      }
    };
  }, []);

  const handleLogoTouch = () => {
    setLogoExpanded(true);
    if (logoTimerRef.current !== null) {
      window.clearTimeout(logoTimerRef.current);
    }
    logoTimerRef.current = window.setTimeout(() => {
      setLogoExpanded(false);
      logoTimerRef.current = null;
    }, 2400);
  };

  const totalOfferAlerts = actionableBuyerOffersCount + pendingSellerOffersCount;

  const handleHeaderSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = headerQuery.trim();
    if (!trimmed) {
      navigate(pathname === '/shop' ? '/shop' : '/');
      return;
    }
    navigate(`/?q=${encodeURIComponent(trimmed)}`);
    window.setTimeout(() => {
      document.getElementById('marketplace-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  return (
    <header
      className={`sticky top-0 z-40 pt-[env(safe-area-inset-top)] bg-brand-surface/96 backdrop-blur-md text-brand-ink overflow-x-clip ${
        pathname === '/' ? 'lg:border-b lg:border-brand-border' : 'border-b border-brand-border'
      }`}
    >
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-13 sm:h-14 md:h-16 flex items-center justify-between gap-2 sm:gap-5">
        {/* Brand Wordmark (collapsible: reveals on hover, focus, or touch) */}
        <Link
          to="/"
          ariaLabel="THRIFTED Home"
          ariaCurrent={pathname === '/' ? 'page' : undefined}
          className="group min-h-[40px] inline-flex items-center whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
        >
          <span className="sm:hidden inline-flex items-center" onTouchStart={handleLogoTouch}>
            <BrandLogo size="sm" tone={isDark ? 'light' : 'dark'} collapsible expanded={logoExpanded} />
          </span>
          <span className="hidden sm:inline-flex items-center" onTouchStart={handleLogoTouch}>
            <BrandLogo size="md" tone={isDark ? 'light' : 'dark'} collapsible expanded={logoExpanded} />
          </span>
        </Link>

        {/* Inline Search (Inner pages) + Clean Typographic Navigation */}
        <div className="hidden md:flex items-center gap-6 flex-1 min-w-0 max-w-2xl">
          {pathname !== '/' ? (
            <form onSubmit={handleHeaderSearch} className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-brand-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={headerQuery}
                onChange={(e) => setHeaderQuery(e.target.value)}
                placeholder="Search denim, jackets, leather bags, sneakers…"
                aria-label="Search THRIFTED listings"
                className="w-full h-9 pl-10 pr-4 rounded-lg bg-brand-cream text-brand-ink placeholder:text-brand-muted border border-brand-border focus:border-brand-green focus:bg-brand-surface text-sm transition-colors focus:outline-none"
              />
            </form>
          ) : null}

          <nav
            aria-label="Primary navigation"
            className={`${pathname === '/' ? 'flex' : 'hidden xl:flex'} items-center gap-5 shrink-0`}
          >
            <Link
              to="/shop"
              ariaCurrent={pathname === '/shop' ? 'page' : undefined}
              className={`text-sm whitespace-nowrap shrink-0 transition-colors hover:text-brand-ink hover:underline ${
                pathname === '/shop' ? 'text-brand-green font-semibold' : 'text-brand-muted font-medium'
              }`}
            >
              Browse
            </Link>
            <Link
              to="/offers"
              ariaLabel={`Offers (${totalOfferAlerts} updates)`}
              ariaCurrent={pathname === '/offers' ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 text-sm whitespace-nowrap shrink-0 transition-colors hover:text-brand-ink hover:underline ${
                pathname === '/offers' ? 'text-brand-green font-semibold' : 'text-brand-muted font-medium'
              }`}
            >
              <span>Offers</span>
              {totalOfferAlerts > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-md bg-brand-yellow text-[#16151C] text-[11px] font-mono font-bold inline-flex items-center justify-center tabular-nums">
                  {totalOfferAlerts}
                </span>
              )}
            </Link>
            <Link
              to="/orders"
              ariaLabel={`My Orders (${orders.length})`}
              ariaCurrent={pathname === '/orders' ? 'page' : undefined}
              className={`text-sm whitespace-nowrap shrink-0 transition-colors hover:text-brand-ink hover:underline ${
                pathname === '/orders' ? 'text-brand-green font-semibold' : 'text-brand-muted font-medium'
              }`}
            >
              Orders
            </Link>
            {pathname === '/' && (
              <Link
                to="/seller/dashboard"
                className="text-sm whitespace-nowrap shrink-0 text-brand-muted font-medium transition-colors hover:text-brand-ink hover:underline"
              >
                Seller Hub
              </Link>
            )}
          </nav>
        </div>

        {/* User Actions + Single Primary Desktop CTA (Mobile uses bottom nav for Sell) */}
        <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (pathname === '/') {
                const input = document.getElementById('hero-search-input');
                if (input) {
                  input.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  window.setTimeout(() => input.focus(), 160);
                }
              } else {
                navigate('/shop');
              }
            }}
            aria-label="Search listings"
            title="Search listings"
            className={`${pathname === '/' ? 'inline-flex' : 'inline-flex md:hidden'} w-9 h-9 sm:w-10 sm:h-10 rounded-xl items-center justify-center text-brand-muted hover:text-brand-ink hover:bg-brand-cream transition-colors cursor-pointer`}
          >
            <Search className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="hidden sm:inline-flex w-9 h-9 sm:w-10 sm:h-10 rounded-xl items-center justify-center text-brand-muted hover:text-[#D97706] dark:hover:text-[#FACC15] hover:bg-[#FEF9C3]/70 dark:hover:bg-[#3A2D0B] transition-colors cursor-pointer"
          >
            {isDark ? (
              <Sun className="w-[18px] h-[18px]" aria-hidden="true" />
            ) : (
              <Moon className="w-[18px] h-[18px]" aria-hidden="true" />
            )}
          </button>

          <NotificationBellDropdown />

          <Link
            to="/messages"
            ariaLabel={`Messages (${unreadMessagesCount} unread)`}
            ariaCurrent={pathname === '/messages' ? 'page' : undefined}
            className={`hidden sm:inline-flex relative w-10 h-10 rounded-xl items-center justify-center transition-colors ${
              pathname === '/messages'
                ? 'text-[#0284C7] dark:text-[#38BDF8] bg-[#E0F2FE] dark:bg-[#0E2F47]'
                : 'text-brand-muted hover:text-[#0284C7] dark:hover:text-[#38BDF8] hover:bg-[#E0F2FE]/60 dark:hover:bg-[#0E2F47]/70'
            }`}
          >
            <MessageSquare className="w-[18px] h-[18px]" aria-hidden="true" />
            {unreadMessagesCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#0284C7] text-white text-[9.5px] font-mono font-bold flex items-center justify-center tabular-nums leading-none">
                {unreadMessagesCount}
              </span>
            )}
          </Link>

          <Link
            to="/wishlist"
            ariaLabel={`Wishlist (${wishlist.length})`}
            ariaCurrent={pathname === '/wishlist' ? 'page' : undefined}
            className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl inline-flex items-center justify-center transition-colors ${
              pathname === '/wishlist'
                ? 'text-[#E11D48] dark:text-[#FB7185] bg-[#FFE4E6] dark:bg-[#3F1624]'
                : 'text-brand-ink sm:text-brand-muted hover:text-[#E11D48] dark:hover:text-[#FB7185] hover:bg-[#FFE4E6]/60 dark:hover:bg-[#3F1624]/70'
            }`}
          >
            <Heart className="w-[19px] h-[19px] sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
            {wishlist.length > 0 && (
              <span className="hidden sm:flex absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E11D48] text-white text-[10px] font-mono font-bold items-center justify-center tabular-nums leading-none">
                {wishlist.length}
              </span>
            )}
          </Link>

          <Link
            to="/cart"
            ariaLabel={`Cart (${cartCount})`}
            ariaCurrent={pathname === '/cart' ? 'page' : undefined}
            className={`${cartCount > 0 ? 'inline-flex' : 'hidden sm:inline-flex'} relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl items-center justify-center transition-colors ${
              pathname === '/cart'
                ? 'text-[#6D28D9] dark:text-[#A78BFA] bg-[#EDE9FE] dark:bg-[#2B1B4E]'
                : 'text-brand-ink sm:text-brand-muted hover:text-[#6D28D9] dark:hover:text-[#A78BFA] hover:bg-[#EDE9FE]/60 dark:hover:bg-[#2B1B4E]/70'
            }`}
          >
            <ShoppingBag className="w-[18px] h-[18px]" aria-hidden="true" />
            {cartCount > 0 && (
              <span className="absolute top-0.5 right-0.5 sm:top-1 sm:right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#6D28D9] text-white text-[9.5px] font-mono font-bold flex items-center justify-center tabular-nums leading-none">
                {cartCount}
              </span>
            )}
          </Link>

          {/* Compact Mobile Profile / Sign-in Access */}
          <Link
            to={firebaseUser ? '/profile' : '/login'}
            ariaLabel={firebaseUser ? 'Account profile' : 'Sign in'}
            ariaCurrent={pathname === '/profile' || pathname === '/login' ? 'page' : undefined}
            className="md:hidden w-9 h-9 rounded-full inline-flex items-center justify-center transition-colors"
          >
            {firebaseUser && profile?.avatar_url && !avatarFailed ? (
              <img
                src={profile.avatar_url}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-7.5 h-7.5 rounded-full object-cover border border-brand-border"
              />
            ) : (
              <span
                className={`w-7.5 h-7.5 rounded-full inline-flex items-center justify-center transition-colors ${
                  firebaseUser
                    ? 'bg-brand-green-soft text-brand-green'
                    : 'bg-[#ECEAE5] dark:bg-[#2D2A3D] text-brand-ink'
                }`}
              >
                <User className="w-4 h-4" aria-hidden="true" />
              </span>
            )}
          </Link>

          <div className="hidden md:flex items-center pl-1 pr-1.5 shrink-0">
            {firebaseUser ? (
              <Link
                to="/profile"
                ariaCurrent={pathname === '/profile' ? 'page' : undefined}
                className={`h-10 px-2.5 rounded-xl inline-flex items-center gap-2 text-sm font-medium transition-colors hover:bg-brand-cream whitespace-nowrap shrink-0 ${
                  pathname === '/profile' ? 'text-brand-green bg-brand-green-soft' : 'text-brand-ink'
                }`}
              >
                {profile?.avatar_url && !avatarFailed ? (
                  <img
                    src={profile.avatar_url}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-6 h-6 rounded-full object-cover border border-brand-border shrink-0"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-brand-green-soft text-brand-green inline-flex items-center justify-center shrink-0">
                    <User className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                )}
                <span className="max-w-[92px] truncate">
                  {firebaseUser.displayName?.split(' ')[0] || firebaseUser.email?.split('@')[0] || 'Account'}
                </span>
              </Link>
            ) : (
              <Link
                to="/login"
                ariaCurrent={pathname === '/login' ? 'page' : undefined}
                className="h-10 px-3 rounded-xl inline-flex items-center text-sm font-semibold text-brand-ink hover:bg-brand-cream transition-colors whitespace-nowrap shrink-0"
              >
                Sign in
              </Link>
            )}
          </div>

          <Link
            to="/seller/add"
            ariaCurrent={pathname === '/seller/add' ? 'page' : undefined}
            className="hidden md:inline-flex min-h-[40px] px-4 py-2 rounded-xl bg-brand-green hover:bg-[#086441] dark:hover:bg-[#10B981] text-white dark:text-[#071D15] font-bold text-sm items-center justify-center gap-1.5 transition-all duration-150 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
            <span>Sell</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
