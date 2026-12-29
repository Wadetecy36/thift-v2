-- Synthetic local-only fixture for the production listing-transfer rehearsal.
-- ALL identifiers, users, orders, offers, and messages in this file are fake
-- and must only be loaded into an isolated local Supabase database.
-- Never run this file against staging or production.

begin;

set local timezone = 'UTC';
set local session_replication_role = replica;

insert into public.profiles (id, full_name, phone, default_location, created_at, updated_at)
values
  ('local-dest-uid-00000001', 'Local Destination Admin', '+233200000001', 'Accra', '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('local-seller-01-uid-0000001', 'Local Seller One', '+233200000002', 'Accra', '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('local-seller-02-uid-0000001', 'Local Seller Two', '+233200000003', 'Kumasi', '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('local-seller-03-uid-0000001', 'Local Seller Three', '+233200000004', 'Accra', '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('local-customer-uid-00000001', 'Local Customer', '+233200000005', 'Accra', '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('local-email-impostor-000001', 'Local Impostor', '+233200000006', 'Accra', '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z');

insert into public.seller_profiles (user_id, shop_name, location, created_at, updated_at)
values
  ('local-dest-uid-00000001', 'Local Destination Shop', 'Accra', '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('local-seller-01-uid-0000001', 'Local Seller One Shop', 'Accra', '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('local-seller-02-uid-0000001', 'Local Seller Two Shop', 'Kumasi', '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('local-seller-03-uid-0000001', 'Local Seller Three Shop', 'Accra', '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z');

insert into public.admin_users (firebase_uid, role, is_active, notes, created_at, updated_at)
values ('local-dest-uid-00000001', 'super_admin', true, 'Local rehearsal admin', '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z');

insert into public.seller_users (firebase_uid, is_active, notes, created_at, updated_at)
values ('local-dest-uid-00000001', true, 'Local rehearsal enrollment', '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z');

insert into public.listings (
  id, seller_id, category_id, title, description, gender, price_pesewas,
  condition, size, location, delivery_option, status, stock, created_at, updated_at
)
values
  ('11111111-1111-4111-8111-111111111111', 'local-seller-01-uid-0000001',
   (select id from public.categories where slug = 'vintage'), 'Local listing one',
   'Synthetic local listing one for the production rehearsal.', 'Unisex', 10000,
   'Used', 'M', 'Accra', 'Pickup only', 'published', 1,
   '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('11111111-1111-4111-8111-111111111112', 'local-seller-02-uid-0000001',
   (select id from public.categories where slug = 'vintage'), 'Local listing two',
   'Synthetic local listing two for the production rehearsal.', 'Unisex', 12000,
   'Used', 'M', 'Accra', 'Pickup only', 'published', 1,
   '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('11111111-1111-4111-8111-111111111113', 'local-seller-03-uid-0000001',
   (select id from public.categories where slug = 'vintage'), 'Local listing three',
   'Synthetic local listing three for the production rehearsal.', 'Unisex', 13000,
   'Used', 'M', 'Accra', 'Pickup only', 'published', 0,
   '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('11111111-1111-4111-8111-111111111114', 'local-seller-03-uid-0000001',
   (select id from public.categories where slug = 'vintage'), 'Local listing four',
   'Synthetic local listing four for the production rehearsal.', 'Unisex', 14000,
   'Used', 'M', 'Accra', 'Pickup only', 'published', 1,
   '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('11111111-1111-4111-8111-111111111115', 'local-seller-03-uid-0000001',
   (select id from public.categories where slug = 'vintage'), 'Local listing five',
   'Synthetic local listing five for the production rehearsal.', 'Unisex', 15000,
   'Used', 'M', 'Accra', 'Pickup only', 'published', 1,
   '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('11111111-1111-4111-8111-111111111116', 'local-seller-03-uid-0000001',
   (select id from public.categories where slug = 'vintage'), 'Local listing six',
   'Synthetic local listing six for the production rehearsal.', 'Unisex', 16000,
   'Used', 'M', 'Accra', 'Pickup only', 'published', 1,
   '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z');

insert into public.listing_images (id, listing_id, storage_path, position, created_at, updated_at)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '11111111-1111-4111-8111-111111111111',
   'local-seller-01-uid-0000001/11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1.webp',
   0, '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', '11111111-1111-4111-8111-111111111114',
   'local-seller-03-uid-0000001/11111111-1111-4111-8111-111111111114/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2.webp',
   0, '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', '11111111-1111-4111-8111-111111111116',
   'local-seller-03-uid-0000001/listings/99999999-9999-4999-8999-999999999999.jpg',
   0, '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z');

insert into public.orders (
  id, customer_uid, order_reference, idempotency_key, status, payment_method,
  payment_status, paid_at, customer_name, customer_phone, delivery_location,
  delivery_address, subtotal_pesewas, delivery_fee_pesewas, total_pesewas,
  created_at, updated_at
)
values (
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'local-customer-uid-00000001',
  'THR-20261227-ABCDEF0123456789', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
  'delivered', 'cash_on_delivery', 'paid', '2026-01-02T00:00:00Z',
  'Local Customer', '+233200000005', 'Accra', '12 Local Rehearsal Street',
  13000, 1000, 14000,
  '2026-01-01T00:00:00Z', '2026-01-01T04:00:00Z'
);

insert into public.order_items (
  id, order_id, listing_id, product_name, product_image_reference,
  unit_price_pesewas, quantity, line_total_pesewas, seller_uid, fulfillment_status,
  created_at
)
values (
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', '11111111-1111-4111-8111-111111111113',
  'Local listing three', null, 13000, 1, 13000,
  'local-seller-03-uid-0000001', 'delivered',
  '2026-01-01T00:00:00Z'
);

insert into public.order_status_events (order_id, from_status, to_status, actor_uid, actor_type, created_at)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'pending', 'local-customer-uid-00000001', 'customer', '2026-01-01T00:00:00Z'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'pending', 'confirmed', 'local-seller-03-uid-0000001', 'seller', '2026-01-01T01:00:00Z'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'confirmed', 'processing', 'local-seller-03-uid-0000001', 'seller', '2026-01-01T02:00:00Z'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'processing', 'dispatched', 'local-seller-03-uid-0000001', 'seller', '2026-01-01T03:00:00Z'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'dispatched', 'delivered', 'local-seller-03-uid-0000001', 'seller', '2026-01-01T04:00:00Z');

insert into public.order_item_status_events (order_id, order_item_id, from_status, to_status, actor_uid, actor_type, created_at)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'pending', 'confirmed', 'local-seller-03-uid-0000001', 'seller', '2026-01-01T01:00:00Z'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'confirmed', 'processing', 'local-seller-03-uid-0000001', 'seller', '2026-01-01T02:00:00Z'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'processing', 'dispatched', 'local-seller-03-uid-0000001', 'seller', '2026-01-01T03:00:00Z'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'dispatched', 'delivered', 'local-seller-03-uid-0000001', 'seller', '2026-01-01T04:00:00Z');

insert into public.offers (
  id, listing_id, listing_title, buyer_uid, buyer_name, seller_uid,
  asking_price_pesewas, current_proposed_price_pesewas, agreed_price_pesewas,
  status, last_action_by, created_at, updated_at
)
values
  ('dddddddd-dddd-4ddd-8ddd-ddddddddd001', '11111111-1111-4111-8111-111111111112',
   'Local listing two', 'local-customer-uid-00000001', 'Local Customer',
   'local-seller-02-uid-0000001', 12000, 15000, 15000, 'Accepted', 'seller',
   '2026-01-01T00:00:00Z', '2026-01-01T01:00:00Z'),
  ('dddddddd-dddd-4ddd-8ddd-ddddddddd002', '11111111-1111-4111-8111-111111111114',
   'Local listing four', 'local-customer-uid-00000001', 'Local Customer',
   'local-seller-03-uid-0000001', 14000, 9000, null, 'Rejected', 'seller',
   '2026-01-01T00:00:00Z', '2026-01-01T01:00:00Z'),
  ('dddddddd-dddd-4ddd-8ddd-ddddddddd003', '11111111-1111-4111-8111-111111111114',
   'Local listing four', 'local-customer-uid-00000001', 'Local Customer',
   'local-seller-03-uid-0000001', 14000, 8000, null, 'Rejected', 'seller',
   '2026-01-01T00:00:00Z', '2026-01-01T01:00:00Z'),
  ('dddddddd-dddd-4ddd-8ddd-ddddddddd004', '11111111-1111-4111-8111-111111111111',
   'Local listing one', 'local-customer-uid-00000001', 'Local Customer',
   'local-seller-01-uid-0000001', 10000, 6000, null, 'Rejected', 'seller',
   '2026-01-01T00:00:00Z', '2026-01-01T01:00:00Z');

insert into public.offer_events (offer_id, actor, actor_uid, action, amount_pesewas, created_at)
values
  ('dddddddd-dddd-4ddd-8ddd-ddddddddd001', 'buyer', 'local-customer-uid-00000001', 'offered', 15000, '2026-01-01T00:00:00Z'),
  ('dddddddd-dddd-4ddd-8ddd-ddddddddd001', 'seller', 'local-seller-02-uid-0000001', 'accepted', 15000, '2026-01-01T01:00:00Z'),
  ('dddddddd-dddd-4ddd-8ddd-ddddddddd002', 'buyer', 'local-customer-uid-00000001', 'offered', 9000, '2026-01-01T00:00:00Z'),
  ('dddddddd-dddd-4ddd-8ddd-ddddddddd002', 'seller', 'local-seller-03-uid-0000001', 'rejected', 9000, '2026-01-01T01:00:00Z'),
  ('dddddddd-dddd-4ddd-8ddd-ddddddddd003', 'buyer', 'local-customer-uid-00000001', 'offered', 8000, '2026-01-01T00:00:00Z'),
  ('dddddddd-dddd-4ddd-8ddd-ddddddddd003', 'seller', 'local-seller-03-uid-0000001', 'rejected', 8000, '2026-01-01T01:00:00Z'),
  ('dddddddd-dddd-4ddd-8ddd-ddddddddd004', 'buyer', 'local-customer-uid-00000001', 'offered', 6000, '2026-01-01T00:00:00Z'),
  ('dddddddd-dddd-4ddd-8ddd-ddddddddd004', 'seller', 'local-seller-01-uid-0000001', 'rejected', 6000, '2026-01-01T01:00:00Z');

insert into public.notifications (
  recipient_uid, recipient_role, type, title, message, entity_type, entity_id,
  offer_id, order_id, listing_id, dedupe_key, is_read, read_at, created_at
)
values
  ('local-customer-uid-00000001', 'buyer', 'offer_accepted', 'Offer accepted', 'Offer one accepted', 'offer', 'dddddddd-dddd-4ddd-8ddd-ddddddddd001', 'dddddddd-dddd-4ddd-8ddd-ddddddddd001', null, null, 'local-rehearsal-offer-1', false, null, '2026-01-01T01:00:00Z'),
  ('local-seller-02-uid-0000001', 'seller', 'offer_received', 'Offer received', 'Offer one received', 'offer', 'dddddddd-dddd-4ddd-8ddd-ddddddddd001', 'dddddddd-dddd-4ddd-8ddd-ddddddddd001', null, null, 'local-rehearsal-offer-2', false, null, '2026-01-01T01:00:00Z'),
  ('local-customer-uid-00000001', 'buyer', 'offer_rejected', 'Offer rejected', 'Offer two rejected', 'offer', 'dddddddd-dddd-4ddd-8ddd-ddddddddd002', 'dddddddd-dddd-4ddd-8ddd-ddddddddd002', null, null, 'local-rehearsal-offer-3', false, null, '2026-01-01T01:00:00Z'),
  ('local-seller-03-uid-0000001', 'seller', 'offer_received', 'Offer received', 'Offer two received', 'offer', 'dddddddd-dddd-4ddd-8ddd-ddddddddd002', 'dddddddd-dddd-4ddd-8ddd-ddddddddd002', null, null, 'local-rehearsal-offer-4', false, null, '2026-01-01T01:00:00Z'),
  ('local-customer-uid-00000001', 'buyer', 'offer_rejected', 'Offer rejected', 'Offer three rejected', 'offer', 'dddddddd-dddd-4ddd-8ddd-ddddddddd003', 'dddddddd-dddd-4ddd-8ddd-ddddddddd003', null, null, 'local-rehearsal-offer-5', false, null, '2026-01-01T01:00:00Z'),
  ('local-seller-03-uid-0000001', 'seller', 'offer_received', 'Offer received', 'Offer three received', 'offer', 'dddddddd-dddd-4ddd-8ddd-ddddddddd003', 'dddddddd-dddd-4ddd-8ddd-ddddddddd003', null, null, 'local-rehearsal-offer-6', false, null, '2026-01-01T01:00:00Z'),
  ('local-customer-uid-00000001', 'buyer', 'offer_rejected', 'Offer rejected', 'Offer four rejected', 'offer', 'dddddddd-dddd-4ddd-8ddd-ddddddddd004', 'dddddddd-dddd-4ddd-8ddd-ddddddddd004', null, null, 'local-rehearsal-offer-7', false, null, '2026-01-01T01:00:00Z'),
  ('local-seller-01-uid-0000001', 'seller', 'offer_received', 'Offer received', 'Offer four received', 'offer', 'dddddddd-dddd-4ddd-8ddd-ddddddddd004', 'dddddddd-dddd-4ddd-8ddd-ddddddddd004', null, null, 'local-rehearsal-offer-8', false, null, '2026-01-01T01:00:00Z'),
  ('local-dest-uid-00000001', 'admin', 'admin_moderation', 'Offer audit', 'Offer audit record', 'offer', 'dddddddd-dddd-4ddd-8ddd-ddddddddd004', 'dddddddd-dddd-4ddd-8ddd-ddddddddd004', null, null, 'local-rehearsal-offer-9', false, null, '2026-01-01T01:00:00Z'),
  ('local-seller-03-uid-0000001', 'seller', 'order_received', 'Order received', 'Order received', 'order', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'local-rehearsal-order-1', false, null, '2026-01-01T00:00:00Z'),
  ('local-customer-uid-00000001', 'buyer', 'order_confirmed', 'Order confirmed', 'Order confirmed', 'order', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'local-rehearsal-order-2', false, null, '2026-01-01T01:00:00Z'),
  ('local-customer-uid-00000001', 'buyer', 'order_processing', 'Order processing', 'Order processing', 'order', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'local-rehearsal-order-3', false, null, '2026-01-01T02:00:00Z'),
  ('local-customer-uid-00000001', 'buyer', 'order_dispatched', 'Order dispatched', 'Order dispatched', 'order', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'local-rehearsal-order-4', false, null, '2026-01-01T03:00:00Z'),
  ('local-customer-uid-00000001', 'buyer', 'order_delivered', 'Order delivered', 'Order delivered', 'order', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'local-rehearsal-order-5', false, null, '2026-01-01T04:00:00Z'),
  ('local-dest-uid-00000001', 'admin', 'admin_new_order', 'New order', 'New order audit', 'order', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'local-rehearsal-order-6', false, null, '2026-01-01T00:00:00Z'),
  ('local-dest-uid-00000001', 'admin', 'admin_new_order', 'Order update', 'Order update audit', 'order', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'local-rehearsal-order-7', false, null, '2026-01-01T02:00:00Z'),
  ('local-dest-uid-00000001', 'admin', 'admin_new_order', 'Order delivered audit', 'Order delivered audit', 'order', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', null, 'local-rehearsal-order-8', false, null, '2026-01-01T04:00:00Z');

insert into public.customer_conversations (id, channel, customer_jid, customer_name, listing_id, status, created_at, updated_at)
values ('ffffffff-ffff-4fff-8fff-fffffffffff1', 'whatsapp', 'local-jid@example.invalid', 'Local Customer', null, 'open', '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z');

insert into public.conversation_messages (id, conversation_id, direction, body, created_at)
values ('ffffffff-ffff-4fff-8fff-fffffffffff2', 'ffffffff-ffff-4fff-8fff-fffffffffff1', 'inbound', 'Local synthetic message', '2020-01-01T00:00:00Z');

set local session_replication_role = origin;

commit;
