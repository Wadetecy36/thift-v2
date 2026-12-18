begin;

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  listing_title text not null check (char_length(btrim(listing_title)) between 1 and 160),
  buyer_uid text not null check (char_length(btrim(buyer_uid)) between 1 and 128),
  buyer_name text not null check (char_length(btrim(buyer_name)) between 1 and 120),
  seller_uid text not null check (char_length(btrim(seller_uid)) between 1 and 128),
  asking_price_pesewas integer not null check (asking_price_pesewas > 0),
  current_proposed_price_pesewas integer not null check (current_proposed_price_pesewas > 0),
  agreed_price_pesewas integer check (
    agreed_price_pesewas is null or agreed_price_pesewas > 0
  ),
  status text not null check (
    status in ('Pending', 'Countered', 'Accepted', 'Rejected', 'Withdrawn', 'Expired')
  ),
  last_action_by text not null check (last_action_by in ('buyer', 'seller')),
  consumed_by_order_id uuid references public.orders (id) on delete set null,
  consumed_by_order_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (buyer_uid <> seller_uid),
  check (
    (status = 'Accepted' and agreed_price_pesewas is not null)
    or (status <> 'Accepted' and agreed_price_pesewas is null)
  ),
  check (
    (consumed_by_order_id is null and consumed_by_order_ref is null)
    or (
      status = 'Accepted'
      and consumed_by_order_id is not null
      and consumed_by_order_ref is not null
    )
  )
);

create unique index offers_one_open_per_buyer_listing_idx
  on public.offers (listing_id, buyer_uid)
  where status in ('Pending', 'Countered')
     or (status = 'Accepted' and consumed_by_order_id is null);

create index offers_buyer_updated_idx
  on public.offers (buyer_uid, updated_at desc);

create index offers_seller_updated_idx
  on public.offers (seller_uid, updated_at desc);

create index offers_listing_status_idx
  on public.offers (listing_id, status);

drop trigger if exists set_offers_updated_at on public.offers;
create trigger set_offers_updated_at
  before update on public.offers
  for each row
  execute function public.set_updated_at();

create table public.offer_events (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.offers (id) on delete cascade,
  actor text not null check (actor in ('buyer', 'seller')),
  actor_uid text not null check (char_length(btrim(actor_uid)) between 1 and 128),
  action text not null check (
    action in ('offered', 'countered', 'accepted', 'rejected', 'withdrawn', 'expired')
  ),
  amount_pesewas integer not null check (amount_pesewas > 0),
  message text check (message is null or char_length(message) <= 500),
  created_at timestamptz not null default now()
);

create index offer_events_offer_created_idx
  on public.offer_events (offer_id, created_at asc);

alter table public.offers enable row level security;
alter table public.offer_events enable row level security;

revoke all on table public.offers from public, anon, authenticated;
revoke all on table public.offer_events from public, anon, authenticated;
grant select on table public.offers to anon, authenticated;
grant select on table public.offer_events to anon, authenticated;

create policy "firebase identity is required for offer access"
  on public.offers as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);

create policy "buyers sellers and admins read their offers"
  on public.offers for select to anon, authenticated
  using (
    buyer_uid = (select auth.jwt()->>'sub')
    or seller_uid = (select auth.jwt()->>'sub')
    or public.is_thrifted_admin() is true
  );

create policy "firebase identity is required for offer event access"
  on public.offer_events as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);

create policy "buyers sellers and admins read their offer events"
  on public.offer_events for select to anon, authenticated
  using (
    exists (
      select 1
        from public.offers as offer_record
       where offer_record.id = offer_id
         and (
           offer_record.buyer_uid = (select auth.jwt()->>'sub')
           or offer_record.seller_uid = (select auth.jwt()->>'sub')
           or public.is_thrifted_admin() is true
         )
    )
  );

alter table public.order_items
  add column offer_id uuid references public.offers (id) on delete set null;

create index order_items_offer_idx
  on public.order_items (offer_id)
  where offer_id is not null;

