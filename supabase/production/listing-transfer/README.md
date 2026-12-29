# THRIFTED Production Listing-Transfer Preparation (Local Only)

This directory prepares a future, explicitly approved transfer of the existing
marketplace listings and their images to the single authorized seller account.
**Nothing in this directory has been run against production, and nothing here
may be run against production `fatpbzvkmqamfuemrcrc` without separate explicit
authorization and a freshly reviewed operation plan.**

The example files use synthetic, non-production identifiers, images, orders,
offers, and messages. `manifest.example.json` is a local rehearsal input, not
production data. Do not replace it with production identifiers in a commit:
`manifest.production.json` and `out/` are gitignored for local operator use.

## Files

| File | Purpose |
| --- | --- |
| `manifest.schema.json` | Input schema/documentation for operator manifests. |
| `manifest.example.json` | Synthetic rehearsal manifest (6 listings, 3 images, 1 stock-zero listing, one legacy image path). |
| `rehearsal-fixture.sql` | Synthetic local-only fixture matching the example manifest. Never load into staging or production. |
| `rehearsal-teardown.sql` | Removes only the synthetic local rehearsal fixture. |
| `../../scripts/listingTransfer.ts` | Manifest validation and deterministic SQL generator. |
| `../../scripts/buildListingTransferSql.ts` | Offline CLI that writes `preflight.sql`, `forward.sql`, `rollback.sql`, `verify.sql`. |
| `../../scripts/listingTransferR2.ts` | Resumable, non-destructive R2 copy/verify logic. |
| `../../scripts/rehearseListingTransfer.ts` | Full local database rehearsal (guards, forward, resumability, RLS, rollback). |
| `../../scripts/rehearseListingTransferR2.ts` | Local synthetic R2/Worker rehearsal (metadata, SHA-256, public GET/HEAD, owner rejection, no overwrite). |

## Required manifest content

An approved production manifest must contain:

1. `manifestVersion: 1`, a unique `manifestId`, `environment: "production"`,
   and the verified destination Firebase UID.
2. Every source listing with its current source seller UID, stock, status, and
   a preflight-captured immutable `immutableSha256` (all columns except
   `seller_id` and `updated_at`).
3. Every image with its exact listing ID, position (`0..4`), source path,
   destination path, MIME type, byte size (positive, ≤ 5 MiB), byte SHA-256,
   and preflight-captured immutable `immutableSha256` (all columns except
   `storage_path` and `updated_at`).
4. Explicit expected counts (`listings`, `images`, and `stockZeroListings`);
   counts are validated against the manifest rows before any SQL is generated.
5. A `history` snapshot (`count` and content `sha256`) for all 11 supported
   immutable/history tables: `orders`, `order_items`, `order_status_events`,
   `order_item_status_events`, `offers`, `offer_events`, `notifications`,
   `customer_conversations`, `conversation_messages`,
   `marketplace_conversations`, `marketplace_messages`.

Paths are constrained so images cannot cross owners:

- Allowed source layouts:
  - `<sourceSellerUid>/<listingId>/<uuid>.<ext>` (legacy Supabase Storage path)
  - `<sourceSellerUid>/listings/<uuid>.<ext>` (R2 path)
- Destination layout is always
  `<destinationUid>/listings/<same approved filename>`, preserving the
  filename and extension and keeping source/destination paths distinct.

## Generated SQL safety properties

`bun run transfer:build --manifest <path> --out <dir>` validates the manifest
and emits reviewable SQL offline without connecting to any database.

All generated scripts:

- Begin with `\set ON_ERROR_STOP on`, run inside one transaction, and require
  `psql -v transfer_authorization=<manifestId>`; a missing/wrong value aborts
  before writes.
- Use deterministic manifest row ordering and verify exact listing/image
  counts before mutation.
- Verify destination prerequisites: existing `profiles` row, existing
  `seller_profiles` row, and for forward execution exactly one active
  `seller_users` row matching the destination UID.
- Verify the current DB immutable SHA-256 values against manifest evidence and
  compare the historical snapshot before/after so orders, offers,
  notifications, and conversations cannot change during the transfer.
- Preserve stock and status, including stock-zero listings; `verify.sql`
  additionally checks `anon` public storefront visibility (published in-stock
  listings visible, stock-zero hidden).
