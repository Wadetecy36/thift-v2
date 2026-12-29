# THRIFTED Known Issues

## Staging and security verification blockers

- The only linked Supabase project, `fatpbzvkmqamfuemrcrc`, is reported by the Supabase CLI as **production**. No separate staging/development project is configured or verified.
- Staging external dependencies are still unavailable: verified staging Supabase project ref, staging frontend origin/domain, staging Worker secrets, and a dedicated staging test admin Firebase UID. Staging setup remains repo-local and the guard intentionally fails until these are supplied and verified.
- No real hosted Firebase token has been tested against hosted Supabase RLS. Local pgTAP fixtures and local Worker tests are local-only evidence.
- Firebase web values, providers, authorized domains, hosted Supabase third-party Firebase Auth configuration, and Vercel environment configuration remain unverified here.
- Hosted production Supabase migration parity and production R2/Worker state remain unverified. Production listing transfer has not been executed.

## Functional limitations

- Supabase-backed marketplace flows are implemented, but the app retains an explicitly labelled local/demo fallback when Supabase environment values are absent. That fallback uses localStorage/demo data and simulated Mobile Money labels; it is not production behavior.
- Production/Supabase-backed checkout is cash-on-delivery only. No payment gateway is integrated.
- Email verification is sent at registration, but registration/login is not gated on `emailVerified`.
- Legacy Firebase blocking functions and role-claim backfill remain in the repository from the earlier design; they are not required, deployed, or executed for the current no-role architecture.

## Production listing-transfer pending actions

- Repository-local transfer generator, R2 copy/verify code, schema, docs, synthetic fixtures, and local rehearsals are complete.
- Production execution is intentionally blocked pending explicit authorization, a verified backup/PITR checkpoint, an approved read-only production preflight, a reviewed production manifest (gitignored), reviewed generated SQL with recorded SHA-256, R2 copy/verification with source preservation, and destination seller enrollment verification. See `supabase/production/listing-transfer/README.md`.

## Data lifecycle

- Deleting a seller profile with listings is restricted by `ON DELETE RESTRICT`.
- Database deletion of listing metadata does not remove corresponding R2 objects. R2 cleanup must be a deliberate owner-scoped process through the media Worker/API; source objects are intentionally preserved by the listing-transfer procedure as rollback/audit copies.
- Transfer rollback restores database ownership/paths; any later cleanup of destination R2 copies requires separate approval.
