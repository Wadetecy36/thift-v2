begin;

create or replace function public.enforce_listing_image_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  existing_image_count bigint;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.listing_id::text, 0)
  );

  select count(*)
    into existing_image_count
    from public.listing_images as image
   where image.listing_id = new.listing_id
     and image.id <> new.id;

  if existing_image_count >= 5 then
    raise exception 'A listing can have no more than five images.'
      using errcode = '23514',
            constraint = 'listing_images_max_five_per_listing';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_listing_image_limit() from public, anon, authenticated;

drop trigger if exists enforce_listing_image_limit on public.listing_images;
create trigger enforce_listing_image_limit
  before insert or update on public.listing_images
  for each row
  execute function public.enforce_listing_image_limit();

drop policy if exists "sellers upload to own listing image paths" on storage.objects;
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
        join public.listing_images as image
          on image.listing_id = listing.id
       where listing.id::text = (storage.foldername(name))[2]
         and listing.seller_id = (select auth.jwt()->>'sub')
         and image.storage_path = name
    )
  );

drop policy if exists "read own or published product image objects" on storage.objects;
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
            from public.listing_images as image
            join public.listings as listing
              on listing.id = image.listing_id
           where image.storage_path = name
             and listing.id::text = (storage.foldername(name))[2]
             and listing.seller_id = (storage.foldername(name))[1]
             and listing.status = 'published'
             and listing.stock > 0
        )
      )
    )
  );

commit;
