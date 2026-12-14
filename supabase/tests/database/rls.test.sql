begin;

create extension if not exists pgtap with schema extensions;
select plan(99);

create or replace function pg_temp.try_upsert_listing_cost(
  target_listing_id uuid,
  acq_pesewas integer,
  clean_pesewas integer
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.listing_costs (
    listing_id,
    acquisition_cost_pesewas,
    cleaning_repair_cost_pesewas,
    currency
  )
  values (target_listing_id, acq_pesewas, clean_pesewas, 'GHS')
  on conflict (listing_id) do update
    set acquisition_cost_pesewas = excluded.acquisition_cost_pesewas,
        cleaning_repair_cost_pesewas = excluded.cleaning_repair_cost_pesewas;
  return 1;
exception
  when insufficient_privilege then
    return 0;
end;
$$;

create or replace function pg_temp.try_insert_cross_seller_profile()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.seller_profiles (user_id, shop_name, location)
  values ('firebase-seller-b', 'Unauthorized Shop', 'Kumasi');
  return 1;
exception
  when insufficient_privilege then
    return 0;
end;
$$;

create or replace function pg_temp.try_insert_profile(
  target_id text,
  target_name text,
  target_email text
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (target_id, target_name, target_email);
  return 1;
exception
  when insufficient_privilege then
    return 0;
end;
$$;

create or replace function pg_temp.try_update_profile_email(
  target_id text,
  target_email text
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.profiles
  set email = target_email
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

create or replace function pg_temp.try_update_profile_bio(
  target_id text,
  target_bio text
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.profiles
  set bio = target_bio
  where id = target_id;
  return 0;
exception
  when check_violation then
    return 1;
end;
$$;

create or replace function pg_temp.try_insert_cross_listing()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.listings (
    seller_id,
    category_id,
    title,
    description,
    gender,
    price_pesewas,
    condition,
    size,
    location,
    delivery_option
  )
  values (
    'firebase-seller-b',
    (select id from public.categories where slug = 'vintage'),
    'Unauthorized seller listing',
    'A listing that Firebase seller A must not create.',
    'Unisex',
    22000,
    'New',
    'L',
    'Kumasi',
    'Pickup only'
  );
  return 1;
exception
  when insufficient_privilege then
    return 0;
end;
$$;

create or replace function pg_temp.try_insert_cross_favorite()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.favorites (user_id, listing_id)
  values ('firebase-seller-b', '20000000-0000-0000-0000-000000000001');
  return 1;
exception
  when insufficient_privilege then
    return 0;
end;
$$;

create or replace function pg_temp.try_delete_cross_listing()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.listings
  where id = '20000000-0000-0000-0000-000000000002';
  if found then
    return 1;
  end if;
  return 0;
exception
  when insufficient_privilege then
    return 0;
end;
$$;

create or replace function pg_temp.try_storage_insert(
  target_name text,
  target_owner_id text
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('product-images', target_name, target_owner_id, '{"mimetype":"image/webp"}'::jsonb);
  return 1;
exception
  when insufficient_privilege then
    return 0;
end;
$$;

create or replace function pg_temp.try_listing_image_insert(
  target_listing_id uuid,
  target_storage_path text
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.listing_images (listing_id, storage_path, position)
  values (target_listing_id, target_storage_path, 4);
  return 1;
exception
  when insufficient_privilege then
    return 0;
  when check_violation then
    return 0;
end;
$$;

create or replace function pg_temp.try_storage_delete(target_name text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects
  where bucket_id = 'product-images'
    and name = target_name;
  if found then
    return 1;
  end if;
  return 0;
exception
  when insufficient_privilege then
    return 0;
end;
$$;

create or replace function pg_temp.try_storage_update(target_name text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update storage.objects
  set metadata = '{"mimetype":"image/webp","test":"updated"}'::jsonb
  where bucket_id = 'product-images'
    and name = target_name;
  if found then
    return 1;
  end if;
  return 0;
exception
  when insufficient_privilege then
    return 0;
end;
$$;

create or replace function pg_temp.try_insert_admin(target_uid text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.admin_users (firebase_uid, role, is_active)
  values (target_uid, 'super_admin', true);
  return 1;
exception
  when insufficient_privilege then
    return 0;
end;
$$;

create or replace function pg_temp.try_update_admin(target_uid text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.admin_users
  set is_active = false
  where firebase_uid = target_uid;
  if found then
    return 1;
  end if;
  return 0;
exception
  when insufficient_privilege then
    return 0;
end;
$$;

create or replace function pg_temp.try_delete_admin(target_uid text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.admin_users
  where firebase_uid = target_uid;
  if found then
    return 1;
  end if;
  return 0;
exception
  when insufficient_privilege then
    return 0;
end;
$$;

insert into public.profiles (id, full_name, phone, default_location)
values
  ('firebase-seller-a', 'Seller A', '+233245550001', 'Accra'),
  ('firebase-seller-b', 'Seller B', '+233245550002', 'Kumasi');

insert into public.seller_profiles (user_id, shop_name, location)
values
  ('firebase-seller-a', 'Shop A', 'Accra'),
  ('firebase-seller-b', 'Shop B', 'Kumasi');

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
    '20000000-0000-0000-0000-000000000001',
    'firebase-seller-a',
    (select id from public.categories where slug = 'vintage'),
    'Published listing',
    'A published sample listing for RLS tests.',
    'Unisex',
    12500,
    'Used',
    'M',
    'Accra',
    'Pickup only',
    'published',
    1
  ),
  (
    '20000000-0000-0000-0000-000000000002',
    'firebase-seller-b',
    (select id from public.categories where slug = 'vintage'),
    'Private draft listing',
    'A private draft sample listing for RLS tests.',
    'Unisex',
    15000,
    'Used',
    'M',
    'Kumasi',
    'Pickup only',
    'draft',
    1
  );

insert into public.listing_images (
  id,
  listing_id,
  storage_path,
  position
)
values (
  '40000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000001',
  'firebase-seller-a/20000000-0000-0000-0000-000000000001/40000000-0000-0000-0000-000000000001.webp',
  0
), (
  '50000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000002',
  'firebase-seller-b/20000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-000000000001.webp',
  0
);

insert into storage.objects (
  bucket_id,
  name,
  owner_id,
  metadata
)
values
  (
    'product-images',
    'firebase-seller-a/20000000-0000-0000-0000-000000000001/40000000-0000-0000-0000-000000000001.webp',
    'firebase-seller-a',
    '{"mimetype":"image/webp"}'::jsonb
  ),
  (
    'product-images',
    'firebase-seller-b/20000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-000000000001.webp',
    'firebase-seller-b',
    '{"mimetype":"image/webp"}'::jsonb
  ),
  (
    'product-images',
    'firebase-seller-a/20000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000002.webp',
    'firebase-seller-a',
    '{"mimetype":"image/webp"}'::jsonb
  );

insert into public.addresses (
  id,
  user_id,
  recipient_name,
  phone,
  location,
  address
)
values (
  '30000000-0000-0000-0000-000000000001',
  'firebase-seller-a',
  'Seller A',
  '+233245550001',
  'Accra',
  'Test street address'
);

insert into public.notification_preferences (user_id, marketing_emails)
values ('firebase-seller-a', false);

set local role anon;
select is(
  pg_temp.try_insert_cross_listing(),
  0,
  'unauthenticated anon cannot create listings'
);
select is(
  pg_temp.try_insert_profile('visitor-profile', 'Visitor Profile', null),
  0,
  'unauthenticated anon cannot create a private profile'
);
select is(
  pg_temp.try_storage_insert(
    'firebase-seller-a/20000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000009.webp',
    'firebase-seller-a'
  ),
  0,
  'unauthenticated anon cannot upload storage objects'
);
select is(
  (select count(*)::integer from public.listings),
  1,
  'anon sees only published available listings'
);
select is(
  (select count(*)::integer from public.profiles),
  0,
  'anon cannot read private profiles'
);
select is(
  (select count(*)::integer from public.seller_profiles),
  2,
  'anon can read public seller profiles'
);
select is(
  (select count(*)::integer from public.addresses),
  0,
  'anon cannot read addresses'
);
select is(
  (select count(*)::integer
   from storage.objects
   where bucket_id = 'product-images'
     and name = 'firebase-seller-a/20000000-0000-0000-0000-000000000001/40000000-0000-0000-0000-000000000001.webp'),
  1,
  'anon can read published listing image objects'
);
select is(
  (select count(*)::integer
   from storage.objects
   where bucket_id = 'product-images'
     and name = 'firebase-seller-a/20000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000002.webp'),
  0,
  'anon cannot read an unlinked object under a published listing'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);

select is(
  (select count(*)::integer from public.profiles where id = 'firebase-seller-a'),
  1,
  'Firebase seller A can read own profile'
);
select is(
  (select count(*)::integer from public.profiles where id = 'firebase-seller-b'),
  0,
  'Firebase seller A cannot read seller B profile'
);

update public.profiles
set full_name = 'Unauthorized Name'
where id = 'firebase-seller-b';
select is(
  (select count(*)::integer
   from public.profiles
   where id = 'firebase-seller-b'
     and full_name = 'Unauthorized Name'),
  0,
  'a Firebase user cannot modify another profile'
);
update public.profiles
set full_name = 'Seller A Updated'
where id = 'firebase-seller-a';
select is(
  (select count(*)::integer
   from public.profiles
   where id = 'firebase-seller-a'
     and full_name = 'Seller A Updated'),
  1,
  'a Firebase user can update their own profile'
);
update public.profiles
set bio = 'A personal profile bio.'
where id = 'firebase-seller-a';
select is(
  (select bio
   from public.profiles
   where id = 'firebase-seller-a'),
  'A personal profile bio.',
  'a Firebase user can persist their personal profile bio'
);
update public.profiles
set bio = repeat('x', 1000)
where id = 'firebase-seller-a';
select is(
  (select char_length(bio)::integer
   from public.profiles
   where id = 'firebase-seller-a'),
  1000,
  'profile bios can contain exactly 1000 characters'
);
select is(
  pg_temp.try_update_profile_bio('firebase-seller-a', repeat('x', 1001)),
  1,
  'profile bios longer than 1000 characters are rejected'
);
insert into public.profiles (id, full_name, email, avatar_url)
values (
  'firebase-seller-a',
  'Provider Name',
  null,
  null
)
on conflict (id) do nothing;
select is(
  (select full_name
   from public.profiles
   where id = 'firebase-seller-a'),
  'Seller A Updated',
  'profile synchronization conflict does not overwrite user-edited fields'
);
select ok(
  has_column_privilege('anon', 'public.profiles', 'full_name', 'UPDATE')
    and not has_column_privilege('anon', 'public.profiles', 'id', 'UPDATE'),
  'profile updates are limited to permitted user-editable columns'
);
select is(
  pg_temp.try_update_profile_email('firebase-seller-a', 'spoofed@example.com'),
  0,
  'a Firebase user cannot change profile email to a value outside their token'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-c","email":"seller-c@example.com","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);

insert into public.profiles (id, full_name, email, avatar_url)
values (
  'firebase-seller-c',
  'Seller C',
  'seller-c@example.com',
  'https://images.example.com/seller-c.webp'
);
select is(
  (select count(*)::integer
   from public.profiles
   where id = 'firebase-seller-c'
     and email = 'seller-c@example.com'
     and avatar_url = 'https://images.example.com/seller-c.webp'),
  1,
  'a Firebase user can create their own profile with matching email and avatar'
);

insert into public.seller_profiles (user_id, shop_name, location)
values ('firebase-seller-c', 'New Shop C', 'Accra');
select is(
  (select count(*)::integer
   from public.seller_profiles
   where user_id = 'firebase-seller-c'),
  1,
  'a Firebase user can create their own seller profile'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);

select is(
  pg_temp.try_insert_cross_seller_profile(),
  0,
  'a Firebase user cannot create another seller profile'
);

insert into public.listings (
  seller_id,
  category_id,
  title,
  description,
  gender,
  price_pesewas,
  condition,
  size,
  location,
  delivery_option
)
values (
  'firebase-seller-a',
  (select id from public.categories where slug = 'vintage'),
  'Seller-owned draft',
  'A new listing created by its Firebase owner.',
  'Unisex',
  22000,
  'New',
  'L',
  'Accra',
  'Pickup only'
);
select is(
  (select count(*)::integer
   from public.listings
   where title = 'Seller-owned draft'
     and seller_id = 'firebase-seller-a'),
  1,
  'a seller can create a listing for themselves'
);

select is(
  pg_temp.try_insert_cross_listing(),
  0,
  'a seller cannot create a listing for another seller'
);

update public.listings
set title = 'Unauthorized edit'
where id = '20000000-0000-0000-0000-000000000002';
select is(
  (select count(*)::integer
   from public.listings
   where id = '20000000-0000-0000-0000-000000000002'
     and title = 'Unauthorized edit'),
  0,
  'a seller cannot edit another seller listing'
);

select is(
  pg_temp.try_delete_cross_listing(),
  0,
  'a seller cannot delete another seller listing'
);

insert into public.favorites (user_id, listing_id)
values ('firebase-seller-a', '20000000-0000-0000-0000-000000000001');
select is(
  (select count(*)::integer
   from public.favorites
   where user_id = 'firebase-seller-a'),
  1,
  'a Firebase user can manage own favorites'
);

select is(
  pg_temp.try_insert_cross_favorite(),
  0,
  'a Firebase user cannot manage another users favorites'
);

select is(
  (select count(*)::integer
   from public.addresses
   where user_id = 'firebase-seller-a'),
  1,
  'a Firebase user can read own addresses'
);
select is(
  (select count(*)::integer
   from public.addresses
   where user_id = 'firebase-seller-b'),
  0,
  'a Firebase user cannot read another users addresses'
);

update public.notification_preferences
set marketing_emails = true
where user_id = 'firebase-seller-b';
select is(
  (select count(*)::integer
   from public.notification_preferences
   where user_id = 'firebase-seller-b'
     and marketing_emails = true),
  0,
  'a Firebase user cannot modify another users notification preferences'
);

select is(
  (select count(*)::integer
   from public.listing_images
   where listing_id = '20000000-0000-0000-0000-000000000001'),
  1,
  'a seller can read own listing image metadata'
);
select is(
  pg_temp.try_listing_image_insert(
    '20000000-0000-0000-0000-000000000001',
    'firebase-seller-b/20000000-0000-0000-0000-000000000002/60000000-0000-0000-0000-000000000001.webp'
  ),
  0,
  'a seller cannot attach another seller storage path to own listing metadata'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select ok(
  not ((current_setting('request.jwt.claims', true))::jsonb ? 'role'),
  'Firebase anon test token has no role claim'
);
select is(
  (select count(*)::integer
   from public.addresses
   where user_id = 'firebase-seller-a'),
  1,
  'Firebase token without role can read own addresses as anon'
);
select is(
  (select count(*)::integer
   from public.addresses
   where user_id = 'firebase-seller-b'),
  0,
  'Firebase token without role cannot read another users addresses'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"wrong-project"}',
  true
);
select is(
  (select count(*)::integer
   from public.addresses
   where user_id = 'firebase-seller-a'),
  0,
  'wrong Firebase audience is restricted'
);
select is(
  (select count(*)::integer
   from storage.objects
   where bucket_id = 'product-images'
     and name = 'firebase-seller-b/20000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-000000000001.webp'),
  0,
  'wrong Firebase audience cannot read another sellers private storage object'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://evil.example/issuer","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from public.profiles
   where id = 'firebase-seller-a'),
  0,
  'wrong Firebase issuer cannot read private profile'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from public.addresses
   where user_id = 'firebase-seller-a'),
  0,
  'missing Firebase subject cannot read private addresses'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-d","email":"seller-d@example.com","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_insert_profile('firebase-seller-d', 'Seller D', 'other@example.com'),
  0,
  'a Firebase user cannot create a profile with an email different from its token'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"  ","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from public.addresses
   where user_id = 'firebase-seller-a'),
  0,
  'empty Firebase subject cannot read private addresses'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);

insert into public.listing_images (id, listing_id, storage_path, position)
values (
  '60000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000001',
  'firebase-seller-a/20000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000001.webp',
  1
);
select is(
  (select count(*)::integer
   from public.listing_images
   where storage_path = 'firebase-seller-a/20000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000001.webp'),
  1,
  'listing owner can reserve an image path before upload'
);
select is(
  pg_temp.try_storage_insert(
    'firebase-seller-a/20000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000001.webp',
    'firebase-seller-a'
  ),
  1,
  'seller can upload to own listing image path'
);
select is(
  pg_temp.try_storage_insert(
    'firebase-seller-b/20000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-000000000001.webp',
    'firebase-seller-a'
  ),
  0,
  'seller cannot upload to another seller image path'
);
select is(
  pg_temp.try_storage_insert(
    'firebase-seller-a/20000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000002.webp',
    'firebase-seller-a'
  ),
  0,
  'seller cannot upload an object without a matching image reservation'
);
select is(
  pg_temp.try_storage_insert(
    'firebase-seller-a/20000000-0000-0000-0000-000000000001/not-a-uuid.webp',
    'firebase-seller-a'
  ),
  0,
  'seller cannot upload malformed storage path'
);
select is(
  pg_temp.try_storage_insert(
    'firebase-seller-a/20000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000003.webp',
    'firebase-seller-b'
  ),
  0,
  'seller cannot upload with another owner_id'
);
select is(
  pg_temp.try_storage_update(
    'firebase-seller-a/20000000-0000-0000-0000-000000000001/40000000-0000-0000-0000-000000000001.webp'
  ),
  1,
  'seller can update own listing image objects'
);
select is(
  pg_temp.try_storage_update(
    'firebase-seller-b/20000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-000000000001.webp'
  ),
  0,
  'seller cannot update another seller listing image objects'
);
select is(
  pg_temp.try_storage_update(
    'firebase-seller-a/99999999-9999-9999-9999-999999999999/60000000-0000-0000-0000-000000000001.webp'
  ),
  0,
  'seller cannot update objects for nonexistent listings'
);
select is(
  pg_temp.try_storage_update(
    'firebase-seller-a/../40000000-0000-0000-0000-000000000001.webp'
  ),
  0,
  'seller cannot update path-manipulated image objects'
);
insert into public.listing_images (id, listing_id, storage_path, position)
values
  (
    '60000000-0000-0000-0000-000000000003',
    '20000000-0000-0000-0000-000000000001',
    'firebase-seller-a/20000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000003.webp',
    2
  ),
  (
    '60000000-0000-0000-0000-000000000004',
    '20000000-0000-0000-0000-000000000001',
    'firebase-seller-a/20000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000004.webp',
    3
  ),
  (
    '60000000-0000-0000-0000-000000000005',
    '20000000-0000-0000-0000-000000000001',
    'firebase-seller-a/20000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000005.webp',
    4
  );
select is(
  pg_temp.try_listing_image_insert(
    '20000000-0000-0000-0000-000000000001',
    'firebase-seller-a/20000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000006.webp'
  ),
  0,
  'database rejects a sixth image reservation for one listing'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
insert into public.listing_images (id, listing_id, storage_path, position)
values (
  '70000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000002',
  'firebase-seller-b/20000000-0000-0000-0000-000000000002/70000000-0000-0000-0000-000000000001.webp',
  1
);
select is(
  (select count(*)::integer
   from public.listing_images
   where storage_path = 'firebase-seller-b/20000000-0000-0000-0000-000000000002/70000000-0000-0000-0000-000000000001.webp'),
  1,
  'authorized admin can reserve an image path on another sellers listing'
);
select is(
  pg_temp.try_storage_insert(
    'firebase-seller-b/20000000-0000-0000-0000-000000000002/70000000-0000-0000-0000-000000000001.webp',
    'DXKaXE98rVNVhAgPApxIZDdNgNJ2'
  ),
  1,
  'authorized admin can upload to another sellers reserved image path'
);
select is(
  (select owner_id
   from storage.objects
   where bucket_id = 'product-images'
     and name = 'firebase-seller-b/20000000-0000-0000-0000-000000000002/70000000-0000-0000-0000-000000000001.webp'),
  'DXKaXE98rVNVhAgPApxIZDdNgNJ2',
  'admin-uploaded object remains owned by the admin uploader'
);
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from storage.objects
   where bucket_id = 'product-images'
     and name = 'firebase-seller-b/20000000-0000-0000-0000-000000000002/70000000-0000-0000-0000-000000000001.webp'),
  0,
  'another seller cannot read the admin-uploaded object'
);
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-b","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from storage.objects
   where bucket_id = 'product-images'
     and name = 'firebase-seller-b/20000000-0000-0000-0000-000000000002/70000000-0000-0000-0000-000000000001.webp'),
  1,
  'listing owner can read an admin-uploaded object on a draft listing'
);
select is(
  pg_temp.try_storage_update(
    'firebase-seller-b/20000000-0000-0000-0000-000000000002/70000000-0000-0000-0000-000000000001.webp'
  ),
  1,
  'listing owner can update an admin-uploaded object'
);
select is(
  pg_temp.try_storage_delete(
    'firebase-seller-b/20000000-0000-0000-0000-000000000002/70000000-0000-0000-0000-000000000001.webp'
  ),
  1,
  'listing owner can delete an admin-uploaded object'
);
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);

select is(
  (select count(*)::integer
   from pg_policies
   where schemaname = 'storage'
     and tablename = 'objects'
     and policyname = 'sellers delete own listing image objects'
     and cmd = 'DELETE'
     and qual like '%auth.jwt()%sub%'
     and qual like '%is_thrifted_firebase_jwt()%'),
  1,
  'delete policy is restricted to own Firebase UID and listing owner'
);
select is(
  pg_temp.try_storage_delete(
    'firebase-seller-b/20000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-000000000001.webp'
  ),
  0,
  'seller cannot delete another seller image object'
);
select is(
  (select count(*)::integer
   from storage.objects
   where bucket_id = 'product-images'
     and name = 'firebase-seller-a/20000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000001.webp'),
  1,
  'listing owner can read their uploaded image object'
);
select is(
  pg_temp.try_storage_delete(
    'firebase-seller-a/20000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000001.webp'
  ),
  1,
  'seller can delete their own image object'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from storage.objects
   where bucket_id = 'product-images'
     and name = 'firebase-seller-b/20000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-000000000001.webp'),
  1,
  'authorized admin can read any product image object'
);
select is(
  pg_temp.try_storage_delete(
    'firebase-seller-b/20000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-000000000001.webp'
  ),
  1,
  'authorized admin can delete any product image object'
);
select set_config('request.jwt.claims', '{}', true);

reset role;
select is(
  (select public from storage.buckets where id = 'product-images'),
  false,
  'product image bucket is private'
);
select is(
  (select file_size_limit::bigint
   from storage.buckets
   where id = 'product-images'),
  5242880::bigint,
  'product image bucket enforces a 5 MiB limit'
);

-- Administrator authorization table and is_thrifted_admin() tests
select is(
  (select count(*)::integer
   from public.admin_users
   where firebase_uid = 'DXKaXE98rVNVhAgPApxIZDdNgNJ2'
     and role = 'super_admin'
     and is_active is true),
  1,
  'initial business owner Firebase UID is registered as an active super_admin'
);

set local role anon;
select is(
  public.is_thrifted_admin(),
  false,
  'unauthenticated anon is not an administrator'
);
select is(
  (select count(*)::integer from public.admin_users),
  0,
  'unauthenticated anon cannot read admin_users'
);
select is(
  pg_temp.try_insert_admin('unauthenticated-attacker'),
  0,
  'unauthenticated anon cannot insert into admin_users'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  public.is_thrifted_admin(),
  false,
  'ordinary authenticated Firebase user is not an administrator'
);
select is(
  (select count(*)::integer from public.admin_users),
  0,
  'ordinary authenticated Firebase user cannot read admin_users'
);
select is(
  pg_temp.try_insert_admin('firebase-seller-a'),
  0,
  'ordinary authenticated Firebase user cannot grant themselves admin permissions'
);
select is(
  pg_temp.try_update_admin('DXKaXE98rVNVhAgPApxIZDdNgNJ2'),
  0,
  'ordinary authenticated Firebase user cannot update admin_users'
);
select is(
  pg_temp.try_delete_admin('DXKaXE98rVNVhAgPApxIZDdNgNJ2'),
  0,
  'ordinary authenticated Firebase user cannot delete admin_users'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  public.is_thrifted_admin(),
  true,
  'registered initial administrator passes is_thrifted_admin()'
);
select is(
  (select count(*)::integer
   from public.admin_users
   where firebase_uid = 'DXKaXE98rVNVhAgPApxIZDdNgNJ2'),
  1,
  'registered administrator can read own active admin record'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://securetoken.google.com/thrifted-173b8","aud":"wrong-project"}',
  true
);
select is(
  public.is_thrifted_admin(),
  false,
  'registered administrator UID with wrong JWT audience fails is_thrifted_admin()'
);

-- Explicit anon-role JWT validation, privilege, and edge-case coverage
reset role;
set local role anon;
select set_config('request.jwt.claims', '', true);
select is(
  public.is_thrifted_firebase_jwt(),
  false,
  'unauthenticated anon gets strict false (not null) from is_thrifted_firebase_jwt()'
);
select is(
  (select count(*)::integer from public.categories),
  8,
  'unauthenticated anon can read active storefront categories'
);
select is(
  (select count(*)::integer from public.favorites),
  0,
  'unauthenticated anon cannot read private favorites'
);
select ok(
  has_table_privilege('anon', 'public.favorites', 'SELECT'),
  'anon role has explicit SELECT grant on public.favorites for Firebase-authenticated users'
);
select ok(
  not has_table_privilege('anon', 'public.categories', 'INSERT')
    and not has_table_privilege('anon', 'public.categories', 'UPDATE')
    and not has_table_privilege('anon', 'public.categories', 'DELETE'),
  'anon role has no write privileges on public.categories'
);
select ok(
  not has_table_privilege('anon', 'public.admin_users', 'INSERT')
    and not has_table_privilege('anon', 'public.admin_users', 'UPDATE')
    and not has_table_privilege('anon', 'public.admin_users', 'DELETE'),
  'anon role has no write privileges on public.admin_users'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select ok(
  not ((current_setting('request.jwt.claims', true))::jsonb ? 'role')
    and public.is_thrifted_firebase_jwt() is true,
  'registered owner JWT without role claim passes is_thrifted_firebase_jwt() under anon'
);
select is(
  pg_temp.try_insert_admin('second-admin-from-client'),
  0,
  'client role cannot insert rows into admin_users even with owner JWT'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://evil.example/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  public.is_thrifted_admin(),
  false,
  'registered administrator UID with wrong JWT issuer fails is_thrifted_admin()'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  public.is_thrifted_admin(),
  false,
  'missing JWT subject fails is_thrifted_admin()'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"   ","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  public.is_thrifted_admin(),
  false,
  'empty or whitespace JWT subject fails is_thrifted_admin()'
);

-- Live inventory internal cost ledger (`public.listing_costs`) and admin visibility tests
reset role;
set local role anon;
select set_config('request.jwt.claims', '', true);
select is(
  (select count(*)::integer from public.listing_costs),
  0,
  'unauthenticated anon cannot read public.listing_costs'
);
select is(
  pg_temp.try_upsert_listing_cost('20000000-0000-0000-0000-000000000001', 3500, 500),
  0,
  'unauthenticated anon cannot insert into public.listing_costs'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer from public.listing_costs),
  0,
  'ordinary Firebase user cannot read public.listing_costs even for own listing'
);
select is(
  pg_temp.try_upsert_listing_cost('20000000-0000-0000-0000-000000000001', 3500, 500),
  0,
  'ordinary Firebase user cannot insert or update public.listing_costs'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_upsert_listing_cost('20000000-0000-0000-0000-000000000001', 3500, 500),
  1,
  'registered administrator can insert public.listing_costs under anon role'
);
select is(
  (select acquisition_cost_pesewas
   from public.listing_costs
   where listing_id = '20000000-0000-0000-0000-000000000001'),
  3500,
  'registered administrator can read public.listing_costs'
);
select is(
  pg_temp.try_upsert_listing_cost('20000000-0000-0000-0000-000000000001', 3500, 750),
  1,
  'registered administrator can update public.listing_costs'
);
select is(
  (select count(*)::integer
   from public.listings
   where id = '20000000-0000-0000-0000-000000000002'),
  1,
  'registered administrator can read another sellers non-public listing'
);

select * from finish();
rollback;
