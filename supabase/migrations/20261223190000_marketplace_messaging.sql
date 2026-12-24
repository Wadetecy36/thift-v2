begin;

-- ============================================================================
-- Forward-only migration: THRIFTED Buyer-to-Seller Marketplace Messaging
--
-- Features:
--   1. public.marketplace_conversations & public.marketplace_messages with
--      UUID primary keys, Firebase UID participant columns, listing FK,
--      delivery/read timestamps, and optional future Cloudflare R2 attachment
--      metadata fields.
--   2. Strict RLS (enabled and forced) using public.is_thrifted_firebase_jwt()
--      on anon and authenticated roles, participant-only reads/inserts,
--      impersonation and participant-tampering prevention, and read-only
--      administrator moderation access via public.is_thrifted_admin().
--   3. Trigger-maintained unread counters and last-message metadata on
--      marketplace_conversations so unread badges require O(unread) reads
--      without expensive message count scans, plus atomic RPC helpers.
--   4. Idempotent addition of both tables to supabase_realtime without
--      weakening existing publication security or RLS.
-- ============================================================================

create table public.marketplace_conversations (
  id uuid primary key default gen_random_uuid(),
  buyer_uid text not null check (
    char_length(btrim(buyer_uid)) between 1 and 128
    and buyer_uid = btrim(buyer_uid)
  ),
  seller_uid text not null check (
    char_length(btrim(seller_uid)) between 1 and 128
    and seller_uid = btrim(seller_uid)
  ),
  listing_id uuid not null references public.listings (id) on delete cascade,
  last_message_at timestamptz,
  last_message_preview text check (
    last_message_preview is null or char_length(last_message_preview) <= 200
  ),
  last_message_sender_uid text check (
    last_message_sender_uid is null
    or last_message_sender_uid = buyer_uid
    or last_message_sender_uid = seller_uid
  ),
  buyer_unread_count integer not null default 0 check (buyer_unread_count >= 0),
  seller_unread_count integer not null default 0 check (seller_unread_count >= 0),
  buyer_last_read_at timestamptz,
  seller_last_read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint marketplace_conversations_distinct_participants check (buyer_uid <> seller_uid),
  constraint marketplace_conversations_unique_buyer_seller_listing unique (buyer_uid, seller_uid, listing_id)
);

-- Lookup & inbox ordering indexes (deterministic keyset sorting by activity, then created_at, then id)
create index marketplace_conversations_buyer_activity_idx
  on public.marketplace_conversations (buyer_uid, last_message_at desc nulls last, created_at desc, id desc);

create index marketplace_conversations_seller_activity_idx
  on public.marketplace_conversations (seller_uid, last_message_at desc nulls last, created_at desc, id desc);

-- Partial indexes for O(unread conversations) badge count hydration
create index marketplace_conversations_buyer_unread_idx
  on public.marketplace_conversations (buyer_uid)
  where buyer_unread_count > 0;

create index marketplace_conversations_seller_unread_idx
  on public.marketplace_conversations (seller_uid)
  where seller_unread_count > 0;

create index marketplace_conversations_listing_idx
  on public.marketplace_conversations (listing_id);

drop trigger if exists set_marketplace_conversations_updated_at on public.marketplace_conversations;
create trigger set_marketplace_conversations_updated_at
  before update on public.marketplace_conversations
  for each row
  execute function public.set_updated_at();

