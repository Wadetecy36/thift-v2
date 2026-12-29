import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, MapPin, RotateCcw, ShieldCheck } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { Link, useRouter } from '../lib/router';
import { PageHeader } from '../components/ui/Primitives';

type FeedbackCategory =
  | 'Bug report'
  | 'Broken link'
  | 'Listing issue'
  | 'Usability problem'
  | 'Feature request'
  | 'General support';

const FEEDBACK_CATEGORIES: FeedbackCategory[] = [
  'Bug report',
  'Broken link',
  'Listing issue',
  'Usability problem',
  'Feature request',
  'General support',
];

export function AboutPage() {
  const { products, catalogSource } = useMarketplace();
  const activeCount = products.filter((p) => p.active !== false && p.stock > 0).length;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <PageHeader
        eyebrow="About THRIFTED"
        title="Built for everyday second-hand fashion across Ghana."
        subtitle="THRIFTED is a curated second-hand and vintage clothing store serving shoppers across Accra, Madina, Osu, East Legon, Tema, Kasoa, Kumasi, Takoradi, and Cape Coast—making quality pre-owned pieces easy to browse by size, condition, and neighbourhood."
      />

      <div className="ui-card-muted px-4 py-3 text-xs sm:text-sm text-brand-muted leading-relaxed">
        <strong className="text-brand-ink">Marketplace notice:</strong> THRIFTED is currently in beta. Your feedback helps us improve listing quality, discovery, and order tracking.
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="ui-card p-6 space-y-2.5">
          <ShieldCheck className="w-6 h-6 text-brand-green" aria-hidden="true" />
          <h2 className="font-display font-bold text-lg text-brand-ink">Practical shopping habits</h2>
          <p className="text-sm text-brand-muted leading-relaxed">
            Every listing highlights exact size, honest condition grades (Minted, Slight use, Worn, and Thrift), optional known-defect notes, and the seller’s location so you know what you are getting before ordering or meeting up.
          </p>
        </div>

        <div className="ui-card p-6 space-y-2.5">
          <MapPin className="w-6 h-6 text-brand-orange" aria-hidden="true" />
          <h2 className="font-display font-bold text-lg text-brand-ink">Local pickup &amp; rider delivery</h2>
          <p className="text-sm text-brand-muted leading-relaxed">
            Choose local pickup at familiar neighbourhood landmarks or arrange rider delivery across major Ghanaian cities with transparent upfront pricing.
          </p>
        </div>
      </div>

      <div className="ui-card-muted p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg text-brand-ink">Ready to explore?</h2>
          <p className="text-sm text-brand-muted">
            {activeCount > 0
              ? `Browse ${activeCount} available ${activeCount === 1 ? 'piece' : 'pieces'} from our curated stock.`
              : catalogSource === 'supabase'
                ? 'Explore the storefront or check back as new drops are published.'
                : 'Explore the storefront or check back as new drops are published.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link to="/shop" className="ui-btn-primary">
            Shop finds
          </Link>
          <Link to="/messages" className="ui-btn-secondary">
            Message store
          </Link>
          <Link to="/contact?topic=beta-feedback" className="ui-btn-secondary">
            Share feedback
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { resetDemoData, catalogSource } = useMarketplace();
  const { query } = useRouter();
  const isFeedbackTopic = query.get('topic') === 'beta-feedback';

  const [category, setCategory] = useState<FeedbackCategory>(
    isFeedbackTopic ? 'Bug report' : 'General support'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pageRef, setPageRef] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const formattedSummary = [
    `[THRIFTED Support — ${category}]`,
    `From: ${name.trim() || 'Anonymous'} (${email.trim() || 'no email'})`,
    pageRef.trim() ? `Page / URL: ${pageRef.trim()}` : null,
    `Time: ${new Date().toISOString()}`,
    `Details: ${message.trim()}`,
  ]
    .filter(Boolean)
    .join('\n');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || !email.trim().includes('@') || message.trim().length < 10) {
      setError('Please enter your name, a valid email, and a message of at least 10 characters.');
      return;
    }
    setError('');
    setCopied(false);
    setSent(true);
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(formattedSummary);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <PageHeader
        eyebrow="Support & Feedback"
        title={isFeedbackTopic ? 'Share beta feedback' : 'Contact THRIFTED'}
        subtitle="Use this form to draft a bug report, flag a broken link or listing issue, or suggest an improvement."
      />

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        <div className="md:col-span-5 space-y-4">
          <div className="ui-card p-5 space-y-2 text-sm">
            <p className="font-semibold text-brand-ink">Feedback status</p>
            <p className="text-xs text-brand-muted leading-relaxed">
              Automated email delivery is not connected yet during this beta phase. After submitting, copy your formatted report and share it with support.
            </p>
            <div className="pt-2 flex flex-wrap gap-3 text-xs font-semibold">
              <Link to="/help" className="text-brand-green hover:underline">
                Help Centre
              </Link>
              <Link to="/dispute-resolution" className="text-brand-green hover:underline">
                Dispute Resolution
              </Link>
              <Link to="/privacy" className="text-brand-green hover:underline">
                Privacy Policy
              </Link>
            </div>
          </div>

          <div className="ui-card-muted p-5 space-y-2.5">
            <p className="text-xs font-semibold text-brand-ink">
              {catalogSource === 'supabase' ? 'Browser session tools' : 'Testing in demo mode?'}
            </p>
            <p className="text-xs text-brand-muted leading-relaxed">
              {catalogSource === 'supabase'
                ? 'Clear local cart, saved items, and browser preferences without touching live backend listings.'
                : 'Restore the default sample catalog, cart, and local demo session anytime.'}
            </p>
            <button
              type="button"
              onClick={resetDemoData}
              className="ui-btn-secondary min-h-[40px] px-3 py-2 text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              {catalogSource === 'supabase' ? 'Clear local session data' : 'Reset demo data'}
            </button>
          </div>
        </div>

        <div className="md:col-span-7 ui-card p-5 sm:p-6">
          {sent ? (
            <div className="py-4 space-y-4">
              <div className="text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-brand-green mx-auto" aria-hidden="true" />
                <h2 className="font-display font-bold text-xl text-brand-ink">Feedback ready to share</h2>
                <p className="text-sm text-brand-muted">
                  Thanks, {name}. Copy your formatted note below to share with the support team.
                </p>
              </div>
              <pre className="rounded-xl bg-brand-cream border border-brand-border p-3.5 text-xs text-brand-ink whitespace-pre-wrap break-anywhere font-mono">
                {formattedSummary}
              </pre>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleCopySummary()}
                  className="ui-btn-primary"
                >
                  {copied ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
                  {copied ? 'Copied to clipboard' : 'Copy report'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSent(false);
                    setCopied(false);
                    setMessage('');
                  }}
                  className="ui-btn-secondary"
                >
                  Write another note
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <h2 className="font-display font-bold text-lg text-brand-ink">
                Draft feedback or support note
              </h2>
              <div>
                <label htmlFor="contact-category" className="ui-label">
                  Topic
                </label>
                <select
                  id="contact-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
                  className="ui-input"
                >
                  {FEEDBACK_CATEGORIES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="contact-name" className="ui-label">
                  Your name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Kojo Mensah"
                  className="ui-input"
                />
              </div>
              <div>
                <label htmlFor="contact-email" className="ui-label">
                  Email address
                </label>
                <input
                  id="contact-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="ui-input"
                />
              </div>
              <div>
                <label htmlFor="contact-page" className="ui-label">
                  Page or listing (optional)
                </label>
                <input
                  id="contact-page"
                  type="text"
                  value={pageRef}
                  onChange={(e) => setPageRef(e.target.value)}
                  placeholder="e.g. /shop or Vintage Denim Jacket"
                  className="ui-input"
                />
              </div>
              <div>
                <label htmlFor="contact-msg" className="ui-label">
                  Details
                </label>
                <textarea
                  id="contact-msg"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe what happened, what you expected, or your suggestion..."
                  className="ui-input min-h-[110px]"
                />
              </div>
              {error && (
                <p role="alert" className="text-xs font-medium text-brand-danger">
                  {error}
                </p>
              )}
              <button type="submit" className="ui-btn-primary w-full">
                Prepare feedback report
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
