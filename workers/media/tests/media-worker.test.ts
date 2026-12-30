import assert from 'node:assert/strict';
import test from 'node:test';
import { uint8ArrayToBase64Url } from '../src/auth';
import { createMediaWorker } from '../src/index';
import type {
  R2BucketLike,
  R2ObjectBodyLike,
  R2ObjectLike,
  R2PutOptionsLike,
  WorkerEnv,
} from '../src/types';

const TEST_PROJECT_ID = 'thrifted-173b8';
const TEST_ORIGIN = 'https://staging.thrifted.invalid';
const TEST_SIGNING_SECRET = 'thrifted-test-signing-secret-at-least-32-bytes';
const TEST_SUPABASE_URL = 'https://staging-project.supabase.invalid';
const TEST_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test_key_only';

const CONV_1_ID = '11111111-1111-4111-8111-111111111111';
const CONV_2_ID = '22222222-2222-4222-8222-222222222222';

function createValidJpegBytes(extraBytes = 32): Uint8Array {
  const bytes = new Uint8Array(12 + extraBytes);
  bytes.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01], 0);
  bytes[bytes.length - 2] = 0xff;
  bytes[bytes.length - 1] = 0xd9;
  return bytes;
}

function createValidPngBytes(): Uint8Array {
  const bytes = new Uint8Array(32);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  return bytes;
}

function createValidWebpBytes(totalLength = 32): Uint8Array {
  const bytes = new Uint8Array(totalLength);
  bytes.set([0x52, 0x49, 0x46, 0x46], 0);
  const riffSize = totalLength - 8;
  bytes[4] = riffSize & 0xff;
  bytes[5] = (riffSize >> 8) & 0xff;
  bytes[6] = (riffSize >> 16) & 0xff;
  bytes[7] = (riffSize >> 24) & 0xff;
  bytes.set([0x57, 0x45, 0x42, 0x50], 8);
  return bytes;
}

function createMemoryR2Bucket(): R2BucketLike & {
  store: Map<string, { bytes: Uint8Array; meta: R2ObjectLike }>;
} {
  const store = new Map<string, { bytes: Uint8Array; meta: R2ObjectLike }>();

  return {
    store,
    async put(
      key: string,
      value:
        | ArrayBuffer
        | ArrayBufferView<ArrayBuffer>
        | ReadableStream<Uint8Array<ArrayBuffer>>
        | string
        | Blob,
      options?: R2PutOptionsLike
    ) {
      let raw: Uint8Array;
      if (value instanceof Uint8Array) {
        raw = value;
      } else if (value instanceof ArrayBuffer) {
        raw = new Uint8Array(value);
      } else if (typeof value === 'string') {
        raw = new TextEncoder().encode(value);
      } else if (value instanceof Blob) {
        raw = new Uint8Array(await value.arrayBuffer());
      } else if (ArrayBuffer.isView(value)) {
        raw = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
      } else {
        raw = new Uint8Array(await new Response(value).arrayBuffer());
      }
      const bytes = new Uint8Array(new ArrayBuffer(raw.byteLength));
      bytes.set(raw);

      const meta: R2ObjectLike = {
        key,
        size: bytes.byteLength,
        etag: `"etag-${key.slice(-8)}"`,
        httpEtag: `"etag-${key.slice(-8)}"`,
        uploaded: new Date(),
        httpMetadata: options?.httpMetadata,
        customMetadata: options?.customMetadata,
      };
      store.set(key, { bytes, meta });
      return meta;
    },

    async head(key: string) {
      return store.get(key)?.meta ?? null;
    },

    async get(key: string): Promise<R2ObjectBodyLike | null> {
      const entry = store.get(key);
      if (!entry) return null;
      const copy = new Uint8Array(new ArrayBuffer(entry.bytes.byteLength));
      copy.set(entry.bytes);
      return {
        ...entry.meta,
        body: new ReadableStream<Uint8Array<ArrayBuffer>>({
          start(controller) {
            controller.enqueue(copy);
            controller.close();
          },
        }),
        async arrayBuffer() {
          return copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength);
        },
      };
    },

    async delete(keys: string | string[]) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) {
        store.delete(k);
      }
    },
  };
}

async function generateRsaTestKeyPair(kid: string) {
  const keyPair = (await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  )) as CryptoKeyPair;

  const publicJwk = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as JsonWebKey;
  return {
    kid,
    privateKey: keyPair.privateKey,
    publicJwk: {
      ...publicJwk,
      kid,
      alg: 'RS256',
      use: 'sig',
    },
  };
}

