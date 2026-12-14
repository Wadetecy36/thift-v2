import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  calculateListingFinancials,
  computeInventorySummaryMetrics,
  formatMarginPercent,
  formatPesewasAsGhs,
  parseGhsToPesewas,
  pesewasToInputString,
} from '../src/lib/inventoryMath';
import {
  buildProductImagePath,
  isValidProductImagePath,
  validateImageFile,
} from '../src/lib/supabase/storage';
import {
  createInventoryService,
  isListingPubliclyVisible,
  mapPublicListingToProduct,
  validateInventoryInput,
  type AdminInventoryItem,
  type DbCategory,
  type InventoryBackend,
  type SaveAdminProductInput,
} from '../src/lib/supabase/inventory';
import type { Tables, TablesInsert, TablesUpdate } from '../src/types/database.types';

const MIGRATION_PATH = path.resolve(
  import.meta.dirname,
  '../supabase/migrations/20261205030000_admin_inventory_costs_and_rls.sql'
);

const ADMIN_UID = 'DXKaXE98rVNVhAgPApxIZDdNgNJ2';
const OTHER_UID = 'firebase-ordinary-user-1';
const CATEGORY_VINTAGE_ID = '10000000-0000-0000-0000-000000000001';
const LISTING_UUID_1 = '20000000-0000-0000-0000-000000000101';
const LISTING_UUID_2 = '20000000-0000-0000-0000-000000000102';
const IMG_UUID_1 = '30000000-0000-0000-0000-000000000001';

function makeValidInput(overrides: Partial<SaveAdminProductInput> = {}): SaveAdminProductInput {
  return {
    title: 'Vintage 90s Denim Jacket',
    description: 'Washed blue heavyweight denim jacket, steamed and inspected in Accra.',
    defects: 'Light fading on collar',
    categoryId: CATEGORY_VINTAGE_ID,
    gender: 'Unisex',
    brand: "Levi's",
    size: 'L',
    condition: 'Slightly used',
    location: 'Accra',
    deliveryOption: 'Pickup & Rider Delivery',
    negotiable: true,
    pricePesewas: 8500,
    previousPricePesewas: 11000,
    acquisitionCostPesewas: 3500,
    cleaningRepairCostPesewas: 500,
    stock: 1,
    status: 'draft',
    ...overrides,
  };
}

interface FakeFile {
  name: string;
}

