begin;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_uid text not null check (char_length(btrim(customer_uid)) between 1 and 128),
  order_reference text not null unique check (order_reference ~ '^THR-[0-9]{8}-[A-F0-9]{16}$'),
  idempotency_key uuid not null,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'processing', 'dispatched', 'delivered', 'cancelled')),
  payment_method text not null default 'cash_on_delivery'
    check (payment_method = 'cash_on_delivery'),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'paid')),
  paid_at timestamptz,
  customer_name text not null check (char_length(btrim(customer_name)) between 2 and 120),
  customer_phone text not null check (customer_phone ~ '^(0[0-9]{9}|\+233[0-9]{9})$'),
  delivery_location text not null check (delivery_location in (
    'Accra', 'Madina', 'Osu', 'East Legon', 'Kasoa', 'Tema',
    'Kumasi', 'Takoradi', 'Cape Coast'
  )),
  delivery_address text not null check (char_length(btrim(delivery_address)) between 5 and 500),
  delivery_instructions text check (
    delivery_instructions is null or char_length(delivery_instructions) <= 1000
  ),
  subtotal_pesewas bigint not null check (subtotal_pesewas > 0),
  delivery_fee_pesewas bigint not null check (delivery_fee_pesewas >= 0),
  total_pesewas bigint not null check (
    total_pesewas = subtotal_pesewas + delivery_fee_pesewas
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (customer_uid, idempotency_key),
  check (
    (payment_status = 'unpaid' and paid_at is null)
    or (payment_status = 'paid' and paid_at is not null and status = 'delivered')
  ),
  check (status <> 'delivered' or payment_status = 'paid')
);

create index orders_customer_created_idx
  on public.orders (customer_uid, created_at desc);
create index orders_status_created_idx
  on public.orders (status, created_at desc);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete set null,
  product_name text not null check (char_length(btrim(product_name)) between 1 and 160),
  product_image_reference text,
  unit_price_pesewas bigint not null check (unit_price_pesewas > 0),
  quantity integer not null check (quantity between 1 and 20),
  line_total_pesewas bigint not null check (
    line_total_pesewas = unit_price_pesewas * quantity
  ),
  seller_uid text not null check (char_length(btrim(seller_uid)) between 1 and 128),
  created_at timestamptz not null default now()
);

create index order_items_order_idx on public.order_items (order_id);
create index order_items_seller_order_idx on public.order_items (seller_uid, order_id);
create index order_items_listing_idx on public.order_items (listing_id)
  where listing_id is not null;

create table public.order_status_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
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

create index order_status_events_order_created_idx
  on public.order_status_events (order_id, created_at);

drop trigger if exists set_orders_updated_at on public.orders;
create trigger set_orders_updated_at
  before update on public.orders
  for each row
  execute function public.set_updated_at();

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

  return new;
end;
$$;

revoke all on function public.prevent_order_item_snapshot_changes() from public, anon, authenticated;

create trigger prevent_order_item_snapshot_changes
  before update on public.order_items
  for each row
  execute function public.prevent_order_item_snapshot_changes();

create or replace function public.enforce_listing_stock_cancellation_headroom()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  cancellable_quantity bigint;
begin
  select coalesce(sum(item.quantity), 0)
    into cancellable_quantity
    from public.order_items as item
    join public.orders as order_record on order_record.id = item.order_id
   where item.listing_id = new.id
     and order_record.status in ('pending', 'confirmed', 'processing');

  if new.stock::bigint + cancellable_quantity > 20 then
    raise exception 'Stock adjustment would leave insufficient capacity to restore open COD orders.'
      using errcode = '23514',
            constraint = 'listings_cod_cancellation_stock_headroom';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_listing_stock_cancellation_headroom()
  from public, anon, authenticated;

create trigger enforce_listing_stock_cancellation_headroom
  before update of stock on public.listings
  for each row
  when (new.stock is distinct from old.stock)
  execute function public.enforce_listing_stock_cancellation_headroom();

create or replace function public.can_read_order(target_order_id uuid)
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
        from public.orders as order_record
       where order_record.id = target_order_id
         and (
           order_record.customer_uid = (select auth.jwt()->>'sub')
           or public.is_thrifted_admin() is true
           or exists (
             select 1
               from public.order_items as item
              where item.order_id = order_record.id
                and item.seller_uid = (select auth.jwt()->>'sub')
           )
         )
    );
$$;

