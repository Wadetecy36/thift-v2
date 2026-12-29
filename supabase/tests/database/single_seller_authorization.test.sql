begin;

create extension if not exists pgtap with schema extensions;
select plan(22);

create or replace function pg_temp.try_insert_listing(
  target_seller_id text,
  target_title text
)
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
    delivery_option,
    status,
    stock
  )
  values (
    target_seller_id,
    (select id from public.categories where slug = 'vintage'),
    target_title,
    'Single seller authorization behavioral test listing.',
    'Unisex',
    15000,
    'Used',
    'M',
    'Accra',
    'Pickup only',
    'published',
    1
  );
  return 1;
exception
  when insufficient_privilege then
    return 0;
end;
$$;

create or replace function pg_temp.try_update_listing_owner(
  target_id uuid,
  target_seller_id text
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.listings
  set seller_id = target_seller_id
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

-- Seed isolated fixtures as superuser. The admin row is seeded by the existing
-- admin authorization migration for DXKaXE98rVNVhAgPApxIZDdNgNJ2.
insert into public.profiles (id, full_name, phone, default_location)
values
  ('firebase-ss-seller', 'Seller', '+233245552001', 'Accra'),
  ('firebase-ss-customer', 'Customer', '+233245552002', 'Accra'),
  ('firebase-ss-impostor', 'Impostor', '+233245552003', 'Accra'),
  ('firebase-ss-inactive', 'Inactive Seller', '+233245552004', 'Accra'),
  ('DXKaXE98rVNVhAgPApxIZDdNgNJ2', 'Admin', '+233245552005', 'Accra');

insert into public.seller_profiles (user_id, shop_name, location)
values
  ('firebase-ss-seller', 'Seller Shop', 'Accra'),
  ('firebase-ss-customer', 'Customer Shop', 'Accra'),
  ('firebase-ss-impostor', 'Impostor Shop', 'Accra'),
  ('firebase-ss-inactive', 'Inactive Shop', 'Accra'),
  ('DXKaXE98rVNVhAgPApxIZDdNgNJ2', 'Admin Shop', 'Accra');

insert into public.seller_users (firebase_uid, is_active)
values
  ('firebase-ss-seller', true),
  ('firebase-ss-inactive', false);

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
    '30000000-0000-4000-8000-000000000001',
    'firebase-ss-seller',
    (select id from public.categories where slug = 'vintage'),
    'Seller owned listing',
    'Listing owned by the enrolled seller for authorization tests.',
    'Unisex',
    17000,
    'Used',
    'M',
    'Accra',
    'Pickup only',
    'published',
    1
  );

-- Direct client table access is revoked from anon/authenticated.
select is(
  has_table_privilege('anon', 'public.seller_users', 'SELECT')
    or has_table_privilege('authenticated', 'public.seller_users', 'SELECT'),
  false,
  'anon and authenticated have no direct SELECT privilege on seller_users'
);
select is(
  has_table_privilege('anon', 'public.seller_users', 'INSERT')
    or has_table_privilege('authenticated', 'public.seller_users', 'INSERT'),
  false,
  'anon and authenticated have no INSERT privilege on seller_users'
);

set local role anon;
select set_config('request.jwt.claims', '', true);
select is(
  public.is_thrifted_authorized_seller(),
  false,
  'unauthenticated anon is not an authorized seller'
);

-- A valid JWT carrying the approved seller email but an unregistered UID must
-- never obtain seller authorization.
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-ss-impostor","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","email":"mensahdenzel285@gmail.com","email_verified":true}',
  true
);
select is(
  public.is_thrifted_authorized_seller(),
  false,
  'unregistered UID with the approved verified email is not an authorized seller'
);
select is(
  pg_temp.try_insert_listing('firebase-ss-impostor', 'Impostor listing'),
  0,
  'unregistered UID with the approved verified email cannot create a listing'
);
select is(
  pg_temp.try_update_listing_owner(
    '30000000-0000-4000-8000-000000000001',
    'firebase-ss-impostor'
  ),
  0,
  'unregistered UID with the approved verified email cannot update a listing'
);

-- Enrolled active seller can manage own inventory only.
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-ss-seller","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  public.is_thrifted_authorized_seller(),
  true,
  'active seller_users UID is an authorized seller'
);
select is(
  pg_temp.try_insert_listing('firebase-ss-seller', 'Enrolled seller listing'),
  1,
  'enrolled seller can create a listing for themselves'
);
select is(
  pg_temp.try_insert_listing('firebase-ss-customer', 'Cross seller listing'),
  0,
  'enrolled seller cannot create a listing for another user'
);
select is(
  (select count(*)::integer
   from public.listings
   where title = 'Enrolled seller listing'
     and seller_id = 'firebase-ss-seller'),
  1,
  'enrolled seller listing is persisted for its owner'
);
select is(
  pg_temp.try_update_listing_owner(
    '30000000-0000-4000-8000-000000000001',
    'firebase-ss-customer'
  ),
  0,
  'enrolled seller cannot transfer listing ownership to another user'
);

-- Deactivated seller enrollment fails closed.
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-ss-inactive","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  public.is_thrifted_authorized_seller(),
  false,
  'inactive seller_users row is not authorized'
);
select is(
  pg_temp.try_insert_listing('firebase-ss-inactive', 'Inactive seller listing'),
  0,
  'inactive seller cannot create a listing'
);

-- Ordinary customer cannot create listings.
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-ss-customer","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  public.is_thrifted_authorized_seller(),
  false,
  'ordinary authenticated customer is not an authorized seller'
);
select is(
  pg_temp.try_insert_listing('firebase-ss-customer', 'Customer listing'),
  0,
  'ordinary customer cannot create a listing'
);

-- Invalid JWT issuer is rejected even for an enrolled UID.
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-ss-seller","iss":"https://evil.example/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  public.is_thrifted_authorized_seller(),
  false,
  'enrolled seller with invalid JWT issuer is not authorized'
);

-- Administrator authorization stays independent of seller_users.
select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  public.is_thrifted_authorized_seller(),
  false,
  'administrator without seller_users enrollment is not a seller'
);
select is(
  public.is_thrifted_admin(),
  true,
  'existing administrator remains independently authorized'
);
select is(
  pg_temp.try_insert_listing(
    'DXKaXE98rVNVhAgPApxIZDdNgNJ2',
    'Admin inventory listing'
  ),
  1,
  'administrator can create a listing with seller_id equal to own UID'
);
select is(
  pg_temp.try_insert_listing('firebase-ss-seller', 'Admin cross owner listing'),
  0,
  'administrator cannot create a listing with another sellers UID'
);
select is(
  pg_temp.try_update_listing_owner(
    '30000000-0000-4000-8000-000000000001',
    'DXKaXE98rVNVhAgPApxIZDdNgNJ2'
  ),
  1,
  'administrator can still update any listing through admin authorization'
);
select is(
  (select count(*)::integer
   from pg_policies
   where schemaname = 'public'
     and tablename = 'listings'
     and policyname = 'admins create own listings'
     and cmd = 'INSERT'),
  1,
  'explicit administrator INSERT policy exists on public.listings'
);

select * from finish();
rollback;
