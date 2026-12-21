import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import test from 'node:test';
import {
  createGoogleJwksProvider,
  deriveAppwriteUserId as deriveAuthAppwriteUserId,
  verifyFirebaseIdToken,
  type JwkKeyEntry,
  type JwksProvider,
} from '../appwrite/functions/auth-bridge/src/crypto';
import {
  createAuthBridgeHandler,
  type AppwriteShadowUser,
  type AuthUsersBackend,
} from '../appwrite/functions/auth-bridge/src/handler';
import type { RateLimitRow, RateLimitStore } from '../appwrite/functions/auth-bridge/src/rateLimit';
import { deriveAppwriteUserId as deriveMsgAppwriteUserId } from '../appwrite/functions/messaging-api/src/domain';

const TEST_PROJECT_ID = 'thrifted-173b8';
const ALLOWED_ORIGIN = 'https://app.thrifted.example';
const NOW_SEC = 1_760_000_000;
const NOW_MS = NOW_SEC * 1000;

function makeRsaKeypair(kid: string) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' }) as JwkKeyEntry;
  jwk.kid = kid;
  jwk.alg = 'RS256';
  jwk.use = 'sig';
  return { privateKey, jwk };
}

function makeJwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  privateKey?: ReturnType<typeof generateKeyPairSync>['privateKey']
): string {
  const h = Buffer.from(JSON.stringify(header)).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signingInput = `${h}.${p}`;
  if (!privateKey) {
    return `${signingInput}.invalid_sig`;
  }
  const sig = sign('RSA-SHA256', Buffer.from(signingInput, 'utf8'), privateKey).toString('base64url');
  return `${signingInput}.${sig}`;
}

function validClaims(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    sub: 'firebase-buyer-uid-12345',
    iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
    aud: TEST_PROJECT_ID,
    iat: NOW_SEC - 60,
    auth_time: NOW_SEC - 120,
    exp: NOW_SEC + 3000,
    email_verified: true,
    name: 'Ama Kwarteng',
    ...overrides,
  };
}

class MemoryRateLimitStore implements RateLimitStore {
  readonly rows = new Map<string, RateLimitRow>();

  async getRow(rowId: string): Promise<RateLimitRow | null> {
    return this.rows.get(rowId) ?? null;
  }

  async createRow(rowId: string, data: Omit<RateLimitRow, '$id'>): Promise<RateLimitRow> {
    if (this.rows.has(rowId)) {
      const err = new Error('Duplicate') as Error & { code: number };
      err.code = 409;
      throw err;
    }
    const row: RateLimitRow = { $id: rowId, ...data };
    this.rows.set(rowId, row);
    return row;
  }

  async incrementRequestCount(rowId: string): Promise<RateLimitRow> {
    const existing = this.rows.get(rowId);
    if (!existing) throw new Error('Not found');
    const updated = { ...existing, requestCount: existing.requestCount + 1 };
    this.rows.set(rowId, updated);
    return updated;
  }

  async resetWindow(
    rowId: string,
    data: Pick<RateLimitRow, 'windowStart' | 'requestCount' | 'expiresAt'>
  ): Promise<RateLimitRow> {
    const existing = this.rows.get(rowId);
    if (!existing) throw new Error('Not found');
    const updated = { ...existing, ...data };
    this.rows.set(rowId, updated);
    return updated;
  }
}

class MemoryUsersBackend implements AuthUsersBackend {
  readonly users = new Map<string, AppwriteShadowUser>();
  readonly createCalls: { userId: string; name: string }[] = [];
  readonly tokenCalls: { userId: string; length: number; expireSeconds: number }[] = [];
  raceCreateOnce = false;

  async getUser(userId: string): Promise<AppwriteShadowUser | null> {
    return this.users.get(userId) ?? null;
  }

  async createShadowUser(userId: string, name: string): Promise<AppwriteShadowUser> {
    this.createCalls.push({ userId, name });
    if (this.raceCreateOnce) {
      this.raceCreateOnce = false;
      const err = new Error('Conflict') as Error & { code: number };
      err.code = 409;
      throw err;
    }
    const user: AppwriteShadowUser = { $id: userId, name, prefs: {} };
    this.users.set(userId, user);
    return user;
  }

