import { createHash } from 'node:crypto';

export type ListingTransferEnvironment = 'rehearsal' | 'production';

export type ListingTransferImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export type ListingTransferListingStatus = 'draft' | 'published' | 'paused' | 'removed';

export interface ListingTransferListing {
  id: string;
  sourceSellerUid: string;
  stock: number;
  status: ListingTransferListingStatus;
  immutableSha256?: string;
}

export interface ListingTransferImage {
  id: string;
  listingId: string;
  position: number;
  sourcePath: string;
  destinationPath: string;
  contentType: ListingTransferImageMime;
  bytes: number;
  sha256: string;
  immutableSha256?: string;
}

export interface ListingTransferHistoryEntry {
  count: number;
  sha256: string;
}

export type ListingTransferHistoryTable =
  | 'orders'
  | 'order_items'
  | 'order_status_events'
  | 'order_item_status_events'
  | 'offers'
  | 'offer_events'
  | 'notifications'
  | 'customer_conversations'
  | 'conversation_messages'
  | 'marketplace_conversations'
  | 'marketplace_messages';

export const LISTING_TRANSFER_HISTORY_TABLES: readonly ListingTransferHistoryTable[] = [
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
];

export interface ListingTransferManifest {
  manifestVersion: 1;
  manifestId: string;
  environment: ListingTransferEnvironment;
  destinationUid: string;
  listings: ListingTransferListing[];
  images: ListingTransferImage[];
  expectedCounts: {
    listings: number;
    images: number;
    stockZeroListings: number;
  };
  history?: Partial<Record<ListingTransferHistoryTable, ListingTransferHistoryEntry>>;
}

export interface ListingTransferBuildOptions {
  requireProductionEvidence?: boolean;
}

export interface ListingTransferSqlBundle {
  preflight: string;
  forward: string;
  rollback: string;
  verify: string;
}

