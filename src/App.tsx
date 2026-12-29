import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Info, X } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { CookieConsentBanner } from './components/CookieConsentBanner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { MobileBottomNav } from './components/MobileBottomNav';
import { NotificationToastStack } from './components/NotificationToastStack';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAUpdateBanner } from './components/PWAUpdateBanner';
import { RealtimeDiagnosticsBadge } from './components/RealtimeDiagnosticsBadge';
import { AccessibilityProvider, useAccessibility } from './context/AccessibilityContext';
import { ConsentProvider, useConsent } from './context/ConsentContext';
import { FirebaseAuthProvider } from './context/FirebaseAuthContext';
import { MarketplaceProvider as LegacyMarketplaceProvider, useMarketplace } from './context/MarketplaceContext';
import { MessagingProvider } from './context/MessagingContext';
import { ThemeProvider } from './context/ThemeContext';
import { PHOTO_ASSETS } from './data/mockData';
import { preloadImages } from './lib/imageCache';
import { POLICY_DOCUMENTS, PolicySlug } from './data/policiesContent';

const LoadingScreen = lazy(() =>
  import('./components/LoadingScreen').then((module) => ({
    default: module.LoadingScreen,
  }))
);
const OfferModal = lazy(() =>
  import('./components/OfferModal').then((module) => ({
    default: module.OfferModal,
  }))
);
const AccessibilityModal = lazy(() =>
  import('./components/AccessibilityModal').then((module) => ({
    default: module.AccessibilityModal,
  }))
);
const CookiePreferencesModal = lazy(() =>
  import('./components/CookiePreferencesModal').then((module) => ({
    default: module.CookiePreferencesModal,
  }))
);
import { RouterProvider, useRouter } from './lib/router';
import { safeDecodeRouteParam } from './lib/safety';
import { HomePage } from './pages/HomePage';
import { ShopPage } from './pages/ShopPage';
import { MarketplaceProvider as V0MarketplaceProvider } from './v0/components/providers/marketplace-provider';
import { ToastProvider as V0ToastProvider } from './v0/components/providers/toast-provider';
import { V0Route, isV0Route } from './v0/routes';

