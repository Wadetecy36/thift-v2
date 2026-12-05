begin;

-- ============================================================================
-- Forward-only migration: Firebase JWT / PostgreSQL anon role alignment
--
-- Firebase ID tokens issued without custom role claims execute in Supabase
-- under the PostgreSQL `anon` role. This migration idempotently guarantees:
--   1. `public.is_thrifted_firebase_jwt()` validates non-empty `sub`, exact
--      THRIFTED Firebase `iss`, and exact `aud` — never requiring a `role` claim.
--   2. `public.is_thrifted_admin()` remains the database authorization authority
--      with SECURITY DEFINER, fixed empty search_path, and strict JWT checks.
--   3. Every application table has RLS enabled, least-privilege grants for
--      `anon` and `authenticated` (including `select` on `public.favorites`),
--      and non-recursive restrictive + permissive policies.
--   4. Unauthenticated `anon` callers retain public storefront reads only and
--      cannot read or mutate any private record or `admin_users`.
--   5. `storage.objects` policies for the private `product-images` bucket
--      enforce the same Firebase JWT, path, owner, and listing checks for `anon`.
-- ============================================================================

-- 1. Hardened Firebase JWT validation helper (no custom `role` claim required)
create or replace function public.is_thrifted_firebase_jwt()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    nullif(btrim(auth.jwt()->>'sub'), '') is not null
    and auth.jwt()->>'iss' = 'https://securetoken.google.com/thrifted-173b8'
    and auth.jwt()->>'aud' = 'thrifted-173b8',
    false
  );
$$;

revoke all on function public.is_thrifted_firebase_jwt() from public;
grant execute on function public.is_thrifted_firebase_jwt() to anon, authenticated;

-- 2. Reaffirm RLS is enabled on every application table
alter table public.profiles enable row level security;
alter table public.seller_profiles enable row level security;
alter table public.categories enable row level security;
alter table public.listings enable row level security;
alter table public.listing_images enable row level security;
alter table public.favorites enable row level security;
alter table public.addresses enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.admin_users enable row level security;

-- 3. Explicit least-privilege SQL grants (revoke broad defaults first)
revoke all on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to anon, authenticated;
grant insert (id, full_name, email, avatar_url)
  on table public.profiles to anon, authenticated;
grant update (full_name, phone, default_location, email, avatar_url)
  on table public.profiles to anon, authenticated;

revoke all on table public.seller_profiles from public, anon, authenticated;
grant select, insert, update, delete on table public.seller_profiles to anon, authenticated;

revoke all on table public.categories from public, anon, authenticated;
grant select on table public.categories to anon, authenticated;

revoke all on table public.listings from public, anon, authenticated;
grant select, insert, update, delete on table public.listings to anon, authenticated;

revoke all on table public.listing_images from public, anon, authenticated;
grant select, insert, update, delete on table public.listing_images to anon, authenticated;

-- Closes prior grant omission where `select` on `public.favorites` was missing for `anon`
revoke all on table public.favorites from public, anon, authenticated;
grant select, insert, delete on table public.favorites to anon, authenticated;

revoke all on table public.addresses from public, anon, authenticated;
grant select, insert, update, delete on table public.addresses to anon, authenticated;

revoke all on table public.notification_preferences from public, anon, authenticated;
grant select, insert, update, delete on table public.notification_preferences to anon, authenticated;

-- Strict lock-down of administrator registry: zero client write grants
revoke all on table public.admin_users from public, anon, authenticated;
grant select (firebase_uid, role, is_active, created_at, updated_at)
  on table public.admin_users to anon, authenticated;

-- Ensure storage object privileges align with RLS policies for Firebase `anon` role
grant select, insert, update, delete on table storage.objects to anon, authenticated;

-- 4. Restrictive Firebase JWT policies on private tables and write paths
drop policy if exists "firebase thrifted issuer is required for private tables"
  on public.profiles;
create policy "firebase thrifted issuer is required for private tables"
  on public.profiles as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

drop policy if exists "firebase thrifted issuer is required for seller profiles"
  on public.seller_profiles;
drop policy if exists "firebase issuer is required for seller profile inserts"
  on public.seller_profiles;