create or replace function public.can_read_order_item(
  target_order_id uuid,
  target_seller_uid text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    public.is_thrifted_firebase_jwt() is true
    and (
      target_seller_uid = (select auth.jwt()->>'sub')
      or public.is_thrifted_admin() is true
      or exists (
        select 1
          from public.orders as order_record
         where order_record.id = target_order_id
           and order_record.customer_uid = (select auth.jwt()->>'sub')
      )
    );
$$;

revoke all on function public.can_read_order(uuid) from public;
revoke all on function public.can_read_order_item(uuid, text) from public;
grant execute on function public.can_read_order(uuid) to anon, authenticated;
grant execute on function public.can_read_order_item(uuid, text) to anon, authenticated;

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_events enable row level security;

revoke all on table public.orders from public, anon, authenticated;
revoke all on table public.order_items from public, anon, authenticated;
revoke all on table public.order_status_events from public, anon, authenticated;
grant select on table public.orders to anon, authenticated;
grant select on table public.order_items to anon, authenticated;
grant select on table public.order_status_events to anon, authenticated;

create policy "firebase identity is required for order access"
  on public.orders as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);
create policy "customers sellers and admins read authorized orders"
  on public.orders for select to anon, authenticated
  using (public.can_read_order(id) is true);

create policy "firebase identity is required for order item access"
  on public.order_items as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);
create policy "customers sellers and admins read authorized order items"
  on public.order_items for select to anon, authenticated
  using (public.can_read_order_item(order_id, seller_uid) is true);

create policy "firebase identity is required for order status history"
  on public.order_status_events as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);