const UUID_LOWER_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SAFE_UID_REGEX = /^[A-Za-z0-9._:-]{1,128}$/;
const SAFE_MANIFEST_ID_REGEX = /^[A-Za-z0-9._-]{8,96}$/;
const SHA256_REGEX = /^[0-9a-f]{64}$/;
const MIME_EXTENSION: Record<ListingTransferImageMime, 'jpg' | 'png' | 'webp'> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const EXTENSION_MIME: Record<'jpg' | 'png' | 'webp', ListingTransferImageMime> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};
const LISTING_STATUSES: readonly ListingTransferListingStatus[] = [
  'draft',
  'published',
  'paused',
  'removed',
];
const MAX_MEDIA_OBJECT_BYTES = 5 * 1024 * 1024;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Invalid listing transfer manifest: ${message}`);
  }
}

function assertSafeUid(value: unknown, label: string): string {
  assert(typeof value === 'string' && SAFE_UID_REGEX.test(value), `${label} is not a safe Firebase UID`);
  return value;
}

function assertUuid(value: unknown, label: string): string {
  assert(typeof value === 'string' && UUID_LOWER_REGEX.test(value), `${label} must be a lowercase UUID`);
  return value;
}

function assertSha256(value: unknown, label: string): string {
  assert(typeof value === 'string' && SHA256_REGEX.test(value), `${label} must be a lowercase SHA-256 hex digest`);
  return value;
}

function assertSafePath(value: unknown, label: string): string {
  assert(typeof value === 'string' && value.length > 0 && value.length <= 512, `${label} must be a non-empty path`);
  assert(!/[\\\0\r\n\t]/.test(value), `${label} contains a forbidden character`);
  assert(!value.startsWith('/') && !value.includes('..'), `${label} contains path traversal`);
  return value;
}

export function validateListingTransferManifest(
  input: unknown,
  options: ListingTransferBuildOptions = {}
): ListingTransferManifest {
  assert(isRecord(input), 'root must be an object');
  assert(input.manifestVersion === 1, 'manifestVersion must be 1');
  assert(
    typeof input.manifestId === 'string' && SAFE_MANIFEST_ID_REGEX.test(input.manifestId),
    'manifestId must be 8-96 safe characters'
  );
  assert(
    input.environment === 'rehearsal' || input.environment === 'production',
    'environment must be "rehearsal" or "production"'
  );
  const environment = input.environment;
  const destinationUid = assertSafeUid(input.destinationUid, 'destinationUid');

  assert(Array.isArray(input.listings) && input.listings.length > 0, 'listings must be a non-empty array');
  assert(Array.isArray(input.images) && input.images.length > 0, 'images must be a non-empty array');
  assert(isRecord(input.expectedCounts), 'expectedCounts must be an object');
  const expectedCounts = input.expectedCounts;
  assert(
    Number.isInteger(expectedCounts.listings) &&
      Number.isInteger(expectedCounts.images) &&
      Number.isInteger(expectedCounts.stockZeroListings),
    'expectedCounts values must be integers'
  );
  assert(expectedCounts.listings === input.listings.length, 'expectedCounts.listings must match listings length');
  assert(expectedCounts.images === input.images.length, 'expectedCounts.images must match images length');

  const requireProductionEvidence =
    options.requireProductionEvidence ?? environment === 'production';

  const listings: ListingTransferListing[] = [];
  const listingById = new Map<string, ListingTransferListing>();
  const seenListingIds = new Set<string>();

  for (const [index, rawListing] of input.listings.entries()) {
    const label = `listings[${index}]`;
    assert(isRecord(rawListing), `${label} must be an object`);
    const id = assertUuid(rawListing.id, `${label}.id`);
    assert(!seenListingIds.has(id), `duplicate listing id ${id}`);
    seenListingIds.add(id);

    const sourceSellerUid = assertSafeUid(rawListing.sourceSellerUid, `${label}.sourceSellerUid`);
    assert(sourceSellerUid !== destinationUid, `${label}.sourceSellerUid must differ from destinationUid`);
    assert(
      Number.isInteger(rawListing.stock) && Number(rawListing.stock) >= 0 && Number(rawListing.stock) <= 20,
      `${label}.stock must be an integer from 0 to 20`
    );
    assert(
      typeof rawListing.status === 'string' &&
        LISTING_STATUSES.includes(rawListing.status as ListingTransferListingStatus),
      `${label}.status is invalid`
    );

    let immutableSha256: string | undefined;
    if (rawListing.immutableSha256 !== undefined && rawListing.immutableSha256 !== null) {
      immutableSha256 = assertSha256(rawListing.immutableSha256, `${label}.immutableSha256`);
    } else {
      assert(!requireProductionEvidence, `${label}.immutableSha256 is required for production evidence`);
    }

    const listing: ListingTransferListing = {
      id,
      sourceSellerUid,
      stock: Number(rawListing.stock),
      status: rawListing.status as ListingTransferListingStatus,
      ...(immutableSha256 ? { immutableSha256 } : {}),
    };
    listings.push(listing);
    listingById.set(id, listing);
  }

  listings.sort((a, b) => a.id.localeCompare(b.id));

  const stockZeroListings = listings.filter((listing) => listing.stock === 0).length;
  assert(
    expectedCounts.stockZeroListings === stockZeroListings,
    `expectedCounts.stockZeroListings must equal ${stockZeroListings}`
  );

  const images: ListingTransferImage[] = [];
  const seenImageIds = new Set<string>();
  const seenSourcePaths = new Set<string>();
  const seenDestinationPaths = new Set<string>();
  const seenListingPositions = new Set<string>();

  for (const [index, rawImage] of input.images.entries()) {
    const label = `images[${index}]`;
    assert(isRecord(rawImage), `${label} must be an object`);
    const id = assertUuid(rawImage.id, `${label}.id`);
    assert(!seenImageIds.has(id), `duplicate image id ${id}`);
    seenImageIds.add(id);

    const listingId = assertUuid(rawImage.listingId, `${label}.listingId`);
    const listing = listingById.get(listingId);
    assert(listing, `${label}.listingId does not reference a manifest listing`);

    assert(
      Number.isInteger(rawImage.position) && Number(rawImage.position) >= 0 && Number(rawImage.position) <= 4,
      `${label}.position must be an integer from 0 to 4`
    );
    const position = Number(rawImage.position);
    const positionKey = `${listingId}:${position}`;
    assert(!seenListingPositions.has(positionKey), `duplicate listing image position ${positionKey}`);
    seenListingPositions.add(positionKey);

    assert(
      typeof rawImage.contentType === 'string' &&
        ['image/jpeg', 'image/png', 'image/webp'].includes(rawImage.contentType),
      `${label}.contentType must be image/jpeg, image/png, or image/webp`
    );
    const contentType = rawImage.contentType as ListingTransferImageMime;
    const extension = MIME_EXTENSION[contentType];

    const sourcePath = assertSafePath(rawImage.sourcePath, `${label}.sourcePath`);
    const destinationPath = assertSafePath(rawImage.destinationPath, `${label}.destinationPath`);
    const sourceSegments = sourcePath.split('/');
    assert(
      sourceSegments.length === 3 && sourceSegments[0] === listing.sourceSellerUid,
      `${label}.sourcePath must be owned by the source seller`
    );
    const sourceDirectory = sourceSegments[1]!;
    const sourceFilename = sourceSegments[2]!;
    assert(
      sourceDirectory === 'listings' || sourceDirectory === listingId,
      `${label}.sourcePath must use either the legacy listing directory or the R2 listings directory`
    );
    const sourceFilenameMatch =
      /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(jpg|png|webp)$/.exec(
        sourceFilename
      );
    assert(
      sourceFilenameMatch,
      `${label}.sourcePath filename must be a UUID with jpg/png/webp extension`
    );
    assert(
      EXTENSION_MIME[sourceFilenameMatch[2] as 'jpg' | 'png' | 'webp'] === contentType,
      `${label}.sourcePath extension must match contentType`
    );

    const expectedDestinationPath = `${destinationUid}/listings/${sourceFilename}`;
    assert(
      destinationPath === expectedDestinationPath,
      `${label}.destinationPath must preserve the approved filename as ${expectedDestinationPath}`
    );
    assert(destinationPath !== sourcePath, `${label} source and destination paths must differ`);
    assert(!seenSourcePaths.has(sourcePath), `duplicate sourcePath ${sourcePath}`);
    assert(!seenDestinationPaths.has(destinationPath), `duplicate destinationPath ${destinationPath}`);
    seenSourcePaths.add(sourcePath);
    seenDestinationPaths.add(destinationPath);

    assert(
      Number.isInteger(rawImage.bytes) &&
        Number(rawImage.bytes) > 0 &&
        Number(rawImage.bytes) <= MAX_MEDIA_OBJECT_BYTES,
      `${label}.bytes must be a positive integer within the 5 MiB R2 limit`
    );
    const bytes = Number(rawImage.bytes);
    const sha256 = assertSha256(rawImage.sha256, `${label}.sha256`);

    let immutableSha256: string | undefined;
    if (rawImage.immutableSha256 !== undefined && rawImage.immutableSha256 !== null) {
      immutableSha256 = assertSha256(rawImage.immutableSha256, `${label}.immutableSha256`);
    } else {
      assert(!requireProductionEvidence, `${label}.immutableSha256 is required for production evidence`);
    }

    images.push({
      id,
      listingId,
      position,
      sourcePath,
      destinationPath,
      contentType,
      bytes,
      sha256,
      ...(immutableSha256 ? { immutableSha256 } : {}),
    });
  }

  images.sort((a, b) => a.id.localeCompare(b.id));

  if (seenSourcePaths.size !== images.length || seenDestinationPaths.size !== images.length) {
    throw new Error('Invalid listing transfer manifest: image paths are not unique');
  }

  let history: Partial<Record<ListingTransferHistoryTable, ListingTransferHistoryEntry>> | undefined;
  if (input.history !== undefined) {
    assert(isRecord(input.history), 'history must be an object');
    const parsedHistory: Partial<Record<ListingTransferHistoryTable, ListingTransferHistoryEntry>> = {};
    for (const key of Object.keys(input.history)) {
      assert(
        (LISTING_TRANSFER_HISTORY_TABLES as readonly string[]).includes(key),
        `history.${key} is not a supported immutable history table`
      );
    }
    for (const table of LISTING_TRANSFER_HISTORY_TABLES) {
      const rawEntry = input.history[table];
      if (rawEntry === undefined) {
        if (requireProductionEvidence) {
          throw new Error(`Invalid listing transfer manifest: history.${table} is required for production evidence`);
        }
        continue;
      }
      assert(isRecord(rawEntry), `history.${table} must be an object`);
      assert(
        Number.isInteger(rawEntry.count) && Number(rawEntry.count) >= 0,
        `history.${table}.count must be a non-negative integer`
      );
      parsedHistory[table] = {
        count: Number(rawEntry.count),
        sha256: assertSha256(rawEntry.sha256, `history.${table}.sha256`),
      };
    }
    history = parsedHistory;
  } else {
    assert(!requireProductionEvidence, 'history is required for production evidence');
  }

  return {
    manifestVersion: 1,
    manifestId: input.manifestId,
    environment,
    destinationUid,
    listings,
    images,
    expectedCounts: {
      listings: listings.length,
      images: images.length,
      stockZeroListings,
    },
    ...(history ? { history } : {}),
  };
}

export function parseListingTransferManifest(
  rawJson: string,
  options: ListingTransferBuildOptions = {}
): ListingTransferManifest {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (error) {
    throw new Error(
      `Listing transfer manifest is not valid JSON: ${error instanceof Error ? error.message : String(error)}`
    );
  }
  return validateListingTransferManifest(parsed, options);
}

export function sha256HexBytes(bytes: Uint8Array | string): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export function expectedTransferImageSourceSha256(
  manifest: Pick<ListingTransferManifest, 'images'>,
  imageId: string
): string {
  const image = manifest.images.find((candidate) => candidate.id === imageId);
  if (!image) throw new Error(`Unknown transfer image ${imageId}`);
  return image.sha256;
}

export function expectedPublicVisibleListingIds(manifest: ListingTransferManifest): string[] {
  return manifest.listings
    .filter((listing) => listing.status === 'published' && listing.stock > 0)
    .map((listing) => listing.id)
    .sort();
}

function sqlLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function sqlNullableLiteral(value: string | undefined): string {
  return value ? sqlLiteral(value) : 'null';
}

function sqlUuidList(ids: string[]): string {
  if (ids.length === 0) return 'null';
  return ids.map((id) => `${sqlLiteral(id)}::uuid`).join(', ');
}

function renderGuard(manifest: ListingTransferManifest): string {
  const localGuard =
    manifest.environment === 'rehearsal'
      ? `
  if current_database() <> 'postgres'
     or current_user <> 'postgres'
     or inet_server_addr() is null
     or not (inet_server_addr() = '127.0.0.1'::inet
             or inet_server_addr() << '172.16.0.0/12'::inet) then
    raise exception 'Refusing rehearsal: not the local Supabase Docker database';
  end if;`
      : '';

  return `\\set ON_ERROR_STOP on

