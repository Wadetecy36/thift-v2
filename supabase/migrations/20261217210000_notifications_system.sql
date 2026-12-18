begin;

-- ============================================================================
-- Forward-only migration: Production Notification System
--
-- Features:
--   1. public.notifications table with UUID IDs, recipient Firebase UIDs,
--      event types, related entity metadata & nullable relational FKs,
--      read/unread tracking, deduplication key, and query indexes.
--   2. Strict RLS (Firebase JWT required via anon/authenticated, users may
--      only read, mark read/unread, and delete their own notifications;
--      clients have zero INSERT privilege).
--   3. Trusted server-side trigger generation attached to offer_events,
--      order_status_events, and listing moderation updates so notifications
--      only emit for committed database transactions and never duplicate.
--   4. Atomic RPC helpers for mark_notification_read, mark_all_notifications_read,
--      and clear_notifications, plus supabase_realtime publication support.
-- ============================================================================

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_uid text not null check (
    char_length(btrim(recipient_uid)) between 1 and 128
    and recipient_uid = btrim(recipient_uid)
  ),
  recipient_role text not null check (
    recipient_role in ('buyer', 'seller', 'admin')
  ),
  type text not null check (
    type in (
      'offer_received',
      'offer_accepted',
      'offer_rejected',
      'offer_countered',
      'offer_withdrawn',
      'offer_expired',
      'order_received',
      'order_confirmed',
      'order_processing',
      'order_dispatched',
      'order_delivered',
      'order_cancelled',
      'admin_new_order',
      'admin_moderation',
      'listing_moderated'
    )
  ),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  message text not null check (char_length(btrim(message)) between 1 and 500),
  entity_type text not null check (entity_type in ('offer', 'order', 'listing')),
  entity_id uuid not null,
  entity_ref text check (entity_ref is null or char_length(btrim(entity_ref)) between 1 and 128),
  offer_id uuid references public.offers (id) on delete set null,
  order_id uuid references public.orders (id) on delete set null,
  listing_id uuid references public.listings (id) on delete set null,
  dedupe_key text unique check (dedupe_key is null or char_length(btrim(dedupe_key)) between 1 and 255),
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (
    (is_read = false and read_at is null)
    or (is_read = true and read_at is not null)
  ),
  check (
    (entity_type = 'offer' and (offer_id is null or offer_id = entity_id) and order_id is null and listing_id is null)
    or (entity_type = 'order' and (order_id is null or order_id = entity_id) and offer_id is null and listing_id is null)
    or (entity_type = 'listing' and (listing_id is null or listing_id = entity_id) and offer_id is null and order_id is null)
  )
);

alter table public.notifications replica identity full;

create index notifications_recipient_created_idx
  on public.notifications (recipient_uid, created_at desc);

create index notifications_recipient_unread_idx
  on public.notifications (recipient_uid, created_at desc)
  where is_read = false;

create index notifications_entity_idx
  on public.notifications (entity_type, entity_id);

create index notifications_offer_idx
  on public.notifications (offer_id)
  where offer_id is not null;

create index notifications_order_idx
  on public.notifications (order_id)
  where order_id is not null;

create index notifications_listing_idx
  on public.notifications (listing_id)
  where listing_id is not null;

alter table public.notifications enable row level security;
alter table public.notifications force row level security;

revoke all on table public.notifications from public, anon, authenticated;
grant select, update (is_read, read_at), delete on table public.notifications to anon, authenticated;

create policy "firebase identity is required for notification access"
  on public.notifications as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

create policy "users read own notifications"
  on public.notifications for select to anon, authenticated
  using (recipient_uid = (select auth.jwt()->>'sub'));

create policy "users update own notification read state"
  on public.notifications for update to anon, authenticated
  using (recipient_uid = (select auth.jwt()->>'sub'))
  with check (recipient_uid = (select auth.jwt()->>'sub'));

