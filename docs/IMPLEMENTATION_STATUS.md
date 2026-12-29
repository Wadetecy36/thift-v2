# THRIFTED Implementation Status

> **Supabase environment correction (2026-12-27):** The only linked Supabase project, `fatpbzvkmqamfuemrcrc`, is reported by the Supabase CLI as **production**. Do not use it for development testing, schema experiments, or migration pushes. No separate staging/development Supabase project reference is configured or verified; see `docs/STAGING_SETUP.md`.

**Status checked:** 2026-12-27  
**Branch:** `redesign/v0-storefront`  
**Git state:** large pre-existing uncommitted worktree preserved; no commits, resets, or branch changes were made during this work.

## Implemented

### Authentication and profiles

- Firebase Authentication is the only application identity provider (email/password registration/login, Google sign-in, sign-out, email-verification send on email registration).
- Supabase receives Firebase ID tokens via the `accessToken` callback and does not create Supabase Auth sessions. Firebase JWTs without custom role claims use PostgreSQL `anon` with exact issuer/audience and non-empty `sub` checks.
- Profiles are Supabase-backed for signed-in users. Firebase email/avatar metadata is synchronized while user-editable name, phone, location, and bio remain editable; email is read-only in the UI.

### Marketplace, single-seller, and admin

- Supabase-backed catalog, search/filtering, listing detail, storefront, and seller data.
- Single-seller operating model enforced by migration `20261226203000_single_seller_authorization.sql`:
  - `public.seller_users` is keyed by Firebase UID, protected by forced RLS, and has no direct client table grants.
  - `public.is_thrifted_authorized_seller()` is `SECURITY DEFINER` with an empty `search_path` and requires an active `seller_users` row matching the verified JWT `sub`.
  - Listing and listing-image seller write policies require authorized-seller status plus ownership and R2 path validation.
  - Administrator access remains independently authorized through `public.admin_users` / `public.is_thrifted_admin()`; an explicit admin listing-insert policy checks both admin status and `seller_id = auth.jwt()->>'sub'`.
  - Verified email claims never grant seller access.
- Seller dashboard and add/edit inventory pages route-guard through the database RPC and fail closed; seller management requires an authorized account rather than client-side checks.
- Public shopping chrome removes customer-facing Sell entry points; Store Hub links are gated behind authorized-seller status.
- Admin inventory management supports listing metadata, costs/stock, uploads, and deletion with independent admin authorization.

### Media

- Private Cloudflare R2 media Worker (`workers/media/`) handles uploads, public listing/avatar retrieval through the Worker, private chat attachments with short-lived HMAC signed URLs after Supabase conversation-participation verification, and owner-only deletion.
- Worker enforces Firebase RS256 verification, MIME/magic-byte validation, 5 MiB limit, server-generated keys, owner metadata/path checks, CORS allow-list, and rate limiting.
- Frontend `VITE_MEDIA_WORKER_URL` is explicit and required for media operations; the production Worker fallback was removed.
- Staging Worker configuration is isolated in `workers/media/wrangler.staging.toml` with distinct Worker name/buckets and placeholders for unverified external values.

### COD orders, offers, notifications, and messaging

- Cash-on-delivery checkout is Supabase-backed with `payment_method = 'cash_on_delivery'`, stock-safe concurrent checkout, idempotency keys, and offer-price validation/consumption.
- Customer order history/status and seller fulfillment flows are implemented.
- Offers/bargaining, notifications, and realtime updates are Supabase-backed.
- Customer-to-seller marketplace conversations/messages use forced RLS, immutable message fields, and `SECURITY DEFINER` RPCs/triggers for unread counts and delivery/read receipts.
- No payment gateway integration exists or is required for the COD model. The local/demo fallback still displays simulated Mobile Money options only when Supabase is not configured.

### UX

- Practical Ghanaian marketplace design with the green/warm palette, responsive mobile layout, mobile bottom navigation, and dark mode is preserved.
- Completed screens were polished/retained rather than redesigned; accessibility/focus-trap handling and loading/error states are present in shared components.

### Staging safety and production listing-transfer preparation

- `supabase/config.toml` uses neutral `project_id = "thrifted-local"`; production ref is absent from default config, ordinary scripts, test fixtures, and frontend media fallback.
- `scripts/assertStagingTarget.ts` fails closed unless a verified 20-character staging ref is set, linked, and consistent with env/Worker config; staging package commands are guarded and never use `--linked`.
- `supabase/staging/bootstrap-admin.sql` is a review-only, migration-external staging admin bootstrap that removes the production owner UID from staging and inserts a dedicated staging test admin UID. It has not been executed.
- Production listing transfer preparation is complete locally under `supabase/production/listing-transfer/` with `scripts/listingTransfer.ts`, `scripts/buildListingTransferSql.ts`, `scripts/listingTransferR2.ts`, and local rehearsals. Generated SQL enforces explicit authorization, deterministic manifest/count checks, immutable/history SHA-256 evidence, destination profile/seller prerequisites, stock-zero preservation, resumability, rollback guards, and anon visibility checks. R2 copy/verify preserves source objects, validates metadata/size/MIME/SHA-256, is resumable, and refuses mismatched overwrites. Nothing has been executed against production.

