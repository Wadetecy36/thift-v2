begin;

create extension if not exists pgtap with schema extensions;
select plan(226);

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

create or replace function pg_temp.try_place_cod_order(
  target_idempotency_key uuid,
  target_items jsonb,
  target_delivery_address text default '12 Market Street, Accra'
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_order public.orders;
begin
  created_order := public.place_cod_order(
    target_idempotency_key,
    'Checkout Test Buyer',
    '0245550001',
    'Accra',
    target_delivery_address,
    null,
    target_items
  );
  return created_order.id;
exception
  when others then
    return null;
end;
$$;

create or replace function pg_temp.try_transition_order_status(
  target_order_id uuid,
  target_status text,
  cod_collected boolean default false
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  updated_order public.orders;
begin
  updated_order := public.transition_order_status(
    target_order_id,
    target_status,
    cod_collected
  );
  return updated_order.id;
exception
  when others then
    return null;
end;
$$;

create or replace function pg_temp.try_transition_seller_items(
  target_order_id uuid,
  target_status text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  updated_order public.orders;
begin
  updated_order := public.transition_seller_order_items(target_order_id, target_status);
  return updated_order.id;
exception
  when others then
    return null;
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

insert into public.seller_users (firebase_uid, is_active)
values
  ('firebase-seller-a', true),
  ('firebase-seller-b', true);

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

reset role;
insert into public.listing_images (id, listing_id, storage_path, position)
values (
  '60000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000001',
  'firebase-seller-a/20000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000001.webp',
  1
);
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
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
    'firebase-seller-a/listings/60000000-0000-0000-0000-000000000003.webp',
    2
  ),
  (
    '60000000-0000-0000-0000-000000000004',
    '20000000-0000-0000-0000-000000000001',
    'firebase-seller-a/listings/60000000-0000-0000-0000-000000000004.webp',
    3
  ),
  (
    '60000000-0000-0000-0000-000000000005',
    '20000000-0000-0000-0000-000000000001',
    'firebase-seller-a/listings/60000000-0000-0000-0000-000000000005.webp',
    4
  );
select is(
  pg_temp.try_listing_image_insert(
    '20000000-0000-0000-0000-000000000001',
    'firebase-seller-a/listings/60000000-0000-0000-0000-000000000006.webp'
  ),
  0,
  'database rejects a sixth image reservation for one listing'
);

reset role;
insert into public.listing_images (id, listing_id, storage_path, position)
values (
  '70000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000002',
  'firebase-seller-b/20000000-0000-0000-0000-000000000002/70000000-0000-0000-0000-000000000001.webp',
  1
);
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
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
  '{"sub":"firebase-ordinary-customer","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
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

-- Database-backed COD checkout, stock locking, history, and RLS
reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000001',
    '[{"listing_id":"20000000-0000-0000-0000-000000000001","quantity":1,"expected_unit_price_pesewas":12500}]'
  ) is not null,
  true,
  'COD checkout creates an order for a published listing'
);
select is(
  (select status from public.orders
   where customer_uid = 'firebase-seller-a'
     and idempotency_key = '80000000-0000-0000-0000-000000000001'),
  'pending',
  'new COD order starts pending'
);
select is(
  (select payment_method from public.orders
   where idempotency_key = '80000000-0000-0000-0000-000000000001'),
  'cash_on_delivery',
  'new order uses cash on delivery only'
);
select is(
  (select payment_status from public.orders
   where idempotency_key = '80000000-0000-0000-0000-000000000001'),
  'unpaid',
  'COD order is unpaid when placed'
);
select is(
  (select total_pesewas from public.orders
   where idempotency_key = '80000000-0000-0000-0000-000000000001'),
  15000::bigint,
  'COD total uses database listing price and server-calculated delivery fee'
);
select is(
  (select stock from public.listings
   where id = '20000000-0000-0000-0000-000000000001'),
  0::smallint,
  'successful checkout deducts stock atomically'
);
select is(
  (select product_name || ':' || unit_price_pesewas::text || ':' || seller_uid
   from public.order_items
   where order_id = (
     select id from public.orders
     where idempotency_key = '80000000-0000-0000-0000-000000000001'
   )),
  'Published listing:12500:firebase-seller-a',
  'order item stores immutable name, database price, and seller snapshots'
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000001',
    '[{"listing_id":"20000000-0000-0000-0000-000000000001","quantity":1,"expected_unit_price_pesewas":12500}]'
  ),
  (select id from public.orders
   where idempotency_key = '80000000-0000-0000-0000-000000000001'),
  'retrying the same idempotency key returns the existing order'
);
select is(
  (select stock from public.listings
   where id = '20000000-0000-0000-0000-000000000001'),
  0::smallint,
  'idempotent retry does not deduct stock twice'
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000001',
    '[{"listing_id":"20000000-0000-0000-0000-000000000001","quantity":1,"expected_unit_price_pesewas":12000}]'
  ),
  null::uuid,
  'reusing an idempotency key with changed item pricing is rejected'
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000001',
    '[{"listing_id":"20000000-0000-0000-0000-000000000001","quantity":2,"expected_unit_price_pesewas":12500}]'
  ),
  null::uuid,
  'reusing an idempotency key with changed quantity is rejected'
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000001',
    '[{"listing_id":"20000000-0000-0000-0000-000000000001","quantity":1,"expected_unit_price_pesewas":12500}]',
    '99 Changed Road, Accra'
  ),
  null::uuid,
  'reusing an idempotency key with changed delivery details is rejected'
);
select is(
  pg_temp.try_transition_order_status(
    (select id from public.orders
     where idempotency_key = '80000000-0000-0000-0000-000000000001'),
    'cancelled'
  ) is not null,
  true,
  'customer can cancel their not-yet-dispatched order'
);
select is(
  (select stock from public.listings
   where id = '20000000-0000-0000-0000-000000000001'),
  1::smallint,
  'cancellation restores stock'
);
select is(
  pg_temp.try_transition_order_status(
    (select id from public.orders
     where idempotency_key = '80000000-0000-0000-0000-000000000001'),
    'cancelled'
  ) is not null,
  true,
  'repeating cancellation is idempotent'
);
select is(
  (select stock from public.listings
   where id = '20000000-0000-0000-0000-000000000001'),
  1::smallint,
  'repeated cancellation does not restore stock twice'
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000002',
    '[{"listing_id":"20000000-0000-0000-0000-000000000001","quantity":2,"expected_unit_price_pesewas":12500}]'
  ),
  null::uuid,
  'checkout rejects insufficient stock'
);
select is(
  (select stock from public.listings
   where id = '20000000-0000-0000-0000-000000000001'),
  1::smallint,
  'insufficient-stock checkout leaves inventory unchanged'
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000003',
    '[{"listing_id":"20000000-0000-0000-0000-000000000002","quantity":1,"expected_unit_price_pesewas":15000}]'
  ),
  null::uuid,
  'checkout rejects an unpublished listing'
);
reset role;
select is(
  (select stock from public.listings
   where id = '20000000-0000-0000-0000-000000000002'),
  1::smallint,
  'unpublished listing checkout leaves its stock unchanged'
);
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000004',
    '[{"listing_id":"20000000-0000-0000-0000-000000000001","quantity":0,"expected_unit_price_pesewas":12500}]'
  ),
  null::uuid,
  'checkout rejects a zero quantity'
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000005',
    '[{"listing_id":"20000000-0000-0000-0000-000000000001","quantity":1,"expected_unit_price_pesewas":1}]'
  ),
  null::uuid,
  'client price manipulation is rejected and cannot change database pricing'
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000006',
    '[{"listing_id":"20000000-0000-0000-0000-000000000001","quantity":1,"expected_unit_price_pesewas":12500},{"listing_id":"20000000-0000-0000-0000-000000000002","quantity":1,"expected_unit_price_pesewas":15000}]'
  ),
  null::uuid,
  'multi-item checkout rejects the complete order if one listing is unpublished'
);
select is(
  (select stock from public.listings
   where id = '20000000-0000-0000-0000-000000000001'),
  1::smallint,
  'failed multi-item checkout rolls back earlier stock deductions'
);
select is(
  (select count(*)::integer from public.orders
   where idempotency_key in (
     '80000000-0000-0000-0000-000000000002',
     '80000000-0000-0000-0000-000000000003',
     '80000000-0000-0000-0000-000000000004',
     '80000000-0000-0000-0000-000000000005',
     '80000000-0000-0000-0000-000000000006'
   )),
  0,
  'rejected and rolled-back checkout attempts do not create order records'
);

