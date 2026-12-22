import { useCallback, useEffect, useState } from 'react';
import { Check, CheckCircle2, Copy, Globe, Info, X } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AccessibilityModal } from './components/AccessibilityModal';
import { CookieConsentBanner } from './components/CookieConsentBanner';
import { CookiePreferencesModal } from './components/CookiePreferencesModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { LoadingScreen } from './components/LoadingScreen';
import { MobileBottomNav } from './components/MobileBottomNav';
import { NotificationToastStack } from './components/NotificationToastStack';
import { OfferModal } from './components/OfferModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAUpdateBanner } from './components/PWAUpdateBanner';
import { RealtimeDiagnosticsBadge } from './components/RealtimeDiagnosticsBadge';
import { AccessibilityProvider, useAccessibility } from './context/AccessibilityContext';
import { ConsentProvider } from './context/ConsentContext';
import { FirebaseAuthProvider } from './context/FirebaseAuthContext';
import { MarketplaceProvider, useMarketplace } from './context/MarketplaceContext';
import { MessagingProvider } from './context/MessagingContext';
import { ThemeProvider } from './context/ThemeContext';
import { preloadMarketplaceImages } from './data/mockData';
import { POLICY_DOCUMENTS, PolicySlug } from './data/policiesContent';
import { RouterProvider, useRouter } from './lib/router';
import { safeDecodeRouteParam } from './lib/safety';
import { AddProductPage } from './pages/AddProductPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AuthPage } from './pages/AuthPages';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { HomePage } from './pages/HomePage';
import { AboutPage, ContactPage } from './pages/InfoPages';
import { MessagesPage } from './pages/MessagesPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { OffersPage } from './pages/OffersPage';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage';
import { OrdersPage } from './pages/OrdersPage';
import { HelpCentrePage, PolicyPage } from './pages/PolicyPages';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ProfilePage } from './pages/ProfilePage';
import { SellLandingPage } from './pages/SellLandingPage';
import { SellerDashboardPage } from './pages/SellerDashboardPage';
import { SellerProfilePage } from './pages/SellerProfilePage';
import { ShopPage } from './pages/ShopPage';
import { WishlistPage } from './pages/WishlistPage';

