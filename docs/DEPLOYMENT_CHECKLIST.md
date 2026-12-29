# THRIFTED Controlled Deployment Checklist

**Environment warning:** The only linked Supabase project, `fatpbzvkmqamfuemrcrc`, is reported by the Supabase CLI as **production**. Older repository text labelled it development, but that label is stale. Do not use `fatpbzvkmqamfuemrcrc` for development testing, schema experiments, migration pushes, listing transfers, R2 operations, or deployments. No separate staging/development Supabase project reference is configured or verified in this repository.

**Scope:** local-only development and a controlled production safety checklist for Firebase `thrifted-173b8`, the CLI-reported production Supabase project `fatpbzvkmqamfuemrcrc`, and the THRIFTED R2 media Worker. Hosted production changes require a separate approved production execution runbook, a verified backup, and explicit human approval. Nothing in this checklist authorizes hosted changes.

## Verified locally

- Application implementation uses Firebase Authentication plus Supabase-backed catalog, profiles, single-seller/admin authorization, COD orders, offers, notifications, messaging, and media metadata.
- `supabase/config.toml` uses the neutral local-only `project_id = "thrifted-local"`; hosted project refs are not stored in default config, ordinary scripts, or frontend fallbacks. The existing gitignored CLI link state under `supabase/.temp/` may still point at production `fatpbzvkmqamfuemrcrc` until a separately approved unlink step; do not run linked/remote commands before then.
- `supabase/migrations/` is the local migration source of truth with 21 migrations through `20261226203000_single_seller_authorization.sql`. Do not infer hosted parity from this list.
- Seller authorization is UID-only through `seller_users` / `is_thrifted_authorized_seller()`; email claims never grant seller access. Administrator access is independently authorized through `admin_users` / `is_thrifted_admin()`.
- Supabase-backed checkout is cash-on-delivery only with `payment_method = 'cash_on_delivery'`, stock serialization, idempotency, and offer validation. No payment gateway is integrated.
- Product images are stored in private Cloudflare R2 and served through `workers/media/`; `VITE_MEDIA_WORKER_URL` is explicit and required for media operations. The frontend has no production Worker fallback.
- Staging safety preparation exists in `scripts/assertStagingTarget.ts`, `workers/media/wrangler.staging.toml`, and `supabase/staging/bootstrap-admin.sql`; it has not been executed. `docs/STAGING_SETUP.md` documents the future sequence.
- Local validation passed on 2026-12-27: app tests 149/149, TypeScript lint, Vite build, Worker tests 7/7, Worker typecheck, isolated 21/21 migrations from zero, pgTAP 4 files / 313 assertions, listing-transfer DB rehearsal, R2/Worker rehearsal, and checkout concurrency. These are local-only checks and do not establish hosted migration history or hosted security.
- Firebase Functions and legacy role-claim tooling remain from the previous design but are not required and must not be deployed or run for the current no-role architecture.

## Required credentials and permissions

Do not paste tokens, service-account JSON, private keys, database passwords, publishable keys, Worker signing secrets, or Firebase ID tokens into chat, tickets, command output, or source control. Authenticate in a private terminal or approved CI environment.

### Firebase project administrator

- A human with authorized Firebase Console access must verify the intended sign-in providers and approved domains.
- This architecture does not require Firebase Functions, Firebase Admin credentials, Identity Platform blocking functions, or Firebase billing upgrades.

### Supabase operator

- Supabase CLI authenticated with a project-scoped account allowed to inspect the approved target project.
- The operator should not need or use the service-role key for normal migration inspection or deployment.
- The project must be confirmed by ref and environment in the dashboard and CLI output before any production operation. Development testing and migration pushes against `fatpbzvkmqamfuemrcrc` are prohibited.
- A separate staging/development project must be created and independently verified before hosted non-production work; no staging ref is currently documented.

### Cloudflare / media Worker operator

- Authorized access to the approved Cloudflare account and separate staging/production R2 buckets.
- Staging must use `workers/media/wrangler.staging.toml` with distinct Worker name (`thrifted-media-staging`) and buckets (`thrifted-media-staging`, `thrifted-media-staging-preview`), staging-only secrets, and no production origins/refs/buckets.
- Production R2 public access (`r2.dev` and custom bucket domains) must remain disabled; media is served through the Worker.

## Dashboard configuration steps

### Firebase Console (`thrifted-173b8`)

1. Open Project settings and confirm the exact project ID is `thrifted-173b8`.
2. In Authentication → Sign-in method, enable only Email/Password and Google. For Google, configure the required support email.
3. In Authentication → Settings → Authorized domains, add only approved domains, including the exact site domain(s) to be tested. Do not add broad or unowned domains.
4. Configure staging frontend origins only after the staging domain is independently verified.
5. No Identity Platform blocking-function upgrade or Blaze billing change is required for this architecture.
6. Record provider/domain configuration in the project handoff without recording credentials.