create policy "users delete own notifications"
  on public.notifications for delete to anon, authenticated
  using (recipient_uid = (select auth.jwt()->>'sub'));

-- Guard against mutation of any notification metadata or recipient fields on UPDATE.
create or replace function public.normalize_notification_read_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if row(
    new.id,
    new.recipient_uid,
    new.recipient_role,
    new.type,
    new.title,
    new.message,
    new.entity_type,
    new.entity_id,
    new.entity_ref,
    new.dedupe_key,
    new.created_at
  ) is distinct from row(
    old.id,
    old.recipient_uid,
    old.recipient_role,
    old.type,
    old.title,
    old.message,
    old.entity_type,
    old.entity_id,
    old.entity_ref,
    old.dedupe_key,
    old.created_at
  ) then
    raise exception 'Notification content and recipient metadata are immutable.'
      using errcode = '23514';
  end if;

  if (new.offer_id is distinct from old.offer_id and new.offer_id is not null)
     or (new.order_id is distinct from old.order_id and new.order_id is not null)
     or (new.listing_id is distinct from old.listing_id and new.listing_id is not null) then
    raise exception 'Notification relational references may only be cleared on deletion.'
      using errcode = '23514';
  end if;

  if new.is_read is true then
    new.read_at := coalesce(old.read_at, new.read_at, now());
  else
    new.read_at := null;
  end if;

  return new;
end;
$$;

revoke all on function public.normalize_notification_read_update()
  from public, anon, authenticated;

create trigger normalize_notification_read_update
  before update on public.notifications
  for each row
  execute function public.normalize_notification_read_update();