create policy "customers sellers and admins read authorized order history"
  on public.order_status_events for select to anon, authenticated
  using (public.can_read_order(order_id) is true);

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
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  if p_idempotency_key is null then
    raise exception 'An idempotency key is required.'
      using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(caller_uid || ':' || p_idempotency_key::text, 0)
  );

  select order_record.*
    into existing_order
    from public.orders as order_record
   where order_record.customer_uid = caller_uid
     and order_record.idempotency_key = p_idempotency_key;

  if found then
    return existing_order;
  end if;

  normalized_phone := regexp_replace(btrim(coalesce(p_customer_phone, '')), '[[:space:]()-]', '', 'g');
  if normalized_phone ~ '^233[0-9]{9}$' then
    normalized_phone := '+' || normalized_phone;
  end if;

  if p_customer_name is null
     or char_length(btrim(p_customer_name)) not between 2 and 120
     or normalized_phone !~ '^(0[0-9]{9}|\+233[0-9]{9})$'
     or p_delivery_location not in (
       'Accra', 'Madina', 'Osu', 'East Legon', 'Kasoa', 'Tema',
       'Kumasi', 'Takoradi', 'Cape Coast'
     )
     or p_delivery_address is null
     or char_length(btrim(p_delivery_address)) not between 5 and 500
     or (p_delivery_instructions is not null and char_length(p_delivery_instructions) > 1000) then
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
    customer_uid,
    order_reference,
    idempotency_key,
    status,
    payment_method,
    payment_status,
    customer_name,
    customer_phone,
    delivery_location,
    delivery_address,
    delivery_instructions,
    subtotal_pesewas,
    delivery_fee_pesewas,
    total_pesewas
  )
  values (
    caller_uid,
    'THR-' || to_char(now() at time zone 'UTC', 'YYYYMMDD') || '-'
      || upper(substr(replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 16)),
    p_idempotency_key,
    'pending',
    'cash_on_delivery',
    'unpaid',
    btrim(p_customer_name),
    normalized_phone,
    p_delivery_location,
    btrim(p_delivery_address),
    nullif(btrim(coalesce(p_delivery_instructions, '')), ''),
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
      order_id,
      listing_id,
      product_name,
      product_image_reference,
      unit_price_pesewas,
      quantity,
      line_total_pesewas,
      seller_uid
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

create or replace function public.transition_order_status(
  p_order_id uuid,
  p_next_status text,
  p_cod_collected boolean default false
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_uid text := auth.jwt()->>'sub';
  order_row public.orders;
  item_row record;
  actor_is_admin boolean;
  actor_is_customer boolean;
  actor_is_seller boolean;
  actor_owns_all_items boolean;
  actor_type text;
  previous_status text;
  current_stock smallint;
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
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

  actor_is_admin := public.is_thrifted_admin() is true;
  actor_is_customer := order_row.customer_uid = caller_uid;
  select
    exists (
      select 1 from public.order_items as item
       where item.order_id = p_order_id
         and item.seller_uid = caller_uid
    ),
    not exists (
      select 1 from public.order_items as item
       where item.order_id = p_order_id
         and item.seller_uid <> caller_uid
    )
    into actor_is_seller, actor_owns_all_items;

  if not actor_is_admin and not actor_is_customer and not actor_is_seller then
    raise exception 'Access denied for this order.'
      using errcode = '42501';
  end if;

  if p_next_status not in (
    'pending', 'confirmed', 'processing', 'dispatched', 'delivered', 'cancelled'
  ) then
    raise exception 'Invalid order status.'
      using errcode = '22023';
  end if;

  if p_next_status = order_row.status then
    return order_row;
  end if;

  previous_status := order_row.status;

  if p_next_status = 'cancelled' then
    if not actor_is_admin and not actor_is_customer and not actor_owns_all_items then
      raise exception 'Only the customer, the order seller, or an active admin can cancel this order.'
        using errcode = '42501';
    end if;
    if order_row.status not in ('pending', 'confirmed', 'processing') then
      raise exception 'Orders cannot be cancelled after dispatch.'
        using errcode = '23514';
    end if;
  elsif p_next_status = 'confirmed' and order_row.status = 'pending' then
    if not actor_is_admin and not actor_owns_all_items then
      raise exception 'Only the order seller or an active admin can confirm this order.'
        using errcode = '42501';
    end if;
  elsif p_next_status = 'processing' and order_row.status = 'confirmed' then
    if not actor_is_admin and not actor_owns_all_items then
      raise exception 'Only the order seller or an active admin can process this order.'
        using errcode = '42501';
    end if;
  elsif p_next_status = 'dispatched' and order_row.status = 'processing' then
    if not actor_is_admin and not actor_owns_all_items then
      raise exception 'Only the order seller or an active admin can dispatch this order.'
        using errcode = '42501';
    end if;
  elsif p_next_status = 'delivered' and order_row.status = 'dispatched' then
    if not actor_is_admin and not actor_owns_all_items then
      raise exception 'Only the order seller or an active admin can complete delivery.'
        using errcode = '42501';
    end if;
    if p_cod_collected is not true then
      raise exception 'Cash on delivery must be confirmed before marking the order delivered.'
        using errcode = '23514';
    end if;
  else
    raise exception 'The requested order status transition is not allowed.'
      using errcode = '23514';
  end if;

  if p_next_status <> 'delivered' and p_cod_collected is true then
    raise exception 'COD collection can only be recorded when completing delivery.'
      using errcode = '22023';
  end if;

  if p_next_status = 'cancelled' then
    update public.orders
       set status = 'cancelled'
     where id = p_order_id
     returning * into order_row;

    for item_row in
      select item.listing_id, item.quantity
        from public.order_items as item
       where item.order_id = p_order_id
         and item.listing_id is not null
       order by item.listing_id
    loop
      select listing.stock
        into current_stock
        from public.listings as listing
       where listing.id = item_row.listing_id
       for update;

      if not found then
        continue;
      end if;

      if current_stock + item_row.quantity > 20 then
        raise exception 'Stock cannot be restored within the listing quantity limit.'
          using errcode = '23514';
      end if;

      update public.listings
         set stock = stock + item_row.quantity
       where id = item_row.listing_id;
    end loop;
  elsif p_next_status = 'delivered' then
    update public.orders
       set status = 'delivered',
           payment_status = 'paid',
           paid_at = now()
     where id = p_order_id
     returning * into order_row;
  else
    update public.orders
       set status = p_next_status
     where id = p_order_id
     returning * into order_row;
  end if;

  actor_type := case
    when actor_is_admin then 'admin'
    when actor_is_customer then 'customer'
    else 'seller'
  end;

  insert into public.order_status_events (
    order_id, from_status, to_status, actor_uid, actor_type
  )
  values (
    p_order_id,
    previous_status,
    p_next_status,
    caller_uid,
    actor_type
  );

  return order_row;
end;
$$;

revoke all on function public.place_cod_order(
  uuid, text, text, text, text, text, jsonb
) from public;
revoke all on function public.transition_order_status(uuid, text, boolean) from public;
grant execute on function public.place_cod_order(
  uuid, text, text, text, text, text, jsonb
) to anon, authenticated;
grant execute on function public.transition_order_status(uuid, text, boolean)
  to anon, authenticated;

commit;
