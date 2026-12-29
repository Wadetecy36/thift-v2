import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  parseListingTransferManifest,
  type ListingTransferImage,
  type ListingTransferManifest,
} from './listingTransfer';
import { copyListingMediaResumable } from './listingTransferR2';
import { createMediaWorker } from '../workers/media/src/index';
import type {
  R2BucketLike,
  R2ObjectBodyLike,
  R2ObjectLike,
  R2PutOptionsLike,
  WorkerEnv,
} from '../workers/media/src/types';

const REPO_ROOT = process.cwd();
const MANIFEST_PATH = path.resolve(
  REPO_ROOT,
  'supabase/production/listing-transfer/manifest.example.json'
);

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export function syntheticImageBytes(image: ListingTransferImage): Uint8Array<ArrayBuffer> {
  switch (image.id) {
    case 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1': {
      const bytes = new Uint8Array(44);
      bytes.set([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
      bytes.fill(1, 12);
      return bytes;
    }
    case 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2': {
      const bytes = new Uint8Array(52);
      bytes.set([0x52, 0x49, 0x46, 0x46, 0x2c, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
      bytes.fill(2, 12);
      return bytes;
    }
    case 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3': {
      const bytes = new Uint8Array(36);
      bytes.set([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
      bytes.fill(3, 11);
      bytes[bytes.length - 2] = 0xff;
      bytes[bytes.length - 1] = 0xd9;
      return bytes;
    }
    default:
      throw new Error(`No synthetic rehearsal bytes defined for image ${image.id}`);
  }
}

export function createMemoryBucket() {
  const store = new Map<string, { bytes: Uint8Array; meta: R2ObjectLike }>();
  const bucket: R2BucketLike = {
    async put(key, value, options?: R2PutOptionsLike) {
      let raw: Uint8Array;
      if (value instanceof Uint8Array) raw = value;
      else if (value instanceof ArrayBuffer) raw = new Uint8Array(value);
      else if (typeof value === 'string') raw = new TextEncoder().encode(value);
      else if (value instanceof Blob) raw = new Uint8Array(await value.arrayBuffer());
      else if (ArrayBuffer.isView(value)) {
        raw = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
      } else raw = new Uint8Array(await new Response(value).arrayBuffer());
      const bytes = new Uint8Array(raw);
      const meta: R2ObjectLike = {
        key,
        size: bytes.byteLength,
        etag: `"etag-${sha256(bytes).slice(0, 12)}"`,
        httpEtag: `"etag-${sha256(bytes).slice(0, 12)}"`,
        uploaded: new Date('2026-12-27T00:00:00.000Z'),
        httpMetadata: options?.httpMetadata,
        customMetadata: options?.customMetadata,
      };
      store.set(key, { bytes, meta });
      return meta;
    },
    async head(key) {
      return store.get(key)?.meta ?? null;
    },
    async get(key): Promise<R2ObjectBodyLike | null> {
      const entry = store.get(key);
      if (!entry) return null;
      const copy = new Uint8Array(entry.bytes);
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
    async delete(keys) {
      for (const key of Array.isArray(keys) ? keys : [keys]) {
        store.delete(key);
      }
    },
  };
  return { bucket, store };
}

function seedSources(
  bucket: R2BucketLike,
  manifest: ListingTransferManifest
): void {
  const listingById = new Map(manifest.listings.map((listing) => [listing.id, listing]));
  for (const image of manifest.images) {
    const listing = listingById.get(image.listingId);
    assert.ok(listing, `missing listing for image ${image.id}`);
    const bytes = syntheticImageBytes(image);
    assert.equal(bytes.byteLength, image.bytes, `synthetic size for ${image.id}`);
    assert.equal(sha256(bytes), image.sha256, `synthetic SHA-256 for ${image.id}`);
    void bucket.put(image.sourcePath, bytes, {
      httpMetadata: {
        contentType: image.contentType,
        cacheControl: 'public, max-age=300',
      },
      customMetadata: {
        ownerUid: listing.sourceSellerUid,
        purpose: 'listings',
        uploadedAt: '2026-01-01T00:00:00.000Z',
      },
    });
  }
}

async function main(): Promise<void> {
  const manifest = parseListingTransferManifest(
    fs.readFileSync(MANIFEST_PATH, 'utf8'),
    { requireProductionEvidence: false }
  );
  const { bucket, store } = createMemoryBucket();
  await seedSources(bucket, manifest);

  const sourceSnapshot = new Map(
    manifest.images.map((image) => {
      const entry = store.get(image.sourcePath);
      assert.ok(entry, `source seeded for ${image.sourcePath}`);
      return [
        image.sourcePath,
        {
          bytes: new Uint8Array(entry.bytes),
          size: entry.meta.size,
          httpMetadata: { ...entry.meta.httpMetadata },
          customMetadata: { ...entry.meta.customMetadata },
        },
      ];
    })
  );

  const firstCopy = await copyListingMediaResumable(bucket, manifest.images, {
    destinationUid: manifest.destinationUid,
  });
  assert.deepEqual(firstCopy, { copied: 3, skipped: 0, verified: 3 });

  // Source objects must remain untouched (bytes, size, MIME/cache and owner metadata).
  for (const image of manifest.images) {
    const entry = store.get(image.sourcePath);
    const before = sourceSnapshot.get(image.sourcePath);
    assert.ok(entry && before, `source preserved for ${image.sourcePath}`);
    assert.equal(sha256(entry.bytes), sha256(before.bytes), 'source bytes preserved');
    assert.equal(entry.meta.size, before.size, 'source size preserved');
    assert.deepEqual(entry.meta.httpMetadata, before.httpMetadata, 'source httpMetadata preserved');
    assert.deepEqual(entry.meta.customMetadata, before.customMetadata, 'source customMetadata preserved');

    const destination = store.get(image.destinationPath);
    assert.ok(destination, `destination exists for ${image.destinationPath}`);
    assert.equal(sha256(destination.bytes), image.sha256, 'destination SHA-256');
    assert.equal(destination.meta.size, image.bytes, 'destination size');
    assert.equal(destination.meta.httpMetadata?.contentType, image.contentType, 'destination MIME');
    assert.equal(
      destination.meta.httpMetadata?.cacheControl,
      'public, max-age=300',
      'destination cache-control'
    );
    assert.equal(destination.meta.customMetadata?.ownerUid, manifest.destinationUid, 'destination ownerUid');
    assert.equal(destination.meta.customMetadata?.purpose, 'listings', 'destination purpose');
    assert.equal(destination.meta.customMetadata?.conversationId, undefined, 'no conversation metadata');
  }

  // Resumability: a second run verifies and skips existing matching destinations.
  const secondCopy = await copyListingMediaResumable(bucket, manifest.images, {
    destinationUid: manifest.destinationUid,
  });
  assert.deepEqual(secondCopy, { copied: 0, skipped: 3, verified: 3 });

  // Mismatched objects are never overwritten.
  const conflictBucket = createMemoryBucket();
  await seedSources(conflictBucket.bucket, manifest);
  const firstImage = manifest.images[0]!;
  const conflictingBytes = new Uint8Array([1, 2, 3, 4]);
  await conflictBucket.bucket.put(firstImage.destinationPath, conflictingBytes, {
    httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=300' },
    customMetadata: {
      ownerUid: manifest.destinationUid,
      purpose: 'listings',
    },
  });
  await assert.rejects(
    () =>
      copyListingMediaResumable(conflictBucket.bucket, manifest.images, {
        destinationUid: manifest.destinationUid,
      }),
    (error: unknown) =>
      error instanceof Error &&
      'code' in error &&
      (error as { code?: string }).code === 'destination_conflict_no_overwrite'
  );
  const preservedConflict = conflictBucket.store.get(firstImage.destinationPath);
  assert.ok(preservedConflict, 'conflicting destination still exists');
  assert.equal(sha256(preservedConflict.bytes), sha256(conflictingBytes), 'conflicting destination untouched');

  // Worker public retrieval over destination keys.
  const worker = createMediaWorker();
  const env: WorkerEnv = {
    MEDIA_BUCKET: bucket,
    FIREBASE_PROJECT_ID: 'thrifted-173b8',
    ALLOWED_ORIGINS: 'https://media.staging.invalid',
    MAX_UPLOAD_BYTES: String(5 * 1024 * 1024),
  };
  for (const image of manifest.images) {
    for (const method of ['GET', 'HEAD'] as const) {
      const response = await worker.fetch(
        new Request(`https://media.staging.invalid/v1/media/${image.destinationPath}`, { method }),
        env
      );
      assert.equal(response.status, 200, `${method} ${image.destinationPath}`);
      assert.equal(response.headers.get('content-type'), image.contentType, `${method} MIME`);
      assert.equal(response.headers.get('cache-control'), 'public, max-age=300', `${method} cache`);
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
      if (method === 'GET') {
        const bytes = new Uint8Array(await response.arrayBuffer());
        assert.equal(sha256(bytes), image.sha256, 'Worker GET bytes SHA-256');
      } else {
        assert.equal(response.body, null, 'HEAD has no body');
      }
    }
  }

  // A destination-looking key with mismatched ownerUid metadata is rejected by Worker GET/HEAD.
  const badKey = `${manifest.destinationUid}/listings/77777777-7777-4777-8777-777777777777.webp`;
  const badBytes = syntheticImageBytes(manifest.images[0]!);
  await bucket.put(badKey, badBytes, {
    httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=300' },
    customMetadata: { ownerUid: 'local-seller-01-uid-0000001', purpose: 'listings' },
  });
  for (const method of ['GET', 'HEAD'] as const) {
    const response = await worker.fetch(
      new Request(`https://media.staging.invalid/v1/media/${badKey}`, { method }),
      env
    );
    assert.equal(response.status, 403, `mismatched owner metadata rejected for ${method}`);
  }

  console.log(
    JSON.stringify({
      ok: true,
      rehearsal: 'listing-transfer-r2-worker',
      checks: [
        'r2-metadata-size-mime-sha256',
        'source-objects-preserved',
        'resumable-noop',
        'no-mismatched-overwrite',
        'public-get-head',
        'mismatched-owner-rejected',
      ],
    })
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