create or replace function public.prevent_order_item_snapshot_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if row(
    new.id,
    new.order_id,
    new.product_name,
    new.product_image_reference,
    new.unit_price_pesewas,
    new.quantity,
    new.line_total_pesewas,
    new.seller_uid,
    new.created_at
  ) is distinct from row(
    old.id,
    old.order_id,
    old.product_name,
    old.product_image_reference,
    old.unit_price_pesewas,
    old.quantity,
    old.line_total_pesewas,
    old.seller_uid,
    old.created_at
  ) then
    raise exception 'Order item purchase snapshots are immutable.'
      using errcode = '23514';
  end if;

  if new.listing_id is distinct from old.listing_id and new.listing_id is not null then
    raise exception 'A historical listing reference may only be cleared.'
      using errcode = '23514';
  end if;

  if new.offer_id is distinct from old.offer_id and new.offer_id is not null then
    raise exception 'A historical offer reference may only be cleared.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create or replace function public.get_reserved_listing_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct offer_record.listing_id
    from public.offers as offer_record
    join public.listings as listing_row
      on listing_row.id = offer_record.listing_id
   where listing_row.status = 'published'
     and listing_row.stock <= 1
     and offer_record.status = 'Accepted'
     and offer_record.consumed_by_order_id is null
     and offer_record.buyer_uid is distinct from nullif(btrim(coalesce(auth.jwt()->>'sub', '')), '');
$$;

revoke all on function public.get_reserved_listing_ids() from public;
grant execute on function public.get_reserved_listing_ids() to anon, authenticated;

create or replace function public.create_listing_offer(
  p_listing_id uuid,
  p_amount_pesewas integer,
  p_message text default null
)
returns public.offers
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_uid text := auth.jwt()->>'sub';
  listing_row public.listings;
  buyer_profile_name text;
  normalized_message text;
  created_offer public.offers;
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  if p_listing_id is null or p_amount_pesewas is null or p_amount_pesewas <= 0 then
    raise exception 'Enter a valid offer amount greater than GH₵ 0.'
      using errcode = '22023';
  end if;

  normalized_message := nullif(btrim(coalesce(p_message, '')), '');
  if normalized_message is not null and char_length(normalized_message) > 500 then
    raise exception 'Offer message must be 500 characters or fewer.'
      using errcode = '22023';
  end if;

  select listing.*
    into listing_row
    from public.listings as listing
   where listing.id = p_listing_id
   for update;

  if not found then
    raise exception 'Listing not found.'
      using errcode = 'P0002';
  end if;

  if listing_row.status <> 'published' or listing_row.stock <= 0 then
    raise exception 'This listing is no longer available.'
      using errcode = '23514';
  end if;

  if listing_row.negotiable is not true then
    raise exception 'This listing has a fixed price and is not open to offers.'
      using errcode = '23514';
  end if;

  if listing_row.seller_id = caller_uid then
    raise exception 'You cannot make an offer on your own listing.'
      using errcode = '23514';
  end if;

  if listing_row.stock <= 1 and exists (
    select 1
      from public.offers as existing_offer
     where existing_offer.listing_id = p_listing_id
       and existing_offer.status = 'Accepted'
       and existing_offer.consumed_by_order_id is null
       and existing_offer.buyer_uid <> caller_uid
  ) then
    raise exception 'Another offer has already been accepted on this single-stock item.'
      using errcode = '23514';
  end if;

  if exists (
    select 1
      from public.offers as existing_offer
     where existing_offer.listing_id = p_listing_id
       and existing_offer.buyer_uid = caller_uid
       and (
         existing_offer.status in ('Pending', 'Countered')
         or (
           existing_offer.status = 'Accepted'
           and existing_offer.consumed_by_order_id is null
         )
       )
  ) then
    raise exception 'You already have an active negotiation on this listing.'
      using errcode = '23505';
  end if;

  select nullif(btrim(profile.full_name), '')
    into buyer_profile_name
    from public.profiles as profile
   where profile.id = caller_uid;

  buyer_profile_name := coalesce(buyer_profile_name, 'THRIFTED Shopper');

  insert into public.offers (
    listing_id,
    listing_title,
    buyer_uid,
    buyer_name,
    seller_uid,
    asking_price_pesewas,
    current_proposed_price_pesewas,
    agreed_price_pesewas,
    status,
    last_action_by
  )
  values (
    listing_row.id,
    listing_row.title,
    caller_uid,
    left(buyer_profile_name, 120),
    listing_row.seller_id,
    listing_row.price_pesewas,
    p_amount_pesewas,
    null,
    'Pending',
    'buyer'
  )
  returning * into created_offer;

  insert into public.offer_events (
    offer_id,
    actor,
    actor_uid,
    action,
    amount_pesewas,
    message
  )
  values (
    created_offer.id,
    'buyer',
    caller_uid,
    'offered',
    p_amount_pesewas,
    normalized_message
  );

  return created_offer;