### Supabase Dashboard (`fatpbzvkmqamfuemrcrc` — production)

1. Confirm the project ref is `fatpbzvkmqamfuemrcrc` and the CLI/dashboard identifies it as **production** before any operation.
2. Do not use this project for development testing, preview environments, schema experiments, or unapproved configuration changes.
3. Any production Authentication, database, listing-transfer, or configuration change requires a separate approved production procedure and backup verification. This checklist does not authorize production dashboard changes.

## Public frontend environment

Set production public values only in the approved production environment. Never use `fatpbzvkmqamfuemrcrc` or its publishable key in local, preview, or development builds. Local development must use local Supabase. Never set Admin SDK credentials, service-account private keys, Supabase secret keys, Worker signing secrets, or service-role keys as `VITE_` variables.

```dotenv
VITE_SUPABASE_URL=<approved environment Supabase URL>
VITE_SUPABASE_PUBLISHABLE_KEY=<approved environment publishable key>
VITE_FIREBASE_API_KEY=<Firebase web API key>
VITE_FIREBASE_AUTH_DOMAIN=<Firebase auth domain>
VITE_FIREBASE_PROJECT_ID=thrifted-173b8
VITE_FIREBASE_STORAGE_BUCKET=<Firebase web storage bucket>
VITE_FIREBASE_MESSAGING_SENDER_ID=<Firebase sender ID>
VITE_FIREBASE_APP_ID=<Firebase web app ID>
VITE_MEDIA_WORKER_URL=<approved environment media Worker URL>
```

Keep values out of shell history where possible. `VITE_MEDIA_WORKER_URL` must be set explicitly; there is no production Worker fallback.

## Legacy Firebase Functions and role backfill

`functions/` and `scripts/backfill-firebase-role-claims.ts` remain in the repository from the previous architecture. They are not required for Firebase tokens to access Supabase as PostgreSQL `anon`. Do not deploy the blocking functions or run either backfill mode for this no-billing setup.

## Supabase environment identity, linking, migrations, and staging guard

`fatpbzvkmqamfuemrcrc` is the CLI-reported **production** project. The former `supabase:link:dev` script has been removed because it pointed at this production ref. Do not link, push migrations, run `db reset`, repair migration history, or change hosted settings on `fatpbzvkmqamfuemrcrc` as development work.

Do not invent or guess a staging reference. Before any hosted non-production workflow:

1. Create a separate staging/development Supabase project outside this repository.
2. Independently verify its ref, organization, environment, and URL.
3. After explicit approval, clear the old local production link with `bunx supabase unlink`, then link the verified staging reference explicitly with `bunx supabase link --project-ref <verified-staging-project-ref>`.
4. Review and, with approval, run `supabase/staging/bootstrap-admin.sql` with a dedicated staging test admin UID so the production owner UID is not present in staging `admin_users`.
5. Fill verified staging values in `workers/media/wrangler.staging.toml` and configure staging-only Worker secrets outside git.
6. Run the strict guard before any remote command:

```bash
STAGING_SUPABASE_REF=<verified-staging-project-ref> bun run supabase:staging:check
STAGING_SUPABASE_REF=<verified-staging-project-ref> bun run supabase:staging:migrations
STAGING_SUPABASE_REF=<verified-staging-project-ref> bun run supabase:staging:dry-run
```

See `docs/STAGING_SETUP.md`, `supabase/staging/README.md`, and `scripts/assertStagingTarget.ts`. The guard refuses production refs/hosts/buckets/origins, placeholder Worker config, and mismatched targets. Until that separate project exists and is verified, use local Supabase only.

## Real Firebase-token and Worker verification plan

Use only local Supabase or a future separately verified staging project with designated non-production test accounts and non-sensitive fixture records. Never run this plan against production `fatpbzvkmqamfuemrcrc`. Never paste or log raw Firebase ID tokens or Worker secrets.

