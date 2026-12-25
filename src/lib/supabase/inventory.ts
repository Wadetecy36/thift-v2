import type { User } from 'firebase/auth';
import type {
  Category,
  Condition,
  DeliveryOption,
  GarmentArtSpec,
  Gender,
  GhanaLocation,
  Product,
  Seller,
} from '../../types/marketplace';
import type { Json, Tables, TablesInsert, TablesUpdate } from '../../types/database.types';
import { getFirebaseAuth } from '../firebase/client';
import { realtimeDiagnostics } from '../realtime/diagnostics';
import { getSupabaseClient } from './client';
import type {
  RealtimeChannelLike,
  RealtimeClientLike,
  RealtimeSubscriptionStatus,
} from './notifications';
import { synchronizeCurrentProfile } from './profile';
import { getMediaClient, isValidR2MediaKey } from '../media/client';
import {
  buildProductImagePath,
  isValidListingStoragePath,
  MAX_IMAGES_PER_LISTING,
  removeListingMediaObjects,
  resolveProductImageUrls,
  uploadProductImageObject,
} from './storage';

export type ListingStatus = 'draft' | 'published' | 'paused' | 'removed';

export interface DbCategory {
  id: string;
  slug: string;
  name: string;
  sort_order: number;
  is_active: boolean;
}

export interface AdminListingImage {
  id: string;
  listingId: string;
  storagePath: string;
  position: number;
  signedUrl: string | null;
}

export interface AdminInventoryItem {
  id: string;
  sellerId: string;
  sellerShopName: string;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  title: string;
  description: string;
  defects: string | null;
  gender: Gender;
  brand: string;
  pricePesewas: number;
  previousPricePesewas: number | null;
  acquisitionCostPesewas: number;
  cleaningRepairCostPesewas: number;
  currency: 'GHS';
  condition: Condition;
  size: string;
  location: GhanaLocation;
  stock: number;
  negotiable: boolean;
  deliveryOption: DeliveryOption;
  status: ListingStatus;
  garmentArt: GarmentArtSpec;
  images: AdminListingImage[];
  createdAt: string;
  updatedAt: string;
}

export interface SaveAdminProductInput {
  title: string;
  description: string;
  defects?: string | null;
  categoryId: string;
  gender: Gender;
  brand: string;
  size: string;
  condition: Condition;
  location: GhanaLocation;
  deliveryOption: DeliveryOption;
  negotiable?: boolean;
  pricePesewas: number;
  previousPricePesewas?: number | null;
  acquisitionCostPesewas: number;
  cleaningRepairCostPesewas: number;
  stock: number;
  status: ListingStatus;
  garmentArt?: GarmentArtSpec;
}

export interface ImageOrderEntry {
  kind: 'existing' | 'new';
  /** Existing listing_images.id (when kind === 'existing') */
  id?: string;
  /** Existing storage_path (when kind === 'existing') */
  storagePath?: string;
  /** Index into `newFiles` array (when kind === 'new') */
  newFileIndex?: number;
}

export interface InventoryImageMutation<TFile = File> {
  /** Final ordered list of images (index 0 = primary image) */
  ordered: ImageOrderEntry[];
  /** Newly added image files referenced by `newFileIndex` */
  newFiles: TFile[];
  /** Existing images explicitly removed by the admin */
  removed: { id: string; storagePath: string }[];
}

export const VALID_CATEGORIES: readonly Category[] = [
  "Women's Clothing",
  "Men's Clothing",
  'Shoes',
  'Bags',
  'Accessories',
  'Streetwear',
  'Vintage',
  'Sportswear',
];

export const VALID_GHANA_LOCATIONS: readonly GhanaLocation[] = [
  'Accra',
  'Madina',
  'Osu',
  'East Legon',
  'Kasoa',
  'Tema',
  'Kumasi',
  'Takoradi',
  'Cape Coast',
];

export const VALID_CONDITIONS: readonly Condition[] = ['New', 'Slightly used', 'Used'];
export const VALID_GENDERS: readonly Gender[] = ['Women', 'Men', 'Unisex'];
export const VALID_DELIVERY_OPTIONS: readonly DeliveryOption[] = [
  'Pickup & Rider Delivery',
  'Pickup only',
  'Rider Delivery',
];
export const VALID_LISTING_STATUSES: readonly ListingStatus[] = [
  'draft',
  'published',
  'paused',
  'removed',
];
export const MAX_LISTING_STOCK = 20;

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export function getDefaultGarmentArt(categoryName: string): GarmentArtSpec {
  const lower = categoryName.toLowerCase();
  if (lower.includes('shoe')) {
    return { silhouette: 'sneakers', primaryColor: '#2E1065', secondaryColor: '#E5E1EC', accentColor: '#FACC15' };
  }
  if (lower.includes('bag')) {
    return { silhouette: 'bag', primaryColor: '#5B3A29', secondaryColor: '#3B2317', accentColor: '#FACC15' };
  }
  if (lower.includes('accessor')) {
    return { silhouette: 'cap', primaryColor: '#18181B', secondaryColor: '#6D28D9', accentColor: '#FACC15' };
  }
  if (lower.includes('women')) {
    return { silhouette: 'dress', primaryColor: '#6D28D9', secondaryColor: '#2E1065', accentColor: '#EDE9FE' };
  }
  if (lower.includes('street')) {
    return { silhouette: 'hoodie', primaryColor: '#18181B', secondaryColor: '#3F3F46', accentColor: '#FACC15' };
  }
  if (lower.includes('vintage')) {
    return { silhouette: 'jacket', primaryColor: '#334155', secondaryColor: '#1E293B', accentColor: '#FACC15' };
  }
  if (lower.includes('sport')) {
    return { silhouette: 'jersey', primaryColor: '#6D28D9', secondaryColor: '#FACC15', accentColor: '#FFFFFF' };
  }
  return { silhouette: 'shirt', primaryColor: '#4C1D95', secondaryColor: '#EDE9FE', accentColor: '#18181B' };
}

