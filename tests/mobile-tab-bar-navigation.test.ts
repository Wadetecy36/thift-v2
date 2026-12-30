import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { classifySellerAuthorizationError } from '../src/lib/supabase/seller';
import { buildMobileNavTabs } from '../src/v0/components/store/mobile-nav-tabs';
import { resolveUserRoles } from '../src/v0/lib/services/authorization';
import type { SessionUser } from '../src/v0/lib/types';

function readProjectFile(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf8');
}

const CUSTOMER_SESSION: SessionUser = {
  id: 'customer-uid-1',
  name: 'Ama Mensah',
  email: 'ama@example.com',
  role: 'customer',
};

const STORE_OWNER_SESSION: SessionUser = {
  id: 'owner-uid-1',
  name: 'THRIFTED Owner',
  email: 'owner@example.com',
  role: 'owner',
};

const SUPER_ADMIN_SESSION: SessionUser = {
  id: 'super-admin-uid-1',
  name: 'THRIFTED Admin',
  email: 'admin@example.com',
  role: 'admin',
};

test('ordinary customers and store owner keep five-item mobile navigation with Saved', () => {
  for (const [session, expectedAccountHref] of [
    [CUSTOMER_SESSION, '/account'],
    [STORE_OWNER_SESSION, '/owner'],
  ] as const) {
    const tabs = buildMobileNavTabs({
      session,
      cartCount: 2,
      savedCount: 5,
    });

    assert.equal(tabs.length, 5);
    assert.deepEqual(
      tabs.map((t) => ({ label: t.label, href: t.href, count: t.count })),
      [
        { label: 'Home', href: '/', count: 0 },
        { label: 'Shop', href: '/shop', count: 0 },
        { label: 'Saved', href: '/saved', count: 5 },
        { label: 'Cart', href: '/cart', count: 2 },
        { label: 'Account', href: expectedAccountHref, count: 0 },
      ]
    );
  }
});

test('unauthenticated visitors keep five-item mobile navigation with Saved and Sign-in Account link', () => {
  const tabs = buildMobileNavTabs({
    session: null,
    cartCount: 1,
    savedCount: 0,
  });

  assert.equal(tabs.length, 5);
  assert.deepEqual(
    tabs.map((t) => ({ label: t.label, href: t.href, count: t.count })),
    [
      { label: 'Home', href: '/', count: 0 },
      { label: 'Shop', href: '/shop', count: 0 },
      { label: 'Saved', href: '/saved', count: 0 },
      { label: 'Cart', href: '/cart', count: 1 },
      { label: 'Account', href: '/sign-in', count: 0 },
    ]
  );
});

test('authenticated user with unresolved role points Account tab to /account instead of /sign-in', () => {
  const tabs = buildMobileNavTabs({
    session: null,
    cartCount: 0,
    savedCount: 0,
    hasAuthenticatedUser: true,
  });

  assert.equal(tabs.length, 5);
  assert.equal(tabs[4]?.label, 'Account');
  assert.equal(tabs[4]?.href, '/account');
});

test('authenticated Super Admin replaces Saved with Sell using /seller/add and keeps exact five-item order', () => {
  const tabs = buildMobileNavTabs({
    session: SUPER_ADMIN_SESSION,
    cartCount: 3,
    savedCount: 4,
  });

  assert.equal(tabs.length, 5);
  assert.deepEqual(
    tabs.map((t) => ({ label: t.label, href: t.href, count: t.count })),
    [
      { label: 'Home', href: '/', count: 0 },
      { label: 'Shop', href: '/shop', count: 0 },
      { label: 'Sell', href: '/seller/add', count: 0 },
      { label: 'Cart', href: '/cart', count: 3 },
      { label: 'Account', href: '/admin', count: 0 },
    ]
  );
});

