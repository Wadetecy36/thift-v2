import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { TablesInsert, TablesUpdate } from '../src/types/database.types';
import {
  createMediaClient,
  MAX_MEDIA_UPLOAD_BYTES,
  MediaClientError,
  normalizeMediaMime,
  readMediaWorkerBaseUrl,
  validateMediaFile,
} from '../src/lib/media/client';
import {
  removeListingMediaObjects,
  resolveProductImageUrls,
} from '../src/lib/supabase/storage';
import {
  createInventoryService,
  type AdminInventoryItem,
  type DbCategory,
  type InventoryBackend,
} from '../src/lib/supabase/inventory';
import {
  createSellerListingService,
  type SellerListingBackend,
  type SellerListingRecord,
} from '../src/lib/supabase/sellerListings';
import {
  createProfileService,
  type UserProfile,
} from '../src/lib/supabase/profile';
import {
  createSupabaseMessagingService,
  type DbMarketplaceConversationRow,
  type DbMarketplaceMessageRow,
  type SupabaseMessagingBackend,
} from '../src/lib/supabase/messaging';

const UID_A = 'firebase-seller-uid-a';
const UID_B = 'firebase-buyer-uid-b';
const LISTING_ID = '11111111-1111-4111-8111-111111111111';
const CATEGORY_ID = '22222222-2222-4222-8222-222222222222';
const CONV_A = '33333333-3333-4333-8333-333333333333';
const CONV_B = '44444444-4444-4444-8444-444444444444';
const OBJ_UUID_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OBJ_UUID_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const TEST_MEDIA_WORKER_URL = 'https://media.staging.invalid';
process.env.VITE_MEDIA_WORKER_URL = TEST_MEDIA_WORKER_URL;

function createTestMediaClient(options: Parameters<typeof createMediaClient>[0] = {}) {
  return createMediaClient({ baseUrl: TEST_MEDIA_WORKER_URL, ...options });
}

function makeMockFile(
  name: string,
  type: string,
  sizeBytes = 1024,
  lastModified = 1700000000
): Blob & { name: string; lastModified: number } {
  const bytes = new Uint8Array(Math.min(sizeBytes, 64));
  const blob = new Blob([bytes], { type });
  Object.defineProperty(blob, 'size', { value: sizeBytes });
  return Object.assign(blob, { name, lastModified });
}

function jsonResponse(body: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...(headers ?? {}),
    },
  });
}

test('uploads listing image to Cloudflare Worker with Firebase Bearer token and returns public URL', async () => {
  const calls: { url: string; method: string; auth: string | null; purpose: unknown }[] = [];
  const key = `${UID_A}/listings/${OBJ_UUID_1}.webp`;

  const client = createTestMediaClient({
    authProvider: {
      async getIdToken() {
        return 'firebase-token-1';
      },
    },
    fetchFn: async (input, init) => {
      const form = init?.body as FormData;
      const headers = new Headers(init?.headers);
      calls.push({
        url: String(input),
        method: init?.method ?? 'GET',
        auth: headers.get('Authorization'),
        purpose: form.get('purpose'),
      });
      return jsonResponse(
        {
          ok: true,
          key,
          purpose: 'listings',
          conversationId: null,
          contentType: 'image/webp',
          sizeBytes: 2048,
          uploadedAt: '2026-12-25T10:00:00.000Z',
          url: `${TEST_MEDIA_WORKER_URL}/v1/media/${key}`,
        },
        201
      );
    },
  });

  const file = makeMockFile('jacket.webp', 'image/webp', 2048);
  const uploaded = await client.uploadListingImage(file);

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.url, `${TEST_MEDIA_WORKER_URL}/v1/media`);
  assert.equal(calls[0]?.method, 'POST');
  assert.equal(calls[0]?.auth, 'Bearer firebase-token-1');
  assert.equal(calls[0]?.purpose, 'listings');
  assert.equal(uploaded.key, key);
  assert.equal(uploaded.url, `${TEST_MEDIA_WORKER_URL}/v1/media/${key}`);
});

test('resolves mixed R2 listing keys and legacy Supabase Storage paths without re-signing R2 objects', async () => {
  const r2Key = `${UID_A}/listings/${OBJ_UUID_1}.png`;
  const legacyPath = `${UID_A}/${LISTING_ID}/${OBJ_UUID_2}.webp`;
  const signerCalls: string[][] = [];

  const resolved = await resolveProductImageUrls(
    [r2Key, legacyPath],
    async (paths) => {
      signerCalls.push([...paths]);
      return new Map([[legacyPath, 'https://supabase.example.co/signed-legacy.webp']]);
    },
    TEST_MEDIA_WORKER_URL
  );

  assert.deepEqual(signerCalls, [[legacyPath]]);
  assert.equal(resolved.get(r2Key), `${TEST_MEDIA_WORKER_URL}/v1/media/${r2Key}`);
  assert.equal(resolved.get(legacyPath), 'https://supabase.example.co/signed-legacy.webp');
});

test('inventory service persists R2 listing keys and rolls back R2 objects when DB metadata fails', async () => {
  const r2Key = `${UID_A}/listings/${OBJ_UUID_1}.webp`;
  const deletedR2Keys: string[] = [];
  const deletedListings: string[] = [];
  const insertedImageRows: TablesInsert<'listing_images'>[] = [];
  let shouldFailUpsert = true;

  const categories: DbCategory[] = [
    { id: CATEGORY_ID, slug: 'vintage', name: 'Vintage', sort_order: 1, is_active: true },
  ];

  const backend: InventoryBackend<Blob & { name: string }> = {
    assertIsAdmin: async () => true,
    ensureSellerProfile: async () => {},
    listCategories: async () => categories,
    listAllAdminListings: async () => [],
    getAdminListingById: async (id): Promise<AdminInventoryItem | null> => ({
      id,
      sellerId: UID_A,
      sellerShopName: 'THRIFTED Official',
      categoryId: CATEGORY_ID,
      categoryName: 'Vintage',
      categorySlug: 'vintage',
      title: 'Vintage Linen Jacket',
      description: 'Clean vintage linen jacket in excellent worn condition.',
      defects: null,
      gender: 'Unisex',
      brand: 'Thrift Label',
      pricePesewas: 15000,
      previousPricePesewas: null,
      acquisitionCostPesewas: 5000,
      cleaningRepairCostPesewas: 1000,
      currency: 'GHS',
      condition: 'Slightly used',
      size: 'L',
      location: 'Accra',
      stock: 1,
      negotiable: false,
      deliveryOption: 'Pickup & Rider Delivery',
      status: 'published',
      garmentArt: {
        silhouette: 'jacket',
        primaryColor: '#334155',
        secondaryColor: '#1E293B',
        accentColor: '#FACC15',
      },
      images: insertedImageRows.map((row, index) => ({
        id: row.id ?? OBJ_UUID_1,
        listingId: id,
        storagePath: row.storage_path,
        position: row.position ?? index,
        signedUrl: `${TEST_MEDIA_WORKER_URL}/v1/media/${row.storage_path}`,
      })),
      createdAt: '2026-12-25T10:00:00.000Z',
      updatedAt: '2026-12-25T10:00:00.000Z',
    }),
    insertListing: async (payload) => ({
      id: payload.id ?? LISTING_ID,
      seller_id: payload.seller_id,
      category_id: payload.category_id,
      title: payload.title,
      description: payload.description,
      defects: payload.defects ?? null,
      gender: payload.gender,
      brand: payload.brand ?? '',
      price_pesewas: payload.price_pesewas,
      previous_price_pesewas: payload.previous_price_pesewas ?? null,
      currency: 'GHS',
      condition: payload.condition,
      size: payload.size,
      location: payload.location,
      stock: payload.stock ?? 1,
      negotiable: payload.negotiable ?? false,
      delivery_option: payload.delivery_option,
      status: payload.status ?? 'published',
      garment_art: payload.garment_art ?? {},
      created_at: '2026-12-25T10:00:00.000Z',
      updated_at: '2026-12-25T10:00:00.000Z',
    }),
    updateListing: async () => {
      throw new Error('not used');
    },
    deleteListing: async (listingId) => {
      deletedListings.push(listingId);
    },
    upsertListingCosts: async () => {},
    uploadImage: async () => {
      throw new Error('Legacy uploadImage should not be called when uploadR2Image is set');
    },
    uploadR2Image: async () => ({
      id: OBJ_UUID_1,
      storagePath: r2Key,
    }),
    removeStorageObjects: async (paths) => {
      deletedR2Keys.push(...paths);
    },
    deleteImageRows: async () => {},
    upsertImageRows: async (rows) => {
      if (shouldFailUpsert) {
        throw new Error('listing_images upsert failed');
      }
      insertedImageRows.push(...rows);
    },
  };

  const service = createInventoryService({
    getCurrentUser: () => ({ uid: UID_A, displayName: 'Admin Seller', email: 'admin@example.com' }),
    backend,
  });

  const validInput = {
    title: 'Vintage Linen Jacket',
    description: 'Clean vintage linen jacket in excellent worn condition.',
    categoryId: CATEGORY_ID,
    gender: 'Unisex' as const,
    brand: 'Thrift Label',
    size: 'L',
    condition: 'Slightly used' as const,
    location: 'Accra' as const,
    deliveryOption: 'Pickup & Rider Delivery' as const,
    pricePesewas: 15000,
    acquisitionCostPesewas: 5000,
    cleaningRepairCostPesewas: 1000,
    stock: 1,
    status: 'published' as const,
  };

  await assert.rejects(
    service.createProduct(validInput, {
      ordered: [{ kind: 'new', newFileIndex: 0 }],
      newFiles: [makeMockFile('jacket.webp', 'image/webp', 2048)],
      removed: [],
    }),
    /listing_images upsert failed/
  );

  assert.deepEqual(deletedR2Keys, [r2Key]);
  assert.deepEqual(deletedListings, []);

  shouldFailUpsert = false;
  await service.createProduct(validInput, {
    ordered: [{ kind: 'new', newFileIndex: 0 }],
    newFiles: [makeMockFile('jacket.webp', 'image/webp', 2048)],
    removed: [],
  });

  assert.equal(insertedImageRows.length, 1);
  assert.equal(insertedImageRows[0]?.storage_path, r2Key);
});

