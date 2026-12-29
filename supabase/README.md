# Supabase environment and local development

> **Production environment warning:** The only linked Supabase project,
> `fatpbzvkmqamfuemrcrc`, is reported by the Supabase CLI as **production**.
> Older documentation labelled it development, but that label is stale. Do not
> use `fatpbzvkmqamfuemrcrc` for development testing, schema experiments, or
> migration pushes. A separate staging/development project must be created and
> independently verified before hosted non-production work begins.

## Current implementation

The marketplace frontend is connected to Supabase whenever the public Supabase
environment values are configured (`src/lib/supabase/client.ts`,
`src/context/MarketplaceContext.tsx`). Supabase-backed flows include:

- Public storefront catalog, listing detail, search/filtering, and seller
  profile data.
- Firebase-authenticated profiles and personal profile edits.
- Single-seller inventory management (`seller_users` authorization plus
  independent `admin_users` administrator authorization).
- Cash-on-delivery (COD) checkout with stock-safe, idempotent order placement.
- Seller order fulfillment and customer order history/status.
- Offers/bargaining, notifications, and realtime marketplace updates.
- Customer-to-seller marketplace conversations and messages.
- Admin inventory and product-image management.

Product images are stored in private Cloudflare R2 and served through the media
Worker (`workers/media/`), not through Supabase Storage. The historical private
`product-images` Supabase Storage bucket and its hardening policies remain in
the migration history for compatibility.

When Supabase environment values are absent, the app can still run in an
explicitly labelled local/demo mode. That fallback is not production behavior.
There is no payment gateway integration; production orders use cash on
delivery only.

## Configuration and safety

- `supabase/config.toml` uses the neutral local-only
  `project_id = "thrifted-local"`. A hosted project ref is never stored in the
  default config or ordinary scripts.
- The existing local CLI link state under gitignored `supabase/.temp/` may still
  point at production `fatpbzvkmqamfuemrcrc` until a separately approved
  `bunx supabase unlink` step. Do not run linked or remote commands before then.
- No separate staging or development Supabase project reference is documented
  or verified in this repository. Do not invent one.
- Use local Supabase for development. Copy `.env.example` to `.env.local` only
  for local or separately approved non-production configuration. Never put a
  secret or service-role key in a `VITE_` variable.
- `VITE_MEDIA_WORKER_URL` must be set explicitly for the target environment.
  The frontend has no production Worker fallback.
- Production environment values must stay in the approved production
  environment and must not be copied into preview or development builds.
- `.env.local` is ignored by Git. Do not commit credentials.

## Migrations and tests

`supabase/migrations/` is the local migration source of truth. It contains 21
migrations through `20261226203000_single_seller_authorization.sql`, including:

- Firebase identity/profile foundation and RLS hardening.
- Admin authorization and inventory support.
- Customer conversations and marketplace messaging.
- COD orders, fulfillment, and checkout idempotency.
- Offers and notifications.
- Realtime publication.
- R2 listing-image metadata RLS.
- Single-seller `seller_users` authorization with UID-only JWT checks.

`supabase/tests/database/` contains pgTAP suites covering RLS, R2 image
metadata policies, messaging RLS, and single-seller/admin authorization.

## Local Supabase

Install Docker and Bun, then run:

```sh
bun install --frozen-lockfile
bun run supabase:start
bun run supabase:status
bun run supabase:migrations
bun run supabase:db-test
```

`bun run supabase:db-test` runs the pgTAP database suites and then the checkout
concurrency script against the local database.

Generate TypeScript types from the local database after starting it:

```sh
bun run supabase:types > src/types/database.types.ts
```

Stop the local stack with `bun run supabase:stop`.

### Isolated local validation on alternate ports

If an existing local Supabase stack already occupies ports `54321-54327`,
validate in a separate temporary workdir with alternate ports (for example
`55320-55328`) rather than stopping the existing stack. Apply all migrations
from zero in that workdir, run `supabase test db --workdir <temp-workdir>`, and
point `THRIFTED_TEST_DATABASE_URL` at the isolated database for the checkout
concurrency and listing-transfer rehearsals. Never use `--linked` or `--remote`
for local validation.

## Production listing-transfer preparation (local only)

`supabase/production/listing-transfer/` contains local-only preparation for a
future, explicitly approved single-seller listing transfer. See its `README.md`
for the manifest schema, generated `preflight.sql`/`forward.sql`/`rollback.sql`/
`verify.sql` safety properties, R2 media copy/verification rules, and local
rehearsal commands:

```sh
bun run transfer:rehearse:r2
THRIFTED_TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55322/postgres \
  bun run transfer:rehearse
```

The example manifest and fixtures are synthetic. Nothing in this preparation has
been run against production; production execution remains blocked until
explicit authorization, backup verification, and a reviewed production manifest
exist.

## Hosted environments and migration safety

The previous `supabase:link:dev` script has been removed because it pointed at
`fatpbzvkmqamfuemrcrc`, which the CLI reports as production. Do not run
`supabase link`, `supabase db push`, or other mutating commands against that
project for development work.

To establish a non-production hosted environment later:

1. Create a separate staging/development Supabase project outside this
   repository and independently verify its project reference and environment in
   the Supabase dashboard and CLI.
2. After explicit approval, clear the old production link with
   `bunx supabase unlink`, then link the verified staging reference explicitly
   with `bunx supabase link --project-ref <verified-staging-project-ref>`.
3. Review and, with approval, run `supabase/staging/bootstrap-admin.sql` with a
   dedicated staging test admin UID so the production owner UID is not used in
   staging.
4. Run the strict target guard before any staging command:
   `STAGING_SUPABASE_REF=<verified-staging-ref> bun run supabase:staging:check`.
5. Replace staging Worker placeholders in `workers/media/wrangler.staging.toml`
   only with verified staging values and configure staging-only secrets.

See `docs/STAGING_SETUP.md` and `scripts/assertStagingTarget.ts`. The guard
refuses placeholder, mismatched, or production values. Until a separate staging
project is created and verified, use local Supabase for development.

## Production separation

`fatpbzvkmqamfuemrcrc` is the production project. Production migrations,
listing-transfer execution, R2 operations, and configuration changes require a
separately approved production execution runbook, a verified backup, and
explicit human approval. This repository does not authorize or run hosted
production operations automatically. Never use production Supabase URLs, keys,
project state, R2 buckets, or Worker secrets for development testing.

## Firebase authentication and legacy role claims

Firebase Authentication is the only application identity provider. Firebase ID
tokens use PostgreSQL `anon` with restrictive Firebase issuer/audience/subject
checks; no `role: "authenticated"` custom claim is required. Seller management
requires an active `public.seller_users` row matching the verified JWT `sub`;
email claims never grant seller access. Administrator access is checked
independently through `public.admin_users` / `public.is_thrifted_admin()`.

Blocking-function and claim-backfill source remains in `functions/` and
`scripts/backfill-firebase-role-claims.ts` from the earlier architecture. Do not
deploy or run them for the current no-role design.
