import React, { useState } from 'react';
import { GHANA_LOCATIONS } from '../data/mockData';
import { useMarketplace } from '../context/MarketplaceContext';
import { isValidGhanaPhone } from '../lib/format';
import { Link, useRouter } from '../lib/router';
import { GhanaLocation } from '../types/marketplace';
import { ProfilePage } from './ProfilePage';

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { user, loginDemoUser } = useMarketplace();
  const { navigate } = useRouter();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('024 555 0192');
  const [location, setLocation] = useState<GhanaLocation>('Accra');
  const [shopName, setShopName] = useState('');
  const [error, setError] = useState('');

  if (user) {
    return <ProfilePage />;
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'register' && name.trim().length < 2) {
      setError('Enter your name to create a demo profile.');
      return;
    }
    if (!email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (mode === 'register' && !isValidGhanaPhone(phone)) {
      setError('Enter a valid 10-digit Ghanaian mobile number.');
      return;
    }

    setError('');
    loginDemoUser({
      id: `user-${Date.now()}`,
      name: mode === 'register' ? name.trim() : email.split('@')[0] || 'Kwabena Demo',
      email: email.trim(),
      phone: phone.trim() || '024 555 0192',
      location,
      shopName: shopName.trim() || undefined,
    });
    navigate('/profile');
  };

  const handleQuickDemo = () => {
    loginDemoUser({
      id: 'user-demo-ama',
      name: 'Ama Kwarteng',
      email: 'ama.kwarteng@example.com',
      phone: '024 555 0192',
      location: 'Madina',
      shopName: 'Madina Thrift Rack',
      bio: 'Everyday tops, clean denim, and campus staples around Accra & Madina.',
    });
    navigate('/profile');
  };

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-12">
      <div className="bg-brand-surface border border-brand-border rounded-2xl p-6 sm:p-8 space-y-5">
        <div>
          <h1 className="font-display font-bold text-2xl text-brand-ink">
            {mode === 'login' ? 'Sign in to THRIFTED' : 'Create a demo account'}
          </h1>
          <p className="text-xs text-brand-muted mt-1 leading-relaxed">
            Authentication is simulated locally in your browser until email &amp; Google sign-in are connected on the backend.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-semibold text-brand-ink mb-1">
                Full name
              </label>
              <input
                id="auth-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ama Kwarteng"
                className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2.5 text-base sm:text-sm text-brand-ink"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-semibold text-brand-ink mb-1">
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2.5 text-base sm:text-sm text-brand-ink"
            />
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label htmlFor="auth-phone" className="block text-xs font-semibold text-brand-ink mb-1">
                  Mobile number
                </label>
                <input
                  id="auth-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="024 555 0192"
                  className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2.5 text-base sm:text-sm text-brand-ink tabular-nums"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="auth-loc" className="block text-xs font-semibold text-brand-ink mb-1">
                    Location
                  </label>
                  <select
                    id="auth-loc"
                    value={location}
                    onChange={(e) => setLocation(e.target.value as GhanaLocation)}
                    className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2.5 text-base sm:text-sm text-brand-ink"
                  >
                    {GHANA_LOCATIONS.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="auth-shop" className="block text-xs font-semibold text-brand-ink mb-1">
                    Shop name (optional)
                  </label>
                  <input
                    id="auth-shop"
                    type="text"
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="My Closet"
                    className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2.5 text-base sm:text-sm text-brand-ink"
                  />
                </div>
              </div>
            </>
          )}

          {error && (
            <p role="alert" className="text-xs font-medium text-brand-orange">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full min-h-[44px] py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {mode === 'login' ? 'Continue (Demo Sign In)' : 'Create Demo Profile'}
          </button>

          <button
            type="button"
            onClick={handleQuickDemo}
            className="w-full min-h-[44px] py-2.5 rounded-lg border border-brand-border bg-brand-cream hover:border-brand-green text-xs font-semibold text-brand-ink transition-colors cursor-pointer"
          >
            Quick sign in as Ama Kwarteng (Demo)
          </button>
        </form>

        <div className="pt-3 border-t border-brand-border text-xs text-brand-muted flex items-center justify-between">
          <span>{mode === 'login' ? 'New to THRIFTED?' : 'Already have a demo profile?'}</span>
          <Link
            to={mode === 'login' ? '/register' : '/login'}
            className="font-semibold text-brand-green hover:underline"
          >
            {mode === 'login' ? 'Create demo account' : 'Sign in'}
          </Link>
        </div>
      </div>
    </div>
  );
}
