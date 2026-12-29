import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Boxes,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Plus,
  Receipt,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { NotificationBellDropdown } from '../components/NotificationBellDropdown';
import { AdminInventoryPanel } from '../components/admin/AdminInventoryPanel';
import { AdminProductForm } from '../components/admin/AdminProductForm';
import { AdminOrdersPanel } from './SupabaseOrdersPages';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { useTheme } from '../context/ThemeContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import {
  computeInventorySummaryMetrics,
  formatPesewasAsGhs,
} from '../lib/inventoryMath';
import { Link, useRouter } from '../lib/router';
import {
  checkCurrentAdminAuthorization,
  resolveAdminRouteDecision,
  type AdminAuthorizationStatus,
  type AdminRecord,
} from '../lib/supabase/admin';
import {
  createAdminProduct,
  deleteAdminProduct,
  fetchAdminCategories,
  fetchAdminInventory,
  updateAdminProduct,
  updateAdminProductStatus,
  updateAdminProductStock,
  type AdminInventoryItem,
  type DbCategory,
  type InventoryImageMutation,
  type ListingStatus,
  type SaveAdminProductInput,
} from '../lib/supabase/inventory';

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
    description: 'Central workspace for THRIFTED operations and live inventory health.',
    icon: LayoutDashboard,
    plannedModules: [],
  },
  {
    id: 'inventory',
    label: 'Inventory',
    description: 'Search, filter, update stock, publish, archive, or remove live Supabase listings.',
    icon: Boxes,
    plannedModules: [],
  },
  {
    id: 'products',
    label: 'Products',
    description: 'Create and edit second-hand products with photos, costs, margins, and stock.',
    icon: ShoppingBag,
    plannedModules: [],
  },
  {
    id: 'orders',
    label: 'Orders',
    description: 'Review COD order snapshots and manage authorized fulfilment and collection status.',
    icon: Receipt,
    plannedModules: [],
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
  const { showToast, refreshStorefrontCatalog } = useMarketplace();
  const { isDark, toggleTheme } = useTheme();
  const { query, navigate } = useRouter();

  const [adminStatus, setAdminStatus] = useState<AdminAuthorizationStatus>('loading');
  const [adminRecord, setAdminRecord] = useState<AdminRecord | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [checkAttempt, setCheckAttempt] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mobileDrawerRef = useRef<HTMLElement>(null);
  const mobileDrawerCloseRef = useRef<HTMLButtonElement>(null);

  useFocusTrap({
    isOpen: mobileNavOpen,
    containerRef: mobileDrawerRef,
    initialFocusRef: mobileDrawerCloseRef,
    onClose: () => setMobileNavOpen(false),
  });

  // Live Supabase inventory & categories state
  const [categories, setCategories] = useState<DbCategory[]>([]);
  const [inventoryItems, setInventoryItems] = useState<AdminInventoryItem[]>([]);
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [inventoryError, setInventoryError] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<AdminInventoryItem | null>(null);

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

  const loadLiveInventory = useCallback(async () => {
    setInventoryLoading(true);
    setInventoryError(null);
    try {
      const [cats, items] = await Promise.all([
        fetchAdminCategories(),
        fetchAdminInventory(),
      ]);
      setCategories(cats);
      setInventoryItems(items);
    } catch (err) {
      setInventoryError(
        err instanceof Error
          ? err.message
          : 'Could not load live inventory from Supabase.'
      );
    } finally {
      setInventoryLoading(false);
    }
  }, []);

  const decision = resolveAdminRouteDecision({
    authLoading,
    user,
    adminStatus,
    record: adminRecord,
    errorMessage,
  });

  useEffect(() => {
    if (decision.kind === 'authorized') {
      void loadLiveInventory();
    }
  }, [decision.kind, loadLiveInventory]);

  useEffect(() => {
    if (decision.kind === 'redirect-login') {
      navigate(decision.target);
    }
  }, [decision, navigate]);

  const metrics = useMemo(
    () => computeInventorySummaryMetrics(inventoryItems),
    [inventoryItems]
  );

  const handleRetry = useCallback(() => {
    setCheckAttempt((attempt) => attempt + 1);
  }, []);

  const handleSelectSection = useCallback(
    (sectionId: AdminSectionId) => {
      setMobileNavOpen(false);
      if (sectionId !== 'products') {
        setEditingItem(null);
      }
      navigate(sectionId === 'overview' ? '/admin' : `/admin?section=${sectionId}`);
    },
    [navigate]
  );

  const handleStartCreateProduct = useCallback(() => {
    setEditingItem(null);
    setMobileNavOpen(false);
    navigate('/admin?section=products');
  }, [navigate]);

  const handleStartEditProduct = useCallback(
    (item: AdminInventoryItem) => {
      setEditingItem(item);
      setMobileNavOpen(false);
      navigate('/admin?section=products');
    },
    [navigate]
  );

  const handleSaveProduct = useCallback(
    async (
      input: SaveAdminProductInput,
      imageMutation: InventoryImageMutation<File>,
      editingId?: string
    ) => {
      const saved = editingId
        ? await updateAdminProduct(editingId, input, imageMutation)
        : await createAdminProduct(input, imageMutation);

      setInventoryItems((prev) => {
        if (editingId) {
          return prev.map((row) => (row.id === saved.id ? saved : row));
        }
        return [saved, ...prev];
      });
      setEditingItem(null);
      void refreshStorefrontCatalog();
      showToast(
        editingId
          ? `Updated "${saved.title}".`
          : saved.status === 'published'
            ? `Published "${saved.title}" to the live storefront.`
            : `Saved "${saved.title}" as draft.`,
        'success'
      );
      navigate('/admin?section=inventory');
    },
    [navigate, refreshStorefrontCatalog, showToast]
  );

  const handleUpdateStock = useCallback(
    async (item: AdminInventoryItem, nextStock: number) => {
      try {
        const updated = await updateAdminProductStock(item.id, nextStock);
        setInventoryItems((prev) =>
          prev.map((row) => (row.id === updated.id ? updated : row))
        );
        void refreshStorefrontCatalog();
        showToast(`Stock for "${updated.title}" set to ${updated.stock}.`, 'success');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Failed to update stock.',
          'error'
        );
      }
    },
    [refreshStorefrontCatalog, showToast]
  );

  const handleUpdateStatus = useCallback(
    async (item: AdminInventoryItem, nextStatus: ListingStatus) => {
      try {
        const updated = await updateAdminProductStatus(item.id, nextStatus);
        setInventoryItems((prev) =>
          prev.map((row) => (row.id === updated.id ? updated : row))
        );
        void refreshStorefrontCatalog();
        const label =
          nextStatus === 'published'
            ? 'published'
            : nextStatus === 'removed'
              ? 'archived'
              : nextStatus;
        showToast(`"${updated.title}" marked as ${label}.`, 'success');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Failed to update status.',
          'error'
        );
      }
    },
    [refreshStorefrontCatalog, showToast]
  );

  const handleDeleteProduct = useCallback(
    async (item: AdminInventoryItem) => {
      try {
        await deleteAdminProduct(item.id);
        setInventoryItems((prev) => prev.filter((row) => row.id !== item.id));
        void refreshStorefrontCatalog();
        showToast(`Deleted "${item.title}" and its stored images.`, 'info');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Failed to delete product.',
          'error'
        );
      }
    },
    [refreshStorefrontCatalog, showToast]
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
            className="ui-btn-primary"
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
            <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-brand-danger shrink-0 flex items-center justify-center">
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
              className="ui-btn-primary"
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
            <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 shrink-0 flex items-center justify-center">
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
              className="ui-btn-primary"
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
        className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-brand-inverse text-brand-inverse-fg border-r-[1.5px] border-brand-border-strong/20"
      >
        <div className="px-5 py-5 border-b border-brand-inverse-fg/15 flex items-center justify-between">
          <Link to="/" ariaLabel="THRIFTED storefront home">
            <BrandLogo size="sm" tone="light" />
          </Link>
          <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border border-brand-border-strong bg-brand-mustard text-brand-mustard-fg font-bold">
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
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer min-h-[44px] ${
                  isActive
                    ? 'bg-brand-surface text-brand-ink border-[1.5px] border-brand-border-strong font-bold shadow-[var(--th-shadow-sm)]'
                    : 'text-brand-inverse-fg/80 hover:text-brand-inverse-fg hover:bg-brand-inverse-fg/10'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
                  <span>{item.label}</span>
                </span>
                {item.id === 'inventory' && inventoryItems.length > 0 && (
                  <span
                    className={`text-[11px] font-mono px-1.5 py-0.5 rounded ${
                      isActive
                        ? 'bg-brand-green-soft text-brand-primary-soft-ink'
                        : 'bg-brand-inverse-fg/15 text-brand-inverse-fg'
                    }`}
                  >
                    {metrics.totalListings}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-brand-inverse-fg/15 space-y-3">
          <div className="rounded-lg bg-brand-inverse-fg/10 px-3 py-2.5 text-xs space-y-1">
            <div className="flex items-center gap-1.5 text-brand-mustard font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{roleLabel}</span>
            </div>
            <div className="font-mono text-[11px] text-brand-inverse-fg/75 truncate" title={user?.uid}>
              {user?.uid}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Link
              to="/"
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-brand-inverse-fg/80 hover:text-brand-inverse-fg hover:bg-brand-inverse-fg/10 transition-colors min-h-[38px]"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Back to storefront
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-brand-inverse-fg/80 hover:text-brand-inverse-fg hover:bg-brand-inverse-fg/10 transition-colors cursor-pointer min-h-[38px] text-left"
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
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside
            ref={mobileDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Mobile admin navigation"
            className="relative w-72 max-w-[85vw] bg-brand-inverse text-brand-inverse-fg border-r-[1.5px] border-brand-border-strong flex flex-col"
          >
            <div className="px-4 py-4 border-b border-brand-inverse-fg/15 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BrandLogo size="sm" tone="light" />
                <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border border-brand-border-strong bg-brand-mustard text-brand-mustard-fg font-bold">
                  Admin
                </span>
              </div>
              <button
                ref={mobileDrawerCloseRef}
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-brand-inverse-fg/80 hover:text-brand-inverse-fg hover:bg-brand-inverse-fg/10 cursor-pointer"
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
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer min-h-[44px] ${
                      isActive
                        ? 'bg-brand-surface text-brand-ink border-[1.5px] border-brand-border-strong font-bold'
                        : 'text-brand-inverse-fg/80 hover:text-brand-inverse-fg hover:bg-brand-inverse-fg/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-brand-inverse-fg/15 space-y-2">
              <Link
                to="/"
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm text-brand-inverse-fg/85 hover:bg-brand-inverse-fg/10 min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Back to storefront
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm text-brand-inverse-fg/85 hover:bg-brand-inverse-fg/10 cursor-pointer min-h-[44px] text-left"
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
                {activeSectionId === 'products'
                  ? editingItem
                    ? 'Edit Product'
                    : 'Create Product'
                  : activeSection.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <NotificationBellDropdown buttonClassName="relative w-10 h-10 rounded-lg border border-brand-border bg-brand-cream hover:border-brand-green text-brand-ink inline-flex items-center justify-center transition-colors cursor-pointer" />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-10 h-10 rounded-lg border border-brand-border bg-brand-cream hover:border-brand-green text-brand-ink inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-brand-yellow" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-brand-green" aria-hidden="true" />
              )}
            </button>
            {activeSectionId !== 'products' && (
              <button
                type="button"
                onClick={handleStartCreateProduct}
                className="hidden sm:inline-flex ui-btn-primary !min-h-[40px] !px-3.5 !py-0 !text-xs"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add product
              </button>
            )}
            <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-brand-green-soft text-brand-primary-soft-ink border border-brand-green/30">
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

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6 focus:outline-none"
        >
          {/* LIVE OVERVIEW */}
          {activeSectionId === 'overview' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-xl text-brand-ink">
                    Live Inventory Overview
                  </h2>
                  <p className="text-xs text-brand-muted mt-0.5">
                    Calculated directly from Supabase <code className="font-mono">listings</code>{' '}
                    and <code className="font-mono">listing_costs</code> (integer pesewas, GHS).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadLiveInventory()}
                  disabled={inventoryLoading}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:bg-brand-stone cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${inventoryLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Refresh
                </button>
              </div>

              {inventoryError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-sm text-brand-danger"
                >
                  {inventoryError}
                </div>
              )}

              <section
                aria-label="Live inventory metrics"
                className="ui-card overflow-hidden grid grid-cols-2 lg:grid-cols-6 divide-y lg:divide-y-0 divide-x divide-brand-border"
              >
                <div className="px-4 py-3.5 space-y-0.5">
                  <div className="text-xs text-brand-muted">Active listings</div>
                  <div className="font-display font-bold text-xl text-brand-ink tabular-nums">
                    {inventoryLoading ? '—' : metrics.totalListings}
                  </div>
                  <div className="text-[11px] text-brand-muted tabular-nums">
                    {metrics.totalUnitsInStock} units
                  </div>
                </div>

                <div className="px-4 py-3.5 space-y-0.5">
                  <div className="text-xs text-brand-muted">Published</div>
                  <div className="font-display font-bold text-xl text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {inventoryLoading ? '—' : metrics.publishedCount}
                  </div>
                  <div className="text-[11px] text-brand-muted">Live if stock &gt; 0</div>
                </div>

                <div className="px-4 py-3.5 space-y-0.5">
                  <div className="text-xs text-brand-muted">Draft / paused</div>
                  <div className="font-display font-bold text-xl text-amber-700 dark:text-amber-400 tabular-nums">
                    {inventoryLoading ? '—' : metrics.draftOrUnpublishedCount}
                  </div>
                  <div className="text-[11px] text-brand-muted">Hidden</div>
                </div>

                <div className="px-4 py-3.5 space-y-0.5">
                  <div className="text-xs text-brand-muted">Out of stock</div>
                  <div
                    className={`font-display font-bold text-xl tabular-nums ${
                      metrics.outOfStockCount > 0 ? 'text-brand-danger' : 'text-brand-ink'
                    }`}
                  >
                    {inventoryLoading ? '—' : metrics.outOfStockCount}
                  </div>
                  <div className="text-[11px] text-brand-muted">Stock = 0</div>
                </div>

                <div className="px-4 py-3.5 space-y-0.5">
                  <div className="text-xs text-brand-muted">Total cost</div>
                  <div className="font-display font-bold text-lg text-brand-ink tabular-nums">
                    {inventoryLoading
                      ? '—'
                      : formatPesewasAsGhs(metrics.totalInventoryCostPesewas)}
                  </div>
                  <div className="text-[11px] text-brand-muted tabular-nums">
                    Acq. {inventoryLoading ? '—' : formatPesewasAsGhs(metrics.totalAcquisitionCostPesewas)}
                  </div>
                </div>

                <div className="px-4 py-3.5 space-y-0.5">
                  <div className="text-xs text-brand-muted">Potential profit</div>
                  <div
                    className={`font-display font-bold text-lg tabular-nums ${
                      metrics.totalPotentialGrossProfitPesewas < 0
                        ? 'text-brand-danger'
                        : 'text-brand-green-dark dark:text-emerald-400'
                    }`}
                  >
                    {inventoryLoading
                      ? '—'
                      : formatPesewasAsGhs(metrics.totalPotentialGrossProfitPesewas)}
                  </div>
                  <div className="text-[11px] text-brand-muted tabular-nums">
                    Rev. {inventoryLoading ? '—' : formatPesewasAsGhs(metrics.totalPotentialRevenuePesewas)}
                  </div>
                </div>
              </section>

              {/* Recent Live Listings Table (Direct jump to edit/inventory) */}
              <section className="bg-brand-surface border border-brand-border rounded-xl overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 border-b border-brand-border flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display font-semibold text-sm text-brand-ink">
                    Recent inventory items
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectSection('inventory')}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-brand-border text-xs font-medium text-brand-ink hover:bg-brand-cream cursor-pointer transition-colors"
                    >
                      View all ({metrics.totalListings})
                    </button>
                    <button
                      type="button"
                      onClick={handleStartCreateProduct}
                      className="ui-btn-primary !min-h-[36px] !px-3 !py-1.5 !text-xs"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      Add product
                    </button>
                  </div>
                </div>

                {inventoryLoading ? (
                  <div className="px-5 py-8 text-sm text-brand-muted text-center">
                    Loading live inventory…
                  </div>
                ) : inventoryItems.length === 0 ? (
                  <div className="px-5 py-10 text-center space-y-2.5">
                    <p className="text-sm font-medium text-brand-ink">No products in inventory yet</p>
                    <p className="text-xs text-brand-muted max-w-sm mx-auto">
                      Add your first second-hand piece with photos, costs, and stock to publish it to the storefront.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-brand-cream/80 text-xs text-brand-muted border-b border-brand-border">
                        <tr>
                          <th className="px-4 py-2.5 font-medium">Product</th>
                          <th className="px-4 py-2.5 font-medium">Status</th>
                          <th className="px-4 py-2.5 font-medium text-right">Stock</th>
                          <th className="px-4 py-2.5 font-medium text-right">Price</th>
                          <th className="px-4 py-2.5 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-brand-border">
                        {inventoryItems.slice(0, 6).map((item) => (
                          <tr key={item.id} className="hover:bg-brand-cream/40 transition-colors">
                            <td className="px-4 py-2.5">
                              <div className="font-medium text-brand-ink truncate max-w-[260px]">
                                {item.title}
                              </div>
                              <div className="text-xs text-brand-muted">
                                {item.categoryName} · Size {item.size}
                              </div>
                            </td>
                            <td className="px-4 py-2.5 text-xs capitalize text-brand-muted">
                              <span
                                className={
                                  item.status === 'published'
                                    ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                    : item.status === 'draft'
                                      ? 'text-amber-700 dark:text-amber-400 font-medium'
                                      : 'text-brand-muted'
                                }
                              >
                                {item.status}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums text-xs font-medium text-brand-ink">
                              {item.stock}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums text-xs font-semibold text-brand-ink">
                              {formatPesewasAsGhs(item.pricePesewas)}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => handleStartEditProduct(item)}
                                className="text-xs font-semibold text-brand-green hover:underline cursor-pointer"
                              >
                                Edit
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {/* LIVE INVENTORY */}
          {activeSectionId === 'inventory' && (
            <AdminInventoryPanel
              items={inventoryItems}
              categories={categories}
              loading={inventoryLoading}
              error={inventoryError}
              onRefresh={() => void loadLiveInventory()}
              onCreateNew={handleStartCreateProduct}
              onEdit={handleStartEditProduct}
              onUpdateStock={handleUpdateStock}
              onUpdateStatus={handleUpdateStatus}
              onDelete={handleDeleteProduct}
            />
          )}

          {activeSectionId === 'orders' && <AdminOrdersPanel />}

          {/* LIVE PRODUCT CREATION / EDITING */}
          {activeSectionId === 'products' && user && (
            <AdminProductForm
              key={editingItem ? editingItem.id : 'create-new'}
              categories={categories}
              editingItem={editingItem}
              currentUserUid={user.uid}
              onSave={handleSaveProduct}
              onCancel={() => {
                setEditingItem(null);
                navigate('/admin?section=inventory');
              }}
            />
          )}

          {/* REMAINING FOUNDATION SHELLS (Orders, Customers, Finances, Analytics, Settings) */}
          {activeSectionId !== 'overview' &&
            activeSectionId !== 'inventory' &&
            activeSectionId !== 'orders' &&
            activeSectionId !== 'products' && (
              <section className="bg-brand-surface border border-brand-border rounded-xl p-6 space-y-5">
                <div className="flex items-start gap-3.5 pb-4 border-b border-brand-border">
                  <div className="w-10 h-10 rounded-lg bg-brand-green-soft text-brand-green shrink-0 flex items-center justify-center">
                    <ActiveIcon className="w-5 h-5" aria-hidden={true} />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <h2 className="font-display font-bold text-lg text-brand-ink">
                      {activeSection.label}
                    </h2>
                    <p className="text-sm text-brand-muted leading-relaxed max-w-2xl">
                      {activeSection.description}
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5 text-sm">
                  <p className="text-xs font-semibold text-brand-muted">
                    Not yet connected to live backend tables
                  </p>
                  <p className="text-brand-ink leading-relaxed max-w-2xl">
                    No placeholder figures are shown here. Planned operational capabilities:
                  </p>
                  <ul className="space-y-1.5 pt-1 text-sm text-brand-muted list-disc pl-5">
                    {activeSection.plannedModules.map((moduleText) => (
                      <li key={moduleText}>{moduleText}</li>
                    ))}
                  </ul>
                </div>
              </section>
            )}

          {(activeSectionId === 'overview' || activeSectionId === 'settings') && (
            <section
              aria-labelledby="admin-session-heading"
              className="bg-brand-surface border border-brand-border rounded-xl overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-3 border-b border-brand-border flex items-center justify-between gap-4">
                <h3
                  id="admin-session-heading"
                  className="font-display font-semibold text-sm text-brand-ink"
                >
                  Administrator session
                </h3>
                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  Verified · {roleLabel}
                </span>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-brand-border text-sm">
                <div className="px-4 py-3">
                  <dt className="text-xs text-brand-muted">Account ID</dt>
                  <dd className="font-mono text-xs text-brand-ink mt-0.5 break-all select-all">
                    {user?.uid ?? '—'}
                  </dd>
                </div>
                <div className="px-4 py-3">
                  <dt className="text-xs text-brand-muted">Assigned role</dt>
                  <dd className="text-xs font-semibold text-brand-ink mt-0.5">{roleLabel}</dd>
                </div>
                <div className="px-4 py-3">
                  <dt className="text-xs text-brand-muted">Authorization source</dt>
                  <dd className="text-xs font-medium text-brand-ink mt-0.5">
                    Database role policy
                  </dd>
                </div>
              </dl>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
