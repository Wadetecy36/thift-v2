begin;

create extension if not exists pgtap with schema extensions;
select plan(37);

-- Helper functions (SECURITY INVOKER so RLS executes under the active role/JWT)
create or replace function pg_temp.try_r2_image_insert(
  target_id uuid,
  target_listing_id uuid,
  target_storage_path text,
  target_position smallint
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.listing_images (id, listing_id, storage_path, position)
  values (target_id, target_listing_id, target_storage_path, target_position);
  return 1;
exception
  when insufficient_privilege or check_violation then
    return 0;
end;
$$;

create or replace function pg_temp.try_r2_image_update(
  target_id uuid,
  target_storage_path text,
  target_position smallint default null
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.listing_images
  set storage_path = target_storage_path,
      position = coalesce(target_position, position)
  where id = target_id;
  if found then
    return 1;
  end if;
  return 0;
exception
  when insufficient_privilege or check_violation then
    return 0;
end;
$$;

create or replace function pg_temp.try_r2_image_delete(target_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.listing_images
  where id = target_id;
  if found then
    return 1;
  end if;
  return 0;
exception
  when insufficient_privilege then
    return 0;
end;
$$;

-- Seed isolated fixtures as superuser
insert into public.profiles (id, full_name, phone, default_location)
values
  ('firebase-r2-seller-a', 'R2 Seller A', '+233245551001', 'Accra'),
  ('firebase-r2-seller-b', 'R2 Seller B', '+233245551002', 'Kumasi');

insert into public.seller_profiles (user_id, shop_name, location)
values
  ('firebase-r2-seller-a', 'R2 Shop A', 'Accra'),
  ('firebase-r2-seller-b', 'R2 Shop B', 'Kumasi');

insert into public.seller_users (firebase_uid, is_active)
values
  ('firebase-r2-seller-a', true),
  ('firebase-r2-seller-b', true);

insert into public.listings (
  id,
  seller_id,
  category_id,
  title,
  description,
  gender,
  price_pesewas,
  condition,
  size,
  location,
  delivery_option,
  status,
  stock
)
values
  (
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-a',
    (select id from public.categories where slug = 'vintage'),
    'R2 Published Listing A',
    'Published listing used to verify R2 and legacy listing_images RLS.',
    'Unisex',
    18000,
    'Slightly used',
    'M',
    'Accra',
    'Pickup only',
    'published',
    1
  ),
  (
    '10000000-0000-4000-8000-000000000002',
    'firebase-r2-seller-b',
    (select id from public.categories where slug = 'vintage'),
    'R2 Draft Listing B',
    'Draft listing used to verify cross-seller isolation and admin access.',
    'Unisex',
    21000,
    'Used',
    'L',
    'Kumasi',
    'Pickup only',
    'draft',
    1
  );

-- Pre-existing legacy record must remain readable
insert into public.listing_images (id, listing_id, storage_path, position)
values (
  '11111111-1111-4111-8111-111111111110',
  '10000000-0000-4000-8000-000000000001',
  'firebase-r2-seller-a/10000000-0000-4000-8000-000000000001/11111111-1111-4111-8111-111111111110.webp',
  0
);

-- 1. Verify pg_policies has zero permissive issuer-only bypass policies
select is(
  (select count(*)::integer
   from pg_policies
   where schemaname = 'public'
     and tablename = 'listing_images'
     and policyname like 'firebase issuer is required%'
     and permissive = 'PERMISSIVE'),
  0,
  'no permissive issuer-only bypass policies exist on public.listing_images'
);
select is(
  (select count(*)::integer
   from pg_policies
   where schemaname = 'public'
     and tablename = 'listing_images'
     and policyname in (
       'firebase issuer is required for listing image inserts',
       'firebase issuer is required for listing image updates',
       'firebase issuer is required for listing image deletes'
     )
     and permissive = 'RESTRICTIVE'),
  3,
  'all three firebase issuer policies on public.listing_images are strictly RESTRICTIVE'
);

-- 2. Unauthenticated anon reads published legacy record only and cannot write
set local role anon;
select set_config('request.jwt.claims', '', true);

select is(
  (select count(*)::integer
   from public.listing_images
   where listing_id = '10000000-0000-4000-8000-000000000001'),
  1,
  'unauthenticated anon can read legacy image on published in-stock listing'
);
select is(
  (select count(*)::integer
   from public.listing_images
   where listing_id = '10000000-0000-4000-8000-000000000002'),
  0,
  'unauthenticated anon cannot read images on draft listings'
);
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111111',
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-a/listings/11111111-1111-4111-8111-111111111111.webp',
    1::smallint
  ),
  0,
  'unauthenticated anon cannot insert into public.listing_images'
);
select is(
  pg_temp.try_r2_image_delete('11111111-1111-4111-8111-111111111110'),
  0,
  'unauthenticated anon cannot delete from public.listing_images'
);

-- 3. Wrong issuer JWT rejected even when sub matches listing owner
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-r2-seller-a","iss":"https://evil.example/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111111',
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-a/listings/11111111-1111-4111-8111-111111111111.webp',
    1::smallint
  ),
  0,
  'wrong Firebase issuer cannot insert R2 listing image'
);

