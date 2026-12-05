# THRIFTED Agent Handoff

**Prepared:** 2026-12-05  
**Repository:** `/home/brkn/Projects/thift-v2` (`Wadetecy36/thift-v2`)  
**Current branch:** `firebase-auth-foundation`  
**Last commit:** `d7f2ea0 Avoid obsolete Android SDK tools package`

## Current worktree

The worktree is **not clean**. Existing implementation work is not committed. Do not reset, checkout, clean, or overwrite it. There are no current Git deletion or rename records.

### Modified tracked files

- `.env.example`
- `.gitignore`
- `bun.lock`
- `package.json`
- `src/App.tsx`
- `src/components/Header.tsx`
- `src/context/MarketplaceContext.tsx`
- `src/pages/AuthPages.tsx`
- `src/pages/ProfilePage.tsx`

### Added/untracked implementation files

- `src/context/FirebaseAuthContext.tsx`
- `src/lib/firebase/client.ts`
- `src/lib/supabase/client.ts`
- `src/types/database.types.ts`
- `supabase/.branches/_current_branch` — local Supabase CLI state; its contents currently say `main`, not a Git branch indicator.
- `supabase/README.md`
- `supabase/config.toml`
- `supabase/migrations/20261204010000_firebase_marketplace_foundation.sql`
- `supabase/migrations/20261204020000_storage_update_listing_ownership.sql`
- `supabase/tests/database/rls.test.sql`
- `tests/supabase-config.test.ts`
- `tests/firebase-role-claims.test.ts`
- `functions/src/index.ts`
- `functions/src/customClaims.ts`
- `scripts/backfill-firebase-role-claims.ts`
- `firebase.json`
- `.firebaserc`

### Added for this handover

- `AGENTS.md`
- `docs/IMPLEMENTATION_STATUS.md`
- `docs/AGENT_HANDOFF.md`

No files were deleted or renamed in the current Git status. Previous migration paths `20261202162000_initial_marketplace.sql` and `20261202162100_marketplace_constraint_fixes.sql` are absent from the current tree. Earlier work consolidated them into the canonical migration because they were understood not to have been deployed. Since current `HEAD` contains no tracked `supabase/` migration history and the current foundation is untracked, those older paths do not appear as Git deletion records.

The Android source/build workflow was not changed in this implementation. The build-generated `dist/` output and `.vercel/` are ignored.

## Architecture and what is actually implemented

### No-role Firebase-to-Supabase update (2026-12-04)

- Added forward migration `20261204040000_firebase_anon_rls.sql`; prior migration files remain unchanged.
- Firebase ID tokens without a custom role claim operate as PostgreSQL `anon`. The migration adds narrowly scoped `anon` grants and requires non-empty `sub` plus exact issuer/audience for private owner policies and Storage owner operations.
- Public reads remain available for categories, public seller profiles, published/in-stock listings, and their images. Unauthenticated visitors remain unable to read private profiles, addresses, favorites, and notification preferences.
- The Supabase client already forwards the Firebase ID token through `accessToken`, so no client change was necessary.
- Local reset applied all four migrations at the time of this update. The pgTAP suite passed 44 assertions, with `anon` fixtures both without claims and with valid/invalid Firebase claims. Hosted Firebase/Supabase behavior and real-token tests remain unverified.
- Do not deploy Firebase Functions, run the role-claim backfill, or apply hosted migrations for this change. No hosted settings or migrations were changed.
- Added `20261204050000_authenticated_profiles.sql` and connected Firebase-authenticated profile synchronization and personal-profile edits to the existing Supabase client. Email/avatar come from Firebase; subsequent sync preserves user-editable name, phone, and location. Profile metadata grants and RLS are constrained.
- Profile UI shows auth/profile loading and retryable errors; Firebase email is read-only. Seller shop/bio and saved-address workflows remain local. Validation passed: 24 app tests, TypeScript, build, local reset, and 50 pgTAP assertions. No hosted migration was applied.

### Firebase Authentication

- One Firebase app/Auth client is in `src/lib/firebase/client.ts`; React state and operations are in `src/context/FirebaseAuthContext.tsx`.
- Implemented operations: email/password registration and login, Google popup sign-in, auth-state subscription, sign-out, and sending email verification on email/password registration.
- The auth page and header/profile sign-out use Firebase Auth. No phone auth/OTP or Supabase Auth login flow was found.
- Registration currently does not enforce verified email or persist entered phone/location/shop details to the backend.
- Firebase web configuration is missing locally and was not present in Vercel in the last recorded deployment check. Auth runtime therefore remains blocked until valid public Firebase config is supplied.

