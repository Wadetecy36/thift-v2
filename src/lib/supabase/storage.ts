import { getSupabaseClient } from './client';

export const PRODUCT_IMAGES_BUCKET = 'product-images';
export const MAX_IMAGES_PER_LISTING = 5;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MiB — matches storage.buckets.file_size_limit
export const MAX_SOURCE_IMAGE_BYTES = 12 * 1024 * 1024; // Allow larger raw camera photos before WebP compression
export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const STORAGE_PATH_REGEX =
  /^[^/]+\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.webp$/;
const TRAVERSAL_REGEX = /(^\/|(^|\/)\.\.(\/|$))/;

/**
 * Constructs a validated Storage object key matching the database RLS contract:
 * `<firebase-uid>/<listing-uuid>/<image-uuid>.webp`
 */
export function buildProductImagePath(
  ownerUid: string,
  listingId: string,
  imageId: string
): string {
  const cleanUid = ownerUid.trim();
  if (!cleanUid || cleanUid.includes('/') || cleanUid.includes('..') || cleanUid.length > 128) {
    throw new Error('Invalid owner Firebase UID for product image path.');
  }
  if (!UUID_REGEX.test(listingId)) {
    throw new Error('Invalid listing UUID for product image path.');
  }
  if (!UUID_REGEX.test(imageId)) {
    throw new Error('Invalid image UUID for product image path.');
  }
  const path = `${cleanUid}/${listingId}/${imageId}.webp`;
  if (!isValidProductImagePath(path, cleanUid, listingId)) {
    throw new Error('Constructed product image path failed security validation.');
  }
  return path;
}

/**
 * Validates that a Storage path conforms to the THRIFTED image path convention,
 * contains no path traversal, and optionally matches an owner UID and listing UUID.
 */
export function isValidProductImagePath(
  storagePath: string,
  expectedOwnerUid?: string,
  expectedListingId?: string
): boolean {
  if (!storagePath || TRAVERSAL_REGEX.test(storagePath) || !STORAGE_PATH_REGEX.test(storagePath)) {
    return false;
  }
  const [uidPart, listingPart] = storagePath.split('/');
  if (expectedOwnerUid !== undefined && uidPart !== expectedOwnerUid) return false;
  if (expectedListingId !== undefined && listingPart !== expectedListingId) return false;
  return true;
}

/**
 * Validates an uploaded image file's MIME type and size before processing.
 * Returns an error message string if invalid, or null if valid.
 */
export function validateImageFile(file: { type: string; size: number; name: string }): string | null {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return `"${file.name}" must be a JPEG, PNG, or WebP image.`;
  }
  if (file.size <= 0) {
    return `"${file.name}" is empty.`;
  }
  if (file.size > MAX_SOURCE_IMAGE_BYTES) {
    return `"${file.name}" exceeds the 12 MB maximum source image size.`;
  }
  return null;
}

/**
 * Converts a browser File (JPEG, PNG, or WebP) into an optimized WebP Blob
 * fitting within the 5 MiB Supabase Storage bucket limit.
 */
export async function convertImageFileToWebP(
  file: File,
  maxDimension = 1600
): Promise<Blob> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  // If already a compact WebP under the bucket limit, use it directly.
  if (file.type === 'image/webp' && file.size <= MAX_UPLOAD_BYTES) {
    return file;
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode image "${file.name}".`));
      el.src = bitmapUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas is unavailable for image conversion.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    const qualities = [0.86, 0.72, 0.56];
    for (const quality of qualities) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/webp', quality)
      );
      if (!blob) {
        throw new Error(`Your browser could not convert "${file.name}" to WebP.`);
      }
      if (blob.type !== 'image/webp') {
        throw new Error(
          `Your browser does not support WebP encoding. Please upload a .webp image for "${file.name}".`
        );
      }
      if (blob.size <= MAX_UPLOAD_BYTES) {
        return blob;
      }
    }

    throw new Error(`"${file.name}" is still larger than 5 MB after compression. Choose a smaller image.`);
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export async function uploadProductImageObject(
  ownerUid: string,
  listingId: string,
  file: File
): Promise<{ id: string; storagePath: string }> {
  const imageId = crypto.randomUUID();
  const storagePath = buildProductImagePath(ownerUid, listingId, imageId);
  const webpBlob = await convertImageFileToWebP(file);

  if (webpBlob.size > MAX_UPLOAD_BYTES) {
    throw new Error(`Image exceeds the 5 MB Supabase Storage limit.`);
  }

  const { error } = await getSupabaseClient()
    .storage.from(PRODUCT_IMAGES_BUCKET)
    .upload(storagePath, webpBlob, {
      contentType: 'image/webp',
      cacheControl: '3600',
      upsert: false,
    });

  if (error) {
    throw new Error(`Image upload failed: ${error.message}`);
  }

  return { id: imageId, storagePath };
}

export async function removeProductImageObjects(storagePaths: readonly string[]): Promise<void> {
  const safePaths = storagePaths.filter((p) => isValidProductImagePath(p));
  if (safePaths.length === 0) return;

  const { error } = await getSupabaseClient()
    .storage.from(PRODUCT_IMAGES_BUCKET)
    .remove(safePaths);

  if (error) {
    throw new Error(`Storage cleanup failed: ${error.message}`);
  }
}

export async function signProductImageUrls(
  storagePaths: readonly string[],
  expiresInSeconds = 3600
): Promise<Map<string, string>> {
  const uniquePaths = Array.from(new Set(storagePaths.filter((p) => Boolean(p))));
  const result = new Map<string, string>();
  if (uniquePaths.length === 0) return result;

  const { data, error } = await getSupabaseClient()
    .storage.from(PRODUCT_IMAGES_BUCKET)
    .createSignedUrls(uniquePaths, expiresInSeconds);

  if (error || !data) {
    return result;
  }

  for (const entry of data) {
    if (entry.path && entry.signedUrl && !entry.error) {
      result.set(entry.path, entry.signedUrl);
    }
  }

  return result;
}
