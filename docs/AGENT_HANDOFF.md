# THRIFTED Agent Handoff

**Prepared:** 2026-12-27  
**Repository:** `/home/brkn/Projects/thift-v2` (`Wadetecy36/thift-v2`)  
**Current branch:** `redesign/v0-storefront`  
**Last commit:** `0c35d23 refactor: clean up preview banners, footer links, and UI components`

> **Supabase environment correction (2026-12-27):** The only linked Supabase project, `fatpbzvkmqamfuemrcrc`, is reported by the Supabase CLI as **production**. Earlier repository text that called it development is stale. Do not use `fatpbzvkmqamfuemrcrc` for development testing, schema experiments, migration pushes, image transfer, or deployments. No separate staging/development Supabase project reference is configured or verified.

## Worktree state and preservation rules

The worktree is **large and dirty** with pre-existing implementation work plus this session's completion work. Preserve all unrelated changes. No commits, staging, resets, cleans, branch switches, or deletions of historical migrations were performed.

Key areas modified/added in this completion pass include:

- Staging safety: `supabase/config.toml`, `scripts/assertStagingTarget.ts`, `workers/media/wrangler.staging.toml`, `workers/media/package.json`, `src/lib/media/client.ts`, `.env.example`, `docs/STAGING_SETUP.md`, `supabase/staging/bootstrap-admin.sql`, `supabase/staging/README.md`, `tests/staging-target-guard.test.ts`.
- Single-seller/admin authorization and UX: `supabase/migrations/20261226203000_single_seller_authorization.sql`, `supabase/tests/database/single_seller_authorization.test.sql`, `src/lib/supabase/seller.ts`, `src/hooks/useSellerAuthorization.ts`, `tests/single-seller-lockdown.test.ts`, and seller/admin/storefront pages/components.
- Production listing-transfer preparation (local only): `scripts/listingTransfer.ts`, `scripts/buildListingTransferSql.ts`, `scripts/listingTransferR2.ts`, `scripts/rehearseListingTransfer.ts`, `scripts/rehearseListingTransferR2.ts`, `supabase/production/listing-transfer/{README.md,manifest.schema.json,manifest.example.json,rehearsal-fixture.sql,rehearsal-teardown.sql}`, `tests/listing-transfer.test.ts`, `.gitignore` (ignores `manifest.production.json` and `out/`), `package.json` transfer scripts.
- Local test helper: `scripts/localSupabaseDatabase.ts` and `scripts/test-checkout-concurrency.ts` support an explicitly approved alternate localhost port via `THRIFTED_TEST_DATABASE_URL`, while still rejecting arbitrary hosts/ports by default.
- Documentation refreshed to match the actual Supabase/Worker/COD/single-seller implementation: `docs/{AGENT_HANDOFF.md,IMPLEMENTATION_STATUS.md,KNOWN_ISSUES.md,DEPLOYMENT_CHECKLIST.md,SECURITY.md}`, `supabase/README.md`, `workers/media/README.md`.

## Architecture and what is actually implemented

### Identity and authorization

- Firebase Authentication is the only application identity provider. Supabase receives Firebase ID tokens via `accessToken`; no Supabase Auth session is created.
- Firebase JWTs without a custom role claim use PostgreSQL `anon` with restrictive exact issuer/audience and non-empty `sub` checks. No `role: "authenticated"` claim is required.
- Single-seller authorization is UID-only: `public.seller_users` is protected by forced RLS with no direct client table grants; `public.is_thrifted_authorized_seller()` is `SECURITY DEFINER` with empty `search_path` and requires an active `seller_users` row matching the verified JWT `sub`. Verified email claims never grant seller access.
- Administrator authorization remains independent through `public.admin_users` / `public.is_thrifted_admin()`. Admin listing insert requires both admin authorization and `seller_id = auth.jwt()->>'sub'`.
- Seller-management routes and Store Hub links fail closed through the database RPC; public storefront removes customer-facing Sell entry points.

### Marketplace features

- Supabase-backed catalog, listing detail, search/filtering, storefront, and seller profiles.
- Supabase-backed personal profile sync/edit with Firebase email/avatar sync and read-only email.
- Seller dashboard inventory (create/edit/availability/delete/images) and seller order fulfillment.
- Admin dashboard inventory/costs/uploads/moderation with independent admin authorization.
- COD checkout: `payment_method = 'cash_on_delivery'`, stock-safe concurrent checkout, idempotency keys, offer-price validation/consumption, order confirmation/history/status. No payment gateway is integrated.
- Offers/bargaining, notifications, realtime updates, and customer-to-seller messaging with forced RLS and security-definer unread/receipt RPCs.
- Media uses private Cloudflare R2 through `workers/media/`: public listing/avatar GET/HEAD via Worker, private chat attachment upload/signing with Supabase conversation-participation verification, strict MIME/magic-byte/size/key/CORS/rate-limit enforcement, and owner-only deletion. `VITE_MEDIA_WORKER_URL` is explicit with no production fallback.
- Explicit local/demo fallback remains when Supabase env values are absent (localStorage/demo state with simulated Mobile Money labels); it is not production behavior.

### Migrations and tests

