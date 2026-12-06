begin;

-- ============================================================================
-- Forward-only migration: Live Admin Inventory & Products Management
--
-- Exact gaps addressed without duplicating product/listing tables:
--   1. Internal commercial cost tracking (`public.listing_costs`, 1:1 with
--      `public.listings`) storing integer pesewas for acquisition and
--      cleaning/repair costs. Keeping costs in a 1:1 admin-only RLS table
--      prevents unauthenticated storefront queries on `public.listings` from
--      reading private business financials under the shared `anon` role.
--   2. Narrowly scoped administrator RLS policies on `public.listings`,
--      `public.listing_images`, and `storage.objects` (`product-images`) gated
--      strictly by `public.is_thrifted_admin() is true`.
--   3. Deferrable `(listing_id, position)` uniqueness on `public.listing_images`
--      so primary-image reordering updates positions atomically without
--      deleting existing image records.
-- ============================================================================

-- 1. Normalized 1:1 internal cost ledger (integer pesewas, GHS only)
create table if not exists public.listing_costs (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  acquisition_cost_pesewas integer not null default 0 check (acquisition_cost_pesewas >= 0),
  cleaning_repair_cost_pesewas integer not null default 0 check (cleaning_repair_cost_pesewas >= 0),
  currency text not null default 'GHS' check (currency = 'GHS'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists set_listing_costs_updated_at on public.listing_costs;
create trigger set_listing_costs_updated_at
  before update on public.listing_costs
  for each row
  execute function public.set_updated_at();

alter table public.listing_costs enable row level security;

revoke all on table public.listing_costs from public, anon, authenticated;
grant select, insert, update, delete on table public.listing_costs to anon, authenticated;

drop policy if exists "firebase thrifted issuer is required for listing costs"
  on public.listing_costs;
create policy "firebase thrifted issuer is required for listing costs"
  on public.listing_costs as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

drop policy if exists "only admins manage listing costs"
  on public.listing_costs;
create policy "only admins manage listing costs"
  on public.listing_costs for all to anon, authenticated
  using ((select public.is_thrifted_admin()) is true)
  with check ((select public.is_thrifted_admin()) is true);

-- 2. Narrow administrator RLS policies on existing `public.listings`
drop policy if exists "admins read all listings" on public.listings;
create policy "admins read all listings"
  on public.listings for select to anon, authenticated
  using ((select public.is_thrifted_admin()) is true);

drop policy if exists "admins update any listing" on public.listings;
create policy "admins update any listing"
  on public.listings for update to anon, authenticated
  using ((select public.is_thrifted_admin()) is true)
  with check ((select public.is_thrifted_admin()) is true);

drop policy if exists "admins delete any listing" on public.listings;
create policy "admins delete any listing"
  on public.listings for delete to anon, authenticated
  using ((select public.is_thrifted_admin()) is true);

-- 3. Narrow administrator RLS policies on existing `public.listing_images`
drop policy if exists "admins read all listing images" on public.listing_images;
create policy "admins read all listing images"
  on public.listing_images for select to anon, authenticated
  using ((select public.is_thrifted_admin()) is true);

drop policy if exists "admins manage any listing images" on public.listing_images;
create policy "admins manage any listing images"
  on public.listing_images for all to anon, authenticated
  using ((select public.is_thrifted_admin()) is true)
  with check (
    (select public.is_thrifted_admin()) is true
    and split_part(storage_path, '/', 2) = listing_id::text
    and split_part(storage_path, '/', 3) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.webp$'
    and storage_path ~ '^[^/]+/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.webp$'
    and storage_path !~ '(^/|(^|/)\.\.(/|$))'
    and exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and listing.seller_id = split_part(storage_path, '/', 1)
    )
  );

-- Make `(listing_id, position)` deferrable so swapping primary image order
-- succeeds atomically in a single upsert without deleting existing image rows.
alter table public.listing_images
  drop constraint if exists listing_images_listing_id_position_key;
alter table public.listing_images
  add constraint listing_images_listing_id_position_key
  unique (listing_id, position)
  deferrable initially deferred;

-- 4. Narrow administrator Storage policies for private `product-images` bucket
drop policy if exists "admins read all product image objects" on storage.objects;
create policy "admins read all product image objects"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'product-images'
    and (select public.is_thrifted_admin()) is true
  );

drop policy if exists "admins delete any product image objects" on storage.objects;
create policy "admins delete any product image objects"
  on storage.objects for delete to anon, authenticated
  using (
    bucket_id = 'product-images'
    and name ~ '^[^/]+/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.webp$'
    and name !~ '(^/|(^|/)\.\.(/|$))'
    and (select public.is_thrifted_admin()) is true
  );

commit;