function parseGarmentArt(raw: Json, categoryName: string): GarmentArtSpec {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.silhouette === 'string' && typeof obj.primaryColor === 'string') {
      return obj as unknown as GarmentArtSpec;
    }
  }
  return getDefaultGarmentArt(categoryName);
}

/**
 * Validates product fields against the exact PostgreSQL schema constraints
 * before any write hits Supabase. Returns a map of field -> error message.
 */
export function validateInventoryInput(
  input: SaveAdminProductInput
): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  const description = input.description.trim();
  const size = input.size.trim();
  const brand = input.brand.trim();

  if (title.length < 4 || title.length > 160) {
    errors.title = 'Product name must be between 4 and 160 characters.';
  }
  if (description.length < 15 || description.length > 5000) {
    errors.description = 'Description must be between 15 and 5,000 characters.';
  }
  if (input.defects && input.defects.length > 2000) {
    errors.defects = 'Defects note must be 2,000 characters or fewer.';
  }
  if (!UUID_REGEX.test(input.categoryId)) {
    errors.categoryId = 'Select a valid category.';
  }
  if (brand.length > 120) {
    errors.brand = 'Brand name must be 120 characters or fewer.';
  }
  if (size.length < 1 || size.length > 32) {
    errors.size = 'Size is required (1–32 characters).';
  }
  if (!VALID_CONDITIONS.includes(input.condition)) {
    errors.condition = 'Select New, Slightly used, or Used.';
  }
  if (!VALID_GENDERS.includes(input.gender)) {
    errors.gender = 'Select Women, Men, or Unisex.';
  }
  if (!VALID_GHANA_LOCATIONS.includes(input.location)) {
    errors.location = 'Select a valid Ghana location.';
  }
  if (!VALID_DELIVERY_OPTIONS.includes(input.deliveryOption)) {
    errors.deliveryOption = 'Select a valid delivery option.';
  }
  if (!VALID_LISTING_STATUSES.includes(input.status)) {
    errors.status = 'Invalid publication status.';
  }
  if (!Number.isInteger(input.pricePesewas) || input.pricePesewas <= 0) {
    errors.price = 'Selling price must be greater than GH₵ 0.00.';
  }
  if (
    input.previousPricePesewas !== undefined &&
    input.previousPricePesewas !== null &&
    (!Number.isInteger(input.previousPricePesewas) ||
      input.previousPricePesewas <= input.pricePesewas)
  ) {
    errors.previousPrice = 'Previous price must be greater than the selling price.';
  }
  if (
    !Number.isInteger(input.acquisitionCostPesewas) ||
    input.acquisitionCostPesewas < 0
  ) {
    errors.acquisitionCost = 'Acquisition cost cannot be negative.';
  }
  if (
    !Number.isInteger(input.cleaningRepairCostPesewas) ||
    input.cleaningRepairCostPesewas < 0
  ) {
    errors.cleaningRepairCost = 'Cleaning & repair cost cannot be negative.';
  }
  if (
    !Number.isInteger(input.stock) ||
    input.stock < 0 ||
    input.stock > MAX_LISTING_STOCK
  ) {
    errors.stock = `Stock quantity must be a whole number between 0 and ${MAX_LISTING_STOCK}.`;
  }

  return errors;
}

/**
 * Pure helper mapping a published database listing row to the public storefront `Product` shape.
 * Guarantees private cost fields are never included on public `Product` objects.
 */
export function mapPublicListingToProduct(params: {
  listing: Tables<'listings'>;
  categoryName: string;
  imageUrls: string[];
}): Product {
  const { listing, categoryName, imageUrls } = params;
  const safeImages = imageUrls.filter(Boolean);
  return {
    id: listing.id,
    title: listing.title,
    description: listing.description,
    defects: listing.defects ?? undefined,
    category: categoryName as Category,
    gender: listing.gender as Gender,
    brand: listing.brand || 'Local / Unbranded',
    price: listing.price_pesewas / 100,
    previousPrice:
      listing.previous_price_pesewas !== null
        ? listing.previous_price_pesewas / 100
        : undefined,
    condition: listing.condition as Condition,
    size: listing.size,
    location: listing.location as GhanaLocation,
    sellerId: listing.seller_id,
    stock: listing.stock,
    negotiable: listing.negotiable,
    popularity: 50,
    createdAt: listing.created_at,
    deliveryOption: listing.delivery_option as DeliveryOption,
    imageUrl: safeImages[0],
    images: safeImages.length > 0 ? safeImages : undefined,
    garmentArt: parseGarmentArt(listing.garment_art, categoryName),
    isUserListing: false,
    active: listing.status === 'published' && listing.stock > 0,
  };
}