function getRouteLabel(pathname: string): string {
  if (pathname === '/' || pathname === '') return 'Home — THRIFTED Ghana';
  if (pathname === '/shop') return 'Shop All Listings — THRIFTED Ghana';
  if (pathname.startsWith('/product/')) return 'Listing Details — THRIFTED Ghana';
  if (pathname.startsWith('/seller-profile/')) return 'Seller Shop Profile — THRIFTED Ghana';
  if (pathname === '/offers') return 'My Offers & Negotiations — THRIFTED Ghana';
  if (pathname === '/notifications') return 'Notifications — THRIFTED Ghana';
  if (pathname === '/messages') return 'Messages — THRIFTED Ghana';
  if (pathname === '/orders') return 'My Orders — THRIFTED Ghana';
  if (pathname === '/cart') return 'Shopping Cart — THRIFTED Ghana';
  if (pathname === '/checkout') return 'Checkout — THRIFTED Ghana';
  if (pathname.startsWith('/order-confirmation/')) return 'Order Confirmation — THRIFTED Ghana';
  if (pathname === '/wishlist') return 'Saved Wishlist — THRIFTED Ghana';
  if (pathname === '/sell') return 'Sell on THRIFTED — THRIFTED Ghana';
  if (pathname === '/seller/dashboard' || pathname === '/seller/products') {
    return 'Seller Dashboard — THRIFTED Ghana';
  }
  if (pathname === '/seller/add') return 'List a New Item — THRIFTED Ghana';
  if (pathname.startsWith('/seller/edit/')) return 'Edit Listing — THRIFTED Ghana';
  if (pathname === '/login') return 'Sign In — THRIFTED Ghana';
  if (pathname === '/register') return 'Create Account — THRIFTED Ghana';
  if (pathname === '/profile') return 'Profile & Settings — THRIFTED Ghana';
  if (pathname === '/admin') return 'Master Admin Dashboard — THRIFTED Ghana';
  if (pathname === '/about') return 'About THRIFTED — THRIFTED Ghana';
  if (pathname === '/contact') return 'Contact & Support — THRIFTED Ghana';
  if (pathname === '/help') return 'Help Centre & FAQs — THRIFTED Ghana';
  const slug = pathname.replace(/^\//, '') as PolicySlug;
  if (slug in POLICY_DOCUMENTS) {
    return `${POLICY_DOCUMENTS[slug].title} — THRIFTED Ghana`;
  }
  return 'Page Not Found — THRIFTED Ghana';
}

function ToastBanner() {
  const { toast, dismissToast } = useMarketplace();
  const isError = toast?.tone === 'error';

  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          role={isError ? 'alert' : 'status'}
          aria-live={isError ? 'assertive' : 'polite'}
          initial={{ opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] md:bottom-4 left-4 right-4 sm:left-auto sm:max-w-sm z-50 bg-[#16151C] dark:bg-[#232634] text-[#F5F4F9] border border-white/10 pl-4 pr-2 py-2 rounded-xl shadow-lg flex items-center gap-3 text-sm"
        >
          {isError ? (
            <Info className="w-4 h-4 text-brand-orange shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-brand-yellow shrink-0" aria-hidden="true" />
          )}
          <span className="flex-1 leading-snug">{toast.text}</span>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function PreviewOriginBanner() {
  const [dismissed, setDismissed] = useState(false);
  const [copiedField, setCopiedField] = useState<'hostname' | 'origin' | null>(null);
  const [locationInfo, setLocationInfo] = useState<{ hostname: string; origin: string }>(() => ({
    hostname: typeof window !== 'undefined' ? window.location.hostname : '',
    origin: typeof window !== 'undefined' ? window.location.origin : '',
  }));

  useEffect(() => {
    setLocationInfo({
      hostname: window.location.hostname,
      origin: window.location.origin,
    });
  }, []);

  if (dismissed) return null;

  const copyValue = async (field: 'hostname' | 'origin', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1500);
    } catch {
      // Clipboard may be restricted in some preview frames
    }
  };

  return (
    <aside
      aria-label="Temporary preview origin details"
      className="bg-[#16151C] dark:bg-[#0B1220] text-[#F5F4F9] border-b border-white/15 px-3 py-2.5 text-xs sm:text-sm"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-semibold text-brand-yellow shrink-0">
            <Globe className="w-4 h-4" aria-hidden="true" />
            Preview Location:
          </span>
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-white/75 shrink-0">window.location.hostname:</span>
            <code className="font-mono bg-white/10 px-2 py-0.5 rounded text-emerald-300 break-all select-all">
              {locationInfo.hostname || '(unavailable)'}
            </code>
            <button
              type="button"
              onClick={() => void copyValue('hostname', locationInfo.hostname)}
              aria-label="Copy hostname"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white/90 cursor-pointer shrink-0"
            >
              {copiedField === 'hostname' ? (
                <Check className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-white/75 shrink-0">window.location.origin:</span>
            <code className="font-mono bg-white/10 px-2 py-0.5 rounded text-sky-300 break-all select-all">
              {locationInfo.origin || '(unavailable)'}
            </code>
            <button
              type="button"
              onClick={() => void copyValue('origin', locationInfo.origin)}
              aria-label="Copy origin"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white/90 cursor-pointer shrink-0"
            >
              {copiedField === 'origin' ? (
                <Check className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss preview location banner"
          className="p-1 rounded hover:bg-white/10 text-white/75 hover:text-white cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}

function AppRoutes() {
  const { pathname } = useRouter();
  const { openAccessibilityModal } = useAccessibility();
  const [showSplash, setShowSplash] = useState(true);
  const [routeAnnouncement, setRouteAnnouncement] = useState('');

  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
  }, []);

  useEffect(() => {
    preloadMarketplaceImages();
  }, []);

  useEffect(() => {
    const title = getRouteLabel(pathname);
    document.title = title;
    setRouteAnnouncement(`Navigated to ${title.replace(' — THRIFTED Ghana', '')}`);
  }, [pathname]);

  useEffect(() => {
    const handleReplay = () => setShowSplash(true);
    window.addEventListener('thrifted:replay-intro', handleReplay);
    return () => window.removeEventListener('thrifted:replay-intro', handleReplay);
  }, []);

  const renderPage = () => {
    if (pathname === '/' || pathname === '') return <HomePage />;
    if (pathname === '/shop') return <ShopPage />;
    if (pathname.startsWith('/product/')) {
      const id = safeDecodeRouteParam(pathname.replace('/product/', ''));
      return <ProductDetailPage productId={id} />;
    }
    if (pathname.startsWith('/seller-profile/')) {
      const sellerId = safeDecodeRouteParam(pathname.replace('/seller-profile/', ''));
      return <SellerProfilePage sellerId={sellerId} />;
    }
    if (pathname === '/offers') return <OffersPage />;
    if (pathname === '/notifications') return <NotificationsPage />;
    if (pathname === '/messages') return <MessagesPage />;
    if (pathname === '/orders') return <OrdersPage />;
    if (pathname === '/cart') return <CartPage />;
    if (pathname === '/checkout') return <CheckoutPage />;
    if (pathname.startsWith('/order-confirmation/')) {
      const ref = safeDecodeRouteParam(pathname.replace('/order-confirmation/', ''));
      return <OrderConfirmationPage reference={ref} />;
    }
    if (pathname === '/wishlist') return <WishlistPage />;
    if (pathname === '/sell') return <SellLandingPage />;
    if (pathname === '/seller/dashboard' || pathname === '/seller/products') {
      return <SellerDashboardPage />;
    }
    if (pathname === '/seller/add') return <AddProductPage />;
    if (pathname.startsWith('/seller/edit/')) {
      const id = safeDecodeRouteParam(pathname.replace('/seller/edit/', ''));
      return <AddProductPage editingProductId={id} />;
    }
    if (pathname === '/login') return <AuthPage mode="login" />;
    if (pathname === '/register') return <AuthPage mode="register" />;
    if (pathname === '/profile') return <ProfilePage />;
    if (pathname === '/admin') return <AdminDashboardPage />;
    if (pathname === '/about') return <AboutPage />;
    if (pathname === '/contact') return <ContactPage />;
    if (pathname === '/help') return <HelpCentrePage />;
    const policySlug = pathname.replace(/^\//, '') as PolicySlug;
    if (policySlug in POLICY_DOCUMENTS) {
      return <PolicyPage slug={policySlug} />;
    }

    return <NotFoundPage />;
  };

  const skipToMain = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const el = document.getElementById('main-content');
    if (el) {
      el.focus();
      el.scrollIntoView();
    }
  };

  return (
    <>
      <LoadingScreen visible={showSplash} onComplete={handleSplashComplete} />
      <div className="min-h-screen flex flex-col bg-brand-cream text-brand-ink transition-colors duration-200 pb-[calc(3.75rem+env(safe-area-inset-bottom))] md:pb-0">
        {/* Skip Links for Keyboard & Screen Reader Users */}
        <div className="sr-only focus-within:not-sr-only focus-within:fixed focus-within:top-2 focus-within:left-2 focus-within:z-[60] focus-within:flex focus-within:flex-wrap focus-within:gap-2">
          <a
            href="#main-content"
            onClick={skipToMain}
            className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-lg bg-[#16151C] dark:bg-[#232634] text-[#F5F4F9] border border-white/15 text-sm font-bold shadow-lg"
          >
            Skip to main content
          </a>
          <button
            type="button"
            onClick={openAccessibilityModal}
            className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-lg bg-brand-green text-white text-sm font-bold shadow-lg cursor-pointer"
          >
            Accessibility options
          </button>
        </div>

        <div role="status" aria-live="polite" className="sr-only">
          {routeAnnouncement}
        </div>

        <PreviewOriginBanner />

        {pathname === '/admin' ? (
          <AdminDashboardPage />
        ) : (
          <>
            <Header />
            <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
              <AnimatePresence mode="wait">
                <motion.div
                  key={pathname || '/'}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                >
                  {renderPage()}
                </motion.div>
              </AnimatePresence>
            </main>
            <Footer />
            <MobileBottomNav />
          </>
        )}
        <OfferModal />
        <AccessibilityModal />
        <CookiePreferencesModal />
        <CookieConsentBanner />
        <OfflineIndicator />
        <PWAUpdateBanner />
        <NotificationToastStack />
        <ToastBanner />
        <RealtimeDiagnosticsBadge />
      </div>
    </>
  );
}

function AppShell() {
  const { preferences } = useAccessibility();

  return (
    <MotionConfig reducedMotion={preferences.reduceMotion ? 'always' : 'user'}>
      <FirebaseAuthProvider>
        <RouterProvider>
          <ConsentProvider>
            <MarketplaceProvider>
              <MessagingProvider>
                <AppRoutes />
              </MessagingProvider>
            </MarketplaceProvider>
          </ConsentProvider>
        </RouterProvider>
      </FirebaseAuthProvider>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AccessibilityProvider>
          <AppShell />
        </AccessibilityProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
