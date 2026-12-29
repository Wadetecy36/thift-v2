import React, { useEffect, useState } from 'react';
import { GHANA_LOCATIONS } from '../data/mockData';
import { isValidGhanaPhone } from '../lib/format';
import { Link, useRouter } from '../lib/router';
import { formatFirebaseAuthError } from '../lib/safety';
import { sanitizePostLoginRedirect } from '../lib/supabase/admin';
import { GhanaLocation } from '../types/marketplace';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { user, loading, signInWithEmail, registerWithEmail, signInWithGoogle, saveProfile } =
    useFirebaseAuth();
  const { navigate, query } = useRouter();
  const rawNext = query.get('next');
  const postLoginTarget = sanitizePostLoginRedirect(rawNext);
  const toggleQuery = rawNext ? `?next=${encodeURIComponent(postLoginTarget)}` : '';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState<GhanaLocation>('Accra');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!loading && user) navigate(postLoginTarget);
  }, [loading, user, navigate, postLoginTarget]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (mode === 'register' && name.trim().length < 2) {
      setError('Enter your name to create an account.');
      return;
    }
    if (!email.trim().includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'register' && phone.trim().length > 0 && !isValidGhanaPhone(phone)) {
      setError('Enter a valid 10-digit Ghanaian mobile number (e.g. 024 123 4567).');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await registerWithEmail(name.trim(), email.trim(), password);
        try {
          await saveProfile({
            full_name: name.trim(),
            phone: phone.trim() ? phone.trim() : null,
            default_location: location,
          });
        } catch {
          // Profile row syncs automatically on next load if backend is temporarily unreachable.
        }
      } else {
        await signInWithEmail(email.trim(), password);
      }
      navigate(postLoginTarget);
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      await signInWithGoogle();
      navigate(postLoginTarget);
    } catch (err) {
      setError(formatFirebaseAuthError(err, 'Google sign-in failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div className="ui-card p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-green">
            THRIFTED Ghana
          </p>
          <h1 className="type-h1 !text-2xl sm:!text-[1.75rem]">
            {mode === 'login' ? 'Sign in to THRIFTED' : 'Create an account'}
          </h1>
          <p className="type-support">
            {mode === 'login'
              ? 'Sign in with your email and password or continue with Google.'
              : 'Create your account to shop, save favourites, track orders, and message our store.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="ui-label">
                Full name
              </label>
              <input
                id="auth-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ama Kwarteng"
                className="ui-input"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="ui-label">
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="ui-input"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="ui-label">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              className="ui-input"
            />
          </div>

          {mode === 'register' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="auth-phone" className="ui-label">
                  Mobile number (optional)
                </label>
                <input
                  id="auth-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="024 123 4567"
                  className="ui-input tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="auth-loc" className="ui-label">
                  Default neighbourhood
                </label>
                <select
                  id="auth-loc"
                  value={location}
                  onChange={(e) => setLocation(e.target.value as GhanaLocation)}
                  className="ui-input"
                >
                  {GHANA_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-brand-danger/35 bg-brand-danger/10 px-3.5 py-2.5 text-xs font-medium text-brand-danger"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="ui-btn-primary w-full"
          >
            {submitting
              ? mode === 'login'
                ? 'Signing in…'
                : 'Creating account…'
              : mode === 'login'
                ? 'Sign in'
                : 'Create account'}
          </button>

          <div className="relative flex items-center py-1" aria-hidden="true">
            <div className="flex-grow border-t border-brand-border" />
            <span className="shrink mx-3 text-[11px] font-medium text-brand-muted">or</span>
            <div className="flex-grow border-t border-brand-border" />
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogle}
            className="ui-btn-secondary w-full"
          >
            Continue with Google
          </button>
        </form>

        <div className="pt-4 border-t border-brand-border text-xs text-brand-muted flex items-center justify-between gap-2">
          <span>{mode === 'login' ? 'New to THRIFTED?' : 'Already have an account?'}</span>
          <Link
            to={`${mode === 'login' ? '/register' : '/login'}${toggleQuery}`}
            className="font-semibold text-brand-green hover:underline whitespace-nowrap"
          >
            {mode === 'login' ? 'Create account' : 'Sign in'}
          </Link>
        </div>
      </div>
    </div>
  );
}
