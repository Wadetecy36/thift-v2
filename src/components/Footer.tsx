import { useEffect, useState } from 'react';
import { ChevronDown, MapPin } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CATEGORIES, GHANA_LOCATIONS } from '../data/mockData';
import { Link } from '../lib/router';
import { BrandLogo } from './BrandLogo';

interface FooterLinkItem {
  label: string;
  to: string;
}

interface FooterSection {
  id: 'shop' | 'marketplace' | 'policies' | 'locations';
  title: string;
  links: FooterLinkItem[];
}

const FOOTER_SECTIONS: FooterSection[] = [
  {
    id: 'shop',
    title: 'Shop',
    links: [
      { label: 'All items', to: '/shop' },
      ...CATEGORIES.slice(0, 7).map((cat) => ({
        label: cat.replace("'s Clothing", '').replace('Clothing', '').trim(),
        to: `/shop?category=${encodeURIComponent(cat)}`,
      })),
    ],
  },
  {
    id: 'marketplace',
    title: 'Shopping & support',
    links: [
      { label: 'Browse finds', to: '/' },
      { label: 'Shop all', to: '/shop' },
      { label: 'My offers', to: '/offers' },
      { label: 'My orders', to: '/orders' },
      { label: 'Message store', to: '/messages' },
      { label: 'Help centre', to: '/help' },
      { label: 'Contact us', to: '/contact' },
    ],
  },
  {
    id: 'policies',
    title: 'Policies',
    links: [
      { label: 'About THRIFTED', to: '/about' },
      { label: 'Terms of service', to: '/terms' },
      { label: 'Privacy policy', to: '/privacy' },
      { label: 'Buyer protection', to: '/buyer-policy' },
      { label: 'Returns & refunds', to: '/returns' },
      { label: 'Dispute resolution', to: '/dispute-resolution' },
      { label: 'Community rules', to: '/community-guidelines' },
    ],
  },
  {
    id: 'locations',
    title: 'Locations',
    links: GHANA_LOCATIONS.map((loc) => ({
      label: loc,
      to: `/shop?location=${encodeURIComponent(loc)}`,
    })),
  },
];