test('seller listing service persists R2 listing keys and cleans up R2 objects on rollback', async () => {
  const r2Key = `${UID_A}/listings/${OBJ_UUID_1}.jpg`;
  const removedR2Paths: string[] = [];
  const rolledBackListings: string[] = [];
  const persistedRows: TablesInsert<'listing_images'>[] = [];
  let failDbInsert = true;

  const backend: SellerListingBackend<Blob & { name: string }> = {
    ensureSellerProfile: async () => 'shop-1',
    listCategories: async () => [
      { id: CATEGORY_ID, slug: 'vintage', name: 'Vintage', sort_order: 1, is_active: true },
    ],
    listSellerListings: async () => [],
    getListingById: async (id): Promise<SellerListingRecord | null> => ({
      product: {
        id,
        title: 'Denim Workshirt',
        description: 'Sturdy washed denim workshirt with brass snaps.',
        price: 95,
        category: 'Vintage',
        gender: 'Men',
        brand: 'Levi',
        condition: 'Slightly used',
        size: 'M',
        location: 'Osu',
        sellerId: UID_A,
        stock: 1,
        negotiable: true,
        deliveryOption: 'Pickup & Rider Delivery',
        imageUrl: `${TEST_MEDIA_WORKER_URL}/v1/media/${r2Key}`,
        images: [`${TEST_MEDIA_WORKER_URL}/v1/media/${r2Key}`],
        popularity: 1,
        garmentArt: {
          silhouette: 'shirt',
          primaryColor: '#4C1D95',
          secondaryColor: '#EDE9FE',
          accentColor: '#18181B',
        },
        createdAt: '2026-12-25T10:00:00.000Z',
        active: true,
      },
      seller: {
        id: UID_A,
        name: 'Seller A',
        shopName: 'Seller A Closet',
        location: 'Osu',
        joinedYear: 2026,
        bio: '',
        avatarColor: '#6D28D9',
      },
      status: 'published',
      categoryId: CATEGORY_ID,
      images: persistedRows.map((row, index) => ({
        id: row.id ?? OBJ_UUID_1,
        listingId: id,
        storagePath: row.storage_path,
        position: row.position ?? index,
        signedUrl: `${TEST_MEDIA_WORKER_URL}/v1/media/${row.storage_path}`,
      })),
    }),
    insertListing: async (payload) => ({
      id: payload.id ?? LISTING_ID,
      seller_id: payload.seller_id,
      category_id: payload.category_id,
      title: payload.title,
      description: payload.description,
      defects: payload.defects ?? null,
      gender: payload.gender,
      brand: payload.brand ?? '',
      price_pesewas: payload.price_pesewas,
      previous_price_pesewas: payload.previous_price_pesewas ?? null,
      currency: 'GHS',
      condition: payload.condition,
      size: payload.size,
      location: payload.location,
      stock: payload.stock ?? 1,
      negotiable: payload.negotiable ?? false,
      delivery_option: payload.delivery_option,
      status: payload.status ?? 'published',
      garment_art: payload.garment_art ?? {},
      created_at: '2026-12-25T10:00:00.000Z',
      updated_at: '2026-12-25T10:00:00.000Z',
    }),
    updateListing: async () => {
      throw new Error('not used');
    },
    deleteListing: async (listingId) => {
      rolledBackListings.push(listingId);
    },
    uploadImage: async () => {
      throw new Error('Legacy uploadImage should not be called');
    },
    uploadR2Image: async () => ({
      id: OBJ_UUID_1,
      storagePath: r2Key,
    }),
    removeStorageObjects: async (paths) => {
      removedR2Paths.push(...paths);
    },
    deleteImageRows: async () => {},
    upsertImageRows: async (rows) => {
      if (failDbInsert) throw new Error('db write rejected');
      persistedRows.push(...rows);
    },
  };

  const service = createSellerListingService({
    getCurrentUser: () => ({ uid: UID_A, displayName: 'Seller A', email: 'seller@example.com' }),
    backend,
  });

  const input = {
    title: 'Denim Workshirt',
    description: 'Sturdy washed denim workshirt with brass snaps.',
    category: 'Vintage' as const,
    gender: 'Men' as const,
    brand: 'Levi',
    pricePesewas: 9500,
    condition: 'Slightly used' as const,
    size: 'M',
    location: 'Osu' as const,
    stock: 1,
    negotiable: true,
    deliveryOption: 'Pickup & Rider Delivery' as const,
    status: 'published' as const,
  };

  await assert.rejects(
    service.publishListing(input, {
      ordered: [{ kind: 'new', newFileIndex: 0 }],
      newFiles: [makeMockFile('shirt.jpg', 'image/jpeg', 2048)],
      removed: [],
    }),
    /db write rejected/
  );

  assert.deepEqual(removedR2Paths, [r2Key]);
  assert.deepEqual(rolledBackListings, [LISTING_ID]);

  failDbInsert = false;
  await service.publishListing(input, {
    ordered: [{ kind: 'new', newFileIndex: 0 }],
    newFiles: [makeMockFile('shirt.jpg', 'image/jpeg', 2048)],
    removed: [],
  });
  assert.equal(persistedRows.length, 1);
  assert.equal(persistedRows[0]?.storage_path, r2Key);
});

