# THRIFTED Implementation Status

**Status checked:** 2026-12-05
**Branch:** `firebase-auth-foundation`  
**Git state:** pending, uncommitted changes; see the exact inventory in [Agent handoff](AGENT_HANDOFF.md).

## Implemented

- Firebase client and auth context support email/password registration and login, Google popup sign-in, Firebase auth-state observation, sign-out, and sending email-verification messages at email registration.
- Supabase client configuration validates required public environment values and passes the current Firebase ID token through the supported `accessToken` callback. It does not create a Supabase Auth session.
- One canonical local migration defines eight marketplace foundation tables (`profiles`, `seller_profiles`, `categories`, `listings`, `listing_images`, `favorites`, `addresses`, `notification_preferences`), Firebase UID text ownership, UUID entity keys, Ghana/GHS/ integer-pesewa constraints, indexes, triggers, grants, RLS, and a private `product-images` bucket.
- Firebase third-party configuration targets development project `fatpbzvkmqamfuemrcrc` and Firebase project `thrifted-173b8`.
- Auth UI and account header/profile controls use Firebase Auth. The existing marketplace context and its business rules remain in place.
- Environment placeholders, CLI scripts, local migration/RLS documentation, and a generated TypeScript database schema are present.
- Current local database reset and RLS/Storage policy tests pass (details below).
- Storage UPDATE policies now require Firebase ownership and a listing owned by the caller; local pgTAP coverage includes valid-own, cross-owner, nonexistent-listing, and path-manipulation cases.
- Protected Firebase Auth blocking-function source and a guarded existing-user claim-backfill script are implemented. Registration, email/password sign-in, and Google sign-in force-refresh the Firebase ID token after authentication.
- Security audit remediation adds strict Storage path/owner checks, Firebase issuer checks for private object reads, and matching listing-image metadata path checks.
- Forward migration `20261204040000_firebase_anon_rls.sql` supports Firebase ID tokens without a custom `role` claim by granting narrowly scoped access to PostgreSQL `anon` and requiring non-empty `sub` plus the exact Firebase issuer and audience in private-data policies.
- Local pgTAP coverage now exercises anonymous visitors separately from Firebase claim fixtures running as `anon`, including valid owner access, cross-user denials, invalid issuer/audience, and missing/empty subject.
- Authenticated Firebase users now get an idempotently created/retrieved Supabase profile. Email/avatar metadata is synchronized from Firebase, while the user's name, phone, and default location remain unchanged on later logins and can be edited in the profile page.
- Profile writes use the current Firebase UID, restricted column grants, and RLS. Profile email is read-only in the UI and constrained to the Firebase JWT email.

## Not implemented or not connected

- **Legacy Firebase role-claim tooling:** Auth blocking-function source and a guarded backfill remain from the previous design, but neither is needed for the no-role architecture; neither has been deployed or run.
- **Email verification enforcement:** registration sends a verification email, but login/access is not gated on `emailVerified`; no resend/verification workflow is present.
- **Remaining Supabase marketplace data access:** listings, favorites, and addresses are not yet connected to marketplace pages or context.
- **Still local/demo:** catalog/listings and seller data; product creation/edit/availability; cart; wishlist; recently viewed and searches; orders and checkout; offers/negotiations; messages; reviews; reports; seller shop/bio fields; saved addresses; notification preferences. Product image handling remains local/base64/localStorage and does not upload to Storage. Payment is not integrated.
- Firebase and hosted Supabase project settings have not been independently checked in this session. Production Supabase is not configured.

## Migration and deployment status

- The working tree contains a canonical foundation migration plus four forward migrations:
  - `supabase/migrations/20261204010000_firebase_marketplace_foundation.sql`
  - `supabase/migrations/20261204020000_storage_update_listing_ownership.sql`
