begin;

create extension if not exists pgtap with schema extensions;
select plan(55);

-- Seed test users, roles, and listings as privileged setup role (rolled back at end)
insert into public.admin_users (firebase_uid, role, is_active, notes)
values ('firebase-retail-admin', 'super_admin', true, 'Super admin test account')
on conflict (firebase_uid) do update set is_active = true;

insert into public.seller_users (firebase_uid, is_active, notes)
values ('firebase-retail-owner', true, 'Authorized store owner test account')
on conflict (firebase_uid) do update set is_active = true;

insert into public.seller_users (firebase_uid, is_active, notes)
values ('firebase-retail-inactive-owner', false, 'Deactivated store owner test account')
on conflict (firebase_uid) do update set is_active = false;

insert into public.profiles (id, full_name)
values
  ('firebase-retail-owner', 'Store Owner'),
  ('firebase-retail-admin', 'Super Admin'),
  ('firebase-retail-customer', 'Shopper'),
  ('firebase-retail-inactive-owner', 'Former Owner')
on conflict (id) do nothing;

insert into public.seller_profiles (user_id, shop_name, location, bio)
values ('firebase-retail-owner', 'THRIFTED Official', 'Accra', 'Central retail store')
on conflict (user_id) do nothing;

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
  stock,
  listing_type
)
values
  (
    '50000000-0000-4000-8000-000000000001',
    'firebase-retail-owner',
    (select id from public.categories where slug = 'vintage'),
    'Single Vintage Jacket',
    'One-of-one curated vintage jacket for retail foundation tests.',
    'Unisex',
    18000,
    'Slightly used',
    'L',
    'Accra',
    'Rider Delivery',
    'published',
    1,
    'single'
  ),
  (
    '50000000-0000-4000-8000-000000000002',
    'firebase-retail-owner',
    (select id from public.categories where slug = 'streetwear'),
    'Multi-Stock Graphic Tee',
    'Multi-stock tee tracked per size for retail foundation tests.',
    'Unisex',
    12000,
    'New',
    'M',
    'Accra',
    'Rider Delivery',
    'published',
    5,
    'multi_stock'
  )
on conflict (id) do nothing;

insert into public.listing_size_stock (listing_id, size_label, stock_quantity)
values
  ('50000000-0000-4000-8000-000000000002', 'M', 3),
  ('50000000-0000-4000-8000-000000000002', 'L', 2)
on conflict (listing_id, size_label) do nothing;

-- ============================================================================
-- Supplier, intake batch, inventory link, and listing cost privacy
-- ============================================================================

-- 1. Anonymous visitor cannot read private suppliers table
set local role anon;
select set_config('request.jwt.claims', '', true);
select is_empty(
  $$select id from public.suppliers$$,
  'Anonymous visitor cannot read suppliers'
);

-- 2. Customer cannot read suppliers
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-customer"}',
  true
);
select is_empty(
  $$select id from public.suppliers$$,
  'Customer cannot read suppliers'
);

-- 3. Customer cannot insert supplier
select throws_ok(
  $$insert into public.suppliers (name, created_by_uid) values ('Sneaky Vendor', 'firebase-retail-customer')$$,
  '42501',
  null,
  'Customer cannot insert suppliers'
);

-- 4. Inactive seller cannot insert supplier
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-inactive-owner"}',
  true
);
select throws_ok(
  $$insert into public.suppliers (name, created_by_uid) values ('Former Vendor', 'firebase-retail-inactive-owner')$$,
  '42501',
  null,
  'Inactive seller cannot insert suppliers'
);

-- 5. Super Admin without seller enrollment cannot insert supplier
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-admin"}',
  true
);
select throws_ok(
  $$insert into public.suppliers (name, created_by_uid) values ('Admin Vendor', 'firebase-retail-admin')$$,
  '42501',
  null,
  'Super Admin without seller enrollment cannot insert suppliers'
);

-- 6. Active Store Owner CAN insert supplier
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-owner"}',
  true
);
select lives_ok(
  $$insert into public.suppliers (id, name, default_settlement_model, created_by_uid)
    values ('10000000-0000-4000-8000-000000000001', 'Kantamanto Hub', 'consignment', 'firebase-retail-owner')$$,
  'Active Store Owner can insert supplier'
);

-- 7. Super Admin CAN read supplier (oversight)
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-admin"}',
  true
);
select is(
  (select count(*)::integer from public.suppliers where id = '10000000-0000-4000-8000-000000000001'),
  1,
  'Super Admin retains read oversight of suppliers'
);

-- 8. Active Store Owner can record intake batch
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-owner"}',
  true
);
select lives_ok(
  $$insert into public.inventory_batches (id, batch_code, supplier_id, item_count_received, settlement_model, total_cost_pesewas, created_by_uid)
    values ('20000000-0000-4000-8000-000000000001', 'B-TEST-001', '10000000-0000-4000-8000-000000000001', 10, 'consignment', 50000, 'firebase-retail-owner')$$,
  'Active Store Owner can insert inventory batch'
);

-- 9. Customer cannot read inventory batches
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-customer"}',
  true
);
select is_empty(
  $$select id from public.inventory_batches$$,
  'Customer cannot read inventory batches'
);

-- 10. Super Admin retains read oversight of inventory batches
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-admin"}',
  true
);
select is(
  (select count(*)::integer from public.inventory_batches where id = '20000000-0000-4000-8000-000000000001'),
  1,
  'Super Admin retains read oversight of inventory batches'
);

-- 11. Customer cannot read listing inventory links
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-customer"}',
  true
);
select is_empty(
  $$select listing_id from public.listing_inventory_links$$,
  'Customer cannot read listing inventory links'
);

-- 12. Customer cannot read listing_costs
select is_empty(
  $$select listing_id from public.listing_costs$$,
  'Customer cannot read listing acquisition costs'
);

-- 13. Customer cannot modify listing_costs
select throws_ok(
  $$insert into public.listing_costs (listing_id, acquisition_cost_pesewas, cleaning_repair_cost_pesewas, currency)
    values ('50000000-0000-4000-8000-000000000001', 1000, 0, 'GHS')$$,
  '42501',
  null,
  'Customer cannot modify listing acquisition costs'
);

-- 14. Active Store Owner can write listing_costs
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-owner"}',
  true
);
select lives_ok(
  $$insert into public.listing_costs (listing_id, acquisition_cost_pesewas, cleaning_repair_cost_pesewas, currency)
    values ('50000000-0000-4000-8000-000000000001', 8000, 1000, 'GHS')$$,
  'Active Store Owner can manage listing costs'
);

-- 15. Active Store Owner can link listing to supplier and batch
select lives_ok(
  $$insert into public.listing_inventory_links (listing_id, supplier_id, batch_id, settlement_model, agreed_payout_pesewas, created_by_uid)
    values ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'consignment', 9000, 'firebase-retail-owner')$$,
  'Active Store Owner can create listing inventory link'
);

-- 16. Super Admin retains read oversight of listing inventory links
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-admin"}',
  true
);
select is(
  (select count(*)::integer from public.listing_inventory_links where listing_id = '50000000-0000-4000-8000-000000000001'),
  1,
  'Super Admin retains read oversight of listing inventory links'
);

-- ============================================================================
-- Supplier settlements & append-only payment ledger
-- ============================================================================

-- 17. Cannot create settlement directly in paid status
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-owner"}',
  true
);
select throws_ok(
  $$insert into public.supplier_settlements (id, supplier_id, batch_id, settlement_model, amount_owed_pesewas, amount_paid_pesewas, status, created_by_uid)
    values ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'consignment', 50000, 0, 'paid', 'firebase-retail-owner')$$,
  '23514',
  null,
  'Settlement cannot be created directly as paid'
);

