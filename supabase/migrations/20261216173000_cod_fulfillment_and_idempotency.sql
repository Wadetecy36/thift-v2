begin;

alter table public.orders
  add column request_fingerprint jsonb;

alter table public.order_items
  add column fulfillment_status text not null default 'pending'
  check (fulfillment_status in (
    'pending', 'confirmed', 'processing', 'dispatched', 'delivered', 'cancelled'
  ));

update public.order_items as item
   set fulfillment_status = order_record.status
  from public.orders as order_record
 where order_record.id = item.order_id
   and order_record.status in (
     'confirmed', 'processing', 'dispatched', 'delivered', 'cancelled'
   );

create table public.order_item_status_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  order_item_id uuid not null references public.order_items (id) on delete cascade,
  from_status text check (
    from_status is null or from_status in (
      'pending', 'confirmed', 'processing', 'dispatched', 'delivered', 'cancelled'
    )
  ),
  to_status text not null check (
    to_status in ('pending', 'confirmed', 'processing', 'dispatched', 'delivered', 'cancelled')
  ),
  actor_uid text not null check (char_length(btrim(actor_uid)) between 1 and 128),
  actor_type text not null check (actor_type in ('customer', 'seller', 'admin')),
  created_at timestamptz not null default now()
);

create index order_item_status_events_order_created_idx
  on public.order_item_status_events (order_id, created_at);
create index order_item_status_events_item_created_idx
  on public.order_item_status_events (order_item_id, created_at);

alter table public.order_item_status_events enable row level security;
revoke all on table public.order_item_status_events from public, anon, authenticated;
grant select on table public.order_item_status_events to anon, authenticated;

create or replace function public.can_read_order_item_status_event(target_order_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    public.is_thrifted_firebase_jwt() is true
    and exists (
      select 1
        from public.order_items as item
        join public.orders as order_record on order_record.id = item.order_id
       where item.id = target_order_item_id
         and (
           item.seller_uid = (select auth.jwt()->>'sub')
           or order_record.customer_uid = (select auth.jwt()->>'sub')
           or public.is_thrifted_admin() is true
         )
    );
$$;

revoke all on function public.can_read_order_item_status_event(uuid) from public;
grant execute on function public.can_read_order_item_status_event(uuid) to anon, authenticated;

create policy "firebase identity is required for item status history"
  on public.order_item_status_events as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);
create policy "customers sellers and admins read authorized item status history"
  on public.order_item_status_events for select to anon, authenticated
  using (public.can_read_order_item_status_event(order_item_id) is true);

create or replace function public.prevent_invalid_order_fulfillment_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'cancelled'
     and exists (
       select 1
         from public.order_items as item
        where item.order_id = new.id
          and item.fulfillment_status in ('dispatched', 'delivered')
     ) then
    raise exception 'An order cannot be cancelled after any seller has dispatched an item.'
      using errcode = '23514';
  end if;

  if new.status = 'delivered'
     and exists (
       select 1
         from public.order_items as item
        where item.order_id = new.id
          and item.fulfillment_status <> 'dispatched'
     ) then
    raise exception 'All order items must be dispatched before delivery can be completed.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.prevent_invalid_order_fulfillment_status()
  from public, anon, authenticated;

create trigger prevent_invalid_order_fulfillment_status
  before update of status on public.orders
  for each row
  when (new.status is distinct from old.status)
  execute function public.prevent_invalid_order_fulfillment_status();

create or replace function public.sync_order_item_fulfillment_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_item_status text;
  next_rank integer;
begin
  if current_setting('thrifted.skip_item_status_sync', true) = 'true' then
    return new;
  end if;

  if new.status = 'cancelled' then
    next_item_status := 'cancelled';
  elsif new.status = 'delivered' then
    next_item_status := 'delivered';
  else
    next_item_status := new.status;
  end if;

  next_rank := case next_item_status
    when 'pending' then 0
    when 'confirmed' then 1
    when 'processing' then 2
    when 'dispatched' then 3
    when 'delivered' then 4
    else -1
  end;

  insert into public.order_item_status_events (
    order_id, order_item_id, from_status, to_status, actor_uid, actor_type, created_at
  )
  select
    item.order_id,
    item.id,
    item.fulfillment_status,
    next_item_status,
    coalesce(nullif(auth.jwt()->>'sub', ''), 'system'),
    case
      when public.is_thrifted_admin() is true then 'admin'
      when exists (
        select 1 from public.orders as order_record
         where order_record.id = new.id
           and order_record.customer_uid = (select auth.jwt()->>'sub')
      ) then 'customer'
      else 'seller'
    end,
    now()
  from public.order_items as item
  where item.order_id = new.id
    and item.fulfillment_status is distinct from next_item_status
    and (
      next_item_status in ('cancelled', 'delivered')
      or case item.fulfillment_status
           when 'pending' then 0
           when 'confirmed' then 1
           when 'processing' then 2
           when 'dispatched' then 3
           when 'delivered' then 4
           else -1
         end < next_rank
    );

  update public.order_items as item
     set fulfillment_status = next_item_status
   where item.order_id = new.id
     and item.fulfillment_status is distinct from next_item_status
     and (
       next_item_status in ('cancelled', 'delivered')
       or case item.fulfillment_status
            when 'pending' then 0
            when 'confirmed' then 1
            when 'processing' then 2
            when 'dispatched' then 3
            when 'delivered' then 4
            else -1
          end < next_rank
     );

  return new;
end;
$$;