reset role;
update public.listings
set status = 'published'
where id = '20000000-0000-0000-0000-000000000002';
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000007',
    '[{"listing_id":"20000000-0000-0000-0000-000000000002","quantity":1,"expected_unit_price_pesewas":15000}]'
  ) is not null,
  true,
  'customer can place an order containing another sellers listing'
);
select is(
  (select count(*)::integer
   from public.orders
   where idempotency_key = '80000000-0000-0000-0000-000000000001'),
  1,
  'customer can read their own order'
);
select is(
  (select count(*)::integer
   from public.order_items
   where order_id = (
     select id from public.orders
     where idempotency_key = '80000000-0000-0000-0000-000000000007'
   )),
  1,
  'customer can read all item snapshots for their own order'
);
select is(
  has_table_privilege('anon', 'public.orders', 'UPDATE'),
  false,
  'clients cannot update order status directly'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-b","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from public.orders
   where idempotency_key = '80000000-0000-0000-0000-000000000001'),
  0,
  'seller cannot read an unrelated order'
);
select is(
  (select count(*)::integer
   from public.order_items
   where order_id = (
     select id from public.orders
     where idempotency_key = '80000000-0000-0000-0000-000000000001'
   )),
  0,
  'seller cannot read unrelated order items'
);
select is(
  (select count(*)::integer
   from public.orders
   where idempotency_key = '80000000-0000-0000-0000-000000000007'),
  1,
  'seller can read an order containing their listing'
);
select is(
  (select count(*)::integer
   from public.order_items
   where order_id = (
     select id from public.orders
     where idempotency_key = '80000000-0000-0000-0000-000000000007'
   )
     and seller_uid = 'firebase-seller-b'),
  1,
  'seller can read only their own item snapshots'
);
select is(
  pg_temp.try_transition_order_status(
    (select id from public.orders
     where idempotency_key = '80000000-0000-0000-0000-000000000001'),
    'confirmed'
  ),
  null::uuid,
  'seller cannot change status on an unrelated order'
);
select is(
  pg_temp.try_transition_order_status(
    (select id from public.orders
     where idempotency_key = '80000000-0000-0000-0000-000000000007'),
    'confirmed'
  ) is not null,
  true,
  'seller can confirm an order containing only their own listings'
);
select is(
  pg_temp.try_transition_order_status(
    (select id from public.orders
     where idempotency_key = '80000000-0000-0000-0000-000000000007'),
    'processing'
  ) is not null,
  true,
  'seller can process their confirmed order'
);
select is(
  pg_temp.try_transition_order_status(
    (select id from public.orders
     where idempotency_key = '80000000-0000-0000-0000-000000000007'),
    'dispatched'
  ) is not null,
  true,
  'seller can dispatch their processing order'
);
select is(
  pg_temp.try_transition_order_status(
    (select id from public.orders
     where idempotency_key = '80000000-0000-0000-0000-000000000007'),
    'delivered'
  ),
  null::uuid,
  'unpaid COD order cannot be delivered without collection confirmation'
);
select is(
  (select status from public.orders
   where idempotency_key = '80000000-0000-0000-0000-000000000007'),
  'dispatched',
  'failed delivery transition leaves order dispatched'
);
select is(
  (select payment_status from public.orders
   where idempotency_key = '80000000-0000-0000-0000-000000000007'),
  'unpaid',
  'failed delivery transition leaves COD payment unpaid'
);
select is(
  pg_temp.try_transition_order_status(
    (select id from public.orders
     where idempotency_key = '80000000-0000-0000-0000-000000000007'),
    'delivered',
    true
  ) is not null,
  true,
  'authorized seller can complete delivery after confirming COD collection'
);
select is(
  (select status || ':' || payment_status from public.orders
   where idempotency_key = '80000000-0000-0000-0000-000000000007'),
  'delivered:paid',
  'COD is marked paid only during authorized delivery completion'
);
select is(
  (select count(*)::integer
   from public.order_status_events
   where order_id = (
     select id from public.orders
     where idempotency_key = '80000000-0000-0000-0000-000000000007'
   )
     and actor_uid = 'firebase-seller-b'
     and to_status in ('confirmed', 'processing', 'dispatched', 'delivered')),
  4,
  'order history records the actor and each seller status transition'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from public.orders
   where idempotency_key = '80000000-0000-0000-0000-000000000007'),
  0,
  'another customer cannot access the order'
);
select is(
  pg_temp.try_transition_order_status(
    (select id from public.orders
     where idempotency_key = '80000000-0000-0000-0000-000000000007'),
    'cancelled'
  ),
  null::uuid,
  'another customer cannot cancel the order'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_transition_order_status(
    (select id from public.orders
     where idempotency_key = '80000000-0000-0000-0000-000000000007'),
    'cancelled'
  ),
  null::uuid,
  'customer cannot cancel an order after delivery'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer from public.orders),
  2,
  'active administrator has oversight of all orders'
);