end;
$$;

revoke all on function public.create_listing_offer(uuid, integer, text) from public;
grant execute on function public.create_listing_offer(uuid, integer, text) to anon, authenticated;

create or replace function public.counter_listing_offer(
  p_offer_id uuid,
  p_amount_pesewas integer,
  p_message text default null
)
returns public.offers
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_uid text := auth.jwt()->>'sub';
  offer_row public.offers;
  listing_row public.listings;
  normalized_message text;
  actor_role text;
  next_status text;
  updated_offer public.offers;
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  if p_offer_id is null or p_amount_pesewas is null or p_amount_pesewas <= 0 then
    raise exception 'Enter a valid counteroffer amount greater than GH₵ 0.'
      using errcode = '22023';
  end if;

  normalized_message := nullif(btrim(coalesce(p_message, '')), '');
  if normalized_message is not null and char_length(normalized_message) > 500 then
    raise exception 'Counteroffer message must be 500 characters or fewer.'
      using errcode = '22023';
  end if;

  select offer_record.*
    into offer_row
    from public.offers as offer_record
   where offer_record.id = p_offer_id
   for update;

  if not found then
    raise exception 'Negotiation could not be found.'
      using errcode = 'P0002';
  end if;

  if caller_uid = offer_row.seller_uid then
    actor_role := 'seller';
  elsif caller_uid = offer_row.buyer_uid then
    actor_role := 'buyer';
  else
    raise exception 'Access denied: you are not a participant in this negotiation.'
      using errcode = '42501';
  end if;

  if offer_row.status not in ('Pending', 'Countered')
     or offer_row.consumed_by_order_id is not null then
    raise exception 'This negotiation is no longer open.'
      using errcode = '23514';
  end if;

  if actor_role = 'seller' and offer_row.last_action_by <> 'buyer' then
    raise exception 'Wait for the buyer to respond before sending another counteroffer.'
      using errcode = '23514';
  end if;

  if actor_role = 'buyer'
     and (offer_row.status <> 'Countered' or offer_row.last_action_by <> 'seller') then
    raise exception 'No active seller counteroffer to counter.'
      using errcode = '23514';
  end if;

  select listing.*
    into listing_row
    from public.listings as listing
   where listing.id = offer_row.listing_id
   for update;

  if not found or listing_row.status <> 'published' or listing_row.stock <= 0 then
    raise exception 'Cannot counter: item is no longer in stock.'
      using errcode = '23514';
  end if;

  if listing_row.negotiable is not true then
    raise exception 'This listing was switched to a fixed asking price.'
      using errcode = '23514';
  end if;

  if listing_row.stock <= 1 and exists (
    select 1
      from public.offers as existing_offer
     where existing_offer.listing_id = listing_row.id
       and existing_offer.id <> offer_row.id
       and existing_offer.status = 'Accepted'
       and existing_offer.consumed_by_order_id is null
  ) then
    raise exception 'Another offer has already been accepted on this single-stock item.'
      using errcode = '23514';
  end if;

  next_status := case when actor_role = 'seller' then 'Countered' else 'Pending' end;

  update public.offers
     set status = next_status,
         current_proposed_price_pesewas = p_amount_pesewas,
         last_action_by = actor_role
   where id = offer_row.id
   returning * into updated_offer;

  insert into public.offer_events (
    offer_id,
    actor,
    actor_uid,
    action,
    amount_pesewas,
    message
  )
  values (
    offer_row.id,
    actor_role,
    caller_uid,
    'countered',
    p_amount_pesewas,
    normalized_message
  );

  return updated_offer;
end;
$$;

revoke all on function public.counter_listing_offer(uuid, integer, text) from public;
grant execute on function public.counter_listing_offer(uuid, integer, text) to anon, authenticated;

