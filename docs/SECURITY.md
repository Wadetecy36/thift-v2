# THRIFTED Security

## Identity model

- Firebase Authentication is the only application identity provider.
- Firebase UID is the canonical application identity; PostgreSQL stores it in `TEXT` columns.
- Supabase Auth is not used for application sign-in. Supabase requests use Firebase ID tokens through `accessToken`; no Supabase Auth session is created.
- Firebase tokens without a `role` claim use PostgreSQL's `anon` role. Migration `20261204040000_firebase_anon_rls.sql` grants only the required operations and allows private access only when `sub` is non-empty and `iss` and `aud` exactly match the THRIFTED Firebase project (`thrifted-173b8`).
- Client-supplied UIDs are never used as the authorization identity; ownership checks compare database owner columns to the verified JWT `sub`.

## Database authorization

RLS is enabled on every application table. Ownership checks derive from `auth.jwt()->>'sub'`; client-supplied user IDs are not trusted. Because both Firebase tokens without a role and visitors use the `anon` database role, private data is protected by Firebase claim checks in policies, not by the database role name.

Public access is intentionally limited to active categories, published/in-stock listings, public seller profiles, and published listing metadata/images. Profiles, addresses, favorites, notification preferences, drafts, private listing records, and conversations/messages require authenticated ownership or conversation participation.

### Single-seller authorization

Migration `20261226203000_single_seller_authorization.sql` enforces the single-seller operating model:

- `public.seller_users` is keyed by meaningful Firebase UID, has forced RLS, and grants no direct client table access. Management is via migration/service tooling only.
- `public.is_thrifted_authorized_seller()` is `SECURITY DEFINER` with a fixed empty `search_path`, schema-qualified identifiers, and requires `is_thrifted_firebase_jwt() is true` plus an active `seller_users` row whose `firebase_uid` equals the verified JWT `sub`.
- Verified email claims are never consulted for seller authorization and never grant access.
- Listing and listing-image seller insert/update/delete policies require authorized-seller status, ownership, and R2 storage-path validation (`<uid>/listings/<uuid>.<ext>`).
- Administrator access remains independently authorized through `public.admin_users` / `public.is_thrifted_admin()`. Admin listing insert requires both admin authorization and `seller_id = auth.jwt()->>'sub'`. Existing admin moderation/read policies remain separate from seller authorization.
- Dormant multi-vendor columns/tables remain for future expansion but do not grant write access without an active `seller_users` row.

### COD, offers, notifications, and messaging

- COD orders enforce server-side listing price/stock checks, `payment_method = 'cash_on_delivery'`, stock serialization, and idempotency constraints. No payment gateway or simulated payment success is used for Supabase-backed orders.
- Offers and notifications use ownership/recipient-scoped RLS and immutability protection for historical notification content.
- Buyer-to-seller messaging (`marketplace_conversations`, `marketplace_messages`) uses forced RLS, restrictive Firebase JWT validation, client immutability on participants/sender/body, and `SECURITY DEFINER` triggers/RPCs (fixed empty `search_path`) for unread counters and delivery/read receipts.

## Media storage and Worker authorization

Product media is stored in private Cloudflare R2 and accessed through `workers/media/`:

- R2 public access (`r2.dev`) and public custom bucket domains must remain disabled; all reads/writes go through the Worker.
- Worker verifies Firebase RS256 ID tokens against Google Secure Token JWKs with exact `iss`/`aud` for `thrifted-173b8`, timestamps, and sanitized `sub`.
- Uploads enforce the 5 MiB limit, JPEG/PNG/WebP MIME allow-list and magic-byte validation, server-generated keys (`<uid>/(listings|avatars)/<uuid>.<ext>` or `<uid>/messages/<conversationId>/<uuid>.<ext>`), and strict path/owner metadata checks.
- Public listing/avatar objects are retrievable via Worker GET/HEAD without auth through `/v1/media/:key`, with pinned MIME/nosniff/sandbox headers. Objects whose `ownerUid` metadata disagrees with the key prefix are rejected (403).
- Private chat attachments require validated conversation participation through Supabase `marketplace_conversations` RLS using the caller's Firebase ID token and public publishable key (never `service_role`). Signed HMAC-SHA256 retrieval URLs are short-lived; anonymous access, cross-conversation access, and owner-only access without participation are rejected.
- DELETE is restricted to the verified Firebase UID owner; traversal and malformed keys are rejected.
- CORS restricts authenticated/mutating requests to configured `ALLOWED_ORIGINS`; per-IP/per-UID rate limiting and safe error handling are enforced.
- Frontend requires explicit `VITE_MEDIA_WORKER_URL`; there is no production Worker fallback. Staging uses separate `wrangler.staging.toml` Worker/buckets and staging-only secrets.

Legacy Supabase Storage `product-images` bucket policies remain in migration history for compatibility; new product image writes use the R2 media path.

## Legacy Firebase custom claims

Auth blocking functions and the role backfill remain in the repository from the earlier architecture, but are not required for this no-billing Supabase access model and are not deployed or executed. Do not deploy them or run the backfill as part of this architecture.

Firebase Admin credentials are not used by the frontend or by the no-role policy design.

## Secret handling

Firebase Admin private keys, Supabase service-role/secret keys, database passwords, and Worker signing secrets must remain outside source control and browser/Vite environment variables. `.env.example` contains public placeholder names only. Do not read or paste `.env.local`, `env.txt`, or production backup SQL into chat, logs, or staging.

## Environment separation

The only linked Supabase project, `fatpbzvkmqamfuemrcrc`, is reported by the Supabase CLI as **production**. Do not use it for development testing, schema experiments, hosted negative tests, migration pushes, image transfer, or deployments. `supabase/config.toml` is neutral/local-only and does not store the production ref; ordinary scripts and test fixtures do not contain production URLs. The existing gitignored CLI link state may still point at production until a separately approved unlink step. No separate staging/development Supabase project is configured or verified; one must be created and independently verified before hosted non-production work.

All staging commands must pass `scripts/assertStagingTarget.ts`, which refuses production refs/hosts/buckets/origins, missing/mismatched links, and remaining staging placeholders. Staging admin bootstrap (`supabase/staging/bootstrap-admin.sql`) is review-only and removes the fixed production owner UID from staging. Production changes, including listing transfer, require a separate approved production runbook, verified backup, reviewed manifest/generated SQL, and explicit approval.

## Production listing-transfer safeguards

`supabase/production/listing-transfer/` is local-only preparation; nothing has been executed against production. Generated SQL requires explicit `psql -v transfer_authorization=<manifestId>`, verifies deterministic manifest counts and immutable listing/image/history SHA-256 evidence, refuses mixed/inconsistent ownership states, preserves stock (including stock-zero), checks anon visibility, is resumable, and includes rollback guards. R2 copy/verify preserves source objects as rollback/audit copies, validates size/MIME/metadata/SHA-256, is resumable, refuses mismatched destination overwrites, and never deletes source objects. Production manifests and generated output are gitignored.

## Verification limits

Local pgTAP coverage exercises the `anon` role with fixture claims, including absent, empty, wrong-issuer, and wrong-audience identities, public reads, owner access, seller/admin authorization, stock-zero visibility, and cross-user denial. Local Worker tests cover token verification, upload/retrieval/signing/deletion, ownership rejection, CORS, and rate limiting. These are local-only evidence and do not prove hosted Firebase third-party configuration, validation of a real Firebase-issued token against hosted Supabase, hosted R2 state, or production migration parity. Hosted production testing must not be performed against `fatpbzvkmqamfuemrcrc` as development work.