test('removeListingMediaObjects deletes R2 listing keys through the Worker callback', async () => {
  const r2Key = `${UID_A}/listings/${OBJ_UUID_1}.png`;
  const deletedKeys: string[] = [];

  await removeListingMediaObjects([r2Key], async (key) => {
    deletedKeys.push(key);
    return true;
  });

  assert.deepEqual(deletedKeys, [r2Key]);
});

test('uploads avatar, saves canonical Worker avatar_url, and preserves custom R2 avatars across Firebase syncs', async () => {
  const avatarKey = `${UID_A}/avatars/${OBJ_UUID_1}.png`;
  const avatarUrl = `${TEST_MEDIA_WORKER_URL}/v1/media/${avatarKey}`;

  const client = createTestMediaClient({
    authProvider: {
      async getIdToken() {
        return 'firebase-token-avatar';
      },
    },
    fetchFn: async (_input, init) => {
      const form = init?.body as FormData;
      assert.equal(form.get('purpose'), 'avatars');
      return jsonResponse({
        ok: true,
        key: avatarKey,
        purpose: 'avatars',
        conversationId: null,
        contentType: 'image/png',
        sizeBytes: 1024,
        uploadedAt: '2026-12-25T10:00:00.000Z',
        url: avatarUrl,
      });
    },
  });

  const uploaded = await client.uploadAvatar(makeMockFile('me.png', 'image/png', 1024));
  assert.equal(uploaded.url, avatarUrl);

  let storedProfile: UserProfile = {
    id: UID_A,
    full_name: 'Ama Mensah',
    email: 'ama@example.com',
    avatar_url: null,
    phone: null,
    default_location: 'Accra',
    bio: null,
    created_at: '2026-12-25T09:00:00.000Z',
    updated_at: '2026-12-25T09:00:00.000Z',
  };

  const profileService = createProfileService({
    getCurrentUser: () => ({
      uid: UID_A,
      email: 'ama@example.com',
      displayName: 'Ama Mensah',
      photoURL: 'https://lh3.googleusercontent.com/google-avatar.png',
    }),
    backend: {
      findById: async (id) => (id === UID_A ? storedProfile : null),
      createIfMissing: async () => {},
      syncProviderMetadataById: async (
        _id,
        metadata: Pick<TablesUpdate<'profiles'>, 'email' | 'avatar_url'>
      ) => {
        storedProfile = { ...storedProfile, ...metadata };
        return storedProfile;
      },
      updateById: async (_id, updates) => {
        storedProfile = { ...storedProfile, ...updates };
        return storedProfile;
      },
    },
  });

  await assert.rejects(
    profileService.update({ avatar_url: 'http://insecure.example.com/avatar.png' }),
    /valid HTTPS Worker URL/
  );

  const saved = await profileService.update({ avatar_url: uploaded.url });
  assert.equal(saved.avatar_url, avatarUrl);

  const synced = await profileService.synchronize();
  assert.equal(synced.avatar_url, avatarUrl);
});