create table public.marketplace_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.marketplace_conversations (id) on delete cascade,
  sender_uid text not null check (
    char_length(btrim(sender_uid)) between 1 and 128
    and sender_uid = btrim(sender_uid)
  ),
  recipient_uid text not null default '' check (
    char_length(btrim(recipient_uid)) between 1 and 128
    and recipient_uid = btrim(recipient_uid)
  ),
  body text not null default '' check (char_length(body) <= 2000),
  client_message_id text check (
    client_message_id is null
    or (
      char_length(btrim(client_message_id)) between 1 and 128
      and client_message_id = btrim(client_message_id)
    )
  ),
  -- Optional attachment metadata fields reserved for Cloudflare R2 integration
  attachment_key text check (
    attachment_key is null
    or (
      char_length(btrim(attachment_key)) between 1 and 512
      and attachment_key !~ '(^/|(^|/)\.\.(/|$))'
    )
  ),
  attachment_url text check (
    attachment_url is null
    or (
      char_length(btrim(attachment_url)) between 1 and 2048
      and attachment_url ~ '^https://'
    )
  ),
  attachment_mime text check (
    attachment_mime is null
    or attachment_mime in ('image/jpeg', 'image/png', 'image/webp')
  ),
  attachment_size_bytes integer check (
    attachment_size_bytes is null
    or (attachment_size_bytes > 0 and attachment_size_bytes <= 10485760)
  ),
  created_at timestamptz not null default now(),
  delivered_at timestamptz,
  read_at timestamptz,
  constraint marketplace_messages_distinct_parties check (sender_uid <> recipient_uid),
  constraint marketplace_messages_content_required check (
    char_length(btrim(body)) >= 1
    or attachment_key is not null
    or attachment_url is not null
  ),
  constraint marketplace_messages_read_implies_delivered check (
    read_at is null or delivered_at is not null
  )
);

-- Deterministic pagination & recipient unread indexes
create index marketplace_messages_conv_created_asc_idx
  on public.marketplace_messages (conversation_id, created_at asc, id asc);

create index marketplace_messages_conv_created_desc_idx
  on public.marketplace_messages (conversation_id, created_at desc, id desc);

create index marketplace_messages_recipient_unread_idx
  on public.marketplace_messages (recipient_uid, conversation_id, created_at asc, id asc)
  where read_at is null;

create unique index marketplace_messages_client_id_uidx
  on public.marketplace_messages (conversation_id, sender_uid, client_message_id)
  where client_message_id is not null;

-- ============================================================================
-- Row Level Security & Least-Privilege Grants
-- ============================================================================

alter table public.marketplace_conversations enable row level security;
alter table public.marketplace_conversations force row level security;

alter table public.marketplace_messages enable row level security;
alter table public.marketplace_messages force row level security;

revoke all on table public.marketplace_conversations from public, anon, authenticated;
grant select, insert on table public.marketplace_conversations to anon, authenticated;

revoke all on table public.marketplace_messages from public, anon, authenticated;
grant select, insert, update (delivered_at, read_at)
  on table public.marketplace_messages to anon, authenticated;

-- Restrictive Firebase JWT baseline for conversations
create policy "firebase identity is required for marketplace conversations"
  on public.marketplace_conversations as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

create policy "participants and admins read marketplace conversations"
  on public.marketplace_conversations for select to anon, authenticated
  using (
    buyer_uid = (select auth.jwt()->>'sub')
    or seller_uid = (select auth.jwt()->>'sub')
    or (select public.is_thrifted_admin()) is true
  );

create policy "buyers create own marketplace conversations"
  on public.marketplace_conversations for insert to anon, authenticated
  with check (
    buyer_uid = (select auth.jwt()->>'sub')
    and buyer_uid <> seller_uid
    and exists (
      select 1
        from public.listings as listing
       where listing.id = listing_id
         and listing.seller_id = seller_uid
         and listing.status = 'published'
    )
  );

-- Restrictive Firebase JWT baseline for messages
create policy "firebase identity is required for marketplace messages"
  on public.marketplace_messages as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

create policy "participants and admins read marketplace messages"
  on public.marketplace_messages for select to anon, authenticated
  using (
    sender_uid = (select auth.jwt()->>'sub')
    or recipient_uid = (select auth.jwt()->>'sub')
    or exists (
      select 1
        from public.marketplace_conversations as conv
       where conv.id = conversation_id
         and (
           conv.buyer_uid = (select auth.jwt()->>'sub')
           or conv.seller_uid = (select auth.jwt()->>'sub')
         )
    )
    or (select public.is_thrifted_admin()) is true
  );

