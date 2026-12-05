begin;

create or replace function public.is_thrifted_firebase_jwt()
returns boolean
language sql
stable
set search_path = ''
as $$
  select
    nullif(btrim(auth.jwt()->>'sub'), '') is not null
    and auth.jwt()->>'iss' = 'https://securetoken.google.com/thrifted-173b8'
    and auth.jwt()->>'aud' = 'thrifted-173b8';
$$;

grant execute on function public.is_thrifted_firebase_jwt() to anon, authenticated;

grant select, insert, update on public.profiles to anon;
grant insert, update, delete on public.seller_profiles to anon;
grant insert, update, delete on public.listings to anon;
grant insert, update, delete on public.listing_images to anon;
grant insert, delete on public.favorites to anon;
grant select, insert, update, delete on public.addresses to anon;
grant select, insert, update on public.notification_preferences to anon;
grant insert, update, delete on storage.objects to anon;

drop policy "firebase thrifted issuer is required for private tables"
  on public.profiles;
create policy "firebase thrifted issuer is required for private tables"
  on public.profiles as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

drop policy "firebase thrifted issuer is required for seller profiles"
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

drop policy "firebase thrifted issuer is required for listings"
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

drop policy "firebase thrifted issuer is required for listing images"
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

drop policy "firebase thrifted issuer is required for favorites"
  on public.favorites;
create policy "firebase thrifted issuer is required for favorites"
  on public.favorites as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

drop policy "firebase thrifted issuer is required for addresses"
  on public.addresses;
create policy "firebase thrifted issuer is required for addresses"
  on public.addresses as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

drop policy "firebase thrifted issuer is required for notification preferences"
  on public.notification_preferences;
create policy "firebase thrifted issuer is required for notification preferences"
  on public.notification_preferences as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

drop policy "users read own profile" on public.profiles;
create policy "users read own profile"
  on public.profiles for select to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and id = (select auth.jwt()->>'sub')
  );
drop policy "users create own profile" on public.profiles;
create policy "users create own profile"
  on public.profiles for insert to anon, authenticated
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and id = (select auth.jwt()->>'sub')
  );
drop policy "users update own profile" on public.profiles;
create policy "users update own profile"
  on public.profiles for update to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and id = (select auth.jwt()->>'sub')
  )
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and id = (select auth.jwt()->>'sub')
  );

drop policy "users create own seller profile" on public.seller_profiles;
create policy "users create own seller profile"
  on public.seller_profiles for insert to anon, authenticated
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and user_id = (select auth.jwt()->>'sub')
  );
drop policy "users update own seller profile" on public.seller_profiles;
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
drop policy "users remove own seller profile" on public.seller_profiles;
create policy "users remove own seller profile"
  on public.seller_profiles for delete to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and user_id = (select auth.jwt()->>'sub')
  );

drop policy "sellers read own listings" on public.listings;
create policy "sellers read own listings"
  on public.listings for select to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and seller_id = (select auth.jwt()->>'sub')
  );
drop policy "sellers create own listings" on public.listings;
create policy "sellers create own listings"
  on public.listings for insert to anon, authenticated
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and seller_id = (select auth.jwt()->>'sub')
  );
drop policy "sellers update own listings" on public.listings;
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
drop policy "sellers remove own listings" on public.listings;
create policy "sellers remove own listings"
  on public.listings for delete to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and seller_id = (select auth.jwt()->>'sub')
  );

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
            (select public.is_thrifted_firebase_jwt()) is true
            and listing.seller_id = (select auth.jwt()->>'sub')
          )
        )
    )
  );
drop policy "sellers add images to own listings" on public.listing_images;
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
drop policy "sellers update images on own listings" on public.listing_images;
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
drop policy "sellers remove images from own listings" on public.listing_images;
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

drop policy "users manage own favorites" on public.favorites;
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
drop policy "users manage own addresses" on public.addresses;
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
drop policy "users manage own notification preferences"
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

drop policy "read own or published product image objects"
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

drop policy "sellers upload to own listing image paths"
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

drop policy "sellers update own listing image objects"
  on storage.objects;
create policy "sellers update own listing image objects"
  on storage.objects for update to anon, authenticated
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
  on storage.objects for delete to anon, authenticated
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

commit;