test('uploads chat attachment to messages/ and sends captionless attachment message via Supabase service', async () => {
  const msgKey = `${UID_B}/messages/${CONV_A}/${OBJ_UUID_1}.jpg`;
  const client = createTestMediaClient({
    authProvider: {
      async getIdToken() {
        return 'buyer-token';
      },
    },
    fetchFn: async (_input, init) => {
      const form = init?.body as FormData;
      assert.equal(form.get('purpose'), 'messages');
      assert.equal(form.get('conversationId'), CONV_A);
      return jsonResponse({
        ok: true,
        key: msgKey,
        purpose: 'messages',
        conversationId: CONV_A,
        contentType: 'image/jpeg',
        sizeBytes: 4096,
        uploadedAt: '2026-12-25T10:00:00.000Z',
      });
    },
  });

  const uploaded = await client.uploadMessageAttachment(
    makeMockFile('photo.jpg', 'image/jpg', 4096),
    CONV_A
  );
  assert.equal(uploaded.key, msgKey);
  assert.equal(uploaded.url, null);

  const insertedPayloads: Parameters<SupabaseMessagingBackend['insertMessage']>[0][] = [];
  const messagingService = createSupabaseMessagingService({
    getCurrentUser: () => ({ uid: UID_B }),
    getAccessToken: async () => 'buyer-token',
    backend: {
      listConversations: async () => [] as DbMarketplaceConversationRow[],
      listMessagesPage: async () => [] as DbMarketplaceMessageRow[],
      getOrCreateConversation: async () => {
        throw new Error('not used');
      },
      insertMessage: async (input) => {
        insertedPayloads.push(input);
        return {
          id: OBJ_UUID_2,
          conversation_id: input.conversationId,
          sender_uid: input.senderUid,
          recipient_uid: UID_A,
          body: input.body,
          client_message_id: input.clientMessageId,
          attachment_key: input.attachmentKey ?? null,
          attachment_url: null,
          attachment_mime: input.attachmentMime ?? null,
          attachment_size_bytes: input.attachmentSizeBytes ?? null,
          created_at: '2026-12-25T10:00:01.000Z',
          delivered_at: null,
          read_at: null,
        };
      },
      findMessageByClientId: async () => null,
      ackDelivered: async () => 0,
      markConversationRead: async () => 0,
      getUnreadCount: async () => 0,
    },
  });

  const sent = await messagingService.sendMessage({
    conversationId: CONV_A,
    body: '',
    attachment: {
      key: uploaded.key,
      mime: uploaded.contentType,
      sizeBytes: uploaded.sizeBytes,
    },
  });

  assert.equal(insertedPayloads.length, 1);
  assert.equal(insertedPayloads[0]?.attachmentKey, msgKey);
  assert.equal(insertedPayloads[0]?.attachmentMime, 'image/jpeg');
  assert.equal(insertedPayloads[0]?.attachmentSizeBytes, 4096);
  assert.equal(sent.message.attachmentKey, msgKey);
  assert.equal(sent.message.attachmentUrl, null);

  await assert.rejects(
    messagingService.sendMessage({
      conversationId: CONV_B,
      body: 'Cross conversation attempt',
      attachment: {
        key: msgKey,
        mime: 'image/jpeg',
        sizeBytes: 4096,
      },
    }),
    (err: unknown) => {
      assert.equal((err as { code?: string }).code, 'cross_conversation_access_denied');
      return true;
    }
  );
});

test('signs chat attachments with TTL caching, expiry buffer refresh, and cross-conversation rejection', async () => {
  const msgKey = `${UID_B}/messages/${CONV_A}/${OBJ_UUID_1}.webp`;
  let currentNow = 1000;
  let signCalls = 0;

  const client = createTestMediaClient({
    authProvider: {
      async getIdToken() {
        return 'participant-token';
      },
    },
    nowSeconds: () => currentNow,
    fetchFn: async (input, init) => {
      const url = String(input);
      assert.equal(url, `${TEST_MEDIA_WORKER_URL}/v1/media/sign`);
      const body = JSON.parse(String(init?.body)) as { key: string; conversationId?: string };
      if (body.conversationId === CONV_B) {
        return jsonResponse(
          { error: 'cross_conversation_access_denied', message: 'Not a participant.' },
          403
        );
      }
      signCalls += 1;
      return jsonResponse({
        key: msgKey,
        conversationId: CONV_A,
        signedUrl: `${TEST_MEDIA_WORKER_URL}/v1/media/signed/${signCalls}`,
        expiresAt: currentNow + 180,
      });
    },
  });

  // First call hits Worker
  const first = await client.signMessageAttachment(msgKey, { conversationId: CONV_A });
  assert.equal(signCalls, 1);
  assert.equal(first.signedUrl, `${TEST_MEDIA_WORKER_URL}/v1/media/signed/1`);

  // Second call within TTL (well outside 30s buffer) uses cache
  currentNow = 1050;
  const cached = await client.signMessageAttachment(msgKey, { conversationId: CONV_A });
  assert.equal(signCalls, 1);
  assert.equal(cached.signedUrl, first.signedUrl);

  // Within 30s of expiresAt (1180 - 1155 = 25 <= 30) triggers automatic refresh
  currentNow = 1155;
  const refreshed = await client.signMessageAttachment(msgKey, { conversationId: CONV_A });
  assert.equal(signCalls, 2);
  assert.equal(refreshed.signedUrl, `${TEST_MEDIA_WORKER_URL}/v1/media/signed/2`);

  // Force refresh bypasses valid cache
  const forced = await client.signMessageAttachment(msgKey, {
    conversationId: CONV_A,
    forceRefresh: true,
  });
  assert.equal(signCalls, 3);
  assert.equal(forced.signedUrl, `${TEST_MEDIA_WORKER_URL}/v1/media/signed/3`);

  // Client-side cross-conversation mismatch fails before network
  await assert.rejects(
    client.signMessageAttachment(msgKey, { conversationId: CONV_B }),
    (err: unknown) => {
      assert.ok(err instanceof MediaClientError);
      assert.equal(err.status, 403);
      assert.equal(err.code, 'cross_conversation_access_denied');
      return true;
    }
  );
  assert.equal(signCalls, 3);

  // Worker-side 403 when conversationId omitted from key mismatch / unauthorized participant
  const otherKey = `${UID_A}/messages/${CONV_B}/${OBJ_UUID_2}.webp`;
  await assert.rejects(
    client.signMessageAttachment(otherKey, { conversationId: CONV_B }),
    (err: unknown) => {
      assert.ok(err instanceof MediaClientError);
      assert.equal(err.status, 403);
      assert.equal(err.code, 'cross_conversation_access_denied');
      return true;
    }
  );
});