  async updatePrefs(userId: string, prefs: { firebaseUid: string }): Promise<void> {
    const user = this.users.get(userId);
    if (!user) throw new Error('User not found');
    user.prefs = { ...user.prefs, ...prefs };
  }

  async createToken(userId: string, length: number, expireSeconds: number) {
    this.tokenCalls.push({ userId, length, expireSeconds });
    return {
      $id: `tok-${this.tokenCalls.length}`,
      secret: `secret-value-${this.tokenCalls.length}-high-entropy`,
      userId,
    };
  }
}

function makeResponseCapture() {
  let statusCode = 200;
  let payload: unknown = null;
  let responseHeaders: Record<string, string> = {};
  const res = {
    json(data: unknown, status = 200, headers: Record<string, string> = {}) {
      payload = data;
      statusCode = status;
      responseHeaders = headers;
      return { status, data, headers };
    },
    send(body: string, status = 200, headers: Record<string, string> = {}) {
      payload = body;
      statusCode = status;
      responseHeaders = headers;
      return { status, body, headers };
    },
  };
  return {
    res,
    get status() {
      return statusCode;
    },
    get data() {
      return payload as Record<string, unknown>;
    },
    get headers() {
      return responseHeaders;
    },
  };
}

function makeJwks(keys: JwkKeyEntry[]): JwksProvider & { calls: number } {
  const byKid = new Map(keys.map((k) => [k.kid!, k]));
  const provider = {
    calls: 0,
    async getKey(kid: string) {
      provider.calls += 1;
      return byKid.get(kid) ?? null;
    },
  };
  return provider;
}

test('deterministic Appwrite user ID mapping matches across auth-bridge and messaging-api', () => {
  const uid = 'firebase-uid-with-mixed-CASE-1234567890';
  const authMapped = deriveAuthAppwriteUserId(uid);
  const msgMapped = deriveMsgAppwriteUserId(uid);
  assert.equal(authMapped, msgMapped);
  assert.match(authMapped, /^u_[a-f0-9]{32}$/);
  assert.equal(authMapped.length, 34);
  assert.notEqual(authMapped, deriveAuthAppwriteUserId(`${uid}-other`));
});

test('verifyFirebaseIdToken accepts valid RS256 token and rejects tampered/invalid claims', async () => {
  const { privateKey, jwk } = makeRsaKeypair('key-1');
  const otherKey = makeRsaKeypair('key-2');
  const jwksProvider = makeJwks([jwk]);

  const goodToken = makeJwt({ alg: 'RS256', kid: 'key-1' }, validClaims(), privateKey);
  const verified = await verifyFirebaseIdToken(goodToken, {
    projectId: TEST_PROJECT_ID,
    jwksProvider,
    nowSeconds: NOW_SEC,
  });
  assert.equal(verified.sub, 'firebase-buyer-uid-12345');

  const cases: { name: string; token: string; code: string; requireVerified?: boolean }[] = [
    {
      name: 'alg none rejected',
      token: makeJwt({ alg: 'none', kid: 'key-1' }, validClaims()),
      code: 'invalid_algorithm',
    },
    {
      name: 'HS256 rejected',
      token: makeJwt({ alg: 'HS256', kid: 'key-1' }, validClaims()),
      code: 'invalid_algorithm',
    },
    {
      name: 'unknown kid rejected',
      token: makeJwt({ alg: 'RS256', kid: 'missing-kid' }, validClaims(), privateKey),
      code: 'unknown_kid',
    },
    {
      name: 'wrong signature rejected',
      token: makeJwt({ alg: 'RS256', kid: 'key-1' }, validClaims(), otherKey.privateKey),
      code: 'invalid_signature',
    },
    {
      name: 'wrong issuer rejected',
      token: makeJwt(
        { alg: 'RS256', kid: 'key-1' },
        validClaims({ iss: 'https://securetoken.google.com/other-project' }),
        privateKey
      ),
      code: 'invalid_issuer',
    },
    {
      name: 'wrong audience rejected',
      token: makeJwt({ alg: 'RS256', kid: 'key-1' }, validClaims({ aud: 'other-project' }), privateKey),
      code: 'invalid_audience',
    },
    {
      name: 'expired token rejected',
      token: makeJwt({ alg: 'RS256', kid: 'key-1' }, validClaims({ exp: NOW_SEC - 120 }), privateKey),
      code: 'token_expired',
    },
    {
      name: 'future iat rejected',
      token: makeJwt({ alg: 'RS256', kid: 'key-1' }, validClaims({ iat: NOW_SEC + 120 }), privateKey),
      code: 'invalid_iat',
    },
    {
      name: 'future auth_time rejected',
      token: makeJwt({ alg: 'RS256', kid: 'key-1' }, validClaims({ auth_time: NOW_SEC + 120 }), privateKey),
      code: 'invalid_auth_time',
    },
    {
      name: 'empty subject rejected',
      token: makeJwt({ alg: 'RS256', kid: 'key-1' }, validClaims({ sub: '   ' }), privateKey),
      code: 'invalid_subject',
    },
    {
      name: 'unverified email blocked when enforced',
      token: makeJwt({ alg: 'RS256', kid: 'key-1' }, validClaims({ email_verified: false }), privateKey),
      code: 'email_not_verified',
      requireVerified: true,
    },
  ];

  for (const c of cases) {
    await assert.rejects(
      () =>
        verifyFirebaseIdToken(c.token, {
          projectId: TEST_PROJECT_ID,
          jwksProvider,
          nowSeconds: NOW_SEC,
          requireEmailVerified: c.requireVerified,
        }),
      (err: unknown) => {
        assert.equal((err as { code?: string }).code, c.code, `Expected ${c.code} for ${c.name}`);
        return true;
      }
    );
  }
});

test('auth-bridge provisions email-less shadow user, binds prefs.firebaseUid, and returns tokenId + secret without leaking secrets', async () => {
  const { privateKey, jwk } = makeRsaKeypair('k-auth');
  const users = new MemoryUsersBackend();
  const rateLimitStore = new MemoryRateLimitStore();
  const logs: string[] = [];

  const handler = createAuthBridgeHandler({
    firebaseProjectId: TEST_PROJECT_ID,
    allowedOrigins: [ALLOWED_ORIGIN],
    jwksProvider: makeJwks([jwk]),
    users,
    rateLimitStore,
    now: () => NOW_MS,
  });

  const token = makeJwt({ alg: 'RS256', kid: 'k-auth' }, validClaims(), privateKey);
  const capture = makeResponseCapture();

  await handler({
    req: {
      method: 'POST',
      headers: {
        origin: ALLOWED_ORIGIN,
        authorization: `Bearer ${token}`,
        'x-appwrite-client-ip': '41.215.10.20',
      },
    },
    res: capture.res,
    log: (m) => logs.push(m),
    error: (m) => logs.push(m),
  });

  assert.equal(capture.status, 200);
  assert.equal(capture.headers['Access-Control-Allow-Origin'], ALLOWED_ORIGIN);
  assert.equal(typeof capture.data.tokenId, 'string');
  assert.equal(typeof capture.data.secret, 'string');
  assert.equal(capture.data.expiresInSeconds, 300);

  const expectedId = deriveAuthAppwriteUserId('firebase-buyer-uid-12345');
  assert.equal(users.users.get(expectedId)?.prefs?.firebaseUid, 'firebase-buyer-uid-12345');
  assert.equal(users.tokenCalls[0].length, 64);
  assert.equal(users.tokenCalls[0].expireSeconds, 300);

  // Confirm logs and rate-limit records never contain raw JWT, secret, IP, or Firebase UID.
  const combinedLogs = logs.join('\n');
  assert.equal(combinedLogs.includes(token), false);
  assert.equal(combinedLogs.includes(String(capture.data.secret)), false);
  assert.equal(combinedLogs.includes('firebase-buyer-uid-12345'), false);
  assert.equal(combinedLogs.includes('41.215.10.20'), false);
  for (const row of rateLimitStore.rows.values()) {
    assert.match(row.keyHash, /^[a-f0-9]{64}$/);
    assert.equal(row.$id.length, 35);
    assert.equal(row.keyHash.includes('41.215.10.20'), false);
    assert.equal(row.keyHash.includes('firebase-buyer-uid-12345'), false);
  }
});