function createInMemoryBackend(options: {
  isAdmin: boolean;
  failOnUpsertImages?: boolean;
}) {
  const categories: DbCategory[] = [
    { id: CATEGORY_VINTAGE_ID, slug: 'vintage', name: 'Vintage', sort_order: 1, is_active: true },
  ];
  const sellerProfiles = new Map<string, { shop_name: string; location: string }>();
  const listings = new Map<string, Tables<'listings'>>();
  const costs = new Map<string, { acquisition: number; cleaning: number }>();
  const images = new Map<string, Tables<'listing_images'>>();
  const storageObjects = new Set<string>();
  const removedStorageLog: string[][] = [];

  let listingCounter = 0;
  const listingIds = [LISTING_UUID_1, LISTING_UUID_2];

  const hydrate = (id: string): AdminInventoryItem | null => {
    const row = listings.get(id);
    if (!row) return null;
    const cost = costs.get(id) ?? { acquisition: 0, cleaning: 0 };
    const imgs = Array.from(images.values())
      .filter((img) => img.listing_id === id)
      .sort((a, b) => a.position - b.position)
      .map((img) => ({
        id: img.id,
        listingId: img.listing_id,
        storagePath: img.storage_path,
        position: img.position,
        signedUrl: `https://signed.local/${img.storage_path}`,
      }));

    return {
      id: row.id,
      sellerId: row.seller_id,
      sellerShopName: sellerProfiles.get(row.seller_id)?.shop_name ?? 'THRIFTED Official',
      categoryId: row.category_id,
      categoryName: 'Vintage',
      categorySlug: 'vintage',
      title: row.title,
      description: row.description,
      defects: row.defects,
      gender: row.gender as AdminInventoryItem['gender'],
      brand: row.brand,
      pricePesewas: row.price_pesewas,
      previousPricePesewas: row.previous_price_pesewas,
      acquisitionCostPesewas: cost.acquisition,
      cleaningRepairCostPesewas: cost.cleaning,
      currency: 'GHS',
      condition: row.condition as AdminInventoryItem['condition'],
      size: row.size,
      location: row.location as AdminInventoryItem['location'],
      stock: row.stock,
      negotiable: row.negotiable,
      deliveryOption: row.delivery_option as AdminInventoryItem['deliveryOption'],
      status: row.status as AdminInventoryItem['status'],
      garmentArt: row.garment_art as unknown as AdminInventoryItem['garmentArt'],
      images: imgs,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  };

  const backend: InventoryBackend<FakeFile> = {
    async assertIsAdmin() {
      return options.isAdmin;
    },
    async ensureSellerProfile(ownerUid, defaultShopName, location) {
      if (!sellerProfiles.has(ownerUid)) {
        sellerProfiles.set(ownerUid, { shop_name: defaultShopName, location });
      }
    },
    async listCategories() {
      return categories;
    },
    async listAllAdminListings() {
      return Array.from(listings.keys())
        .map((id) => hydrate(id))
        .filter((x): x is AdminInventoryItem => x !== null);
    },
    async getAdminListingById(listingId) {
      return hydrate(listingId);
    },
    async insertListing(payload: TablesInsert<'listings'>) {
      const id = listingIds[listingCounter++] ?? crypto.randomUUID();
      const now = '2026-12-05T12:00:00.000Z';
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
        status: payload.status ?? 'draft',
        created_at: now,
        updated_at: now,
      };
      listings.set(id, row);
      return row;
    },
    async updateListing(listingId: string, payload: TablesUpdate<'listings'>) {
      const existing = listings.get(listingId);
      if (!existing) throw new Error('Listing not found');
      const updated: Tables<'listings'> = {
        ...existing,
        ...payload,
        updated_at: '2026-12-05T13:00:00.000Z',
      };
      listings.set(listingId, updated);
      return updated;
    },
    async deleteListing(listingId: string) {
      listings.delete(listingId);
      costs.delete(listingId);
      for (const [imgId, img] of images.entries()) {
        if (img.listing_id === listingId) images.delete(imgId);
      }
    },
    async upsertListingCosts(payload: TablesInsert<'listing_costs'>) {
      costs.set(payload.listing_id, {
        acquisition: payload.acquisition_cost_pesewas ?? 0,
        cleaning: payload.cleaning_repair_cost_pesewas ?? 0,
      });
    },
    async uploadImage(ownerUid, listingId, _file, id) {
      const storagePath = buildProductImagePath(ownerUid, listingId, id);
      const reservation = images.get(id);
      if (!reservation || reservation.storage_path !== storagePath) {
        throw new Error('Storage image reservation was not created before upload.');
      }
      storageObjects.add(storagePath);
      return { id, storagePath };
    },
    async removeStorageObjects(paths) {
      removedStorageLog.push([...paths]);
      for (const p of paths) storageObjects.delete(p);
    },
    async deleteImageRows(ids) {
      for (const id of ids) images.delete(id);
    },
    async upsertImageRows(rows) {
      if (options.failOnUpsertImages) {
        throw new Error('Simulated DB image metadata failure');
      }
      for (const r of rows) {
        const id = r.id ?? crypto.randomUUID();
        images.set(id, {
          id,
          listing_id: r.listing_id,
          storage_path: r.storage_path,
          position: r.position ?? 0,
          created_at: '2026-12-05T12:00:00.000Z',
          updated_at: '2026-12-05T12:00:00.000Z',
        });
      }
    },
  };

  return {
    backend,
    sellerProfiles,
    listings,
    costs,
    images,
    storageObjects,
    removedStorageLog,
  };
}

// ---------------------------------------------------------------------------
// 1. Cost, profit, margin, and GHS currency math (integer pesewas)
// ---------------------------------------------------------------------------

test('calculateListingFinancials matches exact GHS 35 + 5 cost / 85 price example', () => {
  const result = calculateListingFinancials({
    acquisitionCostPesewas: 3500,
    cleaningRepairCostPesewas: 500,
    sellingPricePesewas: 8500,
  });

  assert.equal(result.totalCostPesewas, 4000);
  assert.equal(result.grossProfitPesewas, 4500);
  assert.equal(result.grossMarginPercent, 52.94);
  assert.equal(formatMarginPercent(result.grossMarginPercent), '52.94%');
  assert.equal(formatPesewasAsGhs(result.grossProfitPesewas), 'GH₵ 45.00');
});