test('handles missing Firebase token, expired token refresh retry, and persistent 401 cleanly', async () => {
  let fetchCalled = false;
  const unauthClient = createTestMediaClient({
    authProvider: {
      async getIdToken() {
        return null;
      },
    },
    fetchFn: async () => {
      fetchCalled = true;
      return jsonResponse({});
    },
  });

  await assert.rejects(
    unauthClient.uploadListingImage(makeMockFile('a.png', 'image/png', 1024)),
    (err: unknown) => {
      assert.ok(err instanceof MediaClientError);
      assert.equal(err.status, 401);
      assert.equal(err.code, 'auth_token_unavailable');
      return true;
    }
  );
  assert.equal(fetchCalled, false);

  const tokenCalls: boolean[] = [];
  const authHeaders: string[] = [];
  const key = `${UID_A}/listings/${OBJ_UUID_1}.png`;
  const refreshClient = createTestMediaClient({
    authProvider: {
      async getIdToken(forceRefresh = false) {
        tokenCalls.push(forceRefresh);
        return forceRefresh ? 'fresh-token' : 'stale-token';
      },
    },
    fetchFn: async (_input, init) => {
      const token = new Headers(init?.headers).get('Authorization') ?? '';
      authHeaders.push(token);
      if (token === 'Bearer stale-token') {
        return jsonResponse({ error: 'invalid_token', message: 'Token expired.' }, 401);
      }
      return jsonResponse({ ok: true, key, purpose: 'listings' });
    },
  });

  const uploaded = await refreshClient.uploadListingImage(makeMockFile('b.png', 'image/png', 1024));
  assert.equal(uploaded.key, key);
  assert.deepEqual(tokenCalls, [false, true]);
  assert.deepEqual(authHeaders, ['Bearer stale-token', 'Bearer fresh-token']);

  let persistentCalls = 0;
  const failingAuthClient = createTestMediaClient({
    authProvider: {
      async getIdToken() {
        return 'still-invalid';
      },
    },
    fetchFn: async () => {
      persistentCalls += 1;
      return jsonResponse({ error: 'unauthorized', message: 'Session revoked.' }, 401);
    },
  });

  await assert.rejects(
    failingAuthClient.uploadListingImage(makeMockFile('c.png', 'image/png', 1024)),
    (err: unknown) => {
      assert.ok(err instanceof MediaClientError);
      assert.equal(err.status, 401);
      assert.equal(err.code, 'unauthorized');
      return true;
    }
  );
  assert.equal(persistentCalls, 2);
});

test('validates file size (>5 MiB), empty files, and disallowed MIME types before upload', async () => {
  let fetchCalled = false;
  const client = createTestMediaClient({
    authProvider: {
      async getIdToken() {
        return 'valid-token';
      },
    },
    fetchFn: async () => {
      fetchCalled = true;
      return jsonResponse({});
    },
  });

  assert.equal(normalizeMediaMime('image/jpg'), 'image/jpeg');
  assert.equal(normalizeMediaMime('image/svg+xml'), null);
  assert.match(
    validateMediaFile({ name: 'big.jpg', type: 'image/jpeg', size: MAX_MEDIA_UPLOAD_BYTES + 1 }) ?? '',
    /5 MiB/
  );

  await assert.rejects(
    client.uploadListingImage(makeMockFile('huge.webp', 'image/webp', MAX_MEDIA_UPLOAD_BYTES + 1)),
    /5 MiB/
  );
  await assert.rejects(
    client.uploadAvatar(makeMockFile('empty.png', 'image/png', 0)),
    /empty/
  );
  await assert.rejects(
    client.uploadMessageAttachment(makeMockFile('vector.svg', 'image/svg+xml', 1024), CONV_A),
    /JPEG, PNG, or WebP/
  );
  assert.equal(fetchCalled, false);
});

