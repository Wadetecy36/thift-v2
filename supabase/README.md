# Supabase development foundation

The Supabase client is intentionally not connected to the marketplace UI yet.
The existing local demo remains the app's active data source until backend
flows are implemented and reviewed.

## Configuration and safety

- `supabase/config.toml` identifies the **development** project only:
  `fatpbzvkmqamfuemrcrc`.
- No production project has been configured or created.
- Copy `.env.example` to `.env.local`, then fill in the development project's
  publishable key from Supabase Project Settings → API. Never put a secret or
  service-role key in a `VITE_` variable.
- `.env.local` is ignored by Git. Do not commit credentials.

## Local Supabase

Install Docker and Bun, then run:

```sh
bun install --frozen-lockfile
bun run supabase:start
bun run supabase:status
bun run supabase:migrations
```

The initial migration creates the eight foundation tables, RLS policies, and
a private `product-images` bucket. `supabase/tests/database/rls.test.sql`
contains database-level policy tests.

Generate TypeScript types from the local database after starting it:

```sh
bun run supabase:types > src/types/database.types.ts
```

Stop the local stack with `bun run supabase:stop`.

## Linking and applying development migrations

Authenticate the CLI, then link only the development project:

```sh
bun run supabase:link:dev
bunx supabase migration list --linked
bunx supabase db push --dry-run
```

Review the migration plan and the hosted project's state before applying. A
human must explicitly run `bunx supabase db push` to apply migrations to
development. This repository does not run hosted migrations automatically.

## Production separation

Production must use a separately created project and separately managed
environment values. Do not use the development project reference or its
publishable key in production builds. After a production project exists, link
it explicitly with `bunx supabase link --project-ref <production-project-ref>`,
review `bunx supabase migration list --linked` and `bunx supabase db push
--dry-run`, and require a production backup and human approval before manually
applying any migration. No production project reference is currently known.

## Image storage

The `product-images` bucket is private, with a 5 MiB limit and JPEG, PNG, and
WebP MIME allow-list. Object names must follow
`<firebase-uid>/<listing-uuid>/<image-uuid>.webp`. Insert, update and delete
policies check the Firebase `sub`, listing ownership, and the correct Firebase
issuer/audience/role claims. Only images belonging to published, in-stock
listings are publicly readable; owners can read their own draft listing images.

The app's current base64/localStorage image flow is not connected to this
bucket. A later integration must upload through the authenticated Supabase
Storage API and store only object paths in `listing_images`.

## Firebase role claim setup

Firebase ID tokens need a `role: "authenticated"` custom claim before Supabase
can assign the PostgreSQL `authenticated` role. Source implementations are in
`functions/src/index.ts` and `scripts/backfill-firebase-role-claims.ts`; they
have not been deployed and no service-account credentials are stored here.

Required follow-up implementation:

1. Deploy `beforeThriftedUserCreated` and `beforeThriftedUserSignedIn` with authorized Firebase project credentials.
2. Run `FIREBASE_PROJECT_ID=thrifted-173b8 bun run firebase:claims-backfill` only from a protected environment. For each existing user, it reads existing custom claims, merges
   `role: "authenticated"`, call `setCustomUserClaims`, and require a token
   refresh by the client.
3. On new email/password or Google registrations, assign the claim in an
   `onCreate` Authentication Cloud Function. Preserve other custom claims by
   merging the existing claims object before `setCustomUserClaims`.
4. After registration or claim changes, call `getIdToken(true)` in the web or
   Android client before the first Supabase request.
5. Backfill existing users before enabling Firebase-authenticated UI flows.
   Test one email/password user, one Google user, a missing-claim user, and an
   unrelated Firebase project issuer.