-- Internal-only helper used strictly by database event triggers.
-- SECURITY DEFINER justification: triggers fire inside user transactions where
-- callers have no INSERT privilege on public.notifications (for example, buyer
-- creating a notification for a seller or admins). Never granted to any client role.
create or replace function public.create_system_notification(
  p_recipient_uid text,
  p_recipient_role text,
  p_type text,
  p_title text,
  p_message text,
  p_entity_type text,
  p_entity_id uuid,
  p_entity_ref text default null,
  p_dedupe_key text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_uid text := nullif(btrim(coalesce(p_recipient_uid, '')), '');
begin
  if clean_uid is null then
    return;
  end if;

  insert into public.notifications (
    recipient_uid,
    recipient_role,
    type,
    title,
    message,
    entity_type,
    entity_id,
    entity_ref,
    offer_id,
    order_id,
    listing_id,
    dedupe_key
  )
  values (
    left(clean_uid, 128),
    p_recipient_role,
    p_type,
    left(btrim(p_title), 160),
    left(btrim(p_message), 500),
    p_entity_type,
    p_entity_id,
    nullif(left(btrim(coalesce(p_entity_ref, '')), 128), ''),
    case when p_entity_type = 'offer' then p_entity_id else null end,
    case when p_entity_type = 'order' then p_entity_id else null end,
    case when p_entity_type = 'listing' then p_entity_id else null end,
    nullif(left(btrim(coalesce(p_dedupe_key, '')), 255), '')
  )
  on conflict (dedupe_key) do nothing;
end;
$$;

revoke all on function public.create_system_notification(
  text, text, text, text, text, text, uuid, text, text
) from public, anon, authenticated;

-- Helper for formatting integer pesewas safely without floating-point currency math.
create or replace function public.format_pesewas_ghs(p_pesewas bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'GH₵ ' || to_char(round(coalesce(p_pesewas, 0)::numeric / 100.0, 2), 'FM999999990.00');
$$;

revoke all on function public.format_pesewas_ghs(bigint) from public, anon, authenticated;

-- ============================================================================
-- Trusted Event Trigger 1: Offers & Bargaining (public.offer_events)
-- ============================================================================
create or replace function public.notify_on_offer_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  offer_row public.offers;
  amount_label text;
  short_title text;
begin
  select offer_record.*
    into offer_row
    from public.offers as offer_record
   where offer_record.id = new.offer_id;

  if not found then
    return new;
  end if;

  amount_label := public.format_pesewas_ghs(new.amount_pesewas::bigint);
  short_title := left(btrim(offer_row.listing_title), 90);

  if new.action = 'offered' then
    perform public.create_system_notification(
      offer_row.seller_uid,
      'seller',
      'offer_received',
      'New offer received',
      offer_row.buyer_name || ' offered ' || amount_label || ' for "' || short_title || '".',
      'offer',
      offer_row.id,
      null,
      'offer_event:' || new.id::text || ':seller:' || offer_row.seller_uid
    );
  elsif new.action = 'countered' then
    if new.actor = 'seller' then
      perform public.create_system_notification(
        offer_row.buyer_uid,
        'buyer',
        'offer_countered',
        'Seller sent a counteroffer',
        'Seller countered with ' || amount_label || ' for "' || short_title || '". Review and respond.',
        'offer',
        offer_row.id,
        null,
        'offer_event:' || new.id::text || ':buyer:' || offer_row.buyer_uid
      );
    else
      perform public.create_system_notification(
        offer_row.seller_uid,
        'seller',
        'offer_received',
        'Buyer countered your offer',
        offer_row.buyer_name || ' proposed ' || amount_label || ' for "' || short_title || '".',
        'offer',
        offer_row.id,
        null,
        'offer_event:' || new.id::text || ':seller:' || offer_row.seller_uid
      );
    end if;
  elsif new.action = 'accepted' then
    if new.actor = 'seller' then
      perform public.create_system_notification(
        offer_row.buyer_uid,
        'buyer',
        'offer_accepted',
        'Offer accepted!',
        'Your ' || amount_label || ' offer for "' || short_title || '" was accepted. Complete COD checkout to lock it in.',
        'offer',
        offer_row.id,
        null,
        'offer_event:' || new.id::text || ':buyer:' || offer_row.buyer_uid
      );
    else
      perform public.create_system_notification(
        offer_row.seller_uid,
        'seller',
        'offer_accepted',
        'Counteroffer accepted',
        offer_row.buyer_name || ' accepted your ' || amount_label || ' counteroffer for "' || short_title || '".',
        'offer',
        offer_row.id,
        null,
        'offer_event:' || new.id::text || ':seller:' || offer_row.seller_uid
      );
    end if;
  elsif new.action = 'rejected' then
    if new.actor = 'seller' then
      perform public.create_system_notification(
        offer_row.buyer_uid,
        'buyer',
        'offer_rejected',
        'Offer declined',
        'The seller declined your ' || amount_label || ' offer for "' || short_title || '".',
        'offer',
        offer_row.id,
        null,
        'offer_event:' || new.id::text || ':buyer:' || offer_row.buyer_uid
      );
    else
      perform public.create_system_notification(
        offer_row.seller_uid,
        'seller',
        'offer_rejected',
        'Counteroffer declined',
        offer_row.buyer_name || ' declined your ' || amount_label || ' counteroffer for "' || short_title || '".',
        'offer',
        offer_row.id,
        null,
        'offer_event:' || new.id::text || ':seller:' || offer_row.seller_uid
      );
    end if;
  elsif new.action = 'withdrawn' then
    perform public.create_system_notification(
      offer_row.seller_uid,
      'seller',
      'offer_withdrawn',
      'Offer withdrawn',
      offer_row.buyer_name || ' withdrew their ' || amount_label || ' offer for "' || short_title || '".',
      'offer',
      offer_row.id,
      null,
      'offer_event:' || new.id::text || ':seller:' || offer_row.seller_uid
    );
  elsif new.action = 'expired' then
    perform public.create_system_notification(
      offer_row.buyer_uid,
      'buyer',
      'offer_expired',
      'Offer closed',
      coalesce(
        nullif(btrim(new.message), ''),
        'Your offer for "' || short_title || '" closed because the listing is no longer available.'
      ),
      'offer',
      offer_row.id,
      null,
      'offer_event:' || new.id::text || ':buyer:' || offer_row.buyer_uid
    );
  end if;

  return new;
end;
$$;

revoke all on function public.notify_on_offer_event() from public, anon, authenticated;

drop trigger if exists notify_on_offer_event on public.offer_events;
create trigger notify_on_offer_event
  after insert on public.offer_events
  for each row
  execute function public.notify_on_offer_event();

-- ============================================================================
-- Trusted Event Trigger 2: COD Orders & Fulfilment (public.order_status_events)
-- ============================================================================
create or replace function public.notify_on_order_status_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  order_row public.orders;
  seller_record record;
  admin_record record;
  buyer_type text;
  buyer_title text;
  buyer_message text;
  total_label text;
begin
  select order_record.*
    into order_row
    from public.orders as order_record
   where order_record.id = new.order_id;

  if not found then
    return new;
  end if;

  total_label := public.format_pesewas_ghs(order_row.total_pesewas);

  if new.to_status = 'pending' then
    -- Notify each seller who owns items in this new COD order (privacy-safe: no phone/street PII).
    for seller_record in
      select
        item.seller_uid,
        count(*)::integer as line_count,
        coalesce(sum(item.quantity), 0)::integer as unit_count
      from public.order_items as item
      where item.order_id = order_row.id
      group by item.seller_uid
    loop
      perform public.create_system_notification(
        seller_record.seller_uid,
        'seller',
        'order_received',
        'New COD order received',
        'Order ' || order_row.order_reference || ' includes '
          || seller_record.unit_count::text
          || case when seller_record.unit_count = 1 then ' item' else ' items' end
          || ' for delivery in ' || order_row.delivery_location || '.',
        'order',
        order_row.id,
        order_row.order_reference,
        'order_status:' || order_row.id::text || ':pending:seller:' || seller_record.seller_uid
      );
    end loop;

    -- Notify active administrators that a new COD order requires attention.
    for admin_record in
      select admin_user.firebase_uid
      from public.admin_users as admin_user
      where admin_user.is_active is true
    loop
      perform public.create_system_notification(
        admin_record.firebase_uid,
        'admin',
        'admin_new_order',
        'New order requires attention',
        'COD order ' || order_row.order_reference || ' (' || total_label || ') placed for '
          || order_row.delivery_location || '.',
        'order',
        order_row.id,
        order_row.order_reference,
        'order_status:' || order_row.id::text || ':pending:admin:' || admin_record.firebase_uid
      );
    end loop;

    return new;
  end if;

  if new.to_status = 'confirmed' then
    buyer_type := 'order_confirmed';
    buyer_title := 'Order confirmed';
    buyer_message := 'Your order ' || order_row.order_reference || ' has been confirmed and queued for packing.';
  elsif new.to_status = 'processing' then
    buyer_type := 'order_processing';
    buyer_title := 'Order being prepared';
    buyer_message := 'Your order ' || order_row.order_reference || ' is now being prepared for dispatch.';
  elsif new.to_status = 'dispatched' then
    buyer_type := 'order_dispatched';
    buyer_title := 'Order dispatched';
    buyer_message := 'Your order ' || order_row.order_reference || ' is on its way to ' || order_row.delivery_location || '. Have ' || total_label || ' ready for COD.';
  elsif new.to_status = 'delivered' then
    buyer_type := 'order_delivered';
    buyer_title := 'Order delivered';
    buyer_message := 'Order ' || order_row.order_reference || ' has been delivered and cash on delivery confirmed.';
  elsif new.to_status = 'cancelled' then
    buyer_type := 'order_cancelled';
    buyer_title := 'Order cancelled';
    buyer_message := 'Order ' || order_row.order_reference || ' was cancelled and listing stock has been restored.';
  else
    return new;
  end if;

  -- Buyer notification for every committed order lifecycle stage.
  perform public.create_system_notification(
    order_row.customer_uid,
    'buyer',
    buyer_type,
    buyer_title,
    buyer_message,
    'order',
    order_row.id,
    order_row.order_reference,
    'order_status:' || order_row.id::text || ':' || new.to_status || ':buyer:' || order_row.customer_uid
  );

  -- Relevant seller notifications on cancellation, delivery, or admin-driven status changes.
  for seller_record in
    select distinct item.seller_uid
      from public.order_items as item
     where item.order_id = order_row.id
  loop
    if new.to_status = 'cancelled' then
      perform public.create_system_notification(
        seller_record.seller_uid,
        'seller',
        'order_cancelled',
        'Order cancelled',
        'Order ' || order_row.order_reference || ' was cancelled and item stock has been restored.',
        'order',
        order_row.id,
        order_row.order_reference,
        'order_status:' || order_row.id::text || ':cancelled:seller:' || seller_record.seller_uid
      );
    elsif new.to_status = 'delivered' and new.actor_uid is distinct from seller_record.seller_uid then
      perform public.create_system_notification(
        seller_record.seller_uid,
        'seller',
        'order_delivered',
        'Order delivered & COD collected',
        'Order ' || order_row.order_reference || ' was marked delivered and cash on delivery recorded.',
        'order',
        order_row.id,
        order_row.order_reference,
        'order_status:' || order_row.id::text || ':delivered:seller:' || seller_record.seller_uid
      );
    elsif new.to_status in ('confirmed', 'processing', 'dispatched')
          and new.actor_type = 'admin'
          and new.actor_uid is distinct from seller_record.seller_uid then
      perform public.create_system_notification(
        seller_record.seller_uid,
        'seller',
        buyer_type,
        'Order ' || new.to_status || ' by admin',
        'An administrator updated order ' || order_row.order_reference || ' to ' || new.to_status || '.',
        'order',
        order_row.id,
        order_row.order_reference,
        'order_status:' || order_row.id::text || ':' || new.to_status || ':seller:' || seller_record.seller_uid
      );
    end if;
  end loop;

  -- Notify active admins if a customer cancels an order so dispatch ops stay informed.
  if new.to_status = 'cancelled' and new.actor_type <> 'admin' then
    for admin_record in
      select admin_user.firebase_uid
      from public.admin_users as admin_user
      where admin_user.is_active is true
    loop
      perform public.create_system_notification(
        admin_record.firebase_uid,
        'admin',
        'order_cancelled',
        'Customer cancelled order',
        'Order ' || order_row.order_reference || ' for ' || order_row.delivery_location || ' was cancelled.',
        'order',
        order_row.id,
        order_row.order_reference,
        'order_status:' || order_row.id::text || ':cancelled:admin:' || admin_record.firebase_uid
      );
    end loop;
  end if;

  return new;
end;
$$;

revoke all on function public.notify_on_order_status_event() from public, anon, authenticated;

drop trigger if exists notify_on_order_status_event on public.order_status_events;
create trigger notify_on_order_status_event
  after insert on public.order_status_events
  for each row
  execute function public.notify_on_order_status_event();

-- ============================================================================
-- Trusted Event Trigger 3: Marketplace Moderation (public.listings status)
-- ============================================================================
create or replace function public.notify_on_listing_moderation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_uid text := nullif(btrim(coalesce(auth.jwt()->>'sub', '')), '');
  actor_is_admin boolean := public.is_thrifted_admin() is true;
  short_title text := left(btrim(new.title), 90);
  admin_record record;
  tx_id text := pg_catalog.txid_current()::text;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  -- Admin moderation of another seller's listing: notify the seller and record admin alert.
  if actor_is_admin and new.seller_id is distinct from actor_uid then
    perform public.create_system_notification(
      new.seller_id,
      'seller',
      'listing_moderated',
      case
        when new.status = 'removed' then 'Listing archived by moderation'
        when new.status = 'paused' then 'Listing paused by moderation'
        else 'Listing status updated by admin'
      end,
      'Your listing "' || short_title || '" was updated to "' || new.status || '" by marketplace moderation.',
      'listing',
      new.id,
      null,
      'listing_mod:' || new.id::text || ':' || old.status || ':' || new.status || ':seller:' || new.seller_id || ':' || tx_id
    );

    for admin_record in
      select admin_user.firebase_uid
      from public.admin_users as admin_user
      where admin_user.is_active is true
    loop
      perform public.create_system_notification(
        admin_record.firebase_uid,
        'admin',
        'admin_moderation',
        'Listing moderation update',
        'Listing "' || short_title || '" moved from ' || old.status || ' to ' || new.status || '.',
        'listing',
        new.id,
        null,
        'listing_mod:' || new.id::text || ':' || old.status || ':' || new.status || ':admin:' || admin_record.firebase_uid || ':' || tx_id
      );
    end loop;

    return new;
  end if;

  -- Seller removing a previously published listing triggers an admin moderation audit notification.
  if old.status = 'published' and new.status = 'removed' then
    for admin_record in
      select admin_user.firebase_uid
      from public.admin_users as admin_user
      where admin_user.is_active is true
    loop
      perform public.create_system_notification(
        admin_record.firebase_uid,
        'admin',
        'admin_moderation',
        'Published listing archived',
        'Listing "' || short_title || '" was moved from published to removed.',
        'listing',
        new.id,
        null,
        'listing_mod:' || new.id::text || ':published:removed:admin:' || admin_record.firebase_uid || ':' || tx_id
      );
    end loop;
  end if;

  return new;
end;
$$;

revoke all on function public.notify_on_listing_moderation() from public, anon, authenticated;

drop trigger if exists notify_on_listing_moderation on public.listings;
create trigger notify_on_listing_moderation
  after update of status on public.listings
  for each row
  when (new.status is distinct from old.status)
  execute function public.notify_on_listing_moderation();

-- ============================================================================
-- Atomic User Notification RPCs
-- ============================================================================
create or replace function public.mark_notification_read(p_notification_id uuid)
returns public.notifications
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_uid text := auth.jwt()->>'sub';
  updated_row public.notifications;
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  if p_notification_id is null then
    raise exception 'Notification not found.'
      using errcode = 'P0002';
  end if;

  update public.notifications
     set is_read = true,
         read_at = coalesce(read_at, now())
   where id = p_notification_id
     and recipient_uid = caller_uid
   returning * into updated_row;

  if not found then
    raise exception 'Notification not found or access denied.'
      using errcode = 'P0002';
  end if;

  return updated_row;
end;
$$;

revoke all on function public.mark_notification_read(uuid) from public;
grant execute on function public.mark_notification_read(uuid) to anon, authenticated;

create or replace function public.mark_all_notifications_read()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_uid text := auth.jwt()->>'sub';
  updated_count integer := 0;
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  update public.notifications
     set is_read = true,
         read_at = now()
   where recipient_uid = caller_uid
     and is_read = false;

  get diagnostics updated_count = row_count;
  return updated_count;
end;
$$;

revoke all on function public.mark_all_notifications_read() from public;
grant execute on function public.mark_all_notifications_read() to anon, authenticated;

create or replace function public.clear_notifications(p_read_only boolean default false)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_uid text := auth.jwt()->>'sub';
  deleted_count integer := 0;
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  delete from public.notifications
   where recipient_uid = caller_uid
     and (coalesce(p_read_only, false) = false or is_read = true);

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke all on function public.clear_notifications(boolean) from public;
grant execute on function public.clear_notifications(boolean) to anon, authenticated;

-- Enable Supabase Realtime changes on notifications (filtered & guarded by RLS).
do $$
begin
  if exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  ) and not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

commit;