test('deduplicates concurrent uploads of the same file, surfaces rate-limit errors, and cleans up media on delete', async () => {
  let uploadCount = 0;
  let deleteCount = 0;
  const key = `${UID_A}/listings/${OBJ_UUID_1}.webp`;

  const client = createTestMediaClient({
    authProvider: {
      async getIdToken() {
        return 'token-123';
      },
    },
    fetchFn: async (input, init) => {
      if (init?.method === 'DELETE') {
        deleteCount += 1;
        assert.equal(String(input), `${TEST_MEDIA_WORKER_URL}/v1/media/${key}`);
        if (deleteCount === 1) {
          return jsonResponse({ ok: true });
        }
        return jsonResponse({ error: 'not_found' }, 404);
      }
      uploadCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 15));
      return jsonResponse({ ok: true, key, purpose: 'listings' });
    },
  });

  const sharedFile = makeMockFile('same.webp', 'image/webp', 2048, 1700001234);
  const [first, second] = await Promise.all([
    client.uploadListingImage(sharedFile),
    client.uploadListingImage(sharedFile),
  ]);
  assert.equal(uploadCount, 1);
  assert.equal(first.key, key);
  assert.equal(second.key, key);

  assert.equal(await client.deleteMedia(key), true);
  assert.equal(await client.deleteMedia(key, { ignoreNotFound: true }), false);

  const rateLimitedClient = createTestMediaClient({
    authProvider: {
      async getIdToken() {
        return 'token-123';
      },
    },
    fetchFn: async () =>
      jsonResponse(
        { error: 'rate_limited', message: 'Slow down.' },
        429,
        { 'Retry-After': '45' }
      ),
  });

  await assert.rejects(
    rateLimitedClient.uploadAvatar(makeMockFile('avatar.png', 'image/png', 1024)),
    (err: unknown) => {
      assert.ok(err instanceof MediaClientError);
      assert.equal(err.status, 429);
      assert.equal(err.code, 'rate_limited');
      assert.equal(err.retryAfterSeconds, 45);
      return true;
    }
  );
});

test('20261225062000 migration hardens listing_images RLS for R2 keys and listing_images_r2_rls.test.sql matches pgTAP plan', () => {
  const migrationPath = path.resolve(
    import.meta.dirname,
    '../supabase/migrations/20261225062000_r2_listing_images_rls.sql'
  );
  const testSqlPath = path.resolve(
    import.meta.dirname,
    '../supabase/tests/database/listing_images_r2_rls.test.sql'
  );

  const rawSql = fs.readFileSync(migrationPath, 'utf8');
  const sql = rawSql.replace(/--.*$/gm, '');

  assert.match(sql, /^\s*begin;/i);
  assert.match(sql, /commit;\s*$/i);

  // Issuer-only policies must be recreated strictly AS RESTRICTIVE
  for (const name of [
    'firebase issuer is required for listing image inserts',
    'firebase issuer is required for listing image updates',
    'firebase issuer is required for listing image deletes',
  ]) {
    assert.match(
      sql,
      new RegExp(
        `create policy "${name}"\\s+on public\\.listing_images as restrictive\\s+for (insert|update|delete) to anon, authenticated`,
        'i'
      ),
      `${name} must be created AS RESTRICTIVE`
    );
  }

  // Seller INSERT and UPDATE checks validate R2 format and ownership
  assert.match(sql, /split_part\(storage_path, '\/', 2\) = 'listings'/i);
  assert.match(sql, /\\\.\(jpg\|png\|webp\)\$/i);
  assert.match(sql, /strpos\(storage_path, chr\(92\)\) = 0/i);
  assert.match(sql, /listing\.seller_id = \(select auth\.jwt\(\)->>'sub'\)/i);

  // Admin and public read policies preserved
  assert.match(sql, /create policy "published listing images or own images are readable"/i);
  assert.match(sql, /create policy "admins read all listing images"/i);
  assert.match(sql, /create policy "admins manage any listing images"/i);

  // pgTAP plan count matches assertions
  const r2TestSql = fs.readFileSync(testSqlPath, 'utf8');
  const planMatch = r2TestSql.match(/select plan\((\d+)\);/);
  assert.ok(planMatch, 'listing_images_r2_rls.test.sql must declare select plan(N)');
  const assertions = r2TestSql.match(/^\s*select (is|ok)\(/gm) ?? [];
  assert.equal(assertions.length, Number(planMatch[1]));
});

test('requires an explicit media Worker URL instead of falling back to production', () => {
  assert.throws(
    () => readMediaWorkerBaseUrl({}),
    (err: unknown) => {
      assert.ok(err instanceof MediaClientError);
      assert.equal(err.status, 500);
      assert.equal(err.code, 'media_worker_url_not_configured');
      return true;
    }
  );
});