reset role;
update public.listings
set stock = 1
where id in (
  '20000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000002'
);
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000008',
    '[{"listing_id":"20000000-0000-0000-0000-000000000001","quantity":1,"expected_unit_price_pesewas":12500},{"listing_id":"20000000-0000-0000-0000-000000000002","quantity":1,"expected_unit_price_pesewas":15000}]'
  ) is not null,
  true,
  'customer can place a multi-seller COD order'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_transition_seller_items(
    (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000008'),
    'confirmed'
  ) is not null,
  true,
  'seller can confirm their own items in a multi-seller order'
);
select is(
  (select string_agg(seller_uid || ':' || fulfillment_status, ',' order by seller_uid)
   from public.order_items
   where order_id = (
     select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000008'
   )),
  'firebase-seller-a:confirmed',
  'seller transition does not modify another sellers items'
);
select is(
  pg_temp.try_transition_seller_items(
    (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000008'),
    'dispatched'
  ),
  null::uuid,
  'seller cannot skip required fulfilment transitions'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_transition_seller_items(
    (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000008'),
    'confirmed'
  ),
  null::uuid,
  'customer cannot advance seller fulfilment items'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-b","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select string_agg(seller_uid || ':' || fulfillment_status, ',' order by seller_uid)
   from public.order_items
   where order_id = (
     select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000008'
   )),
  'firebase-seller-b:pending',
  'second seller sees only their own pending items'
);
select is(
  pg_temp.try_transition_seller_items(
    (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000008'),
    'processing'
  ),
  null::uuid,
  'seller cannot skip confirmation for their own items'
);
select is(
  pg_temp.try_transition_seller_items(
    (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000008'),
    'confirmed'
  ) is not null,
  true,
  'second seller can independently confirm their own items'
);
select is(
  (select status from public.orders
   where idempotency_key = '80000000-0000-0000-0000-000000000008'),
  'confirmed',
  'overall order advances after all sellers confirm'
);
reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_transition_seller_items(
    (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000008'),
    'processing'
  ) is not null,
  true,
  'first seller can process their confirmed items'
);
select is(
  pg_temp.try_transition_seller_items(
    (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000008'),
    'dispatched'
  ) is not null,
  true,
  'first seller can dispatch their processed items'
);
select is(
  (select status from public.orders
   where idempotency_key = '80000000-0000-0000-0000-000000000008'),
  'confirmed',
  'overall order reflects the least-advanced seller item status'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-b","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_transition_seller_items(
    (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000008'),
    'processing'
  ) is not null,
  true,
  'second seller can process their confirmed items'
);
select is(
  pg_temp.try_transition_seller_items(
    (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000008'),
    'dispatched'
  ) is not null,
  true,
  'second seller can dispatch their processed items'
);
select is(
  (select status || ':' || payment_status from public.orders
   where idempotency_key = '80000000-0000-0000-0000-000000000008'),
  'dispatched:unpaid',
  'multi-seller order becomes dispatched but remains unpaid'
);
reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_transition_order_status(
    (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000008'),
    'cancelled'
  ),
  null::uuid,
  'customer cannot cancel after any seller dispatches an item'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_transition_order_status(
    (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000008'),
    'delivered',
    true
  ) is not null,
  true,
  'active admin can complete multi-seller delivery after confirming COD collection'
);
select is(
  (select status || ':' || payment_status from public.orders
   where idempotency_key = '80000000-0000-0000-0000-000000000008'),
  'delivered:paid',
  'multi-seller COD payment becomes paid only after authorized delivery completion'
);

-- Offers, bargaining, single-stock reservation & offer-priced COD checkout
reset role;

create or replace function pg_temp.try_insert_offer_directly(target_listing_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.offers (
    listing_id,
    listing_title,
    buyer_uid,
    buyer_name,
    seller_uid,
    asking_price_pesewas,
    current_proposed_price_pesewas,
    status,
    last_action_by
  )
  values (
    target_listing_id,
    'Bypass Test',
    'firebase-seller-b',
    'Buyer B',
    'firebase-seller-a',
    20000,
    15000,
    'Pending',
    'buyer'
  );
  return 1;
exception
  when insufficient_privilege then
    return 0;
end;
$$;

create or replace function pg_temp.try_create_listing_offer(
  target_listing_id uuid,
  amount_pesewas integer,
  note text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_offer public.offers;
begin
  created_offer := public.create_listing_offer(target_listing_id, amount_pesewas, note);
  return created_offer.id;
exception
  when others then
    return null;
end;
$$;

create or replace function pg_temp.try_counter_listing_offer(
  target_offer_id uuid,
  amount_pesewas integer,
  note text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  updated_offer public.offers;
begin
  updated_offer := public.counter_listing_offer(target_offer_id, amount_pesewas, note);
  return updated_offer.id;
exception
  when others then
    return null;
end;
$$;

create or replace function pg_temp.try_accept_listing_offer(target_offer_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  accepted_offer public.offers;
begin
  accepted_offer := public.accept_listing_offer(target_offer_id, null);
  return accepted_offer.id;
exception
  when others then
    return null;
end;
$$;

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
  negotiable,
  status,
  stock
)
values (
  '20000000-0000-0000-0000-000000000099',
  'firebase-seller-a',
  (select id from public.categories where slug = 'vintage'),
  'Negotiable Single-Stock Jacket',
  'A negotiable single-stock listing for bargaining RLS tests.',
  'Unisex',
  20000,
  'Used',
  'L',
  'Accra',
  'Pickup & Rider Delivery',
  true,
  'published',
  1
);

set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_create_listing_offer('20000000-0000-0000-0000-000000000099', 15000, null),
  null::uuid,
  'seller cannot submit an offer on their own listing'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-b","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_insert_offer_directly('20000000-0000-0000-0000-000000000099'),
  0,
  'direct INSERT into public.offers is denied; bargaining must go through RPCs'
);
select is(
  pg_temp.try_create_listing_offer('20000000-0000-0000-0000-000000000099', 17000, 'Pickup today') is not null,
  true,
  'buyer 1 can submit an offer on a published negotiable listing'
);
select is(
  pg_temp.try_create_listing_offer('20000000-0000-0000-0000-000000000099', 17500, null),
  null::uuid,
  'buyer 1 cannot create a duplicate open negotiation on the same listing'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_create_listing_offer('20000000-0000-0000-0000-000000000099', 16500, 'Cash ready') is not null,
  true,
  'buyer 2 can submit a competing offer before any offer is accepted'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-outsider","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer from public.offers where listing_id = '20000000-0000-0000-0000-000000000099')
  + (select count(*)::integer from public.offer_events),
  0,
  'outsiders cannot read other users offers or offer history'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_counter_listing_offer(
    (select id from public.offers
     where listing_id = '20000000-0000-0000-0000-000000000099'
       and buyer_uid = 'firebase-seller-b'),
    18000,
    'Meet at 180'
  ) is not null,
  true,
  'seller can send a counteroffer to buyer 1'
);
select is(
  pg_temp.try_counter_listing_offer(
    (select id from public.offers
     where listing_id = '20000000-0000-0000-0000-000000000099'
       and buyer_uid = 'firebase-seller-b'),
    17800,
    null
  ),
  null::uuid,
  'seller cannot send another counteroffer before buyer responds'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-b","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_accept_listing_offer(
    (select id from public.offers
     where listing_id = '20000000-0000-0000-0000-000000000099'
       and buyer_uid = 'firebase-seller-b')
  ) is not null,
  true,
  'buyer 1 can accept the seller counteroffer to lock in agreed price'
);
select is(
  count(*)::integer,
  0,
  'get_reserved_listing_ids excludes the listing for the buyer holding the accepted offer'
)
from public.get_reserved_listing_ids() as reserved_id
where reserved_id = '20000000-0000-0000-0000-000000000099';

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select status from public.offers
   where listing_id = '20000000-0000-0000-0000-000000000099'
     and buyer_uid = 'firebase-seller-c'),
  'Expired',
  'accepting a single-stock offer automatically expires competing open offers'
);
select is(
  count(*)::integer,
  1,
  'get_reserved_listing_ids marks the single-stock listing reserved for other buyers'
)
from public.get_reserved_listing_ids() as reserved_id
where reserved_id = '20000000-0000-0000-0000-000000000099';
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000091',
    jsonb_build_array(
      jsonb_build_object(
        'listing_id', '20000000-0000-0000-0000-000000000099',
        'quantity', 1,
        'expected_unit_price_pesewas', 20000
      )
    )
  ),
  null::uuid,
  'other buyer cannot check out at list price while single-stock listing has an accepted offer'
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000092',
    jsonb_build_array(
      jsonb_build_object(
        'listing_id', '20000000-0000-0000-0000-000000000099',
        'quantity', 1,
        'expected_unit_price_pesewas', 18000,
        'offer_id', (
          select id from public.offers
          where listing_id = '20000000-0000-0000-0000-000000000099'
            and buyer_uid = 'firebase-seller-b'
        )
      )
    )
  ),
  null::uuid,
  'other buyer cannot hijack buyer 1 accepted offer_id during COD checkout'
);

reset role;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-b","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000093',
    jsonb_build_array(
      jsonb_build_object(
        'listing_id', '20000000-0000-0000-0000-000000000099',
        'quantity', 1,
        'expected_unit_price_pesewas', 15000,
        'offer_id', (
          select id from public.offers
          where listing_id = '20000000-0000-0000-0000-000000000099'
            and buyer_uid = 'firebase-seller-b'
        )
      )
    )
  ),
  null::uuid,
  'buyer cannot tamper with agreed offer price during COD checkout'
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000094',
    jsonb_build_array(
      jsonb_build_object(
        'listing_id', '20000000-0000-0000-0000-000000000099',
        'quantity', 2,
        'expected_unit_price_pesewas', 18000,
        'offer_id', (
          select id from public.offers
          where listing_id = '20000000-0000-0000-0000-000000000099'
            and buyer_uid = 'firebase-seller-b'
        )
      )
    )
  ),
  null::uuid,
  'agreed offer checkout rejects quantity greater than 1'
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000095',
    jsonb_build_array(
      jsonb_build_object(
        'listing_id', '20000000-0000-0000-0000-000000000099',
        'quantity', 1,
        'expected_unit_price_pesewas', 18000,
        'offer_id', (
          select id from public.offers
          where listing_id = '20000000-0000-0000-0000-000000000099'
            and buyer_uid = 'firebase-seller-b'
        )
      )
    )
  ) is not null,
  true,
  'buyer 1 can place a COD order at the agreed offer price'
);
select is(
  (
    select order_record.subtotal_pesewas::text || ':' || (item.offer_id = offer_record.id)::text || ':' || (offer_record.consumed_by_order_ref = order_record.order_reference)::text
      from public.orders as order_record
      join public.order_items as item on item.order_id = order_record.id
      join public.offers as offer_record on offer_record.id = item.offer_id
     where order_record.idempotency_key = '80000000-0000-0000-0000-000000000095'
  ),
  '18000:true:true',
  'COD order uses agreed offer pesewas, links order_items.offer_id, and marks offer consumed'
);