create or replace function public.accept_listing_offer(
  p_offer_id uuid,
  p_message text default null
)
returns public.offers
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_uid text := auth.jwt()->>'sub';
  offer_row public.offers;
  listing_row public.listings;
  normalized_message text;
  actor_role text;
  updated_offer public.offers;
  competing_offer record;
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  if p_offer_id is null then
    raise exception 'Negotiation could not be found.'
      using errcode = 'P0002';
  end if;

  normalized_message := nullif(btrim(coalesce(p_message, '')), '');
  if normalized_message is not null and char_length(normalized_message) > 500 then
    raise exception 'Message must be 500 characters or fewer.'
      using errcode = '22023';
  end if;

  select offer_record.*
    into offer_row
    from public.offers as offer_record
   where offer_record.id = p_offer_id
   for update;

  if not found then
    raise exception 'Negotiation could not be found.'
      using errcode = 'P0002';
  end if;

  if caller_uid = offer_row.seller_uid then
    actor_role := 'seller';
  elsif caller_uid = offer_row.buyer_uid then
    actor_role := 'buyer';
  else
    raise exception 'Access denied: you are not a participant in this negotiation.'
      using errcode = '42501';
  end if;

  if actor_role = 'seller' then
    if offer_row.status not in ('Pending', 'Countered') or offer_row.last_action_by <> 'buyer' then
      raise exception 'This offer can no longer be accepted.'
        using errcode = '23514';
    end if;
  else
    if offer_row.status <> 'Countered' or offer_row.last_action_by <> 'seller' then
      raise exception 'No active seller counteroffer to accept.'
        using errcode = '23514';
    end if;
  end if;

  select listing.*
    into listing_row
    from public.listings as listing
   where listing.id = offer_row.listing_id
   for update;

  if not found or listing_row.status <> 'published' or listing_row.stock <= 0 then
    raise exception 'Cannot accept offer: item is out of stock.'
      using errcode = '23514';
  end if;

  if listing_row.negotiable is not true then
    raise exception 'This listing was switched to a fixed asking price.'
      using errcode = '23514';
  end if;

  if listing_row.stock <= 1 and exists (
    select 1
      from public.offers as existing_offer
     where existing_offer.listing_id = listing_row.id
       and existing_offer.id <> offer_row.id
       and existing_offer.status = 'Accepted'
       and existing_offer.consumed_by_order_id is null
  ) then
    raise exception 'An accepted offer is already active on this single-stock item.'
      using errcode = '23514';
  end if;

  update public.offers
     set status = 'Accepted',
         agreed_price_pesewas = offer_row.current_proposed_price_pesewas,
         last_action_by = actor_role
   where id = offer_row.id
   returning * into updated_offer;

  insert into public.offer_events (
    offer_id,
    actor,
    actor_uid,
    action,
    amount_pesewas,
    message
  )
  values (
    offer_row.id,
    actor_role,
    caller_uid,
    'accepted',
    offer_row.current_proposed_price_pesewas,
    coalesce(
      normalized_message,
      case
        when actor_role = 'seller'
          then 'Offer accepted. Proceed to checkout at the agreed price.'
        else 'Counteroffer accepted by buyer.'
      end
    )
  );

  if listing_row.stock <= 1 then
    for competing_offer in
      select other.id, other.current_proposed_price_pesewas
        from public.offers as other
       where other.listing_id = listing_row.id
         and other.id <> offer_row.id
         and other.status in ('Pending', 'Countered')
       for update
    loop
      update public.offers
         set status = 'Expired'
       where id = competing_offer.id;

      insert into public.offer_events (
        offer_id,
        actor,
        actor_uid,
        action,
        amount_pesewas,
        message
      )
      values (
        competing_offer.id,
        'seller',
        listing_row.seller_id,
        'expired',
        competing_offer.current_proposed_price_pesewas,
        'Item reserved under another accepted offer.'
      );
    end loop;
  end if;

  return updated_offer;
end;
$$;

revoke all on function public.accept_listing_offer(uuid, text) from public;
grant execute on function public.accept_listing_offer(uuid, text) to anon, authenticated;