async function signTestJwt(params: {
  privateKey: CryptoKey;
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
}): Promise<string> {
  const encodeJson = (obj: Record<string, unknown>) =>
    uint8ArrayToBase64Url(new TextEncoder().encode(JSON.stringify(obj)));
  const encodedHeader = encodeJson(params.header);
  const encodedPayload = encodeJson(params.payload);
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const sigBuf = await crypto.subtle.sign(
    { name: 'RSASSA-PKCS1-v1_5' },
    params.privateKey,
    new TextEncoder().encode(signingInput)
  );
  return `${signingInput}.${uint8ArrayToBase64Url(new Uint8Array(sigBuf))}`;
}

function decodeJwtSubWithoutVerify(jwt: string): string | null {
  try {
    const part = jwt.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))) as {
      sub?: unknown;
    };
    return typeof json.sub === 'string' ? json.sub : null;
  } catch {
    return null;
  }
}

async function createHarness() {
  let clockMs = 1_750_000_000_000;
  const primaryKey = await generateRsaTestKeyPair('kid-primary');
  const rotatedKey = await generateRsaTestKeyPair('kid-rotated');
  let activeJwks: Record<string, unknown>[] = [primaryKey.publicJwk];
  let jwksFetchCount = 0;

  // Simulated Supabase marketplace_conversations table protected by Firebase-JWT RLS
  const conversations = new Map<string, { id: string; buyer_uid: string; seller_uid: string }>([
    [CONV_1_ID, { id: CONV_1_ID, buyer_uid: 'buyer_uid_1', seller_uid: 'seller_uid_1' }],
    [CONV_2_ID, { id: CONV_2_ID, buyer_uid: 'outsider_uid', seller_uid: 'seller_uid_1' }],
  ]);
  const authorizedSellerUids = new Set<string>(['current_store_owner_uid']);
  const adminUids = new Set<string>(['super_admin_readonly_uid']);
  const supabaseCalls: { url: string; apikey: string | null; auth: string | null }[] = [];

  const worker = createMediaWorker({
    nowMs: () => clockMs,
    fetchFn: async (input, init) => {
      const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

      if (urlStr.startsWith('https://www.googleapis.com/')) {
        jwksFetchCount += 1;
        return new Response(JSON.stringify({ keys: activeJwks }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=300',
          },
        });
      }

      if (urlStr.startsWith(`${TEST_SUPABASE_URL}/rest/v1/marketplace_conversations`)) {
        const headers = new Headers(init?.headers);
        const apikey = headers.get('apikey');
        const auth = headers.get('authorization');
        supabaseCalls.push({ url: urlStr, apikey, auth });

        if (apikey !== TEST_SUPABASE_PUBLISHABLE_KEY || !auth?.startsWith('Bearer ')) {
          return new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 });
        }

        const callerUid = decodeJwtSubWithoutVerify(auth.slice('Bearer '.length));
        const parsed = new URL(urlStr);
        const idFilter = parsed.searchParams.get('id')?.replace(/^eq\./, '') ?? '';
        const row = conversations.get(idFilter);

        // Emulate RLS policy: participants, authorised store owner, and read-only admin
        if (
          row &&
          callerUid &&
          (row.buyer_uid === callerUid ||
            row.seller_uid === callerUid ||
            (authorizedSellerUids.has(callerUid) && row.buyer_uid !== callerUid) ||
            adminUids.has(callerUid))
        ) {
          return new Response(JSON.stringify([row]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (urlStr === `${TEST_SUPABASE_URL}/rest/v1/rpc/is_thrifted_authorized_seller`) {
        const headers = new Headers(init?.headers);
        const apikey = headers.get('apikey');
        const auth = headers.get('authorization');
        supabaseCalls.push({ url: urlStr, apikey, auth });

        if (apikey !== TEST_SUPABASE_PUBLISHABLE_KEY || !auth?.startsWith('Bearer ')) {
          return new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 });
        }

        const callerUid = decodeJwtSubWithoutVerify(auth.slice('Bearer '.length));
        return new Response(JSON.stringify(Boolean(callerUid && authorizedSellerUids.has(callerUid))), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      throw new Error(`Unexpected outbound fetch URL in test: ${urlStr}`);
    },
  });

  const bucket = createMemoryR2Bucket();
  const env: WorkerEnv = {
    MEDIA_BUCKET: bucket,
    FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
    ALLOWED_ORIGINS: TEST_ORIGIN,
    MAX_UPLOAD_BYTES: String(5 * 1024 * 1024),
    SIGNED_URL_TTL_SECONDS: '300',
    MEDIA_SIGNING_SECRET: TEST_SIGNING_SECRET,
    SUPABASE_URL: TEST_SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: TEST_SUPABASE_PUBLISHABLE_KEY,
  };

  const makeToken = async (
    uid = 'seller_uid_1',
    overrides: Partial<{
      iss: string;
      aud: string;
      exp: number;
      iat: number;
      sub: string;
      alg: string;
      kid: string;
      privateKey: CryptoKey;
    }> = {}
  ) => {
    const nowSec = Math.floor(clockMs / 1000);
    return signTestJwt({
      privateKey: overrides.privateKey ?? primaryKey.privateKey,
      header: {
        alg: overrides.alg ?? 'RS256',
        typ: 'JWT',
        kid: overrides.kid ?? primaryKey.kid,
      },
      payload: {
        iss: overrides.iss ?? `https://securetoken.google.com/${TEST_PROJECT_ID}`,
        aud: overrides.aud ?? TEST_PROJECT_ID,
        sub: overrides.sub !== undefined ? overrides.sub : uid,
        user_id: overrides.sub !== undefined ? overrides.sub : uid,
        auth_time: nowSec - 10,
        iat: overrides.iat ?? nowSec - 5,
        exp: overrides.exp ?? nowSec + 3600,
      },
    });
  };

  return {
    worker,
    bucket,
    env,
    conversations,
    supabaseCalls,
    primaryKey,
    rotatedKey,
    makeToken,
    advanceClockSeconds(sec: number) {
      clockMs += sec * 1000;
    },
    enableRotatedKey() {
      activeJwks = [primaryKey.publicJwk, rotatedKey.publicJwk];
    },
    getJwksFetchCount() {
      return jwksFetchCount;
    },
  };
}

function buildUploadRequest(params: {
  token?: string;
  origin?: string;
  bytes: Uint8Array;
  mimeType: string;
  filename?: string;
  purpose?: string;
  conversationId?: string;
  extraFields?: Record<string, string>;
  ip?: string;
}): Request {
  const form = new FormData();
  if (params.purpose !== undefined) {
    form.set('purpose', params.purpose);
  }
  if (params.conversationId !== undefined) {
    form.set('conversationId', params.conversationId);
  }
  if (params.extraFields) {
    for (const [k, v] of Object.entries(params.extraFields)) {
      form.set(k, v);
    }
  }
  const copy = new Uint8Array(params.bytes.byteLength);
  copy.set(params.bytes);
  form.set(
    'file',
    new File([copy.buffer], params.filename ?? 'upload.webp', { type: params.mimeType })
  );

  const headers = new Headers();
  if (params.token) {
    headers.set('Authorization', `Bearer ${params.token}`);
  }
  if (params.origin) {
    headers.set('Origin', params.origin);
  }
  if (params.ip) {
    headers.set('CF-Connecting-IP', params.ip);
  }

  return new Request('https://media.staging.invalid/v1/media', {
    method: 'POST',
    headers,
    body: form,
  });
}

test('verifies valid Firebase RS256 ID tokens, caches JWKS, and handles key rotation', async () => {
  const h = await createHarness();
  const token1 = await h.makeToken('buyer_uid_1');
  const token2 = await h.makeToken('buyer_uid_2');

  const res1 = await h.worker.fetch(
    buildUploadRequest({
      token: token1,
      origin: TEST_ORIGIN,
      bytes: createValidWebpBytes(),
      mimeType: 'image/webp',
      purpose: 'listings',
    }),
    h.env
  );
  assert.equal(res1.status, 201);
  assert.equal(h.getJwksFetchCount(), 1);

  const res2 = await h.worker.fetch(
    buildUploadRequest({
      token: token2,
      origin: TEST_ORIGIN,
      bytes: createValidPngBytes(),
      mimeType: 'image/png',
      purpose: 'avatars',
    }),
    h.env
  );
  assert.equal(res2.status, 201);
  assert.equal(h.getJwksFetchCount(), 1);

  h.enableRotatedKey();
  const rotatedToken = await h.makeToken('buyer_uid_3', {
    kid: h.rotatedKey.kid,
    privateKey: h.rotatedKey.privateKey,
  });
  const res3 = await h.worker.fetch(
    buildUploadRequest({
      token: rotatedToken,
      origin: TEST_ORIGIN,
      bytes: createValidJpegBytes(),
      mimeType: 'image/jpeg',
      purpose: 'listings',
    }),
    h.env
  );
  assert.equal(res3.status, 201);
  assert.equal(h.getJwksFetchCount(), 2);
});

test('rejects expired, wrong-issuer, wrong-audience, bad-sub, tampered, and non-RS256 tokens', async () => {
  const h = await createHarness();
  const nowSec = 1_750_000_000;

  const invalidCases: { label: string; token: string }[] = [
    { label: 'expired', token: await h.makeToken('u1', { exp: nowSec - 1 }) },
    {
      label: 'wrong issuer',
      token: await h.makeToken('u1', { iss: 'https://securetoken.google.com/other-project' }),
    },
    { label: 'wrong audience', token: await h.makeToken('u1', { aud: 'other-project' }) },
    { label: 'empty sub', token: await h.makeToken('', { sub: '' }) },
    { label: 'traversal sub', token: await h.makeToken('../admin', { sub: '../admin' }) },
    { label: 'non-RS256 alg', token: await h.makeToken('u1', { alg: 'HS256' }) },
  ];

  const validToken = await h.makeToken('u1');
  const [hdr, pay, sig] = validToken.split('.');
  invalidCases.push({ label: 'tampered signature', token: `${hdr}.${pay}.${sig!.slice(0, -4)}AAAA` });

  for (const c of invalidCases) {
    const res = await h.worker.fetch(
      buildUploadRequest({
        token: c.token,
        origin: TEST_ORIGIN,
        bytes: createValidWebpBytes(),
        mimeType: 'image/webp',
        purpose: 'listings',
      }),
      h.env
    );
    assert.equal(res.status, 401, `Expected 401 for ${c.label}, got ${res.status}`);
  }
});

test('enforces strict image MIME allowlist, magic bytes, file sizes, and server-generated keys', async () => {
  const h = await createHarness();
  const token = await h.makeToken('seller_uid_1');

  // Disallowed MIME type -> 415
  const svgRes = await h.worker.fetch(
    buildUploadRequest({
      token,
      origin: TEST_ORIGIN,
      bytes: new TextEncoder().encode('<svg onload="alert(1)"></svg>'),
      mimeType: 'image/svg+xml',
      filename: 'xss.svg',
      purpose: 'listings',
    }),
    h.env
  );
  assert.equal(svgRes.status, 415);

  // Spoofed MIME -> 400
  const spoofedRes = await h.worker.fetch(
    buildUploadRequest({
      token,
      origin: TEST_ORIGIN,
      bytes: new TextEncoder().encode('<html><script>alert(1)</script></html>'),
      mimeType: 'image/jpeg',
      purpose: 'listings',
    }),
    h.env
  );
  assert.equal(spoofedRes.status, 400);

  // Mismatched MIME vs magic bytes -> 400
  const mismatchRes = await h.worker.fetch(
    buildUploadRequest({
      token,
      origin: TEST_ORIGIN,
      bytes: createValidPngBytes(),
      mimeType: 'image/webp',
      purpose: 'listings',
    }),
    h.env
  );
  assert.equal(mismatchRes.status, 400);

  // Rejects client-supplied key/path -> 400
  const clientPathRes = await h.worker.fetch(
    buildUploadRequest({
      token,
      origin: TEST_ORIGIN,
      bytes: createValidWebpBytes(),
      mimeType: 'image/webp',
      purpose: 'listings',
      extraFields: { key: 'other_user/listings/custom.webp' },
    }),
    h.env
  );
  assert.equal(clientPathRes.status, 400);

  // Oversized file -> 413
  const bigRes = await h.worker.fetch(
    buildUploadRequest({
      token,
      origin: TEST_ORIGIN,
      bytes: createValidWebpBytes(2048),
      mimeType: 'image/webp',
      purpose: 'listings',
    }),
    { ...h.env, MAX_UPLOAD_BYTES: '1024' }
  );
  assert.equal(bigRes.status, 413);

  // Message upload without conversationId -> 400
  const missingConvRes = await h.worker.fetch(
    buildUploadRequest({
      token,
      origin: TEST_ORIGIN,
      bytes: createValidWebpBytes(),
      mimeType: 'image/webp',
      purpose: 'messages',
    }),
    h.env
  );
  assert.equal(missingConvRes.status, 400);

  // Valid message upload verifies conversation participation and encodes conversationId in server key
  const okMsgUpload = await h.worker.fetch(
    buildUploadRequest({
      token,
      origin: TEST_ORIGIN,
      bytes: createValidWebpBytes(),
      mimeType: 'image/webp',
      purpose: 'messages',
      conversationId: CONV_1_ID,
      filename: '../../hack.png',
    }),
    h.env
  );
  assert.equal(okMsgUpload.status, 201);
  const msgPayload = (await okMsgUpload.json()) as {
    ok: boolean;
    key: string;
    conversationId: string;
    url: string | null;
    signedUrl: string | null;
  };
  assert.equal(msgPayload.ok, true);
  assert.equal(msgPayload.conversationId, CONV_1_ID);
  assert.equal(msgPayload.url, null);
  assert.equal(msgPayload.signedUrl, null);
  assert.match(
    msgPayload.key,
    new RegExp(
      `^seller_uid_1/messages/${CONV_1_ID}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.webp$`
    )
  );
});

test('allows public listing and avatar retrieval without authentication while keeping R2 private', async () => {
  const h = await createHarness();
  const sellerToken = await h.makeToken('seller_uid_1');
  const listingBytes = createValidWebpBytes();
  const avatarBytes = createValidPngBytes();

  // Upload listing image
  const listingUp = await h.worker.fetch(
    buildUploadRequest({
      token: sellerToken,
      origin: TEST_ORIGIN,
      bytes: listingBytes,
      mimeType: 'image/webp',
      purpose: 'listings',
    }),
    h.env
  );
  assert.equal(listingUp.status, 201);
  const listingData = (await listingUp.json()) as { key: string; url: string };
  assert.ok(listingData.url.endsWith(`/v1/media/${listingData.key}`));

  // Public listing retrieval WITHOUT Authorization header or signed URL -> 200
  const publicListingGet = await h.worker.fetch(new Request(listingData.url, { method: 'GET' }), h.env);
  assert.equal(publicListingGet.status, 200);
  assert.equal(publicListingGet.headers.get('content-type'), 'image/webp');
  assert.equal(publicListingGet.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(publicListingGet.headers.get('content-security-policy'), "default-src 'none'; sandbox");
  assert.deepEqual(new Uint8Array(await publicListingGet.arrayBuffer()), listingBytes);

  // Upload avatar image
  const avatarUp = await h.worker.fetch(
    buildUploadRequest({
      token: sellerToken,
      origin: TEST_ORIGIN,
      bytes: avatarBytes,
      mimeType: 'image/png',
      purpose: 'avatars',
    }),
    h.env
  );
  assert.equal(avatarUp.status, 201);
  const avatarData = (await avatarUp.json()) as { key: string; url: string };

  // Public avatar retrieval WITHOUT Authorization header or signed URL -> 200
  const publicAvatarGet = await h.worker.fetch(new Request(avatarData.url, { method: 'GET' }), h.env);
  assert.equal(publicAvatarGet.status, 200);
  assert.equal(publicAvatarGet.headers.get('content-type'), 'image/png');
  assert.deepEqual(new Uint8Array(await publicAvatarGet.arrayBuffer()), avatarBytes);

  // Non-public purpose ('media') must NOT be publicly retrievable -> 401
  const privateMediaUp = await h.worker.fetch(
    buildUploadRequest({
      token: sellerToken,
      origin: TEST_ORIGIN,
      bytes: createValidJpegBytes(),
      mimeType: 'image/jpeg',
      purpose: 'media',
    }),
    h.env
  );
  assert.equal(privateMediaUp.status, 201);
  const privateMediaData = (await privateMediaUp.json()) as { key: string };
  const anonPrivateGet = await h.worker.fetch(
    new Request(`https://media.staging.invalid/v1/media/${privateMediaData.key}`, {
      method: 'GET',
    }),
    h.env
  );
  assert.equal(anonPrivateGet.status, 401);
});

test('keeps chat attachments private, verifies Supabase conversation participation for sender and recipient, and enforces expiration & cross-conversation isolation', async () => {
  const h = await createHarness();
  const sellerToken = await h.makeToken('seller_uid_1');
  const buyerToken = await h.makeToken('buyer_uid_1');
  const outsiderToken = await h.makeToken('outsider_uid');
  const attachmentBytes = createValidPngBytes();

  // Seller uploads chat attachment for CONV_1_ID
  const uploadRes = await h.worker.fetch(
    buildUploadRequest({
      token: sellerToken,
      origin: TEST_ORIGIN,
      bytes: attachmentBytes,
      mimeType: 'image/png',
      purpose: 'messages',
      conversationId: CONV_1_ID,
    }),
    h.env
  );
  assert.equal(uploadRes.status, 201);
  const uploaded = (await uploadRes.json()) as { key: string };
  const objectUrl = `https://media.staging.invalid/v1/media/${uploaded.key}`;

  // 1. Anonymous retrieval of messages/ object is denied -> 401
  const anonGet = await h.worker.fetch(new Request(objectUrl, { method: 'GET' }), h.env);
  assert.equal(anonGet.status, 401);

  // 2. Raw owner Bearer GET without signed URL is also denied (must go through participant-verified signing)
  const rawOwnerGet = await h.worker.fetch(
    new Request(objectUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${sellerToken}` },
    }),
    h.env
  );
  assert.equal(rawOwnerGet.status, 401);

  // 3. Recipient participant (buyer_uid_1, non-owner!) receives a valid signed retrieval URL via Supabase check
  const buyerSignRes = await h.worker.fetch(
    new Request('https://media.staging.invalid/v1/media/sign', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${buyerToken}`,
        Origin: TEST_ORIGIN,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ key: uploaded.key, conversationId: CONV_1_ID, ttlSeconds: 120 }),
    }),
    h.env
  );
  assert.equal(buyerSignRes.status, 200);
  const buyerSigned = (await buyerSignRes.json()) as { signedUrl: string; expiresAt: number };

  // Verify Supabase request used publishable key + buyer's Firebase JWT (never service_role)
  const lastSupabaseCall = h.supabaseCalls[h.supabaseCalls.length - 1];
  assert.equal(lastSupabaseCall?.apikey, TEST_SUPABASE_PUBLISHABLE_KEY);
  assert.equal(lastSupabaseCall?.auth, `Bearer ${buyerToken}`);

  const recipientFetch = await h.worker.fetch(new Request(buyerSigned.signedUrl, { method: 'GET' }), h.env);
  assert.equal(recipientFetch.status, 200);
  assert.equal(recipientFetch.headers.get('cache-control'), 'private, no-store');
  assert.equal(recipientFetch.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(new Uint8Array(await recipientFetch.arrayBuffer()), attachmentBytes);

  // 4. Sender participant (seller_uid_1) can also retrieve via signed URL
  const sellerSignRes = await h.worker.fetch(
    new Request('https://media.staging.invalid/v1/media/sign', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${sellerToken}`,
        Origin: TEST_ORIGIN,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ key: uploaded.key }),
    }),
    h.env
  );
  assert.equal(sellerSignRes.status, 200);
  const sellerSigned = (await sellerSignRes.json()) as { signedUrl: string };
  const senderFetch = await h.worker.fetch(new Request(sellerSigned.signedUrl, { method: 'GET' }), h.env);
  assert.equal(senderFetch.status, 200);

  // 5. Non-participant (outsider_uid) is denied a signed URL -> 403
  const outsiderSignRes = await h.worker.fetch(
    new Request('https://media.staging.invalid/v1/media/sign', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${outsiderToken}`,
        Origin: TEST_ORIGIN,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ key: uploaded.key, conversationId: CONV_1_ID }),
    }),
    h.env
  );
  assert.equal(outsiderSignRes.status, 403);

  // 6. Cross-conversation request (outsider is a participant in CONV_2_ID, tries to sign CONV_1_ID key) -> 403
  const crossConvSignRes = await h.worker.fetch(
    new Request('https://media.staging.invalid/v1/media/sign', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${outsiderToken}`,
        Origin: TEST_ORIGIN,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ key: uploaded.key, conversationId: CONV_2_ID }),
    }),
    h.env
  );
  assert.equal(crossConvSignRes.status, 403);

  // 7. Object ownership alone does NOT authorize access if Supabase no longer lists owner as participant
  h.conversations.delete(CONV_1_ID);
  const ownerRemovedSignRes = await h.worker.fetch(
    new Request('https://media.staging.invalid/v1/media/sign', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${sellerToken}`,
        Origin: TEST_ORIGIN,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ key: uploaded.key }),
    }),
    h.env
  );
  assert.equal(ownerRemovedSignRes.status, 403);

  // 8. Expired signed URL is rejected -> 403
  h.advanceClockSeconds(125);
  const expiredGet = await h.worker.fetch(new Request(buyerSigned.signedUrl, { method: 'GET' }), h.env);
  assert.equal(expiredGet.status, 403);

  // 9. Rejects any Supabase service_role key configuration -> 500
  const serviceRolePayload = uint8ArrayToBase64Url(
    new TextEncoder().encode(JSON.stringify({ role: 'service_role' }))
  );
  const serviceRoleEnv: WorkerEnv = {
    ...h.env,
    SUPABASE_PUBLISHABLE_KEY: `hdr.${serviceRolePayload}.sig`,
  };
  h.conversations.set(CONV_1_ID, {
    id: CONV_1_ID,
    buyer_uid: 'buyer_uid_1',
    seller_uid: 'seller_uid_1',
  });
  const freshBuyerToken = await h.makeToken('buyer_uid_1');
  const misconfiguredRes = await h.worker.fetch(
    new Request('https://media.staging.invalid/v1/media/sign', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${freshBuyerToken}`,
        Origin: TEST_ORIGIN,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ key: uploaded.key }),
    }),
    serviceRoleEnv
  );
  assert.equal(misconfiguredRes.status, 500);
});

test('enforces ownership on deletion even for conversation participants and rejects traversal', async () => {
  const h = await createHarness();
  const sellerToken = await h.makeToken('seller_uid_1');
  const buyerToken = await h.makeToken('buyer_uid_1');

  const uploadRes = await h.worker.fetch(
    buildUploadRequest({
      token: sellerToken,
      origin: TEST_ORIGIN,
      bytes: createValidPngBytes(),
      mimeType: 'image/png',
      purpose: 'messages',
      conversationId: CONV_1_ID,
    }),
    h.env
  );
  assert.equal(uploadRes.status, 201);
  const uploaded = (await uploadRes.json()) as { key: string };
  const objectUrl = `https://media.staging.invalid/v1/media/${uploaded.key}`;

  // Cross-user deletion (even by conversation participant buyer_uid_1) remains forbidden -> 403
  const buyerDel = await h.worker.fetch(
    new Request(objectUrl, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${buyerToken}`, Origin: TEST_ORIGIN },
    }),
    h.env
  );
  assert.equal(buyerDel.status, 403);
  assert.ok(h.bucket.store.has(uploaded.key));

  // Traversal deletion -> 400
  const traversalDel = await h.worker.fetch(
    new Request('https://media.staging.invalid/v1/media/seller_uid_1/../buyer_uid_1/x.png', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${sellerToken}`, Origin: TEST_ORIGIN },
    }),
    h.env
  );
  assert.equal(traversalDel.status, 400);

  // Owner deletion -> 200, second delete -> 404
  const ownerDel = await h.worker.fetch(
    new Request(objectUrl, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${sellerToken}`, Origin: TEST_ORIGIN },
    }),
    h.env
  );
  assert.equal(ownerDel.status, 200);
  assert.equal(h.bucket.store.has(uploaded.key), false);

  const secondDel = await h.worker.fetch(
    new Request(objectUrl, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${sellerToken}`, Origin: TEST_ORIGIN },
    }),
    h.env
  );
  assert.equal(secondDel.status, 404);
});

