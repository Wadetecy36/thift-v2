# Staging admin bootstrap proposal

`bootstrap-admin.sql` is a **review-only proposal** for the future staging environment. It is intentionally outside `supabase/migrations/` so it is not part of migration parity or production migration history.

It removes the fixed production owner UID inserted by `20261205010000_admin_authorization.sql` from staging and registers a dedicated staging test administrator UID supplied via a `psql` variable.

Before execution, all of the following are required:

1. A separate staging Supabase project exists and is independently verified.
2. The linked target guard passes for the verified staging ref.
3. All 21 migrations have been applied to staging and parity is confirmed.
4. A dedicated non-production staging Firebase test account exists.
5. Explicit approval for the staging-only data change has been recorded.

Do not run this SQL against `fatpbzvkmqamfuemrcrc` or any production database.