test('calculateListingFinancials handles zero selling price and negative profit safely', () => {
  const zeroPrice = calculateListingFinancials({
    acquisitionCostPesewas: 2000,
    cleaningRepairCostPesewas: 500,
    sellingPricePesewas: 0,
  });
  assert.equal(zeroPrice.totalCostPesewas, 2500);
  assert.equal(zeroPrice.grossProfitPesewas, -2500);
  assert.equal(zeroPrice.grossMarginPercent, null);
  assert.equal(formatMarginPercent(zeroPrice.grossMarginPercent), '—');

  const belowCost = calculateListingFinancials({
    acquisitionCostPesewas: 8000,
    cleaningRepairCostPesewas: 2000,
    sellingPricePesewas: 7500,
  });
  assert.equal(belowCost.grossProfitPesewas, -2500);
  assert.equal(belowCost.grossMarginPercent, -33.33);
  assert.equal(formatPesewasAsGhs(belowCost.grossProfitPesewas), '-GH₵ 25.00');
});

test('parseGhsToPesewas avoids float drift and rejects invalid values', () => {
  assert.equal(parseGhsToPesewas('19.99'), 1999);
  assert.equal(parseGhsToPesewas('0.10'), 10);
  assert.equal(parseGhsToPesewas('85'), 8500);
  assert.equal(parseGhsToPesewas('1,250.5'), 125050);
  assert.equal(parseGhsToPesewas(''), 0);
  assert.equal(parseGhsToPesewas('-5'), null);
  assert.equal(parseGhsToPesewas('12.345'), null);
  assert.equal(parseGhsToPesewas('abc'), null);
  assert.equal(pesewasToInputString(8550), '85.50');
  assert.equal(pesewasToInputString(8500), '85');
});

test('computeInventorySummaryMetrics computes real totals and excludes archived rows', () => {
  const summary = computeInventorySummaryMetrics([
    // Published, stock 2: acq 7000, clean 1000, rev 17000
    { status: 'published', stock: 2, pricePesewas: 8500, acquisitionCostPesewas: 3500, cleaningRepairCostPesewas: 500 },
    // Draft, stock 1: acq 2000, clean 0, rev 5000
    { status: 'draft', stock: 1, pricePesewas: 5000, acquisitionCostPesewas: 2000, cleaningRepairCostPesewas: 0 },
    // Published, out of stock
    { status: 'published', stock: 0, pricePesewas: 9000, acquisitionCostPesewas: 4000, cleaningRepairCostPesewas: 500 },
    // Archived (`removed`): excluded from active totals
    { status: 'removed', stock: 5, pricePesewas: 10000, acquisitionCostPesewas: 4000, cleaningRepairCostPesewas: 1000 },
  ]);

  assert.equal(summary.totalListings, 3);
  assert.equal(summary.publishedCount, 2);
  assert.equal(summary.draftOrUnpublishedCount, 1);
  assert.equal(summary.archivedCount, 1);
  assert.equal(summary.outOfStockCount, 1);
  assert.equal(summary.totalUnitsInStock, 3);
  assert.equal(summary.totalAcquisitionCostPesewas, 9000);
  assert.equal(summary.totalCleaningRepairCostPesewas, 1000);
  assert.equal(summary.totalInventoryCostPesewas, 10000);
  assert.equal(summary.totalPotentialRevenuePesewas, 22000);
  assert.equal(summary.totalPotentialGrossProfitPesewas, 12000);
});

// ---------------------------------------------------------------------------
// 2. Storage path & image validation
// ---------------------------------------------------------------------------