## Validation recorded on 2026-12-27

All checks below were local-only; no hosted project, production database, R2 bucket, Worker deployment, or frontend deployment was changed.

| Check | Result |
|---|---|
| `bun run test` | Passed: 149/149 app tests, including single-seller lockdown, staging guard, transfer generator/R2/Worker, COD concurrency helper, messaging, offers, notifications, and media. |
| `bun run lint` | Passed: `tsc --noEmit`, exit 0. |
| `bun run build` | Passed: Vite production build and PWA generation completed. |
| `cd workers/media && bun run test` | Passed: 7/7 Worker tests. |
| `cd workers/media && bun run typecheck` | Passed: `tsc --noEmit`, exit 0. |
| `bun run transfer:rehearse:r2` | Passed: metadata/size/MIME/SHA-256, source preservation, resumable no-op, no mismatched overwrite, public GET/HEAD, mismatched-owner rejection. |
| Isolated local Supabase migrations from zero | Passed: 21/21 migrations on an alternate-port local stack; existing local containers left untouched. |
| pgTAP database suites | Passed: 4 files, 313 assertions. |
| `bun run transfer:rehearse` against isolated local DB | Passed: authorization guard, forward guards/counts, resumability, stock-zero verify/anon visibility, seller/admin/customer/impostor RLS, rollback guards, exact pre-transfer SHA-256 restoration. |
| Checkout concurrency against isolated local DB | Passed: stock serialization and duplicate idempotency. |
| Staging guard without verified ref | Correctly refused with exit code 1. |

## Not implemented or externally blocked

- **Staging environment:** No separate staging Supabase project exists or is linked. Staging project ref, staging frontend origin/domain, staging Worker secrets, and a dedicated staging test admin Firebase UID are unavailable external dependencies. Do not invent them or use production values.
- **Hosted verification:** Hosted production Firebase/Supabase third-party Auth configuration, real Firebase token behavior against hosted Supabase, hosted migration parity for `fatpbzvkmqamfuemrcrc`, and production R2/Worker state remain unverified and must not be treated as development targets.
- **Production listing transfer:** Repository-local preparation and local rehearsal are complete, but production preflight/execution, destination seller enrollment verification, production image copy, database ownership transfer, and deployment are intentionally pending explicit authorization and backup verification.
- **Email verification enforcement:** Registration sends a verification email, but access is not gated on `emailVerified`.
- **Legacy Firebase role-claim tooling:** `functions/` and `scripts/backfill-firebase-role-claims.ts` remain from the earlier design but are not needed, deployed, or executed for the current no-role architecture.
- **Payment gateway:** Intentionally not implemented; COD only for Supabase-backed orders.

## Environment variables

Use names and placeholder values only; never commit populated `.env.local` files:

```dotenv
VITE_SUPABASE_URL="<approved environment Supabase URL>"
VITE_SUPABASE_PUBLISHABLE_KEY="<approved environment publishable key>"
VITE_FIREBASE_API_KEY="<Firebase web API key>"
VITE_FIREBASE_AUTH_DOMAIN="<Firebase auth domain>"
VITE_FIREBASE_PROJECT_ID="thrifted-173b8"
VITE_FIREBASE_STORAGE_BUCKET="<Firebase storage bucket>"
VITE_FIREBASE_MESSAGING_SENDER_ID="<Firebase sender ID>"
VITE_FIREBASE_APP_ID="<Firebase web app ID>"
VITE_MEDIA_WORKER_URL="<approved environment media Worker URL>"
```

Never add Admin SDK credentials, service-role keys, or Worker signing secrets to frontend/Vite variables.

## Priority next steps

1. Create and independently verify a separate staging Supabase project/domain/admin test UID, replace staging placeholders, and run guarded staging migration + real-token RLS/Worker smoke tests.
2. With explicit production authorization and a verified backup, review and execute the production listing-transfer workflow from `supabase/production/listing-transfer/README.md` (preflight, manifest review, R2 copy/verify, forward, verify, rollback readiness).
3. Verify Firebase providers/authorized domains and approved production environment values; deploy only through the approved production procedure.
4. Decide and document ongoing account/listing deletion and R2 object cleanup lifecycle.
