import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  isListingPubliclyVisible,
  mapPublicListingToProduct,
  type DbCategory,
} from '../src/lib/supabase/inventory';
import {
  createSellerListingService,
  ghsAmountToPesewas,
  validateSellerListingInput,
  type SaveSellerListingInput,
  type SellerListingBackend,
  type SellerListingRecord,
} from '../src/lib/supabase/sellerListings';
import { buildProductImagePath, isValidProductImagePath } from '../src/lib/supabase/storage';
import type { Product } from '../src/types/marketplace';
import type { Tables, TablesInsert, TablesUpdate } from '../src/types/database.types';

const RLS_MIGRATION_PATH = path.resolve(
  import.meta.dirname,
  '../supabase/migrations/20261205020000_firebase_anon_role_alignment.sql'
);
const IMAGE_SECURITY_MIGRATION_PATH = path.resolve(
  import.meta.dirname,
  '../supabase/migrations/20261214190000_harden_product_image_storage.sql'
);

const SELLER_A_UID = 'firebase-seller-ama-uid-001';
const SELLER_B_UID = 'firebase-user-kofi-uid-002';
const CATEGORY_VINTAGE_ID = '10000000-0000-0000-0000-000000000007';
const CATEGORY_SHOES_ID = '10000000-0000-0000-0000-000000000003';
const LISTING_UUID_1 = '20000000-0000-0000-0000-000000000201';
const LISTING_UUID_2 = '20000000-0000-0000-0000-000000000202';
const IMG_UUID_1 = '30000000-0000-0000-0000-000000000201';
const IMG_UUID_2 = '30000000-0000-0000-0000-000000000202';
const IMG_UUID_3 = '30000000-0000-0000-0000-000000000203';

interface FakeFile {
  name: string;
}

function makeSellerInput(overrides: Partial<SaveSellerListingInput> = {}): SaveSellerListingInput {
  return {
    title: 'Vintage Olive Oversized Corduroy Shirt',
    description: 'Soft heavyweight cotton corduroy shirt, washed clean and ready to wear in Accra.',
    defects: 'Minor cuff fade on left sleeve',
    category: 'Vintage',
    gender: 'Unisex',
    brand: 'Uniqlo',
    pricePesewas: 9500,
    previousPricePesewas: 13000,
    condition: 'Slightly used',
    size: 'L',
    location: 'Accra',
    stock: 1,
    negotiable: true,
    deliveryOption: 'Pickup & Rider Delivery',
    status: 'published',
    ...overrides,
  };
}

