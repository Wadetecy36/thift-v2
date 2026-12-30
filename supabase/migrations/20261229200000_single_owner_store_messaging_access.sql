begin;

-- ============================================================================
-- Forward-only migration: Single-Owner Store Access for Marketplace Messaging
--
-- REVIEW ONLY: Do NOT apply to production without explicit human approval,
-- backup/PITR confirmation, and verification of the store owner's active
-- `public.seller_users` Firebase UID enrollment.
--
-- Problem resolved:
--   Migration `20261226203000_single_seller_authorization.sql` introduced
--   `public.seller_users` / `public.is_thrifted_authorized_seller()` for
--   `public.listings` and `public.listing_images`, but left marketplace
--   messaging (`marketplace_conversations`, `marketplace_messages`, triggers,
--   and RPCs) restricted strictly to `conv.seller_uid = auth.jwt()->>'sub'`.
--
--   As a result, when listings/conversations reference a previous seller UID
--   or an admin UID (both before and after the immutable-history listing
--   transfer), the authorised store owner cannot read, receive in realtime,
--   acknowledge, or reply to legitimate THRIFTED customer conversations.
--
-- Security guarantees preserved:
--   - RLS remains enabled and forced on both messaging tables.
--   - Restrictive `public.is_thrifted_firebase_jwt()` baseline is unchanged.
--   - No email-based authorization anywhere.
--   - Customers access only their own buyer conversations (`buyer_uid = sub`).
--   - Store-side conversation/message reads, message inserts, delivery/read
--     acknowledgements, and unread RPCs strictly require an active
--     `public.seller_users` record via `public.is_thrifted_store_conversation()`;
--     bare `conv.seller_uid = auth.jwt()->>'sub'` never grants write or
--     store-side access to deactivated sellers or un-enrolled Super Admins.
--   - Super Admin (`public.is_thrifted_admin()`) retains READ-ONLY oversight
--     and gains ZERO insert, update, delete, or RPC write permissions, even
--     when `conv.seller_uid` matches the admin's UID.
--   - Historical `marketplace_conversations.seller_uid` and
--     `marketplace_messages.recipient_uid` values remain immutable (no data
--     rewrites or deletions).
--   - `is_thrifted_store_conversation()` never queries
--     `marketplace_conversations`, preventing RLS recursion.
-- ============================================================================

-- 1. Single source of truth for store-side access to a conversation row.
--
-- SECURITY DEFINER justification: evaluates active `public.seller_users` /
-- `public.admin_users` membership and `public.listings.seller_id` without
-- exposing admin/seller enrollment tables to customers. Fixed empty
-- `search_path`, schema-qualified identifiers, and never consults email claims.
create or replace function public.is_thrifted_store_conversation(
  p_buyer_uid text,
  p_seller_uid text,
  p_listing_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    public.is_thrifted_firebase_jwt() is true
    and public.is_thrifted_authorized_seller() is true
    and p_buyer_uid is distinct from (auth.jwt()->>'sub')
    and (
      p_seller_uid = (auth.jwt()->>'sub')
      -- Transferred inventory: listing is now owned by the authorised store owner.
      or exists (
        select 1
          from public.listings as listing
         where listing.id = p_listing_id
           and listing.seller_id = (auth.jwt()->>'sub')
      )
      -- Un-transferred inventory owned by an active THRIFTED administrator.
      or exists (
        select 1
          from public.admin_users as admin_user
         where admin_user.firebase_uid = p_seller_uid
           and admin_user.is_active is true
      )
      -- Conversations referencing any current or formerly enrolled store seller UID.
      or exists (
        select 1
          from public.seller_users as seller_user
         where seller_user.firebase_uid = p_seller_uid
      )
    );
$$;

revoke all on function public.is_thrifted_store_conversation(text, text, uuid) from public;
grant execute on function public.is_thrifted_store_conversation(text, text, uuid)
  to anon, authenticated;

-- 2. Allow `last_message_sender_uid` to record the authorised store owner's UID
--    when replying inside a historical conversation whose immutable `seller_uid`
--    references a previous seller or admin UID.
do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select con.conname
      from pg_constraint as con
      join pg_class as rel on rel.oid = con.conrelid
      join pg_namespace as ns on ns.oid = rel.relnamespace
     where ns.nspname = 'public'
       and rel.relname = 'marketplace_conversations'
       and con.contype = 'c'
       and pg_get_constraintdef(con.oid) ilike '%last_message_sender_uid%'
  loop
    execute format(
      'alter table public.marketplace_conversations drop constraint %I',
      constraint_name
    );
  end loop;
end;
$$;

alter table public.marketplace_conversations
  add constraint marketplace_conversations_last_sender_uid_valid check (
    last_message_sender_uid is null
    or (
      char_length(btrim(last_message_sender_uid)) between 1 and 128
      and last_message_sender_uid = btrim(last_message_sender_uid)
    )
  );

-- 3. Update RLS policies (keeping restrictive JWT baseline and read-only admin).
drop policy if exists "participants and admins read marketplace conversations"
  on public.marketplace_conversations;
create policy "participants and admins read marketplace conversations"
  on public.marketplace_conversations for select to anon, authenticated
  using (
    buyer_uid = (select auth.jwt()->>'sub')
    or (select public.is_thrifted_store_conversation(buyer_uid, seller_uid, listing_id)) is true
    or (select public.is_thrifted_admin()) is true
  );

drop policy if exists "participants and admins read marketplace messages"
  on public.marketplace_messages;
create policy "participants and admins read marketplace messages"
  on public.marketplace_messages for select to anon, authenticated
  using (
    exists (
      select 1
        from public.marketplace_conversations as conv
       where conv.id = conversation_id
         and (
           conv.buyer_uid = (select auth.jwt()->>'sub')
           or (
             select public.is_thrifted_store_conversation(
               conv.buyer_uid,
               conv.seller_uid,
               conv.listing_id
             )
           ) is true
         )
    )
    or (select public.is_thrifted_admin()) is true
  );

drop policy if exists "conversation participants send messages as themselves"
  on public.marketplace_messages;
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
           or (
             select public.is_thrifted_store_conversation(
               conv.buyer_uid,
               conv.seller_uid,
               conv.listing_id
             )
           ) is true
         )
    )
  );

drop policy if exists "recipients acknowledge delivery and read state on incoming messages"
  on public.marketplace_messages;
create policy "recipients acknowledge delivery and read state on incoming messages"
  on public.marketplace_messages for update to anon, authenticated
  using (
    exists (
      select 1
        from public.marketplace_conversations as conv
       where conv.id = conversation_id
         and (
           (
             recipient_uid = (select auth.jwt()->>'sub')
             and conv.buyer_uid = (select auth.jwt()->>'sub')
           )
           or (
             sender_uid = conv.buyer_uid
             and (
               select public.is_thrifted_store_conversation(
                 conv.buyer_uid,
                 conv.seller_uid,
                 conv.listing_id
               )
             ) is true
           )
         )
    )
  )
  with check (
    exists (
      select 1
        from public.marketplace_conversations as conv
       where conv.id = conversation_id
         and (
           (
             recipient_uid = (select auth.jwt()->>'sub')
             and conv.buyer_uid = (select auth.jwt()->>'sub')
           )
           or (
             sender_uid = conv.buyer_uid
             and (
               select public.is_thrifted_store_conversation(
                 conv.buyer_uid,
                 conv.seller_uid,
                 conv.listing_id
               )
             ) is true
           )
         )
    )
  );

-- 4. Update message validation and unread synchronization triggers.
-- Explicitly SECURITY INVOKER so `current_user` reflects the invoking client
-- role (`anon`/`authenticated`) on direct INSERTs, never a function owner role.
-- `session_user` additionally prevents a future SECURITY DEFINER wrapper called
-- via PostgREST (`session_user = 'authenticator'`) from being treated as a
-- privileged seed.
create or replace function public.prepare_marketplace_message_insert()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  conv_buyer_uid text;
  conv_seller_uid text;
  conv_listing_id uuid;
  is_privileged_seed boolean := false;
  is_buyer_sender boolean := false;
  is_store_owner boolean := false;
  expected_recipient text;
  supplied_recipient text;