begin;

set local timezone = 'UTC';

select set_config('thrifted.transfer_manifest_id', :'transfer_authorization', true);

do $$
begin
  if coalesce(current_setting('thrifted.transfer_manifest_id', true), '') <> ${sqlLiteral(manifest.manifestId)} then
    raise exception 'Transfer authorization mismatch: run with psql -v transfer_authorization=${manifest.manifestId}';
  end if;${localGuard}
end
$$;
`;
}

function renderManifestTables(manifest: ListingTransferManifest): string {
  const listingRows = manifest.listings
    .map(
      (listing) =>
        `  (${sqlLiteral(listing.id)}::uuid, ${sqlLiteral(listing.sourceSellerUid)}, ${listing.stock}::smallint, ${sqlLiteral(listing.status)}, ${sqlNullableLiteral(listing.immutableSha256)})`
    )
    .join(',\n');

  const imageRows = manifest.images
    .map(
      (image) =>
        `  (${sqlLiteral(image.id)}::uuid, ${sqlLiteral(image.listingId)}::uuid, ${image.position}::smallint, ${sqlLiteral(image.sourcePath)}, ${sqlLiteral(image.destinationPath)}, ${sqlLiteral(image.contentType)}, ${image.bytes}::integer, ${sqlLiteral(image.sha256)}, ${sqlNullableLiteral(image.immutableSha256)})`
    )
    .join(',\n');

  const historyRows = Object.entries(manifest.history ?? {})
    .map(
      ([table, entry]) =>
        `  (${sqlLiteral(table)}, ${entry!.count}::integer, ${sqlLiteral(entry!.sha256)})`
    )
    .join(',\n');

  return `create temp table _tf_listings (
  id uuid primary key,
  source_seller_uid text not null,
  stock smallint not null,
  status text not null,
  immutable_sha256 text
) on commit drop;

insert into _tf_listings (id, source_seller_uid, stock, status, immutable_sha256) values
${listingRows};

create temp table _tf_images (
  id uuid primary key,
  listing_id uuid not null,
  position smallint not null,
  source_path text not null,
  destination_path text not null,
  content_type text not null,
  bytes integer not null,
  sha256 text not null,
  immutable_sha256 text,
  unique (listing_id, position)
) on commit drop;

insert into _tf_images (
  id, listing_id, position, source_path, destination_path, content_type, bytes, sha256, immutable_sha256
) values
${imageRows};