test('enforces strict CORS origin allowlist, method validation, rate limiting, and safe error handling', async () => {
  const h = await createHarness();
  const token = await h.makeToken('rate_user');

  const okPreflight = await h.worker.fetch(
    new Request('https://media.staging.invalid/v1/media', {
      method: 'OPTIONS',
      headers: { Origin: TEST_ORIGIN },
    }),
    h.env
  );
  assert.equal(okPreflight.status, 204);
  assert.equal(okPreflight.headers.get('access-control-allow-origin'), TEST_ORIGIN);
  assert.notEqual(okPreflight.headers.get('access-control-allow-origin'), '*');

  const badPreflight = await h.worker.fetch(
    new Request('https://media.staging.invalid/v1/media', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil-site.example' },
    }),
    h.env
  );
  assert.equal(badPreflight.status, 403);

  const badOriginUpload = await h.worker.fetch(
    buildUploadRequest({
      token,
      origin: 'https://evil-site.example',
      bytes: createValidWebpBytes(),
      mimeType: 'image/webp',
      purpose: 'listings',
    }),
    h.env
  );
  assert.equal(badOriginUpload.status, 403);

  const putRes = await h.worker.fetch(
    new Request('https://media.staging.invalid/v1/media', { method: 'PUT' }),
    h.env
  );
  assert.equal(putRes.status, 405);
  assert.ok(putRes.headers.get('allow')?.includes('POST'));

  for (let i = 0; i < 20; i += 1) {
    const res = await h.worker.fetch(
      buildUploadRequest({
        token,
        origin: TEST_ORIGIN,
        bytes: createValidWebpBytes(),
        mimeType: 'image/webp',
        purpose: 'listings',
        ip: '198.51.100.10',
      }),
      h.env
    );
    assert.equal(res.status, 201, `Upload #${i + 1} should succeed`);
  }

  const throttled = await h.worker.fetch(
    buildUploadRequest({
      token,
      origin: TEST_ORIGIN,
      bytes: createValidWebpBytes(),
      mimeType: 'image/webp',
      purpose: 'listings',
      ip: '198.51.100.10',
    }),
    h.env
  );
  assert.equal(throttled.status, 429);
  assert.ok(Number(throttled.headers.get('retry-after')) >= 1);

  const failingEnv: WorkerEnv = {
    ...h.env,
    MEDIA_BUCKET: {
      ...h.bucket,
      async put() {
        throw new Error('SECRET_INTERNAL_R2_CREDENTIAL_STACK');
      },
    },
  };
  const otherUserToken = await h.makeToken('unthrottled_user');
  const errRes = await h.worker.fetch(
    buildUploadRequest({
      token: otherUserToken,
      origin: TEST_ORIGIN,
      bytes: createValidWebpBytes(),
      mimeType: 'image/webp',
      purpose: 'listings',
      ip: '198.51.100.11',
    }),
    failingEnv
  );
  assert.equal(errRes.status, 500);
  const errBody = await errRes.text();
  assert.equal(errBody.includes('SECRET_INTERNAL_R2_CREDENTIAL_STACK'), false);
});