create policy "conversation participants send messages as themselves"
  on public.marketplace_messages for insert to anon, authenticated
  with check (
    sender_uid = (select auth.jwt()->>'sub')
    and exists (
      select 1
        from public.marketplace_conversations as conv
       where conv.id = conversation_id
         and (
           conv.buyer_uid = (select auth.jwt()->>'sub')
           or conv.seller_uid = (select auth.jwt()->>'sub')
         )
    )
  );

create policy "recipients acknowledge delivery and read state on incoming messages"
  on public.marketplace_messages for update to anon, authenticated
  using (
    recipient_uid = (select auth.jwt()->>'sub')
    and exists (
      select 1
        from public.marketplace_conversations as conv
       where conv.id = conversation_id
         and (
           conv.buyer_uid = (select auth.jwt()->>'sub')
           or conv.seller_uid = (select auth.jwt()->>'sub')
         )
    )
  )
  with check (
    recipient_uid = (select auth.jwt()->>'sub')
  );

-- ============================================================================
-- Validation, Immutability & Unread Synchronization Triggers
-- ============================================================================

create or replace function public.prepare_marketplace_conversation_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  listing_seller_id text;
  listing_status text;
begin
  if new.buyer_uid = new.seller_uid then
    raise exception 'You cannot start a conversation with yourself.'
      using errcode = '23514';
  end if;

  select listing.seller_id, listing.status
    into listing_seller_id, listing_status
    from public.listings as listing
   where listing.id = new.listing_id;

  if not found then
    raise exception 'Listing not found.'
      using errcode = 'P0002';
  end if;

  if listing_status <> 'published' then
    raise exception 'Conversations can only be started on published listings.'
      using errcode = '23514';
  end if;

  if new.seller_uid <> listing_seller_id then
    raise exception 'Conversation seller must match the listing owner.'
      using errcode = '23514';
  end if;

  -- Force clean initial server-controlled metadata regardless of client payload.
  new.last_message_at := null;
  new.last_message_preview := null;
  new.last_message_sender_uid := null;
  new.buyer_unread_count := 0;
  new.seller_unread_count := 0;
  new.buyer_last_read_at := null;
  new.seller_last_read_at := null;

  return new;
end;
$$;

revoke all on function public.prepare_marketplace_conversation_insert()
  from public, anon, authenticated;

create trigger prepare_marketplace_conversation_insert
  before insert on public.marketplace_conversations
  for each row
  execute function public.prepare_marketplace_conversation_insert();

create or replace function public.guard_marketplace_conversation_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if row(new.id, new.buyer_uid, new.seller_uid, new.listing_id, new.created_at)
     is distinct from row(old.id, old.buyer_uid, old.seller_uid, old.listing_id, old.created_at) then
    raise exception 'Conversation participants, listing, and creation timestamp are immutable.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_marketplace_conversation_update()
  from public, anon, authenticated;

create trigger guard_marketplace_conversation_update
  before update on public.marketplace_conversations
  for each row
  execute function public.guard_marketplace_conversation_update();

create or replace function public.prepare_marketplace_message_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  conv_buyer_uid text;
  conv_seller_uid text;
  expected_recipient text;
  supplied_recipient text;
begin
  select conv.buyer_uid, conv.seller_uid
    into conv_buyer_uid, conv_seller_uid
    from public.marketplace_conversations as conv
   where conv.id = new.conversation_id;

  if not found then
    raise exception 'Conversation not found.'
      using errcode = 'P0002';
  end if;

  if new.sender_uid <> conv_buyer_uid and new.sender_uid <> conv_seller_uid then
    raise exception 'Only conversation participants can send messages.'
      using errcode = '42501';
  end if;

  expected_recipient := case
    when new.sender_uid = conv_buyer_uid then conv_seller_uid
    else conv_buyer_uid
  end;

  supplied_recipient := nullif(btrim(coalesce(new.recipient_uid, '')), '');
  if supplied_recipient is not null and supplied_recipient <> expected_recipient then
    raise exception 'Message recipient must match the other conversation participant.'
      using errcode = '23514';
  end if;

  new.recipient_uid := expected_recipient;
  new.delivered_at := null;
  new.read_at := null;

  return new;
end;
$$;

revoke all on function public.prepare_marketplace_message_insert()
  from public, anon, authenticated;

create trigger prepare_marketplace_message_insert
  before insert on public.marketplace_messages
  for each row
  execute function public.prepare_marketplace_message_insert();

create or replace function public.guard_marketplace_message_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if row(
    new.id,
    new.conversation_id,
    new.sender_uid,
    new.recipient_uid,
    new.body,
    new.client_message_id,
    new.attachment_key,
    new.attachment_url,
    new.attachment_mime,
    new.attachment_size_bytes,
    new.created_at
  ) is distinct from row(
    old.id,
    old.conversation_id,
    old.sender_uid,
    old.recipient_uid,
    old.body,
    old.client_message_id,
    old.attachment_key,
    old.attachment_url,
    old.attachment_mime,
    old.attachment_size_bytes,
    old.created_at
  ) then
    raise exception 'Message content, sender, recipient, and conversation are immutable.'
      using errcode = '23514';
  end if;

  -- Preserve monotonic delivery and read timestamps.
  if old.delivered_at is not null then
    new.delivered_at := old.delivered_at;
  end if;
  if old.read_at is not null then
    new.read_at := old.read_at;
  end if;
  if new.read_at is not null and new.delivered_at is null then
    new.delivered_at := new.read_at;
  end if;

  return new;
end;
$$;

revoke all on function public.guard_marketplace_message_update()
  from public, anon, authenticated;

create trigger guard_marketplace_message_update
  before update on public.marketplace_messages
  for each row
  execute function public.guard_marketplace_message_update();

-- SECURITY DEFINER justification: clients have zero UPDATE privilege on
-- public.marketplace_conversations so they cannot tamper with unread counts or
-- last-message metadata. This internal trigger atomically maintains those
-- server-derived columns when a committed message inserts. Never granted to clients.
create or replace function public.sync_conversation_on_message_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  preview_text text;
begin
  preview_text := case
    when nullif(btrim(new.body), '') is not null then left(btrim(new.body), 160)
    else '[Photo attachment]'
  end;

  update public.marketplace_conversations
     set last_message_at = greatest(coalesce(last_message_at, new.created_at), new.created_at),
         last_message_preview = preview_text,
         last_message_sender_uid = new.sender_uid,
         buyer_unread_count = buyer_unread_count + case when new.recipient_uid = buyer_uid then 1 else 0 end,
         seller_unread_count = seller_unread_count + case when new.recipient_uid = seller_uid then 1 else 0 end
   where id = new.conversation_id;

  return new;
end;
$$;

revoke all on function public.sync_conversation_on_message_insert()
  from public, anon, authenticated;

create trigger sync_conversation_on_message_insert
  after insert on public.marketplace_messages
  for each row
  execute function public.sync_conversation_on_message_insert();

-- SECURITY DEFINER justification: reconciles conversation unread counters when
-- an individual incoming message is marked read via direct row update. Skipped
-- when mark_marketplace_messages_read executes its bulk update under lock.
create or replace function public.sync_conversation_unread_on_message_read()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_catalog.current_setting('thrifted.skip_message_unread_sync', true) = 'true' then
    return new;
  end if;

  if old.read_at is null and new.read_at is not null then
    update public.marketplace_conversations
       set buyer_unread_count = case
             when new.recipient_uid = buyer_uid then greatest(0, buyer_unread_count - 1)
             else buyer_unread_count
           end,
           seller_unread_count = case
             when new.recipient_uid = seller_uid then greatest(0, seller_unread_count - 1)
             else seller_unread_count
           end,
           buyer_last_read_at = case
             when new.recipient_uid = buyer_uid then greatest(coalesce(buyer_last_read_at, new.read_at), new.read_at)
             else buyer_last_read_at
           end,
           seller_last_read_at = case
             when new.recipient_uid = seller_uid then greatest(coalesce(seller_last_read_at, new.read_at), new.read_at)
             else seller_last_read_at
           end
     where id = new.conversation_id;
  end if;

  return new;
end;
$$;

revoke all on function public.sync_conversation_unread_on_message_read()
  from public, anon, authenticated;

create trigger sync_conversation_unread_on_message_read
  after update of read_at on public.marketplace_messages
  for each row
  execute function public.sync_conversation_unread_on_message_read();

-- ============================================================================
-- Atomic Messaging RPCs
-- ============================================================================

-- SECURITY DEFINER justification: atomically resolves or creates a unique
-- (buyer_uid, seller_uid, listing_id) conversation under concurrent clicks
-- without exposing cross-user rows. Enforces Firebase JWT and published listing checks.
create or replace function public.get_or_create_marketplace_conversation(
  p_listing_id uuid
)
returns public.marketplace_conversations
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_uid text := auth.jwt()->>'sub';
  listing_seller_id text;
  listing_status text;
  conv_row public.marketplace_conversations;
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  if p_listing_id is null then
    raise exception 'Listing identifier is required.'
      using errcode = '22023';
  end if;

  select listing.seller_id, listing.status
    into listing_seller_id, listing_status
    from public.listings as listing
   where listing.id = p_listing_id;

  if not found then
    raise exception 'Listing not found.'
      using errcode = 'P0002';
  end if;

  if listing_seller_id = caller_uid then
    raise exception 'You cannot start a conversation with yourself.'
      using errcode = '23514';
  end if;

  -- Return any existing conversation first even if listing was later paused/removed.
  select conv.*
    into conv_row
    from public.marketplace_conversations as conv
   where conv.buyer_uid = caller_uid
     and conv.seller_uid = listing_seller_id
     and conv.listing_id = p_listing_id;

  if found then
    return conv_row;
  end if;

  if listing_status <> 'published' then
    raise exception 'Conversations can only be started on published listings.'
      using errcode = '23514';
  end if;

  insert into public.marketplace_conversations (buyer_uid, seller_uid, listing_id)
  values (caller_uid, listing_seller_id, p_listing_id)
  on conflict (buyer_uid, seller_uid, listing_id) do nothing;

  select conv.*
    into conv_row
    from public.marketplace_conversations as conv
   where conv.buyer_uid = caller_uid
     and conv.seller_uid = listing_seller_id
     and conv.listing_id = p_listing_id;

  return conv_row;
end;
$$;

revoke all on function public.get_or_create_marketplace_conversation(uuid) from public;
grant execute on function public.get_or_create_marketplace_conversation(uuid) to anon, authenticated;

