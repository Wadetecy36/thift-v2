begin;

create extension if not exists pgtap with schema extensions;
select plan(29);

-- Fixture identities:
--   firebase-msg-owner-current : active authorised store owner (in seller_users)
--   firebase-msg-owner-former  : deactivated previous store seller (is_active = false)
--   firebase-msg-customer-1    : legitimate buyer
--   firebase-msg-customer-2    : unrelated second buyer
--   firebase-msg-thirdparty    : unrelated legacy user (NOT in admin_users or seller_users)
--   DXKaXE98rVNVhAgPApxIZDdNgNJ2 : active Super Admin (in admin_users, NOT in seller_users)

insert into public.profiles (id, full_name, phone, default_location)
values
  ('firebase-msg-owner-current', 'Current Store Owner', '+233240000901', 'Accra'),
  ('firebase-msg-owner-former', 'Former Store Seller', '+233240000902', 'Accra'),
  ('firebase-msg-customer-1', 'Buyer One', '+233240000903', 'Kumasi'),
  ('firebase-msg-customer-2', 'Buyer Two', '+233240000904', 'Tema'),
  ('firebase-msg-thirdparty', 'Unrelated Third Party', '+233240000905', 'Takoradi'),
  ('DXKaXE98rVNVhAgPApxIZDdNgNJ2', 'Super Admin', '+233240000906', 'Accra')
on conflict (id) do nothing;

insert into public.seller_profiles (user_id, shop_name, location)
values
  ('firebase-msg-owner-current', 'THRIFTED Store', 'Accra'),
  ('firebase-msg-owner-former', 'Legacy THRIFTED', 'Accra'),
  ('firebase-msg-thirdparty', 'Third Party Stall', 'Takoradi'),
  ('DXKaXE98rVNVhAgPApxIZDdNgNJ2', 'THRIFTED Admin Uploads', 'Accra')
on conflict (user_id) do nothing;

insert into public.seller_users (firebase_uid, is_active, notes)
values
  ('firebase-msg-owner-current', true, 'Active authorised store owner fixture'),
  ('firebase-msg-owner-former', false, 'Deactivated former store seller fixture')
on conflict (firebase_uid) do update set is_active = excluded.is_active;

insert into public.listings (
  id, seller_id, category_id, title, description, gender, price_pesewas,
  condition, size, location, delivery_option, status, stock
)
values
  -- 1. Transferred listing (now owned by current store owner; historical chat references former seller)
  (
    '30000000-0000-0000-0000-000000000301',
    'firebase-msg-owner-former',
    (select id from public.categories where slug = 'vintage'),
    'Transferred Vintage Denim Jacket',
    'Inventory transferred to current store owner.',
    'Unisex', 25000, 'Slightly used', 'L', 'Accra', 'Pickup & Rider Delivery', 'published', 1
  ),
  -- 2. Admin-owned listing (un-transferred; chat references active Super Admin UID)
  (
    '30000000-0000-0000-0000-000000000302',
    'DXKaXE98rVNVhAgPApxIZDdNgNJ2',
    (select id from public.categories where slug = 'vintage'),
    'Admin Uploaded Linen Shirt',
    'Listing uploaded under admin UID prior to transfer.',
    'Unisex', 14000, 'New', 'M', 'Accra', 'Pickup & Rider Delivery', 'published', 1
  ),
  -- 3. Unrelated third-party listing (must stay hidden from store owner)
  (
    '30000000-0000-0000-0000-000000000303',
    'firebase-msg-thirdparty',
    (select id from public.categories where slug = 'vintage'),
    'Unrelated Third Party Coat',
    'Listing outside THRIFTED store ownership.',
    'Unisex', 30000, 'Used', 'S', 'Takoradi', 'Pickup only', 'published', 1
  )
on conflict (id) do nothing;