-- ============================================================================
-- Production Notification System: Triggers, Deduplication & RLS
-- ============================================================================
reset role;

create or replace function pg_temp.try_insert_notification_directly(target_uid text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.notifications (
    recipient_uid,
    recipient_role,
    type,
    title,
    message,
    entity_type,
    entity_id
  )
  values (
    target_uid,
    'buyer',
    'order_confirmed',
    'Spoofed alert',
    'Client should not insert notifications directly.',
    'order',
    '50000000-0000-0000-0000-000000000099'
  );
  return 1;
exception
  when others then
    return 0;
end;
$$;

create or replace function pg_temp.try_mutate_notification_metadata(target_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.notifications
     set title = 'Tampered notification title'
   where id = target_id;
  if found then
    return 1;
  end if;
  return 0;
exception
  when others then
    return 0;
end;
$$;

create or replace function pg_temp.try_mark_notification_read(target_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  updated_row public.notifications;
begin
  updated_row := public.mark_notification_read(target_id);
  return updated_row.id;
exception
  when others then
    return null;
end;
$$;

create or replace function pg_temp.try_close_listing_offer(
  target_offer_id uuid,
  action_name text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  closed_row public.offers;
begin
  closed_row := public.close_listing_offer(target_offer_id, action_name, null);
  return closed_row.id;
exception
  when others then
    return null;
end;
$$;

-- Assertion 1: anon role privilege matrix on public.notifications
select ok(
  not has_table_privilege('anon', 'public.notifications', 'INSERT')
    and has_table_privilege('anon', 'public.notifications', 'SELECT')
    and has_table_privilege('anon', 'public.notifications', 'DELETE'),
  'anon role cannot INSERT notifications directly but can SELECT and DELETE own rows'
);

-- Assertion 2: unauthenticated anon cannot read notifications
set local role anon;
select set_config('request.jwt.claims', '', true);
select is(
  (select count(*)::integer from public.notifications),
  0,
  'unauthenticated anon cannot read any notifications'
);

-- Assertion 3: invalid JWT audience cannot read notifications
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"wrong-project"}',
  true
);
select is(
  (select count(*)::integer from public.notifications),
  0,
  'invalid Firebase JWT audience cannot read notifications'
);

-- Assertions 4-5: outsider direct insert denied and zero cross-user visibility
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-outsider","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_insert_notification_directly('firebase-outsider'),
  0,
  'direct INSERT into public.notifications is denied for clients'
);
select is(
  (select count(*)::integer from public.notifications),
  0,
  'outsider cannot read buyer, seller, or admin notifications'
);

-- Assertions 6-9: seller notifications generated by prior bargaining & checkout + RLS isolation
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from public.notifications
   where type = 'offer_received'
     and entity_id = (
       select id from public.offers
       where listing_id = '20000000-0000-0000-0000-000000000099'
         and buyer_uid = 'firebase-seller-b'
     )),
  1,
  'seller receives offer_received notification after buyer submits an offer'
);
select is(
  (select count(*)::integer
   from public.notifications
   where type = 'offer_accepted'
     and entity_id = (
       select id from public.offers
       where listing_id = '20000000-0000-0000-0000-000000000099'
         and buyer_uid = 'firebase-seller-b'
     )),
  1,
  'seller receives offer_accepted notification when buyer accepts counteroffer'
);
select is(
  (select count(*)::integer
   from public.notifications
   where type = 'order_received'
     and order_id = (
       select id from public.orders
       where idempotency_key = '80000000-0000-0000-0000-000000000095'
     )),
  1,
  'seller receives order_received notification after COD order placement'
);
select is(
  (select count(*)::integer
   from public.notifications
   where recipient_uid = 'firebase-seller-b'),
  0,
  'seller A cannot read buyer B notifications via RLS'
);