function createInMemorySellerBackend(options: {
  failOnInsertListing?: boolean;
  failOnUploadAtCall?: number;
  failOnUpsertImages?: boolean;
  enforceDbRls?: boolean;
  getCallerUid?: () => string | null;
} = {}) {
  const categories: DbCategory[] = [
    { id: CATEGORY_VINTAGE_ID, slug: 'vintage', name: 'Vintage', sort_order: 7, is_active: true },
    { id: CATEGORY_SHOES_ID, slug: 'shoes', name: 'Shoes', sort_order: 3, is_active: true },
  ];
  const sellerProfiles = new Map<string, { shop_name: string; location: string }>();
  const listings = new Map<string, Tables<'listings'>>();
  const images = new Map<string, Tables<'listing_images'>>();
  const storageObjects = new Set<string>();
  const operationLog: string[] = [];

  let listingCounter = 0;
  let uploadAttempts = 0;
  const listingIds = [LISTING_UUID_1, LISTING_UUID_2];

  const hydrateRecord = (id: string): SellerListingRecord | null => {
    const row = listings.get(id);
    if (!row) return null;
    const category = categories.find((c) => c.id === row.category_id);
    const categoryName = category?.name ?? 'Vintage';
    const sortedImages = Array.from(images.values())
      .filter((img) => img.listing_id === id)
      .sort((a, b) => a.position - b.position)
      .map((img) => ({
        id: img.id,
        listingId: img.listing_id,
        storagePath: img.storage_path,
        position: img.position,
        signedUrl: `https://signed.local/${img.storage_path}`,
      }));

    const product: Product = {
      ...mapPublicListingToProduct({
        listing: row,
        categoryName,
        imageUrls: sortedImages.map((img) => img.signedUrl!),
      }),
      isUserListing: true,
    };

    const sp = sellerProfiles.get(row.seller_id);
    const sellerName = sp?.shop_name ?? 'THRIFTED Closet';
    return {
      product,
      seller: {
        id: row.seller_id,
        name: sellerName,
        shopName: sellerName,
        location: (sp?.location ?? row.location) as Product['location'],
        joinedYear: 2026,
        bio: 'Independent seller on THRIFTED Ghana.',
        avatarColor: '#6D28D9',
      },
      status: row.status as SellerListingRecord['status'],
      categoryId: row.category_id,
      images: sortedImages,
    };
  };

  /**
   * Simulates a clean storefront query run by another signed-in user or anonymous visitor
   * after refreshing the page (reads only `published` + `stock > 0` rows from database).
   */
  const queryPublicStorefrontCatalog = (_viewerUid: string | null): Product[] => {
    return Array.from(listings.values())
      .filter((row) => isListingPubliclyVisible(row))
      .map((row) => {
        const categoryName = categories.find((c) => c.id === row.category_id)?.name ?? 'Vintage';
        const urls = Array.from(images.values())
          .filter((img) => img.listing_id === row.id)
          .sort((a, b) => a.position - b.position)
          .map((img) => `https://signed.local/${img.storage_path}`);

        return mapPublicListingToProduct({
          listing: row,
          categoryName,
          imageUrls: urls,
        });
      });
  };

  const backend: SellerListingBackend<FakeFile> = {
    async ensureSellerProfile(ownerUid, defaultShopName, location) {
      if (options.enforceDbRls && options.getCallerUid && options.getCallerUid() !== ownerUid) {
        throw new Error('new row violates row-level security policy for table "seller_profiles"');
      }
      if (!sellerProfiles.has(ownerUid)) {
        sellerProfiles.set(ownerUid, { shop_name: defaultShopName, location });
      }
      return defaultShopName;
    },

    async listCategories() {
      return categories;
    },

    async listSellerListings(ownerUid) {
      return Array.from(listings.values())
        .filter((row) => row.seller_id === ownerUid && row.status !== 'removed')
        .map((row) => hydrateRecord(row.id))
        .filter((r): r is SellerListingRecord => r !== null);
    },

    async getListingById(listingId) {
      const record = hydrateRecord(listingId);
      if (!record) return null;
      if (options.enforceDbRls && options.getCallerUid) {
        const viewer = options.getCallerUid();
        const isPublic = isListingPubliclyVisible({ status: record.status, stock: record.product.stock });
        if (!isPublic && viewer !== record.product.sellerId) {
          return null;
        }
      }
      return record;
    },

    async insertListing(payload: TablesInsert<'listings'>) {
      if (options.failOnInsertListing) {
        throw new Error('Simulated database insert failure on listings');
      }
      if (options.enforceDbRls && options.getCallerUid && options.getCallerUid() !== payload.seller_id) {
        throw new Error('new row violates row-level security policy for table "listings"');
      }
      const id = listingIds[listingCounter++] ?? crypto.randomUUID();
      const now = '2026-12-09T09:00:00.000Z';
      const row: Tables<'listings'> = {
        id,
        seller_id: payload.seller_id,
        category_id: payload.category_id,
        title: payload.title,
        description: payload.description,
        defects: payload.defects ?? null,
        gender: payload.gender,
        brand: payload.brand ?? 'Local / Unbranded',
        price_pesewas: payload.price_pesewas,
        previous_price_pesewas: payload.previous_price_pesewas ?? null,
        currency: 'GHS',
        condition: payload.condition,
        size: payload.size,
        location: payload.location,
        stock: payload.stock ?? 1,
        negotiable: payload.negotiable ?? false,
        delivery_option: payload.delivery_option,
        garment_art: payload.garment_art ?? {},
        status: payload.status ?? 'published',
        created_at: now,
        updated_at: now,
      };
      listings.set(id, row);
      operationLog.push(`insertListing:${id}`);
      return row;
    },

    async updateListing(listingId, ownerUid, payload: TablesUpdate<'listings'>) {
      const existing = listings.get(listingId);
      if (!existing || existing.seller_id !== ownerUid) {
        throw new Error('Listing not found or unauthorized.');
      }
      const updated: Tables<'listings'> = {
        ...existing,
        ...payload,
        updated_at: '2026-12-09T10:00:00.000Z',
      };
      listings.set(listingId, updated);
      operationLog.push(`updateListing:${listingId}`);
      return updated;
    },

    async deleteListing(listingId, ownerUid) {
      const existing = listings.get(listingId);
      if (!existing || existing.seller_id !== ownerUid) {
        throw new Error('Listing not found or unauthorized.');
      }
      listings.delete(listingId);
      for (const [imgId, img] of images.entries()) {
        if (img.listing_id === listingId) images.delete(imgId);
      }
      operationLog.push(`deleteListing:${listingId}`);
    },

    async uploadImage(ownerUid, listingId, _file, imageId) {
      uploadAttempts += 1;
      if (options.failOnUploadAtCall && uploadAttempts >= options.failOnUploadAtCall) {
        throw new Error('Simulated Storage upload failure');
      }
      // Mirror storage.objects INSERT RLS: parent listing row must already exist and belong to ownerUid
      const parent = listings.get(listingId);
      if (!parent || parent.seller_id !== ownerUid) {
        throw new Error('Storage RLS violation: parent listing does not exist for seller UID.');
      }
      const reservation = images.get(imageId);
      const storagePath = buildProductImagePath(ownerUid, listingId, imageId);
      if (!reservation || reservation.storage_path !== storagePath) {
        throw new Error('Storage RLS violation: image reservation does not exist.');
      }
      storageObjects.add(storagePath);
      operationLog.push(`uploadImage:${storagePath}`);
      return { id: imageId, storagePath };
    },

    async removeStorageObjects(paths) {
      for (const p of paths) {
        // Mirror storage.objects DELETE RLS: verify listing still exists during cleanup
        const [, listingPart] = p.split('/');
        if (listingPart && !listings.has(listingPart)) {
          throw new Error('Storage DELETE RLS violation: listing already deleted before storage cleanup.');
        }
        storageObjects.delete(p);
      }
      operationLog.push(`removeStorageObjects:${paths.length}`);
    },

    async deleteImageRows(ids) {
      for (const id of ids) images.delete(id);
    },

    async upsertImageRows(rows) {
      if (options.failOnUpsertImages) {
        throw new Error('Simulated DB error inserting listing_images');
      }
      for (const r of rows) {
        const id = r.id ?? crypto.randomUUID();
        images.set(id, {
          id,
          listing_id: r.listing_id,
          storage_path: r.storage_path,
          position: r.position ?? 0,
          created_at: '2026-12-09T09:00:00.000Z',
          updated_at: '2026-12-09T09:00:00.000Z',
        });
      }
      operationLog.push(`upsertImageRows:${rows.length}`);
    },
  };

  return {
    backend,
    sellerProfiles,
    listings,
    images,
    storageObjects,
    operationLog,
    queryPublicStorefrontCatalog,
  };
}

// ---------------------------------------------------------------------------
// 1. Persistence & cross-user visibility across refresh
// ---------------------------------------------------------------------------

test('published seller listing persists in database + storage and is visible after refresh to another user and guests', async () => {
  const db = createInMemorySellerBackend();
  const sellerService = createSellerListingService<FakeFile>({
    getCurrentUser: () => ({ uid: SELLER_A_UID, displayName: 'Ama Serwaa', email: 'ama@example.com' }),
    backend: db.backend,
  });

  const saved = await sellerService.publishListing(makeSellerInput(), {
    ordered: [
      { kind: 'new', newFileIndex: 0 },
      { kind: 'new', newFileIndex: 1 },
    ],
    newFiles: [{ name: 'front.jpg' }, { name: 'detail.png' }],
    removed: [],
  });

  // 1. Persisted under authenticated Firebase UID with GHS integer pesewas
  assert.equal(saved.product.id, LISTING_UUID_1);
  assert.equal(saved.product.sellerId, SELLER_A_UID);
  assert.equal(saved.product.price, 95);
  assert.equal(saved.product.previousPrice, 130);
  assert.equal(db.listings.get(LISTING_UUID_1)?.price_pesewas, 9500);
  assert.equal(db.listings.get(LISTING_UUID_1)?.currency, 'GHS');
  assert.equal(db.listings.get(LISTING_UUID_1)?.status, 'published');
  assert.equal(db.sellerProfiles.get(SELLER_A_UID)?.shop_name, 'Ama Serwaa');

  // 2. Listing row inserted before image uploads (matching Storage RLS ordering)
  const insertIdx = db.operationLog.indexOf(`insertListing:${LISTING_UUID_1}`);
  const reservationIdx = db.operationLog.findIndex((op) => op.startsWith('upsertImageRows:'));
  const uploadIdx = db.operationLog.findIndex((op) => op.startsWith('uploadImage:'));
  assert.ok(
    insertIdx >= 0 && reservationIdx > insertIdx && uploadIdx > reservationIdx,
    'listing and image reservations must exist before uploading objects'
  );

  // 3. Storage paths follow <uid>/<listing-uuid>/<image-uuid>.webp
  assert.equal(saved.images.length, 2);
  assert.equal(
    isValidProductImagePath(saved.images[0].storagePath, SELLER_A_UID, LISTING_UUID_1),
    true
  );
  assert.equal(
    isValidProductImagePath(saved.images[1].storagePath, SELLER_A_UID, LISTING_UUID_1),
    true
  );

  // 4. Simulated fresh page load / different authenticated user sees the listing
  const otherUserCatalog = db.queryPublicStorefrontCatalog(SELLER_B_UID);
  assert.equal(otherUserCatalog.length, 1);
  assert.equal(otherUserCatalog[0].id, LISTING_UUID_1);
  assert.equal(otherUserCatalog[0].sellerId, SELLER_A_UID);
  assert.equal(otherUserCatalog[0].title, 'Vintage Olive Oversized Corduroy Shirt');
  assert.equal(otherUserCatalog[0].images?.length, 2);

  // 5. Unauthenticated storefront visitor also sees the published listing
  const guestCatalog = db.queryPublicStorefrontCatalog(null);
  assert.equal(guestCatalog.length, 1);
  assert.equal(guestCatalog[0].id, LISTING_UUID_1);
});

