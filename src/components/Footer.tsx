import { GHANA_LOCATIONS } from '../data/mockData';
import { Link } from '../lib/router';
import { BrandLogo } from './BrandLogo';

export function Footer() {
  return (
    <footer className="bg-[#220B4D] dark:bg-[#0B0814] text-white border-t border-white/10 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-14">
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-8">
          {/* Brand Summary */}
          <div className="col-span-2 lg:col-span-4 space-y-4 max-w-sm">
            <Link to="/" ariaLabel="THRIFTED Home" className="inline-flex items-center">
              <BrandLogo size="sm" tone="light" />
            </Link>
            <p className="text-sm text-violet-100/80 leading-relaxed">
              Pre-loved clothing, shoes, bags, and accessories bought and sold by people across Accra, Kumasi, Takoradi, Tema, and beyond.
            </p>
            <div className="inline-flex flex-wrap items-center gap-2 pt-1 text-xs font-medium text-brand-yellow">
              <span className="px-2.5 py-1 rounded-md bg-white/10 border border-white/10">MTN MoMo</span>
              <span className="px-2.5 py-1 rounded-md bg-white/10 border border-white/10">Telecel Cash</span>
              <span className="px-2.5 py-1 rounded-md bg-white/10 border border-white/10">AT Money (GH₵)</span>
            </div>
          </div>

          {/* Shop & Sell */}
          <div className="lg:col-span-2">
            <h3 className="font-display font-bold text-sm text-brand-yellow mb-3.5 tracking-wide">
              Marketplace
            </h3>
            <ul className="space-y-2.5 text-sm text-violet-100/80">
              <li>
                <Link to="/" className="hover:text-brand-yellow transition-colors">
                  Browse finds
                </Link>
              </li>
              <li>
                <Link to="/shop" className="hover:text-brand-yellow transition-colors">
                  All categories
                </Link>
              </li>
              <li>
                <Link to="/sell" className="hover:text-brand-yellow transition-colors">
                  How to sell
                </Link>
              </li>
              <li>
                <Link to="/seller/add" className="hover:text-brand-yellow transition-colors">
                  List an item
                </Link>
              </li>
              <li>
                <Link to="/seller/dashboard" className="hover:text-brand-yellow transition-colors">
                  Seller hub
                </Link>
              </li>
              <li>
                <Link to="/offers" className="hover:text-brand-yellow transition-colors">
                  Offers
                </Link>
              </li>
              <li>
                <Link to="/orders" className="hover:text-brand-yellow transition-colors">
                  My orders
                </Link>
              </li>
            </ul>
          </div>

          {/* Support */}
          <div className="lg:col-span-2">
            <h3 className="font-display font-bold text-sm text-brand-yellow mb-3.5 tracking-wide">
              Support
            </h3>
            <ul className="space-y-2.5 text-sm text-violet-100/80">
              <li>
                <Link to="/help" className="hover:text-brand-yellow transition-colors">
                  Help centre
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-brand-yellow transition-colors">
                  Contact us
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-brand-yellow transition-colors">
                  About THRIFTED
                </Link>
              </li>
              <li>
                <Link to="/dispute-resolution" className="hover:text-brand-yellow transition-colors">
                  Dispute resolution
                </Link>
              </li>
              <li>
                <Link to="/profile" className="hover:text-brand-yellow transition-colors">
                  Account &amp; privacy
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-brand-yellow transition-colors">
                  Sign in
                </Link>
              </li>
            </ul>
          </div>

          {/* Policies */}
          <div className="lg:col-span-2">
            <h3 className="font-display font-bold text-sm text-brand-yellow mb-3.5 tracking-wide">
              Policies
            </h3>
            <ul className="space-y-2.5 text-sm text-violet-100/80">
              <li>
                <Link to="/terms" className="hover:text-brand-yellow transition-colors">
                  Terms of service
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-brand-yellow transition-colors">
                  Privacy policy
                </Link>
              </li>
              <li>
                <Link to="/buyer-policy" className="hover:text-brand-yellow transition-colors">
                  Buyer protection
                </Link>
              </li>
              <li>
                <Link to="/seller-policy" className="hover:text-brand-yellow transition-colors">
                  Seller policy
                </Link>
              </li>
              <li>
                <Link to="/returns" className="hover:text-brand-yellow transition-colors">
                  Returns &amp; refunds
                </Link>
              </li>
              <li>
                <Link to="/community-guidelines" className="hover:text-brand-yellow transition-colors">
                  Community rules
                </Link>
              </li>
            </ul>
          </div>

          {/* Ghana Locations */}
          <div className="lg:col-span-2">
            <h3 className="font-display font-bold text-sm text-brand-yellow mb-3.5 tracking-wide">
              Locations
            </h3>
            <ul className="space-y-2 text-sm text-violet-100/80">
              {GHANA_LOCATIONS.map((loc) => (
                <li key={loc}>
                  <Link
                    to={`/?location=${encodeURIComponent(loc)}`}
                    className="hover:text-brand-yellow transition-colors"
                  >
                    {loc}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-violet-200/70">
          <p>© {new Date().getFullYear()} THRIFTED Ghana. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/terms" className="hover:text-brand-yellow transition-colors">
              Terms
            </Link>
            <Link to="/privacy" className="hover:text-brand-yellow transition-colors">
              Privacy
            </Link>
            <Link to="/cookies" className="hover:text-brand-yellow transition-colors">
              Cookies
            </Link>
            <Link to="/prohibited-items" className="hover:text-brand-yellow transition-colors">
              Prohibited items
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
