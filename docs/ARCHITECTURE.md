# THRIFTED Architecture

## Application

- React 19, TypeScript, Vite, Tailwind CSS 4, Motion, and Lucide.
- Firebase Authentication is the sole identity provider.
- Email/password and Google are supported; phone authentication and Supabase Auth sign-in are excluded.
- Marketplace state remains local/demo until an individual flow is migrated.

## Backend

- Supabase PostgreSQL stores marketplace rows.
- Supabase Storage holds private product images.
- Supabase RLS derives ownership from Firebase JWT `sub`.
- Supabase access is authorized with the Firebase ID token via `accessToken`; no Supabase Auth session is created.
- Firebase tokens without a custom role use PostgreSQL `anon`; private policies validate non-empty `sub` and the exact THRIFTED Firebase issuer and audience.

## Identity

Firebase UIDs are `TEXT` application identities. Independent marketplace records use UUIDs. Currency is integer GHS pesewas.