-- 4. Authenticated seller A: valid .jpg, .png, .webp inserts accepted; cross-seller/malformed rejected
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-r2-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);

select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111111',
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-a/listings/11111111-1111-4111-8111-111111111111.jpg',
    1::smallint
  ),
  1,
  'seller can insert valid R2 .jpg key for own listing'
);
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111112',
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-a/listings/11111111-1111-4111-8111-111111111112.png',
    2::smallint
  ),
  1,
  'seller can insert valid R2 .png key for own listing'
);
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111113',
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-a/listings/11111111-1111-4111-8111-111111111113.webp',
    3::smallint
  ),
  1,
  'seller can insert valid R2 .webp key for own listing'
);

-- Cross-listing & cross-UID rejections
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111114',
    '10000000-0000-4000-8000-000000000002',
    'firebase-r2-seller-a/listings/11111111-1111-4111-8111-111111111114.webp',
    1::smallint
  ),
  0,
  'seller cannot insert valid R2 key into another sellers listing'
);
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111114',
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-b/listings/11111111-1111-4111-8111-111111111114.webp',
    4::smallint
  ),
  0,
  'seller cannot insert R2 key with another users UID into own listing'
);

-- Invalid extensions, traversal, backslash, leading/trailing slash, extra segments, wrong purpose
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111114',
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-a/listings/11111111-1111-4111-8111-111111111114.gif',
    4::smallint
  ),
  0,
  'seller cannot insert disallowed .gif extension'
);
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111114',
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-a/listings/11111111-1111-4111-8111-111111111114.jpeg',
    4::smallint
  ),
  0,
  'seller cannot insert disallowed .jpeg extension'
);
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111114',
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-a/listings/11111111-1111-4111-8111-111111111114.JPG',
    4::smallint
  ),
  0,
  'seller cannot insert uppercase .JPG extension'
);
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111114',
    '10000000-0000-4000-8000-000000000001',
    '/firebase-r2-seller-a/listings/11111111-1111-4111-8111-111111111114.webp',
    4::smallint
  ),
  0,
  'seller cannot insert key with leading slash'
);
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111114',
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-a/listings/../11111111-1111-4111-8111-111111111114.webp',
    4::smallint
  ),
  0,
  'seller cannot insert key with path traversal'
);
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111114',
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-a\listings\11111111-1111-4111-8111-111111111114.webp',
    4::smallint
  ),
  0,
  'seller cannot insert key containing backslashes'
);
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111114',
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-a/listings/11111111-1111-4111-8111-111111111114.webp/extra',
    4::smallint
  ),
  0,
  'seller cannot insert key with extra path segments'
);
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111114',
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-a/listings/11111111-1111-4111-8111-111111111114.webp/',
    4::smallint
  ),
  0,
  'seller cannot insert key with trailing slash'
);
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111114',
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-a/avatars/11111111-1111-4111-8111-111111111114.webp',
    4::smallint
  ),
  0,
  'seller cannot insert non-listings purpose prefix into listing_images'
);
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111114',
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-a/listings/not-a-uuid.webp',
    4::smallint
  ),
  0,
  'seller cannot insert non-UUID object filename'
);
select is(
  pg_temp.try_r2_image_insert(
    '11111111-1111-4111-8111-111111111114',
    '10000000-0000-4000-8000-000000000001',
    'firebase-r2-seller-a/10000000-0000-4000-8000-000000000001/11111111-1111-4111-8111-111111111114.webp',
    4::smallint
  ),
  0,
  'seller cannot insert old legacy path format'
);

