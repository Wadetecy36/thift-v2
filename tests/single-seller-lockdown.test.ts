import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  createSellerAuthorizationService,
  resolveSellerRouteDecision,
} from '../src/lib/supabase/seller';

const REPO_ROOT = process.cwd();
const readRepoFile = (relPath: string) =>
  fs.readFileSync(path.resolve(REPO_ROOT, relPath), 'utf8');

test('unauthenticated visitors are redirected to login on seller-management routes', async () => {
  let backendCalled = false;
  const service = createSellerAuthorizationService({
    getCurrentUser: () => null,
    backend: {
      async checkIsAuthorizedSeller() {
        backendCalled = true;
        return true;
      },
    },
  });

  const result = await service.checkCurrentUser();
  assert.deepEqual(result, { status: 'unauthenticated', isAuthorizedSeller: false });
  assert.equal(backendCalled, false);

  const decision = resolveSellerRouteDecision({
    authLoading: false,
    user: null,
    sellerStatus: 'unauthenticated',
    returnTarget: '/seller/add',
  });
  assert.deepEqual(decision, {
    kind: 'redirect-login',
    target: '/login?next=%2Fseller%2Fadd',
  });
});

test('ordinary authenticated customers are denied seller management and fail closed on error', async () => {
  const deniedService = createSellerAuthorizationService({
    getCurrentUser: () => ({ uid: 'customer-uid-123' }),
    backend: {
      async checkIsAuthorizedSeller() {
        return false;
      },
    },
  });

  const deniedResult = await deniedService.checkCurrentUser();
  assert.deepEqual(deniedResult, { status: 'denied', isAuthorizedSeller: false });

  assert.deepEqual(
    resolveSellerRouteDecision({
      authLoading: false,
      user: { uid: 'customer-uid-123' },
      sellerStatus: 'denied',
    }),
    { kind: 'denied' }
  );

  assert.equal(
    resolveSellerRouteDecision({
      authLoading: false,
      user: { uid: 'customer-uid-123' },
      sellerStatus: 'error',
    }).kind,
    'error'
  );
});

test('authorised store seller is permitted access via database RPC result', async () => {
  const authorizedService = createSellerAuthorizationService({
    getCurrentUser: () => ({ uid: 'authorized-store-uid' }),
    backend: {
      async checkIsAuthorizedSeller() {
        return true;
      },
    },
  });

  const result = await authorizedService.checkCurrentUser();
  assert.deepEqual(result, { status: 'authorized', isAuthorizedSeller: true });

  assert.deepEqual(
    resolveSellerRouteDecision({
      authLoading: false,
      user: { uid: 'authorized-store-uid' },
      sellerStatus: 'authorized',
    }),
    { kind: 'authorized' }
  );
});