1. Test email/password registration and Google sign-in without deploying Firebase blocking functions.
2. Force-refresh each test user's token with `getIdToken(true)`. In a private local test context, verify exact `iss=https://securetoken.google.com/thrifted-173b8`, `aud=thrifted-173b8`, expected non-empty `sub`, and no required `role` claim. Do not transmit token strings to logs.
3. Through the Firebase-backed Supabase client, verify ordinary authenticated users can read/write only their own profile, COD orders, offers, notifications, favorites/addresses where applicable, and messaging participation records.
4. Verify seller-management writes require an active `seller_users` row matching the test seller UID; verify a non-enrolled customer and an email-claim-only impostor are denied. Verify admin access requires `admin_users` and is independent of seller status.
5. Verify public listing/category/seller visibility remains limited to intended published/active records; stock-zero listings are hidden from public storefront reads while preserved for owners/admin.
6. Verify unauthenticated requests cannot access private tables or private/draft media objects.
7. Verify the media Worker rejects wrong MIME/magic bytes, oversized uploads, malformed/traversal keys, mismatched owner metadata, cross-conversation signing, and non-owner deletes; verify public listing/avatar GET/HEAD and signed private chat attachment retrieval. Never use production R2 buckets for tests.
8. Confirm sign-out removes Firebase `currentUser`; subsequent Supabase requests must not carry a user token and private access must be denied.
9. Record HTTP status/result and test account labels only; never record tokens, passwords, private profile data, or secret keys.

## Production listing-transfer preparation (local only; execution blocked)

`supabase/production/listing-transfer/README.md` defines the future, explicitly approved single-seller transfer procedure. Before any production action:

1. Confirm production target identity, explicit authorization, and a verified backup/PITR checkpoint.
2. Generate and review `preflight.sql` offline; capture immutable listing/image SHA-256 evidence and immutable history count/hash snapshots into the approved production manifest. Keep `manifest.production.json` and `out/` local/gitignored.
3. Build and review `preflight.sql`, `forward.sql`, `rollback.sql`, and `verify.sql` with `bun run transfer:build --manifest <path> --out <dir>`; record their SHA-256 values in the operation record.
4. Verify destination profile, seller profile, and sole active `seller_users` enrollment requirements.
5. Run the R2 copy/verify procedure with source preservation, metadata/MIME/size/SHA-256 verification, resumability, and no mismatched destination overwrites.
6. Apply forward SQL with explicit `psql -v transfer_authorization=<manifestId>` only after approval; run `verify.sql` including anon stock-zero visibility; retain `rollback.sql` readiness. Rollback restores DB ownership/paths and does not delete R2 objects.
7. Never commit production manifests, generated SQL output, credentials, or private customer data.

Local rehearsals (isolated local stack only):

```bash
bun run transfer:rehearse:r2
THRIFTED_TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55322/postgres \
  bun run transfer:rehearse
```

## Rollback and incident response

- Supabase: migration pushes are forward-only operationally. Do not reset hosted databases, drop data, edit migration history, or repair migration metadata as an ad hoc rollback. For the listing transfer, use the reviewed generated `rollback.sql` only under the approved procedure; any correction requires separate authorization.
- Media: the transfer procedure preserves source R2 objects and does not delete destination copies during DB rollback. Do not perform ad hoc bulk R2 deletion; use an approved cleanup plan.
- Stop and escalate if target project identity, Worker environment, or migration history is uncertain. `fatpbzvkmqamfuemrcrc` is production; never run development steps against it.

## Troubleshooting

| Symptom | Safe response |
|---|---|
| Staging guard refuses | Expected until a verified staging ref is linked and staging placeholders are replaced. Do not bypass the guard or use production values. |
| Firebase CLI absent | Use `bunx firebase-tools`; do not commit a CLI auth file. |
| Firebase project missing from `projects:list` | Stop; confirm the correct account and request staging-project access from its owner after a separate staging project exists. |
| Permission denied during deploy | Record the permission name, ask the IAM admin for the minimal role, and retry only after grant. Do not use Owner as a shortcut. |
| Supabase project listing fails | Authenticate with `bunx supabase login` in a private terminal and request project membership if needed. |
| Supabase remote history differs | Stop. Do not use `--include-all`, migration repair, reset, or direct SQL changes until history is reconciled by an approved plan. |
| RLS denies legitimate request | Check real token `sub`, issuer, audience, `seller_users`/`admin_users` state, and remote Firebase third-party integration. Do not loosen RLS as a workaround. |
| Media client reports missing Worker URL | Set `VITE_MEDIA_WORKER_URL` explicitly for the approved environment; do not restore a production fallback. |

## Official references

- [Firebase blocking functions](https://firebase.google.com/docs/auth/extend-with-blocking-functions)
- [Cloud Functions deployment and Blaze requirement](https://firebase.google.com/docs/functions/get-started)
- [Firebase Functions management](https://firebase.google.com/docs/functions/manage-functions)
- [Supabase Firebase Auth integration](https://supabase.com/docs/guides/auth/third-party/firebase-auth)
- [Supabase database migrations](https://supabase.com/docs/guides/deployment/database-migrations)
