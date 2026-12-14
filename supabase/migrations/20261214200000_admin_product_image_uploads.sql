begin;

drop policy if exists "sellers upload to own listing image paths" on storage.objects;
create policy "sellers upload to own listing image paths"
  on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'product-images'
    and owner_id = (select auth.jwt()->>'sub')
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
         and listing.seller_id = (storage.foldername(name))[1]
         and image.storage_path = name
         and (
           listing.seller_id = (select auth.jwt()->>'sub')
           or (select public.is_thrifted_admin()) is true
         )
    )
  );

commit;
