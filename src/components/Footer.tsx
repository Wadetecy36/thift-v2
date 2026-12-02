import {
  Accessibility,
  Cookie,
  FileText,
  LifeBuoy,
  MapPin,
  Play,
  RotateCcw,
  ShoppingBag,
  Wallet,
} from 'lucide-react';
import { GHANA_LOCATIONS } from '../data/mockData';
import { useAccessibility } from '../context/AccessibilityContext';
import { useConsent } from '../context/ConsentContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { Link } from '../lib/router';
import { BrandLogo } from './BrandLogo';
import { AndroidApkDownloadLink, PWAInstallButton } from './PWAInstallButton';

export function Footer() {
  const { resetDemoData } = useMarketplace();
  const { openAccessibilityModal } = useAccessibility();
  const { openPreferences } = useConsent();

  return (
    <footer className="bg-brand-surface border-t border-brand-border mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-6">
          {/* Brand Summary */}
          <div className="lg:col-span-3 space-y-4">
            <Link to="/" ariaLabel="THRIFTED Home" className="inline-flex items-center">
              <BrandLogo size="sm" tone="dark" />
            </Link>
            <p className="type-support text-brand-muted leading-relaxed">
              Ghana’s peer-to-peer marketplace for affordable pre-owned clothing, shoes, bags, and accessories across Accra, Kumasi, Takoradi, and beyond.
            </p>
            <div className="rounded-xl bg-brand-cream border border-brand-border p-3 space-y-1.5 text-xs text-brand-muted">
              <div className="flex items-center gap-2 font-semibold text-brand-ink">
                <Wallet className="w-3.5 h-3.5 text-brand-green shrink-0" aria-hidden="true" />
                <span>Simulated MoMo Checkout (GH₵)</span>
              </div>
              <p className="leading-snug">
                MTN MoMo · Telecel Cash · AT Money. Local browser prototype storage only.
              </p>
            </div>
          </div>

          {/* Marketplace */}
          <div className="lg:col-span-2">
            <h3 className="font-display font-semibold text-sm text-brand-ink mb-3.5 flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 text-brand-green shrink-0" aria-hidden="true" />
              <span>Marketplace</span>
            </h3>
            <ul className="space-y-2 text-sm text-brand-muted">
              <li>
                <Link to="/" className="hover:text-brand-green transition-colors">
                  Browse Listings
                </Link>
              </li>
              <li>
                <Link to="/shop" className="hover:text-brand-green transition-colors">
                  Shop All Categories
                </Link>
              </li>
              <li>
                <Link to="/sell" className="hover:text-brand-green transition-colors">
                  Sell on THRIFTED
                </Link>
              </li>
              <li>
                <Link to="/seller/dashboard" className="hover:text-brand-green transition-colors">
                  Seller Dashboard
                </Link>
              </li>
              <li>
                <Link to="/seller/add" className="hover:text-brand-green transition-colors">
                  List a New Item
                </Link>
              </li>
              <li>
                <Link to="/offers" className="hover:text-brand-green transition-colors">
                  My Offers
                </Link>
              </li>
              <li>
                <Link to="/messages" className="hover:text-brand-green transition-colors">
                  Messages
                </Link>
              </li>
              <li>
                <Link to="/orders" className="hover:text-brand-green transition-colors">
                  My Orders
                </Link>
              </li>
              <li>
                <Link to="/wishlist" className="hover:text-brand-green transition-colors">
                  Saved Wishlist
                </Link>
              </li>
              <li>
                <Link to="/cart" className="hover:text-brand-green transition-colors">
                  Shopping Cart
                </Link>
              </li>
            </ul>
          </div>

          {/* Support */}
          <div className="lg:col-span-2">
            <h3 className="font-display font-semibold text-sm text-brand-ink mb-3.5 flex items-center gap-1.5">
              <LifeBuoy className="w-3.5 h-3.5 text-brand-green shrink-0" aria-hidden="true" />
              <span>Support</span>
            </h3>
            <ul className="space-y-2 text-sm text-brand-muted">
              <li>
                <Link to="/help" className="hover:text-brand-green transition-colors">
                  Help Centre &amp; FAQs
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-brand-green transition-colors">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-brand-green transition-colors">
                  About THRIFTED
                </Link>
              </li>
              <li>
                <Link to="/dispute-resolution" className="hover:text-brand-green transition-colors">
                  Dispute Resolution
                </Link>
              </li>
              <li>
                <Link to="/profile" className="hover:text-brand-green transition-colors">
                  Profile &amp; Privacy Controls
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-brand-green transition-colors">
                  Sign In
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-brand-green transition-colors">
                  Register
                </Link>
              </li>
            </ul>
          </div>

          {/* Policies */}
          <div className="lg:col-span-2">
            <h3 className="font-display font-semibold text-sm text-brand-ink mb-3.5 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-brand-green shrink-0" aria-hidden="true" />
              <span>Policies</span>
            </h3>
            <ul className="space-y-2 text-sm text-brand-muted">
              <li>
                <Link to="/terms" className="hover:text-brand-green transition-colors">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-brand-green transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/cookies" className="hover:text-brand-green transition-colors">
                  Cookie Policy
                </Link>
              </li>
              <li>
                <Link to="/buyer-policy" className="hover:text-brand-green transition-colors">
                  Buyer Policy
                </Link>
              </li>
              <li>
                <Link to="/seller-policy" className="hover:text-brand-green transition-colors">
                  Seller Policy
                </Link>
              </li>
              <li>
                <Link to="/returns" className="hover:text-brand-green transition-colors">
                  Returns &amp; Refunds
                </Link>
              </li>
              <li>
                <Link to="/prohibited-items" className="hover:text-brand-green transition-colors">
                  Prohibited Items
                </Link>
              </li>
              <li>
                <Link to="/community-guidelines" className="hover:text-brand-green transition-colors">
                  Community Guidelines
                </Link>
              </li>
            </ul>
          </div>

          {/* Ghana Locations & Controls */}
          <div className="lg:col-span-3 space-y-4">
            <div>
              <h3 className="font-display font-semibold text-sm text-brand-ink mb-3.5 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-brand-green shrink-0" aria-hidden="true" />
                <span>Popular Locations</span>
              </h3>
              <ul className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm text-brand-muted">
                {GHANA_LOCATIONS.map((loc) => (
                  <li key={loc}>
                    <Link
                      to={`/?location=${encodeURIComponent(loc)}`}
                      className="group inline-flex items-center gap-1.5 hover:text-brand-green transition-colors"
                    >
                      <MapPin className="w-3 h-3 text-brand-green/60 group-hover:text-brand-green shrink-0 transition-colors" aria-hidden="true" />
                      <span className="truncate">{loc}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-3 border-t border-brand-border flex flex-wrap gap-2">
              <AndroidApkDownloadLink />
              <PWAInstallButton />
              <button
                type="button"
                onClick={openPreferences}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-brand-border text-xs font-semibold text-brand-ink hover:bg-brand-cream transition-colors cursor-pointer"
              >
                <Cookie className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
                Cookie Settings
              </button>
              <button
                type="button"
                onClick={openAccessibilityModal}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-brand-border text-xs font-semibold text-brand-ink hover:bg-brand-cream transition-colors cursor-pointer"
              >
                <Accessibility className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
                Accessibility
              </button>
              <button
                type="button"
                onClick={resetDemoData}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-brand-border text-xs font-medium text-brand-ink hover:bg-brand-cream transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-brand-muted" aria-hidden="true" />
                Reset Demo Data
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('thrifted:replay-intro'))}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-brand-border text-xs font-medium text-brand-ink hover:bg-brand-cream transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-brand-green" aria-hidden="true" />
                Replay Intro
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Legal & Prototype Disclosure Strip */}
        <div className="mt-10 pt-6 border-t border-brand-border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-brand-muted">
          <p>
            © {new Date().getFullYear()} THRIFTED Ghana. Interactive marketplace prototype — data and payments are simulated locally in your browser.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/terms" className="hover:text-brand-green transition-colors">
              Terms
            </Link>
            <Link to="/privacy" className="hover:text-brand-green transition-colors">
              Privacy
            </Link>
            <Link to="/cookies" className="hover:text-brand-green transition-colors">
              Cookies
            </Link>
            <Link to="/help" className="hover:text-brand-green transition-colors">
              Help Centre
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