-- 18. Active Store Owner creates pending settlement
select lives_ok(
  $$insert into public.supplier_settlements (id, supplier_id, batch_id, settlement_model, amount_owed_pesewas, status, created_by_uid)
    values ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'consignment', 50000, 'pending', 'firebase-retail-owner')$$,
  'Active Store Owner can create pending settlement'
);

-- 19. Customer cannot read supplier settlements
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-customer"}',
  true
);
select is_empty(
  $$select id from public.supplier_settlements$$,
  'Customer cannot read supplier settlements'
);

-- 20. Direct UPDATE of amount_paid_pesewas is blocked even if caller sets custom GUC
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-owner"}',
  true
);
select set_config('thrifted.allow_settlement_payment_update', 'true', true);
select throws_ok(
  $$update public.supplier_settlements set amount_paid_pesewas = 50000 where id = '30000000-0000-4000-8000-000000000002'$$,
  '42501',
  null,
  'Direct client UPDATE of amount_paid_pesewas is blocked even with GUC set'
);
select set_config('thrifted.allow_settlement_payment_update', 'false', true);

-- 21. Customer cannot record settlement payment via RPC
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-customer"}',
  true
);
select throws_ok(
  $$select public.record_supplier_settlement_payment('30000000-0000-4000-8000-000000000002', 5000, 'cash', 'CUST-TRY')$$,
  '42501',
  null,
  'Customer cannot record supplier payments'
);

-- 22. Direct INSERT into supplier_settlement_payments is denied even for Store Owner
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-owner"}',
  true
);
select throws_ok(
  $$insert into public.supplier_settlement_payments (settlement_id, amount_pesewas, payment_method, payment_reference, recorded_by_uid)
    values ('30000000-0000-4000-8000-000000000002', 1000, 'cash', 'BYPASS', 'firebase-retail-owner')$$,
  '42501',
  null,
  'Direct insert into supplier_settlement_payments is denied'
);

-- 23. Partial payment via RPC transitions to partially_paid
select is(
  (public.record_supplier_settlement_payment('30000000-0000-4000-8000-000000000002', 20000, 'mobile_money', 'MOMO-TEST-1')).status,
  'partially_paid',
  'Partial payment transitions settlement to partially_paid'
);

-- 24. Overpayment via RPC is rejected
select throws_ok(
  $$select public.record_supplier_settlement_payment('30000000-0000-4000-8000-000000000002', 35000, 'cash', 'CASH-OVER')$$,
  '23514',
  null,
  'Overpayment is rejected'
);

-- 25. Full remaining payment transitions settlement to paid
select is(
  (public.record_supplier_settlement_payment('30000000-0000-4000-8000-000000000002', 30000, 'cash', 'CASH-TEST-2')).status,
  'paid',
  'Final payment transitions settlement to paid'
);

-- 26. Super Admin without seller enrollment cannot record settlement payment
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-admin"}',
  true
);
select throws_ok(
  $$select public.record_supplier_settlement_payment('30000000-0000-4000-8000-000000000002', 100, 'cash', 'NOPE')$$,
  '42501',
  null,
  'Super Admin without seller enrollment cannot record payments'
);

-- 27. Customer cannot read settlement payment ledger
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-customer"}',
  true
);
select is_empty(
  $$select id from public.supplier_settlement_payments$$,
  'Customer cannot read supplier settlement payments'
);

-- 28. Super Admin retains read oversight of payment ledger
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-admin"}',
  true
);
select is(
  (select count(*)::integer from public.supplier_settlement_payments where settlement_id = '30000000-0000-4000-8000-000000000002'),
  2,
  'Super Admin retains read oversight of supplier settlement payments'
);

-- ============================================================================
-- SINGLE vs MULTI-STOCK integrity & size-aware COD checkout
-- ============================================================================

-- 29. Cannot attach per-size stock row to a single listing
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-owner"}',
  true
);
select throws_ok(
  $$insert into public.listing_size_stock (listing_id, size_label, stock_quantity)
    values ('50000000-0000-4000-8000-000000000001', 'L', 1)$$,
  '23514',
  null,
  'Per-size stock rows are rejected for single listings'
);

