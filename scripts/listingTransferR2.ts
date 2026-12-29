import { createHash } from 'node:crypto';
import type { ListingTransferImage } from './listingTransfer';
import type {
  R2BucketLike,
  R2ObjectBodyLike,
  R2ObjectLike,
  R2PutOptionsLike,
} from '../workers/media/src/types';

export class ListingTransferMediaError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ListingTransferMediaError';
    this.code = code;
  }
}

export interface ListingTransferMediaCopyResult {
  copied: number;
  skipped: number;
  verified: number;
}

export interface ListingTransferMediaCopyOptions {
  destinationUid: string;
  nowMs?: () => number;
}

function sha256Bytes(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

async function readObjectBytes(object: R2ObjectBodyLike): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await object.arrayBuffer());
}

async function readAndValidateSource(
  bucket: R2BucketLike,
  image: ListingTransferImage
): Promise<{ bytes: Uint8Array<ArrayBuffer>; source: R2ObjectBodyLike }> {
  const source = await bucket.get(image.sourcePath);
  if (!source) {
    throw new ListingTransferMediaError(
      'source_object_missing',
      `Source object is missing: ${image.sourcePath}`
    );
  }
  const bytes = await readObjectBytes(source);
  if (bytes.byteLength !== image.bytes) {
    throw new ListingTransferMediaError(
      'source_size_mismatch',
      `Source size mismatch for ${image.sourcePath}: expected ${image.bytes}, found ${bytes.byteLength}`
    );
  }
  const digest = sha256Bytes(bytes);
  if (digest !== image.sha256) {
    throw new ListingTransferMediaError(
      'source_sha256_mismatch',
      `Source SHA-256 mismatch for ${image.sourcePath}: expected ${image.sha256}, found ${digest}`
    );
  }
  const sourceMime = source.httpMetadata?.contentType;
  if (sourceMime && sourceMime !== image.contentType) {
    throw new ListingTransferMediaError(
      'source_mime_mismatch',
      `Source MIME mismatch for ${image.sourcePath}: expected ${image.contentType}, found ${sourceMime}`
    );
  }
  if (source.customMetadata?.ownerUid && !image.sourcePath.startsWith(`${source.customMetadata.ownerUid}/`)) {
    throw new ListingTransferMediaError(
      'source_owner_metadata_mismatch',
      `Source owner metadata does not match source path for ${image.sourcePath}`
    );
  }
  return { bytes, source };
}

async function verifyStoredDestination(
  bucket: R2BucketLike,
  image: ListingTransferImage,
  destinationUid: string
): Promise<void> {
  const head = await bucket.head(image.destinationPath);
  if (!head) {
    throw new ListingTransferMediaError(
      'destination_object_missing',
      `Destination object is missing after copy: ${image.destinationPath}`
    );
  }
  if (head.size !== image.bytes) {
    throw new ListingTransferMediaError(
      'destination_size_mismatch',
      `Destination size mismatch for ${image.destinationPath}`
    );
  }
  if (head.httpMetadata?.contentType !== image.contentType) {
    throw new ListingTransferMediaError(
      'destination_mime_mismatch',
      `Destination MIME mismatch for ${image.destinationPath}`
    );
  }
  if (head.httpMetadata?.cacheControl !== 'public, max-age=300') {
    throw new ListingTransferMediaError(
      'destination_cache_control_mismatch',
      `Destination cache-control mismatch for ${image.destinationPath}`
    );
  }
  if (head.customMetadata?.ownerUid !== destinationUid) {
    throw new ListingTransferMediaError(
      'destination_owner_mismatch',
      `Destination ownerUid metadata mismatch for ${image.destinationPath}`
    );
  }
  if (head.customMetadata?.purpose !== 'listings') {
    throw new ListingTransferMediaError(
      'destination_purpose_mismatch',
      `Destination purpose metadata mismatch for ${image.destinationPath}`
    );
  }
  if (head.customMetadata?.conversationId !== undefined) {
    throw new ListingTransferMediaError(
      'destination_unexpected_metadata',
      `Destination must not carry conversation metadata: ${image.destinationPath}`
    );
  }
  const object = await bucket.get(image.destinationPath);
  if (!object) {
    throw new ListingTransferMediaError(
      'destination_object_missing',
      `Destination object could not be read: ${image.destinationPath}`
    );
  }
  const bytes = await readObjectBytes(object);
  const digest = sha256Bytes(bytes);
  if (bytes.byteLength !== image.bytes || digest !== image.sha256) {
    throw new ListingTransferMediaError(
      'destination_sha256_mismatch',
      `Destination SHA-256 mismatch for ${image.destinationPath}: expected ${image.sha256}, found ${digest}`
    );
  }
}

/**
 * Copies approved listing media into the destination owner's R2 prefix.
 *
 * Safety properties:
 * - Source objects are only read, never moved or modified.
 * - Re-running is resumable: an identical existing destination is skipped.
 * - An existing destination with different bytes or metadata is never overwritten.
 * - Every copied/skipped destination is verified for size, MIME, cache metadata,
 *   owner metadata, and SHA-256 before success is returned.
 */
export async function copyListingMediaResumable(
  bucket: R2BucketLike,
  images: readonly ListingTransferImage[],
  options: ListingTransferMediaCopyOptions
): Promise<ListingTransferMediaCopyResult> {
  const { destinationUid } = options;
  if (!destinationUid) {
    throw new ListingTransferMediaError('invalid_destination', 'Destination UID is required.');
  }
  const nowMs = options.nowMs ?? (() => Date.now());
  const result: ListingTransferMediaCopyResult = { copied: 0, skipped: 0, verified: 0 };

  for (const image of [...images].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!image.destinationPath.startsWith(`${destinationUid}/listings/`)) {
      throw new ListingTransferMediaError(
        'invalid_destination_path',
        `Destination path is not in the approved destination listings prefix: ${image.destinationPath}`
      );
    }

    const { bytes, source } = await readAndValidateSource(bucket, image);
    const existing = await bucket.head(image.destinationPath);

    if (existing) {
      try {
        await verifyStoredDestination(bucket, image, destinationUid);
      } catch (error) {
        const code = error instanceof ListingTransferMediaError ? error.code : 'destination_conflict';
        throw new ListingTransferMediaError(
          'destination_conflict_no_overwrite',
          `Refusing to overwrite mismatched destination object ${image.destinationPath} (${code}).`
        );
      }
      result.skipped += 1;
      result.verified += 1;
      continue;
    }

    const uploadedAt = source.uploaded?.toISOString() ?? new Date(nowMs()).toISOString();
    const putOptions: R2PutOptionsLike = {
      httpMetadata: {
        contentType: image.contentType,
        cacheControl: 'public, max-age=300',
      },
      customMetadata: {
        ownerUid: destinationUid,
        purpose: 'listings',
        uploadedAt,
      },
    };
    const copy = new Uint8Array(bytes);
    await bucket.put(image.destinationPath, copy, putOptions);
    await verifyStoredDestination(bucket, image, destinationUid);
    result.copied += 1;
    result.verified += 1;
  }

  return result;
}

/**
 * Verifies an already-copied destination object without mutating R2.
 */
export async function verifyListingMediaDestination(
  bucket: R2BucketLike,
  image: ListingTransferImage,
  destinationUid: string
): Promise<R2ObjectLike> {
  await verifyStoredDestination(bucket, image, destinationUid);
  const head = await bucket.head(image.destinationPath);
  if (!head) {
    throw new ListingTransferMediaError(
      'destination_object_missing',
      `Destination object is missing: ${image.destinationPath}`
    );
  }
  return head;
}