revoke all on function public.sync_order_item_fulfillment_status()
  from public, anon, authenticated;

create trigger sync_order_item_fulfillment_status
  after update of status on public.orders
  for each row
  when (new.status is distinct from old.status)
  execute function public.sync_order_item_fulfillment_status();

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
  requested_item record;
  item_count integer;
  unique_item_count integer;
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
          'expected_unit_price_pesewas', (requested.value->>'expected_unit_price_pesewas')::bigint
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
      (requested.value->>'expected_unit_price_pesewas')::bigint as expected_unit_price_pesewas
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
    if listing_row.price_pesewas::bigint <> requested_item.expected_unit_price_pesewas then
      raise exception 'A listing price changed. Refresh checkout and confirm the updated total.'
        using errcode = '23514';
    end if;

    item_subtotal := item_subtotal
      + listing_row.price_pesewas::bigint * requested_item.quantity;

    update public.listings
       set stock = stock - requested_item.quantity
     where id = requested_item.listing_id
       and stock >= requested_item.quantity;

    if not found then
      raise exception 'A listing no longer has enough stock.'
        using errcode = '23514';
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
      (requested.value->>'quantity')::integer as quantity
    from jsonb_array_elements(p_items) as requested(value)
    order by (requested.value->>'listing_id')::uuid
  loop
    insert into public.order_items (
      order_id, listing_id, product_name, product_image_reference,
      unit_price_pesewas, quantity, line_total_pesewas, seller_uid
    )
    select
      new_order.id,
      listing.id,
      listing.title,
      (
        select image.storage_path
          from public.listing_images as image
         where image.listing_id = listing.id
         order by image.position
         limit 1
      ),
      listing.price_pesewas,
      requested_item.quantity,
      listing.price_pesewas::bigint * requested_item.quantity,
      listing.seller_id
    from public.listings as listing
    where listing.id = requested_item.listing_id;
  end loop;

  insert into public.order_status_events (
    order_id, from_status, to_status, actor_uid, actor_type
  )
  values (new_order.id, null, 'pending', caller_uid, 'customer');

  return new_order;
end;
$$;

create or replace function public.transition_seller_order_items(
  p_order_id uuid,
  p_next_status text
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_uid text := auth.jwt()->>'sub';
  order_row public.orders;
  expected_status text;
  aggregate_status text;
  previous_status text;
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  if p_next_status not in ('confirmed', 'processing', 'dispatched') then
    raise exception 'Sellers may advance their items to confirmed, processing, or dispatched.'
      using errcode = '22023';
  end if;

  select order_record.*
    into order_row
    from public.orders as order_record
   where order_record.id = p_order_id
   for update;

  if not found then
    raise exception 'Order not found.'
      using errcode = 'P0002';
  end if;
  if order_row.status in ('cancelled', 'delivered') then
    raise exception 'This order is no longer active.'
      using errcode = '23514';
  end if;

  expected_status := case p_next_status
    when 'confirmed' then 'pending'
    when 'processing' then 'confirmed'
    when 'dispatched' then 'processing'
  end;

  if not exists (
    select 1 from public.order_items as item
     where item.order_id = p_order_id
       and item.seller_uid = caller_uid
  ) then
    raise exception 'Access denied: this order has no items belonging to your account.'
      using errcode = '42501';
  end if;
  if exists (
    select 1 from public.order_items as item
     where item.order_id = p_order_id
       and item.seller_uid = caller_uid
       and item.fulfillment_status <> expected_status
  ) then
    raise exception 'Your items must follow pending, confirmed, processing, dispatched order.'
      using errcode = '23514';
  end if;

  insert into public.order_item_status_events (
    order_id, order_item_id, from_status, to_status, actor_uid, actor_type
  )
  select
    item.order_id, item.id, item.fulfillment_status, p_next_status, caller_uid, 'seller'
  from public.order_items as item
  where item.order_id = p_order_id
    and item.seller_uid = caller_uid;

  update public.order_items as item
     set fulfillment_status = p_next_status
   where item.order_id = p_order_id
     and item.seller_uid = caller_uid;

  select order_record.status
    into previous_status
    from public.orders as order_record
   where order_record.id = p_order_id;

  select case min(
    case item.fulfillment_status
      when 'pending' then 0
      when 'confirmed' then 1
      when 'processing' then 2
      when 'dispatched' then 3
      else 4
    end
  )
    when 0 then 'pending'
    when 1 then 'confirmed'
    when 2 then 'processing'
    else 'dispatched'
  end
    into aggregate_status
    from public.order_items as item
   where item.order_id = p_order_id;

  perform pg_catalog.set_config('thrifted.skip_item_status_sync', 'true', true);
  update public.orders
     set status = aggregate_status
   where id = p_order_id
     and status is distinct from aggregate_status
   returning * into order_row;
  perform pg_catalog.set_config('thrifted.skip_item_status_sync', 'false', true);

  if previous_status is distinct from aggregate_status then
    insert into public.order_status_events (
      order_id, from_status, to_status, actor_uid, actor_type
    )
    values (p_order_id, previous_status, aggregate_status, caller_uid, 'seller');
  end if;

  if order_row.id is null then
    select * into order_row
      from public.orders as order_record
     where order_record.id = p_order_id;
  end if;

  return order_row;
end;
$$;

revoke all on function public.transition_seller_order_items(uuid, text) from public;
grant execute on function public.transition_seller_order_items(uuid, text) to anon, authenticated;

commit;
