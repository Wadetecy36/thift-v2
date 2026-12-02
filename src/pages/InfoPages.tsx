import React, { useState } from 'react';
import { CheckCircle2, MapPin, RotateCcw, ShieldCheck } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { Link } from '../lib/router';

export function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-3">
        <p className="text-xs font-semibold text-brand-green">About THRIFTED</p>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-brand-ink">
          Built for everyday second-hand fashion across Ghana.
        </h1>
        <p className="text-base text-brand-muted leading-relaxed">
          THRIFTED connects students, young professionals, and independent thrift vendors across Accra, Madina, Osu, East Legon, Tema, Kasoa, Kumasi, Takoradi, and Cape Coast—making quality pre-owned clothing easy to browse by size, condition, and neighbourhood.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-brand-surface border border-brand-border rounded-xl p-6 space-y-2.5">
          <ShieldCheck className="w-6 h-6 text-brand-green" />
          <h2 className="font-display font-bold text-lg text-brand-ink">Practical shopping habits</h2>
          <p className="text-sm text-brand-muted leading-relaxed">
            Every listing highlights exact size, clear condition grades (New, Slightly used, and Used), optional known-defect notes, and the seller’s location so you know what you are getting before ordering or meeting up.
          </p>
        </div>

        <div className="bg-brand-surface border border-brand-border rounded-xl p-6 space-y-2.5">
          <MapPin className="w-6 h-6 text-brand-orange" />
          <h2 className="font-display font-bold text-lg text-brand-ink">Local pickup &amp; rider delivery</h2>
          <p className="text-sm text-brand-muted leading-relaxed">
            Choose local pickup in public landmarks near you or opt for rider delivery. Checkout and Mobile Money options in this application are interactive demos only.
          </p>
        </div>
      </div>

      <div className="bg-brand-stone border border-brand-border rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg text-brand-ink">Ready to explore?</h2>
          <p className="text-sm text-brand-muted">Browse 30+ curated pieces or test listing an item yourself.</p>
        </div>
        <div className="flex gap-3">
          <Link to="/shop" className="px-4 py-2.5 rounded-lg bg-brand-green text-white text-sm font-semibold">
            Shop finds
          </Link>
          <Link to="/sell" className="px-4 py-2.5 rounded-lg border border-brand-border bg-brand-surface text-sm font-semibold text-brand-ink">
            Start selling
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { resetDemoData } = useMarketplace();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || !email.includes('@') || message.trim().length < 10) {
      setError('Please enter your name, a valid email, and a short message.');
      return;
    }
    setError('');
    setSent(true);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
      <div className="md:col-span-5 space-y-4">
        <p className="text-xs font-semibold text-brand-green">Support</p>
        <h1 className="font-display font-bold text-2xl sm:text-3xl text-brand-ink">Contact THRIFTED</h1>
        <p className="text-sm text-brand-muted leading-relaxed">
          Questions about a listing, rider delivery zones, or selling your closet? Reach out using this demo support form.
        </p>

        <div className="bg-brand-surface border border-brand-border rounded-xl p-4 space-y-2 text-sm">
          <p className="font-semibold text-brand-ink">Support hours (Ghana Time)</p>
          <p className="text-xs text-brand-muted">Monday – Saturday · 8:30 AM – 6:00 PM GMT</p>
          <p className="text-xs text-brand-muted">Osu Oxford Street &amp; Adum Kumasi Pickup Desks (Illustrative)</p>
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

        <div className="bg-brand-stone border border-brand-border rounded-xl p-4 space-y-2">
          <p className="text-xs font-semibold text-brand-ink">Testing the prototype?</p>
          <p className="text-xs text-brand-muted">Restore the default 32 products, cart, and demo orders anytime.</p>
          <button
            type="button"
            onClick={resetDemoData}
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-brand-surface border border-brand-border text-xs font-semibold text-brand-ink hover:bg-brand-cream cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset Demo Data
          </button>
        </div>
      </div>

      <div className="md:col-span-7 bg-brand-surface border border-brand-border rounded-xl p-6">
        {sent ? (
          <div className="py-8 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-brand-green mx-auto" />
            <h2 className="font-display font-bold text-xl text-brand-ink">Message received (Demo)</h2>
            <p className="text-sm text-brand-muted">
              Thanks, {name}. This is a simulated support form, so no email was sent externally.
            </p>
            <button
              type="button"
              onClick={() => {
                setSent(false);
                setMessage('');
              }}
              className="px-4 py-2 rounded-lg bg-brand-green text-white text-sm font-semibold cursor-pointer"
            >
              Send another note
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <h2 className="font-display font-bold text-lg text-brand-ink">Send a message</h2>
            <div>
              <label htmlFor="contact-name" className="block text-xs font-semibold text-brand-ink mb-1">
                Your name
              </label>
              <input
                id="contact-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Kojo Mensah"
                className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2.5 text-base sm:text-sm text-brand-ink"
              />
            </div>
            <div>
              <label htmlFor="contact-email" className="block text-xs font-semibold text-brand-ink mb-1">
                Email address
              </label>
              <input
                id="contact-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2.5 text-base sm:text-sm text-brand-ink"
              />
            </div>
            <div>
              <label htmlFor="contact-msg" className="block text-xs font-semibold text-brand-ink mb-1">
                Message
              </label>
              <textarea
                id="contact-msg"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="How can we help?"
                className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2.5 text-base sm:text-sm text-brand-ink"
              />
            </div>
            {error && (
              <p role="alert" className="text-xs font-medium text-brand-danger">
                {error}
              </p>
            )}
            <button
              type="submit"
              className="w-full min-h-[44px] py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Submit message
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