### Legacy custom-role tooling — **not required by current policy model**

- Migration `20261204040000_firebase_anon_rls.sql` allows Firebase ID tokens without a role claim to use narrowly granted PostgreSQL `anon` operations; every private access path checks Firebase `sub`, issuer, audience, and record ownership.
- `functions/src/index.ts` and `scripts/backfill-firebase-role-claims.ts` remain as source from the earlier design but are not needed, deployed, or executed for this architecture.
- Registration and sign-in token refresh behavior remains in the frontend and does not depend on custom role provisioning.

### Supabase foundation

- `supabase/config.toml` identifies development ref `fatpbzvkmqamfuemrcrc` and Firebase third-party project `thrifted-173b8`.
- The single typed Supabase client in `src/lib/supabase/client.ts` validates URL/key values and uses Firebase `currentUser.getIdToken(false)` with Supabase's `accessToken` callback. It does not create a Supabase Auth session.
- `src/lib/supabase/profile.ts` uses the existing Supabase client for authenticated profile operations. No other marketplace page/context uses Supabase yet.
- The canonical migration provides eight tables: profiles, seller profiles, categories, listings, listing images, favorites, addresses, and notification preferences. Firebase identities use `TEXT`; independent records retain UUID IDs. Currency is integer pesewas in GHS.
- RLS uses Firebase JWT `sub` for ownership and checks the expected Firebase issuer/audience without requiring a role claim. Public access is limited to intended public listing/category/seller/image data; private account/address data is not public.
- Storage bucket `product-images` is configured private with a 5 MiB limit and JPEG/PNG/WebP MIME allow-list. Intended object name: `<firebase-uid>/<listing-uuid>/<image-uuid>.webp`.
- There is no Firebase Admin credential, service-role key, or populated root `.env.local` in the checked project.

## Migration and deployment history

- Current local migration inventory:
  - `20261204010000_firebase_marketplace_foundation.sql`
  - `20261204020000_storage_update_listing_ownership.sql`
  - `20261204030000_firebase_storage_hardening.sql`
- `20261204040000_firebase_anon_rls.sql`
  - `20261204050000_authenticated_profiles.sql`
- Previous two migration files were consolidated by prior work. Their exact changes should be treated as part of the current canonical migration; review that file before editing. The current Git `HEAD` has no Supabase migration files, so do not infer hosted state from Git.
- The local database was reset from zero and all five migrations passed the 50-assertion pgTAP suite.
- No hosted migration was applied in recorded work. Current read-only CLI access check could not authenticate, so current hosted migration history remains unverified.
- Prior session records say no hosted development migration had been applied at consolidation time. No production Supabase project is configured.
- The frontend was previously deployed to Vercel at `https://thift-v2.vercel.app`; prior session records say HTTP 200 was verified and public Deployment Protection was disabled after user approval. Vercel had no Firebase/Supabase environment variables configured in that record. **No deployment was made for this handover.**

## Remaining local/demo marketplace state

`src/context/MarketplaceContext.tsx` still uses local/demo state, including localStorage keys for:

- Products/listings and seller data (`thrifted_v2_products` plus seeded mock data).
- Cart, wishlist, recently viewed products, and recent searches.
- Orders, checkout, and order status.
- Offers and negotiation history.
- Messages and read state.
- Reviews and safety reports.
- Remaining demo profile/seller fields, addresses, current location, and notification preferences. Personal profile name, phone, and default location are now Supabase-backed.

Product image uploads are not connected to Supabase Storage; the current image workflow remains local/base64/localStorage. Payment-provider integration is not implemented. Existing business rules and UI remain in place.

## Security findings and open risks