test('buildProductImagePath and isValidProductImagePath enforce UID/listing/image.webp contract', () => {
  const validPath = buildProductImagePath(ADMIN_UID, LISTING_UUID_1, IMG_UUID_1);
  assert.equal(validPath, `${ADMIN_UID}/${LISTING_UUID_1}/${IMG_UUID_1}.webp`);
  assert.equal(isValidProductImagePath(validPath, ADMIN_UID, LISTING_UUID_1), true);
  assert.equal(isValidProductImagePath(validPath, OTHER_UID, LISTING_UUID_1), false);
  assert.equal(isValidProductImagePath(validPath, ADMIN_UID, LISTING_UUID_2), false);
  assert.equal(isValidProductImagePath(`${ADMIN_UID}/../${IMG_UUID_1}.webp`), false);
  assert.equal(isValidProductImagePath(`${ADMIN_UID}/${LISTING_UUID_1}/${IMG_UUID_1}.png`), false);
  assert.throws(() => buildProductImagePath('../evil', LISTING_UUID_1, IMG_UUID_1));
  assert.throws(() => buildProductImagePath(ADMIN_UID, 'not-a-uuid', IMG_UUID_1));

  assert.equal(validateImageFile({ name: 'ok.webp', type: 'image/webp', size: 1024 }), null);
  assert.ok(validateImageFile({ name: 'bad.gif', type: 'image/gif', size: 1024 }));
  assert.ok(validateImageFile({ name: 'empty.jpg', type: 'image/jpeg', size: 0 }));
  assert.ok(validateImageFile({ name: 'huge.png', type: 'image/png', size: 20 * 1024 * 1024 }));
});

// ---------------------------------------------------------------------------
// 3. Input validation & public storefront visibility rules
// ---------------------------------------------------------------------------

test('validateInventoryInput enforces database constraints', () => {
  assert.deepEqual(validateInventoryInput(makeValidInput()), {});

  const invalid = validateInventoryInput(
    makeValidInput({
      title: 'Hi',
      description: 'Too short',
      pricePesewas: 0,
      previousPricePesewas: 500,
      acquisitionCostPesewas: -10,
      cleaningRepairCostPesewas: -1,
      stock: 25,
    })
  );
  assert.ok(invalid.title);
  assert.ok(invalid.description);
  assert.ok(invalid.price);
  assert.ok(invalid.acquisitionCost);
  assert.ok(invalid.cleaningRepairCost);
  assert.ok(invalid.stock);
});

test('public storefront visibility requires status=published and stock>0 and strips internal costs', () => {
  assert.equal(isListingPubliclyVisible({ status: 'published', stock: 1 }), true);
  assert.equal(isListingPubliclyVisible({ status: 'published', stock: 0 }), false);
  assert.equal(isListingPubliclyVisible({ status: 'draft', stock: 3 }), false);
  assert.equal(isListingPubliclyVisible({ status: 'paused', stock: 2 }), false);
  assert.equal(isListingPubliclyVisible({ status: 'removed', stock: 2 }), false);

  const product = mapPublicListingToProduct({
    listing: {
      id: LISTING_UUID_1,
      seller_id: ADMIN_UID,
      category_id: CATEGORY_VINTAGE_ID,
      title: 'Vintage 90s Denim Jacket',
      description: 'Washed blue heavyweight denim jacket, steamed and inspected in Accra.',
      defects: null,
      gender: 'Unisex',
      brand: "Levi's",
      price_pesewas: 8500,
      previous_price_pesewas: 11000,
      currency: 'GHS',
      condition: 'Slightly used',
      size: 'L',
      location: 'Accra',
      stock: 2,
      negotiable: false,
      delivery_option: 'Pickup & Rider Delivery',
      garment_art: { silhouette: 'jacket', primaryColor: '#334155', secondaryColor: '#1E293B', accentColor: '#FACC15' },
      status: 'published',
      created_at: '2026-12-05T12:00:00.000Z',
      updated_at: '2026-12-05T12:00:00.000Z',
    },
    categoryName: 'Vintage',
    imageUrls: ['https://signed.local/img1.webp'],
  });

  assert.equal(product.price, 85);
  assert.equal(product.previousPrice, 110);
  assert.equal(product.active, true);
  assert.equal('acquisitionCostPesewas' in (product as unknown as Record<string, unknown>), false);
  assert.equal('cleaningRepairCostPesewas' in (product as unknown as Record<string, unknown>), false);
});

// ---------------------------------------------------------------------------
// 4. Admin CRUD, image preservation, rollback, and authorization
// ---------------------------------------------------------------------------