test('auth-bridge blocks account collision when prefs.firebaseUid mismatches or is missing', async () => {
  const { privateKey, jwk } = makeRsaKeypair('k-col');
  const users = new MemoryUsersBackend();
  const mappedId = deriveAuthAppwriteUserId('firebase-buyer-uid-12345');
  users.users.set(mappedId, { $id: mappedId, prefs: { firebaseUid: 'different-user-uid' } });

  const handler = createAuthBridgeHandler({
    firebaseProjectId: TEST_PROJECT_ID,
    allowedOrigins: [ALLOWED_ORIGIN],
    jwksProvider: makeJwks([jwk]),
    users,
    rateLimitStore: new MemoryRateLimitStore(),
    now: () => NOW_MS,
  });

  const token = makeJwt({ alg: 'RS256', kid: 'k-col' }, validClaims(), privateKey);
  const capture = makeResponseCapture();
  await handler({
    req: {
      method: 'POST',
      headers: { origin: ALLOWED_ORIGIN, authorization: `Bearer ${token}` },
    },
    res: capture.res,
    log: () => {},
    error: () => {},
  });

  assert.equal(capture.status, 409);
  assert.equal(users.tokenCalls.length, 0);
});

test('auth-bridge handles concurrent createShadowUser 409 race safely', async () => {
  const { privateKey, jwk } = makeRsaKeypair('k-race');
  const users = new MemoryUsersBackend();
  const mappedId = deriveAuthAppwriteUserId('firebase-buyer-uid-12345');

  const baseCreate = users.createShadowUser.bind(users);
  users.createShadowUser = async (userId, name) => {
    // Simulate another container creating & binding the user right before this write commits.
    users.users.set(mappedId, { $id: mappedId, name, prefs: { firebaseUid: 'firebase-buyer-uid-12345' } });
    users.raceCreateOnce = true;
    return baseCreate(userId, name);
  };

  const handler = createAuthBridgeHandler({
    firebaseProjectId: TEST_PROJECT_ID,
    allowedOrigins: [ALLOWED_ORIGIN],
    jwksProvider: makeJwks([jwk]),
    users,
    rateLimitStore: new MemoryRateLimitStore(),
    now: () => NOW_MS,
  });

  const token = makeJwt({ alg: 'RS256', kid: 'k-race' }, validClaims(), privateKey);
  const capture = makeResponseCapture();
  await handler({
    req: {
      method: 'POST',
      headers: { origin: ALLOWED_ORIGIN, authorization: `Bearer ${token}` },
    },
    res: capture.res,
    log: () => {},
    error: () => {},
  });

  assert.equal(capture.status, 200);
  assert.equal(users.tokenCalls.length, 1);
});

