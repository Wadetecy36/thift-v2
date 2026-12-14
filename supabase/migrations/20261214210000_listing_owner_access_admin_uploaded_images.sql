begin;

drop policy if exists "read own or published product image objects" on storage.objects;
create policy "read own or published product image objects"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'product-images'
    and (
      (
        (storage.foldername(name))[1] = (select auth.jwt()->>'sub')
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

drop policy if exists "sellers update own listing image objects" on storage.objects;
create policy "sellers update own listing image objects"
  on storage.objects for update to anon, authenticated
  using (
    bucket_id = 'product-images'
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

drop policy if exists "sellers delete own listing image objects" on storage.objects;
create policy "sellers delete own listing image objects"
  on storage.objects for delete to anon, authenticated
  using (
    bucket_id = 'product-images'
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
