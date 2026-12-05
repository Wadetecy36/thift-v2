import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Boxes,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Receipt,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { Link, useRouter } from '../lib/router';
import {
  checkCurrentAdminAuthorization,
  resolveAdminRouteDecision,
  type AdminAuthorizationStatus,
  type AdminRecord,
} from '../lib/supabase/admin';

export type AdminSectionId =
  | 'overview'
  | 'inventory'
  | 'products'
  | 'orders'
  | 'customers'
  | 'finances'
  | 'analytics'
  | 'settings';

interface AdminNavItem {
  id: AdminSectionId;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  plannedModules: string[];
}

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    description: 'Central workspace for THRIFTED operations and administrator status.',
    icon: LayoutDashboard,
    plannedModules: [
      'Live order volume and fulfillment queue once orders move to PostgreSQL.',
      'Active listing moderation alerts and recent seller submissions.',
      'Daily settlement and payout readiness summary in GHS.',
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory',
    description: 'Track stock levels, single-item reservations, and warehouse or bale intake.',
    icon: Boxes,
    plannedModules: [
      'Stock ledger synced with published and reserved listings.',
      'Low-stock and sold-out archival controls.',
      'Batch intake and condition verification logs.',
    ],
  },
  {
    id: 'products',
    label: 'Products',
    description: 'Review, moderate, and organize marketplace listings and categories.',
    icon: ShoppingBag,
    plannedModules: [
      'Moderation queue for draft, published, paused, and removed listings.',
      'Category taxonomy and condition standard controls.',
      'Product image review backed by private Storage ownership rules.',
    ],
  },
  {
    id: 'orders',
    label: 'Orders',
    description: 'Monitor buyer purchases, rider dispatch, and pickup confirmations.',
    icon: Receipt,
    plannedModules: [
      'Order lifecycle view from payment confirmation to delivery.',
      'Dispute, return, and cancellation resolution tools.',
      'Ghana location routing notes (Accra, Kumasi, Takoradi, Tema).',
    ],
  },
  {
    id: 'customers',
    label: 'Customers',
    description: 'View verified buyer accounts, seller profiles, and support requests.',
    icon: Users,
    plannedModules: [
      'Firebase-authenticated customer directory keyed by canonical UID.',
      'Seller verification status and shop profile oversight.',
      'Account reports and safety review queue.',
    ],
  },
  {
    id: 'finances',
    label: 'Finances',
    description: 'Oversee GHS pesewa ledgers, commissions, and Mobile Money settlements.',
    icon: Wallet,
    plannedModules: [
      'Integer-pesewa GHS transaction ledger (no floating-point currency).',
      'Seller payout tracking and reconciliation exports.',
      'Refund audit trail and fee breakdown.',
    ],
  },
  {
    id: 'analytics',
    label: 'Analytics',
    description: 'Review verified marketplace trends once live backend metrics are connected.',
    icon: BarChart3,
    plannedModules: [
      'Category sell-through and regional demand trends across Ghana.',
      'Listing conversion funnel and repeat-buyer retention.',
      'Negotiation acceptance rates and average order values.',
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    description: 'Inspect administrator authorization status and platform configuration.',
    icon: Settings,
    plannedModules: [
      'Administrator access registry managed strictly via database migrations or server tooling.',
      'Storefront delivery zones, policies, and operational toggles.',
      'Security audit log once administrative mutations are enabled.',
    ],
  },
];

function isAdminSectionId(value: string | null): value is AdminSectionId {
  return ADMIN_NAV_ITEMS.some((item) => item.id === value);
}

function formatRoleLabel(role: string | undefined): string {
  if (role === 'super_admin') return 'Super Admin';
  return 'Administrator';
}

export function AdminDashboardPage() {
  const { user, loading: authLoading, signOut } = useFirebaseAuth();
  const { query, navigate } = useRouter();

  const [adminStatus, setAdminStatus] = useState<AdminAuthorizationStatus>('loading');
  const [adminRecord, setAdminRecord] = useState<AdminRecord | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [checkAttempt, setCheckAttempt] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const requestedSection = query.get('section');
  const activeSectionId: AdminSectionId = isAdminSectionId(requestedSection)
    ? requestedSection
    : 'overview';
  const activeSection =
    ADMIN_NAV_ITEMS.find((item) => item.id === activeSectionId) ?? ADMIN_NAV_ITEMS[0];

  useEffect(() => {
    let active = true;

    if (authLoading) {
      setAdminStatus('loading');
      return () => {
        active = false;
      };
    }

    if (!user) {
      setAdminStatus('unauthenticated');
      setAdminRecord(null);
      setErrorMessage(null);
      return () => {
        active = false;
      };
    }

    setAdminStatus('loading');
    setAdminRecord(null);
    setErrorMessage(null);

    void checkCurrentAdminAuthorization()
      .then((result) => {
        if (!active) return;
        setAdminStatus(result.status);
        setAdminRecord(result.record);
      })
      .catch(() => {
        if (!active) return;
        setAdminStatus('error');
        setAdminRecord(null);
        setErrorMessage(
          'Unable to verify administrator permissions with the database. Access remains locked until verification succeeds.'
        );
      });

    return () => {
      active = false;
    };
  }, [authLoading, user, checkAttempt]);

  const decision = resolveAdminRouteDecision({
    authLoading,
    user,
    adminStatus,
    record: adminRecord,
    errorMessage,
  });

  useEffect(() => {
    if (decision.kind === 'redirect-login') {
      navigate(decision.target);
    }
  }, [decision, navigate]);

  const handleRetry = useCallback(() => {
    setCheckAttempt((attempt) => attempt + 1);
  }, []);

  const handleSelectSection = useCallback(
    (sectionId: AdminSectionId) => {
      setMobileNavOpen(false);
      navigate(sectionId === 'overview' ? '/admin' : `/admin?section=${sectionId}`);
    },
    [navigate]
  );

  const handleSignOut = useCallback(async () => {
    try {
      await signOut();
    } finally {
      navigate('/login?next=%2Fadmin');
    }
  }, [signOut, navigate]);

  if (decision.kind === 'loading') {
    return (
      <div className="min-h-screen bg-brand-cream flex items-center justify-center px-4 py-16">
        <div
          role="status"
          aria-live="polite"
          className="w-full max-w-md bg-brand-surface border border-brand-border rounded-2xl p-8 text-center space-y-4 shadow-sm"
        >
          <div className="w-12 h-12 rounded-xl bg-brand-green-soft text-brand-green mx-auto flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display font-bold text-xl text-brand-ink">
              Verifying administrator access
            </h1>
            <p className="text-sm text-brand-muted leading-relaxed">
              Checking your Firebase session against the database administrator registry.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (decision.kind === 'redirect-login') {
    return (
      <div className="min-h-screen bg-brand-cream flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-md bg-brand-surface border border-brand-border rounded-2xl p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-brand-green-soft text-brand-green mx-auto flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display font-bold text-xl text-brand-ink">
              Sign in required
            </h1>
            <p className="text-sm text-brand-muted leading-relaxed">
              Redirecting you to the THRIFTED sign-in page...
            </p>
          </div>
          <Link
            to={decision.target}
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-green text-white text-sm font-semibold hover:bg-brand-green-dark transition-colors"
          >
            Continue to sign in
          </Link>
        </div>
      </div>
    );
  }

  if (decision.kind === 'denied') {
    return (
      <div className="min-h-screen bg-brand-cream flex items-center justify-center px-4 py-16">
        <div
          role="alert"
          className="w-full max-w-lg bg-brand-surface border border-brand-border rounded-2xl p-8 space-y-6 shadow-sm"
        >
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 text-brand-danger shrink-0 flex items-center justify-center">
              <ShieldAlert className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display font-bold text-2xl text-brand-ink">
                Access denied
              </h1>
              <p className="text-sm text-brand-muted leading-relaxed">
                Your account is signed in, but it is not registered as an active THRIFTED
                administrator. Being authenticated does not grant admin permissions.
              </p>
            </div>
          </div>

          {user && (
            <div className="rounded-xl bg-brand-stone border border-brand-border px-4 py-3 text-xs space-y-1">
              <div className="text-brand-muted font-medium">Signed-in Firebase UID</div>
              <div className="font-mono text-brand-ink break-all select-all">{user.uid}</div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-green text-white text-sm font-semibold hover:bg-brand-green-dark transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Return to storefront
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl border border-brand-border bg-brand-surface text-brand-ink text-sm font-semibold hover:bg-brand-stone transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Switch account
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (decision.kind === 'error') {
    return (
      <div className="min-h-screen bg-brand-cream flex items-center justify-center px-4 py-16">
        <div
          role="alert"
          className="w-full max-w-lg bg-brand-surface border border-brand-border rounded-2xl p-8 space-y-6 shadow-sm"
        >
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 shrink-0 flex items-center justify-center">
              <ShieldAlert className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display font-bold text-2xl text-brand-ink">
                Verification unavailable
              </h1>
              <p className="text-sm text-brand-muted leading-relaxed">{decision.message}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-green text-white text-sm font-semibold hover:bg-brand-green-dark transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Retry verification
            </button>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl border border-brand-border bg-brand-surface text-brand-ink text-sm font-semibold hover:bg-brand-stone transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Return to storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const ActiveIcon = activeSection.icon;
  const roleLabel = formatRoleLabel(decision.record?.role);

  return (
    <div className="min-h-screen bg-brand-cream text-brand-ink flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Admin navigation"
        className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-brand-green-dark text-white border-r border-white/10"
      >
        <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
          <Link to="/" ariaLabel="THRIFTED storefront home" className="focus:outline-none">
            <BrandLogo size="sm" tone="light" />
          </Link>
          <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-brand-yellow text-brand-green-dark font-semibold">
            Admin
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeSectionId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectSection(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer min-h-[44px] ${
                  isActive
                    ? 'bg-white text-brand-green-dark font-semibold shadow-sm'
                    : 'text-white/80 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="rounded-xl bg-white/10 px-3 py-2.5 text-xs space-y-1">
            <div className="flex items-center gap-1.5 text-brand-yellow font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{roleLabel}</span>
            </div>
            <div className="font-mono text-[11px] text-white/75 truncate" title={user?.uid}>
              {user?.uid}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Link
              to="/"
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 transition-colors min-h-[38px]"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Back to storefront
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer min-h-[38px] text-left"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-brand-ink/50"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile admin navigation"
            className="relative w-72 max-w-[85vw] bg-brand-green-dark text-white flex flex-col shadow-xl"
          >
            <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BrandLogo size="sm" tone="light" />
                <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-brand-yellow text-brand-green-dark font-semibold">
                  Admin
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {ADMIN_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = item.id === activeSectionId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectSection(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer min-h-[44px] ${
                      isActive
                        ? 'bg-white text-brand-green-dark font-semibold'
                        : 'text-white/80 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10 space-y-2">
              <Link
                to="/"
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm text-white/85 hover:bg-white/10 min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Back to storefront
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm text-white/85 hover:bg-white/10 cursor-pointer min-h-[44px] text-left"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-brand-surface border-b border-brand-border px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin navigation"
              className="lg:hidden min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-xl text-brand-ink hover:bg-brand-stone cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs font-medium text-brand-muted leading-none">
                Master Admin Dashboard
              </p>
              <h1 className="font-display font-bold text-lg sm:text-xl text-brand-ink truncate mt-1">
                {activeSection.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-brand-green-soft text-brand-green-dark">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              {roleLabel}
            </span>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg border border-brand-border text-xs font-semibold text-brand-ink hover:bg-brand-stone transition-colors"
            >
              Storefront
            </Link>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6 focus:outline-none">
          <section className="bg-brand-surface border border-brand-border rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-brand-green-soft text-brand-green shrink-0 flex items-center justify-center">
                <ActiveIcon className="w-6 h-6" aria-hidden={true} />
              </div>
              <div className="space-y-1.5 min-w-0">
                <h2 className="font-display font-bold text-xl sm:text-2xl text-brand-ink">
                  {activeSection.label}
                </h2>
                <p className="text-sm text-brand-muted leading-relaxed max-w-2xl">
                  {activeSection.description}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-brand-stone border border-brand-border p-5 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
                Foundation shell — awaiting live data integration
              </p>
              <p className="text-sm text-brand-ink leading-relaxed">
                No placeholder business metrics are displayed here. Connect the corresponding
                PostgreSQL tables and RLS policies to activate live figures in this workspace.
              </p>
              <ul className="space-y-2 pt-1 text-sm text-brand-muted">
                {activeSection.plannedModules.map((moduleText) => (
                  <li key={moduleText} className="flex items-start gap-2.5">
                    <span
                      className="mt-2 w-1.5 h-1.5 rounded-full bg-brand-green shrink-0"
                      aria-hidden="true"
                    />
                    <span>{moduleText}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {(activeSectionId === 'overview' || activeSectionId === 'settings') && (
            <section
              aria-labelledby="admin-session-heading"
              className="bg-brand-surface border border-brand-border rounded-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-4">
                <h3
                  id="admin-session-heading"
                  className="font-display font-semibold text-base text-brand-ink"
                >
                  Verified Administrator Session
                </h3>
                <span className="text-xs font-mono text-brand-green-dark bg-brand-green-soft px-2.5 py-1 rounded-md">
                  Database verified
                </span>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                <div className="rounded-xl bg-brand-cream border border-brand-border px-4 py-3">
                  <dt className="text-xs text-brand-muted">Canonical Firebase UID</dt>
                  <dd className="font-mono text-xs text-brand-ink mt-1 break-all select-all">
                    {user?.uid ?? '—'}
                  </dd>
                </div>
                <div className="rounded-xl bg-brand-cream border border-brand-border px-4 py-3">
                  <dt className="text-xs text-brand-muted">Assigned Role</dt>
                  <dd className="font-semibold text-brand-ink mt-1">{roleLabel}</dd>
                </div>
                <div className="rounded-xl bg-brand-cream border border-brand-border px-4 py-3">
                  <dt className="text-xs text-brand-muted">Authorization Source</dt>
                  <dd className="font-mono text-xs text-brand-ink mt-1">
                    public.is_thrifted_admin()
                  </dd>
                </div>
              </dl>
            </section>
          )}

          {activeSectionId === 'overview' && (
            <section aria-label="Workspace sections" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {ADMIN_NAV_ITEMS.filter((item) => item.id !== 'overview').map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectSection(item.id)}
                    className="text-left bg-brand-surface border border-brand-border rounded-2xl p-5 hover:border-brand-green transition-colors cursor-pointer space-y-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-brand-stone text-brand-green-dark flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" aria-hidden={true} />
                      </div>
                      <span className="font-display font-semibold text-base text-brand-ink">
                        {item.label}
                      </span>
                    </div>
                    <p className="text-xs text-brand-muted leading-relaxed">{item.description}</p>
                  </button>
                );
              })}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