-- SECURITY DEFINER justification: lets a verified recipient bulk-acknowledge
-- delivery of pending incoming messages in one round trip while strictly
-- limiting mutations to recipient_uid = caller_uid.
create or replace function public.ack_marketplace_messages_delivered(
  p_conversation_id uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_uid text := auth.jwt()->>'sub';
  conv_row public.marketplace_conversations;
  updated_count integer := 0;
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  if p_conversation_id is null then
    raise exception 'Conversation identifier is required.'
      using errcode = '22023';
  end if;

  select conv.*
    into conv_row
    from public.marketplace_conversations as conv
   where conv.id = p_conversation_id;

  if not found then
    raise exception 'Conversation not found.'
      using errcode = 'P0002';
  end if;

  if caller_uid <> conv_row.buyer_uid and caller_uid <> conv_row.seller_uid then
    raise exception 'Access denied: you are not a participant in this conversation.'
      using errcode = '42501';
  end if;

  update public.marketplace_messages
     set delivered_at = now()
   where conversation_id = p_conversation_id
     and recipient_uid = caller_uid
     and delivered_at is null;

  get diagnostics updated_count = row_count;
  return updated_count;
end;
$$;

revoke all on function public.ack_marketplace_messages_delivered(uuid) from public;
grant execute on function public.ack_marketplace_messages_delivered(uuid) to anon, authenticated;

-- SECURITY DEFINER justification: atomically marks all incoming unread messages
-- read and resets the caller's server-maintained unread counter under row lock.
create or replace function public.mark_marketplace_messages_read(
  p_conversation_id uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_uid text := auth.jwt()->>'sub';
  conv_row public.marketplace_conversations;
  read_ts timestamptz := now();
  updated_count integer := 0;
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  if p_conversation_id is null then
    raise exception 'Conversation identifier is required.'
      using errcode = '22023';
  end if;

  select conv.*
    into conv_row
    from public.marketplace_conversations as conv
   where conv.id = p_conversation_id
   for update;

  if not found then
    raise exception 'Conversation not found.'
      using errcode = 'P0002';
  end if;

  if caller_uid <> conv_row.buyer_uid and caller_uid <> conv_row.seller_uid then
    raise exception 'Access denied: you are not a participant in this conversation.'
      using errcode = '42501';
  end if;

  perform pg_catalog.set_config('thrifted.skip_message_unread_sync', 'true', true);

  update public.marketplace_messages
     set delivered_at = coalesce(delivered_at, read_ts),
         read_at = read_ts
   where conversation_id = p_conversation_id
     and recipient_uid = caller_uid
     and read_at is null;

  get diagnostics updated_count = row_count;

  update public.marketplace_conversations
     set buyer_unread_count = case
           when buyer_uid = caller_uid then 0
           else buyer_unread_count
         end,
         seller_unread_count = case
           when seller_uid = caller_uid then 0
           else seller_unread_count
         end,
         buyer_last_read_at = case
           when buyer_uid = caller_uid then greatest(coalesce(buyer_last_read_at, read_ts), read_ts)
           else buyer_last_read_at
         end,
         seller_last_read_at = case
           when seller_uid = caller_uid then greatest(coalesce(seller_last_read_at, read_ts), read_ts)
           else seller_last_read_at
         end
   where id = p_conversation_id;

  perform pg_catalog.set_config('thrifted.skip_message_unread_sync', 'false', true);

  return updated_count;
end;
$$;

revoke all on function public.mark_marketplace_messages_read(uuid) from public;
grant execute on function public.mark_marketplace_messages_read(uuid) to anon, authenticated;

-- Fast O(unread conversations) badge count query relying on RLS & partial indexes.
create or replace function public.get_unread_marketplace_message_count()
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(
    sum(
      case
        when buyer_uid = (select auth.jwt()->>'sub') then buyer_unread_count
        when seller_uid = (select auth.jwt()->>'sub') then seller_unread_count
        else 0
      end
    )::integer,
    0
  )
  from public.marketplace_conversations
  where public.is_thrifted_firebase_jwt() is true
    and (
      (buyer_uid = (select auth.jwt()->>'sub') and buyer_unread_count > 0)
      or (seller_uid = (select auth.jwt()->>'sub') and seller_unread_count > 0)
    );
$$;

revoke all on function public.get_unread_marketplace_message_count() from public;
grant execute on function public.get_unread_marketplace_message_count() to anon, authenticated;

-- ============================================================================
-- Supabase Realtime Publication (idempotent, RLS-enforced)
-- ============================================================================

do $$
declare
  target_table text;
  messaging_tables constant text[] := array[
    'marketplace_conversations',
    'marketplace_messages'
  ];
begin
  if not exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  ) then
    raise notice 'Publication supabase_realtime does not exist in this environment; skipping messaging table additions.';
    return;
  end if;

  foreach target_table in array messaging_tables loop
    if exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = target_table
    ) then
      raise notice 'Table public.% is already in supabase_realtime; preserving membership.', target_table;
    else
      execute format('alter publication supabase_realtime add table public.%I', target_table);
    end if;
  end loop;
end;
$$;

commit;
