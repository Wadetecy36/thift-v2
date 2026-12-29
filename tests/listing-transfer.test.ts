import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  expectedPublicVisibleListingIds,
  parseListingTransferManifest,
  renderListingTransferSql,
  validateListingTransferManifest,
  type ListingTransferManifest,
} from '../scripts/listingTransfer';
import { copyListingMediaResumable } from '../scripts/listingTransferR2';
import {
  createMemoryBucket,
  syntheticImageBytes,
} from '../scripts/rehearseListingTransferR2';
import { createMediaWorker } from '../workers/media/src/index';
import type { WorkerEnv } from '../workers/media/src/types';

const REPO_ROOT = process.cwd();
const MANIFEST_EXAMPLE_PATH = path.resolve(
  REPO_ROOT,
  'supabase/production/listing-transfer/manifest.example.json'
);

function loadExampleManifest(): ListingTransferManifest {
  return parseListingTransferManifest(fs.readFileSync(MANIFEST_EXAMPLE_PATH, 'utf8'), {
    requireProductionEvidence: false,
  });
}

function cloneManifest<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function requireHash(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

test('rehearsal manifest is synthetic, deterministic, and maps three images including a legacy path', () => {
  const manifest = loadExampleManifest();
  assert.equal(manifest.environment, 'rehearsal');
  assert.equal(manifest.destinationUid, 'local-dest-uid-00000001');
  assert.equal(manifest.expectedCounts.listings, 6);
  assert.equal(manifest.expectedCounts.images, 3);
  assert.equal(manifest.expectedCounts.stockZeroListings, 1);
  assert.deepEqual(
    manifest.listings.map((listing) => listing.id),
    [...manifest.listings.map((listing) => listing.id)].sort()
  );
  assert.deepEqual(
    manifest.images.map((image) => image.id),
    [...manifest.images.map((image) => image.id)].sort()
  );
  const legacy = manifest.images.find(
    (image) => image.sourcePath.split('/')[1] === 'listings'
  );
  assert.ok(legacy, 'one synthetic image must exercise the legacy /listings/ source layout');
  assert.equal(legacy!.destinationPath, `${manifest.destinationUid}/listings/${path.basename(legacy!.sourcePath)}`);
  assert.deepEqual(expectedPublicVisibleListingIds(manifest), [
    '11111111-1111-4111-8111-111111111111',
    '11111111-1111-4111-8111-111111111112',
    '11111111-1111-4111-8111-111111111114',
    '11111111-1111-4111-8111-111111111115',
    '11111111-1111-4111-8111-111111111116',
  ]);
  for (const image of manifest.images) {
    assert.equal(image.destinationPath.startsWith(`${manifest.destinationUid}/listings/`), true);
    assert.notEqual(image.sourcePath, image.destinationPath);
  }
});

test('manifest validation fails closed on unsafe paths, counts, evidence, and duplicate mappings', () => {
  const base = loadExampleManifest();

  assert.throws(
    () =>
      validateListingTransferManifest(
        { ...cloneManifest(base), environment: 'production', listings: base.listings.map(({ immutableSha256: _omit, ...rest }) => rest) },
        { requireProductionEvidence: true }
      ),
    /immutableSha256 is required/
  );

  assert.throws(
    () =>
      validateListingTransferManifest(
        { ...cloneManifest(base), expectedCounts: { ...base.expectedCounts, listings: 99 } },
        { requireProductionEvidence: false }
      ),
    /expectedCounts\.listings/
  );

  const traversal = cloneManifest(base);
  traversal.images[0]!.sourcePath = `${traversal.images[0]!.sourcePath}/../evil.webp`;
  assert.throws(
    () => validateListingTransferManifest(traversal, { requireProductionEvidence: false }),
    /path traversal/
  );

  const wrongOwner = cloneManifest(base);
  wrongOwner.images[0]!.sourcePath = `local-seller-02-uid-0000001/${wrongOwner.listings[0]!.id}/${wrongOwner.images[0]!.id}.webp`;
  assert.throws(
    () => validateListingTransferManifest(wrongOwner, { requireProductionEvidence: false }),
    /owned by the source seller/
  );

  const wrongDestination = cloneManifest(base);
  wrongDestination.images[0]!.destinationPath = `local-seller-02-uid-0000001/listings/${path.basename(base.images[0]!.sourcePath)}`;
  assert.throws(
    () => validateListingTransferManifest(wrongDestination, { requireProductionEvidence: false }),
    /preserve the approved filename/
  );

  const duplicateImage = cloneManifest(base);
  duplicateImage.images[1]!.listingId = duplicateImage.images[0]!.listingId;
  duplicateImage.images[1]!.position = duplicateImage.images[0]!.position;
  assert.throws(
    () => validateListingTransferManifest(duplicateImage, { requireProductionEvidence: false }),
    /duplicate listing image position/
  );

  assert.throws(
    () =>
      validateListingTransferManifest(
        {
          ...cloneManifest(base),
          history: {
            unknown_table: { count: 1, sha256: 'a'.repeat(64) },
          },
        },
        { requireProductionEvidence: false }
      ),
    /not a supported immutable history table/
  );
});

test('generated transfer SQL carries authorization guard, deterministic manifest, history hash checks, stock-zero visibility, and rollback guards', () => {
  const base = loadExampleManifest();
  const manifest = validateListingTransferManifest(
    {
      ...cloneManifest(base),
      listings: base.listings.map((listing) => ({
        ...listing,
        immutableSha256: 'a'.repeat(64),
      })),
      images: base.images.map((image) => ({
        ...image,
        immutableSha256: 'b'.repeat(64),
      })),
      history: Object.fromEntries(
        [
          'orders',
          'order_items',
          'order_status_events',
          'order_item_status_events',
          'offers',
          'offer_events',
          'notifications',
          'customer_conversations',
          'conversation_messages',
          'marketplace_conversations',
          'marketplace_messages',
        ].map((table) => [table, { count: 0, sha256: 'c'.repeat(64) }])
      ),
    },
    { requireProductionEvidence: true }
  );

  const sql = renderListingTransferSql(manifest, { requireProductionEvidence: true });
  for (const key of ['preflight', 'forward', 'rollback', 'verify'] as const) {
    assert.match(sql[key], /\\set ON_ERROR_STOP on/);
    assert.match(sql[key], /transfer_authorization/);
    assert.match(sql[key], new RegExp(manifest.manifestId));
    assert.match(sql[key], /begin;/);
    assert.match(sql[key], /commit;/);
    assert.doesNotMatch(sql[key], /fatpbzvkmqamfuemrcrc/);
  }

  assert.match(sql.preflight, /immutableSha256/);
  assert.match(sql.preflight, /jsonb_object_agg/);
  assert.match(sql.forward, /Historical snapshot differs from the approved manifest SHA-256 snapshot/);
  assert.match(sql.forward, /already applied; no changes made/);
  assert.match(sql.forward, /Destination seller_users row is missing or inactive/);
  assert.match(sql.forward, /Expected exactly one active seller_users row/);
  assert.match(sql.forward, /Mixed or unexpected listing ownership state/);
  assert.match(sql.forward, /Listing immutable SHA-256 mismatch/);
  assert.match(sql.forward, /Image immutable SHA-256 mismatch/);
  assert.match(sql.forward, /Final image ownership\/path assertion failed/);
  assert.match(sql.forward, /Historical snapshot changed during transfer/);
  assert.match(sql.forward, /stock <> m\.stock/);

  assert.match(sql.rollback, /Rollback requires all % target listings owned by destination/);
  assert.match(sql.rollback, /Rollback requires all % target images at approved destination paths/);
  assert.match(sql.rollback, /One or more source seller_profiles rows are missing before rollback/);
  assert.match(sql.rollback, /Historical snapshot changed during rollback/);
  assert.match(sql.rollback, /set seller_id = m\.source_seller_uid/);

  // Verify SQL runs public visibility checks as anon against exact expected IDs.
  assert.match(sql.verify, /set local role anon;/);
  assert.match(sql.verify, /Stock-zero target listing is visible to public storefront after transfer/);
  assert.match(sql.verify, /11111111-1111-4111-8111-111111111113/);

  // Rehearsal SQL includes a local-only database guard; production SQL does not.
  assert.match(sql.forward, /Refusing rehearsal: not the local Supabase Docker database/);
  const productionSql = renderListingTransferSql(
    { ...manifest, environment: 'production' },
    { requireProductionEvidence: true }
  );
  assert.doesNotMatch(productionSql.forward, /Refusing rehearsal/);
});

test('R2 transfer copies with verified metadata/SHA-256, preserves source objects, is resumable, and refuses mismatched overwrites', async () => {
  const manifest = loadExampleManifest();
  const { bucket, store } = createMemoryBucket();
  const listingById = new Map(manifest.listings.map((listing) => [listing.id, listing]));

  for (const image of manifest.images) {
    const bytes = syntheticImageBytes(image);
    assert.equal(requireHash(bytes), image.sha256);
    await bucket.put(image.sourcePath, bytes, {
      httpMetadata: { contentType: image.contentType, cacheControl: 'public, max-age=300' },
      customMetadata: {
        ownerUid: listingById.get(image.listingId)!.sourceSellerUid,
        purpose: 'listings',
        uploadedAt: '2026-01-01T00:00:00.000Z',
      },
    });
  }
  const sourceBefore = manifest.images.map((image) => {
    const entry = store.get(image.sourcePath)!;
    return {
      path: image.sourcePath,
      digest: requireHash(entry.bytes),
      size: entry.meta.size,
      meta: JSON.stringify(entry.meta.customMetadata),
      http: JSON.stringify(entry.meta.httpMetadata),
    };
  });

  const first = await copyListingMediaResumable(bucket, manifest.images, {
    destinationUid: manifest.destinationUid,
  });
  assert.deepEqual(first, { copied: 3, skipped: 0, verified: 3 });

  for (const [index, image] of manifest.images.entries()) {
    const source = store.get(image.sourcePath)!;
    assert.equal(requireHash(source.bytes), sourceBefore[index]!.digest);
    assert.equal(source.meta.size, sourceBefore[index]!.size);
    assert.equal(JSON.stringify(source.meta.customMetadata), sourceBefore[index]!.meta);
    assert.equal(JSON.stringify(source.meta.httpMetadata), sourceBefore[index]!.http);

    const destination = store.get(image.destinationPath)!;
    assert.equal(requireHash(destination.bytes), image.sha256);
    assert.equal(destination.meta.size, image.bytes);
    assert.equal(destination.meta.httpMetadata?.contentType, image.contentType);
    assert.equal(destination.meta.httpMetadata?.cacheControl, 'public, max-age=300');
    assert.equal(destination.meta.customMetadata?.ownerUid, manifest.destinationUid);
    assert.equal(destination.meta.customMetadata?.purpose, 'listings');
    assert.equal(destination.meta.customMetadata?.conversationId, undefined);
  }

  const second = await copyListingMediaResumable(bucket, manifest.images, {
    destinationUid: manifest.destinationUid,
  });
  assert.deepEqual(second, { copied: 0, skipped: 3, verified: 3 });

  const conflict = createMemoryBucket();
  for (const image of manifest.images) {
    await conflict.bucket.put(image.sourcePath, syntheticImageBytes(image), {
      httpMetadata: { contentType: image.contentType, cacheControl: 'public, max-age=300' },
      customMetadata: {
        ownerUid: listingById.get(image.listingId)!.sourceSellerUid,
        purpose: 'listings',
      },
    });
  }
  const firstImage = manifest.images[0]!;
  const mismatched = new Uint8Array([9, 9, 9]);
  await conflict.bucket.put(firstImage.destinationPath, mismatched, {
    httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=300' },
    customMetadata: { ownerUid: manifest.destinationUid, purpose: 'listings' },
  });
  await assert.rejects(
    () =>
      copyListingMediaResumable(conflict.bucket, manifest.images, {
        destinationUid: manifest.destinationUid,
      }),
    (error: unknown) =>
      error instanceof Error &&
      (error as { code?: string }).code === 'destination_conflict_no_overwrite'
  );
  assert.equal(
    requireHash(conflict.store.get(firstImage.destinationPath)!.bytes),
    requireHash(mismatched)
  );

  const missingSource = createMemoryBucket();
  await assert.rejects(
    () =>
      copyListingMediaResumable(missingSource.bucket, manifest.images, {
        destinationUid: manifest.destinationUid,
      }),
    (error: unknown) =>
      error instanceof Error && (error as { code?: string }).code === 'source_object_missing'
  );

  const badSource = createMemoryBucket();
  await badSource.bucket.put(firstImage.sourcePath, new Uint8Array([1, 2, 3]), {
    httpMetadata: { contentType: firstImage.contentType, cacheControl: 'public, max-age=300' },
    customMetadata: {
      ownerUid: listingById.get(firstImage.listingId)!.sourceSellerUid,
      purpose: 'listings',
    },
  });
  await assert.rejects(
    () =>
      copyListingMediaResumable(badSource.bucket, [firstImage], {
        destinationUid: manifest.destinationUid,
      }),
    (error: unknown) =>
      error instanceof Error && (error as { code?: string }).code === 'source_size_mismatch'
  );

  await assert.rejects(
    () =>
      copyListingMediaResumable(bucket, manifest.images, {
        destinationUid: 'other-destination-uid',
      }),
    (error: unknown) =>
      error instanceof Error &&
      (error as { code?: string }).code === 'invalid_destination_path'
  );
});

test('Worker serves copied public media via GET and HEAD and rejects mismatched owner metadata', async () => {
  const manifest = loadExampleManifest();
  const { bucket } = createMemoryBucket();
  const listingById = new Map(manifest.listings.map((listing) => [listing.id, listing]));
  for (const image of manifest.images) {
    await bucket.put(image.sourcePath, syntheticImageBytes(image), {
      httpMetadata: { contentType: image.contentType, cacheControl: 'public, max-age=300' },
      customMetadata: {
        ownerUid: listingById.get(image.listingId)!.sourceSellerUid,
        purpose: 'listings',
      },
    });
  }
  await copyListingMediaResumable(bucket, manifest.images, {
    destinationUid: manifest.destinationUid,
  });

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
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('content-type'), image.contentType);
      assert.equal(response.headers.get('cache-control'), 'public, max-age=300');
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
      if (method === 'GET') {
        assert.equal(requireHash(new Uint8Array(await response.arrayBuffer())), image.sha256);
      } else {
        assert.equal(response.body, null);
      }
    }
  }

  const badKey = `${manifest.destinationUid}/listings/77777777-7777-4777-8777-777777777777.webp`;
  await bucket.put(badKey, syntheticImageBytes(manifest.images[0]!), {
    httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=300' },
    customMetadata: { ownerUid: 'local-seller-01-uid-0000001', purpose: 'listings' },
  });
  for (const method of ['GET', 'HEAD'] as const) {
    const response = await worker.fetch(
      new Request(`https://media.staging.invalid/v1/media/${badKey}`, { method }),
      env
    );
    assert.equal(response.status, 403);
  }
});