-- Assertions 10-12: buyer notifications & cross-role isolation
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-b","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from public.notifications
   where type = 'offer_countered'
     and entity_id = (
       select id from public.offers
       where listing_id = '20000000-0000-0000-0000-000000000099'
         and buyer_uid = 'firebase-seller-b'
     )),
  1,
  'buyer receives offer_countered notification after seller sends counteroffer'
);
select is(
  (select count(*)::integer
   from public.notifications
   where recipient_uid = 'firebase-seller-a'),
  0,
  'buyer B cannot read seller A notifications via RLS'
);
select is(
  (select count(*)::integer
   from public.notifications
   where recipient_uid = 'DXKaXE98rVNVhAgPApxIZDdNgNJ2'),
  0,
  'ordinary user cannot read admin notifications via RLS'
);

-- Assertion 13: competing buyer expired offer notification
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from public.notifications
   where type = 'offer_expired'
     and entity_id = (
       select id from public.offers
       where listing_id = '20000000-0000-0000-0000-000000000099'
         and buyer_uid = 'firebase-seller-c'
     )),
  1,
  'competing buyer receives offer_expired notification when single-stock offer is accepted'
);

-- Dedicated listing 20000000-0000-0000-0000-000000000100 for reject, withdraw, checkout & lifecycle notification checks
reset role;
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
  negotiable,
  status,
  stock
)
values (
  '20000000-0000-0000-0000-000000000100',
  'firebase-seller-a',
  (select id from public.categories where slug = 'vintage'),
  'Heavyweight Canvas Tote Bag',
  'Multi-stock negotiable listing for notification lifecycle tests.',
  'Unisex',
  30000,
  'Used',
  'One Size',
  'Accra',
  'Pickup & Rider Delivery',
  true,
  'published',
  2
);