// ---------------------------------------------------------------------------
// 2. Ownership & authorization checks
// ---------------------------------------------------------------------------

test('unauthenticated users and non-owners cannot create, edit, toggle, or delete another sellers listing', async () => {
  const db = createInMemorySellerBackend();

  const guestService = createSellerListingService<FakeFile>({
    getCurrentUser: () => null,
    backend: db.backend,
  });
  await assert.rejects(() => guestService.publishListing(makeSellerInput()), /Sign in with your account/);
  await assert.rejects(() => guestService.listMyListings(), /Sign in with your account/);
  assert.equal(db.listings.size, 0);

  // Seller A publishes a listing
  const sellerAService = createSellerListingService<FakeFile>({
    getCurrentUser: () => ({ uid: SELLER_A_UID, displayName: 'Ama', email: 'ama@example.com' }),
    backend: db.backend,
  });
  const created = await sellerAService.publishListing(makeSellerInput(), {
    ordered: [{ kind: 'new', newFileIndex: 0 }],
    newFiles: [{ name: 'front.webp' }],
    removed: [],
  });

  // Seller B tries to update, toggle, delete, or inject another user's image path
  const sellerBService = createSellerListingService<FakeFile>({
    getCurrentUser: () => ({ uid: SELLER_B_UID, displayName: 'Kofi', email: 'kofi@example.com' }),
    backend: db.backend,
  });

  await assert.rejects(
    () => sellerBService.updateMyListing(created.product.id, makeSellerInput({ pricePesewas: 100 })),
    /Access denied/
  );
  await assert.rejects(
    () => sellerBService.toggleMyListingAvailability(created.product.id),
    /Access denied/
  );
  await assert.rejects(
    () => sellerBService.deleteMyListing(created.product.id),
    /Access denied/
  );

  // Seller A's listing & storage objects remain untouched
  assert.equal(db.listings.get(created.product.id)?.price_pesewas, 9500);
  assert.equal(db.storageObjects.size, 1);

  // Seller B cannot attach Seller A's Storage path to Seller B's own listing
  const sellerBListing = await sellerBService.publishListing(
    makeSellerInput({ title: 'Kofi Retro Runners', category: 'Shoes' })
  );
  await assert.rejects(
    () =>
      sellerBService.updateMyListing(
        sellerBListing.product.id,
        makeSellerInput({ title: 'Kofi Retro Runners', category: 'Shoes' }),
        {
          ordered: [
            {
              kind: 'existing',
              id: IMG_UUID_1,
              storagePath: created.images[0].storagePath,
            },
          ],
          newFiles: [],
          removed: [],
        }
      ),
    /ownership or path validation/
  );
});

// ---------------------------------------------------------------------------
// 3. Publication visibility (published vs paused/sold-out) & deletion cleanup
// ---------------------------------------------------------------------------