export function isListingPubliclyVisible(listing: {
  status: string;
  stock: number;
}): boolean {
  return listing.status === 'published' && listing.stock > 0;
}

type FirebaseIdentity = Pick<User, 'uid' | 'displayName' | 'email'>;

export interface InventoryBackend<TFile = File> {
  assertIsAdmin(): Promise<boolean>;
  ensureSellerProfile(ownerUid: string, defaultShopName: string, location: GhanaLocation): Promise<void>;
  listCategories(): Promise<DbCategory[]>;
  listAllAdminListings(): Promise<AdminInventoryItem[]>;
  getAdminListingById(listingId: string): Promise<AdminInventoryItem | null>;
  insertListing(payload: TablesInsert<'listings'>): Promise<Tables<'listings'>>;
  updateListing(listingId: string, payload: TablesUpdate<'listings'>): Promise<Tables<'listings'>>;
  deleteListing(listingId: string): Promise<void>;
  upsertListingCosts(payload: TablesInsert<'listing_costs'>): Promise<void>;
  uploadImage(
    ownerUid: string,
    listingId: string,
    file: TFile,
    imageId: string
  ): Promise<{ id: string; storagePath: string }>;
  uploadR2Image?: (
    ownerUid: string,
    listingId: string,
    file: TFile
  ) => Promise<{ id: string; storagePath: string }>;
  removeStorageObjects(storagePaths: readonly string[]): Promise<void>;
  deleteImageRows(imageIds: readonly string[]): Promise<void>;
  upsertImageRows(rows: TablesInsert<'listing_images'>[]): Promise<void>;
}