-- 30. Case-insensitive duplicate size label is rejected
select throws_ok(
  $$insert into public.listing_size_stock (listing_id, size_label, stock_quantity)
    values ('50000000-0000-4000-8000-000000000002', 'm', 1)$$,
  '23505',
  null,
  'Case-insensitive duplicate size labels are rejected'
);

-- 31. Cannot switch multi_stock listing to single while size rows exist
select throws_ok(
  $$update public.listings set listing_type = 'single', stock = 1 where id = '50000000-0000-4000-8000-000000000002'$$,
  '23514',
  null,
  'Cannot switch multi_stock listing to single while size stock rows exist'
);

-- 32. SINGLE checkout rejects quantity > 1
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-customer"}',
  true
);
select throws_ok(
  $$select public.place_cod_order(
    '60000000-0000-4000-8000-000000000001', 'Shopper One', '0245550100', 'Accra', '12 Market Road, Accra', null,
    '[{"listing_id":"50000000-0000-4000-8000-000000000001","quantity":2,"expected_unit_price_pesewas":18000}]'::jsonb
  )$$,
  '22023',
  null,
  'SINGLE listing rejects quantity greater than 1'
);

-- 33. SINGLE checkout ignores spoofed selected_size and records listing.size ('L')
select is(
  (select item.selected_size
     from public.order_items as item
    where item.order_id = (
      public.place_cod_order(
        '60000000-0000-4000-8000-000000000002', 'Shopper One', '0245550100', 'Accra', '12 Market Road, Accra', null,
        '[{"listing_id":"50000000-0000-4000-8000-000000000001","quantity":1,"expected_unit_price_pesewas":18000,"selected_size":"SPOOFED"}]'::jsonb
      )
    ).id),
  'L',
  'SINGLE listing ignores spoofed selected_size and stores canonical listing size'
);

-- 34. MULTI-STOCK checkout rejects missing selected_size
select throws_ok(
  $$select public.place_cod_order(
    '60000000-0000-4000-8000-000000000003', 'Shopper One', '0245550100', 'Accra', '12 Market Road, Accra', null,
    '[{"listing_id":"50000000-0000-4000-8000-000000000002","quantity":1,"expected_unit_price_pesewas":12000}]'::jsonb
  )$$,
  '22023',
  null,
  'MULTI-STOCK listing requires selected_size'
);

-- 35. MULTI-STOCK checkout rejects invalid/unavailable size
select throws_ok(
  $$select public.place_cod_order(
    '60000000-0000-4000-8000-000000000004', 'Shopper One', '0245550100', 'Accra', '12 Market Road, Accra', null,
    '[{"listing_id":"50000000-0000-4000-8000-000000000002","quantity":1,"expected_unit_price_pesewas":12000,"selected_size":"XXL"}]'::jsonb
  )$$,
  '23514',
  null,
  'MULTI-STOCK listing rejects unavailable size'
);

-- 36. MULTI-STOCK checkout atomically decrements both selected size and parent listing stock
select public.place_cod_order(
  '60000000-0000-4000-8000-000000000005', 'Shopper One', '0245550100', 'Accra', '12 Market Road, Accra', null,
  '[{"listing_id":"50000000-0000-4000-8000-000000000002","quantity":2,"expected_unit_price_pesewas":12000,"selected_size":"M"}]'::jsonb
);
select is(
  (select s.stock_quantity::text || ':' || l.stock::text
     from public.listing_size_stock as s
     join public.listings as l on l.id = s.listing_id
    where s.listing_id = '50000000-0000-4000-8000-000000000002'
      and s.size_label = 'M'),
  '1:3',
  'MULTI-STOCK checkout decrements both size stock (3->1) and parent stock (5->3)'
);