-- Buyer firebase-seller-c submits offer -> seller rejects -> Assertion 14
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select pg_temp.try_create_listing_offer('20000000-0000-0000-0000-000000000100', 25000, 'Pickup tomorrow') is not null;

select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select pg_temp.try_close_listing_offer(
  (select id from public.offers
   where listing_id = '20000000-0000-0000-0000-000000000100'
     and buyer_uid = 'firebase-seller-c'),
  'reject'
) is not null;

select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from public.notifications
   where type = 'offer_rejected'
     and entity_id = (
       select id from public.offers
       where listing_id = '20000000-0000-0000-0000-000000000100'
         and buyer_uid = 'firebase-seller-c'
     )),
  1,
  'buyer receives offer_rejected notification when seller declines offer'
);

-- Buyer firebase-seller-b submits offer -> buyer withdraws -> Assertion 15
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-b","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select pg_temp.try_create_listing_offer('20000000-0000-0000-0000-000000000100', 26000, null) is not null;
select pg_temp.try_close_listing_offer(
  (select id from public.offers
   where listing_id = '20000000-0000-0000-0000-000000000100'
     and buyer_uid = 'firebase-seller-b'),
  'withdraw'
) is not null;

select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from public.notifications
   where type = 'offer_withdrawn'
     and entity_id = (
       select id from public.offers
       where listing_id = '20000000-0000-0000-0000-000000000100'
         and buyer_uid = 'firebase-seller-b'
     )),
  1,
  'seller receives offer_withdrawn notification when buyer withdraws offer'
);

