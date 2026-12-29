begin;

-- ============================================================================
-- Forward-only migration: THRIFTED Single-Seller Authorization Lockdown
--
-- Operating model:
--   THRIFTED currently sells inventory owned and managed by one authorised
--   store seller, alongside the existing administrator role
--   (`public.admin_users` / `is_thrifted_admin()`).
--
-- Security design:
--   1. Adds `public.seller_users` keyed by canonical Firebase UID (mirrors
--      `public.admin_users`) so future multi-vendor expansion or explicit UID
--      binding never requires schema changes or weakening RLS.
--   2. Adds `public.is_thrifted_authorized_seller()` (SECURITY DEFINER, empty
--      search_path, schema-qualified) which requires a valid THRIFTED Firebase
--      JWT (`public.is_thrifted_firebase_jwt() is true`) AND an active
--      `public.seller_users` row whose `firebase_uid` equals the verified JWT
--      subject (`auth.jwt()->>'sub'`). Verified email claims never grant
--      seller access.
--   3. Administrator access remains independently authorised through
--      `public.is_thrifted_admin()`. Existing admin read/update/delete policies
--      are preserved, and an explicit admin INSERT policy on `public.listings`
--      requires both admin authorization and `seller_id = auth.jwt()->>'sub'`.
--   4. Locks down `public.listings` and `public.listing_images` seller write
--      policies to require `public.is_thrifted_authorized_seller() is true`
--      while preserving all existing ownership, R2 storage-path validation,
--      admin policies, public reads, and messaging RLS.
--   5. Preserves all dormant multi-vendor columns/tables for future expansion.
--
-- Manual post-apply step (AFTER verifying the seller's Firebase UID in the
-- Firebase Auth console — never guess or derive the UID from an email claim):
--   insert into public.seller_users (firebase_uid, is_active, notes)
--   values ('<VERIFIED_SELLER_FIREBASE_UID>', true,
--           'Authorised THRIFTED store seller')
--   on conflict (firebase_uid) do update set is_active = true;
-- No seller record is inserted by this migration.
-- ============================================================================

create table if not exists public.seller_users (
  firebase_uid text primary key check (
    char_length(btrim(firebase_uid)) between 1 and 128
    and firebase_uid = btrim(firebase_uid)
  ),
  is_active boolean not null default true,
  notes text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists set_seller_users_updated_at on public.seller_users;
create trigger set_seller_users_updated_at
  before update on public.seller_users
  for each row
  execute function public.set_updated_at();

alter table public.seller_users enable row level security;
alter table public.seller_users force row level security;

-- No direct client table access: authorization is exposed only through the
-- SECURITY DEFINER RPC below. Service-role/migration tooling manages enrolment.
revoke all on table public.seller_users from public, anon, authenticated;

drop policy if exists "firebase thrifted issuer is required for seller users"
  on public.seller_users;
create policy "firebase thrifted issuer is required for seller users"
  on public.seller_users as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

drop policy if exists "sellers read own active seller record"
  on public.seller_users;
drop policy if exists "admins read seller users"
  on public.seller_users;

-- SECURITY DEFINER justification: evaluates active `public.seller_users`
-- membership without exposing seller records to ordinary customers. Uses a
-- fixed empty search_path and schema-qualified identifiers. Verified email
-- claims are never consulted.
create or replace function public.is_thrifted_authorized_seller()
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
      from public.seller_users as seller_user
      where seller_user.firebase_uid = (auth.jwt()->>'sub')
        and seller_user.is_active is true
    );
$$;

revoke all on function public.is_thrifted_authorized_seller() from public;
grant execute on function public.is_thrifted_authorized_seller() to anon, authenticated;

-- Lock down `public.listings` write policies to authorised seller / admin only.
drop policy if exists "sellers create own listings" on public.listings;
create policy "sellers create own listings"
  on public.listings for insert to anon, authenticated
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
    and seller_id = (select auth.jwt()->>'sub')
  );

-- Independent administrator INSERT path for admin-created inventory. Admin
-- update/delete/read policies from prior migrations remain unchanged.
drop policy if exists "admins create own listings" on public.listings;
create policy "admins create own listings"
  on public.listings for insert to anon, authenticated
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_admin()) is true
    and seller_id = (select auth.jwt()->>'sub')
  );

drop policy if exists "sellers update own listings" on public.listings;
create policy "sellers update own listings"
  on public.listings for update to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
    and seller_id = (select auth.jwt()->>'sub')
  )
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
    and seller_id = (select auth.jwt()->>'sub')
  );

drop policy if exists "sellers remove own listings" on public.listings;
create policy "sellers remove own listings"
  on public.listings for delete to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
    and seller_id = (select auth.jwt()->>'sub')
  );

-- Lock down `public.listing_images` write policies to authorised seller / admin only.
drop policy if exists "sellers add images to own listings" on public.listing_images;
create policy "sellers add images to own listings"
  on public.listing_images
  for insert to anon, authenticated
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
    and storage_path !~ '(^/|(^|/)\.\.(/|$))'
    and strpos(storage_path, chr(92)) = 0
    and storage_path !~ '[[:cntrl:]]'
    and split_part(storage_path, '/', 1) = (select auth.jwt()->>'sub')
    and split_part(storage_path, '/', 2) = 'listings'
    and split_part(storage_path, '/', 3) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|png|webp)$'
    and split_part(storage_path, '/', 4) = ''
    and storage_path ~ '^[^/]+/listings/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|png|webp)$'
    and exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );

drop policy if exists "sellers update images on own listings" on public.listing_images;
create policy "sellers update images on own listings"
  on public.listing_images
  for update to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
    and exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  )
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
    and storage_path !~ '(^/|(^|/)\.\.(/|$))'
    and strpos(storage_path, chr(92)) = 0
    and storage_path !~ '[[:cntrl:]]'
    and split_part(storage_path, '/', 1) = (select auth.jwt()->>'sub')
    and split_part(storage_path, '/', 2) = 'listings'
    and split_part(storage_path, '/', 3) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|png|webp)$'
    and split_part(storage_path, '/', 4) = ''
    and storage_path ~ '^[^/]+/listings/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|png|webp)$'
    and exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );

drop policy if exists "sellers remove images from own listings" on public.listing_images;
create policy "sellers remove images from own listings"
  on public.listing_images
  for delete to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
    and exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );

commit;