test('admin can create, edit, reorder images without losing untouched rows, publish, update stock, and delete', async () => {
  const state = createInMemoryBackend({ isAdmin: true });
  const service = createInventoryService({
    getCurrentUser: () => ({ uid: ADMIN_UID, displayName: 'Owner', email: 'owner@thrifted.gh' }),
    backend: state.backend,
  });

  // Create draft product with 2 uploaded images
  const created = await service.createProduct(makeValidInput(), {
    ordered: [
      { kind: 'new', newFileIndex: 0 },
      { kind: 'new', newFileIndex: 1 },
    ],
    newFiles: [{ name: 'front.webp' }, { name: 'back.webp' }],
    removed: [],
  });

  assert.equal(created.id, LISTING_UUID_1);
  assert.equal(state.sellerProfiles.has(ADMIN_UID), true);
  assert.equal(created.acquisitionCostPesewas, 3500);
  assert.equal(created.cleaningRepairCostPesewas, 500);
  assert.equal(created.images.length, 2);
  const firstImageId = created.images[0].id;
  const secondImageId = created.images[1].id;
  assert.equal(state.storageObjects.size, 2);

  // Edit: swap primary image order, keep both existing IDs, add 1 new image
  const reordered = await service.updateProduct(
    created.id,
    makeValidInput({ title: 'Vintage 90s Washed Denim Jacket', pricePesewas: 9500 }),
    {
      ordered: [
        { kind: 'existing', id: secondImageId, storagePath: created.images[1].storagePath },
        { kind: 'existing', id: firstImageId, storagePath: created.images[0].storagePath },
        { kind: 'new', newFileIndex: 0 },
      ],
      newFiles: [{ name: 'tag.webp' }],
      removed: [],
    }
  );

  assert.equal(reordered.title, 'Vintage 90s Washed Denim Jacket');
  assert.equal(reordered.pricePesewas, 9500);
  const thirdImageId = reordered.images[2].id;
  assert.deepEqual(
    reordered.images.map((i) => ({ id: i.id, position: i.position })),
    [
      { id: secondImageId, position: 0 },
      { id: firstImageId, position: 1 },
      { id: thirdImageId, position: 2 },
    ]
  );
  assert.equal(state.storageObjects.size, 3);

  // Explicitly remove one image -> deletes DB row + Storage object, preserves other 2
  const afterRemove = await service.updateProduct(created.id, makeValidInput(), {
    ordered: [
      { kind: 'existing', id: secondImageId, storagePath: created.images[1].storagePath },
      { kind: 'existing', id: thirdImageId, storagePath: reordered.images[2].storagePath },
    ],
    newFiles: [],
    removed: [{ id: firstImageId, storagePath: created.images[0].storagePath }],
  });
  assert.equal(afterRemove.images.length, 2);
  assert.equal(state.storageObjects.has(created.images[0].storagePath), false);
  assert.equal(state.storageObjects.size, 2);

  // Publish & stock updates
  const published = await service.updateStatus(created.id, 'published');
  assert.equal(published.status, 'published');

  const restocked = await service.updateStock(created.id, 4);
  assert.equal(restocked.stock, 4);
  await assert.rejects(() => service.updateStock(created.id, 21), /between 0 and 20/);

  // Permanent delete removes Storage objects before deleting listing row
  await service.deleteProduct(created.id);
  assert.equal(state.listings.size, 0);
  assert.equal(state.costs.size, 0);
  assert.equal(state.storageObjects.size, 0);
});

test('failed image metadata upsert rolls back newly uploaded Storage objects', async () => {
  const state = createInMemoryBackend({ isAdmin: true, failOnUpsertImages: true });
  const service = createInventoryService({
    getCurrentUser: () => ({ uid: ADMIN_UID, displayName: 'Owner', email: 'owner@thrifted.gh' }),
    backend: state.backend,
  });

  await assert.rejects(
    () =>
      service.createProduct(makeValidInput(), {
        ordered: [{ kind: 'new', newFileIndex: 0 }],
        newFiles: [{ name: 'front.webp' }],
        removed: [],
      }),
    /Simulated DB image metadata failure/
  );

  assert.equal(state.storageObjects.size, 0, 'newly uploaded Storage objects must be rolled back');
});