-- Assertions 16-17: failed COD checkout leaves zero new notifications
reset role;
create temp table pg_temp.notif_baseline (cnt integer not null);
insert into pg_temp.notif_baseline
select count(*)::integer from public.notifications;

set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_place_cod_order(
    '80000000-0000-0000-0000-000000000101',
    '[{"listing_id":"20000000-0000-0000-0000-000000000100","quantity":1,"expected_unit_price_pesewas":10000}]'
  ),
  null::uuid,
  'tampered COD checkout fails safely'
);

reset role;
select is(
  (select count(*)::integer from public.notifications),
  (select cnt from pg_temp.notif_baseline),
  'failed COD checkout creates zero notifications'
);

-- Assertions 18-20: COD placement + idempotent retry, no customer PII leak, admin_new_order
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select pg_temp.try_place_cod_order(
  '80000000-0000-0000-0000-000000000102',
  '[{"listing_id":"20000000-0000-0000-0000-000000000100","quantity":1,"expected_unit_price_pesewas":30000}]'
) is not null;
-- Idempotent retry with identical key and payload
select pg_temp.try_place_cod_order(
  '80000000-0000-0000-0000-000000000102',
  '[{"listing_id":"20000000-0000-0000-0000-000000000100","quantity":1,"expected_unit_price_pesewas":30000}]'
) is not null;

select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from public.notifications
   where type = 'order_received'
     and order_id = (
       select id from public.orders
       where idempotency_key = '80000000-0000-0000-0000-000000000102'
     )),
  1,
  'idempotent COD checkout retry does not create duplicate seller notifications'
);
select ok(
  (select position('0245550001' in message) = 0 and position('12 Market Street' in message) = 0
   from public.notifications
   where type = 'order_received'
     and order_id = (
       select id from public.orders
       where idempotency_key = '80000000-0000-0000-0000-000000000102'
     )
   limit 1),
  'seller order notification excludes private customer phone and street address'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from public.notifications
   where type = 'admin_new_order'
     and order_id = (
       select id from public.orders
       where idempotency_key = '80000000-0000-0000-0000-000000000102'
     )),
  1,
  'active admin receives exactly one admin_new_order notification after COD order placement'
);