1. **Real-token verification:** local RLS tests use fixture JWT claims and do not prove a real Firebase-issued token works against hosted development Supabase. Verify the third-party Firebase configuration and real-token behavior before any hosted migration.
2. **Storage UPDATE policy:** fixed by a forward migration that validates bucket, UID path ownership, Firebase issuer/audience, and listing ownership in both `USING` and `WITH CHECK`; no role claim is required.
3. **Account deletion:** `listings.seller_id` references seller profiles with `ON DELETE RESTRICT`. A seller/profile with listings cannot simply be deleted. Decide retention/transfer/archive/removal behavior.
4. **Storage cleanup:** deleting listing/image metadata rows does not remove Storage objects. Use a deliberate API-based cleanup process; do not assume database cascades clean object blobs.
5. **Firebase verification/config:** provider enablement, authorized domains, production environment values, and hosted Firebase/Supabase integration are not verified.
6. Public seller profiles and published/available images are intentionally visible; do not add private contact fields to those tables or broaden public policies.
7. Local RLS tests cover 50 assertions but do not constitute a complete external security audit or prove hosted policy/configuration parity.

## Environment variables

Required public web values (placeholder values only):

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

Populate local `.env.local` or the appropriate Vercel environment securely; never commit populated values. Never expose Firebase Admin/service-account credentials or Supabase secret/service-role keys in frontend or Android variables.

## Checks run and exact outcomes

Executed during this handover on 2026-12-05:

- `bun run test` — **PASS**, 24 tests, including profile synchronization and error handling.
- `bun run lint` — **PASS**, runs `tsc --noEmit`, exit 0.
- `bun run build` — **PASS**, Vite production build completed. Existing advisory: main JS chunk 1,137.53 kB exceeds 500 kB.
- `bunx supabase db reset` — **PASS**, local DB recreated and all five migrations applied from zero.
- `bun run supabase:db-test` — **PASS**, 1 SQL test file, 50 assertions.
- `bun run supabase:types` — regenerated the database types with the new profile metadata columns.
- Local Supabase stack stopped after validation.

No hosted project was linked or changed, and no deployment was made in this handover.

## Security audit update

The full migration, Firebase Functions source, backfill script, auth lifecycle, and Storage policies were audited. Confirmed Storage/RLS gaps were fixed with migration `20261204030000_firebase_storage_hardening.sql`. The no-role authorization path was then implemented in `20261204040000_firebase_anon_rls.sql`:

- Storage reads for own objects require Firebase issuer/audience and do not require a role claim.
- Storage uploads require strict UID/listing/image `.webp` paths, matching `owner_id`, and listing ownership.
- Storage update/delete require matching owner and owned listing paths.
- Listing-image metadata now requires its UID/listing/filename path relationship.
- Backfill execution now defaults to dry-run and requires project plus explicit authorization.
- Custom role claims are no longer required for Supabase access; no-role Firebase JWTs are constrained under PostgreSQL `anon`.
- Local pgTAP tests confirm public reads, owner-only private records, invalid-claim denial, and cross-user denial. Hosted Firebase-token behavior is not verified.

The backfill and Firebase Functions remain undeployed. Hosted configuration and real Firebase tokens remain unverified.

## Development deployment preparation

- `docs/DEPLOYMENT_CHECKLIST.md` now documents the no-billing configuration, Supabase migration preview/push steps, rollback, and real-token tests; legacy Functions and backfill commands are explicitly excluded.
- Official Firebase documentation confirms blocking functions require Firebase Authentication with Identity Platform; Cloud Functions deployment requires Blaze. Neither project setting was verified in the console.
- Firebase CLI is not installed and Firebase credentials/permissions were not verified.
- Supabase CLI hosted project listing failed without authentication; no Supabase token file was found. Hosted project access and migration state remain unverified.
- No hosted deployment, backfill, or migration was executed.

## Current blockers and next steps, in priority order

1. Verify Firebase providers/authorized domain and deploy public Firebase/Supabase variables to the intended Vercel environment; verify sign-in behavior.
2. Configure/verify Firebase third-party auth on hosted Supabase development and test real Firebase tokens. Review the migration and obtain explicit approval before applying it. No production project or changes.
3. Keep Firebase blocking-function deployment and role-claim backfill out of this no-role flow.
4. Decide seller account/listing deletion and Storage object cleanup lifecycle.
5. Plan backend adapters per marketplace flow, then migrate local/demo state incrementally without substituting fake payment or backend success.

## Instructions for the next agent

Read `AGENTS.md` and `docs/IMPLEMENTATION_STATUS.md` first, then inspect the current dirty worktree before editing. Preserve all uncommitted changes. Do not deploy, apply hosted migrations, change production, or add secrets. Treat successful local tests as local-only evidence and update this handoff only with outcomes actually observed.