-- Seed historical conversations & initial buyer messages
insert into public.marketplace_conversations (id, buyer_uid, seller_uid, listing_id)
values
  -- Historical conversation referencing deactivated former store seller on transferred listing
  ('40000000-0000-0000-0000-000000000401', 'firebase-msg-customer-1', 'firebase-msg-owner-former', '30000000-0000-0000-0000-000000000301'),
  -- Conversation on admin-owned listing
  ('40000000-0000-0000-0000-000000000402', 'firebase-msg-customer-1', 'DXKaXE98rVNVhAgPApxIZDdNgNJ2', '30000000-0000-0000-0000-000000000302'),
  -- Unrelated third-party conversation
  ('40000000-0000-0000-0000-000000000403', 'firebase-msg-customer-2', 'firebase-msg-thirdparty', '30000000-0000-0000-0000-000000000303')
on conflict (id) do nothing;

-- Complete the inventory transfer after seeding the historical conversation so
-- the listing owner matches the historical seller required by the conversation
-- insert trigger, while final listing ownership remains the current store owner.
update public.listings
   set seller_id = 'firebase-msg-owner-current'
 where id = '30000000-0000-0000-0000-000000000301'
   and seller_id <> 'firebase-msg-owner-current';

insert into public.marketplace_messages (id, conversation_id, sender_uid, body)
values
  ('50000000-0000-0000-0000-000000000501', '40000000-0000-0000-0000-000000000401', 'firebase-msg-customer-1', 'Is the denim jacket still available?'),
  ('50000000-0000-0000-0000-000000000502', '40000000-0000-0000-0000-000000000402', 'firebase-msg-customer-1', 'Can you share measurements for the linen shirt?'),
  ('50000000-0000-0000-0000-000000000503', '40000000-0000-0000-0000-000000000403', 'firebase-msg-customer-2', 'Unrelated private thread message')
on conflict (id) do nothing;

