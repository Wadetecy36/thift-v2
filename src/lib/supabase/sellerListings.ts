import type { User } from 'firebase/auth';
import { parseGhsToPesewas } from '../inventoryMath';
import type { Json, Tables, TablesInsert, TablesUpdate } from '../../types/database.types';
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
import { getFirebaseAuth } from '../firebase/client';
import { getSupabaseClient } from './client';
import {
  getDefaultGarmentArt,
  mapPublicListingToProduct,
  MAX_LISTING_STOCK,
  VALID_CATEGORIES,
  VALID_CONDITIONS,
  VALID_DELIVERY_OPTIONS,
  VALID_GENDERS,
  VALID_GHANA_LOCATIONS,
  VALID_LISTING_STATUSES,
  type DbCategory,
  type InventoryImageMutation,
  type ListingStatus,
} from './inventory';
import { getMediaClient, isValidR2MediaKey, validateMediaFile } from '../media/client';
import { synchronizeCurrentProfile } from './profile';
import {
  buildProductImagePath,
  isValidListingStoragePath,
  MAX_IMAGES_PER_LISTING,
  removeListingMediaObjects,
  resolveProductImageUrls,
  uploadProductImageObject,
} from './storage';

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const SELLER_AVATAR_COLORS = ['#6D28D9', '#2E1065', '#9F1239', '#0F766E', '#B45309'];

export interface SellerListingImage {
  id: string;
  listingId: string;
  storagePath: string;
  position: number;
  signedUrl: string | null;
}

export interface SellerListingRecord {
  product: Product;
  seller: Seller;
  status: ListingStatus;
  categoryId: string;
  images: SellerListingImage[];
}

export interface SaveSellerListingInput {
  title: string;
  description: string;
  defects?: string | null;
  category: Category;
  gender: Gender;
  brand: string;
  pricePesewas: number;
  previousPricePesewas?: number | null;
  condition: Condition;
  size: string;
  location: GhanaLocation;
  stock: number;
  negotiable: boolean;
  deliveryOption: DeliveryOption;
  garmentArt?: GarmentArtSpec;
  status?: ListingStatus;
}

type FirebaseSellerIdentity = Pick<User, 'uid' | 'displayName' | 'email'>;

export interface SellerListingBackend<TFile = File> {
  ensureSellerProfile(
    ownerUid: string,
    defaultShopName: string,
    location: GhanaLocation
  ): Promise<string | null>;
  listCategories(): Promise<DbCategory[]>;
  listSellerListings(ownerUid: string): Promise<SellerListingRecord[]>;
  getListingById(listingId: string): Promise<SellerListingRecord | null>;
  insertListing(payload: TablesInsert<'listings'>): Promise<Tables<'listings'>>;
  updateListing(
    listingId: string,
    ownerUid: string,
    payload: TablesUpdate<'listings'>
  ): Promise<Tables<'listings'>>;
  deleteListing(listingId: string, ownerUid: string): Promise<void>;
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

function buildFallbackShopName(
  user: FirebaseSellerIdentity,
  profileFullName?: string | null
): string {
  const candidates = [
    profileFullName?.trim(),
    user.displayName?.trim(),
    user.email?.split('@', 1)[0]?.trim(),
    'THRIFTED Closet',
  ];
  for (const candidate of candidates) {
    if (candidate && candidate.length >= 2) {
      return candidate.slice(0, 100);
    }
  }
  return 'THRIFTED Closet';
}

export function ghsAmountToPesewas(amount: number | string): number {
  const parsed = parseGhsToPesewas(
    typeof amount === 'number' && Number.isFinite(amount) ? amount.toFixed(2) : String(amount)
  );
  return parsed ?? -1;
}

export function validateSellerListingInput(
  input: SaveSellerListingInput
): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  const description = input.description.trim();
  const size = input.size.trim();
  const brand = input.brand.trim();
  const status = input.status ?? 'published';