create or replace function public.close_listing_offer(
  p_offer_id uuid,
  p_action text,
  p_message text default null
)
returns public.offers
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_uid text := auth.jwt()->>'sub';
  offer_row public.offers;
  normalized_message text;
  actor_role text;
  next_status text;
  event_action text;
  updated_offer public.offers;
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  if p_offer_id is null or p_action not in ('reject', 'withdraw') then
    raise exception 'Specify whether to reject or withdraw the offer.'
      using errcode = '22023';
  end if;

  normalized_message := nullif(btrim(coalesce(p_message, '')), '');
  if normalized_message is not null and char_length(normalized_message) > 500 then
    raise exception 'Message must be 500 characters or fewer.'
      using errcode = '22023';
  end if;

  select offer_record.*
    into offer_row
    from public.offers as offer_record
   where offer_record.id = p_offer_id
   for update;

  if not found then
    raise exception 'Negotiation could not be found.'
      using errcode = 'P0002';
  end if;

  if offer_row.status not in ('Pending', 'Countered') then
    raise exception 'Only open negotiations can be declined or withdrawn.'
      using errcode = '23514';
  end if;

  if p_action = 'withdraw' then
    if caller_uid <> offer_row.buyer_uid then
      raise exception 'Only the buyer can withdraw an offer.'
        using errcode = '42501';
    end if;
    actor_role := 'buyer';
    next_status := 'Withdrawn';
    event_action := 'withdrawn';
  else
    if caller_uid = offer_row.seller_uid then
      actor_role := 'seller';
    elsif caller_uid = offer_row.buyer_uid then
      if offer_row.status <> 'Countered' or offer_row.last_action_by <> 'seller' then
        raise exception 'Buyers can only decline a seller counteroffer. Withdraw your open offer instead.'
          using errcode = '23514';
      end if;
      actor_role := 'buyer';
    else
      raise exception 'Access denied: you are not a participant in this negotiation.'
        using errcode = '42501';
    end if;
    next_status := 'Rejected';
    event_action := 'rejected';
  end if;

  update public.offers
     set status = next_status,
         last_action_by = actor_role
   where id = offer_row.id
   returning * into updated_offer;

  insert into public.offer_events (
    offer_id,
    actor,
    actor_uid,
    action,
    amount_pesewas,
    message
  )
  values (
    offer_row.id,
    actor_role,
    caller_uid,
    event_action,
    offer_row.current_proposed_price_pesewas,
    normalized_message
  );

  return updated_offer;
end;
$$;

revoke all on function public.close_listing_offer(uuid, text, text) from public;
grant execute on function public.close_listing_offer(uuid, text, text) to anon, authenticated;