test('global shells preserve five-item bottom navigation and keep Messages in the header', () => {
  const tabBar = readProjectFile('src/v0/components/store/mobile-tab-bar.tsx');
  const navTabs = readProjectFile('src/v0/components/store/mobile-nav-tabs.ts');
  const dashboardShell = readProjectFile('src/v0/components/dashboard/dashboard-shell.tsx');
  const accountShell = readProjectFile('src/v0/components/account/account-shell.tsx');
  const v0Routes = readProjectFile('src/v0/routes/index.tsx');
  const appSource = readProjectFile('src/App.tsx');

  assert.match(tabBar, /grid grid-cols-5/);
  assert.match(tabBar, /md:hidden/);
  assert.match(tabBar, /buildMobileNavTabs/);
  assert.match(tabBar, /bg-gold text-ink/);
  assert.match(tabBar, /bg-surface/);
  assert.match(tabBar, /border-line/);
  assert.match(tabBar, /pathname\.startsWith\('\/seller\/'\)/);
  assert.match(navTabs, /canAccessAdmin\(session\)/);
  assert.equal((navTabs.match(/label:\s*'Sell'/g) ?? []).length, 1);
  assert.doesNotMatch(navTabs, /label:\s*'(?:Browse|Orders|Messages|Chat)'/);

  // DashboardShell and AccountShell both include MobileTabBar and keep Messages in the header.
  assert.match(dashboardShell, /<MobileTabBar\s*\/>/);
  assert.match(dashboardShell, /MessageCircle/);
  assert.match(accountShell, /<MobileTabBar\s*\/>/);
  assert.match(accountShell, /MessageCircle/);

  // /seller/* routes use v0 StoreShell instead of dropping back into legacy Browse/Orders/Chat nav.
  assert.match(v0Routes, /'\/seller\/add'/);
  assert.match(v0Routes, /'\/seller\/dashboard'/);
  assert.match(v0Routes, /'\/seller\/edit\/'/);
  assert.doesNotMatch(appSource, /<MobileBottomNav\b/);
  assert.match(appSource, /<StoreShell>/);

  // Confirm no duplicate Sell item was added to StoreHeader or MobileMenu.
  const storeHeader = readProjectFile('src/v0/components/store/store-header.tsx');
  const mobileMenu = readProjectFile('src/v0/components/store/mobile-menu.tsx');
  assert.match(storeHeader, /MessageCircle/);
  assert.doesNotMatch(storeHeader, /\/seller\/add/);
  assert.doesNotMatch(mobileMenu, /\/seller\/add/);

  // Confirm /seller/add enforces seller authorization independently of Super Admin status.
  const addPage = readProjectFile('src/pages/AddProductPage.tsx');
  assert.match(addPage, /useSellerAuthorization\(\)/);
  assert.match(addPage, /resolveSellerRouteDecision\(/);
  assert.match(addPage, /sellerDecision\.kind === 'denied'/);
  assert.match(addPage, /Store management restricted/);
  assert.doesNotMatch(addPage, /canAccessAdmin|is_thrifted_admin/);
});

test('classifySellerAuthorizationError surfaces PGRST202 missing RPC, JWT, and network errors accurately', () => {
  const missingRpcMsg = classifySellerAuthorizationError({
    code: 'PGRST202',
    message: 'Could not find the function public.is_thrifted_authorized_seller without parameters in the schema cache',
  });
  assert.match(missingRpcMsg, /is_thrifted_authorized_seller/);
  assert.match(missingRpcMsg, /20261226203000_single_seller_authorization\.sql/);

  const jwtMsg = classifySellerAuthorizationError({ status: 401, message: 'JWT expired' });
  assert.match(jwtMsg, /session token/i);

  const networkMsg = classifySellerAuthorizationError(new TypeError('Failed to fetch'));
  assert.match(networkMsg, /network error/i);
});

test('resolveUserRoles evaluates admin and seller independently and never classifies RPC/network errors as customer', async () => {
  // Unauthenticated visitor
  const anon = await resolveUserRoles({
    hasUser: false,
    checkAdmin: async () => {
      throw new Error('should not run');
    },
    checkSeller: async () => {
      throw new Error('should not run');
    },
  });
  assert.equal(anon.role, null);
  assert.equal(anon.roleError, null);

  // Super Admin stays admin even if seller RPC rejects with PGRST202, and sellerState captures error independently
  let sellerCheckedForAdmin = false;
  const superAdminWithMissingSellerRpc = await resolveUserRoles({
    hasUser: true,
    checkAdmin: async () => ({ status: 'authorized' }),
    checkSeller: async () => {
      sellerCheckedForAdmin = true;
      throw {
        code: 'PGRST202',
        message: 'Could not find the function public.is_thrifted_authorized_seller',
      };
    },
  });
  assert.equal(sellerCheckedForAdmin, true);
  assert.equal(superAdminWithMissingSellerRpc.role, 'admin');
  assert.equal(superAdminWithMissingSellerRpc.roleError, null);
  assert.equal(superAdminWithMissingSellerRpc.adminState.status, 'authorized');
  assert.equal(superAdminWithMissingSellerRpc.sellerState.status, 'error');

  // Admin RPC failure fails closed (role === null, NOT 'customer')
  const adminNetworkFail = await resolveUserRoles({
    hasUser: true,
    checkAdmin: async () => {
      throw new TypeError('Failed to fetch');
    },
    checkSeller: async () => ({ status: 'denied' }),
  });
  assert.equal(adminNetworkFail.role, null);
  assert.ok(adminNetworkFail.roleError);
  assert.equal(adminNetworkFail.adminState.status, 'error');

  // Seller RPC failure when non-admin fails closed (role === null, NOT 'customer')
  const sellerNetworkFail = await resolveUserRoles({
    hasUser: true,
    checkAdmin: async () => ({ status: 'denied' }),
    checkSeller: async () => {
      throw new TypeError('Failed to fetch');
    },
  });
  assert.equal(sellerNetworkFail.role, null);
  assert.ok(sellerNetworkFail.roleError);
  assert.equal(sellerNetworkFail.sellerState.status, 'error');

  // Store owner (not admin, authorized seller)
  const owner = await resolveUserRoles({
    hasUser: true,
    checkAdmin: async () => ({ status: 'denied' }),
    checkSeller: async () => ({ status: 'authorized' }),
  });
  assert.equal(owner.role, 'owner');
  assert.equal(owner.roleError, null);

  // Ordinary customer (explicitly denied on both checks)
  const customer = await resolveUserRoles({
    hasUser: true,
    checkAdmin: async () => ({ status: 'denied' }),
    checkSeller: async () => ({ status: 'denied' }),
  });
  assert.equal(customer.role, 'customer');
  assert.equal(customer.roleError, null);
});
