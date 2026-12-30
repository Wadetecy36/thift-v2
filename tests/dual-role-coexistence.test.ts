import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { sessionFromFirebase } from '../src/v0/lib/mapping';
import {
  canAccessAdmin,
  canAccessOwner,
  isCustomer,
  resolveUserRoles,
} from '../src/v0/lib/services/authorization';

function readProjectFile(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf8');
}

test('one Firebase UID can hold both Super Admin and Store Owner capabilities independently', async () => {
  const uid = 'single-identity-uid-1';
  const resolved = await resolveUserRoles({
    hasUser: true,
    checkAdmin: async () => ({ status: 'authorized' }),
    checkSeller: async () => ({ status: 'authorized' }),
  });

  assert.equal(resolved.role, 'admin');
  assert.equal(resolved.isAdmin, true);
  assert.equal(resolved.isStoreOwner, true);
  assert.equal(resolved.roleError, null);
  assert.equal(resolved.adminState.status, 'authorized');
  assert.equal(resolved.sellerState.status, 'authorized');

  const session = sessionFromFirebase(
    { uid, email: 'owner-admin@thrifted.test', displayName: 'THRIFTED Principal' },
    null,
    resolved.role!,
    { isAdmin: resolved.isAdmin, isStoreOwner: resolved.isStoreOwner },
  );

  assert.equal(canAccessAdmin(session), true);
  assert.equal(canAccessOwner(session), true);
  assert.equal(isCustomer(session), false);
});

test('Super Admin without active seller_users record is denied Store Owner access', async () => {
  const uid = 'admin-only-uid-2';
  const resolved = await resolveUserRoles({
    hasUser: true,
    checkAdmin: async () => ({ status: 'authorized' }),
    checkSeller: async () => ({ status: 'denied' }),
  });

  assert.equal(resolved.role, 'admin');
  assert.equal(resolved.isAdmin, true);
  assert.equal(resolved.isStoreOwner, false);
  assert.equal(resolved.roleError, null);

  const session = sessionFromFirebase(
    { uid, email: 'admin-only@thrifted.test', displayName: 'Super Admin Only' },
    null,
    resolved.role!,
    { isAdmin: resolved.isAdmin, isStoreOwner: resolved.isStoreOwner },
  );

  assert.equal(canAccessAdmin(session), true);
  assert.equal(canAccessOwner(session), false);

  // Even without explicit capability flags, legacy 'admin' role alone must never grant owner access.
  assert.equal(
    canAccessOwner({
      id: uid,
      name: 'Legacy Admin',
      email: 'admin-only@thrifted.test',
      role: 'admin',
    }),
    false,
  );
});

test('missing is_thrifted_authorized_seller() RPC keeps admin authorized while recording seller RPC error', async () => {
  const resolved = await resolveUserRoles({
    hasUser: true,
    checkAdmin: async () => ({ status: 'authorized' }),
    checkSeller: async () => {
      throw {
        code: 'PGRST202',
        message: 'Could not find the function public.is_thrifted_authorized_seller without parameters in the schema cache',
      };
    },
  });

  assert.equal(resolved.role, 'admin');
  assert.equal(resolved.isAdmin, true);
  assert.equal(resolved.isStoreOwner, false);
  assert.equal(resolved.adminState.status, 'authorized');
  assert.equal(resolved.sellerState.status, 'error');
  assert.match(resolved.sellerState.message, /is_thrifted_authorized_seller/);
  assert.match(resolved.sellerState.message, /20261226203000_single_seller_authorization\.sql/);
});

test('Super Admin messaging remains strictly read-only while Store Owner messaging stays writable for dual-role users', () => {
  const workspaceSource = readProjectFile('src/v0/components/messages/messages-workspace.tsx');
  const providerSource = readProjectFile('src/v0/components/providers/marketplace-provider.tsx');
  const shellSource = readProjectFile('src/v0/components/dashboard/dashboard-shell.tsx');
  const authGateSource = readProjectFile('src/v0/components/dashboard/auth-gate.tsx');

  // MessagesWorkspace: admin never calls markConversationRead and disables composer, while linking dual-role users to /owner/messages.
  assert.match(workspaceSource, /if \(!hydrated \|\| !active \|\| scope === 'admin'\) return/);
  assert.match(workspaceSource, /scope === 'admin'\s*\?\s*adminData\.conversations/);
  assert.match(workspaceSource, /Reply as Store Owner/);
  assert.match(workspaceSource, /backend\.sendMessage\(active\.id, body, sender, \{ attachmentFile, scope \}\)/);

  // MarketplaceProvider: admin messaging writes are blocked, owner messaging requires canAccessOwner(session),
  // and admin/owner datasets load independently for dual-role UIDs.
  assert.match(providerSource, /if \(targetScope === 'admin'\)\s*\{\s*throw new Error\('Admins can review conversations/);
  assert.match(providerSource, /if \(targetScope === 'admin'\) return/);
  assert.match(providerSource, /if \(targetScope === 'owner' && !canAccessOwner\(session\)\)/);
  assert.match(providerSource, /if \(isAdmin\)[\s\S]*adminConversations/);
  assert.match(providerSource, /if \(isStoreOwner\)[\s\S]*fetchSellerOwnListings/);

  // DashboardShell exposes switching between /owner and /admin without signing out when both roles coexist.
  assert.match(shellSource, /canAccessAdmin\(session\) && canAccessOwner\(session\)/);
  assert.match(shellSource, /Switch to Store Owner/);
  assert.match(shellSource, /Switch to Super Admin/);

  // AuthGate surfaces sellerAuthState.error on /owner even when adminAuthState succeeded.
  assert.match(authGateSource, /scope === 'owner'[\s\S]*sellerAuthState\.status === 'error'/);
  assert.doesNotMatch(authGateSource, /the store owner or super admin/);
});