create temp table _tf_history_expected (
  table_name text primary key,
  row_count integer not null,
  content_hash text not null
) on commit drop;
${historyRows ? `\ninsert into _tf_history_expected (table_name, row_count, content_hash) values\n${historyRows};\n` : ''}`;
}

function renderBaselineAndHistorySql(): string {
  return `create temp table _tf_listing_baseline as
select
  l.id,
  l.seller_id,
  l.updated_at,
  l.stock,
  l.status,
  encode(extensions.digest((to_jsonb(l) - 'seller_id' - 'updated_at')::text, 'sha256'), 'hex') as immutable_sha256
from public.listings l
join pg_temp._tf_listings m on m.id = l.id;

create temp table _tf_image_baseline as
select
  li.id,
  li.listing_id,
  li.position,
  li.storage_path,
  li.updated_at,
  encode(extensions.digest((to_jsonb(li) - 'storage_path' - 'updated_at')::text, 'sha256'), 'hex') as immutable_sha256
from public.listing_images li
join pg_temp._tf_images m on m.id = li.id;

create or replace function pg_temp._tf_history_rows()
returns table(table_name text, row_count integer, content_hash text)
language sql
stable
as $$
  with target_listings as (
    select id from pg_temp._tf_listings
  ), target_offers as (
    select o.id from public.offers o where o.listing_id in (select id from target_listings)
  ), target_orders as (
    select distinct oi.order_id from public.order_items oi where oi.listing_id in (select id from target_listings)
  )
  select 'orders', count(*)::integer,
    encode(extensions.digest(coalesce(string_agg(to_jsonb(x)::text, '|' order by x.id), ''), 'sha256'), 'hex')
  from public.orders x where x.id in (select order_id from target_orders)
  union all
  select 'order_items', count(*)::integer,
    encode(extensions.digest(coalesce(string_agg(to_jsonb(x)::text, '|' order by x.id), ''), 'sha256'), 'hex')
  from public.order_items x where x.listing_id in (select id from target_listings)
  union all
  select 'order_status_events', count(*)::integer,
    encode(extensions.digest(coalesce(string_agg(to_jsonb(x)::text, '|' order by x.id), ''), 'sha256'), 'hex')
  from public.order_status_events x where x.order_id in (select order_id from target_orders)
  union all
  select 'order_item_status_events', count(*)::integer,
    encode(extensions.digest(coalesce(string_agg(to_jsonb(x)::text, '|' order by x.id), ''), 'sha256'), 'hex')
  from public.order_item_status_events x where x.order_id in (select order_id from target_orders)
  union all
  select 'offers', count(*)::integer,
    encode(extensions.digest(coalesce(string_agg(to_jsonb(x)::text, '|' order by x.id), ''), 'sha256'), 'hex')
  from public.offers x where x.id in (select id from target_offers)
  union all
  select 'offer_events', count(*)::integer,
    encode(extensions.digest(coalesce(string_agg(to_jsonb(x)::text, '|' order by x.id), ''), 'sha256'), 'hex')
  from public.offer_events x where x.offer_id in (select id from target_offers)
  union all
  select 'notifications', count(*)::integer,
    encode(extensions.digest(coalesce(string_agg(to_jsonb(x)::text, '|' order by x.id), ''), 'sha256'), 'hex')
  from public.notifications x
  where x.entity_id in (select id from target_listings)
     or x.offer_id in (select id from target_offers)
     or x.order_id in (select order_id from target_orders)
  union all
  select 'customer_conversations', count(*)::integer,
    encode(extensions.digest(coalesce(string_agg(to_jsonb(x)::text, '|' order by x.id), ''), 'sha256'), 'hex')
  from public.customer_conversations x
  union all
  select 'conversation_messages', count(*)::integer,
    encode(extensions.digest(coalesce(string_agg(to_jsonb(x)::text, '|' order by x.id), ''), 'sha256'), 'hex')
  from public.conversation_messages x
  union all
  select 'marketplace_conversations', count(*)::integer,
    encode(extensions.digest(coalesce(string_agg(to_jsonb(x)::text, '|' order by x.id), ''), 'sha256'), 'hex')
  from public.marketplace_conversations x
  union all
  select 'marketplace_messages', count(*)::integer,
    encode(extensions.digest(coalesce(string_agg(to_jsonb(x)::text, '|' order by x.id), ''), 'sha256'), 'hex')
  from public.marketplace_messages x;
$$;