create or replace function pg_temp.try_insert_msg(
  p_conv_id uuid,
  p_sender_uid text,
  p_body text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  inserted_id uuid;
begin
  insert into public.marketplace_messages (conversation_id, sender_uid, body)
  values (p_conv_id, p_sender_uid, p_body)
  returning id into inserted_id;
  return inserted_id;
exception
  when others then
    return null;
end;
$$;

create or replace function pg_temp.try_update_msg_delivered(p_conv_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  updated_rows integer := 0;
begin
  update public.marketplace_messages
     set delivered_at = coalesce(delivered_at, now())
   where conversation_id = p_conv_id;
  get diagnostics updated_rows = row_count;
  return updated_rows;
exception
  when others then
    return -1;
end;
$$;

create or replace function pg_temp.try_ack_delivered(p_conv_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  return public.ack_marketplace_messages_delivered(p_conv_id);
exception
  when others then
    return -1;
end;
$$;

create or replace function pg_temp.try_mark_read(p_conv_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  return public.mark_marketplace_messages_read(p_conv_id);
exception
  when others then
    return -1;
end;
$$;

set local role anon;

-- 1-2: Helper function permissions & email-free enforcement
select ok(
  has_function_privilege('anon', 'public.is_thrifted_store_conversation(text, text, uuid)', 'EXECUTE'),
  'anon role can execute is_thrifted_store_conversation helper'
);
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-customer-1","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  public.is_thrifted_store_conversation(
    'firebase-msg-customer-2',
    'firebase-msg-owner-former',
    '30000000-0000-0000-0000-000000000301'
  ),
  false,
  'customer cannot pass is_thrifted_store_conversation'
);

-- 3-4: Customer 1 sees only own conversations and reuses historical thread on transferred listing
select is(
  (select count(*)::integer from public.marketplace_conversations),
  2,
  'customer 1 sees only their own 2 conversations'
);
select is(
  (public.get_or_create_marketplace_conversation('30000000-0000-0000-0000-000000000301')).id,
  '40000000-0000-0000-0000-000000000401'::uuid,
  'returning customer reuses historical conversation on transferred listing instead of duplicating'
);

-- 5-6: Authorised store owner reads transferred + admin-owned store threads, NOT third-party thread
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-owner-current","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer from public.marketplace_conversations where id in (
    '40000000-0000-0000-0000-000000000401',
    '40000000-0000-0000-0000-000000000402'
  )),
  2,
  'authorised store owner can read historical transferred and admin-owned store conversations'
);
select is(
  (select count(*)::integer from public.marketplace_conversations where id = '40000000-0000-0000-0000-000000000403'),
  0,
  'authorised store owner cannot read unrelated third-party conversation'
);

-- 7-8: Authorised store owner unread count includes both store threads
select is(
  public.get_unread_marketplace_message_count(),
  2,
  'authorised store owner unread count includes unread buyer messages on store conversations'
);
select is(
  public.ack_marketplace_messages_delivered('40000000-0000-0000-0000-000000000401'),
  1,
  'authorised store owner can acknowledge delivery on historical transferred conversation'
);

-- 9-10: Authorised store owner marks historical conversation read and resets seller_unread_count
select is(
  public.mark_marketplace_messages_read('40000000-0000-0000-0000-000000000401'),
  1,
  'authorised store owner can mark historical transferred conversation read'
);
select is(
  (select seller_unread_count from public.marketplace_conversations where id = '40000000-0000-0000-0000-000000000401'),
  0,
  'seller_unread_count resets to 0 after store owner reads historical conversation'
);

-- 11-12: Authorised store owner replies inside historical thread without impersonating buyer or former seller
select ok(
  pg_temp.try_insert_msg(
    '40000000-0000-0000-0000-000000000401',
    'firebase-msg-owner-current',
    'Yes, still available for rider delivery!'
  ) is not null,
  'authorised store owner can reply inside historical transferred conversation'
);
select is(
  pg_temp.try_insert_msg(
    '40000000-0000-0000-0000-000000000401',
    'firebase-msg-owner-former',
    'Impersonated former seller reply'
  ),
  null::uuid,
  'authorised store owner cannot impersonate former seller UID'
);

-- 13: Customer receives owner reply with buyer_unread_count incremented
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-customer-1","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select buyer_unread_count from public.marketplace_conversations where id = '40000000-0000-0000-0000-000000000401'),
  1,
  'store owner reply increments customer buyer_unread_count to 1'
);

-- 14: Authorised store owner can also reply in un-transferred admin-owned listing conversation
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-owner-current","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select ok(
  pg_temp.try_insert_msg(
    '40000000-0000-0000-0000-000000000402',
    'firebase-msg-owner-current',
    'Chest width is 54cm, length 72cm.'
  ) is not null,
  'authorised store owner can reply in admin-owned store conversation'
);

-- 15: Store owner cannot send messages into unrelated third-party conversation
select is(
  pg_temp.try_insert_msg(
    '40000000-0000-0000-0000-000000000403',
    'firebase-msg-owner-current',
    'Intrusion attempt'
  ),
  null::uuid,
  'authorised store owner cannot write into unrelated third-party conversation'
);