test('auth-bridge enforces request guards, CORS allowlist, and IP/UID rate limiting', async () => {
  const { privateKey, jwk } = makeRsaKeypair('k-rl');
  const jwks = makeJwks([jwk]);
  let currentMs = NOW_MS;

  const handler = createAuthBridgeHandler({
    firebaseProjectId: TEST_PROJECT_ID,
    allowedOrigins: [ALLOWED_ORIGIN],
    jwksProvider: jwks,
    users: new MemoryUsersBackend(),
    rateLimitStore: new MemoryRateLimitStore(),
    ipRateLimitMax: 2,
    ipRateLimitWindowSeconds: 60,
    uidRateLimitMax: 2,
    uidRateLimitWindowSeconds: 3600,
    now: () => currentMs,
  });

  const token = makeJwt({ alg: 'RS256', kid: 'k-rl' }, validClaims(), privateKey);

  // Disallowed origin rejected.
  const badOrigin = makeResponseCapture();
  await handler({
    req: { method: 'POST', headers: { origin: 'https://evil.example', authorization: `Bearer ${token}` } },
    res: badOrigin.res,
    log: () => {},
    error: () => {},
  });
  assert.equal(badOrigin.status, 403);

  // Wrong method rejected.
  const badMethod = makeResponseCapture();
  await handler({
    req: { method: 'GET', headers: { origin: ALLOWED_ORIGIN } },
    res: badMethod.res,
    log: () => {},
    error: () => {},
  });
  assert.equal(badMethod.status, 405);

  // Oversized body rejected before JWKS fetch.
  const hugeBody = makeResponseCapture();
  await handler({
    req: {
      method: 'POST',
      headers: { origin: ALLOWED_ORIGIN, 'content-type': 'application/json', authorization: `Bearer ${token}` },
      bodyRaw: JSON.stringify({ pad: 'a'.repeat(9000) }),
    },
    res: hugeBody.res,
    log: () => {},
    error: () => {},
  });
  assert.equal(hugeBody.status, 413);
  assert.equal(jwks.calls, 0);

  // Trusted x-appwrite-client-ip rate limit trips on 3rd call before JWKS fetch.
  for (let i = 0; i < 2; i += 1) {
    const cap = makeResponseCapture();
    await handler({
      req: {
        method: 'POST',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${token}`,
          'x-appwrite-client-ip': '10.1.2.3',
          'x-forwarded-for': `203.0.113.${i + 1}`,
        },
      },
      res: cap.res,
      log: () => {},
      error: () => {},
    });
    assert.equal(cap.status, 200);
  }
  const callsBeforeThrottle = jwks.calls;
  const ipLimited = makeResponseCapture();
  await handler({
    req: {
      method: 'POST',
      headers: {
        origin: ALLOWED_ORIGIN,
        authorization: `Bearer ${token}`,
        'x-appwrite-client-ip': '10.1.2.3',
        // Rotating spoofed headers MUST NOT bypass the trusted IP limit.
        'x-forwarded-for': '198.51.100.99',
        'x-real-ip': '198.51.100.88',
      },
    },
    res: ipLimited.res,
    log: () => {},
    error: () => {},
  });
  assert.equal(ipLimited.status, 429);
  assert.ok(Number(ipLimited.headers['Retry-After']) > 0);
  assert.equal(jwks.calls, callsBeforeThrottle);

  // Different trusted IP still hits UID rate limit (2 / hour).
  const uidLimited = makeResponseCapture();
  await handler({
    req: {
      method: 'POST',
      headers: {
        origin: ALLOWED_ORIGIN,
        authorization: `Bearer ${token}`,
        'x-appwrite-client-ip': '10.9.9.9',
      },
    },
    res: uidLimited.res,
    log: () => {},
    error: () => {},
  });
  assert.equal(uidLimited.status, 429);

  // Advancing past UID window resets allowance (with a fresh unexpired token).
  currentMs += 3601 * 1000;
  const freshNowSec = Math.floor(currentMs / 1000);
  const freshToken = makeJwt(
    { alg: 'RS256', kid: 'k-rl' },
    validClaims({ iat: freshNowSec - 10, auth_time: freshNowSec - 20, exp: freshNowSec + 3000 }),
    privateKey
  );
  const afterWindow = makeResponseCapture();
  await handler({
    req: {
      method: 'POST',
      headers: {
        origin: ALLOWED_ORIGIN,
        authorization: `Bearer ${freshToken}`,
        'x-appwrite-client-ip': '2001:db8::1',
      },
    },
    res: afterWindow.res,
    log: () => {},
    error: () => {},
  });
  assert.equal(afterWindow.status, 200);
});

test('auth-bridge ignores spoofed IP headers when x-appwrite-client-ip is absent/invalid and enforces UID limit without shared bucket', async () => {
  const { privateKey, jwk } = makeRsaKeypair('k-no-ip');
  const rateLimitStore = new MemoryRateLimitStore();

  const handler = createAuthBridgeHandler({
    firebaseProjectId: TEST_PROJECT_ID,
    allowedOrigins: [ALLOWED_ORIGIN],
    jwksProvider: makeJwks([jwk]),
    users: new MemoryUsersBackend(),
    rateLimitStore,
    ipRateLimitMax: 1,
    ipRateLimitWindowSeconds: 60,
    uidRateLimitMax: 2,
    uidRateLimitWindowSeconds: 3600,
    now: () => NOW_MS,
  });

  const userAToken = makeJwt(
    { alg: 'RS256', kid: 'k-no-ip' },
    validClaims({ sub: 'firebase-user-A' }),
    privateKey
  );
  const userBToken = makeJwt(
    { alg: 'RS256', kid: 'k-no-ip' },
    validClaims({ sub: 'firebase-user-B' }),
    privateKey
  );

  // Missing x-appwrite-client-ip with spoofed headers: must NOT share an 'unknown-ip' bucket.
  const a1 = makeResponseCapture();
  await handler({
    req: {
      method: 'POST',
      headers: {
        origin: ALLOWED_ORIGIN,
        authorization: `Bearer ${userAToken}`,
        'x-forwarded-for': '203.0.113.10',
        'x-real-ip': '203.0.113.11',
      },
    },
    res: a1.res,
    log: () => {},
    error: () => {},
  });
  assert.equal(a1.status, 200);

  // Invalid x-appwrite-client-ip for another user still succeeds (not throttled by user A).
  const b1 = makeResponseCapture();
  await handler({
    req: {
      method: 'POST',
      headers: {
        origin: ALLOWED_ORIGIN,
        authorization: `Bearer ${userBToken}`,
        'x-appwrite-client-ip': 'not-an-ip, 1.2.3.4',
      },
    },
    res: b1.res,
    log: () => {},
    error: () => {},
  });
  assert.equal(b1.status, 200);

  // Only 2 rate-limit rows exist (one per UID, zero IP rows).
  assert.equal(rateLimitStore.rows.size, 2);

  // User A second call succeeds (UID max = 2), third call hits 429 from UID limit.
  const a2 = makeResponseCapture();
  await handler({
    req: {
      method: 'POST',
      headers: { origin: ALLOWED_ORIGIN, authorization: `Bearer ${userAToken}` },
    },
    res: a2.res,
    log: () => {},
    error: () => {},
  });
  assert.equal(a2.status, 200);

  const a3 = makeResponseCapture();
  await handler({
    req: {
      method: 'POST',
      headers: { origin: ALLOWED_ORIGIN, authorization: `Bearer ${userAToken}` },
    },
    res: a3.res,
    log: () => {},
    error: () => {},
  });
  assert.equal(a3.status, 429);
});

test('auth-bridge logs exact failing operation and sanitized category on 500 without leaking secrets', async () => {
  const { privateKey, jwk } = makeRsaKeypair('k-diag');
  const sensitiveEmail = 'secret-buyer@example.com';
  const sensitiveUid = 'firebase-secret-uid-999';
  const sensitiveApiKey = 'standard_super_secret_api_key_xyz';
  const sensitivePassword = 'hunter2-test-password';
  const sensitiveIp = '41.215.99.88';

  const makeUpstreamError = (code: number, type: string, name = 'AppwriteException') => {
    const err = new Error(
      `Failed for ${sensitiveEmail} uid=${sensitiveUid} key=${sensitiveApiKey} pw=${sensitivePassword} ip=${sensitiveIp}`
    ) as Error & { code: number; type: string };
    err.name = name;
    err.code = code;
    err.type = type;
    return err;
  };

  const token = makeJwt(
    { alg: 'RS256', kid: 'k-diag' },
    validClaims({ sub: sensitiveUid }),
    privateKey
  );

  const scenarios: {
    expectedOp: string;
    expectedCategory: string;
    expectedStatus: number;
    expectedType: string;
    headers?: Record<string, string>;
    configure: (deps: { users: MemoryUsersBackend; rl: MemoryRateLimitStore }) => void;
  }[] = [
    {
      expectedOp: 'rate_limit_ip.create_row',
      expectedCategory: 'unauthorized_or_scope',
      expectedStatus: 401,
      expectedType: 'general_unauthorized_scope',
      headers: { 'x-appwrite-client-ip': sensitiveIp },
      configure: ({ rl }) => {
        rl.createRow = async () => {
          throw makeUpstreamError(401, 'general_unauthorized_scope');
        };
      },
    },
    {
      expectedOp: 'rate_limit_uid.get_row',
      expectedCategory: 'not_found',
      expectedStatus: 404,
      expectedType: 'table_not_found',
      configure: ({ rl }) => {
        rl.getRow = async () => {
          throw makeUpstreamError(404, 'table_not_found');
        };
      },
    },
    {
      expectedOp: 'rate_limit_uid.create_row',
      expectedCategory: 'invalid_request_or_schema',
      expectedStatus: 400,
      expectedType: 'row_invalid_structure',
      configure: ({ rl }) => {
        rl.createRow = async () => {
          throw makeUpstreamError(400, 'row_invalid_structure');
        };
      },
    },
    {
      expectedOp: 'users.get',
      expectedCategory: 'unauthorized_or_scope',
      expectedStatus: 401,
      expectedType: 'general_unauthorized_scope',
      configure: ({ users }) => {
        users.getUser = async () => {
          throw makeUpstreamError(401, 'general_unauthorized_scope');
        };
      },
    },
    {
      expectedOp: 'users.create',
      expectedCategory: 'unauthorized_or_scope',
      expectedStatus: 401,
      expectedType: 'user_unauthorized',
      configure: ({ users }) => {
        users.createShadowUser = async () => {
          throw makeUpstreamError(401, 'user_unauthorized');
        };
      },
    },
    {
      expectedOp: 'users.update_prefs',
      expectedCategory: 'upstream_unavailable',
      expectedStatus: 500,
      expectedType: 'general_unknown',
      configure: ({ users }) => {
        users.updatePrefs = async () => {
          throw makeUpstreamError(500, 'general_unknown');
        };
      },
    },
    {
      expectedOp: 'users.create_token',
      expectedCategory: 'unauthorized_or_scope',
      expectedStatus: 401,
      expectedType: 'general_unauthorized_scope',
      configure: ({ users }) => {
        users.createToken = async () => {
          throw makeUpstreamError(401, 'general_unauthorized_scope');
        };
      },
    },
  ];

  for (const s of scenarios) {
    const users = new MemoryUsersBackend();
    const rl = new MemoryRateLimitStore();
    s.configure({ users, rl });

    const errorLogs: string[] = [];
    const handler = createAuthBridgeHandler({
      firebaseProjectId: TEST_PROJECT_ID,
      allowedOrigins: [ALLOWED_ORIGIN],
      jwksProvider: makeJwks([jwk]),
      users,
      rateLimitStore: rl,
      now: () => NOW_MS,
    });

    const capture = makeResponseCapture();
    await handler({
      req: {
        method: 'POST',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${token}`,
          ...(s.headers ?? {}),
        },
      },
      res: capture.res,
      log: () => {},
      error: (m) => errorLogs.push(m),
    });

    assert.equal(capture.status, 500);
    assert.deepEqual(capture.data, { error: 'Authentication bridge failed.' });
    assert.equal(errorLogs.length, 1);

    const parsed = JSON.parse(errorLogs[0]) as Record<string, unknown>;
    assert.equal(parsed.event, 'auth_bridge_internal_error');
    assert.equal(parsed.operation, s.expectedOp);
    assert.equal(parsed.category, s.expectedCategory);
    assert.equal(parsed.upstreamStatus, s.expectedStatus);
    assert.equal(parsed.upstreamType, s.expectedType);
    assert.equal(parsed.errorName, 'AppwriteException');

    // Verify no sensitive data or raw error message ever enters logs.
    const rawLog = errorLogs[0];
    for (const forbidden of [
      token,
      sensitiveEmail,
      sensitiveUid,
      sensitiveApiKey,
      sensitivePassword,
      sensitiveIp,
      'authorization',
    ]) {
      assert.equal(rawLog.toLowerCase().includes(forbidden.toLowerCase()), false, `Log leaked ${forbidden}`);
    }
  }
});

test('createGoogleJwksProvider maps network and JSON-parse errors to 503 AuthBridgeError', async () => {
  const networkProvider = createGoogleJwksProvider({
    fetchImpl: async () => {
      throw new TypeError('fetch failed');
    },
  });
  await assert.rejects(
    () => networkProvider.getKey('k1'),
    (err: unknown) =>
      (err as { status?: number; code?: string }).status === 503 &&
      (err as { code?: string }).code === 'jwks_unavailable'
  );

  const badJsonProvider = createGoogleJwksProvider({
    fetchImpl: async () => new Response('<html>not json</html>', { status: 200 }),
  });
  await assert.rejects(
    () => badJsonProvider.getKey('k1'),
    (err: unknown) =>
      (err as { status?: number; code?: string }).status === 503 &&
      (err as { code?: string }).code === 'jwks_invalid'
  );
});