begin
  select conv.buyer_uid, conv.seller_uid, conv.listing_id
    into conv_buyer_uid, conv_seller_uid, conv_listing_id
    from public.marketplace_conversations as conv
   where conv.id = new.conversation_id;

  if not found then
    raise exception 'Conversation not found.'
      using errcode = 'P0002';
  end if;

  is_privileged_seed :=
    current_user = 'service_role'
    or (
      current_user not in ('anon', 'authenticated')
      and session_user not in ('anon', 'authenticated', 'authenticator')
    );

  is_buyer_sender :=
    new.sender_uid = conv_buyer_uid
    and (is_privileged_seed or new.sender_uid = (auth.jwt()->>'sub'));

  is_store_owner :=
    new.sender_uid <> conv_buyer_uid
    and new.sender_uid = (auth.jwt()->>'sub')
    and public.is_thrifted_store_conversation(
      conv_buyer_uid,
      conv_seller_uid,
      conv_listing_id
    ) is true;

  if not is_buyer_sender
     and not is_store_owner
     and not (is_privileged_seed and new.sender_uid = conv_seller_uid) then
    raise exception 'Only the conversation buyer or an active authorised store owner can send messages.'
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

-- SECURITY DEFINER justification: preserves server-derived unread counters and
-- last-message metadata when clients have zero UPDATE privilege on
-- `public.marketplace_conversations`.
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
         buyer_unread_count = buyer_unread_count + case
           when new.recipient_uid = buyer_uid then 1
           else 0
         end,
         seller_unread_count = seller_unread_count + case
           when new.sender_uid = buyer_uid then 1
           else 0
         end
   where id = new.conversation_id;

  return new;
end;
$$;

revoke all on function public.sync_conversation_on_message_insert()
  from public, anon, authenticated;

-- SECURITY DEFINER justification: keeps unread counters accurate when an
-- individual incoming message is marked read via direct row update.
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
             when new.sender_uid = buyer_uid then greatest(0, seller_unread_count - 1)
             else seller_unread_count
           end,
           buyer_last_read_at = case
             when new.recipient_uid = buyer_uid then greatest(coalesce(buyer_last_read_at, new.read_at), new.read_at)
             else buyer_last_read_at
           end,
           seller_last_read_at = case
             when new.sender_uid = buyer_uid then greatest(coalesce(seller_last_read_at, new.read_at), new.read_at)
             else seller_last_read_at
           end
     where id = new.conversation_id;
  end if;

  return new;
end;
$$;

revoke all on function public.sync_conversation_unread_on_message_read()
  from public, anon, authenticated;

-- 5. Update atomic messaging RPCs for transferred/historical store threads.

-- SECURITY DEFINER justification: atomically resolves or creates a buyer
-- conversation on a listing without fragmenting historical threads after
-- listing ownership transfer.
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

  -- Prefer the exact (buyer, current listing owner, listing) conversation.
  select conv.*
    into conv_row
    from public.marketplace_conversations as conv
   where conv.buyer_uid = caller_uid
     and conv.seller_uid = listing_seller_id
     and conv.listing_id = p_listing_id;

  if found then
    return conv_row;
  end if;

  -- Reuse an existing historical conversation for the same buyer & listing
  -- so listing transfers do not split a customer's thread into duplicates.
  select conv.*
    into conv_row
    from public.marketplace_conversations as conv
   where conv.buyer_uid = caller_uid
     and conv.listing_id = p_listing_id
   order by conv.last_message_at desc nulls last, conv.created_at desc, conv.id desc
   limit 1;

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