export function Footer() {
  const [openSectionId, setOpenSectionId] = useState<FooterSection['id'] | null>(null);

  useEffect(() => {
    if (!openSectionId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenSectionId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openSectionId]);

  const toggleSection = (id: FooterSection['id']) => {
    setOpenSectionId((prev) => (prev === id ? null : id));
  };

  return (
    <footer className="bg-brand-inverse text-brand-inverse-fg mt-14">
      <div className="kente-stripes h-3 border-t-2 border-brand-border-strong" aria-hidden="true" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-24 sm:pt-12 md:pb-10">
        {/* Desktop 4-Column v0 Footer Grid */}
        <div className="grid gap-10 md:grid-cols-12 md:gap-8">
          <div className="md:col-span-4 space-y-4">
            <Link to="/" ariaLabel="THRIFTED Home" className="inline-flex items-center">
              <BrandLogo size="md" tone="light" />
            </Link>
            <p className="max-w-xs text-sm font-medium leading-relaxed text-brand-inverse-fg/80">
              A curated thrift store offering pre-loved vintage and second-hand fashion in Ghana — honestly graded Minted, Slight use, Worn, or Thrift.
            </p>
            <p className="flex items-start gap-2 text-xs font-semibold text-brand-inverse-fg/85">
              <MapPin className="w-4 h-4 text-brand-mustard shrink-0 mt-0.5" aria-hidden="true" />
              <span>Accra · Madina · Osu · East Legon · Kumasi · Takoradi · Cape Coast</span>
            </p>
            <p className="text-xs font-semibold text-brand-inverse-fg/65">
              Cash on delivery (GH₵)
            </p>
          </div>

          {/* Desktop columns */}
          <nav
            aria-label="Shop categories footer"
            className="hidden sm:block md:col-span-3"
          >
            <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-brand-mustard">
              Shop
            </h2>
            <ul className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm font-semibold">
              {FOOTER_SECTIONS[0].links.map((item) => (
                <li key={`desk-shop-${item.to}`}>
                  <Link
                    to={item.to}
                    className="text-brand-inverse-fg/85 underline-offset-4 transition-colors hover:text-brand-mustard hover:underline"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav
            aria-label="Shopping and support footer"
            className="hidden sm:block md:col-span-2"
          >
            <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-brand-mustard">
              Shopping
            </h2>
            <ul className="mt-3.5 space-y-2.5 text-sm font-semibold">
              {FOOTER_SECTIONS[1].links.slice(0, 6).map((item) => (
                <li key={`desk-mkt-${item.to}`}>
                  <Link
                    to={item.to}
                    className="text-brand-inverse-fg/85 underline-offset-4 transition-colors hover:text-brand-mustard hover:underline"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav
            aria-label="Support and policies footer"
            className="hidden sm:block md:col-span-3"
          >
            <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-brand-mustard">
              Support &amp; policies
            </h2>
            <ul className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm font-semibold">
              {[
                { label: 'Help centre', to: '/help' },
                { label: 'Contact us', to: '/contact' },
                ...FOOTER_SECTIONS[2].links.slice(0, 6),
              ].map((item) => (
                <li key={`desk-pol-${item.to}`}>
                  <Link
                    to={item.to}
                    className="text-brand-inverse-fg/85 underline-offset-4 transition-colors hover:text-brand-mustard hover:underline"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        {/* Mobile Compact Accordion Rows */}
        <div className="sm:hidden mt-6 divide-y divide-brand-inverse-fg/15 border-y border-brand-inverse-fg/15">
          {FOOTER_SECTIONS.map((section) => {
            const isOpen = openSectionId === section.id;
            return (
              <div key={`mob-${section.id}`}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`footer-mob-panel-${section.id}`}
                  onClick={() => toggleSection(section.id)}
                  className="w-full min-h-[48px] py-3 flex items-center justify-between text-sm font-bold text-brand-inverse-fg cursor-pointer"
                >
                  <span>{section.title}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-brand-inverse-fg/70 transition-transform duration-150 ${
                      isOpen ? 'rotate-180 text-brand-mustard' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.ul
                      id={`footer-mob-panel-${section.id}`}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden pb-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-brand-inverse-fg/80"
                    >
                      {section.links.map((item) => (
                        <li key={`mob-${section.id}-${item.to}`}>
                          <Link
                            to={item.to}
                            onClick={() => setOpenSectionId(null)}
                            className="inline-block py-1 hover:text-brand-mustard hover:underline transition-colors"
                          >
                            {item.label}
                          </Link>
                        </li>
                      ))}
                    </motion.ul>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>

        {/* Beta Status Strip */}
        <div className="mt-8 rounded-lg border-2 border-brand-inverse-fg/20 bg-brand-inverse-fg/5 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-brand-inverse-fg/85">
          <p className="leading-relaxed">
            <span className="inline-block px-1.5 py-0.5 rounded bg-brand-mustard text-brand-mustard-fg font-extrabold uppercase tracking-wider text-[10px] mr-2">
              Beta
            </span>
            THRIFTED is currently in beta. Some features are still being improved. Your feedback helps us make the marketplace better.
          </p>
          <Link
            to="/contact?topic=beta-feedback"
            className="font-bold text-brand-mustard hover:text-brand-inverse-fg hover:underline shrink-0"
          >
            Send beta feedback →
          </Link>
        </div>

        {/* Bottom Copyright & Core Legal Row */}
        <div className="mt-6 pt-5 border-t-2 border-brand-inverse-fg/15 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs font-semibold text-brand-inverse-fg/70">
          <p>© {new Date().getFullYear()} THRIFTED Ghana · All prices in Ghana Cedis (GH₵)</p>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/terms" className="hover:text-brand-mustard hover:underline transition-colors">
              Terms
            </Link>
            <Link to="/privacy" className="hover:text-brand-mustard hover:underline transition-colors">
              Privacy
            </Link>
            <Link to="/cookies" className="hover:text-brand-mustard hover:underline transition-colors">
              Cookies
            </Link>
            <Link to="/prohibited-items" className="hover:text-brand-mustard hover:underline transition-colors">
              Prohibited items
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