create temp table _tf_history_before as
select * from pg_temp._tf_history_rows();
`;
}

function renderEvidenceAndDestinationAssertions(
  manifest: ListingTransferManifest,
  options: { requireSellerEnrollment: boolean; requireSourceSellerProfiles: boolean }
): string {
  const dest = sqlLiteral(manifest.destinationUid);
  return `  select count(*) into v_history_expected_count from pg_temp._tf_history_expected;
  if v_history_expected_count > 0 then
    select count(*) into v_history_diff from (
      (select * from pg_temp._tf_history_expected except select * from pg_temp._tf_history_before)
      union all
      (select * from pg_temp._tf_history_before except select * from pg_temp._tf_history_expected)
    ) d;
    if v_history_diff <> 0 then
      raise exception 'Historical snapshot differs from the approved manifest SHA-256 snapshot';
    end if;
  end if;

  if not exists (select 1 from public.profiles where id = ${dest}) then
    raise exception 'Destination profiles row is missing';
  end if;
  if not exists (select 1 from public.seller_profiles where user_id = ${dest}) then
    raise exception 'Destination seller_profiles row is missing';
  end if;${
    options.requireSellerEnrollment
      ? `
  select count(*) into v_active_seller_count from public.seller_users where is_active is true;
  if v_active_seller_count <> 1 then
    raise exception 'Expected exactly one active seller_users row before transfer, found %', v_active_seller_count;
  end if;
  if not exists (
    select 1 from public.seller_users
    where firebase_uid = ${dest} and is_active is true
  ) then
    raise exception 'Destination seller_users row is missing or inactive';
  end if;`
      : ''
  }${
    options.requireSourceSellerProfiles
      ? `
  if exists (
    select 1 from pg_temp._tf_listings m
    where not exists (select 1 from public.seller_profiles sp where sp.user_id = m.source_seller_uid)
  ) then
    raise exception 'One or more source seller_profiles rows are missing before rollback';
  end if;`
      : ''
  }

  select count(*) into v_listing_total
  from public.listings l join pg_temp._tf_listings m on m.id = l.id;
  if v_listing_total <> ${manifest.expectedCounts.listings} then
    raise exception 'Expected exactly ${manifest.expectedCounts.listings} target listings, found %', v_listing_total;
  end if;

  select count(*) into v_listing_source
  from public.listings l join pg_temp._tf_listings m on m.id = l.id
  where l.seller_id = m.source_seller_uid;
  select count(*) into v_listing_dest
  from public.listings l join pg_temp._tf_listings m on m.id = l.id
  where l.seller_id = ${dest};

  select count(*) into v_image_total
  from public.listing_images li
  where li.listing_id in (select id from pg_temp._tf_listings);
  if v_image_total <> ${manifest.expectedCounts.images} then
    raise exception 'Expected exactly ${manifest.expectedCounts.images} images across target listings, found %', v_image_total;
  end if;

  select count(*) into v_image_rows
  from public.listing_images li
  join pg_temp._tf_images mi on mi.id = li.id
    and mi.listing_id = li.listing_id
    and mi.position = li.position;
  if v_image_rows <> ${manifest.expectedCounts.images} then
    raise exception 'One or more target image rows do not match the manifest listing/position snapshot';
  end if;

  select count(*) into v_image_source
  from public.listing_images li join pg_temp._tf_images mi on mi.id = li.id
  where li.storage_path = mi.source_path;
  select count(*) into v_image_dest
  from public.listing_images li join pg_temp._tf_images mi on mi.id = li.id
  where li.storage_path = mi.destination_path;

  select count(*) into v_hash_bad
  from pg_temp._tf_listing_baseline b
  join pg_temp._tf_listings m on m.id = b.id
  where m.immutable_sha256 is not null and b.immutable_sha256 <> m.immutable_sha256;
  if v_hash_bad <> 0 then
    raise exception 'Listing immutable SHA-256 mismatch: % row(s) differ from approved manifest', v_hash_bad;
  end if;

  select count(*) into v_hash_bad
  from pg_temp._tf_image_baseline b
  join pg_temp._tf_images m on m.id = b.id
  where m.immutable_sha256 is not null and b.immutable_sha256 <> m.immutable_sha256;
  if v_hash_bad <> 0 then
    raise exception 'Image immutable SHA-256 mismatch: % row(s) differ from approved manifest', v_hash_bad;
  end if;
`;
}

function renderForwardSql(manifest: ListingTransferManifest): string {
  const dest = sqlLiteral(manifest.destinationUid);
  return `${renderGuard(manifest)}
${renderManifestTables(manifest)}
${renderBaselineAndHistorySql()}
do $$
declare
  v_expected_listings integer := ${manifest.expectedCounts.listings};
  v_expected_images integer := ${manifest.expectedCounts.images};
  v_state text;
  v_listing_total integer;
  v_listing_source integer;
  v_listing_dest integer;
  v_image_total integer;
  v_image_rows integer;
  v_image_source integer;
  v_image_dest integer;
  v_active_seller_count integer;
  v_history_expected_count integer;
  v_history_diff integer;
  v_hash_bad integer;
  v_changed integer;
begin
  if (select count(*) from pg_temp._tf_listings) <> v_expected_listings
     or (select count(*) from pg_temp._tf_images) <> v_expected_images then
    raise exception 'Manifest row counts do not match expected counts';
  end if;

