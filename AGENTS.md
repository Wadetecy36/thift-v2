# THRIFTED Project Instructions

## Project architecture

- Preserve the existing React 19, TypeScript, Vite, Tailwind CSS 4 and Motion application structure and design system. Make focused changes; do not replace working marketplace behavior or modify Android build workflows unless requested.
- Use Bun and `bun.lock` for dependency changes and project scripts.
- Firebase Authentication is the sole application identity provider: email/password and Google sign-in are supported. Do not add phone authentication, phone OTP, Supabase Auth sign-in, or a second auth system.
- Firebase UIDs are strings and are the canonical application user IDs. Independent marketplace entity IDs remain UUIDs.
- Supabase PostgreSQL, Storage, RLS and Realtime are backend services. Do not wire local/demo marketplace flows to incomplete backend tables.
- Marketplace state remains demo/localStorage-backed unless a task explicitly migrates a particular flow and its tests.

## Authentication and secrets

- Initialize Firebase and Supabase through the existing single clients in `src/lib/firebase/client.ts` and `src/lib/supabase/client.ts`; do not create competing clients.
- Supabase requests must use the current Firebase ID token through the Supabase client's `accessToken` callback. Never create a Supabase Auth session or call Supabase Auth login/registration methods.
- Use `src/lib/supabase/profile.ts` for authenticated profile synchronization and updates; it derives the UID from Firebase's current user and never accepts a caller-supplied identity.
- Firebase ID tokens without a custom `role` claim use PostgreSQL `anon`. The forward RLS migration grants only required operations and validates non-empty JWT `sub` plus the exact THRIFTED Firebase issuer and audience for private access. Never authorize from client-supplied IDs.
- Never put Firebase Admin/service-account credentials, Supabase secret keys, or service-role keys in browser code, Android assets, `VITE_` variables, or version control. Use `.env.example` placeholders only.
- Legacy Firebase blocking functions and role-backfill tooling remain in the repository but are not required for this no-billing Supabase architecture. Do not deploy the functions or run the backfill as part of this flow.
- Do not deploy Firebase Functions, run the backfill, apply hosted Supabase migrations, or change hosted/production resources unless the user gives explicit human approval for that operation.
- Keep development and production Firebase/Supabase configuration separate. Do not deploy hosted migrations, change production settings, or deploy the frontend unless explicitly requested.

## Database and Storage

- Treat `supabase/migrations/` as the schema source of truth. Make forward-safe, reviewed migration changes; do not rewrite shared/deployed history or drop existing data.
- Enable RLS on every application table. Review grants and every policy's `USING`/`WITH CHECK` behavior; ownership must derive from verified Firebase JWT identity (`auth.jwt()->>'sub'`), not client-supplied IDs.
- Verify Firebase JWT subject, exact issuer, and exact audience in private-data policies; no custom role is required. Keep private profile/contact/address data private; publish only intentional storefront data.
- Store monetary amounts as integer pesewas with `GHS`; do not use floating-point currency.
- Product image objects use `<firebase-uid>/<listing-uuid>/<image-uuid>.webp`. Check UID and listing ownership for every write operation; allow public reads only for images of public, available listings. Database row deletion does not delete Storage objects; use a deliberate Storage API cleanup strategy.
- Do not add `SECURITY DEFINER` functions without a documented security need and a fixed safe `search_path`.

## Validation and handoff

- Run relevant checks before reporting completion: `bun run test`, `bun run lint`, `bun run build`, and, for database changes, a local `bunx supabase db reset` plus `bun run supabase:db-test`.
- Distinguish local database validation from hosted deployment. Never claim hosted configuration or security is verified based only on local tests or TypeScript.
- Preserve unrelated worktree changes. Report exact changed paths, executed checks/results, blockers, and any unimplemented security-sensitive work in `docs/IMPLEMENTATION_STATUS.md` and `docs/AGENT_HANDOFF.md` when maintaining project status.