const AddProductPage = lazy(() =>
  import('./pages/AddProductPage').then((m) => ({ default: m.AddProductPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const AuthPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.AuthPage }))
);
const CartPage = lazy(() =>
  import('./pages/CartPage').then((m) => ({ default: m.CartPage }))
);
const CheckoutPage = lazy(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const AboutPage = lazy(() =>
  import('./pages/InfoPages').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('./pages/InfoPages').then((m) => ({ default: m.ContactPage }))
);
const MessagesPage = lazy(() =>
  import('./pages/MessagesPage').then((m) => ({ default: m.MessagesPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const OffersPage = lazy(() =>
  import('./pages/OffersPage').then((m) => ({ default: m.OffersPage }))
);
const OrderConfirmationPage = lazy(() =>
  import('./pages/OrderConfirmationPage').then((m) => ({ default: m.OrderConfirmationPage }))
);
const OrdersPage = lazy(() =>
  import('./pages/OrdersPage').then((m) => ({ default: m.OrdersPage }))
);
const HelpCentrePage = lazy(() =>
  import('./pages/PolicyPages').then((m) => ({ default: m.HelpCentrePage }))
);
const PolicyPage = lazy(() =>
  import('./pages/PolicyPages').then((m) => ({ default: m.PolicyPage }))
);
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const SellLandingPage = lazy(() =>
  import('./pages/SellLandingPage').then((m) => ({ default: m.SellLandingPage }))
);
const SellerDashboardPage = lazy(() =>
  import('./pages/SellerDashboardPage').then((m) => ({ default: m.SellerDashboardPage }))
);
const SellerProfilePage = lazy(() =>
  import('./pages/SellerProfilePage').then((m) => ({ default: m.SellerProfilePage }))
);
const WishlistPage = lazy(() =>
  import('./pages/WishlistPage').then((m) => ({ default: m.WishlistPage }))
);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page"
      className="min-h-[50vh] flex items-center justify-center px-4 py-16 text-brand-muted"
    >
      <div className="flex flex-col items-center gap-3">
        <span
          aria-hidden="true"
          className="h-7 w-7 rounded-full border-2 border-brand-border border-t-brand-green animate-spin"
        />
        <span className="text-sm font-medium">Loading…</span>
      </div>
    </div>
  );
}

function getRouteLabel(pathname: string): string {
  if (pathname === '/' || pathname === '') return 'Home — THRIFTED Ghana';
  if (pathname === '/shop') return 'Shop All Listings — THRIFTED Ghana';
  if (pathname.startsWith('/product/')) return 'Listing Details — THRIFTED Ghana';
  if (pathname === '/saved') return 'Saved Pieces — THRIFTED Ghana';
  if (pathname === '/help') return 'Help, Delivery & Returns — THRIFTED Ghana';
  if (pathname === '/sign-in' || pathname === '/login') return 'Sign In — THRIFTED Ghana';
  if (pathname === '/forgot-password') return 'Reset Password — THRIFTED Ghana';
  if (pathname.startsWith('/checkout/success/')) return 'Order Received — THRIFTED Ghana';
  if (pathname === '/account' || pathname.startsWith('/account/')) return 'My Account — THRIFTED Ghana';
  if (pathname === '/owner' || pathname.startsWith('/owner/')) return 'Store Owner Dashboard — THRIFTED Ghana';
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return 'Super Admin Dashboard — THRIFTED Ghana';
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

const INTRO_SEEN_KEY = 'thrifted_intro_seen_v1';

function shouldShowInitialSplash(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.sessionStorage.getItem(INTRO_SEEN_KEY) === '1') {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function AppRoutes() {
  const { pathname } = useRouter();
  const { openAccessibilityModal, isModalOpen: isAccessibilityModalOpen } = useAccessibility();
  const { preferencesOpen } = useConsent();
  const { catalogSource, offerModalProductId } = useMarketplace();
  const [showSplash, setShowSplash] = useState(shouldShowInitialSplash);
  const [splashRequested, setSplashRequested] = useState(shouldShowInitialSplash);
  const [offerModalMounted, setOfferModalMounted] = useState(false);
  const [accessibilityModalMounted, setAccessibilityModalMounted] = useState(false);
  const [cookieModalMounted, setCookieModalMounted] = useState(false);
  const [routeAnnouncement, setRouteAnnouncement] = useState('');

  useEffect(() => {
    if (offerModalProductId) setOfferModalMounted(true);
  }, [offerModalProductId]);
  useEffect(() => {
    if (isAccessibilityModalOpen) setAccessibilityModalMounted(true);
  }, [isAccessibilityModalOpen]);
  useEffect(() => {
    if (preferencesOpen) setCookieModalMounted(true);
  }, [preferencesOpen]);

  const handleSplashComplete = useCallback(() => {
    try {
      window.sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      // Ignore storage access errors in restricted browsing modes.
    }
    setShowSplash(false);
  }, []);

  useEffect(() => {
    if (catalogSource !== 'local') return;
    // Only preload the top two essential demo images when running offline/local mode
    preloadImages([PHOTO_ASSETS.denimJacket, PHOTO_ASSETS.sneakersRetro]);
  }, [catalogSource]);

  useEffect(() => {
    const title = getRouteLabel(pathname);
    document.title = title;
    setRouteAnnouncement(`Navigated to ${title.replace(' — THRIFTED Ghana', '')}`);
  }, [pathname]);

  useEffect(() => {
    const handleReplay = () => {
      setSplashRequested(true);
      setShowSplash(true);
    };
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

  const hasStickyPageBar = pathname.startsWith('/product/') || pathname === '/checkout';
  const v0Route = isV0Route(pathname);

  return (
    <>
      {splashRequested && (
        <Suspense fallback={null}>
          <LoadingScreen visible={showSplash} onComplete={handleSplashComplete} />
        </Suspense>
      )}
      {v0Route ? (
        <div key={pathname || '/'}>
          <V0Route pathname={pathname} />
        </div>
      ) : (
        <div
          className={`min-h-screen flex flex-col bg-brand-cream text-brand-ink transition-colors duration-200 ${
            hasStickyPageBar
              ? 'pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-0'
              : 'pb-[calc(3.75rem+env(safe-area-inset-bottom))] md:pb-0'
          }`}
        >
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

          {pathname === '/admin' ? (
            <Suspense fallback={<RouteLoadingFallback />}>
              <AdminDashboardPage />
            </Suspense>
          ) : (
            <>
              <Header />
              <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
                <div key={pathname || '/'}>
                  <Suspense fallback={<RouteLoadingFallback />}>
                    {renderPage()}
                  </Suspense>
                </div>
              </main>
              <Footer />
              {!hasStickyPageBar && <MobileBottomNav />}
            </>
          )}
        </div>
      )}
      {offerModalMounted && (
        <Suspense fallback={null}>
          <OfferModal />
        </Suspense>
      )}
      {accessibilityModalMounted && (
        <Suspense fallback={null}>
          <AccessibilityModal />
        </Suspense>
      )}
      {cookieModalMounted && (
        <Suspense fallback={null}>
          <CookiePreferencesModal />
        </Suspense>
      )}
      <CookieConsentBanner />
      <OfflineIndicator />
      <PWAUpdateBanner />
      <NotificationToastStack />
      <ToastBanner />
      <RealtimeDiagnosticsBadge />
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
            <LegacyMarketplaceProvider>
              <MessagingProvider>
                <V0MarketplaceProvider>
                  <V0ToastProvider>
                    <AppRoutes />
                  </V0ToastProvider>
                </V0MarketplaceProvider>
              </MessagingProvider>
            </LegacyMarketplaceProvider>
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