drop policy if exists "firebase issuer is required for seller profile updates"
  on public.seller_profiles;
drop policy if exists "firebase issuer is required for seller profile deletes"
  on public.seller_profiles;
create policy "firebase issuer is required for seller profile inserts"
  on public.seller_profiles as restrictive for insert to anon, authenticated
  with check ((select public.is_thrifted_firebase_jwt()) is true);
create policy "firebase issuer is required for seller profile updates"
  on public.seller_profiles as restrictive for update to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);
create policy "firebase issuer is required for seller profile deletes"
  on public.seller_profiles as restrictive for delete to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);

drop policy if exists "firebase thrifted issuer is required for listings"
  on public.listings;
drop policy if exists "firebase issuer is required for listing inserts"
  on public.listings;
drop policy if exists "firebase issuer is required for listing updates"
  on public.listings;
drop policy if exists "firebase issuer is required for listing deletes"
  on public.listings;
create policy "firebase issuer is required for listing inserts"
  on public.listings as restrictive for insert to anon, authenticated
  with check ((select public.is_thrifted_firebase_jwt()) is true);
create policy "firebase issuer is required for listing updates"
  on public.listings as restrictive for update to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);
create policy "firebase issuer is required for listing deletes"
  on public.listings as restrictive for delete to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);

drop policy if exists "firebase thrifted issuer is required for listing images"
  on public.listing_images;
drop policy if exists "firebase issuer is required for listing image inserts"
  on public.listing_images;
drop policy if exists "firebase issuer is required for listing image updates"
  on public.listing_images;
drop policy if exists "firebase issuer is required for listing image deletes"
  on public.listing_images;
create policy "firebase issuer is required for listing image inserts"
  on public.listing_images as restrictive for insert to anon, authenticated
  with check ((select public.is_thrifted_firebase_jwt()) is true);
create policy "firebase issuer is required for listing image updates"
  on public.listing_images as restrictive for update to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);
create policy "firebase issuer is required for listing image deletes"
  on public.listing_images as restrictive for delete to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);

drop policy if exists "firebase thrifted issuer is required for favorites"
  on public.favorites;
create policy "firebase thrifted issuer is required for favorites"
  on public.favorites as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

drop policy if exists "firebase thrifted issuer is required for addresses"
  on public.addresses;
create policy "firebase thrifted issuer is required for addresses"
  on public.addresses as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

drop policy if exists "firebase thrifted issuer is required for notification preferences"
  on public.notification_preferences;
create policy "firebase thrifted issuer is required for notification preferences"
  on public.notification_preferences as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

drop policy if exists "firebase thrifted issuer is required for admin users"
  on public.admin_users;
create policy "firebase thrifted issuer is required for admin users"
  on public.admin_users as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

-- 5. Permissive public storefront & private ownership policies (role-aligned)

-- profiles (strictly private; email bound to verified Firebase JWT claim)
drop policy if exists "users read own profile" on public.profiles;
create policy "users read own profile"
  on public.profiles for select to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and id = (select auth.jwt()->>'sub')
  );

drop policy if exists "users create own profile" on public.profiles;
create policy "users create own profile"
  on public.profiles for insert to anon, authenticated
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and id = (select auth.jwt()->>'sub')
    and (email is null or email = (select auth.jwt()->>'email'))
  );

drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile"
  on public.profiles for update to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and id = (select auth.jwt()->>'sub')
  )
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and id = (select auth.jwt()->>'sub')
    and (email is null or email = (select auth.jwt()->>'email'))
  );

-- seller_profiles (public storefront reads; owner-scoped writes)
drop policy if exists "seller profiles are public" on public.seller_profiles;
create policy "seller profiles are public"
  on public.seller_profiles for select to anon, authenticated
  using (true);

drop policy if exists "users create own seller profile" on public.seller_profiles;
create policy "users create own seller profile"
  on public.seller_profiles for insert to anon, authenticated
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and user_id = (select auth.jwt()->>'sub')
  );

drop policy if exists "users update own seller profile" on public.seller_profiles;
create policy "users update own seller profile"
  on public.seller_profiles for update to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and user_id = (select auth.jwt()->>'sub')
  )
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and user_id = (select auth.jwt()->>'sub')
  );