-- Assertion 21: Order lifecycle progression emits confirmed, processing, dispatched, delivered notifications for buyer
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select pg_temp.try_transition_seller_items(
  (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000102'),
  'confirmed'
) is not null;
select pg_temp.try_transition_seller_items(
  (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000102'),
  'processing'
) is not null;
select pg_temp.try_transition_seller_items(
  (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000102'),
  'dispatched'
) is not null;

select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select pg_temp.try_transition_order_status(
  (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000102'),
  'delivered',
  true
) is not null;

select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(distinct type)::integer
   from public.notifications
   where order_id = (
     select id from public.orders
     where idempotency_key = '80000000-0000-0000-0000-000000000102'
   )
     and type in ('order_confirmed', 'order_processing', 'order_dispatched', 'order_delivered')),
  4,
  'buyer receives confirmed, processing, dispatched, and delivered order notifications'
);

-- Assertions 22-23: Order cancellation + idempotent cancel retry notify seller & buyer once
select pg_temp.try_place_cod_order(
  '80000000-0000-0000-0000-000000000103',
  '[{"listing_id":"20000000-0000-0000-0000-000000000100","quantity":1,"expected_unit_price_pesewas":30000}]'
) is not null;
select pg_temp.try_transition_order_status(
  (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000103'),
  'cancelled'
) is not null;
-- Retry cancellation
select pg_temp.try_transition_order_status(
  (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000103'),
  'cancelled'
) is not null;

select is(
  (select count(*)::integer
   from public.notifications
   where type = 'order_cancelled'
     and order_id = (
       select id from public.orders
       where idempotency_key = '80000000-0000-0000-0000-000000000103'
     )),
  1,
  'buyer receives exactly one order_cancelled notification even on repeated cancellation'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from public.notifications
   where type = 'order_cancelled'
     and order_id = (
       select id from public.orders
       where idempotency_key = '80000000-0000-0000-0000-000000000103'
     )),
  1,
  'seller receives exactly one order_cancelled notification even on repeated cancellation'
);

-- Assertions 24-25: Admin moderation notifications for seller and admin
select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
update public.listings
   set status = 'paused'
 where id = '20000000-0000-0000-0000-000000000100';

select is(
  (select count(*)::integer
   from public.notifications
   where type = 'admin_moderation'
     and listing_id = '20000000-0000-0000-0000-000000000100'),
  1,
  'admin receives admin_moderation alert when moderating another sellers listing'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from public.notifications
   where type = 'listing_moderated'
     and listing_id = '20000000-0000-0000-0000-000000000100'),
  1,
  'seller receives listing_moderated alert when an admin pauses their listing'
);

-- Assertion 26: Deduplication helper ignores duplicate dedupe_key cleanly
reset role;
select public.create_system_notification(
  'firebase-seller-c',
  'buyer',
  'order_confirmed',
  'Deduped check',
  'First call creates the notification row.',
  'order',
  (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000102'),
  (select order_reference from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000102'),
  'test:dedupe:check:1'
);
select public.create_system_notification(
  'firebase-seller-c',
  'buyer',
  'order_confirmed',
  'Deduped check',
  'Second call with identical dedupe_key is ignored.',
  'order',
  (select id from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000102'),
  (select order_reference from public.orders where idempotency_key = '80000000-0000-0000-0000-000000000102'),
  'test:dedupe:check:1'
);
select is(
  (select count(*)::integer
   from public.notifications
   where dedupe_key = 'test:dedupe:check:1'),
  1,
  'create_system_notification deduplicates identical dedupe_key values'
);

-- Assertions 27-31: Cross-user read block, metadata immutability, mark_notification_read, mark_all_notifications_read, clear_notifications
create temp table pg_temp.target_notification (id uuid not null);
insert into pg_temp.target_notification
select id from public.notifications where dedupe_key = 'test:dedupe:check:1' limit 1;
grant select on table pg_temp.target_notification to anon;

set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-b","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_mark_notification_read((select id from pg_temp.target_notification)),
  null::uuid,
  'user cannot mark another users notification as read'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-seller-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_mutate_notification_metadata((select id from pg_temp.target_notification)),
  0,
  'user cannot mutate immutable notification metadata fields such as title'
);
select ok(
  (select n.is_read and n.read_at is not null
   from public.mark_notification_read((select id from pg_temp.target_notification)) as n),
  'mark_notification_read marks owner notification read and sets read_at'
);
select public.mark_all_notifications_read();
select is(
  (select count(*)::integer from public.notifications where is_read = false),
  0,
  'mark_all_notifications_read leaves zero unread notifications for caller'
);
select public.clear_notifications(true);
select is(
  (select count(*)::integer from public.notifications),
  0,
  'clear_notifications(true) deletes caller read notifications'
);

-- Assertions 214-226: supabase_realtime publication membership, exclusions, RLS, and unauthenticated isolation
reset role;

select ok(
  exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'offers'
  ),
  'public.offers is published in supabase_realtime'
);
select ok(
  exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'offer_events'
  ),
  'public.offer_events is published in supabase_realtime'
);
select ok(
  exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'
  ),
  'public.orders is published in supabase_realtime'
);
select ok(
  exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'order_items'
  ),
  'public.order_items is published in supabase_realtime'
);
select ok(
  exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'listings'
  ),
  'public.listings is published in supabase_realtime'
);
select ok(
  exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ),
  'public.notifications remains published in supabase_realtime'
);
select is(
  (select count(*)::integer
   from pg_publication_tables
   where pubname = 'supabase_realtime'
     and schemaname = 'public'
     and tablename = any(array['profiles', 'addresses', 'listing_costs', 'admin_users'])),
  0,
  'private profile, address, cost, and admin tables are excluded from supabase_realtime'
);
select is(
  (select count(*)::integer
   from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relname = any(array['offers', 'offer_events', 'orders', 'order_items', 'listings', 'notifications'])
     and c.relrowsecurity is true),
  6,
  'all six supabase_realtime tables have Row Level Security enabled'
);

set local role anon;
select set_config('request.jwt.claims', '', true);

select is((select count(*)::integer from public.offers), 0, 'unauthenticated anon reads zero offers');
select is((select count(*)::integer from public.offer_events), 0, 'unauthenticated anon reads zero offer_events');
select is((select count(*)::integer from public.orders), 0, 'unauthenticated anon reads zero orders');
select is((select count(*)::integer from public.order_items), 0, 'unauthenticated anon reads zero order_items');
select is((select count(*)::integer from public.notifications), 0, 'unauthenticated anon reads zero notifications');

select * from finish();
rollback;
