-- Removes only the synthetic local-only rehearsal fixture rows.
begin;

set local timezone = 'UTC';
set local session_replication_role = replica;

delete from public.conversation_messages
where id = 'ffffffff-ffff-4fff-8fff-fffffffffff2';
delete from public.customer_conversations
where id = 'ffffffff-ffff-4fff-8fff-fffffffffff1';

delete from public.notifications
where dedupe_key like 'local-rehearsal-%';

delete from public.offer_events
where offer_id in (
  'dddddddd-dddd-4ddd-8ddd-ddddddddd001',
  'dddddddd-dddd-4ddd-8ddd-ddddddddd002',
  'dddddddd-dddd-4ddd-8ddd-ddddddddd003',
  'dddddddd-dddd-4ddd-8ddd-ddddddddd004'
);
delete from public.offers
where id in (
  'dddddddd-dddd-4ddd-8ddd-ddddddddd001',
  'dddddddd-dddd-4ddd-8ddd-ddddddddd002',
  'dddddddd-dddd-4ddd-8ddd-ddddddddd003',
  'dddddddd-dddd-4ddd-8ddd-ddddddddd004'
);

delete from public.order_item_status_events
where order_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
delete from public.order_status_events
where order_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
delete from public.order_items
where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
delete from public.orders
where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';

delete from public.listing_images
where id in (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9'
);
delete from public.listings
where id in (
  '11111111-1111-4111-8111-111111111111',
  '11111111-1111-4111-8111-111111111112',
  '11111111-1111-4111-8111-111111111113',
  '11111111-1111-4111-8111-111111111114',
  '11111111-1111-4111-8111-111111111115',
  '11111111-1111-4111-8111-111111111116'
);

delete from public.seller_users
where firebase_uid = 'local-dest-uid-00000001';
delete from public.admin_users
where firebase_uid = 'local-dest-uid-00000001';

delete from public.seller_profiles
where user_id in (
  'local-dest-uid-00000001',
  'local-seller-01-uid-0000001',
  'local-seller-02-uid-0000001',
  'local-seller-03-uid-0000001'
);
delete from public.profiles
where id in (
  'local-dest-uid-00000001',
  'local-seller-01-uid-0000001',
  'local-seller-02-uid-0000001',
  'local-seller-03-uid-0000001',
  'local-customer-uid-00000001',
  'local-email-impostor-000001'
);

set local session_replication_role = origin;

commit;