-- 37. Idempotent retry does not double-decrement stock
select public.place_cod_order(
  '60000000-0000-4000-8000-000000000005', 'Shopper One', '0245550100', 'Accra', '12 Market Road, Accra', null,
  '[{"listing_id":"50000000-0000-4000-8000-000000000002","quantity":2,"expected_unit_price_pesewas":12000,"selected_size":"M"}]'::jsonb
);
select is(
  (select s.stock_quantity::text || ':' || l.stock::text
     from public.listing_size_stock as s
     join public.listings as l on l.id = s.listing_id
    where s.listing_id = '50000000-0000-4000-8000-000000000002'
      and s.size_label = 'M'),
  '1:3',
  'Idempotent retry does not decrement size or parent stock twice'
);

-- 38. Cancellation restores exact selected_size quantity
select public.transition_order_status(
  (select id from public.orders where idempotency_key = '60000000-0000-4000-8000-000000000005'),
  'cancelled'
);
select is(
  (select s.stock_quantity::text || ':' || l.stock::text
     from public.listing_size_stock as s
     join public.listings as l on l.id = s.listing_id
    where s.listing_id = '50000000-0000-4000-8000-000000000002'
      and s.size_label = 'M'),
  '3:5',
  'Cancellation restores exact selected_size (1->3) and parent stock (3->5)'
);

-- 39. order_items.selected_size snapshot is immutable
reset role;
select throws_ok(
  $$update public.order_items
       set selected_size = 'XL'
     where order_id = (select id from public.orders where idempotency_key = '60000000-0000-4000-8000-000000000005')$$,
  '23514',
  null,
  'order_items.selected_size snapshot is immutable'
);

-- ============================================================================
-- Clothing drops publication guards & visibility
-- ============================================================================

set local role anon;
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-owner"}',
  true
);

-- 40. Direct insert in published status is blocked
select throws_ok(
  $$insert into public.clothing_drops (id, title, scheduled_for, intended_weekday, status, created_by_uid)
    values ('40000000-0000-4000-8000-000000000099', 'Bypass Drop', now(), 'monday', 'published', 'firebase-retail-owner')$$,
  '23514',
  null,
  'Direct insert of clothing drop in published status is blocked'
);

-- 41. Draft drop is hidden from anonymous visitor
insert into public.clothing_drops (id, title, scheduled_for, intended_weekday, status, created_by_uid)
values ('40000000-0000-4000-8000-000000000001', 'Saturday Edit', now() + interval '2 days', 'saturday', 'draft', 'firebase-retail-owner');

select set_config('request.jwt.claims', '', true);
select is_empty(
  $$select id from public.clothing_drops where id = '40000000-0000-4000-8000-000000000001'$$,
  'Draft clothing drop is hidden from public readers'
);

-- 42. Publishing empty drop is rejected
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-owner"}',
  true
);
select throws_ok(
  $$select public.publish_clothing_drop('40000000-0000-4000-8000-000000000001', false)$$,
  '23514',
  null,
  'Cannot publish drop with zero assigned products'
);

-- 43. Super Admin without seller enrollment cannot publish drop
insert into public.drop_products (drop_id, listing_id, position)
values ('40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002', 0);

select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-admin"}',
  true
);
select throws_ok(
  $$select public.publish_clothing_drop('40000000-0000-4000-8000-000000000001', false)$$,
  '42501',
  null,
  'Super Admin without seller enrollment cannot publish clothing drops'
);

-- 44. Active Store Owner publishes drop and public can read it
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-owner"}',
  true
);
select public.publish_clothing_drop('40000000-0000-4000-8000-000000000001', false);

select set_config('request.jwt.claims', '', true);
select is(
  (select count(*)::integer from public.clothing_drops where id = '40000000-0000-4000-8000-000000000001'),
  1,
  'Published clothing drop is visible to public readers'
);

-- ============================================================================
-- Multi-size checkout & atomic metadata/drop RPCs
-- ============================================================================

-- Seed single listing back to stock 1 so duplicate-line rejection tests cleanly
reset role;
update public.listings
   set stock = 1
 where id = '50000000-0000-4000-8000-000000000001';