create or replace function public.place_cod_order(
  p_idempotency_key uuid,
  p_customer_name text,
  p_customer_phone text,
  p_delivery_location text,
  p_delivery_address text,
  p_delivery_instructions text,
  p_items jsonb
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_uid text := auth.jwt()->>'sub';
  existing_order public.orders;
  new_order public.orders;
  listing_row public.listings;
  offer_row public.offers;
  competing_offer record;
  requested_item record;
  item_count integer;
  unique_item_count integer;
  resolved_unit_price bigint;
  item_subtotal bigint := 0;
  delivery_fee bigint;
  normalized_phone text;
  normalized_instructions text;
  request_signature jsonb;
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  if p_idempotency_key is null then
    raise exception 'An idempotency key is required.'
      using errcode = '22023';
  end if;

  normalized_phone := regexp_replace(btrim(coalesce(p_customer_phone, '')), '[[:space:]()-]', '', 'g');
  if normalized_phone ~ '^233[0-9]{9}$' then
    normalized_phone := '+' || normalized_phone;
  end if;
  normalized_instructions := nullif(btrim(coalesce(p_delivery_instructions, '')), '');

  if p_customer_name is null
     or char_length(btrim(p_customer_name)) not between 2 and 120
     or normalized_phone !~ '^(0[0-9]{9}|\+233[0-9]{9})$'
     or p_delivery_location not in (
       'Accra', 'Madina', 'Osu', 'East Legon', 'Kasoa', 'Tema',
       'Kumasi', 'Takoradi', 'Cape Coast'
     )
     or p_delivery_address is null
     or char_length(btrim(p_delivery_address)) not between 5 and 500
     or (normalized_instructions is not null and char_length(normalized_instructions) > 1000) then
    raise exception 'Customer and delivery details are invalid.'
      using errcode = '22023';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'An order must contain between one and fifty items.'
      using errcode = '22023';
  end if;

  if exists (
    select 1
      from jsonb_array_elements(p_items) as requested(value)
     where jsonb_typeof(requested.value) is distinct from 'object'
        or jsonb_typeof(requested.value->'listing_id') is distinct from 'string'
        or jsonb_typeof(requested.value->'quantity') is distinct from 'number'
        or coalesce(requested.value->>'quantity', '') !~ '^[0-9]+$'
        or jsonb_typeof(requested.value->'expected_unit_price_pesewas') is distinct from 'number'
        or coalesce(requested.value->>'expected_unit_price_pesewas', '') !~ '^[0-9]+$'
        or (
          requested.value ? 'offer_id'
          and requested.value->'offer_id' is distinct from 'null'::jsonb
          and (
            jsonb_typeof(requested.value->'offer_id') is distinct from 'string'
            or coalesce(requested.value->>'offer_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          )
        )
  ) then
    raise exception 'Order items must include listing IDs, whole quantities, and expected prices.'
      using errcode = '22023';
  end if;

  select count(*)::integer, count(distinct requested.value->>'listing_id')::integer
    into item_count, unique_item_count
    from jsonb_array_elements(p_items) as requested(value);

  if item_count <> unique_item_count then
    raise exception 'Each listing may appear only once in an order.'
      using errcode = '22023';
  end if;

  select jsonb_build_object(
    'customer_name', btrim(p_customer_name),
    'customer_phone', normalized_phone,
    'delivery_location', p_delivery_location,
    'delivery_address', btrim(p_delivery_address),
    'delivery_instructions', normalized_instructions,
    'items', (
      select jsonb_agg(
        jsonb_build_object(
          'listing_id', (requested.value->>'listing_id')::uuid,
          'quantity', (requested.value->>'quantity')::integer,
          'expected_unit_price_pesewas', (requested.value->>'expected_unit_price_pesewas')::bigint,
          'offer_id', case
            when nullif(requested.value->>'offer_id', '') is not null
              then (requested.value->>'offer_id')::uuid
            else null
          end
        )
        order by (requested.value->>'listing_id')::uuid
      )
      from jsonb_array_elements(p_items) as requested(value)
    )
  )
  into request_signature;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(caller_uid || ':' || p_idempotency_key::text, 0)
  );

  select order_record.*
    into existing_order
    from public.orders as order_record
   where order_record.customer_uid = caller_uid
     and order_record.idempotency_key = p_idempotency_key;

  if found then
    if existing_order.request_fingerprint is not null
       and existing_order.request_fingerprint is distinct from request_signature then
      raise exception 'This checkout key was already used with different order details.'
        using errcode = '23505';
    end if;
    return existing_order;
  end if;

  for requested_item in
    select
      (requested.value->>'listing_id')::uuid as listing_id,
      (requested.value->>'quantity')::integer as quantity,
      (requested.value->>'expected_unit_price_pesewas')::bigint as expected_unit_price_pesewas,
      case
        when nullif(requested.value->>'offer_id', '') is not null
          then (requested.value->>'offer_id')::uuid
        else null
      end as offer_id
    from jsonb_array_elements(p_items) as requested(value)
    order by (requested.value->>'listing_id')::uuid
  loop
    if requested_item.quantity not between 1 and 20
       or requested_item.expected_unit_price_pesewas <= 0 then
      raise exception 'Order item quantity or expected price is invalid.'
        using errcode = '22023';
    end if;

    select listing.*
      into listing_row
      from public.listings as listing
     where listing.id = requested_item.listing_id
     for update;

    if not found then
      raise exception 'A listing in the order no longer exists.'
        using errcode = 'P0002';
    end if;
    if listing_row.status <> 'published' then
      raise exception 'A listing in the order is not published.'
        using errcode = '23514';
    end if;
    if listing_row.stock < requested_item.quantity then
      raise exception 'A listing does not have enough stock.'
        using errcode = '23514';
    end if;

    if requested_item.offer_id is not null then
      if requested_item.quantity <> 1 then
        raise exception 'Agreed offer pricing applies to a quantity of 1.'
          using errcode = '22023';
      end if;

      select offer_record.*
        into offer_row
        from public.offers as offer_record
       where offer_record.id = requested_item.offer_id
       for update;

      if not found
         or offer_row.listing_id <> listing_row.id
         or offer_row.buyer_uid <> caller_uid
         or offer_row.status <> 'Accepted'
         or offer_row.consumed_by_order_id is not null
         or offer_row.agreed_price_pesewas is null then
        raise exception 'An accepted offer in your cart is no longer valid.'
          using errcode = '23514';
      end if;

      resolved_unit_price := offer_row.agreed_price_pesewas::bigint;
      if resolved_unit_price <> requested_item.expected_unit_price_pesewas then
        raise exception 'Your agreed offer price changed. Refresh checkout and confirm the updated total.'
          using errcode = '23514';
      end if;
    else
      if listing_row.stock <= 1 and exists (
        select 1
          from public.offers as reserved_offer
         where reserved_offer.listing_id = listing_row.id
           and reserved_offer.status = 'Accepted'
           and reserved_offer.consumed_by_order_id is null
           and reserved_offer.buyer_uid <> caller_uid
      ) then
        raise exception 'A single-stock listing in your cart is reserved under another buyer''s accepted offer.'
          using errcode = '23514';
      end if;

      resolved_unit_price := listing_row.price_pesewas::bigint;
      if resolved_unit_price <> requested_item.expected_unit_price_pesewas then
        raise exception 'A listing price changed. Refresh checkout and confirm the updated total.'
          using errcode = '23514';
      end if;
    end if;

    item_subtotal := item_subtotal + resolved_unit_price * requested_item.quantity;

    update public.listings
       set stock = stock - requested_item.quantity
     where id = requested_item.listing_id
       and stock >= requested_item.quantity
     returning * into listing_row;

    if not found then
      raise exception 'A listing no longer has enough stock.'
        using errcode = '23514';
    end if;

    if listing_row.stock = 0 then
      for competing_offer in
        select other.id, other.current_proposed_price_pesewas
          from public.offers as other
         where other.listing_id = listing_row.id
           and other.status in ('Pending', 'Countered')
         for update
      loop
        update public.offers
           set status = 'Expired'
         where id = competing_offer.id;

        insert into public.offer_events (
          offer_id,
          actor,
          actor_uid,
          action,
          amount_pesewas,
          message
        )
        values (
          competing_offer.id,
          'seller',
          listing_row.seller_id,
          'expired',
          competing_offer.current_proposed_price_pesewas,
          'Listing sold out.'
        );
      end loop;
    end if;
  end loop;

  delivery_fee := case when item_subtotal >= 35000 then 0 else 2500 end;

  insert into public.orders (
    customer_uid, order_reference, idempotency_key, request_fingerprint,
    status, payment_method, payment_status, customer_name, customer_phone,
    delivery_location, delivery_address, delivery_instructions,
    subtotal_pesewas, delivery_fee_pesewas, total_pesewas
  )
  values (
    caller_uid,
    'THR-' || to_char(now() at time zone 'UTC', 'YYYYMMDD') || '-'
      || upper(substr(replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 16)),
    p_idempotency_key,
    request_signature,
    'pending',
    'cash_on_delivery',
    'unpaid',
    btrim(p_customer_name),
    normalized_phone,
    p_delivery_location,
    btrim(p_delivery_address),
    normalized_instructions,
    item_subtotal,
    delivery_fee,
    item_subtotal + delivery_fee
  )
  returning * into new_order;

  for requested_item in
    select
      (requested.value->>'listing_id')::uuid as listing_id,
      (requested.value->>'quantity')::integer as quantity,
      (requested.value->>'expected_unit_price_pesewas')::bigint as expected_unit_price_pesewas,
      case
        when nullif(requested.value->>'offer_id', '') is not null
          then (requested.value->>'offer_id')::uuid
        else null
      end as offer_id
    from jsonb_array_elements(p_items) as requested(value)
    order by (requested.value->>'listing_id')::uuid
  loop
    insert into public.order_items (
      order_id, listing_id, offer_id, product_name, product_image_reference,
      unit_price_pesewas, quantity, line_total_pesewas, seller_uid
    )
    select
      new_order.id,
      listing.id,
      requested_item.offer_id,
      listing.title,
      (
        select image.storage_path
          from public.listing_images as image
         where image.listing_id = listing.id
         order by image.position
         limit 1
      ),
      requested_item.expected_unit_price_pesewas,
      requested_item.quantity,
      requested_item.expected_unit_price_pesewas * requested_item.quantity,
      listing.seller_id
    from public.listings as listing
    where listing.id = requested_item.listing_id;

    if requested_item.offer_id is not null then
      update public.offers
         set consumed_by_order_id = new_order.id,
             consumed_by_order_ref = new_order.order_reference
       where id = requested_item.offer_id;
    end if;
  end loop;

  insert into public.order_status_events (
    order_id, from_status, to_status, actor_uid, actor_type
  )
  values (new_order.id, null, 'pending', caller_uid, 'customer');

  return new_order;
end;
$$;

commit;