- `supabase/migrations/` is the local source of truth with 21 migrations through `20261226203000_single_seller_authorization.sql`.
- pgTAP suites: `supabase/tests/database/{rls,listing_images_r2_rls,messaging_rls,single_seller_authorization}.test.sql`.
- App test suite: 149 tests covering auth/admin, single-seller lockdown, checkout attempt/concurrency helpers, inventory, messaging, offers, notifications, media client/Worker frontend, staging guard, and listing transfer generator/R2/Worker behavior.
- Worker test suite: 7 tests covering Firebase RS256 verification, MIME/magic bytes/size/keys, public/private media access, conversation participation, deletion ownership/traversal, CORS/rate limits/safe errors.

### Staging and production-transfer preparation

- `supabase/config.toml` uses neutral `project_id = "thrifted-local"`. Production ref/Worker host are absent from default config, ordinary scripts, test fixtures, and frontend fallback.
- `scripts/assertStagingTarget.ts` fails closed unless a verified 20-character staging ref is supplied, linked, and matched; it rejects production refs/hosts/buckets/origins and staging Worker placeholders. Staging package scripts are guarded and avoid `--linked`.
- `supabase/staging/bootstrap-admin.sql` is review-only and has not been executed; it removes the fixed production owner UID from staging and inserts a dedicated staging test admin UID supplied via `psql -v staging_admin_uid=...`.
- `supabase/production/listing-transfer/README.md` documents the local-only manifest/SQL/R2 transfer workflow, safety properties, resumability, rollback guards, and future approval requirements. Generated SQL is reviewable and requires explicit `psql -v transfer_authorization=<manifestId>`. All example fixtures use synthetic identifiers. Nothing has been executed against production.

## Validation recorded on 2026-12-27

All evidence is local-only:

| Check | Result |
|---|---|
| `bun run test` | PASS — 149/149 tests. |
| `bun run lint` | PASS — `tsc --noEmit`. |
| `bun run build` | PASS — Vite production build and PWA generation. |
| `cd workers/media && bun run test` | PASS — 7/7 tests. |
| `cd workers/media && bun run typecheck` | PASS — `tsc --noEmit`. |
| `bun run transfer:rehearse:r2` | PASS — metadata/size/MIME/SHA-256, source preservation, resumable no-op, no mismatched overwrite, public GET/HEAD, mismatched-owner rejection (403). |
| Isolated local Supabase stack on alternate ports `55320-55328` | PASS — 21/21 migrations applied from zero; existing local stack on `54321-54327` untouched; isolated stack stopped after validation. |
| pgTAP in isolated stack | PASS — 4 files, 313 assertions. |
| `THRIFTED_TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55322/postgres bun run transfer:rehearse` | PASS — authorization guard, forward guards/counts, resumability, verify/stock-zero anon visibility, RLS for admin/enrolled seller/former seller/customer/impostor, rollback guards, exact SHA-256 restoration. |
| Checkout concurrency on isolated DB | PASS — stock serialization and duplicate idempotency. |
| `STAGING_SUPABASE_REF= bun run supabase:staging:check` | Correctly refused (exit 1). |
| No secrets/backup/env files read or used | Confirmed; no production operation performed. |

## External blockers

1. **Staging:** verified staging Supabase project ref, staging frontend origin/domain, staging Worker secrets, and dedicated staging test admin Firebase UID are unavailable. Do not invent values or link production.
2. **Hosted verification:** real Firebase tokens against hosted Supabase, Firebase provider/domain settings, hosted Supabase third-party Auth config, hosted migration parity, and production R2/Worker state remain unverified.
3. **Production execution authorization:** production listing transfer, migrations, R2 image copy/delete, and deployments are blocked pending explicit human authorization, verified backup/PITR, reviewed production manifest/generated SQL, and destination seller enrollment verification.
4. **Legacy tooling:** `functions/` and `scripts/backfill-firebase-role-claims.ts` remain but must not be deployed/run for the no-role model.

## Next steps in priority order

1. Provision and independently verify a separate staging Supabase project, staging origin, staging R2 buckets/secrets, and dedicated staging admin test UID; then replace staging placeholders and run the guarded staging migration plus real-token RLS/Worker smoke tests.
2. Only after explicit production authorization and verified backup: follow `supabase/production/listing-transfer/README.md` — read-only preflight, review production manifest (never commit it), build/review SQL, copy/verify R2 media while preserving sources, apply forward under authorization, run verify, retain rollback readiness.
3. Verify or supply approved production Firebase/Supabase/Worker environment values through the controlled deployment procedure.
4. Decide ongoing seller/account deletion and R2 cleanup lifecycle.

## Instructions for the next agent

Read `docs/IMPLEMENTATION_STATUS.md`, `docs/STAGING_SETUP.md`, and `supabase/production/listing-transfer/README.md`, then inspect the dirty worktree before editing. Preserve all uncommitted changes. Never read `.env.local`, `env.txt`, secrets, credentials, or production backup/private customer data. Never run production migrations, seller enrollment, listing transfer, image operations, R2 operations, or deployments without explicit authorization. Treat local test results as local-only evidence and update this handoff only with outcomes actually observed.