${renderEvidenceAndDestinationAssertions(manifest, {
  requireSellerEnrollment: true,
  requireSourceSellerProfiles: false,
})}

  if v_listing_source = v_expected_listings and v_listing_dest = 0 then
    v_state := 'pending';
  elsif v_listing_dest = v_expected_listings and v_listing_source = 0 then
    v_state := 'applied';
  else
    raise exception 'Mixed or unexpected listing ownership state (source=%, destination=%); refusing transfer',
      v_listing_source, v_listing_dest;
  end if;

  if v_state = 'pending' then
    if v_image_source <> v_expected_images or v_image_dest <> 0 then
      raise exception 'Expected all % images at approved source paths (found source=%, destination=%)',
        v_expected_images, v_image_source, v_image_dest;
    end if;
  else
    if v_image_dest <> v_expected_images or v_image_source <> 0 then
      raise exception 'Expected all % images at approved destination paths for resumability (found source=%, destination=%)',
        v_expected_images, v_image_source, v_image_dest;
    end if;

    if exists (
      select 1 from public.listings l
      join pg_temp._tf_listings m on m.id = l.id
      where l.seller_id <> ${dest} or l.stock <> m.stock or l.status <> m.status
    ) then
      raise exception 'Already-applied transfer listing state is inconsistent with manifest';
    end if;
    if exists (
      select 1 from public.listing_images li
      join pg_temp._tf_images mi on mi.id = li.id
      where li.storage_path <> mi.destination_path or li.position <> mi.position
    ) then
      raise exception 'Already-applied transfer image state is inconsistent with manifest';
    end if;

    raise notice 'Transfer manifest % already applied; no changes made.', ${sqlLiteral(manifest.manifestId)};
    return;
  end if;

  update public.listing_images li
  set storage_path = mi.destination_path
  from pg_temp._tf_images mi
  join pg_temp._tf_listings ml on ml.id = mi.listing_id
  join public.listings l on l.id = ml.id and l.seller_id = ml.source_seller_uid
  where li.id = mi.id
    and li.listing_id = mi.listing_id
    and li.position = mi.position
    and li.storage_path = mi.source_path;
  get diagnostics v_changed = row_count;
  if v_changed <> v_expected_images then
    raise exception 'Expected exactly % image rows updated, updated %', v_expected_images, v_changed;
  end if;

  update public.listings l
  set seller_id = ${dest}
  from pg_temp._tf_listings m
  where l.id = m.id and l.seller_id = m.source_seller_uid;
  get diagnostics v_changed = row_count;
  if v_changed <> v_expected_listings then
    raise exception 'Expected exactly % listing rows updated, updated %', v_expected_listings, v_changed;
  end if;

  if exists (
    select 1 from public.listings l
    join pg_temp._tf_listings m on m.id = l.id
    where l.seller_id <> ${dest}
       or l.stock <> m.stock
       or l.status <> m.status
       or split_part(l.seller_id, '/', 2) <> ''
  ) then
    raise exception 'Final listing ownership/stock/status assertion failed';
  end if;

  if exists (
    select 1 from public.listing_images li
    join pg_temp._tf_images mi on mi.id = li.id
    where li.storage_path <> mi.destination_path
       or li.position <> mi.position
       or split_part(li.storage_path, '/', 1) <> ${dest}
       or split_part(li.storage_path, '/', 2) <> 'listings'
       or split_part(li.storage_path, '/', 3) !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(jpg|png|webp)$'
       or split_part(li.storage_path, '/', 4) <> ''
  ) then
    raise exception 'Final image ownership/path assertion failed';
  end if;

  if exists (
    select 1 from pg_temp._tf_listing_baseline b
    join public.listings l on l.id = b.id
    where encode(extensions.digest((to_jsonb(l) - 'seller_id' - 'updated_at')::text, 'sha256'), 'hex') <> b.immutable_sha256
  ) then
    raise exception 'Listing immutable fields changed during transfer';
  end if;

  if exists (
    select 1 from pg_temp._tf_image_baseline b
    join public.listing_images li on li.id = b.id
    where encode(extensions.digest((to_jsonb(li) - 'storage_path' - 'updated_at')::text, 'sha256'), 'hex') <> b.immutable_sha256
  ) then
    raise exception 'Image immutable fields changed during transfer';
  end if;

  if exists (
    select 1 from public.listings l join pg_temp._tf_listing_baseline b on b.id = l.id
    where l.updated_at <= b.updated_at
  ) then
    raise exception 'Listing updated_at did not advance via trigger during transfer';
  end if;
  if exists (
    select 1 from public.listing_images li join pg_temp._tf_image_baseline b on b.id = li.id
    where li.updated_at <= b.updated_at
  ) then
    raise exception 'Image updated_at did not advance via trigger during transfer';
  end if;

  select count(*) into v_history_diff from (
    (select * from pg_temp._tf_history_before except select * from pg_temp._tf_history_rows())
    union all
    (select * from pg_temp._tf_history_rows() except select * from pg_temp._tf_history_before)
  ) d;
  if v_history_diff <> 0 then
    raise exception 'Historical snapshot changed during transfer';
  end if;

  raise notice 'Transfer manifest % applied: % listings and % images moved to destination.',
    ${sqlLiteral(manifest.manifestId)}, v_expected_listings, v_expected_images;
end
$$;

commit;
`;
}

function renderRollbackSql(manifest: ListingTransferManifest): string {
  const dest = sqlLiteral(manifest.destinationUid);
  return `${renderGuard(manifest)}
${renderManifestTables(manifest)}
${renderBaselineAndHistorySql()}
do $$
declare
  v_expected_listings integer := ${manifest.expectedCounts.listings};
  v_expected_images integer := ${manifest.expectedCounts.images};
  v_listing_total integer;
  v_listing_source integer;
  v_listing_dest integer;
  v_image_total integer;
  v_image_rows integer;
  v_image_source integer;
  v_image_dest integer;
  v_history_expected_count integer;
  v_history_diff integer;
  v_hash_bad integer;
  v_changed integer;
begin
  if (select count(*) from pg_temp._tf_listings) <> v_expected_listings
     or (select count(*) from pg_temp._tf_images) <> v_expected_images then
    raise exception 'Manifest row counts do not match expected counts';
  end if;

${renderEvidenceAndDestinationAssertions(manifest, {
  requireSellerEnrollment: false,
  requireSourceSellerProfiles: true,
})}

  if v_listing_dest <> v_expected_listings or v_listing_source <> 0 then
    raise exception 'Rollback requires all % target listings owned by destination (found destination=%, source=%)',
      v_expected_listings, v_listing_dest, v_listing_source;
  end if;

  if v_image_dest <> v_expected_images or v_image_source <> 0 then
    raise exception 'Rollback requires all % target images at approved destination paths (found source=%, destination=%)',
      v_expected_images, v_image_source, v_image_dest;
  end if;

  update public.listing_images li
  set storage_path = mi.source_path
  from pg_temp._tf_images mi
  join public.listings l on l.id = mi.listing_id and l.seller_id = ${dest}
  where li.id = mi.id
    and li.listing_id = mi.listing_id
    and li.position = mi.position
    and li.storage_path = mi.destination_path;
  get diagnostics v_changed = row_count;
  if v_changed <> v_expected_images then
    raise exception 'Expected exactly % image rows rollback-updated, updated %', v_expected_images, v_changed;
  end if;

  update public.listings l
  set seller_id = m.source_seller_uid
  from pg_temp._tf_listings m
  where l.id = m.id and l.seller_id = ${dest};
  get diagnostics v_changed = row_count;
  if v_changed <> v_expected_listings then
    raise exception 'Expected exactly % listing rows rollback-updated, updated %', v_expected_listings, v_changed;
  end if;

  if exists (
    select 1 from public.listings l
    join pg_temp._tf_listings m on m.id = l.id
    where l.seller_id <> m.source_seller_uid
       or l.stock <> m.stock
       or l.status <> m.status
  ) then
    raise exception 'Final rollback listing ownership/stock/status assertion failed';
  end if;

  if exists (
    select 1 from public.listing_images li
    join pg_temp._tf_images mi on mi.id = li.id
    where li.storage_path <> mi.source_path
       or li.position <> mi.position
       or split_part(li.storage_path, '/', 1) <> split_part(mi.source_path, '/', 1)
  ) then
    raise exception 'Final rollback image ownership/path assertion failed';
  end if;

  if exists (
    select 1 from pg_temp._tf_listing_baseline b
    join public.listings l on l.id = b.id
    where encode(extensions.digest((to_jsonb(l) - 'seller_id' - 'updated_at')::text, 'sha256'), 'hex') <> b.immutable_sha256
  ) then
    raise exception 'Listing immutable fields changed during rollback';
  end if;

  if exists (
    select 1 from pg_temp._tf_image_baseline b
    join public.listing_images li on li.id = b.id
    where encode(extensions.digest((to_jsonb(li) - 'storage_path' - 'updated_at')::text, 'sha256'), 'hex') <> b.immutable_sha256
  ) then
    raise exception 'Image immutable fields changed during rollback';
  end if;

  select count(*) into v_history_diff from (
    (select * from pg_temp._tf_history_before except select * from pg_temp._tf_history_rows())
    union all
    (select * from pg_temp._tf_history_rows() except select * from pg_temp._tf_history_before)
  ) d;
  if v_history_diff <> 0 then
    raise exception 'Historical snapshot changed during rollback';
  end if;

  raise notice 'Transfer manifest % rolled back: % listings and % images restored to source owners/paths.',
    ${sqlLiteral(manifest.manifestId)}, v_expected_listings, v_expected_images;
