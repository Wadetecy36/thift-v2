import { ArrowRight, Camera, CheckCircle2, PackageCheck, Wallet } from 'lucide-react';
import { HERO_BANNER_IMAGE } from '../data/mockData';
import { Link } from '../lib/router';

export function SellLandingPage() {
  const steps = [
    {
      icon: Camera,
      title: '01. List your piece in minutes',
      body: 'Take a clear photo in natural light, pick a category and condition, and set a fair price in GH₵.',
    },
    {
      icon: PackageCheck,
      title: '02. Receive orders locally',
      body: 'Shoppers across Accra, Madina, Kumasi, Takoradi, and Cape Coast discover your items by size and location.',
    },
    {
      icon: Wallet,
      title: '03. Deliver or meet for pickup',
      body: 'Hand off via dispatch rider or arrange a convenient local pickup point. Payments follow MoMo workflows (simulated in demo).',
    },
  ];

  const benefits = [
    'Built specifically for Ghanaian thrift vendors, campus closets, and everyday resellers',
    'No luxury gatekeeping — list affordable tees, office shirts, sneakers, bags, and vintage',
    'Flexible fulfillment: offer local pickup in your neighbourhood or rider delivery',
    'Manage stock availability and view simulated sales from one clean dashboard',
  ];

  return (
    <div className="space-y-12 pb-12">
      {/* Intro Hero */}
      <section className="bg-brand-surface border-b border-brand-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 md:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <p className="text-xs font-semibold text-brand-green">Sell on THRIFTED Ghana</p>
            <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-brand-ink leading-tight">
              Give your good clothes a second life and earn extra cedis.
            </h1>
            <p className="text-base text-brand-muted leading-relaxed">
              Whether you are clearing out your hostel wardrobe or running a curated thrift rack in Accra or Kumasi, THRIFTED makes listing and selling straightforward.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/seller/add"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-sm font-semibold transition-colors"
              >
                Start selling now
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/seller/dashboard"
                className="inline-flex items-center px-5 py-3 rounded-lg border border-brand-border bg-brand-cream hover:bg-brand-stone text-brand-ink text-sm font-semibold transition-colors"
              >
                Open seller dashboard
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="aspect-[16/10] rounded-xl overflow-hidden border border-brand-border bg-brand-stone">
              <img
                src={HERO_BANNER_IMAGE}
                alt="Curated pre-owned jackets and shirts prepared for sale"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* How Selling Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <h2 className="font-display font-bold text-2xl text-brand-ink">How selling works</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.title}
                className="bg-brand-surface border border-brand-border rounded-xl p-6 space-y-3"
              >
                <div className="w-10 h-10 rounded-lg bg-brand-green-soft text-brand-green flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-base text-brand-ink">{step.title}</h3>
                <p className="text-sm text-brand-muted leading-relaxed">{step.body}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Benefits */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="bg-brand-surface border border-brand-border rounded-2xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-7 space-y-4">
            <h2 className="font-display font-bold text-2xl text-brand-ink">Why sellers use THRIFTED</h2>
            <ul className="space-y-2.5">
              {benefits.map((b) => (
                <li key={b} className="flex items-start gap-2.5 text-sm text-brand-ink">
                  <CheckCircle2 className="w-4 h-4 text-brand-green mt-0.5 shrink-0" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="md:col-span-5 bg-brand-cream border border-brand-border rounded-xl p-5 space-y-3">
            <p className="text-xs font-semibold text-brand-orange">Ready to post your first item?</p>
            <p className="text-sm text-brand-muted">
              Your new listing appears immediately in the marketplace catalog and your local seller dashboard.
            </p>
            <Link
              to="/seller/add"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-sm font-semibold transition-colors"
            >
              Create a listing
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