test('paused/sold-out listings hide from public catalog while staying persisted in owner dashboard until restocked or deleted', async () => {
  const db = createInMemorySellerBackend();
  const sellerService = createSellerListingService<FakeFile>({
    getCurrentUser: () => ({ uid: SELLER_A_UID, displayName: 'Ama', email: 'ama@example.com' }),
    backend: db.backend,
  });

  const created = await sellerService.publishListing(makeSellerInput({ stock: 2 }), {
    ordered: [{ kind: 'new', newFileIndex: 0 }],
    newFiles: [{ name: 'jacket.webp' }],
    removed: [],
  });
  assert.equal(db.queryPublicStorefrontCatalog(SELLER_B_UID).length, 1);

  // Pause / Mark sold out
  const paused = await sellerService.toggleMyListingAvailability(created.product.id);
  assert.equal(paused.status, 'paused');
  assert.equal(paused.product.stock, 0);
  assert.equal(paused.product.active, false);

  // Public storefront hides paused/0-stock item, while owner still sees it after reload
  assert.equal(db.queryPublicStorefrontCatalog(SELLER_B_UID).length, 0);
  const ownerListings = await sellerService.listMyListings();
  assert.equal(ownerListings.length, 1);
  assert.equal(ownerListings[0].product.id, created.product.id);
  assert.equal(ownerListings[0].status, 'paused');

  // Restock restores public visibility
  const restocked = await sellerService.toggleMyListingAvailability(created.product.id);
  assert.equal(restocked.status, 'published');
  assert.equal(restocked.product.stock, 1);
  assert.equal(db.queryPublicStorefrontCatalog(SELLER_B_UID).length, 1);

  // Permanent delete removes Storage objects BEFORE deleting the listing row
  await sellerService.deleteMyListing(created.product.id);
  assert.equal(db.listings.size, 0);
  assert.equal(db.images.size, 0);
  assert.equal(db.storageObjects.size, 0);
  const removeOpIdx = db.operationLog.findIndex((op) => op.startsWith('removeStorageObjects:'));
  const deleteOpIdx = db.operationLog.indexOf(`deleteListing:${created.product.id}`);
  assert.ok(removeOpIdx >= 0 && deleteOpIdx > removeOpIdx, 'Storage objects must delete before parent listing');
});

// ---------------------------------------------------------------------------
// 4. Failed database & Storage writes fail explicitly and roll back cleanly
// ---------------------------------------------------------------------------

test('failed database listing insert rejects without creating partial records', async () => {
  const db = createInMemorySellerBackend({ failOnInsertListing: true });
  const sellerService = createSellerListingService<FakeFile>({
    getCurrentUser: () => ({ uid: SELLER_A_UID, displayName: 'Ama', email: 'ama@example.com' }),
    backend: db.backend,
  });

  await assert.rejects(
    () =>
      sellerService.publishListing(makeSellerInput(), {
        ordered: [{ kind: 'new', newFileIndex: 0 }],
        newFiles: [{ name: 'front.webp' }],
        removed: [],
      }),
    /Simulated database insert failure/
  );
  assert.equal(db.listings.size, 0);
  assert.equal(db.storageObjects.size, 0);
});

test('failed Storage upload during publish rolls back earlier uploads AND deletes the newly inserted listing', async () => {
  const db = createInMemorySellerBackend({ failOnUploadAtCall: 2 });
  const sellerService = createSellerListingService<FakeFile>({
    getCurrentUser: () => ({ uid: SELLER_A_UID, displayName: 'Ama', email: 'ama@example.com' }),
    backend: db.backend,
  });

  await assert.rejects(
    () =>
      sellerService.publishListing(makeSellerInput(), {
        ordered: [
          { kind: 'new', newFileIndex: 0 },
          { kind: 'new', newFileIndex: 1 },
        ],
        newFiles: [{ name: 'first.webp' }, { name: 'second.webp' }],
        removed: [],
      }),
    /Simulated Storage upload failure/
  );

  assert.equal(db.storageObjects.size, 0, 'first uploaded Storage object must be rolled back');
  assert.equal(db.images.size, 0, 'all image reservations must be removed after upload failure');
  assert.equal(db.listings.size, 0, 'newly inserted listing must be deleted when image upload fails');
  assert.equal(db.queryPublicStorefrontCatalog(SELLER_B_UID).length, 0);
});