export function createInventoryService<TFile = File>(deps: {
  getCurrentUser(): FirebaseIdentity | null;
  backend: InventoryBackend<TFile>;
}) {
  async function requireAuthorizedAdmin(): Promise<FirebaseIdentity> {
    const user = deps.getCurrentUser();
    if (!user || !user.uid.trim()) {
      throw new Error('Sign in with an administrator account to manage inventory.');
    }
    const isAdmin = await deps.backend.assertIsAdmin();
    if (isAdmin !== true) {
      throw new Error('Access denied: administrator permissions are required.');
    }
    return user;
  }

  async function syncListingImages(
    ownerUid: string,
    listingId: string,
    mutation: InventoryImageMutation<TFile>,
    previousImages: readonly AdminListingImage[] = [],
    actorUid: string = ownerUid
  ): Promise<void> {
    if (mutation.ordered.length > MAX_IMAGES_PER_LISTING) {
      throw new Error(`You can attach up to ${MAX_IMAGES_PER_LISTING} images per product.`);
    }

    // 1. Validate existing paths belong to this listing before uploading anything
    const referencedFileIndexes = new Set<number>();
    for (const entry of mutation.ordered) {
      if (entry.kind === 'existing') {
        if (
          !entry.id ||
          !entry.storagePath ||
          (!isValidListingStoragePath(entry.storagePath, ownerUid, listingId) &&
            !isValidR2MediaKey(entry.storagePath, 'listings', actorUid))
        ) {
          throw new Error('Existing image record failed ownership or path validation.');
        }
      } else {
        const index = entry.newFileIndex ?? -1;
        if (
          index < 0 ||
          index >= mutation.newFiles.length ||
          referencedFileIndexes.has(index)
        ) {
          throw new Error('Image order references a missing or duplicated file.');
        }
        referencedFileIndexes.add(index);
      }
    }
    if (referencedFileIndexes.size !== mutation.newFiles.length) {
      throw new Error('Every new image file must be included exactly once in the photo order.');
    }

    if (typeof deps.backend.uploadR2Image === 'function') {
      const uploadedItems: { id: string; storagePath: string }[] = [];
      let rowsPersisted = false;
      try {
        for (const file of mutation.newFiles) {
          const uploaded = await deps.backend.uploadR2Image(actorUid, listingId, file);
          if (!isValidR2MediaKey(uploaded.storagePath, 'listings', actorUid)) {
            throw new Error('Uploaded R2 object key failed ownership or path validation.');
          }
          uploadedItems.push(uploaded);
        }

        const removedIds = mutation.removed.map((r) => r.id).filter(Boolean);
        if (removedIds.length > 0) {
          await deps.backend.deleteImageRows(removedIds);
        }

        const upsertRows: TablesInsert<'listing_images'>[] = mutation.ordered.map(
          (entry, position) => {
            if (entry.kind === 'existing') {
              return {
                id: entry.id!,
                listing_id: listingId,
                storage_path: entry.storagePath!,
                position,
              };
            }
            const uploaded = uploadedItems[entry.newFileIndex ?? -1];
            if (!uploaded) {
              throw new Error('Image order references a missing uploaded file.');
            }
            return {
              id: uploaded.id,
              listing_id: listingId,
              storage_path: uploaded.storagePath,
              position,
            };
          }
        );

        if (upsertRows.length > 0) {
          await deps.backend.upsertImageRows(upsertRows);
          rowsPersisted = true;
        }
      } catch (err) {
        const cleanupErrors: string[] = [];
        if (uploadedItems.length > 0) {
          try {
            await deps.backend.removeStorageObjects(uploadedItems.map((item) => item.storagePath));
          } catch (cleanupError) {
            cleanupErrors.push(
              cleanupError instanceof Error ? cleanupError.message : 'Storage cleanup failed.'
            );
          }
          if (rowsPersisted) {
            try {
              await deps.backend.deleteImageRows(uploadedItems.map((item) => item.id));
            } catch (cleanupError) {
              cleanupErrors.push(
                cleanupError instanceof Error
                  ? cleanupError.message
                  : 'Image row rollback failed.'
              );
            }
          }
        }
        if (previousImages.length > 0) {
          try {
            await deps.backend.upsertImageRows(
              previousImages.map((image) => ({
                id: image.id,
                listing_id: listingId,
                storage_path: image.storagePath,
                position: image.position,
              }))
            );
          } catch (cleanupError) {
            cleanupErrors.push(
              cleanupError instanceof Error
                ? cleanupError.message
                : 'Image metadata restore failed.'
            );
          }
        }
        if (cleanupErrors.length > 0) {
          const originalMessage =
            err instanceof Error ? err.message : 'Unknown image upload failure.';
          throw new Error(
            `${originalMessage} Cleanup was incomplete: ${cleanupErrors.join('; ')}`
          );
        }
        throw err;
      }

      const removedPaths = mutation.removed
        .map((r) => r.storagePath)
        .filter(
          (p) =>
            isValidListingStoragePath(p, ownerUid, listingId) ||
            isValidR2MediaKey(p, 'listings', actorUid)
        );
      if (removedPaths.length > 0) {
        await deps.backend.removeStorageObjects(removedPaths);
      }
      return;
    }

    // Legacy reservation flow for pre-R2 backends
    const reservations = mutation.newFiles.map(() => {
      const id = crypto.randomUUID();
      return { id, storagePath: buildProductImagePath(ownerUid, listingId, id) };
    });
    try {
      const removedIds = mutation.removed.map((r) => r.id).filter(Boolean);
      if (removedIds.length > 0) {
        await deps.backend.deleteImageRows(removedIds);
      }

      const upsertRows: TablesInsert<'listing_images'>[] = mutation.ordered.map((entry, position) => {
        if (entry.kind === 'existing') {
          return {
            id: entry.id!,
            listing_id: listingId,
            storage_path: entry.storagePath!,
            position,
          };
        }
        const reservation = reservations[entry.newFileIndex ?? -1];
        if (!reservation) {
          throw new Error('Image order references a missing uploaded file.');
        }
        return {
          id: reservation.id,
          listing_id: listingId,
          storage_path: reservation.storagePath,
          position,
        };
      });

      if (upsertRows.length > 0) {
        await deps.backend.upsertImageRows(upsertRows);
      }

      for (const [index, file] of mutation.newFiles.entries()) {
        const reservation = reservations[index]!;
        const uploaded = await deps.backend.uploadImage(
          ownerUid,
          listingId,
          file,
          reservation.id
        );
        if (
          uploaded.id !== reservation.id ||
          uploaded.storagePath !== reservation.storagePath ||
          !isValidListingStoragePath(uploaded.storagePath, ownerUid, listingId)
        ) {
          throw new Error('Uploaded image path failed reservation or ownership validation.');
        }
      }
    } catch (err) {
      const cleanupErrors: string[] = [];
      if (reservations.length > 0) {
        try {
          await deps.backend.removeStorageObjects(reservations.map((item) => item.storagePath));
        } catch (cleanupError) {
          cleanupErrors.push(
            cleanupError instanceof Error ? cleanupError.message : 'Storage cleanup failed.'
          );
        }
        try {
          await deps.backend.deleteImageRows(reservations.map((item) => item.id));
        } catch (cleanupError) {
          cleanupErrors.push(
            cleanupError instanceof Error ? cleanupError.message : 'Reservation cleanup failed.'
          );
        }
      }
      if (previousImages.length > 0) {
        try {
          await deps.backend.upsertImageRows(
            previousImages.map((image) => ({
              id: image.id,
              listing_id: listingId,
              storage_path: image.storagePath,
              position: image.position,
            }))
          );
        } catch (cleanupError) {
          cleanupErrors.push(
            cleanupError instanceof Error ? cleanupError.message : 'Image metadata restore failed.'
          );
        }
      }
      if (cleanupErrors.length > 0) {
        const originalMessage = err instanceof Error ? err.message : 'Unknown image upload failure.';
        throw new Error(
          `${originalMessage} Cleanup was incomplete: ${cleanupErrors.join('; ')}`
        );
      }
      throw err;
    }

    const removedPaths = mutation.removed
      .map((r) => r.storagePath)
      .filter((p) => isValidListingStoragePath(p, ownerUid, listingId));
    if (removedPaths.length > 0) {
      await deps.backend.removeStorageObjects(removedPaths);
    }
  }

  return {
    async listCategories(): Promise<DbCategory[]> {
      await requireAuthorizedAdmin();
      return deps.backend.listCategories();
    },

    async listInventory(): Promise<AdminInventoryItem[]> {
      await requireAuthorizedAdmin();
      return deps.backend.listAllAdminListings();
    },

    async createProduct(
      input: SaveAdminProductInput,
      imageMutation?: InventoryImageMutation<TFile>
    ): Promise<AdminInventoryItem> {
      const user = await requireAuthorizedAdmin();
      const validationErrors = validateInventoryInput(input);
      const firstError = Object.values(validationErrors)[0];
      if (firstError) {
        throw new Error(firstError);
      }

      const defaultShopName = 'THRIFTED Official';
      await deps.backend.ensureSellerProfile(user.uid, defaultShopName, input.location);

      const categories = await deps.backend.listCategories();
      const category = categories.find((c) => c.id === input.categoryId);
      const garmentArt =
        input.garmentArt ?? getDefaultGarmentArt(category?.name ?? 'Clothing');

      const created = await deps.backend.insertListing({
        seller_id: user.uid,
        category_id: input.categoryId,
        title: input.title.trim(),
        description: input.description.trim(),
        defects: input.defects?.trim() ? input.defects.trim() : null,
        gender: input.gender,
        brand: input.brand.trim() || 'Local / Unbranded',
        price_pesewas: input.pricePesewas,
        previous_price_pesewas: input.previousPricePesewas ?? null,
        currency: 'GHS',
        condition: input.condition,
        size: input.size.trim(),
        location: input.location,
        stock: input.stock,
        negotiable: input.negotiable ?? false,
        delivery_option: input.deliveryOption,
        garment_art: garmentArt as unknown as NonNullable<Json>,
        status: input.status,
      });

      await deps.backend.upsertListingCosts({
        listing_id: created.id,
        acquisition_cost_pesewas: input.acquisitionCostPesewas,
        cleaning_repair_cost_pesewas: input.cleaningRepairCostPesewas,
        currency: 'GHS',
      });

      if (imageMutation && (imageMutation.ordered.length > 0 || imageMutation.removed.length > 0)) {
        await syncListingImages(user.uid, created.id, imageMutation);
      }

      const full = await deps.backend.getAdminListingById(created.id);
      if (!full) {
        throw new Error('Product was created, but could not be reloaded from the database.');
      }
      return full;
    },

    async updateProduct(
      listingId: string,
      input: SaveAdminProductInput,
      imageMutation?: InventoryImageMutation<TFile>
    ): Promise<AdminInventoryItem> {
      const user = await requireAuthorizedAdmin();
      if (!UUID_REGEX.test(listingId)) {
        throw new Error('Invalid listing ID.');
      }
      const validationErrors = validateInventoryInput(input);
      const firstError = Object.values(validationErrors)[0];
      if (firstError) {
        throw new Error(firstError);
      }

      const existing = await deps.backend.getAdminListingById(listingId);
      if (!existing) {
        throw new Error('Product not found.');
      }

      const categories = await deps.backend.listCategories();
      const category = categories.find((c) => c.id === input.categoryId);
      const garmentArt =
        input.garmentArt ??
        existing.garmentArt ??
        getDefaultGarmentArt(category?.name ?? existing.categoryName);

      await deps.backend.updateListing(listingId, {
        category_id: input.categoryId,
        title: input.title.trim(),
        description: input.description.trim(),
        defects: input.defects?.trim() ? input.defects.trim() : null,
        gender: input.gender,
        brand: input.brand.trim() || 'Local / Unbranded',
        price_pesewas: input.pricePesewas,
        previous_price_pesewas: input.previousPricePesewas ?? null,
        condition: input.condition,
        size: input.size.trim(),
        location: input.location,
        stock: input.stock,
        negotiable: input.negotiable ?? existing.negotiable,
        delivery_option: input.deliveryOption,
        garment_art: garmentArt as unknown as NonNullable<Json>,
        status: input.status,
      });

      await deps.backend.upsertListingCosts({
        listing_id: listingId,
        acquisition_cost_pesewas: input.acquisitionCostPesewas,
        cleaning_repair_cost_pesewas: input.cleaningRepairCostPesewas,
        currency: 'GHS',
      });

      if (imageMutation) {
        await syncListingImages(
          existing.sellerId,
          listingId,
          imageMutation,
          existing.images,
          user.uid
        );
      }

      const updated = await deps.backend.getAdminListingById(listingId);
      if (!updated) {
        throw new Error('Product was updated, but could not be reloaded from the database.');
      }
      return updated;
    },

    async updateStock(listingId: string, stock: number): Promise<AdminInventoryItem> {
      await requireAuthorizedAdmin();
      if (!UUID_REGEX.test(listingId)) {
        throw new Error('Invalid listing ID.');
      }
      if (!Number.isInteger(stock) || stock < 0 || stock > MAX_LISTING_STOCK) {
        throw new Error(`Stock quantity must be a whole number between 0 and ${MAX_LISTING_STOCK}.`);
      }
      await deps.backend.updateListing(listingId, { stock });
      const updated = await deps.backend.getAdminListingById(listingId);
      if (!updated) throw new Error('Product not found after stock update.');
      return updated;
    },

    async updateStatus(listingId: string, status: ListingStatus): Promise<AdminInventoryItem> {
      await requireAuthorizedAdmin();
      if (!UUID_REGEX.test(listingId)) {
        throw new Error('Invalid listing ID.');
      }
      if (!VALID_LISTING_STATUSES.includes(status)) {
        throw new Error('Invalid publication status.');
      }
      await deps.backend.updateListing(listingId, { status });
      const updated = await deps.backend.getAdminListingById(listingId);
      if (!updated) throw new Error('Product not found after status update.');
      return updated;
    },

    async deleteProduct(listingId: string): Promise<void> {
      await requireAuthorizedAdmin();
      if (!UUID_REGEX.test(listingId)) {
        throw new Error('Invalid listing ID.');
      }
      const existing = await deps.backend.getAdminListingById(listingId);
      if (!existing) {
        throw new Error('Product not found.');
      }
      // Deliberate Storage API cleanup before deleting the listing row
      const paths = existing.images.map((img) => img.storagePath);
      if (paths.length > 0) {
        await deps.backend.removeStorageObjects(paths);
      }
      await deps.backend.deleteListing(listingId);
    },
  };
}