test('allows authorised store owner to sign historical conversation attachments while denying read-only super admin', async () => {
  const h = await createHarness();
  const buyerToken = await h.makeToken('buyer_uid_1');
  const ownerToken = await h.makeToken('current_store_owner_uid');
  const adminToken = await h.makeToken('super_admin_readonly_uid');
  const attachmentBytes = createValidPngBytes();

  // Buyer uploads attachment inside historical conversation referencing former seller_uid_1.
  const uploadRes = await h.worker.fetch(
    buildUploadRequest({
      token: buyerToken,
      origin: TEST_ORIGIN,
      bytes: attachmentBytes,
      mimeType: 'image/png',
      purpose: 'messages',
      conversationId: CONV_1_ID,
    }),
    h.env
  );
  assert.equal(uploadRes.status, 201);
  const uploaded = (await uploadRes.json()) as { key: string };

  // Authorised store owner passes RLS and is_thrifted_authorized_seller() RPC -> 200
  const ownerSignRes = await h.worker.fetch(
    new Request('https://media.staging.invalid/v1/media/sign', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
        Origin: TEST_ORIGIN,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ key: uploaded.key, conversationId: CONV_1_ID }),
    }),
    h.env
  );
  assert.equal(ownerSignRes.status, 200);
  const ownerSigned = (await ownerSignRes.json()) as { signedUrl: string };
  const ownerFetch = await h.worker.fetch(new Request(ownerSigned.signedUrl, { method: 'GET' }), h.env);
  assert.equal(ownerFetch.status, 200);
  assert.deepEqual(new Uint8Array(await ownerFetch.arrayBuffer()), attachmentBytes);

  // Read-only Super Admin passes RLS SELECT but fails is_thrifted_authorized_seller() -> 403
  const adminSignRes = await h.worker.fetch(
    new Request('https://media.staging.invalid/v1/media/sign', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        Origin: TEST_ORIGIN,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ key: uploaded.key, conversationId: CONV_1_ID }),
    }),
    h.env
  );
  assert.equal(adminSignRes.status, 403);
});