test('authorized admin can upload images to another sellers listing', async () => {
  const state = createInMemoryBackend({ isAdmin: true });
  await state.backend.insertListing({
    seller_id: OTHER_UID,
    category_id: CATEGORY_VINTAGE_ID,
    title: 'Other Seller Vintage Shirt',
    description: 'Authentic vintage button-up owned by another seller account.',
    gender: 'Men',
    brand: 'Zara',
    price_pesewas: 6000,
    condition: 'Used',
    size: 'M',
    location: 'Kumasi',
    stock: 1,
    delivery_option: 'Pickup only',
    status: 'draft',
  });

  const service = createInventoryService({
    getCurrentUser: () => ({ uid: ADMIN_UID, displayName: 'Owner', email: 'owner@thrifted.gh' }),
    backend: state.backend,
  });

  const updated = await service.updateProduct(LISTING_UUID_1, makeValidInput(), {
    ordered: [{ kind: 'new', newFileIndex: 0 }],
    newFiles: [{ name: 'admin-upload.webp' }],
    removed: [],
  });

  assert.equal(updated.images.length, 1);
  assert.equal(
    updated.images[0]?.storagePath,
    buildProductImagePath(OTHER_UID, LISTING_UUID_1, updated.images[0]!.id)
  );
  assert.equal(state.storageObjects.size, 1);
});

test('unauthenticated and non-admin users are blocked from all admin inventory operations', async () => {
  const unauthState = createInMemoryBackend({ isAdmin: false });
  const unauthService = createInventoryService({
    getCurrentUser: () => null,
    backend: unauthState.backend,
  });
  await assert.rejects(() => unauthService.listInventory(), /Sign in with an administrator/);
  await assert.rejects(() => unauthService.createProduct(makeValidInput()), /Sign in with an administrator/);

  const ordinaryState = createInMemoryBackend({ isAdmin: false });
  const ordinaryService = createInventoryService({
    getCurrentUser: () => ({ uid: OTHER_UID, displayName: 'Buyer', email: 'buyer@example.com' }),
    backend: ordinaryState.backend,
  });
  await assert.rejects(() => ordinaryService.listInventory(), /Access denied/);
  await assert.rejects(() => ordinaryService.createProduct(makeValidInput()), /Access denied/);
  await assert.rejects(() => ordinaryService.updateStock(LISTING_UUID_1, 2), /Access denied/);
  await assert.rejects(() => ordinaryService.updateStatus(LISTING_UUID_1, 'published'), /Access denied/);
  await assert.rejects(() => ordinaryService.deleteProduct(LISTING_UUID_1), /Access denied/);
  assert.equal(ordinaryState.listings.size, 0);
});

// ---------------------------------------------------------------------------
// 5. Migration SQL security audit
// ---------------------------------------------------------------------------

test('20261205030000 migration enables RLS on listing_costs, adds admin policies, and defers position unique constraint', () => {
  const sql = fs.readFileSync(MIGRATION_PATH, 'utf8').replace(/--.*$/gm, '');

  assert.match(sql, /create table if not exists public\.listing_costs/i);
  assert.match(sql, /acquisition_cost_pesewas integer not null default 0 check \(acquisition_cost_pesewas >= 0\)/i);
  assert.match(sql, /cleaning_repair_cost_pesewas integer not null default 0 check \(cleaning_repair_cost_pesewas >= 0\)/i);
  assert.match(sql, /alter table public\.listing_costs enable row level security;/i);
  assert.match(sql, /revoke all on table public\.listing_costs from public, anon, authenticated;/i);
  assert.match(sql, /on public\.listing_costs as restrictive to anon, authenticated[\s\S]*?is_thrifted_firebase_jwt\(\)/i);
  assert.match(sql, /on public\.listing_costs for all to anon, authenticated[\s\S]*?is_thrifted_admin\(\)/i);
  assert.match(sql, /on public\.listings for select to anon, authenticated[\s\S]*?is_thrifted_admin\(\)/i);
  assert.match(sql, /on public\.listing_images for all to anon, authenticated[\s\S]*?is_thrifted_admin\(\)/i);
  assert.match(sql, /unique \(listing_id, position\)\s+deferrable initially deferred/i);
  assert.match(sql, /on storage\.objects for select to anon, authenticated[\s\S]*?is_thrifted_admin\(\)/i);
  assert.match(sql, /on storage\.objects for delete to anon, authenticated[\s\S]*?is_thrifted_admin\(\)/i);
});
