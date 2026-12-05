drop policy "published listing images or own images are readable"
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
            listing.seller_id = (select auth.jwt()->>'sub')
            and (select public.is_thrifted_firebase_jwt()) is true
          )
        )
    )
  );

drop policy "sellers add images to own listings"
  on public.listing_images;

create policy "sellers add images to own listings"
  on public.listing_images for insert to authenticated
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and split_part(storage_path, '/', 1) = (select auth.jwt()->>'sub')
    and split_part(storage_path, '/', 2) = listing_id::text
    and split_part(storage_path, '/', 3) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.webp$'
    and storage_path !~ '(^/|(^|/)\.\.(/|$))'
    and exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );

drop policy "sellers update images on own listings"
  on public.listing_images;

create policy "sellers update images on own listings"
  on public.listing_images for update to authenticated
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
    and storage_path !~ '(^/|(^|/)\.\.(/|$))'
    and exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );

drop policy "read own or published product image objects"
  on storage.objects;

create policy "read own or published product image objects"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'product-images'
    and (
      (
        (storage.foldername(name))[1] = (select auth.jwt()->>'sub')
        and (select public.is_thrifted_firebase_jwt()) is true
      )
      or exists (
        select 1
        from public.listings as listing
        where listing.id::text = (storage.foldername(name))[2]
          and listing.seller_id = (storage.foldername(name))[1]
          and listing.status = 'published'
          and listing.stock > 0
      )
    )
  );

drop policy "sellers upload to own listing image paths"
  on storage.objects;

create policy "sellers upload to own listing image paths"
  on storage.objects for insert to authenticated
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

drop policy "sellers update own listing image objects"
  on storage.objects;

create policy "sellers update own listing image objects"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'product-images'
    and owner_id = (select auth.jwt()->>'sub')
    and (storage.foldername(name))[1] = (select auth.jwt()->>'sub')
    and name ~ '^[^/]+/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.webp$'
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

drop policy "sellers delete own listing image objects"
  on storage.objects;

create policy "sellers delete own listing image objects"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-images'
    and owner_id = (select auth.jwt()->>'sub')
    and (storage.foldername(name))[1] = (select auth.jwt()->>'sub')
    and name ~ '^[^/]+/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.webp$'
    and (select public.is_thrifted_firebase_jwt()) is true
    and exists (
      select 1
      from public.listings as listing
      where listing.id::text = (storage.foldername(name))[2]
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );
