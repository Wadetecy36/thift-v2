drop policy "sellers update own listing image objects" on storage.objects;

create policy "sellers update own listing image objects"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = (select auth.jwt()->>'sub')
    and (select auth.jwt()->>'role') = 'authenticated'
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
    and (select auth.jwt()->>'role') = 'authenticated'
    and (select public.is_thrifted_firebase_jwt()) is true
    and exists (
      select 1
      from public.listings as listing
      where listing.id::text = (storage.foldername(name))[2]
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );
