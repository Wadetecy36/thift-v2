begin;

create extension if not exists pgtap with schema extensions;
select plan(24);

-- Self-contained fixture identities and listings (safe inside transaction rollback)
insert into public.profiles (id, full_name, phone, default_location)
values
  ('firebase-msg-seller-a', 'Msg Seller A', '+233245550101', 'Accra'),
  ('firebase-msg-seller-b', 'Msg Seller B', '+233245550102', 'Kumasi'),
  ('firebase-msg-buyer-c', 'Msg Buyer C', '+233245550103', 'Accra')
on conflict (id) do nothing;

insert into public.seller_profiles (user_id, shop_name, location)
values
  ('firebase-msg-seller-a', 'Msg Shop A', 'Accra'),
  ('firebase-msg-seller-b', 'Msg Shop B', 'Kumasi')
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
  stock
)
values
  (
    '20000000-0000-0000-0000-000000000201',
    'firebase-msg-seller-a',
    (select id from public.categories where slug = 'vintage'),
    'Messaging Published Vintage Windbreaker',
    'Published listing used to verify buyer-to-seller messaging foundation.',
    'Unisex',
    18000,
    'Slightly used',
    'M',
    'Accra',
    'Pickup & Rider Delivery',
    'published',
    1
  ),
  (
    '20000000-0000-0000-0000-000000000202',
    'firebase-msg-seller-a',
    (select id from public.categories where slug = 'vintage'),
    'Messaging Draft Bomber Jacket',
    'Draft listing used to verify conversations cannot be started on unpublished items.',
    'Unisex',
    21000,
    'New',
    'L',
    'Accra',
    'Pickup only',
    'draft',
    1
  )
on conflict (id) do nothing;

create or replace function pg_temp.try_insert_marketplace_conversation(
  p_buyer_uid text,
  p_seller_uid text,
  p_listing_id uuid
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_id uuid;
begin
  insert into public.marketplace_conversations (buyer_uid, seller_uid, listing_id)
  values (p_buyer_uid, p_seller_uid, p_listing_id)
  returning id into created_id;
  return created_id;
exception
  when others then
    return null;
end;
$$;

create or replace function pg_temp.try_insert_marketplace_message(
  p_conversation_id uuid,
  p_sender_uid text,
  p_body text,
  p_recipient_uid text default null,
  p_client_message_id text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_id uuid;
begin
  if p_recipient_uid is null then
    insert into public.marketplace_messages (conversation_id, sender_uid, body, client_message_id)
    values (p_conversation_id, p_sender_uid, p_body, p_client_message_id)
    returning id into created_id;
  else
    insert into public.marketplace_messages (
      conversation_id,
      sender_uid,
      recipient_uid,
      body,
      client_message_id
    )
    values (p_conversation_id, p_sender_uid, p_recipient_uid, p_body, p_client_message_id)
    returning id into created_id;
  end if;
  return created_id;
exception
  when others then
    return null;
end;
$$;

create or replace function pg_temp.try_tamper_message_body(p_message_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.marketplace_messages
     set body = 'Tampered message body'
   where id = p_message_id;
  if found then
    return 1;
  end if;
  return 0;
exception
  when others then
    return 0;
end;
$$;

-- Assertion 1: RLS enabled and forced on both messaging tables
select is(
  (select count(*)::integer
   from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relname in ('marketplace_conversations', 'marketplace_messages')
     and c.relrowsecurity is true
     and c.relforcerowsecurity is true),
  2,
  'marketplace_conversations and marketplace_messages both have RLS enabled and forced'
);

-- Assertion 2: Least-privilege anon grant matrix on messaging tables
select ok(
  has_table_privilege('anon', 'public.marketplace_conversations', 'SELECT')
    and has_table_privilege('anon', 'public.marketplace_conversations', 'INSERT')
    and not has_table_privilege('anon', 'public.marketplace_conversations', 'UPDATE')
    and not has_table_privilege('anon', 'public.marketplace_conversations', 'DELETE')
    and has_table_privilege('anon', 'public.marketplace_messages', 'SELECT')
    and has_table_privilege('anon', 'public.marketplace_messages', 'INSERT')
    and not has_table_privilege('anon', 'public.marketplace_messages', 'DELETE'),
  'anon holds least-privilege grants on marketplace_conversations and marketplace_messages'
);

set local role anon;

-- Assertion 3: Invalid self-conversation rejected
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_insert_marketplace_conversation(
    'firebase-msg-seller-a',
    'firebase-msg-seller-a',
    '20000000-0000-0000-0000-000000000201'
  ),
  null::uuid,
  'self-conversation where buyer_uid equals seller_uid is rejected'
);

-- Assertions 4-5: Invalid seller_uid mismatch and draft listing rejected
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-buyer-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_insert_marketplace_conversation(
    'firebase-msg-buyer-c',
    'firebase-msg-seller-b',
    '20000000-0000-0000-0000-000000000201'
  ),
  null::uuid,
  'conversation pairing a listing with a mismatched seller_uid is rejected'
);
select is(
  pg_temp.try_insert_marketplace_conversation(
    'firebase-msg-buyer-c',
    'firebase-msg-seller-a',
    '20000000-0000-0000-0000-000000000202'
  ),
  null::uuid,
  'conversation creation on an unpublished draft listing is rejected'
);

-- Assertions 6-7: Valid conversation creation + duplicate prevention / idempotent RPC
reset role;
create temp table pg_temp.msg_conv_ref (id uuid not null);
grant select, insert on table pg_temp.msg_conv_ref to anon;
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-buyer-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
insert into pg_temp.msg_conv_ref (id)
select (public.get_or_create_marketplace_conversation('20000000-0000-0000-0000-000000000201')).id;

select ok(
  (select count(*) = 1 from pg_temp.msg_conv_ref),
  'buyer creates a valid conversation via get_or_create_marketplace_conversation'
);
select is(
  pg_temp.try_insert_marketplace_conversation(
    'firebase-msg-buyer-c',
    'firebase-msg-seller-a',
    '20000000-0000-0000-0000-000000000201'
  ),
  null::uuid,
  'duplicate direct insert for identical buyer/seller/listing is rejected'
);

-- Assertion 8 (a): Buyer reads own conversation
select is(
  (select count(*)::integer
   from public.marketplace_conversations
   where id = (select id from pg_temp.msg_conv_ref limit 1)),
  1,
  'buyer can read their own marketplace conversation'
);

-- Assertion 9 (b): Seller reads own conversation
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer
   from public.marketplace_conversations
   where id = (select id from pg_temp.msg_conv_ref limit 1)),
  1,
  'seller can read their own marketplace conversation'
);

-- Assertions 10-11 (c, d): Unrelated user cannot read conversation or insert messages
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-seller-b","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer from public.marketplace_conversations),
  0,
  'unrelated user cannot read buyer-seller marketplace conversations'
);
select is(
  pg_temp.try_insert_marketplace_message(
    (select id from pg_temp.msg_conv_ref limit 1),
    'firebase-msg-seller-b',
    'Intruder message'
  ),
  null::uuid,
  'unrelated user cannot insert messages into another conversation'
);

-- Assertion 12 (c anon): Unauthenticated anon reads zero conversations and messages
select set_config('request.jwt.claims', '', true);
select is(
  (select count(*)::integer from public.marketplace_conversations)
    + (select count(*)::integer from public.marketplace_messages),
  0,
  'unauthenticated anon reads zero marketplace conversations and messages'
);

-- Assertions 13-14 (e): Buyer cannot impersonate seller or spoof wrong recipient_uid
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-buyer-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  pg_temp.try_insert_marketplace_message(
    (select id from pg_temp.msg_conv_ref limit 1),
    'firebase-msg-seller-a',
    'Spoofed seller message'
  ),
  null::uuid,
  'buyer cannot impersonate seller when inserting a message'
);
select is(
  pg_temp.try_insert_marketplace_message(
    (select id from pg_temp.msg_conv_ref limit 1),
    'firebase-msg-buyer-c',
    'Wrong recipient spoof',
    'firebase-msg-seller-b'
  ),
  null::uuid,
  'sender cannot supply a non-participant recipient_uid'
);

-- Assertions 15-17: Valid message insert updates seller_unread_count, prevents duplicate client_message_id, and blocks body tampering
reset role;
create temp table pg_temp.msg_first_ref (id uuid not null);
grant select, insert on table pg_temp.msg_first_ref to anon;
create temp table pg_temp.msg_diag (
  ack_rc integer,
  read_rc integer
);
grant select, insert, update on table pg_temp.msg_diag to anon;
insert into pg_temp.msg_diag (ack_rc, read_rc) values (null, null);
set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-buyer-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
insert into pg_temp.msg_first_ref (id)
select pg_temp.try_insert_marketplace_message(
  (select id from pg_temp.msg_conv_ref limit 1),
  'firebase-msg-buyer-c',
  'Hello! Is this windbreaker still available?',
  null,
  'client-msg-1'
);

select ok(
  (select seller_unread_count = 1 and buyer_unread_count = 0 and last_message_at is not null
   from public.marketplace_conversations
   where id = (select id from pg_temp.msg_conv_ref limit 1)),
  'sending first buyer message increments seller_unread_count to 1 and sets last_message_at'
);
select is(
  pg_temp.try_insert_marketplace_message(
    (select id from pg_temp.msg_conv_ref limit 1),
    'firebase-msg-buyer-c',
    'Duplicate retry',
    null,
    'client-msg-1'
  ),
  null::uuid,
  'duplicate client_message_id from same sender in conversation is rejected'
);
select is(
  pg_temp.try_tamper_message_body((select id from pg_temp.msg_first_ref limit 1)),
  0,
  'sender cannot mutate message body after insert'
);

-- Assertions 18-20: Seller unread count, delivery ack, and mark_marketplace_messages_read reset
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-seller-a","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  public.get_unread_marketplace_message_count(),
  1,
  'seller get_unread_marketplace_message_count returns 1 before reading'
);
select diag(
  format(
    'PRE-ACK diag: role=%s sub=%s jwt_ok=%s conv=%s msg=%s msg_row=(sender=%s,recip=%s,deliv=%s,read=%s) conv_unread=%s ack_owner=%s(secdef=%s,bypassrls=%s)',
    current_user,
    coalesce(auth.jwt()->>'sub', '<null>'),
    public.is_thrifted_firebase_jwt(),
    (select id from pg_temp.msg_conv_ref limit 1),
    (select id from pg_temp.msg_first_ref limit 1),
    (select sender_uid from public.marketplace_messages where id = (select id from pg_temp.msg_first_ref limit 1)),
    (select recipient_uid from public.marketplace_messages where id = (select id from pg_temp.msg_first_ref limit 1)),
    (select delivered_at from public.marketplace_messages where id = (select id from pg_temp.msg_first_ref limit 1)),
    (select read_at from public.marketplace_messages where id = (select id from pg_temp.msg_first_ref limit 1)),
    (select seller_unread_count from public.marketplace_conversations where id = (select id from pg_temp.msg_conv_ref limit 1)),
    (select r.rolname from pg_proc p join pg_roles r on r.oid = p.proowner where p.proname = 'ack_marketplace_messages_delivered' and p.pronamespace = 'public'::regnamespace limit 1),
    (select p.prosecdef from pg_proc p where p.proname = 'ack_marketplace_messages_delivered' and p.pronamespace = 'public'::regnamespace limit 1),
    (select r.rolbypassrls from pg_proc p join pg_roles r on r.oid = p.proowner where p.proname = 'ack_marketplace_messages_delivered' and p.pronamespace = 'public'::regnamespace limit 1)
  )
);

update pg_temp.msg_diag
   set ack_rc = public.ack_marketplace_messages_delivered((select id from pg_temp.msg_conv_ref limit 1));

select diag(
  format(
    'POST-ACK diag: ack_rc=%s msg_row=(deliv=%s,read=%s) conv_unread=%s',
    (select ack_rc from pg_temp.msg_diag limit 1),
    (select delivered_at from public.marketplace_messages where id = (select id from pg_temp.msg_first_ref limit 1)),
    (select read_at from public.marketplace_messages where id = (select id from pg_temp.msg_first_ref limit 1)),
    (select seller_unread_count from public.marketplace_conversations where id = (select id from pg_temp.msg_conv_ref limit 1))
  )
);

select ok(
  (select ack_rc = 1 from pg_temp.msg_diag limit 1)
    and (select delivered_at is not null and read_at is null
         from public.marketplace_messages
         where id = (select id from pg_temp.msg_first_ref limit 1)),
  'ack_marketplace_messages_delivered marks incoming message delivered without marking it read'
);

update pg_temp.msg_diag
   set read_rc = public.mark_marketplace_messages_read((select id from pg_temp.msg_conv_ref limit 1));

select diag(
  format(
    'POST-READ diag: read_rc=%s unread_rpc=%s msg_row=(deliv=%s,read=%s) conv=(seller_unread=%s,seller_last_read=%s) skip_guc=%s',
    (select read_rc from pg_temp.msg_diag limit 1),
    public.get_unread_marketplace_message_count(),
    (select delivered_at from public.marketplace_messages where id = (select id from pg_temp.msg_first_ref limit 1)),
    (select read_at from public.marketplace_messages where id = (select id from pg_temp.msg_first_ref limit 1)),
    (select seller_unread_count from public.marketplace_conversations where id = (select id from pg_temp.msg_conv_ref limit 1)),
    (select seller_last_read_at from public.marketplace_conversations where id = (select id from pg_temp.msg_conv_ref limit 1)),
    coalesce(pg_catalog.current_setting('thrifted.skip_message_unread_sync', true), '<unset>')
  )
);

select ok(
  (select read_rc = 1 from pg_temp.msg_diag limit 1)
    and public.get_unread_marketplace_message_count() = 0
    and (select read_at is not null
         from public.marketplace_messages
         where id = (select id from pg_temp.msg_first_ref limit 1)),
  'mark_marketplace_messages_read sets read_at and resets seller unread count to 0'
);

-- Assertion 21 (c): Unrelated user still reads zero messages after messages exist
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-seller-b","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select is(
  (select count(*)::integer from public.marketplace_messages),
  0,
  'unrelated user cannot read messages in another conversation'
);

-- Assertion 22 (g): Deterministic pagination ordering on equal created_at timestamps
reset role;
insert into public.marketplace_messages (
  id,
  conversation_id,
  sender_uid,
  recipient_uid,
  body,
  created_at
)
values
  (
    '99000000-0000-0000-0000-000000000002',
    (select id from pg_temp.msg_conv_ref limit 1),
    'firebase-msg-seller-a',
    'firebase-msg-buyer-c',
    'Tie-break message two',
    '2026-12-23T12:00:00.000Z'::timestamptz
  ),
  (
    '99000000-0000-0000-0000-000000000001',
    (select id from pg_temp.msg_conv_ref limit 1),
    'firebase-msg-seller-a',
    'firebase-msg-buyer-c',
    'Tie-break message one',
    '2026-12-23T12:00:00.000Z'::timestamptz
  );

set local role anon;
select set_config(
  'request.jwt.claims',
  '{"sub":"firebase-msg-buyer-c","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select ok(
  (select array_agg(id order by created_at asc, id asc)
   from (
     select id, created_at
     from public.marketplace_messages
     where conversation_id = (select id from pg_temp.msg_conv_ref limit 1)
       and created_at = '2026-12-23T12:00:00.000Z'::timestamptz
     order by created_at asc, id asc
     limit 1 offset 0
   ) p1)
   = array['99000000-0000-0000-0000-000000000001'::uuid]
  and
  (select array_agg(id order by created_at asc, id asc)
   from (
     select id, created_at
     from public.marketplace_messages
     where conversation_id = (select id from pg_temp.msg_conv_ref limit 1)
       and created_at = '2026-12-23T12:00:00.000Z'::timestamptz
     order by created_at asc, id asc
     limit 1 offset 1
   ) p2)
   = array['99000000-0000-0000-0000-000000000002'::uuid],
  'message pagination ordering is deterministic using (created_at, id) on equal timestamps'
);

-- Assertion 23: Admin can read conversations/messages for moderation but cannot inject/impersonate messages
select set_config(
  'request.jwt.claims',
  '{"sub":"DXKaXE98rVNVhAgPApxIZDdNgNJ2","iss":"https://securetoken.google.com/thrifted-173b8","aud":"thrifted-173b8"}',
  true
);
select ok(
  (select count(*) >= 1 from public.marketplace_conversations where id = (select id from pg_temp.msg_conv_ref limit 1))
    and (select count(*) = 3 from public.marketplace_messages where conversation_id = (select id from pg_temp.msg_conv_ref limit 1))
    and pg_temp.try_insert_marketplace_message(
          (select id from pg_temp.msg_conv_ref limit 1),
          'DXKaXE98rVNVhAgPApxIZDdNgNJ2',
          'Admin cannot inject messages into buyer-seller chats'
        ) is null,
  'admin can read marketplace conversations and messages for moderation without sending messages into third-party chats'
);

-- Assertion 24: Both messaging tables belong to supabase_realtime publication
reset role;
select is(
  (select count(*)::integer
   from pg_publication_tables
   where pubname = 'supabase_realtime'
     and schemaname = 'public'
     and tablename in ('marketplace_conversations', 'marketplace_messages')),
  2,
  'marketplace_conversations and marketplace_messages are both published in supabase_realtime'
);

select * from finish();
rollback;