-- 16-20: Super Admin without seller_users retains read-only oversight (conversations & messages)
-- and CANNOT send, direct-UPDATE, ack delivery, or mark read even when conv.seller_uid matches their UID
select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer from public.marketplace_conversations where id in (
    '40000000-0000-0000-0000-000000000401',
    '40000000-0000-0000-0000-000000000402',
    '40000000-0000-0000-0000-000000000403'
  )),
  3,
  'super admin retains read-only visibility across all marketplace conversations'
);
select ok(
  (select count(*)::integer from public.marketplace_messages where conversation_id in (
    '40000000-0000-0000-0000-000000000401',
    '40000000-0000-0000-0000-000000000402',
    '40000000-0000-0000-0000-000000000403'
  )) >= 3,
  'super admin retains read-only visibility across all marketplace messages'
);
select is(
  pg_temp.try_insert_msg(
    '40000000-0000-0000-0000-000000000402',
    'DXKaXE98rVNVhAgPApxIZDdNgNJ2',
    'Admin write attempt on conv where seller_uid equals admin UID'
  ),
  null::uuid,
  'super admin without seller_users enrollment cannot reply even when conv.seller_uid equals admin UID'
);
select is(
  pg_temp.try_update_msg_delivered('40000000-0000-0000-0000-000000000402'),
  0,
  'super admin without seller_users enrollment cannot direct-update message delivery state even when conv.seller_uid equals admin UID'
);
select ok(
  pg_temp.try_ack_delivered('40000000-0000-0000-0000-000000000402') = -1
    and pg_temp.try_mark_read('40000000-0000-0000-0000-000000000402') = -1,
  'super admin without seller_users enrollment is denied ack_delivered and mark_read RPCs even when conv.seller_uid equals admin UID'
);

-- 21-24: Deactivated Store Owner cannot read, reply, direct-update, ack, or mark read on historical conv.seller_uid thread
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-owner-former","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_insert_msg(
    '40000000-0000-0000-0000-000000000401',
    'firebase-msg-owner-former',
    'Deactivated seller historical reply attempt'
  ),
  null::uuid,
  'deactivated seller cannot send messages through historical conv.seller_uid ownership'
);
select is(
  pg_temp.try_update_msg_delivered('40000000-0000-0000-0000-000000000401'),
  0,
  'deactivated seller cannot direct-update message state on historical conversation'
);
select ok(
  pg_temp.try_ack_delivered('40000000-0000-0000-0000-000000000401') = -1
    and pg_temp.try_mark_read('40000000-0000-0000-0000-000000000401') = -1,
  'deactivated seller is denied ack_delivered and mark_read RPCs on historical conversation'
);
select is(
  (select count(*)::integer from public.marketplace_conversations where id = '40000000-0000-0000-0000-000000000401'),
  0,
  'deactivated seller cannot read historical store conversations via conv.seller_uid'
);

-- 25-27: Customers can still send messages and acknowledge delivery/read on store replies
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-customer-1","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select ok(
  pg_temp.try_insert_msg(
    '40000000-0000-0000-0000-000000000401',
    'firebase-msg-customer-1',
    'Great, please send it to Osu today.'
  ) is not null,
  'customer can still send follow-up messages in own conversation'
);
select is(
  (select seller_unread_count from public.marketplace_conversations where id = '40000000-0000-0000-0000-000000000401'),
  1,
  'customer follow-up message increments seller_unread_count to 1'
);
select is(
  public.mark_marketplace_messages_read('40000000-0000-0000-0000-000000000401'),
  1,
  'customer can still mark store-owner replies read'
);

-- 28-29: Same Firebase UID holding BOTH active admin_users and active seller_users retains read oversight AND Store Owner reply capability
reset role;
insert into public.admin_users (firebase_uid, role, is_active, notes)
values ('firebase-msg-owner-current', 'super_admin', true, 'Dual-role fixture inside rolled-back test')
on conflict (firebase_uid) do update set is_active = true;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-owner-current","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer from public.marketplace_conversations where id = '40000000-0000-0000-0000-000000000403'),
  1,
  'dual-role UID retains Super Admin read oversight on third-party conversations'
);
select ok(
  pg_temp.try_insert_msg(
    '40000000-0000-0000-0000-000000000402',
    'firebase-msg-owner-current',
    'Dual-role Store Owner reply confirmed.'
  ) is not null
  and pg_temp.try_insert_msg(
    '40000000-0000-0000-0000-000000000403',
    'firebase-msg-owner-current',
    'Dual-role UID still blocked from replying into non-store third-party thread'
  ) is null,
  'dual-role UID can reply to store conversations while remaining blocked from non-store third-party threads'
);

select * from finish();
rollback;
