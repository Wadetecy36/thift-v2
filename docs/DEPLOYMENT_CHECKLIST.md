# THRIFTED Controlled Development Deployment Checklist

**Scope:** no-billing Firebase Auth + Supabase development integration for Firebase `thrifted-173b8` and Supabase `fatpbzvkmqamfuemrcrc` only. No hosted changes have been performed. Human approval is required before any hosted migration push or environment change. Never use a production project.

## Verified locally

- Firebase Functions source is in `functions/src/`; `firebase.json` selects the `thrifted-auth` codebase and `.firebaserc` defaults to `thrifted-173b8`.
- Functions target Node.js 22 and build with `cd functions && bun run build`.
- Auth blocking functions and role-claim backfill remain from the previous design, but are not required and must not be deployed or run for this no-role architecture.
- Supabase local config names `fatpbzvkmqamfuemrcrc` and Firebase project `thrifted-173b8`.
- Local migration files, in timestamp order:
  1. `20261204010000_firebase_marketplace_foundation.sql`
  2. `20261204020000_storage_update_listing_ownership.sql`
  3. `20261204030000_firebase_storage_hardening.sql`
  4. `20261204040000_firebase_anon_rls.sql`
  5. `20261204050000_authenticated_profiles.sql`
- Local reset and 50 pgTAP assertions have passed. This does not establish hosted migration history or hosted security.
- Firebase CLI is not installed (`command -v firebase` failed). Supabase CLI is available through the project-local `bunx` runner, but hosted project listing failed and `$HOME/.supabase/access-token` is absent. Firebase credentials, Supabase membership, IAM permissions, provider configuration, billing plan, and hosted migration state are **not verified**.

## Required credentials and permissions

Do not paste tokens, service-account JSON, private keys, database passwords, publishable keys, or Firebase ID tokens into chat, tickets, command output, or source control. Authenticate in a private terminal or approved CI environment.

### Firebase project administrator

- A human with authorized Firebase Console access must verify the intended sign-in providers and approved development domains.
- This architecture does not require Firebase Functions, Firebase Admin credentials, Identity Platform blocking functions, or Firebase billing upgrades.

### Supabase operator

- Supabase CLI authenticated with a project-scoped account allowed to inspect and migrate `fatpbzvkmqamfuemrcrc`.
- The operator should not need or use the service-role key for normal migration deployment.
- The project must be confirmed by ref in the dashboard and CLI output before any push.

## Dashboard configuration steps

### Firebase Console (`thrifted-173b8`)

1. Open Project settings and confirm the exact project ID is `thrifted-173b8`.
2. In Authentication → Sign-in method, enable only Email/Password and Google. For Google, configure the required support email.
3. In Authentication → Settings → Authorized domains, add only approved development domains, including the exact Vercel preview/custom domain to be tested. Do not add broad or unowned domains.
4. No Identity Platform blocking-function upgrade or Blaze billing change is required for this architecture.
5. Record provider/domain configuration in the project handoff without recording credentials.

### Supabase Dashboard (`fatpbzvkmqamfuemrcrc`)

1. Confirm the project ref and development environment in Project settings.
2. Authentication → Third-party Auth: add/enable Firebase and set Firebase project ID to `thrifted-173b8`.
3. Do not configure production or a second auth provider for application sign-in.
4. Confirm the project's database and Storage are the intended development resources before considering a migration push.

## Public frontend environment

Set these values only in the local ignored `.env.local` or the intended Vercel **Preview/Development** environment. The values are public client configuration, but still must be restricted to the correct environment. Never set Admin SDK credentials, service-account private keys, Supabase secret keys, or service-role keys as `VITE_` variables.

```dotenv
VITE_SUPABASE_URL=https://fatpbzvkmqamfuemrcrc.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<development publishable key>
VITE_FIREBASE_API_KEY=<Firebase web API key>
VITE_FIREBASE_AUTH_DOMAIN=<Firebase auth domain>
VITE_FIREBASE_PROJECT_ID=thrifted-173b8
VITE_FIREBASE_STORAGE_BUCKET=<Firebase web storage bucket>
VITE_FIREBASE_MESSAGING_SENDER_ID=<Firebase sender ID>
VITE_FIREBASE_APP_ID=<Firebase web app ID>
```

Keep values out of shell history where possible. Do not deploy the frontend as part of this backend preparation.

## Legacy Firebase Functions and role backfill