  if (title.length < 4 || title.length > 160) {
    errors.title = 'Product title must be between 4 and 160 characters.';
  }
  if (description.length < 15 || description.length > 5000) {
    errors.description = 'Description must be between 15 and 5,000 characters.';
  }
  if (input.defects && input.defects.length > 2000) {
    errors.defects = 'Defects note must be 2,000 characters or fewer.';
  }
  if (!VALID_CATEGORIES.includes(input.category)) {
    errors.category = 'Select a valid category.';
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
  if (!VALID_LISTING_STATUSES.includes(status)) {
    errors.status = 'Invalid listing status.';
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
    !Number.isInteger(input.stock) ||
    input.stock < 0 ||
    input.stock > MAX_LISTING_STOCK
  ) {
    errors.stock = `Quantity must be a whole number between 0 and ${MAX_LISTING_STOCK}.`;
  } else if (status === 'published' && input.stock < 1) {
    errors.stock = 'Published listings must have a quantity of at least 1.';
  }

  return errors;
}

function validateMutationShape<TFile>(
  ownerUid: string,
  listingId: string | null,
  mutation?: InventoryImageMutation<TFile>
): void {
  if (!mutation) return;
  if (mutation.ordered.length > MAX_IMAGES_PER_LISTING) {
    throw new Error(`You can attach up to ${MAX_IMAGES_PER_LISTING} photos per listing.`);
  }
  const referencedFileIndexes = new Set<number>();
  for (const entry of mutation.ordered) {
    if (entry.kind === 'existing') {
      if (
        !listingId ||
        !entry.id ||
        !entry.storagePath ||
        !isValidListingStoragePath(entry.storagePath, ownerUid, listingId)
      ) {
        throw new Error('Existing image record failed ownership or path validation.');
      }
    } else {
      const idx = entry.newFileIndex ?? -1;
      if (
        idx < 0 ||
        idx >= mutation.newFiles.length ||
        referencedFileIndexes.has(idx)
      ) {
        throw new Error('Photo order references a missing image file.');
      }
      referencedFileIndexes.add(idx);
    }
  }
  if (referencedFileIndexes.size !== mutation.newFiles.length) {
    throw new Error('Every new image file must be included exactly once in the photo order.');
  }
  for (const file of mutation.newFiles) {
    if (
      file &&
      typeof file === 'object' &&
      'type' in file &&
      'size' in file &&
      'name' in file &&
      typeof (file as { type: unknown }).type === 'string' &&
      typeof (file as { size: unknown }).size === 'number' &&
      typeof (file as { name: unknown }).name === 'string'
    ) {
      const err = validateMediaFile(file as { type: string; size: number; name: string });
      if (err) {
        throw new Error(err);
      }
    }
  }
}

export function createSellerListingService<TFile = File>(deps: {
  getCurrentUser(): FirebaseSellerIdentity | null;
  backend: SellerListingBackend<TFile>;
}) {
  function requireAuthenticatedSeller(): FirebaseSellerIdentity {
    const user = deps.getCurrentUser();
    if (!user || !user.uid.trim()) {
      throw new Error('Sign in with your account to publish or manage seller listings.');
    }
    return user;
  }

  async function resolveCategoryId(categoryName: Category): Promise<string> {
    const categories = await deps.backend.listCategories();
    const matched = categories.find(
      (c) => c.name.toLowerCase() === categoryName.toLowerCase()
    );
    if (!matched) {
      throw new Error(`Category "${categoryName}" is currently unavailable.`);
    }
    return matched.id;
  }

  async function syncListingImages(
    ownerUid: string,
    listingId: string,
    mutation: InventoryImageMutation<TFile>,
    rollbackListingOnError: boolean,
    previousImages: readonly SellerListingImage[] = []
  ): Promise<void> {
    validateMutationShape(ownerUid, listingId, mutation);

    if (typeof deps.backend.uploadR2Image === 'function') {
      const uploadedItems: { id: string; storagePath: string }[] = [];
      let rowsPersisted = false;
      try {
        for (const file of mutation.newFiles) {
          const uploaded = await deps.backend.uploadR2Image(ownerUid, listingId, file);
          if (!isValidR2MediaKey(uploaded.storagePath, 'listings', ownerUid)) {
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
              throw new Error('Photo order references a missing uploaded file.');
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
        if (rollbackListingOnError) {
          try {
            await deps.backend.deleteListing(listingId, ownerUid);
          } catch (cleanupError) {
            cleanupErrors.push(
              cleanupError instanceof Error ? cleanupError.message : 'Listing rollback failed.'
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
        .filter((p) => isValidListingStoragePath(p, ownerUid, listingId));
      if (removedPaths.length > 0) {
        await deps.backend.removeStorageObjects(removedPaths);
      }
      return;
    }

    const reservations = mutation.newFiles.map(() => {
      const id = crypto.randomUUID();
      return { id, storagePath: buildProductImagePath(ownerUid, listingId, id) };
    });
    try {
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
          const reservation = reservations[entry.newFileIndex ?? -1];
          if (!reservation) {
            throw new Error('Photo order references a missing uploaded file.');
          }
          return {
            id: reservation.id,
            listing_id: listingId,
            storage_path: reservation.storagePath,
            position,
          };
        }
      );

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
      if (rollbackListingOnError) {
        try {
          await deps.backend.deleteListing(listingId, ownerUid);
        } catch (cleanupError) {
          cleanupErrors.push(
            cleanupError instanceof Error ? cleanupError.message : 'Listing rollback failed.'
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
    async listMyListings(): Promise<SellerListingRecord[]> {
      const user = requireAuthenticatedSeller();
      return deps.backend.listSellerListings(user.uid);
    },

    async publishListing(
      input: SaveSellerListingInput,
      imageMutation?: InventoryImageMutation<TFile>
    ): Promise<SellerListingRecord> {
      const user = requireAuthenticatedSeller();
      const targetStatus: ListingStatus = input.status ?? 'published';
      const normalizedInput: SaveSellerListingInput = {
        ...input,
        status: targetStatus,
      };
      const errors = validateSellerListingInput(normalizedInput);
      const firstError = Object.values(errors)[0];
      if (firstError) {
        throw new Error(firstError);
      }

      validateMutationShape(user.uid, null, imageMutation);

      const categoryId = await resolveCategoryId(normalizedInput.category);
      const fallbackShopName = buildFallbackShopName(user);
      await deps.backend.ensureSellerProfile(
        user.uid,
        fallbackShopName,
        normalizedInput.location
      );

      const garmentArt =
        normalizedInput.garmentArt ?? getDefaultGarmentArt(normalizedInput.category);

      const created = await deps.backend.insertListing({
        seller_id: user.uid,
        category_id: categoryId,
        title: normalizedInput.title.trim(),
        description: normalizedInput.description.trim(),
        defects: normalizedInput.defects?.trim() ? normalizedInput.defects.trim() : null,
        gender: normalizedInput.gender,
        brand: normalizedInput.brand.trim() || 'Local / Unbranded',
        price_pesewas: normalizedInput.pricePesewas,
        previous_price_pesewas: normalizedInput.previousPricePesewas ?? null,
        currency: 'GHS',
        condition: normalizedInput.condition,
        size: normalizedInput.size.trim(),
        location: normalizedInput.location,
        stock: normalizedInput.stock,
        negotiable: normalizedInput.negotiable,
        delivery_option: normalizedInput.deliveryOption,
        garment_art: garmentArt as unknown as NonNullable<Json>,
        status: targetStatus,
      });

      if (imageMutation && imageMutation.ordered.length > 0) {
        await syncListingImages(user.uid, created.id, imageMutation, true);
      }

      const full = await deps.backend.getListingById(created.id);
      if (!full) {
        throw new Error('Listing was saved, but could not be reloaded from Supabase.');
      }
      return full;
    },

    async updateMyListing(
      listingId: string,
      input: SaveSellerListingInput,
      imageMutation?: InventoryImageMutation<TFile>
    ): Promise<SellerListingRecord> {
      const user = requireAuthenticatedSeller();
      if (!UUID_REGEX.test(listingId)) {
        throw new Error('Invalid listing ID.');
      }

      const existing = await deps.backend.getListingById(listingId);
      if (!existing) {
        throw new Error('Listing not found.');
      }
      if (existing.product.sellerId !== user.uid) {
        throw new Error('Access denied: you can only edit listings owned by your account.');
      }

      const targetStatus: ListingStatus =
        input.status ?? (existing.status === 'removed' ? 'removed' : 'published');
      const normalizedInput: SaveSellerListingInput = {
        ...input,
        status: targetStatus,
      };
      const errors = validateSellerListingInput(normalizedInput);
      const firstError = Object.values(errors)[0];
      if (firstError) {
        throw new Error(firstError);
      }

      if (imageMutation) {
        validateMutationShape(user.uid, listingId, imageMutation);
      }

      const categoryId = await resolveCategoryId(normalizedInput.category);
      const garmentArt =
        normalizedInput.garmentArt ??
        existing.product.garmentArt ??
        getDefaultGarmentArt(normalizedInput.category);

      await deps.backend.updateListing(listingId, user.uid, {
        category_id: categoryId,
        title: normalizedInput.title.trim(),
        description: normalizedInput.description.trim(),
        defects: normalizedInput.defects?.trim() ? normalizedInput.defects.trim() : null,
        gender: normalizedInput.gender,
        brand: normalizedInput.brand.trim() || 'Local / Unbranded',
        price_pesewas: normalizedInput.pricePesewas,
        previous_price_pesewas: normalizedInput.previousPricePesewas ?? null,
        condition: normalizedInput.condition,
        size: normalizedInput.size.trim(),
        location: normalizedInput.location,
        stock: normalizedInput.stock,
        negotiable: normalizedInput.negotiable,
        delivery_option: normalizedInput.deliveryOption,
        garment_art: garmentArt as unknown as NonNullable<Json>,
        status: targetStatus,
      });

      if (imageMutation) {
        await syncListingImages(user.uid, listingId, imageMutation, false, existing.images);
      }

      const updated = await deps.backend.getListingById(listingId);
      if (!updated) {
        throw new Error('Listing changes were saved, but the record could not be reloaded.');
      }
      return updated;
    },

    async toggleMyListingAvailability(listingId: string): Promise<SellerListingRecord> {
      const user = requireAuthenticatedSeller();
      if (!UUID_REGEX.test(listingId)) {
        throw new Error('Invalid listing ID.');
      }

      const existing = await deps.backend.getListingById(listingId);
      if (!existing) {
        throw new Error('Listing not found.');
      }
      if (existing.product.sellerId !== user.uid) {
        throw new Error('Access denied: you can only update availability for your own listings.');
      }

      const currentlyActive = existing.status === 'published' && existing.product.stock > 0;
      const nextPatch: TablesUpdate<'listings'> = currentlyActive
        ? { status: 'paused', stock: 0 }
        : { status: 'published', stock: Math.max(1, existing.product.stock || 1) };

      await deps.backend.updateListing(listingId, user.uid, nextPatch);
      const updated = await deps.backend.getListingById(listingId);
      if (!updated) {
        throw new Error('Listing availability updated, but could not be reloaded.');
      }
      return updated;
    },

    async deleteMyListing(listingId: string): Promise<void> {
      const user = requireAuthenticatedSeller();
      if (!UUID_REGEX.test(listingId)) {
        throw new Error('Invalid listing ID.');
      }

      const existing = await deps.backend.getListingById(listingId);
      if (!existing) {
        throw new Error('Listing not found.');
      }
      if (existing.product.sellerId !== user.uid) {
        throw new Error('Access denied: you can only delete listings owned by your account.');
      }

      // Clean up Storage objects before removing the listing row while parent ownership RLS holds.
      const paths = existing.images.map((img) => img.storagePath);
      if (paths.length > 0) {
        await deps.backend.removeStorageObjects(paths);
      }
      await deps.backend.deleteListing(listingId, user.uid);
    },
  };
}

interface JoinedSellerListingRow extends Tables<'listings'> {
  categories: Pick<Tables<'categories'>, 'id' | 'name'> | null;
  seller_profiles: Pick<
    Tables<'seller_profiles'>,
    'user_id' | 'shop_name' | 'location' | 'bio' | 'created_at'
  > | null;
  listing_images: Pick<
    Tables<'listing_images'>,
    'id' | 'listing_id' | 'storage_path' | 'position'
  >[] | null;
}

const SELLER_LISTING_SELECT = `
  *,
  categories ( id, name ),
  seller_profiles ( user_id, shop_name, location, bio, created_at ),
  listing_images ( id, listing_id, storage_path, position )
`;

function hydrateSellerListingRows(
  rows: JoinedSellerListingRow[],
  signedUrlMap: Map<string, string>
): SellerListingRecord[] {
  return rows.map((row) => {
    const categoryName = row.categories?.name ?? 'Vintage';
    const sortedImages: SellerListingImage[] = [...(row.listing_images ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((img) => ({
        id: img.id,
        listingId: img.listing_id,
        storagePath: img.storage_path,
        position: img.position,
        signedUrl: signedUrlMap.get(img.storage_path) ?? null,
      }));

    const imageUrls = sortedImages
      .map((img) => img.signedUrl)
      .filter((u): u is string => Boolean(u));

    const product = {
      ...mapPublicListingToProduct({
        listing: row,
        categoryName,
        imageUrls,
      }),
      isUserListing: true,
    };

    const sp = row.seller_profiles;
    const shopName = sp?.shop_name ?? 'THRIFTED Closet';
    const colorIdx =
      Math.abs(row.seller_id.charCodeAt(0) + shopName.length) % SELLER_AVATAR_COLORS.length;
    const seller: Seller = sp
      ? {
          id: sp.user_id,
          name: sp.shop_name,
          shopName: sp.shop_name,
          location: sp.location as GhanaLocation,
          joinedYear: new Date(sp.created_at).getFullYear(),
          bio: sp.bio ?? 'Verified seller on THRIFTED Ghana.',
          avatarColor: SELLER_AVATAR_COLORS[colorIdx],
        }
      : {
          id: row.seller_id,
          name: shopName,
          shopName,
          location: row.location as GhanaLocation,
          joinedYear: new Date(row.created_at).getFullYear(),
          bio: 'Independent seller on THRIFTED Ghana.',
          avatarColor: SELLER_AVATAR_COLORS[colorIdx],
        };

    return {
      product,
      seller,
      status: row.status as ListingStatus,
      categoryId: row.category_id,
      images: sortedImages,
    };
  });
}

const supabaseSellerListingService = createSellerListingService<File>({
  getCurrentUser: () => getFirebaseAuth().currentUser,
  backend: {
    async ensureSellerProfile(ownerUid, defaultShopName, location) {
      const profile = await synchronizeCurrentProfile();
      const candidateShopName =
        profile.full_name.trim().length >= 2
          ? profile.full_name.trim().slice(0, 100)
          : defaultShopName;

      const { error } = await getSupabaseClient()
        .from('seller_profiles')
        .upsert(
          {
            user_id: ownerUid,
            shop_name: candidateShopName,
            location,
            bio: 'Independent seller on THRIFTED Ghana.',
          },
          { onConflict: 'user_id', ignoreDuplicates: true }
        );
      if (error) throw error;
      return profile.full_name;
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

    async listSellerListings(ownerUid) {
      const { data, error } = await getSupabaseClient()
        .from('listings')
        .select(SELLER_LISTING_SELECT)
        .eq('seller_id', ownerUid)
        .neq('status', 'removed')
        .order('created_at', { ascending: false });
      if (error) throw error;

      const rows = (data ?? []) as unknown as JoinedSellerListingRow[];
      const allPaths = rows.flatMap((r) =>
        (r.listing_images ?? []).map((img) => img.storage_path)
      );
      const signedMap = await resolveProductImageUrls(allPaths);
      return hydrateSellerListingRows(rows, signedMap);
    },

    async getListingById(listingId) {
      const { data, error } = await getSupabaseClient()
        .from('listings')
        .select(SELLER_LISTING_SELECT)
        .eq('id', listingId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;

      const row = data as unknown as JoinedSellerListingRow;
      const paths = (row.listing_images ?? []).map((img) => img.storage_path);
      const signedMap = await resolveProductImageUrls(paths);
      return hydrateSellerListingRows([row], signedMap)[0] ?? null;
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

    async updateListing(listingId, ownerUid, payload) {
      const { data, error } = await getSupabaseClient()
        .from('listings')
        .update(payload)
        .eq('id', listingId)
        .eq('seller_id', ownerUid)
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async deleteListing(listingId, ownerUid) {
      const { error } = await getSupabaseClient()
        .from('listings')
        .delete()
        .eq('id', listingId)
        .eq('seller_id', ownerUid);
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

export const fetchSellerOwnListings = () => supabaseSellerListingService.listMyListings();
export const publishSellerListing = (
  input: SaveSellerListingInput,
  imageMutation?: InventoryImageMutation<File>
) => supabaseSellerListingService.publishListing(input, imageMutation);
export const updateSellerListing = (
  listingId: string,
  input: SaveSellerListingInput,
  imageMutation?: InventoryImageMutation<File>
) => supabaseSellerListingService.updateMyListing(listingId, input, imageMutation);
export const toggleSellerListingAvailability = (listingId: string) =>
  supabaseSellerListingService.toggleMyListingAvailability(listingId);
export const deleteSellerListing = (listingId: string) =>
  supabaseSellerListingService.deleteMyListing(listingId);