end
$$;

commit;
`;
}

function renderVerifySql(manifest: ListingTransferManifest): string {
  const dest = sqlLiteral(manifest.destinationUid);
  const allListingIds = sqlUuidList(manifest.listings.map((listing) => listing.id));
  const visibleIds = expectedPublicVisibleListingIds(manifest);
  const zeroIds = manifest.listings
    .filter((listing) => listing.stock === 0)
    .map((listing) => listing.id)
    .sort();
  const visibleListingList = visibleIds.length > 0 ? sqlUuidList(visibleIds) : 'null::uuid';
  const zeroListingList = zeroIds.length > 0 ? sqlUuidList(zeroIds) : 'null::uuid';

  return `${renderGuard(manifest)}
${renderManifestTables(manifest)}
${renderBaselineAndHistorySql()}
do $$
declare
  v_expected_listings integer := ${manifest.expectedCounts.listings};
  v_expected_images integer := ${manifest.expectedCounts.images};
  v_listing_total integer;
  v_listing_dest integer;
  v_image_total integer;
  v_image_rows integer;
  v_image_dest integer;
  v_active_seller_count integer;
  v_history_expected_count integer;
  v_history_diff integer;
  v_hash_bad integer;
begin
  if (select count(*) from pg_temp._tf_listings) <> v_expected_listings
     or (select count(*) from pg_temp._tf_images) <> v_expected_images then
    raise exception 'Manifest row counts do not match expected counts';
  end if;

  select count(*) into v_history_expected_count from pg_temp._tf_history_expected;
  if v_history_expected_count > 0 then
    select count(*) into v_history_diff from (
      (select * from pg_temp._tf_history_expected except select * from pg_temp._tf_history_before)
      union all
      (select * from pg_temp._tf_history_before except select * from pg_temp._tf_history_expected)
    ) d;
    if v_history_diff <> 0 then
      raise exception 'Historical snapshot differs from the approved manifest SHA-256 snapshot after transfer';
    end if;
  end if;

  if not exists (select 1 from public.profiles where id = ${dest}) then
    raise exception 'Destination profiles row is missing';
  end if;
  if not exists (select 1 from public.seller_profiles where user_id = ${dest}) then
    raise exception 'Destination seller_profiles row is missing';
  end if;
  select count(*) into v_active_seller_count from public.seller_users where is_active is true;
  if v_active_seller_count <> 1 or not exists (
    select 1 from public.seller_users where firebase_uid = ${dest} and is_active is true
  ) then
    raise exception 'Destination must be the sole active seller_users row';
  end if;

  select count(*) into v_listing_total
  from public.listings l join pg_temp._tf_listings m on m.id = l.id;
  if v_listing_total <> v_expected_listings then
    raise exception 'Expected exactly % target listings, found %', v_expected_listings, v_listing_total;
  end if;
  select count(*) into v_listing_dest
  from public.listings l join pg_temp._tf_listings m on m.id = l.id
  where l.seller_id = ${dest} and l.stock = m.stock and l.status = m.status;
  if v_listing_dest <> v_expected_listings then
    raise exception 'Verify requires all % target listings at destination with preserved stock/status', v_expected_listings;
  end if;

  select count(*) into v_image_total
  from public.listing_images li where li.listing_id in (select id from pg_temp._tf_listings);
  if v_image_total <> v_expected_images then
    raise exception 'Expected exactly % target images, found %', v_expected_images, v_image_total;
  end if;
  select count(*) into v_image_rows
  from public.listing_images li join pg_temp._tf_images mi on mi.id = li.id
    and mi.listing_id = li.listing_id and mi.position = li.position;
  if v_image_rows <> v_expected_images then
    raise exception 'One or more target image rows do not match the manifest listing/position snapshot';
  end if;
  select count(*) into v_image_dest
  from public.listing_images li join pg_temp._tf_images mi on mi.id = li.id
  where li.storage_path = mi.destination_path
     and split_part(li.storage_path, '/', 1) = ${dest}
     and split_part(li.storage_path, '/', 2) = 'listings'
     and split_part(li.storage_path, '/', 3) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(jpg|png|webp)$'
     and split_part(li.storage_path, '/', 4) = '';
  if v_image_dest <> v_expected_images then
    raise exception 'Verify requires all % target images at approved destination R2 paths', v_expected_images;
  end if;

  select count(*) into v_hash_bad
  from pg_temp._tf_listing_baseline b
  join pg_temp._tf_listings m on m.id = b.id
  left join public.listings l on l.id = b.id
  where (m.immutable_sha256 is not null and b.immutable_sha256 <> m.immutable_sha256)
     or l.id is null
     or encode(extensions.digest((to_jsonb(l) - 'seller_id' - 'updated_at')::text, 'sha256'), 'hex') <> b.immutable_sha256;
  if v_hash_bad <> 0 then
    raise exception 'Listing immutable SHA-256 verification failed';
  end if;

  select count(*) into v_hash_bad
  from pg_temp._tf_image_baseline b
  join pg_temp._tf_images m on m.id = b.id
  left join public.listing_images li on li.id = b.id
  where (m.immutable_sha256 is not null and b.immutable_sha256 <> m.immutable_sha256)
     or li.id is null
     or encode(extensions.digest((to_jsonb(li) - 'storage_path' - 'updated_at')::text, 'sha256'), 'hex') <> b.immutable_sha256;
  if v_hash_bad <> 0 then
    raise exception 'Image immutable SHA-256 verification failed';
  end if;

  raise notice 'Transfer manifest % verified: % listings and % images applied; history SHA-256 unchanged.',
    ${sqlLiteral(manifest.manifestId)}, v_expected_listings, v_expected_images;
end
$$;

set local role anon;
select set_config('request.jwt.claims', '', true);
do $$
declare
  v_visible integer;
  v_target integer;
  v_zero_visible integer;
begin
  select count(*) into v_target from public.listings where id in (${allListingIds});
  if v_target <> ${visibleIds.length} then
    raise exception 'Public storefront visibility mismatch after transfer: expected ${visibleIds.length} visible target listings, found %', v_target;
  end if;
  select count(*) into v_visible from public.listings where id in (${visibleListingList});
  if v_visible <> ${visibleIds.length} then
    raise exception 'Public storefront does not expose all expected published/in-stock target listings';
  end if;
  select count(*) into v_zero_visible from public.listings where id in (${zeroListingList});
  if v_zero_visible <> 0 then
    raise exception 'Stock-zero target listing is visible to public storefront after transfer';
  end if;
end
$$;

commit;
`;
}

function renderPreflightSql(manifest: ListingTransferManifest): string {
  const dest = sqlLiteral(manifest.destinationUid);
  return `${renderGuard(manifest)}
${renderManifestTables(manifest)}
${renderBaselineAndHistorySql()}
do $$
declare
  v_listing_total integer;
  v_listing_source integer;
  v_image_total integer;
  v_image_rows integer;
  v_image_source integer;
begin
  select count(*) into v_listing_total
  from public.listings l join pg_temp._tf_listings m on m.id = l.id;
  if v_listing_total <> ${manifest.expectedCounts.listings} then
    raise exception 'Expected exactly ${manifest.expectedCounts.listings} target listings, found %', v_listing_total;
  end if;
  select count(*) into v_listing_source
  from public.listings l join pg_temp._tf_listings m on m.id = l.id
  where l.seller_id = m.source_seller_uid and l.stock = m.stock and l.status = m.status;
  if v_listing_source <> ${manifest.expectedCounts.listings} then
    raise exception 'Preflight requires all target listings at approved source owner/stock/status before transfer';
  end if;

  select count(*) into v_image_total
  from public.listing_images li where li.listing_id in (select id from pg_temp._tf_listings);
  if v_image_total <> ${manifest.expectedCounts.images} then
    raise exception 'Expected exactly ${manifest.expectedCounts.images} target images, found %', v_image_total;
  end if;
  select count(*) into v_image_rows
  from public.listing_images li join pg_temp._tf_images mi on mi.id = li.id
    and mi.listing_id = li.listing_id and mi.position = li.position;
  if v_image_rows <> ${manifest.expectedCounts.images} then
    raise exception 'One or more target image rows do not match the manifest listing/position snapshot';
  end if;
  select count(*) into v_image_source
  from public.listing_images li join pg_temp._tf_images mi on mi.id = li.id
  where li.storage_path = mi.source_path;
  if v_image_source <> ${manifest.expectedCounts.images} then
    raise exception 'Preflight requires all target images at approved source paths before transfer';
  end if;

  if exists (
    select 1 from public.listings l join pg_temp._tf_listings m on m.id = l.id
    where l.seller_id = ${dest}
  ) then
    raise exception 'Preflight found target listings already owned by destination; run verify or rollback instead';
  end if;
end
$$;

select jsonb_build_object(
  'listings', coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', l.id,
        'immutableSha256', encode(extensions.digest((to_jsonb(l) - 'seller_id' - 'updated_at')::text, 'sha256'), 'hex')
      ) order by l.id
    )
    from public.listings l
    join pg_temp._tf_listings m on m.id = l.id
  ), '[]'::jsonb),
  'images', coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', li.id,
        'immutableSha256', encode(extensions.digest((to_jsonb(li) - 'storage_path' - 'updated_at')::text, 'sha256'), 'hex')
      ) order by li.id
    )
    from public.listing_images li
    join pg_temp._tf_images m on m.id = li.id
  ), '[]'::jsonb),
  'history', coalesce((
    select jsonb_object_agg(
      h.table_name,
      jsonb_build_object('count', h.row_count, 'sha256', h.content_hash)
    )
    from pg_temp._tf_history_rows() h
  ), '{}'::jsonb)
)::text;

commit;
`;
}

export function renderListingTransferSql(
  manifest: ListingTransferManifest,
  options: ListingTransferBuildOptions = {}
): ListingTransferSqlBundle {
  const validated = validateListingTransferManifest(manifest, options);
  return {
    preflight: renderPreflightSql(validated),
    forward: renderForwardSql(validated),
    rollback: renderRollbackSql(validated),
    verify: renderVerifySql(validated),
  };
}