- Refuse mixed ownership states. Re-running `forward.sql` on an already-applied
  manifest is a verified no-op for resumability; any inconsistent state aborts.
- Update `storage_path` for every target image first, then `seller_id` for
  every target listing, asserting final ownership/path patterns and that
  immutable fields and history did not change.

`preflight.sql` is read-only (inside a transaction that commits with no data
changes) and prints JSON containing the immutable listing/image hashes and the
history count/hash snapshot. Copy those values into the operator manifest,
then build forward/rollback/verify SQL with production evidence required.

`rollback.sql`:

- Requires all target listings and images to be currently at the destination
  with the manifest stock/status and destination paths.
- Requires source `seller_profiles` rows to still exist.
- Restores source paths and source sellers, re-checks immutable/history hashes,
  and refuses partial or mixed state. It does not delete R2 objects.

`forward.sql` does **not** copy or delete R2 objects. Run the R2 copy/verify
step separately before applying `forward.sql` and keep source objects intact
as rollback/audit copies.

## R2 media procedure

Use `copyListingMediaResumable` in `scripts/listingTransferR2.ts` (or a reviewed
operator wrapper around it against the approved R2 bucket binding). It:

- Reads each manifest source object and validates size, SHA-256, MIME (when
  present), and owner metadata against the source path; missing/mismatched
  source objects abort.
- Copies to the destination `<destinationUid>/listings/...` path with
  `contentType`, `cacheControl: "public, max-age=300"`, `ownerUid` set to the
  destination, `purpose: "listings"`, and no conversation metadata.
- Verifies every destination object via HEAD metadata and GET byte SHA-256
  after copy.
- Never modifies or deletes source objects.
- Is resumable: an identical existing destination is skipped and re-verified.
- Refuses to overwrite an existing destination with different bytes/metadata.

After copy, verify through the media Worker that each destination URL returns
HTTP 200 for GET and HEAD with the expected MIME/cache headers and matching
GET SHA-256, and that an object whose `ownerUid` metadata disagrees with the
key prefix is rejected (403).

## Local rehearsal checklist

Run only against an isolated local Supabase stack (never `--linked`/`--remote`):

1. Start an isolated local stack/workdir on alternate ports so existing local
   containers are untouched.
2. Ensure all migrations are applied from zero.
3. Run app/Worker tests, lint, build, and pgTAP.
4. Run the R2/Worker rehearsal (no database required):

   ```bash
   bun run transfer:rehearse:r2
   ```

5. Run the database rehearsal against the isolated local database:

   ```bash
   THRIFTED_TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55322/postgres \
     bun run transfer:rehearse
   ```

The database rehearsal verifies authorization refusal, forward guards (wrong
owner/path/position/extra image, missing destination profile/seller profile,
inactive/multiple active seller enrollments, tampered immutable/history data),
successful forward counts/stock-zero preservation, resumable forward no-op,
`verify.sql` including anon stock-zero hiding, RLS for admin/enrolled seller/
former seller/customer/email-claim impostor, rollback guards, and exact
pre-transfer SHA-256 restoration after rollback.

## Future production execution (blocked until explicit authorization)

Before any production action, confirm all of the following:

- Production Supabase project is verified as `fatpbzvkmqamfuemrcrc`; an approved
  backup/PITR checkpoint exists and the operator has explicit approval.
- A reviewed production manifest was derived from an approved read-only
  preflight and includes every required evidence field; no production manifest
  or generated SQL is committed.
- Destination Firebase UID and its `profiles`, `seller_profiles`, and sole
  active `seller_users` enrollment are approved and independently verified.
- All historical immutable tables match the approved snapshot; no writes that
  could change those snapshots are in flight.
- R2 copy has completed with all destination objects verified and source
  objects preserved; no mismatched destination overwrites occurred.
- Rollback plan is reviewed: `rollback.sql` can restore database ownership and
  paths, while R2 destination copies are retained until separately approved
  cleanup (source objects are never deleted by this procedure).
- Every generated SQL file is reviewed and its SHA-256 recorded in the
  operation record; run commands use explicit target confirmation and
  `psql -v transfer_authorization=<manifestId>`.

**Status:** repository-local preparation complete; staging project/domain/admin
UID and production execution approval remain external blockers. No production
migration, transfer, image operation, or deployment has been executed.
