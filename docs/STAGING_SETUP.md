# THRIFTED Staging Setup Safety Plan

## Current Phase 1 status

Phase 1 is repository-local safety preparation only:

- `supabase/config.toml` uses the neutral local-only `project_id = "thrifted-local"`.
- The production Supabase ref is not stored in default config, ordinary package scripts, test fixtures, or the frontend media override.
- A strict staging target guard exists at `scripts/assertStagingTarget.ts`.
- A separate staging Worker config exists at `workers/media/wrangler.staging.toml` with staging-only R2 bucket bindings and placeholders for the verified staging origin/ref.
- Staging admin bootstrap SQL is a review-only proposal at `supabase/staging/bootstrap-admin.sql`; it has not been executed.
- The frontend media client no longer falls back to the production Worker URL.

**Not done yet:** no staging Supabase project has been created or linked; `supabase unlink` has not been run; no hosted migration, staging SQL, deployment, or R2 operation has been performed. The existing local `supabase/.temp/` link state may still point at production until an explicitly approved unlink step.

## Safety rules

- Never run `supabase link`, `supabase migration list --remote`, `supabase db push --remote`, or any `--linked` command against `fatpbzvkmqamfuemrcrc`.
- Do not run `supabase unlink` until that local-state cleanup is explicitly approved.
- Do not use production Supabase URLs, keys, Worker secrets, R2 buckets, or origins for staging.
- Never load `.env.local`, `env.txt`, or backup SQL files into staging.
- Staging migration history must remain identical to the 21 local migrations. Do not use `--include-all`, migration repair, or staging-only migrations.

## Staging target guard

The guard verifies all of the following before allowing a staging operation:

- `STAGING_SUPABASE_REF` is set to a 20-letter ref and is not `fatpbzvkmqamfuemrcrc`.
- `supabase/config.toml` uses `project_id = "thrifted-local"` and contains no production ref.
- The local linked ref and `linked-project.json` match `STAGING_SUPABASE_REF`.
- Any `SUPABASE_URL` / `VITE_SUPABASE_URL` points at the verified staging host.
- `VITE_MEDIA_WORKER_URL` does not point at the production Worker.
- `workers/media/wrangler.staging.toml` uses the staging Worker name and staging R2 buckets, contains no production refs/buckets/origins, and has no remaining `REPLACE_WITH_` placeholders.

Guarded commands:

```bash
STAGING_SUPABASE_REF=<verified-staging-ref> bun run supabase:staging:check
STAGING_SUPABASE_REF=<verified-staging-ref> bun run supabase:staging:migrations
STAGING_SUPABASE_REF=<verified-staging-ref> bun run supabase:staging:dry-run
```

The guard intentionally fails until a staging project exists, is linked only after approval, and its config placeholders are replaced with verified values.

## Future staging sequence after approval

1. Run the local-only migration verification with no remote link.
2. Create a separate staging Supabase project manually and verify its ref, organization, region, URL, and environment.
3. Link the verified staging ref only with explicit approval, then run the staging guard.
4. Confirm remote migration history is empty, preview all 21 migrations, and apply only with separate approval.
5. Confirm 21/21 migration parity.
6. Configure staging Supabase third-party Firebase Auth for `thrifted-173b8` and authorize the exact staging frontend origin in Firebase.
7. Review and, with approval, execute `supabase/staging/bootstrap-admin.sql` using a dedicated staging test admin UID. Confirm the fixed production owner UID is absent from staging `admin_users`.
8. Create staging R2 buckets, set staging Worker secrets, fill verified placeholders in `wrangler.staging.toml`, and configure `VITE_MEDIA_WORKER_URL` to the staging Worker.
9. Run staging-only real-token RLS and Worker smoke tests; never point test fixtures at production.