-- 5. Cross-seller UPDATE & DELETE isolation (authenticated non-owner Seller B)
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-r2-seller-b","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_r2_image_update(
    '11111111-1111-4111-8111-111111111111',
    'firebase-r2-seller-b/listings/11111111-1111-4111-8111-111111111111.webp'
  ),
  0,
  'non-owner valid Firebase user cannot update another sellers listing image'
);
select is(
  pg_temp.try_r2_image_delete('11111111-1111-4111-8111-111111111111'),
  0,
  'non-owner valid Firebase user cannot delete another sellers listing image'
);

-- 6. Seller A UPDATE validation and DELETE on own listing images
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-r2-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_r2_image_update(
    '11111111-1111-4111-8111-111111111111',
    'firebase-r2-seller-a/listings/11111111-1111-4111-8111-111111111119.gif'
  ),
  0,
  'seller cannot update own listing image to an invalid extension'
);
select is(
  pg_temp.try_r2_image_update(
    '11111111-1111-4111-8111-111111111111',
    'firebase-r2-seller-b/listings/11111111-1111-4111-8111-111111111119.webp'
  ),
  0,
  'seller cannot update own listing image to another users UID'
);
select is(
  pg_temp.try_r2_image_update(
    '11111111-1111-4111-8111-111111111111',
    'firebase-r2-seller-a/listings/11111111-1111-4111-8111-111111111119.webp'
  ),
  1,
  'seller can update own listing image to a valid R2 key'
);
select is(
  pg_temp.try_r2_image_delete('11111111-1111-4111-8111-111111111113'),
  1,
  'seller can delete own listing image'
);

-- 7. Public storefront reads work for both legacy and R2 listing images
select set_config('request.jwt.claims', '', true);
select is(
  (select count(*)::integer
   from public.listing_images
   where listing_id = '10000000-0000-4000-8000-000000000001'),
  3,
  'public anon reads both legacy and R2 images on published in-stock listing'
);

-- 8. Admin privileges with R2 key validation
select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from public.listing_images
   where listing_id in (
     '10000000-0000-4000-8000-000000000001',
     '10000000-0000-4000-8000-000000000002'
   )),
  3,
  'admin can read all listing images including draft listings'
);
select is(
  pg_temp.try_r2_image_insert(
    '22222222-2222-4222-8222-222222222221',
    '10000000-0000-4000-8000-000000000002',
    'DXKaXE98rVNVhAgPApxIZDdNgNJ2/listings/22222222-2222-4222-8222-222222222221.jpg',
    0::smallint
  ),
  1,
  'admin can insert R2 image key under own admin UID for any listing'
);
select is(
  pg_temp.try_r2_image_insert(
    '22222222-2222-4222-8222-222222222222',
    '10000000-0000-4000-8000-000000000002',
    'firebase-r2-seller-b/listings/22222222-2222-4222-8222-222222222222.png',
    1::smallint
  ),
  1,
  'admin can insert R2 image key under listing owner UID'
);
select is(
  pg_temp.try_r2_image_insert(
    '22222222-2222-4222-8222-222222222223',
    '10000000-0000-4000-8000-000000000002',
    'unrelated-uid/listings/22222222-2222-4222-8222-222222222223.webp',
    2::smallint
  ),
  0,
  'admin cannot insert R2 key belonging to neither admin nor listing owner'
);
select is(
  pg_temp.try_r2_image_insert(
    '22222222-2222-4222-8222-222222222223',
    '10000000-0000-4000-8000-000000000002',
    'DXKaXE98rVNVhAgPApxIZDdNgNJ2/listings/22222222-2222-4222-8222-222222222223.svg',
    2::smallint
  ),
  0,
  'admin cannot insert disallowed extension into listing_images'
);
select is(
  pg_temp.try_r2_image_update(
    '22222222-2222-4222-8222-222222222221',
    'DXKaXE98rVNVhAgPApxIZDdNgNJ2/listings/22222222-2222-4222-8222-222222222229.webp',
    2::smallint
  ),
  1,
  'admin can update R2 listing image on another sellers listing'
);
select is(
  pg_temp.try_r2_image_delete('22222222-2222-4222-8222-222222222222'),
  1,
  'admin can delete listing image on another sellers listing'
);

select * from finish();
rollback;