interface JoinedAdminListingRow extends Tables<'listings'> {
  categories: Pick<Tables<'categories'>, 'id' | 'name' | 'slug'> | null;
  seller_profiles: Pick<Tables<'seller_profiles'>, 'user_id' | 'shop_name' | 'location' | 'bio' | 'created_at'> | null;
  listing_images: Pick<Tables<'listing_images'>, 'id' | 'listing_id' | 'storage_path' | 'position'>[] | null;
  listing_costs:
    | Pick<Tables<'listing_costs'>, 'acquisition_cost_pesewas' | 'cleaning_repair_cost_pesewas'>
    | Pick<Tables<'listing_costs'>, 'acquisition_cost_pesewas' | 'cleaning_repair_cost_pesewas'>[]
    | null;
}

function hydrateAdminRows(
  rows: JoinedAdminListingRow[],
  signedUrlMap: Map<string, string>
): AdminInventoryItem[] {
  return rows.map((row) => {
    const categoryName = row.categories?.name ?? 'Uncategorized';
    const costRecord = Array.isArray(row.listing_costs)
      ? row.listing_costs[0] ?? null
      : row.listing_costs;
    const images = [...(row.listing_images ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((img) => ({
        id: img.id,
        listingId: img.listing_id,
        storagePath: img.storage_path,
        position: img.position,
        signedUrl: signedUrlMap.get(img.storage_path) ?? null,
      }));

    return {
      id: row.id,
      sellerId: row.seller_id,
      sellerShopName: row.seller_profiles?.shop_name ?? 'THRIFTED Store',
      categoryId: row.category_id,
      categoryName,
      categorySlug: row.categories?.slug ?? '',
      title: row.title,
      description: row.description,
      defects: row.defects,
      gender: row.gender as Gender,
      brand: row.brand,
      pricePesewas: row.price_pesewas,
      previousPricePesewas: row.previous_price_pesewas,
      acquisitionCostPesewas: costRecord?.acquisition_cost_pesewas ?? 0,
      cleaningRepairCostPesewas: costRecord?.cleaning_repair_cost_pesewas ?? 0,
      currency: 'GHS',
      condition: row.condition as Condition,
      size: row.size,
      location: row.location as GhanaLocation,
      stock: row.stock,
      negotiable: row.negotiable,
      deliveryOption: row.delivery_option as DeliveryOption,
      status: row.status as ListingStatus,
      garmentArt: parseGarmentArt(row.garment_art, categoryName),
      images,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });
}

const ADMIN_LISTING_SELECT = `
  *,
  categories ( id, name, slug ),
  seller_profiles ( user_id, shop_name, location, bio, created_at ),
  listing_images ( id, listing_id, storage_path, position ),
  listing_costs ( acquisition_cost_pesewas, cleaning_repair_cost_pesewas )
`;

const supabaseInventoryService = createInventoryService<File>({
  getCurrentUser: () => getFirebaseAuth().currentUser,
  backend: {
    async assertIsAdmin() {
      const { data, error } = await getSupabaseClient().rpc('is_thrifted_admin');
      if (error) throw error;
      return data === true;
    },

    async ensureSellerProfile(ownerUid, defaultShopName, location) {
      await synchronizeCurrentProfile();
      const { error } = await getSupabaseClient()
        .from('seller_profiles')
        .upsert(
          {
            user_id: ownerUid,
            shop_name: defaultShopName,
            location,
            bio: 'Official curated thrift inventory on THRIFTED Ghana.',
          },
          { onConflict: 'user_id', ignoreDuplicates: true }
        );
      if (error) throw error;
    },

    async listCategories() {
      const { data, error } = await getSupabaseClient()
        .from('categories')
        .select('id, slug, name, sort_order, is_active')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },

    async listAllAdminListings() {
      const { data, error } = await getSupabaseClient()
        .from('listings')
        .select(ADMIN_LISTING_SELECT)
        .order('created_at', { ascending: false });
      if (error) throw error;
      const rows = (data ?? []) as unknown as JoinedAdminListingRow[];
      const allPaths = rows.flatMap((r) => (r.listing_images ?? []).map((img) => img.storage_path));
      const signedMap = await resolveProductImageUrls(allPaths);
      return hydrateAdminRows(rows, signedMap);
    },

    async getAdminListingById(listingId) {
      const { data, error } = await getSupabaseClient()
        .from('listings')
        .select(ADMIN_LISTING_SELECT)
        .eq('id', listingId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const row = data as unknown as JoinedAdminListingRow;
      const paths = (row.listing_images ?? []).map((img) => img.storage_path);
      const signedMap = await resolveProductImageUrls(paths);
      return hydrateAdminRows([row], signedMap)[0] ?? null;
    },

    async insertListing(payload) {
      const { data, error } = await getSupabaseClient()
        .from('listings')
        .insert(payload)
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async updateListing(listingId, payload) {
      const { data, error } = await getSupabaseClient()
        .from('listings')
        .update(payload)
        .eq('id', listingId)
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async deleteListing(listingId) {
      const { error } = await getSupabaseClient()
        .from('listings')
        .delete()
        .eq('id', listingId);
      if (error) throw error;
    },

    async upsertListingCosts(payload) {
      const { error } = await getSupabaseClient()
        .from('listing_costs')
        .upsert(payload, { onConflict: 'listing_id' });
      if (error) throw error;
    },

    uploadImage: async (ownerUid, listingId, file, imageId) =>
      uploadProductImageObject(ownerUid, listingId, file, imageId),
    uploadR2Image: async (_ownerUid, _listingId, file) => {
      const uploaded = await getMediaClient().uploadListingImage(file);
      return { id: crypto.randomUUID(), storagePath: uploaded.key };
    },
    removeStorageObjects: removeListingMediaObjects,

    async deleteImageRows(imageIds) {
      const { error } = await getSupabaseClient()
        .from('listing_images')
        .delete()
        .in('id', [...imageIds]);
      if (error) throw error;
    },

    async upsertImageRows(rows) {
      const { error } = await getSupabaseClient()
        .from('listing_images')
        .upsert(rows, { onConflict: 'id' });
      if (error) throw error;
    },
  },
});

export const fetchAdminCategories = () => supabaseInventoryService.listCategories();
export const fetchAdminInventory = () => supabaseInventoryService.listInventory();
export const createAdminProduct = (
  input: SaveAdminProductInput,
  imageMutation?: InventoryImageMutation<File>
) => supabaseInventoryService.createProduct(input, imageMutation);
export const updateAdminProduct = (
  listingId: string,
  input: SaveAdminProductInput,
  imageMutation?: InventoryImageMutation<File>
) => supabaseInventoryService.updateProduct(listingId, input, imageMutation);
export const updateAdminProductStock = (listingId: string, stock: number) =>
  supabaseInventoryService.updateStock(listingId, stock);
export const updateAdminProductStatus = (listingId: string, status: ListingStatus) =>
  supabaseInventoryService.updateStatus(listingId, status);
export const deleteAdminProduct = (listingId: string) =>
  supabaseInventoryService.deleteProduct(listingId);

export interface PublicStorefrontCatalog {
  products: Product[];
  sellers: Seller[];
}

interface JoinedPublicListingRow extends Tables<'listings'> {
  categories: Pick<Tables<'categories'>, 'name'> | null;
  seller_profiles: Pick<
    Tables<'seller_profiles'>,
    'user_id' | 'shop_name' | 'location' | 'bio' | 'created_at'
  > | null;
  listing_images: Pick<Tables<'listing_images'>, 'storage_path' | 'position'>[] | null;
}

const SELLER_AVATAR_COLORS = ['#6D28D9', '#2E1065', '#9F1239', '#0F766E', '#B45309'];

/**
 * Loads publicly visible, published, in-stock listings from Supabase for the storefront.
 * Intentionally excludes `listing_costs` so internal financials are never queried on public views.
 */
export async function fetchPublicStorefrontCatalog(): Promise<PublicStorefrontCatalog> {
  const { data, error } = await getSupabaseClient()
    .from('listings')
    .select(
      `
      *,
      categories ( name ),
      seller_profiles ( user_id, shop_name, location, bio, created_at ),
      listing_images ( storage_path, position )
    `
    )
    .eq('status', 'published')
    .gt('stock', 0)
    .order('created_at', { ascending: false });

  if (error) throw error;

  const rows = (data ?? []) as unknown as JoinedPublicListingRow[];
  const allPaths = rows.flatMap((r) => (r.listing_images ?? []).map((img) => img.storage_path));
  const signedMap = await resolveProductImageUrls(allPaths);

  const sellersMap = new Map<string, Seller>();
  const products: Product[] = [];

  for (const row of rows) {
    if (!isListingPubliclyVisible(row)) continue;
    const categoryName = row.categories?.name ?? 'Vintage';
    const sortedUrls = [...(row.listing_images ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((img) => signedMap.get(img.storage_path))
      .filter((u): u is string => Boolean(u));

    products.push(
      mapPublicListingToProduct({
        listing: row,
        categoryName,
        imageUrls: sortedUrls,
      })
    );

    if (row.seller_profiles && !sellersMap.has(row.seller_profiles.user_id)) {
      const sp = row.seller_profiles;
      const colorIdx = Math.abs(sp.user_id.charCodeAt(0) + sp.shop_name.length) % SELLER_AVATAR_COLORS.length;
      sellersMap.set(sp.user_id, {
        id: sp.user_id,
        name: sp.shop_name,
        shopName: sp.shop_name,
        location: sp.location as GhanaLocation,
        joinedYear: new Date(sp.created_at).getFullYear(),
        bio: sp.bio ?? 'Verified seller on THRIFTED Ghana.',
        avatarColor: SELLER_AVATAR_COLORS[colorIdx],
      });
    }
  }

  return {
    products,
    sellers: Array.from(sellersMap.values()),
  };
}

const PUBLIC_LISTING_SELECT = `
  *,
  categories ( name ),
  seller_profiles ( user_id, shop_name, location, bio, created_at ),
  listing_images ( storage_path, position )
`;

function mapSellerProfileFromJoined(
  sp: NonNullable<JoinedPublicListingRow['seller_profiles']>
): Seller {
  const colorIdx = Math.abs(sp.user_id.charCodeAt(0) + sp.shop_name.length) % SELLER_AVATAR_COLORS.length;
  return {
    id: sp.user_id,
    name: sp.shop_name,
    shopName: sp.shop_name,
    location: sp.location as GhanaLocation,
    joinedYear: new Date(sp.created_at).getFullYear(),
    bio: sp.bio ?? 'Verified seller on THRIFTED Ghana.',
    avatarColor: SELLER_AVATAR_COLORS[colorIdx],
  };
}

/**
 * Targeted single-listing fetch used by Realtime availability/stock updates
 * so changing one item's stock never reloads the full storefront catalog.
 */
export async function fetchPublicListingById(
  listingId: string
): Promise<{ product: Product; seller: Seller | null } | null> {
  realtimeDiagnostics.recordTargetedFetch('listing.byId');
  const { data, error } = await getSupabaseClient()
    .from('listings')
    .select(PUBLIC_LISTING_SELECT)
    .eq('id', listingId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  const row = data as unknown as JoinedPublicListingRow;
  if (!isListingPubliclyVisible(row)) return null;

  const paths = (row.listing_images ?? []).map((img) => img.storage_path);
  const signedMap = await resolveProductImageUrls(paths);
  const sortedUrls = [...(row.listing_images ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((img) => signedMap.get(img.storage_path))
    .filter((u): u is string => Boolean(u));

  return {
    product: mapPublicListingToProduct({
      listing: row,
      categoryName: row.categories?.name ?? 'Vintage',
      imageUrls: sortedUrls,
    }),
    seller: row.seller_profiles ? mapSellerProfileFromJoined(row.seller_profiles) : null,
  };
}

export function upsertPublicProduct(list: readonly Product[], incoming: Product): Product[] {
  const withoutDuplicate = list.filter((item) => item.id !== incoming.id);
  return [incoming, ...withoutDuplicate].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function removePublicProduct(list: readonly Product[], productId: string): Product[] {
  return list.filter((item) => item.id !== productId);
}

export function upsertPublicSeller(list: readonly Seller[], incoming: Seller): Seller[] {
  const exists = list.some((s) => s.id === incoming.id);
  if (exists) {
    return list.map((s) => (s.id === incoming.id ? incoming : s));
  }
  return [...list, incoming];
}

export interface RealtimeListingsEventHandlers {
  onListingChange: (
    listingId: string,
    eventType: 'INSERT' | 'UPDATE' | 'DELETE',
    meta?: { status?: string; stock?: number }
  ) => void;
  onStatusChange?: (status: RealtimeSubscriptionStatus) => void;
}

const LISTING_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createRealtimeListingsSubscriber(client: RealtimeClientLike) {
  return function subscribeToPublicListings(
    handlers: RealtimeListingsEventHandlers
  ): () => Promise<void> {
    let disposed = false;
    let activeChannel: RealtimeChannelLike | null = null;

    const handlePayload = (payload: {
      eventType: string;
      new?: Record<string, unknown>;
      old?: Record<string, unknown>;
    }) => {
      if (disposed) return;
      const record = payload.eventType === 'DELETE' ? payload.old : payload.new;
      if (!record) return;
      const listingId = record.id;
      if (typeof listingId !== 'string' || !LISTING_UUID_PATTERN.test(listingId)) return;

      const updatedAt =
        typeof record.updated_at === 'string'
          ? record.updated_at
          : typeof record.created_at === 'string'
            ? record.created_at
            : null;
      realtimeDiagnostics.recordEventReceived('listings', updatedAt);

      if (
        payload.eventType === 'INSERT' ||
        payload.eventType === 'UPDATE' ||
        payload.eventType === 'DELETE'
      ) {
        handlers.onListingChange(listingId, payload.eventType, {
          status: typeof record.status === 'string' ? record.status : undefined,
          stock: typeof record.stock === 'number' ? record.stock : undefined,
        });
      }
    };

    try {
      const channel = client
        .channel('public:listings:availability')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'listings',
          },
          handlePayload
        )
        .subscribe((status) => {
          if (disposed) return;
          if (
            status === 'SUBSCRIBED' ||
            status === 'CHANNEL_ERROR' ||
            status === 'TIMED_OUT' ||
            status === 'CLOSED'
          ) {
            realtimeDiagnostics.recordSubscriptionStatus('listings', status);
            handlers.onStatusChange?.(status);
          }
        });
      activeChannel = channel;
    } catch {
      if (!disposed) {
        realtimeDiagnostics.recordSubscriptionStatus('listings', 'CHANNEL_ERROR');
        handlers.onStatusChange?.('CHANNEL_ERROR');
      }
    }

    return async () => {
      disposed = true;
      const channelToRemove = activeChannel;
      activeChannel = null;
      if (channelToRemove) {
        await client.removeChannel(channelToRemove);
      }
    };
  };
}

export function subscribeToPublicListings(
  handlers: RealtimeListingsEventHandlers
): () => Promise<void> {
  const client = getSupabaseClient();
  const subscribe = createRealtimeListingsSubscriber(client as unknown as RealtimeClientLike);
  return subscribe(handlers);
}

export { buildProductImagePath };