drop policy if exists "users remove own seller profile" on public.seller_profiles;
create policy "users remove own seller profile"
  on public.seller_profiles for delete to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and user_id = (select auth.jwt()->>'sub')
  );

-- categories (public active catalog only; read-only for clients)
drop policy if exists "active categories are public" on public.categories;
create policy "active categories are public"
  on public.categories for select to anon, authenticated
  using (is_active is true);

-- listings (public published in-stock reads; seller-scoped reads & writes)
drop policy if exists "published available listings are public" on public.listings;
create policy "published available listings are public"
  on public.listings for select to anon, authenticated
  using (status = 'published' and stock > 0);

drop policy if exists "sellers read own listings" on public.listings;
create policy "sellers read own listings"
  on public.listings for select to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and seller_id = (select auth.jwt()->>'sub')
  );

drop policy if exists "sellers create own listings" on public.listings;
create policy "sellers create own listings"
  on public.listings for insert to anon, authenticated
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and seller_id = (select auth.jwt()->>'sub')
  );

drop policy if exists "sellers update own listings" on public.listings;
create policy "sellers update own listings"
  on public.listings for update to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and seller_id = (select auth.jwt()->>'sub')
  )
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and seller_id = (select auth.jwt()->>'sub')
  );

drop policy if exists "sellers remove own listings" on public.listings;
create policy "sellers remove own listings"
  on public.listings for delete to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and seller_id = (select auth.jwt()->>'sub')
  );

-- listing_images (public published listing images; strict seller path & ownership writes)
drop policy if exists "published listing images or own images are readable"
  on public.listing_images;
create policy "published listing images or own images are readable"
  on public.listing_images for select to anon, authenticated
  using (
    exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and (
          (listing.status = 'published' and listing.stock > 0)
          or (
            (select public.is_thrifted_firebase_jwt()) is true
            and listing.seller_id = (select auth.jwt()->>'sub')
          )
        )
    )
  );

drop policy if exists "sellers add images to own listings" on public.listing_images;
create policy "sellers add images to own listings"
  on public.listing_images for insert to anon, authenticated
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and split_part(storage_path, '/', 1) = (select auth.jwt()->>'sub')
    and split_part(storage_path, '/', 2) = listing_id::text
    and split_part(storage_path, '/', 3) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.webp$'
    and storage_path ~ '^[^/]+/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.webp$'
    and storage_path !~ '(^/|(^|/)\.\.(/|$))'
    and exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );

drop policy if exists "sellers update images on own listings" on public.listing_images;
create policy "sellers update images on own listings"
  on public.listing_images for update to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  )
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and split_part(storage_path, '/', 1) = (select auth.jwt()->>'sub')
    and split_part(storage_path, '/', 2) = listing_id::text
    and split_part(storage_path, '/', 3) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.webp$'
    and storage_path ~ '^[^/]+/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.webp$'
    and storage_path !~ '(^/|(^|/)\.\.(/|$))'
    and exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );

drop policy if exists "sellers remove images from own listings" on public.listing_images;
create policy "sellers remove images from own listings"
  on public.listing_images for delete to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );

-- favorites, addresses, notification_preferences (strictly owner-scoped private tables)
drop policy if exists "users manage own favorites" on public.favorites;
create policy "users manage own favorites"
  on public.favorites for all to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and user_id = (select auth.jwt()->>'sub')
  )
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and user_id = (select auth.jwt()->>'sub')
  );

drop policy if exists "users manage own addresses" on public.addresses;
create policy "users manage own addresses"
  on public.addresses for all to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and user_id = (select auth.jwt()->>'sub')
  )
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and user_id = (select auth.jwt()->>'sub')
  );

drop policy if exists "users manage own notification preferences"
  on public.notification_preferences;
create policy "users manage own notification preferences"
  on public.notification_preferences for all to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and user_id = (select auth.jwt()->>'sub')
  )
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and user_id = (select auth.jwt()->>'sub')
  );

-- admin_users (non-recursive read of own active record only; zero client write policies)
drop policy if exists "admins read own active admin record" on public.admin_users;
create policy "admins read own active admin record"
  on public.admin_users for select to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and firebase_uid = (select auth.jwt()->>'sub')
    and is_active is true
  );