test('single-seller forward migration enforces UID-only seller_users RLS and independent admin authorization', () => {
  const sql = readRepoFile(
    'supabase/migrations/20261226203000_single_seller_authorization.sql'
  );

  assert.match(sql, /create table if not exists public\.seller_users/i);
  assert.match(sql, /alter table public\.seller_users enable row level security/i);
  assert.match(sql, /alter table public\.seller_users force row level security/i);
  assert.match(sql, /revoke all on table public\.seller_users from public, anon, authenticated/i);
  assert.doesNotMatch(
    sql,
    /grant select[\s\S]*?on table public\.seller_users/i,
    'seller_users must not grant direct client SELECT access'
  );
  assert.match(sql, /create or replace function public\.is_thrifted_authorized_seller\(\)/i);
  assert.match(sql, /security definer/i);
  assert.match(sql, /set search_path = ''/i);
  assert.match(sql, /public\.is_thrifted_firebase_jwt\(\) is true/i);

  const sellerFunction = sql.match(
    /create or replace function public\.is_thrifted_authorized_seller\(\)[\s\S]*?\$\$;/i
  )?.[0];
  assert.ok(sellerFunction, 'seller authorization function must exist');
  assert.match(
    sellerFunction,
    /from public\.seller_users as seller_user[\s\S]*?seller_user\.firebase_uid = \(auth\.jwt\(\)->>'sub'\)[\s\S]*?seller_user\.is_active is true/i,
    'seller authorization must match an active seller_users row to the JWT subject'
  );
  assert.doesNotMatch(
    sellerFunction,
    /email/i,
    'seller authorization must never use email claims'
  );
  assert.doesNotMatch(
    sellerFunction,
    /is_thrifted_admin/i,
    'seller check must remain UID-only; admin access is independent'
  );
  assert.doesNotMatch(sql, /mensahdenzel285@gmail\.com/i);
  assert.doesNotMatch(sql, /email_verified/i);

  // Listings and listing_images seller write policies must require is_thrifted_authorized_seller()
  for (const policyName of [
    'sellers create own listings',
    'sellers update own listings',
    'sellers remove own listings',
    'sellers add images to own listings',
    'sellers update images on own listings',
    'sellers remove images from own listings',
  ]) {
    const escaped = policyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(
      `create policy "${escaped}"[\\s\\S]*?is_thrifted_authorized_seller\\(\\)\\) is true`,
      'i'
    );
    assert.match(sql, regex, `Policy "${policyName}" must require is_thrifted_authorized_seller()`);
  }

  // Explicit admin listing INSERT policy preserves admin inventory creation
  const adminInsertPolicy = sql.match(
    /create policy "admins create own listings"[\s\S]*?;/i
  )?.[0];
  assert.ok(adminInsertPolicy, 'admin listing INSERT policy must exist');
  assert.match(adminInsertPolicy, /on public\.listings for insert to anon, authenticated/i);
  assert.match(adminInsertPolicy, /public\.is_thrifted_firebase_jwt\(\)\) is true/i);
  assert.match(adminInsertPolicy, /public\.is_thrifted_admin\(\)\) is true/i);
  assert.match(adminInsertPolicy, /seller_id = \(select auth\.jwt\(\)->>'sub'\)/i);

  // Must not modify admin_users or weaken messaging RLS
  assert.doesNotMatch(sql, /drop table.*admin_users/i);
  assert.doesNotMatch(sql, /marketplace_conversations|marketplace_messages/i);
});

test('public storefront removes customer-facing Sell entry points and third-party onboarding', () => {
  const header = readRepoFile('src/components/Header.tsx');
  const bottomNav = readRepoFile('src/components/MobileBottomNav.tsx');
  const footer = readRepoFile('src/components/Footer.tsx');
  const bands = readRepoFile('src/components/HomeStorefrontBands.tsx');
  const browser = readRepoFile('src/components/MarketplaceBrowser.tsx');
  const sellPage = readRepoFile('src/pages/SellLandingPage.tsx');
  const infoPages = readRepoFile('src/pages/InfoPages.tsx');
  const notFound = readRepoFile('src/pages/NotFoundPage.tsx');
  const profile = readRepoFile('src/pages/ProfilePage.tsx');
  const offers = readRepoFile('src/pages/OffersPage.tsx');

  // No public /seller/add links in customer chrome or discovery
  for (const [name, content] of [
    ['Header', header],
    ['MobileBottomNav', bottomNav],
    ['Footer', footer],
    ['HomeStorefrontBands', bands],
    ['MarketplaceBrowser', browser],
    ['SellLandingPage', sellPage],
    ['InfoPages', infoPages],
    ['NotFoundPage', notFound],
  ]) {
    assert.doesNotMatch(content, /to=["']\/seller\/add["']/, `${name} must not expose /seller/add`);
    assert.doesNotMatch(content, /Start selling|Sell with THRIFTED|List the first piece|List an item|How to sell/i, `${name} must not promote public selling`);
  }

  // Any Store Hub link in shared/account chrome must be gated behind isAuthorizedSeller
  for (const [name, content] of [
    ['Header', header],
    ['MobileBottomNav', bottomNav],
    ['ProfilePage', profile],
    ['OffersPage', offers],
  ]) {
    assert.match(content, /isAuthorizedSeller/, `${name} must gate Store Hub behind isAuthorizedSeller`);
  }

  // Footer payment line reflects COD only
  assert.match(footer, /Cash on delivery \(GH₵\)/);
  assert.doesNotMatch(footer, /MTN MoMo|Telecel Cash|AT Money/);

  // Seller dashboard and AddProductPage must not rely on frontend email checks
  const sellerDash = readRepoFile('src/pages/SellerDashboardPage.tsx');
  const addProduct = readRepoFile('src/pages/AddProductPage.tsx');
  assert.doesNotMatch(sellerDash, /mensahdenzel285@gmail\.com/);
  assert.doesNotMatch(addProduct, /mensahdenzel285@gmail\.com/);
  assert.match(sellerDash, /resolveSellerRouteDecision/);
  assert.match(addProduct, /resolveSellerRouteDecision/);
});
