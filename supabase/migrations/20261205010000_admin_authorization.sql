begin;

-- Dedicated administrator authorization table keyed by canonical Firebase UID.
-- Intentionally does not reference public.profiles so the initial business owner
-- can be registered before their first profile synchronization.
-- Email addresses are never used as the primary administrator identity.
create table public.admin_users (
  firebase_uid text primary key check (
    char_length(btrim(firebase_uid)) between 1 and 128
    and firebase_uid = btrim(firebase_uid)
  ),
  role text not null default 'admin' check (role in ('super_admin', 'admin')),
  is_active boolean not null default true,
  notes text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger set_admin_users_updated_at
  before update on public.admin_users
  for each row
  execute function public.set_updated_at();

alter table public.admin_users enable row level security;

-- Lock down table privileges: ordinary callers (public, anon, authenticated)
-- must never be able to insert, update, delete, or enumerate administrators.
revoke all on table public.admin_users from public, anon, authenticated;
grant select (firebase_uid, role, is_active, created_at, updated_at)
  on table public.admin_users to anon, authenticated;

-- Restrictive baseline: require a valid THRIFTED Firebase JWT
-- (non-empty sub, exact issuer, exact audience).
create policy "firebase thrifted issuer is required for admin users"
  on public.admin_users as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

-- Non-recursive read policy: an active administrator may inspect only their own row.
-- No permissive INSERT, UPDATE, or DELETE policies are granted to anon or authenticated.
create policy "admins read own active admin record"
  on public.admin_users for select to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and firebase_uid = (select auth.jwt()->>'sub')
    and is_active is true
  );

-- Secure administrator authorization check.
-- SECURITY DEFINER justification: allows application RPC checks and future RLS
-- policies across marketplace tables to verify administrator status without
-- triggering recursive RLS evaluation on public.admin_users or broadening table
-- read access. Uses a fixed empty search_path and schema-qualified identifiers.
create or replace function public.is_thrifted_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    public.is_thrifted_firebase_jwt() is true
    and exists (
      select 1
      from public.admin_users as admin_user
      where admin_user.firebase_uid = (auth.jwt()->>'sub')
        and admin_user.is_active is true
    );
$$;

revoke all on function public.is_thrifted_admin() from public;
grant execute on function public.is_thrifted_admin() to anon, authenticated;

-- Register the initial business owner administrator (idempotent forward insert).
insert into public.admin_users (firebase_uid, role, is_active, notes)
values (
  'DXKaXE98rVNVhAgPApxIZDdNgNJ2',
  'super_admin',
  true,
  'Initial business owner administrator'
)
on conflict (firebase_uid) do nothing;

commit;
