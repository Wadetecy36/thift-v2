-- THRIFTED staging-only admin bootstrap proposal.
--
-- REVIEW ONLY DURING PHASE 1. Do not execute automatically, via db push, or against production.
-- After independent staging verification and explicit approval, run only against staging with:
--
--   psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 \
--     -v staging_admin_uid="<dedicated-staging-test-firebase-uid>" \
--     -f supabase/staging/bootstrap-admin.sql
--
-- The migration history stays immutable. Migration 20261205010000 inserts the
-- initial production owner UID; this staging-only data correction removes that
-- UID from staging and registers a dedicated staging test administrator instead.

\set ON_ERROR_STOP on

begin;

-- Remove the fixed production owner authorization row from staging only.
delete from public.admin_users
where firebase_uid = 'DXKaXE98rVNVhAgPApxIZDdNgNJ2';

-- Require a dedicated non-empty staging test administrator UID supplied by psql.
insert into public.admin_users (firebase_uid, role, is_active, notes)
values (
  :'staging_admin_uid',
  'super_admin',
  true,
  'Staging test administrator'
)
on conflict (firebase_uid) do update
set role = excluded.role,
    is_active = true,
    notes = excluded.notes;

-- Guard: fail the transaction if the production owner UID remains in staging.
do $$
begin
  if exists (
    select 1
    from public.admin_users
    where firebase_uid = 'DXKaXE98rVNVhAgPApxIZDdNgNJ2'
  ) then
    raise exception 'Refusing to commit: production owner UID remains in staging admin_users';
  end if;
end
$$;

commit;
