import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  createAdminAuthorizationService,
  resolveAdminRouteDecision,
  sanitizePostLoginRedirect,
  type AdminAuthorizationBackend,
  type AdminRecord,
} from '../src/lib/supabase/admin';

const INITIAL_ADMIN_UID = 'DXKaXE98rVNVhAgPApxIZDdNgNJ2';
const ORDINARY_USER_UID = 'firebase-ordinary-buyer-123';
const MIGRATION_PATH = path.resolve(
  import.meta.dirname,
  '../supabase/migrations/20261205010000_admin_authorization.sql'
);

interface SimulatedJwtClaims {
  sub?: string;
  iss?: string;
  aud?: string;
}

class MemoryAdminDatabase {
  private readonly rows = new Map<string, AdminRecord>();

  constructor() {
    this.rows.set(INITIAL_ADMIN_UID, {
      firebase_uid: INITIAL_ADMIN_UID,
      role: 'super_admin',
      is_active: true,
      created_at: '2026-12-05T00:00:00.000Z',
      updated_at: '2026-12-05T00:00:00.000Z',
    });
  }

  private hasValidThriftedJwt(claims: SimulatedJwtClaims | null): boolean {
    if (!claims) return false;
    return (
      typeof claims.sub === 'string' &&
      claims.sub.trim().length > 0 &&
      claims.iss === 'https://securetoken.google.com/thrifted-173b8' &&
      claims.aud === 'thrifted-173b8'
    );
  }

  seedAdmin(record: AdminRecord): void {
    this.rows.set(record.firebase_uid, record);
  }

  isThriftedAdmin(claims: SimulatedJwtClaims | null): boolean {
    if (!this.hasValidThriftedJwt(claims)) return false;
    const row = this.rows.get(claims!.sub!);
    return row?.is_active === true;
  }

  selectOwnRow(claims: SimulatedJwtClaims | null, firebaseUid: string): AdminRecord | null {
    if (!this.hasValidThriftedJwt(claims)) return null;
    if (claims!.sub !== firebaseUid) return null;
    const row = this.rows.get(firebaseUid);
    return row?.is_active === true ? row : null;
  }

  /** Simulates PostgreSQL privilege revocation for anon / authenticated callers. */
  attemptClientWrite(): never {
    throw new Error('permission denied for table admin_users');
  }
}

function makeBackend(
  db: MemoryAdminDatabase,
  claims: SimulatedJwtClaims | null
): AdminAuthorizationBackend & { calls: number } {
  const backend = {
    calls: 0,
    async checkIsAdmin() {
      backend.calls += 1;
      return db.isThriftedAdmin(claims);
    },
    async findOwnAdminRecord(firebaseUid: string) {
      return db.selectOwnRow(claims, firebaseUid);
    },
  };
  return backend;
}

test('registered initial administrator can access /admin', async () => {
  const db = new MemoryAdminDatabase();
  const claims: SimulatedJwtClaims = {
    sub: INITIAL_ADMIN_UID,
    iss: 'https://securetoken.google.com/thrifted-173b8',
    aud: 'thrifted-173b8',
  };
  const backend = makeBackend(db, claims);
  const service = createAdminAuthorizationService({
    getCurrentUser: () => ({ uid: INITIAL_ADMIN_UID }),
    backend,
  });

  const result = await service.checkCurrentUser();
  assert.equal(result.status, 'authorized');
  assert.equal(result.isAdmin, true);
  assert.equal(result.record?.firebase_uid, INITIAL_ADMIN_UID);
  assert.equal(result.record?.role, 'super_admin');

  const routeDecision = resolveAdminRouteDecision({
    authLoading: false,
    user: { uid: INITIAL_ADMIN_UID },
    adminStatus: result.status,
    record: result.record,
    errorMessage: null,
  });
  assert.equal(routeDecision.kind, 'authorized');
  assert.equal(routeDecision.record?.role, 'super_admin');
});

test('ordinary authenticated Firebase user cannot access /admin', async () => {
  const db = new MemoryAdminDatabase();
  const claims: SimulatedJwtClaims = {
    sub: ORDINARY_USER_UID,
    iss: 'https://securetoken.google.com/thrifted-173b8',
    aud: 'thrifted-173b8',
  };
  const backend = makeBackend(db, claims);
  const service = createAdminAuthorizationService({
    getCurrentUser: () => ({ uid: ORDINARY_USER_UID }),
    backend,
  });

  const result = await service.checkCurrentUser();
  assert.equal(result.status, 'denied');
  assert.equal(result.isAdmin, false);
  assert.equal(result.record, null);

  const routeDecision = resolveAdminRouteDecision({
    authLoading: false,
    user: { uid: ORDINARY_USER_UID },
    adminStatus: result.status,
    record: result.record,
    errorMessage: null,
  });
  assert.equal(routeDecision.kind, 'denied');
});

test('inactive administrator cannot access /admin', async () => {
  const db = new MemoryAdminDatabase();
  db.seedAdmin({
    firebase_uid: 'inactive-admin-uid',
    role: 'admin',
    is_active: false,
    created_at: '2026-12-05T00:00:00.000Z',
    updated_at: '2026-12-05T00:00:00.000Z',
  });
  const backend = makeBackend(db, {
    sub: 'inactive-admin-uid',
    iss: 'https://securetoken.google.com/thrifted-173b8',
    aud: 'thrifted-173b8',
  });
  const service = createAdminAuthorizationService({
    getCurrentUser: () => ({ uid: 'inactive-admin-uid' }),
    backend,
  });

  const result = await service.checkCurrentUser();
  assert.equal(result.status, 'denied');
  assert.equal(result.isAdmin, false);
});