-- SECURITY DEFINER justification: lets a verified buyer, direct seller, or
-- authorised store owner bulk-acknowledge incoming message delivery. Admins
-- without participant/authorized-seller status remain strictly read-only.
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
  is_buyer boolean := false;
  is_store_side boolean := false;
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

  is_buyer := caller_uid = conv_row.buyer_uid;
  is_store_side :=
    public.is_thrifted_store_conversation(
      conv_row.buyer_uid,
      conv_row.seller_uid,
      conv_row.listing_id
    ) is true;

  if not is_buyer and not is_store_side then
    raise exception 'Access denied: you are not a participant in this conversation.'
      using errcode = '42501';
  end if;

  if is_buyer then
    update public.marketplace_messages
       set delivered_at = now()
     where conversation_id = p_conversation_id
       and recipient_uid = caller_uid
       and delivered_at is null;
  else
    update public.marketplace_messages
       set delivered_at = now()
     where conversation_id = p_conversation_id
       and sender_uid = conv_row.buyer_uid
       and delivered_at is null;
  end if;

  get diagnostics updated_count = row_count;
  return updated_count;
end;
$$;

revoke all on function public.ack_marketplace_messages_delivered(uuid) from public;
grant execute on function public.ack_marketplace_messages_delivered(uuid) to anon, authenticated;

-- SECURITY DEFINER justification: atomically marks incoming unread messages
-- read and resets the caller's server-maintained unread counter under row lock.
-- Super Admin without active seller_users enrollment remains strictly read-only.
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
  is_buyer boolean := false;
  is_store_side boolean := false;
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

  is_buyer := caller_uid = conv_row.buyer_uid;
  is_store_side :=
    public.is_thrifted_store_conversation(
      conv_row.buyer_uid,
      conv_row.seller_uid,
      conv_row.listing_id
    ) is true;

  if not is_buyer and not is_store_side then
    raise exception 'Access denied: you are not a participant in this conversation.'
      using errcode = '42501';
  end if;

  perform pg_catalog.set_config('thrifted.skip_message_unread_sync', 'true', true);

  if is_buyer then
    update public.marketplace_messages
       set delivered_at = coalesce(delivered_at, read_ts),
           read_at = read_ts
     where conversation_id = p_conversation_id
       and recipient_uid = caller_uid
       and read_at is null;
  else
    update public.marketplace_messages
       set delivered_at = coalesce(delivered_at, read_ts),
           read_at = read_ts
     where conversation_id = p_conversation_id
       and sender_uid = conv_row.buyer_uid
       and read_at is null;
  end if;

  get diagnostics updated_count = row_count;

  update public.marketplace_conversations
     set buyer_unread_count = case
           when is_buyer then 0
           else buyer_unread_count
         end,
         seller_unread_count = case
           when is_store_side then 0
           else seller_unread_count
         end,
         buyer_last_read_at = case
           when is_buyer then greatest(coalesce(buyer_last_read_at, read_ts), read_ts)
           else buyer_last_read_at
         end,
         seller_last_read_at = case
           when is_store_side then greatest(coalesce(seller_last_read_at, read_ts), read_ts)
           else seller_last_read_at
         end
   where id = p_conversation_id;

  perform pg_catalog.set_config('thrifted.skip_message_unread_sync', 'false', true);

  return updated_count;
end;
$$;

revoke all on function public.mark_marketplace_messages_read(uuid) from public;
grant execute on function public.mark_marketplace_messages_read(uuid) to anon, authenticated;

-- Fast O(unread conversations) unread count respecting RLS & store ownership.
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
        when (select public.is_thrifted_store_conversation(buyer_uid, seller_uid, listing_id)) is true
          then seller_unread_count
        else 0
      end
    )::integer,
    0
  )
  from public.marketplace_conversations
  where public.is_thrifted_firebase_jwt() is true
    and (
      (buyer_uid = (select auth.jwt()->>'sub') and buyer_unread_count > 0)
      or (
        buyer_uid <> (select auth.jwt()->>'sub')
        and seller_unread_count > 0
        and (select public.is_thrifted_store_conversation(buyer_uid, seller_uid, listing_id)) is true
      )
    );
$$;

revoke all on function public.get_unread_marketplace_message_count() from public;
grant execute on function public.get_unread_marketplace_message_count() to anon, authenticated;

commit;