`functions/` and `scripts/backfill-firebase-role-claims.ts` remain in the repository from the previous architecture. They are not required for Firebase tokens to access Supabase as PostgreSQL `anon`. Do not deploy the blocking functions or run either backfill mode for this no-billing setup.

## Supabase development linking and migrations

The project can prepare its CLI authentication and inspect migration state without changing the database. Authenticate privately; never put the Supabase access token in chat or source.

```bash
bunx supabase login
bunx supabase projects list
bunx supabase link --project-ref fatpbzvkmqamfuemrcrc
bunx supabase migration list --remote
```

Verify the linked ref is exactly `fatpbzvkmqamfuemrcrc`. Review the remote migration history against all five local migration filenames above. The previous handoff did not verify hosted history; do not assume it is empty or matches local.

Preview first; this is non-mutating:

```bash
bunx supabase db push --dry-run --remote
```

Review the preview and migration history. Stop if remote history differs, the CLI proposes unexpected migrations, the ref is not the development ref, or it requests `--include-all`/migration repair. Do not use `supabase db reset`, `migration repair`, `--include-all`, or a direct SQL-editor apply to reconcile hosted state without a separately reviewed plan.

**Only after explicit human approval for the hosted development change**, apply:

```bash
bunx supabase db push --remote
```

Do not add `--yes`; retain the CLI confirmation and verify the target ref in output. Never apply to production.

## Real Firebase-token authorization test plan

Use only designated development test accounts and non-sensitive fixture records. Never paste or log raw Firebase ID tokens.

1. Test email/password registration and Google sign-in without deploying Firebase blocking functions.
2. Force-refresh each test user's token with `getIdToken(true)`. In a private local test context, verify exact `iss=https://securetoken.google.com/thrifted-173b8`, `aud=thrifted-173b8`, expected non-empty `sub`, and no required `role` claim. Do not transmit token strings to logs.
3. Through the Firebase-backed Supabase client, verify the user can read/write only their own profile, address, favorite, seller profile, listing, and listing image records within the intended policies.
4. Verify a second Firebase test user cannot read or modify the first user's private rows or listing/image objects. Verify public listing/category/seller visibility remains limited to intended published/active records.
5. Verify unauthenticated requests cannot access private tables or private/draft image objects.
6. Verify Storage rejects wrong UID, wrong listing owner, mismatched `owner_id`, malformed/traversal paths, and unauthorized overwrite/move/delete attempts. Verify public reads work only for published, available listing images.
7. Use local pgTAP for unauthenticated access, valid Firebase claims without `role`, missing/empty `sub`, wrong issuer/audience, and cross-owner cases. For hosted negative checks, use an unauthenticated request or a separately authorized test Firebase project/token; do not edit/sign counterfeit JWTs and do not weaken RLS.
8. Confirm sign-out removes Firebase `currentUser`; subsequent Supabase requests must not carry a user token and private access must be denied.
9. Record HTTP status/result and test account labels only; never record tokens, passwords, private profile data, or secret keys.

## Rollback and incident response

- Supabase: migration pushes are forward-only operationally. Prefer a reviewed forward migration to correct a policy. Do not reset hosted databases, drop data, edit migration history, or repair migration metadata as an ad hoc rollback.
- Stop and escalate if target project identity or migration history is uncertain.

## Troubleshooting

| Symptom | Safe response |
|---|---|
| Firebase CLI absent | Use `bunx firebase-tools`; do not commit a CLI auth file. |
| Firebase project missing from `projects:list` | Stop; confirm the correct account and request development-project access from its owner. |
| Permission denied during deploy | Record the permission name, ask the IAM admin for the minimal role, and retry only after grant. Do not use Owner as a shortcut. |
| Supabase project listing fails | Authenticate with `bunx supabase login` in a private terminal and request project membership if needed. |
| Supabase remote history differs | Stop. Do not use `--include-all`, migration repair, reset, or direct SQL changes until history is reconciled by an approved plan. |
| RLS denies legitimate request | Check real token `sub`, issuer, audience, and remote Firebase third-party integration. Do not loosen RLS as a workaround. |

## Official references

- [Firebase blocking functions](https://firebase.google.com/docs/auth/extend-with-blocking-functions)
- [Cloud Functions deployment and Blaze requirement](https://firebase.google.com/docs/functions/get-started)
- [Firebase Functions management](https://firebase.google.com/docs/functions/manage-functions)
- [Supabase Firebase Auth integration](https://supabase.com/docs/guides/auth/third-party/firebase-auth)
- [Supabase database migrations](https://supabase.com/docs/guides/deployment/database-migrations)