insert into public.suppliers (id, name, default_settlement_model, created_by_uid)
values
  ('70000000-0000-4000-8000-000000000001', 'RPC Supplier One', 'wholesale', 'firebase-retail-owner'),
  ('70000000-0000-4000-8000-000000000002', 'RPC Supplier Two', 'consignment', 'firebase-retail-owner')
on conflict (id) do nothing;

insert into public.inventory_batches (
  id, batch_code, supplier_id, received_date, item_count_received, settlement_model, total_cost_pesewas, created_by_uid
)
values (
  '71000000-0000-4000-8000-000000000001', 'RPC-BATCH-1', '70000000-0000-4000-8000-000000000001',
  current_date, 5, 'wholesale', 25000, 'firebase-retail-owner'
)
on conflict (id) do nothing;

set local role anon;
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-customer"}',
  true
);

-- 45. Duplicate (listing_id, lower(selected_size)) is rejected
select throws_ok(
  $$select public.place_cod_order(
    '60000000-0000-4000-8000-000000000010', 'Shopper One', '0245550100', 'Accra', '12 Market Road, Accra', null,
    '[{"listing_id":"50000000-0000-4000-8000-000000000002","quantity":1,"expected_unit_price_pesewas":12000,"selected_size":"M"},{"listing_id":"50000000-0000-4000-8000-000000000002","quantity":1,"expected_unit_price_pesewas":12000,"selected_size":"m"}]'::jsonb
  )$$,
  '22023',
  null,
  'Multi-size checkout rejects case-insensitive duplicate listing and size lines'
);

-- 46. Single-piece listing rejects multiple lines even with distinct sizes
select throws_ok(
  $$select public.place_cod_order(
    '60000000-0000-4000-8000-000000000011', 'Shopper One', '0245550100', 'Accra', '12 Market Road, Accra', null,
    '[{"listing_id":"50000000-0000-4000-8000-000000000001","quantity":1,"expected_unit_price_pesewas":18000,"selected_size":"M"},{"listing_id":"50000000-0000-4000-8000-000000000001","quantity":1,"expected_unit_price_pesewas":18000,"selected_size":"L"}]'::jsonb
  )$$,
  '22023',
  null,
  'SINGLE listing rejects multiple lines even with distinct sizes'
);

-- 47. Multi-size checkout allows M x 2 and L x 1 from the same listing in one order
select public.place_cod_order(
  '60000000-0000-4000-8000-000000000012', 'Shopper One', '0245550100', 'Accra', '12 Market Road, Accra', null,
  '[{"listing_id":"50000000-0000-4000-8000-000000000002","quantity":2,"expected_unit_price_pesewas":12000,"selected_size":"M"},{"listing_id":"50000000-0000-4000-8000-000000000002","quantity":1,"expected_unit_price_pesewas":12000,"selected_size":"L"}]'::jsonb
);
select is(
  (select
     (select stock_quantity from public.listing_size_stock where listing_id = '50000000-0000-4000-8000-000000000002' and size_label = 'M')::text
     || ':' ||
     (select stock_quantity from public.listing_size_stock where listing_id = '50000000-0000-4000-8000-000000000002' and size_label = 'L')::text
     || ':' ||
     (select stock from public.listings where id = '50000000-0000-4000-8000-000000000002')::text
  ),
  '1:1:2',
  'Multi-size checkout decrements M (3->1), L (2->1), and parent stock (5->2)'
);

-- 48. Idempotent retry with reversed item order returns same order without double deduction
select is(
  (public.place_cod_order(
    '60000000-0000-4000-8000-000000000012', 'Shopper One', '0245550100', 'Accra', '12 Market Road, Accra', null,
    '[{"listing_id":"50000000-0000-4000-8000-000000000002","quantity":1,"expected_unit_price_pesewas":12000,"selected_size":"L"},{"listing_id":"50000000-0000-4000-8000-000000000002","quantity":2,"expected_unit_price_pesewas":12000,"selected_size":"M"}]'::jsonb
  )).id,
  (select id from public.orders where idempotency_key = '60000000-0000-4000-8000-000000000012'),
  'Idempotent retry with reversed multi-size item order returns the original order'
);

