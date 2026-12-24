# THRIFTED Security

## Identity model

- Firebase Authentication is the only application identity provider.
- Firebase UID is the canonical application identity; PostgreSQL stores it in `TEXT` columns.
- Supabase Auth is not enabled or used for application sign-in.
- Supabase requests use Firebase ID tokens through `accessToken`; no Supabase Auth session is created.
- Firebase tokens without a `role` claim use PostgreSQL's `anon` role. Migration `20261204040000_firebase_anon_rls.sql` grants only the required operations and allows private access only when `sub` is non-empty and `iss` and `aud` exactly match the THRIFTED Firebase project.
- Client-supplied UIDs are never used as the authorization identity; ownership checks compare database owner columns to the verified JWT `sub`.

## Database authorization

RLS is enabled on every application table. Ownership checks derive from `auth.jwt()->>'sub'`; client-supplied user IDs are not trusted. Because both Firebase tokens without a role and visitors use the `anon` database role, private data is protected by the Firebase claim checks in policies, not by the database role name.

Public access is intentionally limited to active categories, published/in-stock listings, public seller profiles, and published listing metadata/images. Profiles, addresses, favorites, notification preferences, drafts, private listing records, and buyer-to-seller marketplace conversations/messages require authenticated ownership or conversation participation (with read-only admin moderation access on commerce/messaging tables).

Buyer-to-seller messaging (`marketplace_conversations`, `marketplace_messages`) uses forced RLS, restrictive Firebase JWT validation, client immutability on participants/sender/body, and `SECURITY DEFINER` triggers/RPCs (fixed empty `search_path`) for unread counters and delivery/read receipts.

## Storage authorization

The private `product-images` bucket permits 5 MiB and JPEG, PNG, or WebP MIME types. Forward migrations `20261204030000_firebase_storage_hardening.sql` and `20261204040000_firebase_anon_rls.sql` require for owner operations:

- `<firebase-uid>/<listing-uuid>/<image-uuid>.webp` paths.
- matching listing ownership.
- matching `owner_id`.
- non-empty Firebase `sub` and exact issuer/audience for owner access (no custom role claim).

Listing metadata is also restricted to matching UID/listing/storage-path relationships. Public reads remain limited to images of published, in-stock listings; other users' private objects remain inaccessible.

## Legacy Firebase custom claims

Auth blocking functions and the role backfill remain in the repository from the earlier architecture, but are not required for this no-billing Supabase access model and are not deployed or executed. Do not deploy them or run the backfill as part of this architecture.

Firebase Admin credentials are not used by the frontend or by the no-role policy design.

## Secret handling

Firebase Admin private keys and Supabase service-role keys must remain outside source control and browser/Vite environment variables. `.env.example` contains public placeholder names only.

## Verification limits

Local pgTAP coverage exercises the `anon` role with fixture claims, including absent, empty, wrong-issuer, and wrong-audience identities, public reads, owner access, and cross-user denial. It does not prove hosted Firebase third-party configuration, validation of a real Firebase-issued token, provider configuration, Storage API owner metadata, or development-project migration parity. No hosted migrations or settings were changed.
