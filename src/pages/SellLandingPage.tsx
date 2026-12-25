import { ArrowRight, Camera, CheckCircle2, PackageCheck, Wallet } from 'lucide-react';
import { HERO_BANNER_IMAGE } from '../data/mockData';
import { Link } from '../lib/router';

export function SellLandingPage() {
  const steps = [
    {
      num: '01',
      icon: Camera,
      title: 'List your piece in minutes',
      body: 'Upload clear photos in natural light, grade the garment condition honestly, and set a fair price in GH₵.',
    },
    {
      num: '02',
      icon: PackageCheck,
      title: 'Reach shoppers across Ghana',
      body: 'Buyers in Accra, Madina, Kumasi, Takoradi, and Cape Coast filter directly by size, price, and neighbourhood.',
    },
    {
      num: '03',
      icon: Wallet,
      title: 'Arrange delivery or pickup',
      body: 'Negotiate offers, coordinate dispatch rider delivery or a local meetup point, and track orders from one workspace.',
    },
  ];

  const benefits = [
    'Built specifically for Ghanaian thrift vendors, campus closets, and everyday resellers',
    'List affordable tees, office shirts, sneakers, bags, and vintage with transparent sizing',
    'Flexible fulfillment: offer local pickup in your neighbourhood or rider delivery',
    'Manage stock, respond to buyer offers, and track orders from one seller workspace',
  ];

  return (
    <div className="space-y-12 pb-12">
      {/* Intro Hero */}
      <section className="bg-brand-surface border-b border-brand-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 md:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-green">
              Sell on THRIFTED Ghana
            </p>
            <h1 className="type-h1">
              Give your good clothes a second life and earn extra cedis.
            </h1>
            <p className="text-base text-brand-muted leading-relaxed max-w-xl">
              Whether you are clearing out your hostel wardrobe or running a curated thrift rack in Accra or Kumasi, THRIFTED makes listing and selling straightforward.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/seller/add" className="ui-btn-primary">
                Start selling now
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link to="/seller/dashboard" className="ui-btn-secondary">
                Open seller dashboard
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="aspect-[16/10] lg:h-full rounded-xl overflow-hidden border border-brand-border bg-brand-stone">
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
        <h2 className="type-h2">How selling works</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className="ui-card p-6 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="w-10 h-10 rounded-lg bg-brand-green-soft text-brand-green flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <span className="font-mono text-xs font-semibold text-brand-muted tabular-nums">
                    {step.num}
                  </span>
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
        <div className="ui-card p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-7 space-y-4">
            <h2 className="type-h2">Why sellers use THRIFTED</h2>
            <ul className="space-y-2.5">
              {benefits.map((b) => (
                <li key={b} className="flex items-start gap-2.5 text-sm text-brand-ink">
                  <CheckCircle2 className="w-4 h-4 text-brand-green mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="md:col-span-5 rounded-xl bg-brand-cream border border-brand-border p-5 space-y-3">
            <p className="text-xs font-semibold text-brand-green">Ready to post your first item?</p>
            <p className="text-sm text-brand-muted">
              Your new listing appears in the marketplace catalog and your Seller Dashboard as soon as you publish.
            </p>
            <Link to="/seller/add" className="ui-btn-primary w-full">
              Create a listing
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