- `supabase/migrations/20261204030000_firebase_storage_hardening.sql`
- `supabase/migrations/20261204040000_firebase_anon_rls.sql`
- `supabase/migrations/20261204050000_authenticated_profiles.sql`
- Prior work consolidated `20261202162000_initial_marketplace.sql` and `20261202162100_marketplace_constraint_fixes.sql` into the canonical migration after the history was understood to be undeployed. In the current checkout, `HEAD` has no tracked Supabase migration files; these migrations are untracked.
- `bunx supabase db reset` succeeded against the local stack and applied all five migrations from zero. The 50-assertion local RLS/Storage suite passed, including profile metadata and ownership checks.
- No hosted Supabase migration was applied during recorded work. Current read-only access check found no `$HOME/.supabase/access-token`; hosted migration state could not be verified in this deployment-preparation session.
- Prior session records state the frontend was deployed to Vercel at `https://thift-v2.vercel.app`, with public access enabled after user approval. No deployment was performed during this handover. Prior records state that Vercel has no Firebase/Supabase environment values, so hosted authentication is not configured.

## Security and unresolved decisions

- Custom role assignment is no longer required for Supabase access. Local tests use fixture JWT claims; they do not prove a real Firebase-issued token works against the hosted project.
- The Storage UPDATE policy now verifies bucket, UID path ownership, Firebase issuer/audience, and listing ownership in both `USING` and `WITH CHECK`; no role claim is required.
- Seller-account deletion is constrained by `listings.seller_id ... ON DELETE RESTRICT`; deleting a seller/profile with listings is blocked. Decide whether to retain, transfer, archive, or explicitly remove listings before implementing account deletion.
- Removing a listing/database row does not automatically remove Storage objects. A safe cleanup process must use the Supabase Storage API.
- Public seller profiles and published/in-stock listing images are intentional public data. Keep personal profiles, addresses, and settings private.
- Firebase verification, authorized domains, Google/email provider enablement, third-party Auth configuration on hosted Supabase, and Vercel environment configuration remain manual/unverified.

## Environment variables

Use names and placeholder values only; never commit populated `.env.local` files:

```dotenv
VITE_SUPABASE_URL="<development Supabase URL>"
VITE_SUPABASE_PUBLISHABLE_KEY="<development publishable key>"
VITE_FIREBASE_API_KEY="<Firebase web API key>"
VITE_FIREBASE_AUTH_DOMAIN="<Firebase auth domain>"
VITE_FIREBASE_PROJECT_ID="<Firebase project ID>"
VITE_FIREBASE_STORAGE_BUCKET="<Firebase storage bucket>"
VITE_FIREBASE_MESSAGING_SENDER_ID="<Firebase sender ID>"
VITE_FIREBASE_APP_ID="<Firebase web app ID>"
```

Only `.env.example` was present at the project root when checked; no `.env.local` was present. Never add Admin SDK credentials or a Supabase secret/service-role key to these variables.

## Validation recorded on 2026-12-05

| Command/check | Result |
|---|---|
| `bun run test` | Passed: 24 tests, including profile synchronization and error cases. |
| `bun run lint` | Passed: `tsc --noEmit`, exit 0. |
| `bun run build` | Passed: Vite production build completed. Main chunk is 1,137.53 kB, above the 500 kB advisory threshold. |
| `bunx supabase db reset` | Passed against local Supabase; recreated database and applied all five migrations from zero. |
| `bun run supabase:db-test` | Passed: 50 pgTAP assertions, including profile column privileges and ownership. |
| `bun run supabase:types` | Regenerated local types after adding profile email/avatar fields; CLI emitted its generic unformatted-types notice. |

These are local checks only. They do not verify hosted Firebase/Supabase configuration, real Firebase token handling, or production RLS. Profile integration is not deployed to hosted Supabase.

## Priority next steps

1. Verify Firebase email/password and Google providers and authorized domains; configure public web values in the correct Vercel environment.
2. Verify Firebase third-party authentication on hosted **development** Supabase and test a real Firebase token against private-owner, cross-user, and public-read cases. Apply the new migration only after human review and explicit approval. Do not touch production.
3. Keep the legacy Firebase blocking functions and role-claim backfill undeployed and unused for the no-role architecture.
4. Decide seller account/listing deletion and Storage cleanup behavior.
5. Design and test one marketplace data adapter at a time; migrate away from local/demo behavior only after backend schema, policy, and UX are ready.