-- 49. Cancellation restores both M and L sizes and parent stock
select public.transition_order_status(
  (select id from public.orders where idempotency_key = '60000000-0000-4000-8000-000000000012'),
  'cancelled'
);
select is(
  (select
     (select stock_quantity from public.listing_size_stock where listing_id = '50000000-0000-4000-8000-000000000002' and size_label = 'M')::text
     || ':' ||
     (select stock_quantity from public.listing_size_stock where listing_id = '50000000-0000-4000-8000-000000000002' and size_label = 'L')::text
     || ':' ||
     (select stock from public.listings where id = '50000000-0000-4000-8000-000000000002')::text
  ),
  '3:2:5',
  'Cancelling multi-size order restores M (1->3), L (1->2), and parent stock (2->5)'
);

-- 50. Super Admin without seller enrollment cannot call save_listing_retail_metadata
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-admin"}',
  true
);
select throws_ok(
  $$select public.save_listing_retail_metadata(
    '50000000-0000-4000-8000-000000000002', 'multi_stock', 5,
    '[{"size_label":"M","stock_quantity":3},{"size_label":"L","stock_quantity":2}]'::jsonb,
    5000, 500, null, null, 'unassigned', null, null
  )$$,
  '42501',
  null,
  'Super Admin without seller enrollment cannot call save_listing_retail_metadata'
);

-- 51. Mismatched supplier/batch rolls back atomically in save_listing_retail_metadata
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-owner"}',
  true
);
select throws_ok(
  $$select public.save_listing_retail_metadata(
    '50000000-0000-4000-8000-000000000002', 'multi_stock', 6,
    '[{"size_label":"M","stock_quantity":4},{"size_label":"L","stock_quantity":2}]'::jsonb,
    7000, 1000, '70000000-0000-4000-8000-000000000002', '71000000-0000-4000-8000-000000000001',
    'consignment', 6000, null
  )$$,
  '23514',
  null,
  'save_listing_retail_metadata rejects mismatched supplier and intake batch atomically'
);

-- 52. Super Admin without seller enrollment cannot call set_drop_products
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-admin"}',
  true
);
select throws_ok(
  $$select public.set_drop_products(
    '40000000-0000-4000-8000-000000000001',
    array['50000000-0000-4000-8000-000000000002']::uuid[]
  )$$,
  '42501',
  null,
  'Super Admin without seller enrollment cannot call set_drop_products'
);

-- 53. Published drop cannot be emptied via set_drop_products
select set_config(
  'request.jwt.claims',
  '{"iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8","sub":"firebase-retail-owner"}',
  true
);
select throws_ok(
  $$select public.set_drop_products('40000000-0000-4000-8000-000000000001', '{}'::uuid[])$$,
  '23514',
  null,
  'Published clothing drop cannot be emptied via set_drop_products'
);

-- 54. Nonexistent listing ID in set_drop_products rolls back without removing existing drop products
select throws_ok(
  $$select public.set_drop_products(
    '40000000-0000-4000-8000-000000000001',
    array['50000000-0000-4000-8000-999999999999']::uuid[]
  )$$,
  'P0002',
  null,
  'set_drop_products rejects nonexistent listing ID atomically'
);

-- 55. Atomic save_listing_retail_metadata handles case-label normalization and supplier/batch link
select is(
  (public.save_listing_retail_metadata(
    '50000000-0000-4000-8000-000000000002', 'multi_stock', 6,
    '[{"size_label":"m","stock_quantity":4},{"size_label":"L","stock_quantity":2}]'::jsonb,
    6000, 500, '70000000-0000-4000-8000-000000000001', '71000000-0000-4000-8000-000000000001',
    'wholesale', 5500, 'Atomic RPC test'
  ))->>'stock',
  '6',
  'save_listing_retail_metadata atomically updates sizes, stock, costs, and supplier link'
);

select * from finish();
rollback;