-- 6. Reaffirm is_thrifted_admin() database authorization authority
-- SECURITY DEFINER justification: evaluates administrator status without
-- recursive RLS on public.admin_users or granting broader table read access.
create or replace function public.is_thrifted_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.is_thrifted_firebase_jwt() is true
    and exists (
      select 1
      from public.admin_users as admin_user
      where admin_user.firebase_uid = (auth.jwt()->>'sub')
        and admin_user.is_active is true
    ),
    false
  );
$$;

revoke all on function public.is_thrifted_admin() from public;
grant execute on function public.is_thrifted_admin() to anon, authenticated;

-- 7. Storage policies for private `product-images` bucket (`anon` + `authenticated`)
drop policy if exists "read own or published product image objects"
  on storage.objects;
create policy "read own or published product image objects"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'product-images'
    and (
      (
        owner_id = (select auth.jwt()->>'sub')
        and (storage.foldername(name))[1] = (select auth.jwt()->>'sub')
        and (select public.is_thrifted_firebase_jwt()) is true
        and exists (
          select 1
          from public.listings as listing
          where listing.id::text = (storage.foldername(name))[2]
            and listing.seller_id = (select auth.jwt()->>'sub')
        )
      )
      or (
        name ~ '^[^/]+/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.webp$'
        and name !~ '(^/|(^|/)\.\.(/|$))'
        and exists (
          select 1
          from public.listings as listing
          where listing.id::text = (storage.foldername(name))[2]
            and listing.seller_id = (storage.foldername(name))[1]
            and listing.status = 'published'
            and listing.stock > 0
        )
      )
    )
  );

drop policy if exists "sellers upload to own listing image paths"
  on storage.objects;
create policy "sellers upload to own listing image paths"
  on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'product-images'
    and owner_id = (select auth.jwt()->>'sub')
    and (storage.foldername(name))[1] = (select auth.jwt()->>'sub')
    and (storage.foldername(name))[2] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    and name ~ '^[^/]+/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.webp$'
    and name !~ '(^/|(^|/)\.\.(/|$))'
    and (select public.is_thrifted_firebase_jwt()) is true
    and exists (
      select 1
      from public.listings as listing
      where listing.id::text = (storage.foldername(name))[2]
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );

drop policy if exists "sellers update own listing image objects"
  on storage.objects;
create policy "sellers update own listing image objects"
  on storage.objects for update to anon, authenticated
  using (
    bucket_id = 'product-images'
    and owner_id = (select auth.jwt()->>'sub')
    and (storage.foldername(name))[1] = (select auth.jwt()->>'sub')
    and name ~ '^[^/]+/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.webp$'
    and name !~ '(^/|(^|/)\.\.(/|$))'
    and (select public.is_thrifted_firebase_jwt()) is true
    and exists (
      select 1
      from public.listings as listing
      where listing.id::text = (storage.foldername(name))[2]
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  )
  with check (
    bucket_id = 'product-images'
    and owner_id = (select auth.jwt()->>'sub')
    and (storage.foldername(name))[1] = (select auth.jwt()->>'sub')
    and name ~ '^[^/]+/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.webp$'
    and name !~ '(^/|(^|/)\.\.(/|$))'
    and (select public.is_thrifted_firebase_jwt()) is true
    and exists (
      select 1
      from public.listings as listing
      where listing.id::text = (storage.foldername(name))[2]
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );

drop policy if exists "sellers delete own listing image objects"
  on storage.objects;
create policy "sellers delete own listing image objects"
  on storage.objects for delete to anon, authenticated
  using (
    bucket_id = 'product-images'
    and owner_id = (select auth.jwt()->>'sub')
    and (storage.foldername(name))[1] = (select auth.jwt()->>'sub')
    and name ~ '^[^/]+/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.webp$'
    and name !~ '(^/|(^|/)\.\.(/|$))'
    and (select public.is_thrifted_firebase_jwt()) is true
    and exists (
      select 1
      from public.listings as listing
      where listing.id::text = (storage.foldername(name))[2]
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );

commit;