test('unauthenticated user cannot access /admin and is redirected to login without backend calls', async () => {
  const db = new MemoryAdminDatabase();
  const backend = makeBackend(db, null);
  const service = createAdminAuthorizationService({
    getCurrentUser: () => null,
    backend,
  });

  const result = await service.checkCurrentUser();
  assert.equal(result.status, 'unauthenticated');
  assert.equal(result.isAdmin, false);
  assert.equal(backend.calls, 0);

  const routeDecision = resolveAdminRouteDecision({
    authLoading: false,
    user: null,
    adminStatus: result.status,
    record: null,
    errorMessage: null,
  });
  assert.deepEqual(routeDecision, {
    kind: 'redirect-login',
    target: '/login?next=%2Fadmin',
  });
});

test('/admin shows loading state while auth or permission checks are pending', () => {
  assert.deepEqual(
    resolveAdminRouteDecision({
      authLoading: true,
      user: null,
      adminStatus: 'loading',
      record: null,
      errorMessage: null,
    }),
    { kind: 'loading' }
  );

  assert.deepEqual(
    resolveAdminRouteDecision({
      authLoading: false,
      user: { uid: INITIAL_ADMIN_UID },
      adminStatus: 'loading',
      record: null,
      errorMessage: null,
    }),
    { kind: 'loading' }
  );
});

test('/admin fails closed when database verification fails or token issuer/audience is invalid', async () => {
  const db = new MemoryAdminDatabase();
  const wrongAudBackend = makeBackend(db, {
    sub: INITIAL_ADMIN_UID,
    iss: 'https://securetoken.google.com/thrifted-173b8',
    aud: 'other-firebase-project',
  });
  const wrongAudService = createAdminAuthorizationService({
    getCurrentUser: () => ({ uid: INITIAL_ADMIN_UID }),
    backend: wrongAudBackend,
  });
  const wrongAudResult = await wrongAudService.checkCurrentUser();
  assert.equal(wrongAudResult.status, 'denied');
  assert.equal(wrongAudResult.isAdmin, false);

  const errorDecision = resolveAdminRouteDecision({
    authLoading: false,
    user: { uid: INITIAL_ADMIN_UID },
    adminStatus: 'error',
    record: null,
    errorMessage: 'Database unreachable',
  });
  assert.equal(errorDecision.kind, 'error');
});

test('ordinary users cannot grant themselves administrator permissions (service & SQL migration)', () => {
  const db = new MemoryAdminDatabase();
  const backend = makeBackend(db, {
    sub: ORDINARY_USER_UID,
    iss: 'https://securetoken.google.com/thrifted-173b8',
    aud: 'thrifted-173b8',
  });
  const service = createAdminAuthorizationService({
    getCurrentUser: () => ({ uid: ORDINARY_USER_UID }),
    backend,
  });

  // Client service is frozen and exposes only read-only verification.
  assert.equal(Object.isFrozen(service), true);
  assert.deepEqual(Object.keys(service), ['checkCurrentUser']);
  assert.throws(() => db.attemptClientWrite(), /permission denied for table admin_users/);

  // SQL migration enforces RLS, privilege revocation, fixed search_path, and non-recursive policies.
  const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');
  const sqlWithoutComments = sql.replace(/--.*$/gm, '');
  assert.match(sqlWithoutComments, /create table public\.admin_users/i);
  assert.match(sqlWithoutComments, /firebase_uid text primary key/i);
  assert.match(sqlWithoutComments, new RegExp(`'${INITIAL_ADMIN_UID}'`));
  assert.match(sqlWithoutComments, /alter table public\.admin_users enable row level security;/i);
  assert.match(
    sqlWithoutComments,
    /revoke all on table public\.admin_users from public, anon, authenticated;/i
  );
  assert.doesNotMatch(
    sqlWithoutComments,
    /\bgrant\s+[^;]*\b(insert|update|delete|all)\b[^;]*\bon\s+(table\s+)?public\.admin_users\s+to\s+[^;]*\b(public|anon|authenticated)\b/i
  );
  assert.doesNotMatch(
    sqlWithoutComments,
    /\bcreate policy[^;]*\bon public\.admin_users[^;]*\bfor (insert|update|delete|all)\b/i
  );
  assert.match(sql, /create or replace function public\.is_thrifted_admin\(\)/i);
  assert.match(sql, /security definer/i);
  assert.match(sql, /set search_path = ''/i);
  assert.match(sql, /public\.is_thrifted_firebase_jwt\(\) is true/i);
  assert.match(sql, /revoke all on function public\.is_thrifted_admin\(\) from public;/i);
});

test('sanitizePostLoginRedirect allows internal routes and blocks open redirects', () => {
  assert.equal(sanitizePostLoginRedirect('/admin'), '/admin');
  assert.equal(sanitizePostLoginRedirect('/admin?section=orders'), '/admin?section=orders');
  assert.equal(sanitizePostLoginRedirect(null), '/profile');
  assert.equal(sanitizePostLoginRedirect(''), '/profile');
  assert.equal(sanitizePostLoginRedirect('//evil.example/admin'), '/profile');
  assert.equal(sanitizePostLoginRedirect('https://evil.example/admin'), '/profile');
  assert.equal(sanitizePostLoginRedirect('/\\evil.example'), '/profile');
  assert.equal(sanitizePostLoginRedirect('javascript:alert(1)'), '/profile');
});
