import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { GHANA_LOCATIONS } from '../data/mockData';
import { Link } from '../lib/router';
import { BrandLogo } from './BrandLogo';

interface FooterLinkItem {
  label: string;
  to: string;
}

interface FooterSection {
  id: 'marketplace' | 'support' | 'policies' | 'locations';
  title: string;
  links: FooterLinkItem[];
}

const FOOTER_SECTIONS: FooterSection[] = [
  {
    id: 'marketplace',
    title: 'Marketplace',
    links: [
      { label: 'Browse finds', to: '/' },
      { label: 'All categories', to: '/shop' },
      { label: 'How to sell', to: '/sell' },
      { label: 'List an item', to: '/seller/add' },
      { label: 'Seller hub', to: '/seller/dashboard' },
      { label: 'Offers', to: '/offers' },
      { label: 'My orders', to: '/orders' },
    ],
  },
  {
    id: 'support',
    title: 'Support',
    links: [
      { label: 'Help centre', to: '/help' },
      { label: 'Contact us', to: '/contact' },
      { label: 'About THRIFTED', to: '/about' },
      { label: 'Dispute resolution', to: '/dispute-resolution' },
      { label: 'Account & privacy', to: '/profile' },
      { label: 'Sign in', to: '/login' },
    ],
  },
  {
    id: 'policies',
    title: 'Policies',
    links: [
      { label: 'Terms of service', to: '/terms' },
      { label: 'Privacy policy', to: '/privacy' },
      { label: 'Buyer protection', to: '/buyer-policy' },
      { label: 'Seller policy', to: '/seller-policy' },
      { label: 'Returns & refunds', to: '/returns' },
      { label: 'Community rules', to: '/community-guidelines' },
    ],
  },
  {
    id: 'locations',
    title: 'Locations',
    links: GHANA_LOCATIONS.map((loc) => ({
      label: loc,
      to: `/?location=${encodeURIComponent(loc)}`,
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

  const activeSection = FOOTER_SECTIONS.find((s) => s.id === openSectionId) ?? null;

  return (
    <footer className="bg-[#15281F] dark:bg-[#0D1611] text-[#F2ECE2] border-t border-white/10 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-9 sm:py-11">
        {/* Top Row: Brand Summary + 4 Clean Dropdown Triggers */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-md">
            <Link to="/" ariaLabel="THRIFTED Home" className="inline-flex items-center">
              <BrandLogo size="sm" tone="light" />
            </Link>
            <p className="text-sm text-[#D7D0C4] leading-relaxed">
              Curated vintage and second-hand clothing across Ghana — honestly graded Minted, Slight use, Worn, or Thrift.
            </p>
            <p className="text-xs text-[#A8B6AD]">
              MTN MoMo · Telecel Cash · AT Money (GH₵)
            </p>
          </div>

          {/* Desktop Dropdown Trigger Row */}
          <nav
            aria-label="Footer directory"
            className="hidden sm:flex flex-wrap items-center gap-2 shrink-0"
          >
            {FOOTER_SECTIONS.map((section) => {
              const isOpen = openSectionId === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`footer-panel-${section.id}`}
                  onClick={() => toggleSection(section.id)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-lg border text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                    isOpen
                      ? 'bg-white/12 border-white/25 text-white'
                      : 'bg-transparent border-white/12 text-[#D7D0C4] hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span>{section.title}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#A8B6AD] transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-white' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </nav>
        </div>

        {/* Desktop Expanded Link Drawer (Inline so it never clips viewport) */}
        <AnimatePresence initial={false}>
          {activeSection && (
            <motion.div
              key={activeSection.id}
              id={`footer-panel-${activeSection.id}`}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="hidden sm:block overflow-hidden"
            >
              <div className="mt-5 pt-5 border-t border-white/12 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-sm">
                <span className="text-xs font-medium text-[#A8B6AD] mr-1">
                  {activeSection.title}:
                </span>
                {activeSection.links.map((item) => (
                  <Link
                    key={`${activeSection.id}-${item.to}`}
                    to={item.to}
                    onClick={() => setOpenSectionId(null)}
                    className="text-[#E6E0D6] hover:text-white hover:underline transition-colors"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mobile Compact Accordion Rows */}
        <div className="sm:hidden mt-6 divide-y divide-white/12 border-y border-white/12">
          {FOOTER_SECTIONS.map((section) => {
            const isOpen = openSectionId === section.id;
            return (
              <div key={`mob-${section.id}`}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`footer-mob-panel-${section.id}`}
                  onClick={() => toggleSection(section.id)}
                  className="w-full min-h-[46px] py-3 flex items-center justify-between text-sm font-medium text-[#F2ECE2] cursor-pointer"
                >
                  <span>{section.title}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#A8B6AD] transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-white' : ''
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
                      className="overflow-hidden pb-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-[#C7C2B8]"
                    >
                      {section.links.map((item) => (
                        <li key={`mob-${section.id}-${item.to}`}>
                          <Link
                            to={item.to}
                            onClick={() => setOpenSectionId(null)}
                            className="inline-block py-0.5 hover:text-white hover:underline transition-colors"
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

        {/* Bottom Copyright & Core Legal Row */}
        <div className="mt-7 pt-5 border-t border-white/12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#A8B6AD]">
          <p>© {new Date().getFullYear()} THRIFTED Ghana. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/terms" className="hover:text-white hover:underline transition-colors">
              Terms
            </Link>
            <Link to="/privacy" className="hover:text-white hover:underline transition-colors">
              Privacy
            </Link>
            <Link to="/cookies" className="hover:text-white hover:underline transition-colors">
              Cookies
            </Link>
            <Link to="/prohibited-items" className="hover:text-white hover:underline transition-colors">
              Prohibited items
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