test('failed image upload restores the previous listing image records', async () => {
  const db = createInMemorySellerBackend({ failOnUploadAtCall: 2 });
  const sellerService = createSellerListingService<FakeFile>({
    getCurrentUser: () => ({ uid: SELLER_A_UID, displayName: 'Ama', email: 'ama@example.com' }),
    backend: db.backend,
  });
  const created = await sellerService.publishListing(makeSellerInput(), {
    ordered: [{ kind: 'new', newFileIndex: 0 }],
    newFiles: [{ name: 'original.webp' }],
    removed: [],
  });
  const originalImage = created.images[0]!;

  await assert.rejects(
    () =>
      sellerService.updateMyListing(
        created.product.id,
        makeSellerInput(),
        {
          ordered: [{ kind: 'new', newFileIndex: 0 }],
          newFiles: [{ name: 'replacement.webp' }],
          removed: [{ id: originalImage.id, storagePath: originalImage.storagePath }],
        }
      ),
    /Simulated Storage upload failure/
  );

  assert.equal(db.images.size, 1);
  assert.equal(db.images.get(originalImage.id)?.storage_path, originalImage.storagePath);
  assert.equal(db.storageObjects.has(originalImage.storagePath), true);
});

test('failed listing_images DB write during publish rolls back Storage objects AND deletes the newly inserted listing', async () => {
  const db = createInMemorySellerBackend({ failOnUpsertImages: true });
  const sellerService = createSellerListingService<FakeFile>({
    getCurrentUser: () => ({ uid: SELLER_A_UID, displayName: 'Ama', email: 'ama@example.com' }),
    backend: db.backend,
  });

  await assert.rejects(
    () =>
      sellerService.publishListing(makeSellerInput(), {
        ordered: [{ kind: 'new', newFileIndex: 0 }],
        newFiles: [{ name: 'front.webp' }],
        removed: [],
      }),
    /Simulated DB error inserting listing_images/
  );

  assert.equal(db.storageObjects.size, 0);
  assert.equal(db.images.size, 0);
  assert.equal(db.listings.size, 0);
});

// ---------------------------------------------------------------------------
// 5. Validation & pesewa currency precision + RLS migration invariants
// ---------------------------------------------------------------------------

test('ghsAmountToPesewas and validateSellerListingInput enforce exact integer pesewas and schema bounds', () => {
  assert.equal(ghsAmountToPesewas(95), 9500);
  assert.equal(ghsAmountToPesewas('129.95'), 12995);
  assert.equal(ghsAmountToPesewas(-10), -1);
  assert.deepEqual(validateSellerListingInput(makeSellerInput()), {});

  const invalid = validateSellerListingInput(
    makeSellerInput({
      title: 'Abc',
      description: 'Short',
      pricePesewas: 0,
      previousPricePesewas: 500,
      stock: 0,
      status: 'published',
    })
  );
  assert.ok(invalid.title);
  assert.ok(invalid.description);
  assert.ok(invalid.price);
  assert.ok(invalid.stock);
});

test('existing Supabase RLS migration already permits authenticated Firebase sellers to publish and read public listings', () => {
  const sql = fs.readFileSync(RLS_MIGRATION_PATH, 'utf8').replace(/--.*$/gm, '');
  assert.match(sql, /create policy "published available listings are public"[\s\S]*?on public\.listings for select to anon, authenticated[\s\S]*?status = 'published' and stock > 0/i);
  assert.match(sql, /create policy "sellers create own listings"[\s\S]*?on public\.listings for insert to anon, authenticated[\s\S]*?seller_id = \(select auth\.jwt\(\)->>'sub'\)/i);
  assert.match(sql, /create policy "sellers upload to own listing image paths"[\s\S]*?on storage\.objects for insert to anon, authenticated[\s\S]*?listing\.seller_id = \(select auth\.jwt\(\)->>'sub'\)/i);
});

test('image storage hardening migration serializes listing limits and requires image reservations', () => {
  const sql = fs.readFileSync(IMAGE_SECURITY_MIGRATION_PATH, 'utf8').replace(/--.*$/gm, '');
  assert.match(sql, /pg_advisory_xact_lock[\s\S]*hashtextextended/i);
  assert.match(sql, /existing_image_count >= 5/i);
  assert.match(sql, /image\.storage_path = name/i);
  assert.match(sql, /listing\.status = 'published'[\s\S]*listing\.stock > 0/i);
});
