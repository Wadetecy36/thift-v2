import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Cookie,
  FileText,
  HelpCircle,
  Search,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import { useConsent } from '../context/ConsentContext';
import {
  HELP_FAQS,
  POLICY_DOCUMENTS,
  POLICY_LIST,
  PolicySlug,
  STORAGE_INVENTORY,
} from '../data/policiesContent';
import { Link } from '../lib/router';

export function PolicyPage({ slug }: { slug: PolicySlug }) {
  const doc = POLICY_DOCUMENTS[slug];
  const { openPreferences, consent, withdrawOptionalConsent } = useConsent();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Sidebar: Policy Navigation */}
        <aside className="lg:col-span-3 space-y-4 lg:sticky lg:top-20">
          <div className="bg-brand-surface border border-brand-border rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-brand-green shrink-0" aria-hidden="true" />
              <h2 className="type-label font-semibold text-brand-ink">Policies &amp; Support</h2>
            </div>
            <nav aria-label="Marketplace policy navigation" className="space-y-1">
              {POLICY_LIST.map((item) => {
                const active = item.slug === slug;
                return (
                  <Link
                    key={item.slug}
                    to={item.route}
                    ariaCurrent={active ? 'page' : undefined}
                    className={`block px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                      active
                        ? 'bg-brand-green-soft text-brand-green-dark dark:text-brand-green font-semibold'
                        : 'text-brand-muted hover:bg-brand-cream hover:text-brand-ink'
                    }`}
                  >
                    {item.shortTitle}
                  </Link>
                );
              })}
              <Link
                to="/help"
                className="block px-3 py-2 rounded-lg text-xs sm:text-sm font-medium text-brand-muted hover:bg-brand-cream hover:text-brand-ink"
              >
                Help Centre &amp; FAQs
              </Link>
            </nav>
          </div>
        </aside>

        {/* Main Policy Document */}
        <article className="lg:col-span-9 bg-brand-surface border border-brand-border rounded-2xl p-6 sm:p-8 space-y-6">
          <header className="space-y-3 pb-5 border-b border-brand-border">
            <p className="text-xs font-semibold text-brand-green">
              THRIFTED Policy · Updated {doc.lastUpdated}
            </p>
            <h1 className="type-h1">{doc.title}</h1>
            <p className="type-body text-brand-muted">{doc.summary}</p>
          </header>

          {/* Honest Legal / Prototype Notice */}
          <div className="rounded-xl bg-brand-stone border border-brand-border p-4 flex items-start gap-3 text-xs sm:text-sm">
            <AlertCircle className="w-4 h-4 text-brand-orange shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold text-brand-ink">Transparency &amp; Pre-Launch Legal Review</p>
              <p className="text-brand-muted leading-relaxed">{doc.legalReviewNote}</p>
            </div>
          </div>

          {/* Interactive Cookie Controls directly inside Cookie & Privacy pages */}
          {(slug === 'cookies' || slug === 'privacy') && (
            <div className="rounded-xl bg-brand-cream border border-brand-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-brand-ink flex items-center gap-2">
                  <Cookie className="w-4 h-4 text-brand-green" aria-hidden="true" />
                  <span>Manage Your Browser Storage &amp; Privacy Settings</span>
                </p>
                <p className="text-xs text-brand-muted">
                  Functional storage is currently{' '}
                  <strong className="text-brand-ink">
                    {consent.decided && consent.categories.functional ? 'Enabled' : 'Disabled'}
                  </strong>
                  . Analytics and marketing trackers are disabled.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={openPreferences}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-xs font-semibold cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Cookie Preferences
                </button>
                {consent.decided &&
                  (consent.categories.functional ||
                    consent.categories.analytics ||
                    consent.categories.marketing) && (
                    <button
                      type="button"
                      onClick={withdrawOptionalConsent}
                      className="min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-lg border border-brand-border bg-brand-surface hover:bg-brand-stone text-xs font-semibold text-brand-ink cursor-pointer"
                    >
                      Withdraw Optional Consent
                    </button>
                  )}
                {slug === 'privacy' && (
                  <Link
                    to="/profile"
                    className="min-h-[44px] sm:min-h-0 inline-flex items-center px-3.5 py-2 rounded-lg border border-brand-border bg-brand-surface hover:border-brand-green text-xs font-semibold text-brand-ink"
                  >
                    Export / Delete Data
                  </Link>
                )}
              </div>
            </div>
          )}

          {/* Sections */}
          <div className="space-y-6">
            {doc.sections.map((section) => (
              <section key={section.id} className="space-y-2.5">
                <h2 className="type-h2 text-lg sm:text-xl">{section.heading}</h2>
                {section.paragraphs.map((paragraph, i) => (
                  <p key={i} className="type-body text-brand-ink/90 text-sm sm:text-base">
                    {paragraph}
                  </p>
                ))}
                {section.bullets && section.bullets.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-brand-ink/90 leading-relaxed">
                    {section.bullets.map((bullet, i) => (
                      <li key={i}>{bullet}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {/* Real Browser Storage Table for Privacy & Cookie Policies */}
          {(slug === 'cookies' || slug === 'privacy') && (
            <section className="pt-4 border-t border-brand-border space-y-3">
              <h2 className="type-h2 text-lg sm:text-xl">
                Browser Storage Keys Actually Used in This Build
              </h2>
              <p className="type-support">
                THRIFTED stores only the following keys in your browser’s localStorage. No third-party ad or analytics cookies are set.
              </p>
              <div className="overflow-x-auto border border-brand-border rounded-xl">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-brand-cream border-b border-brand-border text-brand-ink">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Storage Key</th>
                      <th className="py-2.5 px-3 font-semibold">Category</th>
                      <th className="py-2.5 px-3 font-semibold">Purpose</th>
                      <th className="py-2.5 px-3 font-semibold">Retention</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {STORAGE_INVENTORY.map((row) => (
                      <tr key={row.key} className="align-top">
                        <td className="py-2.5 px-3 font-mono text-[11px] text-brand-ink">{row.key}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-medium text-brand-green">
                          {row.category}
                        </td>
                        <td className="py-2.5 px-3 text-brand-muted">{row.purpose}</td>
                        <td className="py-2.5 px-3 text-brand-muted">{row.retention}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Contextual Footer Links */}
          <footer className="pt-5 border-t border-brand-border flex flex-wrap items-center justify-between gap-3 text-xs text-brand-muted">
            <span>
              Questions about this policy?{' '}
              <Link to="/contact" className="font-semibold text-brand-green hover:underline">
                Contact support
              </Link>{' '}
              or visit our{' '}
              <Link to="/help" className="font-semibold text-brand-green hover:underline">
                Help Centre
              </Link>
              .
            </span>
            <Link to="/shop" className="font-semibold text-brand-green hover:underline">
              Back to marketplace →
            </Link>
          </footer>
        </article>
      </div>
    </div>
  );
}

const FAQ_CATEGORIES = [
  'All',
  'Buying & Offers',
  'Conditions & Quality',
  'Pickup & Delivery',
  'Selling',
  'Safety & Privacy',
] as const;

export function HelpCentrePage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<(typeof FAQ_CATEGORIES)[number]>('All');

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return HELP_FAQS.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, selectedCategory]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 md:py-10 space-y-8">
      <div className="bg-brand-surface border border-brand-border rounded-2xl p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-brand-green">
          <HelpCircle className="w-4 h-4" aria-hidden="true" />
          <span>THRIFTED Help Centre</span>
        </div>
        <h1 className="type-h1">How can we help you today?</h1>
        <p className="type-body text-brand-muted max-w-2xl">
          Find clear answers on item conditions, making offers, pickup and rider delivery across Ghana, safety reporting, and privacy controls.
        </p>

        <div className="relative max-w-xl pt-1">
          <Search
            className="w-4 h-4 text-brand-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search help topics (e.g. offers, MoMo, conditions, returns)..."
            aria-label="Search help topics"
            className="w-full min-h-[44px] rounded-xl border border-brand-border bg-brand-cream pl-10 pr-4 py-2.5 text-sm text-brand-ink"
          />
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {FAQ_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              aria-pressed={selectedCategory === cat}
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                selectedCategory === cat
                  ? 'bg-brand-green text-white border-brand-green'
                  : 'bg-brand-cream border-brand-border text-brand-ink hover:border-brand-green'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Matching FAQ Cards */}
      <section className="space-y-4">
        <h2 className="type-h2">Frequently Asked Questions ({filteredFaqs.length})</h2>
        {filteredFaqs.length === 0 ? (
          <div className="bg-brand-surface border border-brand-border rounded-xl p-8 text-center space-y-2">
            <p className="font-semibold text-brand-ink">No matching help topics found</p>
            <p className="type-support">
              Try a broader search term or contact our support page directly.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredFaqs.map((faq) => (
              <article
                key={faq.id}
                className="bg-brand-surface border border-brand-border rounded-xl p-5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <span className="text-[11px] font-semibold text-brand-green">{faq.category}</span>
                  <h3 className="font-display font-bold text-base text-brand-ink">{faq.question}</h3>
                  <p className="text-sm text-brand-muted leading-relaxed">{faq.answer}</p>
                </div>
                {faq.relatedRoute && faq.relatedLabel && (
                  <Link
                    to={faq.relatedRoute}
                    className="text-xs font-semibold text-brand-green hover:underline self-start"
                  >
                    {faq.relatedLabel} →
                  </Link>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Policy Quick Index */}
      <section className="bg-brand-surface border border-brand-border rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-brand-green" aria-hidden="true" />
          <h2 className="type-h2">Marketplace Policies</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {POLICY_LIST.map((p) => (
            <Link
              key={p.slug}
              to={p.route}
              className="p-4 rounded-xl border border-brand-border bg-brand-cream/40 hover:border-brand-green transition-colors space-y-1"
            >
              <p className="font-display font-bold text-sm text-brand-ink">{p.title}</p>
              <p className="text-xs text-brand-muted line-clamp-2">{p.summary}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Need More Help */}
      <div className="bg-brand-stone border border-brand-border rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-brand-green shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-display font-bold text-base text-brand-ink">
              Need to resolve an order issue or report a problem?
            </p>
            <p className="text-xs sm:text-sm text-brand-muted">
              Review our Dispute Resolution steps or reach out via the Contact page.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/dispute-resolution"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center px-4 py-2 rounded-lg border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:border-brand-green"
          >
            Dispute Resolution
          </Link>
          <Link
            to="/contact"
            className="min-h-[44px] sm:min-h-0 inline-flex items-center px-4 py-2 rounded-lg bg-brand-green text-white text-xs font-semibold hover:bg-brand-green-dark"
          >
            Contact Support
          </Link>
        </div>
      </div>
    </div>
  );
}
