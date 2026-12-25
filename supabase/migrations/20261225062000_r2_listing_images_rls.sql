begin;

-- ============================================================================
-- Forward-only migration: Cloudflare R2 listing_images RLS alignment
--
-- Updates `public.listing_images` RLS policies to validate Cloudflare R2
-- object keys (`<firebase_uid>/listings/<uuid>.(jpg|png|webp)`) while
-- preserving legacy image readability, seller ownership isolation, admin
-- privileges, and strict Firebase JWT enforcement.
--
-- Also drops and replaces any standalone issuer-only policies so they are
-- strictly `AS RESTRICTIVE` (AND-combined) and can never act as permissive OR
-- bypasses over listing ownership checks.
-- ============================================================================

-- 1. Reaffirm RLS and least-privilege grants without altering table structure
alter table public.listing_images enable row level security;

revoke all on table public.listing_images from public, anon, authenticated;
grant select, insert, update, delete on table public.listing_images to anon, authenticated;

-- 2. Replace issuer-only policies explicitly AS RESTRICTIVE (never PERMISSIVE)
drop policy if exists "firebase thrifted issuer is required for listing images"
  on public.listing_images;
drop policy if exists "firebase issuer is required for listing image inserts"
  on public.listing_images;
drop policy if exists "firebase issuer is required for listing image updates"
  on public.listing_images;
drop policy if exists "firebase issuer is required for listing image deletes"
  on public.listing_images;

create policy "firebase issuer is required for listing image inserts"
  on public.listing_images as restrictive
  for insert to anon, authenticated
  with check ((select public.is_thrifted_firebase_jwt()) is true);

create policy "firebase issuer is required for listing image updates"
  on public.listing_images as restrictive
  for update to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

create policy "firebase issuer is required for listing image deletes"
  on public.listing_images as restrictive
  for delete to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);

-- 3. Preserve public published-listing reads and seller/admin reads (including legacy records)
drop policy if exists "published listing images or own images are readable"
  on public.listing_images;
create policy "published listing images or own images are readable"
  on public.listing_images
  for select to anon, authenticated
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

drop policy if exists "admins read all listing images"
  on public.listing_images;
create policy "admins read all listing images"
  on public.listing_images
  for select to anon, authenticated
  using ((select public.is_thrifted_admin()) is true);

-- 4. Seller write policies: enforce Firebase JWT, listing ownership, and R2 key format
drop policy if exists "sellers add images to own listings"
  on public.listing_images;
create policy "sellers add images to own listings"
  on public.listing_images
  for insert to anon, authenticated
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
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

drop policy if exists "sellers update images on own listings"
  on public.listing_images;
create policy "sellers update images on own listings"
  on public.listing_images
  for update to anon, authenticated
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

drop policy if exists "sellers remove images from own listings"
  on public.listing_images;
create policy "sellers remove images from own listings"
  on public.listing_images
  for delete to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );

-- 5. Admin management policy: retain full admin management while validating R2 key format on writes
drop policy if exists "admins manage any listing images"
  on public.listing_images;
create policy "admins manage any listing images"
  on public.listing_images
  for all to anon, authenticated
  using ((select public.is_thrifted_admin()) is true)
  with check (
    (select public.is_thrifted_admin()) is true
    and storage_path !~ '(^/|(^|/)\.\.(/|$))'
    and strpos(storage_path, chr(92)) = 0
    and storage_path !~ '[[:cntrl:]]'
    and split_part(storage_path, '/', 2) = 'listings'
    and split_part(storage_path, '/', 3) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|png|webp)$'
    and split_part(storage_path, '/', 4) = ''
    and storage_path ~ '^[^/]+/listings/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|png|webp)$'
    and exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and (
          split_part(storage_path, '/', 1) = (select auth.jwt()->>'sub')
          or split_part(storage_path, '/', 1) = listing.seller_id
        )
    )
  );

commit;
