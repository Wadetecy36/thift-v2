begin;

-- ============================================================================
-- Forward-only migration: THRIFTED Retail Business Model & Inventory Foundation
--
-- Operating model:
--   THRIFTED is the central retailer. External clothing vendors are private
--   suppliers, never independent storefront sellers or dashboard users.
--   Customers purchase directly from THRIFTED with Cash on Delivery and never
--   see supplier details, acquisition costs, margins, or settlement records.
--
-- Security & authorization design:
--   1. All new private tables (`suppliers`, `inventory_batches`,
--      `listing_inventory_links`, `supplier_settlements`,
--      `supplier_settlement_payments`) are strictly separated from
--      `public.listings` so public storefront queries (`SELECT *`) can never
--      leak supplier identity, cost, or margin data.
--   2. Every new table enables AND forces RLS, revokes all privileges from
--      `public, anon, authenticated`, grants least-privilege access for
--      Firebase JWT execution (role `anon`), and enforces an AS RESTRICTIVE
--      policy requiring `public.is_thrifted_firebase_jwt() is true` on private
--      tables.
--   3. Write operations on suppliers, intake batches, inventory links, size
--      stock, settlements, and clothing drops are restricted strictly to active
--      authorized Store Owners (`public.is_thrifted_authorized_seller()`).
--      Super Admins (`public.is_thrifted_admin()`) retain independent read
--      oversight (and keep their existing `listing_costs` / `listings`
--      policies unchanged). No email-claim checks are used anywhere.
--   4. All monetary values are stored as integer pesewas (`GHS`).
--   5. Settlement payment ledger (`supplier_settlement_payments`) is
--      append-only via `public.record_supplier_settlement_payment(...)`. No
--      automatic payments, no hardcoded commission %, and no auto-mark-paid.
--   6. `clothing_drops` supports intended Mon/Wed/Sat scheduling with explicit
--      publication via `public.publish_clothing_drop(...)` (no silent
--      auto-publishing).
--   7. `listings` gains `listing_type` ('single' | 'multi_stock'). Pre-existing
--      rows with `stock > 1` are backfilled to 'multi_stock' before enforcing
--      the CHECK constraint so existing data migrates cleanly.
--      `listing_size_stock` tracks per-size quantities for 'multi_stock'
--      listings, and `place_cod_order` / `transition_order_status` preserve
--      server-authoritative pricing, idempotency, offer consumption, and
--      atomic per-size stock decrements/restorations.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extend `public.listings` for SINGLE vs MULTI-STOCK inventory
-- ----------------------------------------------------------------------------
alter table public.listings
  add column if not exists listing_type text not null default 'single';

update public.listings
   set listing_type = 'multi_stock'
 where stock > 1
   and listing_type = 'single';

alter table public.listings
  drop constraint if exists listings_listing_type_check;
alter table public.listings
  add constraint listings_listing_type_check
  check (listing_type in ('single', 'multi_stock'));

alter table public.listings
  drop constraint if exists listings_stock_check;
alter table public.listings
  add constraint listings_stock_check
  check (stock between 0 and 500);

alter table public.listings
  drop constraint if exists listings_single_stock_limit_check;
alter table public.listings
  add constraint listings_single_stock_limit_check
  check (listing_type <> 'single' or stock in (0, 1));

-- Update cancellation headroom guard to match single (1) vs multi_stock (500)
create or replace function public.enforce_listing_stock_cancellation_headroom()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  cancellable_quantity bigint;
  max_stock bigint;
begin
  select coalesce(sum(item.quantity), 0)
    into cancellable_quantity
    from public.order_items as item
    join public.orders as order_record on order_record.id = item.order_id
   where item.listing_id = new.id
     and order_record.status in ('pending', 'confirmed', 'processing');

  max_stock := case when new.listing_type = 'single' then 1 else 500 end;

  if new.stock::bigint + cancellable_quantity > max_stock then
    raise exception 'Stock adjustment would leave insufficient capacity to restore open COD orders.'
      using errcode = '23514',
            constraint = 'listings_cod_cancellation_stock_headroom';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_listing_stock_cancellation_headroom()
  from public, anon, authenticated;

-- Prevent switching a multi_stock listing to single while per-size rows exist
create or replace function public.prevent_single_listing_with_size_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.listing_type = 'single'
     and old.listing_type is distinct from 'single'
     and exists (
       select 1
         from public.listing_size_stock as s
        where s.listing_id = new.id
     ) then
    raise exception 'Remove per-size stock rows before changing a listing to single-piece.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.prevent_single_listing_with_size_stock()
  from public, anon, authenticated;

drop trigger if exists prevent_single_listing_with_size_stock on public.listings;
create trigger prevent_single_listing_with_size_stock
  before update of listing_type on public.listings
  for each row
  execute function public.prevent_single_listing_with_size_stock();

-- ----------------------------------------------------------------------------
-- 2. Extend `public.listing_costs` RLS so active Store Owners can track costs
--    and margins while preserving existing Super Admin access & customer denial
-- ----------------------------------------------------------------------------
alter table public.listing_costs force row level security;

drop policy if exists "authorized store owners manage listing costs"
  on public.listing_costs;
create policy "authorized store owners manage listing costs"
  on public.listing_costs for all to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
  )
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
  );

-- ----------------------------------------------------------------------------
-- 3. Private `public.suppliers` directory (no dashboard access, no public read)
-- ----------------------------------------------------------------------------
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  contact_person text check (contact_person is null or char_length(btrim(contact_person)) <= 120),
  phone text check (phone is null or char_length(btrim(phone)) <= 40),
  email text check (email is null or char_length(btrim(email)) <= 160),
  notes text check (notes is null or char_length(notes) <= 2000),
  default_settlement_model text not null default 'unassigned' check (
    default_settlement_model in ('consignment', 'wholesale', 'unassigned')
  ),
  is_active boolean not null default true,
  created_by_uid text not null check (char_length(btrim(created_by_uid)) between 1 and 128),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists suppliers_active_name_idx
  on public.suppliers (is_active, name);

drop trigger if exists set_suppliers_updated_at on public.suppliers;
create trigger set_suppliers_updated_at
  before update on public.suppliers
  for each row
  execute function public.set_updated_at();

alter table public.suppliers enable row level security;
alter table public.suppliers force row level security;

revoke all on table public.suppliers from public, anon, authenticated;
grant select, insert, update on table public.suppliers to anon, authenticated;

drop policy if exists "firebase jwt required for suppliers" on public.suppliers;
create policy "firebase jwt required for suppliers"
  on public.suppliers as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

drop policy if exists "store owners and admins read suppliers" on public.suppliers;
create policy "store owners and admins read suppliers"
  on public.suppliers for select to anon, authenticated
  using (
    (select public.is_thrifted_authorized_seller()) is true
    or (select public.is_thrifted_admin()) is true
  );

drop policy if exists "store owners insert suppliers" on public.suppliers;
create policy "store owners insert suppliers"
  on public.suppliers for insert to anon, authenticated
  with check (
    (select public.is_thrifted_authorized_seller()) is true
    and created_by_uid = (select auth.jwt()->>'sub')
  );

drop policy if exists "store owners update suppliers" on public.suppliers;
create policy "store owners update suppliers"
  on public.suppliers for update to anon, authenticated
  using ((select public.is_thrifted_authorized_seller()) is true)
  with check ((select public.is_thrifted_authorized_seller()) is true);

-- ----------------------------------------------------------------------------
-- 4. Private `public.inventory_batches` (intake batches linked to suppliers)
-- ----------------------------------------------------------------------------
create table if not exists public.inventory_batches (
  id uuid primary key default gen_random_uuid(),
  batch_code text not null unique check (
    char_length(btrim(batch_code)) between 2 and 40
    and batch_code = btrim(batch_code)
  ),
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  received_date date not null default current_date,
  item_count_received integer not null default 0 check (item_count_received between 0 and 10000),
  settlement_model text not null default 'unassigned' check (
    settlement_model in ('consignment', 'wholesale', 'unassigned')
  ),
  total_cost_pesewas integer not null default 0 check (total_cost_pesewas >= 0),
  currency text not null default 'GHS' check (currency = 'GHS'),
  notes text check (notes is null or char_length(notes) <= 2000),
  created_by_uid text not null check (char_length(btrim(created_by_uid)) between 1 and 128),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists inventory_batches_supplier_date_idx
  on public.inventory_batches (supplier_id, received_date desc);

drop trigger if exists set_inventory_batches_updated_at on public.inventory_batches;
create trigger set_inventory_batches_updated_at
  before update on public.inventory_batches
  for each row
  execute function public.set_updated_at();

alter table public.inventory_batches enable row level security;
alter table public.inventory_batches force row level security;

revoke all on table public.inventory_batches from public, anon, authenticated;
grant select, insert, update on table public.inventory_batches to anon, authenticated;

drop policy if exists "firebase jwt required for inventory batches" on public.inventory_batches;
create policy "firebase jwt required for inventory batches"
  on public.inventory_batches as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

drop policy if exists "store owners and admins read inventory batches" on public.inventory_batches;
create policy "store owners and admins read inventory batches"
  on public.inventory_batches for select to anon, authenticated
  using (
    (select public.is_thrifted_authorized_seller()) is true
    or (select public.is_thrifted_admin()) is true
  );

drop policy if exists "store owners insert inventory batches" on public.inventory_batches;
create policy "store owners insert inventory batches"
  on public.inventory_batches for insert to anon, authenticated
  with check (
    (select public.is_thrifted_authorized_seller()) is true
    and created_by_uid = (select auth.jwt()->>'sub')
  );

drop policy if exists "store owners update inventory batches" on public.inventory_batches;
create policy "store owners update inventory batches"
  on public.inventory_batches for update to anon, authenticated
  using ((select public.is_thrifted_authorized_seller()) is true)
  with check ((select public.is_thrifted_authorized_seller()) is true);

-- ----------------------------------------------------------------------------
-- 5. Private `public.listing_inventory_links` (1:1 supplier/batch traceability)
--    Separated from `public.listings` so public queries can never leak supplier
--    identity or settlement terms.
-- ----------------------------------------------------------------------------
create table if not exists public.listing_inventory_links (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  batch_id uuid references public.inventory_batches (id) on delete set null,
  settlement_model text not null default 'unassigned' check (
    settlement_model in ('consignment', 'wholesale', 'unassigned')
  ),
  agreed_payout_pesewas integer check (
    agreed_payout_pesewas is null or agreed_payout_pesewas >= 0
  ),
  currency text not null default 'GHS' check (currency = 'GHS'),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_by_uid text not null check (char_length(btrim(created_by_uid)) between 1 and 128),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists listing_inventory_links_supplier_idx
  on public.listing_inventory_links (supplier_id);
create index if not exists listing_inventory_links_batch_idx
  on public.listing_inventory_links (batch_id)
  where batch_id is not null;

drop trigger if exists set_listing_inventory_links_updated_at on public.listing_inventory_links;
create trigger set_listing_inventory_links_updated_at
  before update on public.listing_inventory_links
  for each row
  execute function public.set_updated_at();

alter table public.listing_inventory_links enable row level security;
alter table public.listing_inventory_links force row level security;

revoke all on table public.listing_inventory_links from public, anon, authenticated;
grant select, insert, update, delete on table public.listing_inventory_links to anon, authenticated;

drop policy if exists "firebase jwt required for listing inventory links"
  on public.listing_inventory_links;
create policy "firebase jwt required for listing inventory links"
  on public.listing_inventory_links as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

drop policy if exists "store owners and admins read listing inventory links"
  on public.listing_inventory_links;
create policy "store owners and admins read listing inventory links"
  on public.listing_inventory_links for select to anon, authenticated
  using (
    (select public.is_thrifted_authorized_seller()) is true
    or (select public.is_thrifted_admin()) is true
  );

drop policy if exists "store owners insert listing inventory links"
  on public.listing_inventory_links;
create policy "store owners insert listing inventory links"
  on public.listing_inventory_links for insert to anon, authenticated
  with check (
    (select public.is_thrifted_authorized_seller()) is true
    and created_by_uid = (select auth.jwt()->>'sub')
  );

drop policy if exists "store owners update listing inventory links"
  on public.listing_inventory_links;
create policy "store owners update listing inventory links"
  on public.listing_inventory_links for update to anon, authenticated
  using ((select public.is_thrifted_authorized_seller()) is true)
  with check ((select public.is_thrifted_authorized_seller()) is true);

drop policy if exists "store owners delete listing inventory links"
  on public.listing_inventory_links;
create policy "store owners delete listing inventory links"
  on public.listing_inventory_links for delete to anon, authenticated
  using ((select public.is_thrifted_authorized_seller()) is true);

-- ----------------------------------------------------------------------------
-- 6. `public.listing_size_stock` (per-size stock for MULTI-STOCK listings)
--    Public readers only see in-stock sizes of published, in-stock listings.
-- ----------------------------------------------------------------------------
create table if not exists public.listing_size_stock (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  size_label text not null check (
    char_length(btrim(size_label)) between 1 and 32
    and size_label = btrim(size_label)
  ),
  stock_quantity integer not null default 0 check (stock_quantity between 0 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (listing_id, size_label)
);

create index if not exists listing_size_stock_listing_idx
  on public.listing_size_stock (listing_id);

create unique index if not exists listing_size_stock_listing_lower_size_idx
  on public.listing_size_stock (listing_id, lower(size_label));

drop trigger if exists set_listing_size_stock_updated_at on public.listing_size_stock;
create trigger set_listing_size_stock_updated_at
  before update on public.listing_size_stock
  for each row
  execute function public.set_updated_at();

create or replace function public.enforce_listing_size_stock_parent_type()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  parent_type text;
begin
  select listing.listing_type
    into parent_type
    from public.listings as listing
   where listing.id = new.listing_id;

  if parent_type is distinct from 'multi_stock' then
    raise exception 'Per-size stock rows are only allowed for multi_stock listings.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_listing_size_stock_parent_type()
  from public, anon, authenticated;

drop trigger if exists enforce_listing_size_stock_parent_type on public.listing_size_stock;
create trigger enforce_listing_size_stock_parent_type
  before insert or update of listing_id on public.listing_size_stock
  for each row
  execute function public.enforce_listing_size_stock_parent_type();

-- Keep parent `listings.stock` synchronized when size rows change directly
create or replace function public.sync_listing_stock_from_sizes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_listing_id uuid;
  total_stock bigint;
begin
  if pg_catalog.current_setting('thrifted.skip_size_stock_sync', true) = 'true' then
    return coalesce(new, old);
  end if;

  target_listing_id := coalesce(new.listing_id, old.listing_id);

  select coalesce(sum(size_row.stock_quantity), 0)
    into total_stock
    from public.listing_size_stock as size_row
   where size_row.listing_id = target_listing_id;

  if total_stock > 500 then
    raise exception 'Total multi-stock quantity across sizes cannot exceed 500.'
      using errcode = '23514';
  end if;

  update public.listings
     set stock = total_stock::smallint
   where id = target_listing_id
     and listing_type = 'multi_stock'
     and stock is distinct from total_stock::smallint;

  return coalesce(new, old);
end;
$$;

revoke all on function public.sync_listing_stock_from_sizes()
  from public, anon, authenticated;

drop trigger if exists sync_listing_stock_from_sizes on public.listing_size_stock;
create trigger sync_listing_stock_from_sizes
  after insert or update or delete on public.listing_size_stock
  for each row
  execute function public.sync_listing_stock_from_sizes();

alter table public.listing_size_stock enable row level security;
alter table public.listing_size_stock force row level security;

revoke all on table public.listing_size_stock from public, anon, authenticated;
grant select, insert, update, delete on table public.listing_size_stock to anon, authenticated;

drop policy if exists "public reads available sizes of published listings"
  on public.listing_size_stock;
create policy "public reads available sizes of published listings"
  on public.listing_size_stock for select to anon, authenticated
  using (
    stock_quantity > 0
    and exists (
      select 1
        from public.listings as listing
       where listing.id = listing_id
         and listing.listing_type = 'multi_stock'
         and listing.status = 'published'
         and listing.stock > 0
    )
  );

drop policy if exists "store owners and admins read all listing size stock"
  on public.listing_size_stock;
create policy "store owners and admins read all listing size stock"
  on public.listing_size_stock for select to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and (
      (select public.is_thrifted_authorized_seller()) is true
      or (select public.is_thrifted_admin()) is true
    )
  );

drop policy if exists "store owners manage listing size stock"
  on public.listing_size_stock;
create policy "store owners manage listing size stock"
  on public.listing_size_stock for insert to anon, authenticated
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
  );

drop policy if exists "store owners update listing size stock"
  on public.listing_size_stock;
create policy "store owners update listing size stock"
  on public.listing_size_stock for update to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
  )
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
  );

drop policy if exists "store owners delete listing size stock"
  on public.listing_size_stock;
create policy "store owners delete listing size stock"
  on public.listing_size_stock for delete to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
  );

-- ----------------------------------------------------------------------------
-- 7. Private `public.supplier_settlements` & append-only payment ledger
--    No automatic payouts, no hardcoded commission %, no auto-mark-paid.
-- ----------------------------------------------------------------------------
create table if not exists public.supplier_settlements (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  batch_id uuid references public.inventory_batches (id) on delete set null,
  settlement_model text not null check (
    settlement_model in ('consignment', 'wholesale', 'custom')
  ),
  amount_owed_pesewas integer not null check (amount_owed_pesewas >= 0),
  amount_paid_pesewas integer not null default 0 check (
    amount_paid_pesewas >= 0 and amount_paid_pesewas <= amount_owed_pesewas
  ),
  currency text not null default 'GHS' check (currency = 'GHS'),
  status text not null default 'pending' check (
    status in ('pending', 'partially_paid', 'paid', 'on_hold', 'cancelled')
  ),
  agreement_notes text check (agreement_notes is null or char_length(agreement_notes) <= 2000),
  created_by_uid text not null check (char_length(btrim(created_by_uid)) between 1 and 128),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists supplier_settlements_supplier_status_idx
  on public.supplier_settlements (supplier_id, status, created_at desc);

drop trigger if exists set_supplier_settlements_updated_at on public.supplier_settlements;
create trigger set_supplier_settlements_updated_at
  before update on public.supplier_settlements
  for each row
  execute function public.set_updated_at();

-- Guard direct client mutations of paid amounts & paid status
create or replace function public.guard_supplier_settlement_ledger()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if pg_catalog.current_setting('thrifted.allow_settlement_payment_update', true) = 'true'
     and current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.amount_paid_pesewas <> 0 then
      raise exception 'New settlements must start with zero paid; record payments through record_supplier_settlement_payment.'
        using errcode = '23514';
    end if;
    if new.status = 'paid' then
      raise exception 'Settlements cannot be created directly in paid status.'
        using errcode = '23514';
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if row(new.id, new.currency, new.created_by_uid, new.created_at)
       is distinct from row(old.id, old.currency, old.created_by_uid, old.created_at) then
      raise exception 'Settlement identity and creator fields are immutable.'
        using errcode = '23514';
    end if;
    if new.amount_paid_pesewas is distinct from old.amount_paid_pesewas then
      raise exception 'amount_paid_pesewas is ledger-managed; record payments through record_supplier_settlement_payment.'
        using errcode = '23514';
    end if;
    if new.status = 'paid' and new.amount_paid_pesewas < new.amount_owed_pesewas then
      raise exception 'A settlement cannot be marked paid before the full amount owed is recorded.'
        using errcode = '23514';
    end if;
    if old.status = 'cancelled' and new.status is distinct from 'cancelled' then
      raise exception 'Cancelled settlements cannot be reopened.'
        using errcode = '23514';
    end if;
    if new.amount_owed_pesewas < old.amount_paid_pesewas then
      raise exception 'Amount owed cannot be reduced below the amount already paid.'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists guard_supplier_settlement_ledger on public.supplier_settlements;
create trigger guard_supplier_settlement_ledger
  before insert or update on public.supplier_settlements
  for each row
  execute function public.guard_supplier_settlement_ledger();

alter table public.supplier_settlements enable row level security;
alter table public.supplier_settlements force row level security;

revoke all on table public.supplier_settlements from public, anon, authenticated;
grant select on table public.supplier_settlements to anon, authenticated;
grant insert (
  id, supplier_id, batch_id, settlement_model, amount_owed_pesewas,
  amount_paid_pesewas, currency, status, agreement_notes, created_by_uid
) on table public.supplier_settlements to anon, authenticated;
grant update (
  supplier_id, batch_id, settlement_model, amount_owed_pesewas,
  status, agreement_notes
) on table public.supplier_settlements to anon, authenticated;

drop policy if exists "firebase jwt required for supplier settlements"
  on public.supplier_settlements;
create policy "firebase jwt required for supplier settlements"
  on public.supplier_settlements as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true)
  with check ((select public.is_thrifted_firebase_jwt()) is true);

drop policy if exists "store owners and admins read supplier settlements"
  on public.supplier_settlements;
create policy "store owners and admins read supplier settlements"
  on public.supplier_settlements for select to anon, authenticated
  using (
    (select public.is_thrifted_authorized_seller()) is true
    or (select public.is_thrifted_admin()) is true
  );

drop policy if exists "store owners insert supplier settlements"
  on public.supplier_settlements;
create policy "store owners insert supplier settlements"
  on public.supplier_settlements for insert to anon, authenticated
  with check (
    (select public.is_thrifted_authorized_seller()) is true
    and created_by_uid = (select auth.jwt()->>'sub')
  );

drop policy if exists "store owners update supplier settlements"
  on public.supplier_settlements;
create policy "store owners update supplier settlements"
  on public.supplier_settlements for update to anon, authenticated
  using ((select public.is_thrifted_authorized_seller()) is true)
  with check ((select public.is_thrifted_authorized_seller()) is true);

-- Append-only payment history table
create table if not exists public.supplier_settlement_payments (
  id uuid primary key default gen_random_uuid(),
  settlement_id uuid not null references public.supplier_settlements (id) on delete restrict,
  amount_pesewas integer not null check (amount_pesewas > 0),
  currency text not null default 'GHS' check (currency = 'GHS'),
  payment_method text not null check (
    payment_method in ('cash', 'mobile_money', 'bank_transfer', 'other')
  ),
  payment_reference text not null check (
    char_length(btrim(payment_reference)) between 1 and 120
  ),
  paid_at timestamptz not null default now(),
  notes text check (notes is null or char_length(notes) <= 1000),
  recorded_by_uid text not null check (char_length(btrim(recorded_by_uid)) between 1 and 128),
  created_at timestamptz not null default now()
);

create index if not exists supplier_settlement_payments_settlement_idx
  on public.supplier_settlement_payments (settlement_id, paid_at desc);

alter table public.supplier_settlement_payments enable row level security;
alter table public.supplier_settlement_payments force row level security;

revoke all on table public.supplier_settlement_payments from public, anon, authenticated;
grant select on table public.supplier_settlement_payments to anon, authenticated;

drop policy if exists "firebase jwt required for settlement payments"
  on public.supplier_settlement_payments;
create policy "firebase jwt required for settlement payments"
  on public.supplier_settlement_payments as restrictive to anon, authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);

drop policy if exists "store owners and admins read settlement payments"
  on public.supplier_settlement_payments;
create policy "store owners and admins read settlement payments"
  on public.supplier_settlement_payments for select to anon, authenticated
  using (
    (select public.is_thrifted_authorized_seller()) is true
    or (select public.is_thrifted_admin()) is true
  );

-- Atomic RPC for recording a supplier settlement payment
create or replace function public.record_supplier_settlement_payment(
  p_settlement_id uuid,
  p_amount_pesewas integer,
  p_payment_method text,
  p_payment_reference text,
  p_paid_at timestamptz default now(),
  p_notes text default null
)
returns public.supplier_settlements
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_uid text := auth.jwt()->>'sub';
  settlement_row public.supplier_settlements;
  new_paid bigint;
  next_status text;
  clean_ref text := btrim(coalesce(p_payment_reference, ''));
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  if public.is_thrifted_authorized_seller() is not true then
    raise exception 'Only an active authorized Store Owner can record supplier payments.'
      using errcode = '42501';
  end if;

  if p_amount_pesewas is null or p_amount_pesewas <= 0 then
    raise exception 'Payment amount must be greater than zero pesewas.'
      using errcode = '22023';
  end if;

  if p_payment_method not in ('cash', 'mobile_money', 'bank_transfer', 'other') then
    raise exception 'Invalid payment method.'
      using errcode = '22023';
  end if;

  if char_length(clean_ref) not between 1 and 120 then
    raise exception 'Payment reference is required (1–120 characters).'
      using errcode = '22023';
  end if;

  select *
    into settlement_row
    from public.supplier_settlements
   where id = p_settlement_id
   for update;

  if not found then
    raise exception 'Supplier settlement not found.'
      using errcode = 'P0002';
  end if;

  if settlement_row.status = 'cancelled' then
    raise exception 'Cannot record a payment against a cancelled settlement.'
      using errcode = '23514';
  end if;

  new_paid := settlement_row.amount_paid_pesewas::bigint + p_amount_pesewas::bigint;
  if new_paid > settlement_row.amount_owed_pesewas::bigint then
    raise exception 'Payment exceeds the remaining balance owed.'
      using errcode = '23514';
  end if;

  next_status := case
    when new_paid = settlement_row.amount_owed_pesewas::bigint then 'paid'
    else 'partially_paid'
  end;

  insert into public.supplier_settlement_payments (
    settlement_id,
    amount_pesewas,
    currency,
    payment_method,
    payment_reference,
    paid_at,
    notes,
    recorded_by_uid
  )
  values (
    p_settlement_id,
    p_amount_pesewas,
    'GHS',
    p_payment_method,
    clean_ref,
    coalesce(p_paid_at, now()),
    nullif(btrim(coalesce(p_notes, '')), ''),
    caller_uid
  );

  perform pg_catalog.set_config('thrifted.allow_settlement_payment_update', 'true', true);
  update public.supplier_settlements
     set amount_paid_pesewas = new_paid::integer,
         status = next_status
   where id = p_settlement_id
   returning * into settlement_row;
  perform pg_catalog.set_config('thrifted.allow_settlement_payment_update', 'false', true);

  return settlement_row;
end;
$$;

revoke all on function public.record_supplier_settlement_payment(uuid, integer, text, text, timestamptz, text)
  from public;
grant execute on function public.record_supplier_settlement_payment(uuid, integer, text, text, timestamptz, text)
  to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 8. Scheduled clothing drops foundation (Mon / Wed / Sat intended cadence)
--    Explicit publication via RPC — no silent auto-publish.
-- ----------------------------------------------------------------------------
create table if not exists public.clothing_drops (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  description text check (description is null or char_length(description) <= 2000),
  scheduled_for timestamptz not null,
  intended_weekday text check (
    intended_weekday is null or intended_weekday in ('monday', 'wednesday', 'saturday')
  ),
  status text not null default 'draft' check (
    status in ('draft', 'scheduled', 'published', 'archived')
  ),
  published_at timestamptz,
  created_by_uid text not null check (char_length(btrim(created_by_uid)) between 1 and 128),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists clothing_drops_status_scheduled_idx
  on public.clothing_drops (status, scheduled_for desc);

drop trigger if exists set_clothing_drops_updated_at on public.clothing_drops;
create trigger set_clothing_drops_updated_at
  before update on public.clothing_drops
  for each row
  execute function public.set_updated_at();

-- Prevent bypassing publish_clothing_drop() invariants via direct INSERT/UPDATE
create or replace function public.guard_clothing_drop_publication()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'published' then
      raise exception 'Drops must be created as draft or scheduled and published through publish_clothing_drop.'
        using errcode = '23514';
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' and new.status = 'published' and old.status is distinct from 'published' then
    if old.status = 'archived' then
      raise exception 'Archived drops cannot be published.'
        using errcode = '23514';
    end if;
    if not exists (
      select 1
        from public.drop_products as dp
       where dp.drop_id = new.id
    ) then
      raise exception 'Assign at least one product before publishing a drop.'
        using errcode = '23514';
    end if;
    new.published_at := coalesce(new.published_at, now());
  end if;

  return new;
end;
$$;

revoke all on function public.guard_clothing_drop_publication()
  from public, anon, authenticated;

drop trigger if exists guard_clothing_drop_publication on public.clothing_drops;
create trigger guard_clothing_drop_publication
  before insert or update on public.clothing_drops
  for each row
  execute function public.guard_clothing_drop_publication();

alter table public.clothing_drops enable row level security;
alter table public.clothing_drops force row level security;

revoke all on table public.clothing_drops from public, anon, authenticated;
grant select, insert, update, delete on table public.clothing_drops to anon, authenticated;

drop policy if exists "public reads published clothing drops" on public.clothing_drops;
create policy "public reads published clothing drops"
  on public.clothing_drops for select to anon, authenticated
  using (status = 'published');

drop policy if exists "store owners and admins read all clothing drops" on public.clothing_drops;
create policy "store owners and admins read all clothing drops"
  on public.clothing_drops for select to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and (
      (select public.is_thrifted_authorized_seller()) is true
      or (select public.is_thrifted_admin()) is true
    )
  );

drop policy if exists "store owners insert clothing drops" on public.clothing_drops;
create policy "store owners insert clothing drops"
  on public.clothing_drops for insert to anon, authenticated
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
    and created_by_uid = (select auth.jwt()->>'sub')
  );

drop policy if exists "store owners update clothing drops" on public.clothing_drops;
create policy "store owners update clothing drops"
  on public.clothing_drops for update to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
  )
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
  );

drop policy if exists "store owners delete draft clothing drops" on public.clothing_drops;
create policy "store owners delete draft clothing drops"
  on public.clothing_drops for delete to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
    and status in ('draft', 'archived')
  );

create table if not exists public.drop_products (
  drop_id uuid not null references public.clothing_drops (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  primary key (drop_id, listing_id)
);

create index if not exists drop_products_listing_idx
  on public.drop_products (listing_id);

alter table public.drop_products enable row level security;
alter table public.drop_products force row level security;

revoke all on table public.drop_products from public, anon, authenticated;
grant select, insert, update, delete on table public.drop_products to anon, authenticated;

drop policy if exists "public reads products in published drops" on public.drop_products;
create policy "public reads products in published drops"
  on public.drop_products for select to anon, authenticated
  using (
    exists (
      select 1
        from public.clothing_drops as drop_row
       where drop_row.id = drop_id
         and drop_row.status = 'published'
    )
    and exists (
      select 1
        from public.listings as listing
       where listing.id = listing_id
         and listing.status = 'published'
         and listing.stock > 0
    )
  );

drop policy if exists "store owners and admins read all drop products" on public.drop_products;
create policy "store owners and admins read all drop products"
  on public.drop_products for select to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and (
      (select public.is_thrifted_authorized_seller()) is true
      or (select public.is_thrifted_admin()) is true
    )
  );

drop policy if exists "store owners insert drop products" on public.drop_products;
create policy "store owners insert drop products"
  on public.drop_products for insert to anon, authenticated
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
  );

drop policy if exists "store owners update drop products" on public.drop_products;
create policy "store owners update drop products"
  on public.drop_products for update to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
  )
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
  );

drop policy if exists "store owners delete drop products" on public.drop_products;
create policy "store owners delete drop products"
  on public.drop_products for delete to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and (select public.is_thrifted_authorized_seller()) is true
  );

create or replace function public.publish_clothing_drop(
  p_drop_id uuid,
  p_publish_listings boolean default false
)
returns public.clothing_drops
language plpgsql
security definer
set search_path = ''
as $$
declare
  drop_row public.clothing_drops;
  product_count integer;
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  if public.is_thrifted_authorized_seller() is not true then
    raise exception 'Only an active authorized Store Owner can publish clothing drops.'
      using errcode = '42501';
  end if;

  select *
    into drop_row
    from public.clothing_drops
   where id = p_drop_id
   for update;

  if not found then
    raise exception 'Clothing drop not found.'
      using errcode = 'P0002';
  end if;

  if drop_row.status = 'archived' then
    raise exception 'Archived drops cannot be published.'
      using errcode = '23514';
  end if;

  select count(*)::integer
    into product_count
    from public.drop_products
   where drop_id = p_drop_id;

  if product_count = 0 then
    raise exception 'Assign at least one product before publishing a drop.'
      using errcode = '23514';
  end if;

  if p_publish_listings is true then
    update public.listings as listing
       set status = 'published'
      from public.drop_products as dp
     where dp.drop_id = p_drop_id
       and dp.listing_id = listing.id
       and listing.status = 'draft'
       and listing.stock > 0;
  end if;

  update public.clothing_drops
     set status = 'published',
         published_at = coalesce(published_at, now())
   where id = p_drop_id
   returning * into drop_row;

  return drop_row;
end;
$$;

revoke all on function public.publish_clothing_drop(uuid, boolean) from public;
grant execute on function public.publish_clothing_drop(uuid, boolean) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 9. Optional `selected_size` on `public.order_items` & size-aware checkout
--    Preserves server-authoritative pricing, idempotency, offer reservation,
--    and atomic stock decrement/restoration.
-- ----------------------------------------------------------------------------
alter table public.order_items
  add column if not exists selected_size text
  check (selected_size is null or char_length(btrim(selected_size)) between 1 and 32);

-- Keep `selected_size` immutable alongside other order item snapshots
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
    new.selected_size,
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
    old.selected_size,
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

revoke all on function public.prevent_order_item_snapshot_changes()
  from public, anon, authenticated;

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
  size_row public.listing_size_stock;
  competing_offer record;
  requested_item record;
  item_count integer;
  unique_item_count integer;
  unique_offer_count integer;
  total_offer_count integer;
  listing_line_count integer;
  resolved_unit_price bigint;
  has_size_rows boolean;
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
        or (
          requested.value ? 'selected_size'
          and requested.value->'selected_size' is distinct from 'null'::jsonb
          and (
            jsonb_typeof(requested.value->'selected_size') is distinct from 'string'
            or char_length(btrim(coalesce(requested.value->>'selected_size', ''))) not between 1 and 32
          )
        )
  ) then
    raise exception 'Order items must include listing IDs, whole quantities, and expected prices.'
      using errcode = '22023';
  end if;

  select
    count(*)::integer,
    count(distinct (
      (requested.value->>'listing_id')::uuid,
      lower(nullif(btrim(coalesce(requested.value->>'selected_size', '')), ''))
    ))::integer,
    count(*) filter (where nullif(requested.value->>'offer_id', '') is not null)::integer,
    count(distinct (requested.value->>'offer_id')::uuid)
      filter (where nullif(requested.value->>'offer_id', '') is not null)::integer
    into item_count, unique_item_count, total_offer_count, unique_offer_count
    from jsonb_array_elements(p_items) as requested(value);

  if item_count <> unique_item_count then
    raise exception 'Each listing and size combination may appear only once in an order.'
      using errcode = '22023';
  end if;

  if total_offer_count <> unique_offer_count then
    raise exception 'Each accepted offer may appear only once in an order.'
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
        ) || case
          when nullif(btrim(coalesce(requested.value->>'selected_size', '')), '') is not null
            then jsonb_build_object(
              'selected_size', nullif(btrim(coalesce(requested.value->>'selected_size', '')), '')
            )
          else '{}'::jsonb
        end
        order by
          (requested.value->>'listing_id')::uuid,
          lower(nullif(btrim(coalesce(requested.value->>'selected_size', '')), '')) nulls first,
          (requested.value->>'quantity')::integer,
          nullif(requested.value->>'offer_id', '') nulls first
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
      end as offer_id,
      nullif(btrim(coalesce(requested.value->>'selected_size', '')), '') as selected_size
    from jsonb_array_elements(p_items) as requested(value)
    order by
      (requested.value->>'listing_id')::uuid,
      lower(nullif(btrim(coalesce(requested.value->>'selected_size', '')), '')) nulls first
  loop
    if requested_item.quantity not between 1 and 20
       or requested_item.expected_unit_price_pesewas <= 0 then
      raise exception 'Order item quantity or expected price is invalid.'
        using errcode = '22023';
    end if;

    select count(*)::integer
      into listing_line_count
      from jsonb_array_elements(p_items) as dup(value)
     where (dup.value->>'listing_id')::uuid = requested_item.listing_id;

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
    if listing_row.listing_type = 'single' then
      if listing_line_count > 1 then
        raise exception 'Single-piece listings may appear only once in an order.'
          using errcode = '22023';
      end if;
      if requested_item.quantity <> 1 then
        raise exception 'Single-piece items have a fixed quantity of 1.'
          using errcode = '22023';
      end if;
    end if;
    if listing_row.stock < requested_item.quantity then
      raise exception 'A listing does not have enough stock.'
        using errcode = '23514';
    end if;

    select exists (
      select 1
        from public.listing_size_stock as s
       where s.listing_id = listing_row.id
    ) into has_size_rows;

    if not (listing_row.listing_type = 'multi_stock' and has_size_rows) and listing_line_count > 1 then
      raise exception 'Each listing without per-size stock may appear only once in an order.'
        using errcode = '22023';
    end if;

    if listing_row.listing_type = 'multi_stock' and has_size_rows then
      if requested_item.selected_size is null then
        raise exception 'Please select a size for multi-stock items.'
          using errcode = '22023';
      end if;

      select s.*
        into size_row
        from public.listing_size_stock as s
       where s.listing_id = listing_row.id
         and s.size_label = requested_item.selected_size
       for update;

      if not found or size_row.stock_quantity < requested_item.quantity then
        raise exception 'The selected size does not have enough stock.'
          using errcode = '23514';
      end if;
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

    if listing_row.listing_type = 'multi_stock' and has_size_rows then
      perform pg_catalog.set_config('thrifted.skip_size_stock_sync', 'true', true);
      update public.listing_size_stock
         set stock_quantity = stock_quantity - requested_item.quantity
       where listing_id = requested_item.listing_id
         and size_label = requested_item.selected_size
         and stock_quantity >= requested_item.quantity;
      perform pg_catalog.set_config('thrifted.skip_size_stock_sync', 'false', true);

      if not found then
        raise exception 'The selected size no longer has enough stock.'
          using errcode = '23514';
      end if;
    end if;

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
      end as offer_id,
      nullif(btrim(coalesce(requested.value->>'selected_size', '')), '') as selected_size
    from jsonb_array_elements(p_items) as requested(value)
    order by
      (requested.value->>'listing_id')::uuid,
      lower(nullif(btrim(coalesce(requested.value->>'selected_size', '')), '')) nulls first
  loop
    insert into public.order_items (
      order_id, listing_id, offer_id, selected_size, product_name,
      product_image_reference, unit_price_pesewas, quantity,
      line_total_pesewas, seller_uid
    )
    select
      new_order.id,
      listing.id,
      requested_item.offer_id,
      case
        when listing.listing_type = 'single' then listing.size
        else coalesce(requested_item.selected_size, listing.size)
      end,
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
  current_type text;
  max_stock integer;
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
      select item.listing_id, item.quantity, item.selected_size
        from public.order_items as item
       where item.order_id = p_order_id
         and item.listing_id is not null
       order by item.listing_id, lower(coalesce(item.selected_size, ''))
    loop
      select listing.stock, listing.listing_type
        into current_stock, current_type
        from public.listings as listing
       where listing.id = item_row.listing_id
       for update;

      if not found then
        continue;
      end if;

      max_stock := case when current_type = 'single' then 1 else 500 end;
      if current_stock + item_row.quantity > max_stock then
        raise exception 'Stock cannot be restored within the listing quantity limit.'
          using errcode = '23514';
      end if;

      if current_type = 'multi_stock' and item_row.selected_size is not null then
        perform pg_catalog.set_config('thrifted.skip_size_stock_sync', 'true', true);
        update public.listing_size_stock
           set stock_quantity = stock_quantity + item_row.quantity
         where listing_id = item_row.listing_id
           and lower(size_label) = lower(item_row.selected_size)
           and stock_quantity + item_row.quantity <= 500;

        if not found and exists (
          select 1
            from public.listing_size_stock as s
           where s.listing_id = item_row.listing_id
        ) then
          if exists (
            select 1
              from public.listing_size_stock as s
             where s.listing_id = item_row.listing_id
               and lower(s.size_label) = lower(item_row.selected_size)
          ) then
            raise exception 'Size stock cannot be restored within the 500-unit limit.'
              using errcode = '23514';
          end if;
          insert into public.listing_size_stock (listing_id, size_label, stock_quantity)
          values (item_row.listing_id, item_row.selected_size, item_row.quantity);
        end if;
        perform pg_catalog.set_config('thrifted.skip_size_stock_sync', 'false', true);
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

revoke all on function public.place_cod_order(uuid, text, text, text, text, text, jsonb) from public;
grant execute on function public.place_cod_order(uuid, text, text, text, text, text, jsonb)
  to anon, authenticated;

revoke all on function public.transition_order_status(uuid, text, boolean) from public;
grant execute on function public.transition_order_status(uuid, text, boolean)
  to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 10. Atomic metadata & drop-product RPCs
--     Replaces multi-request client writes so partial failures roll back cleanly.
-- ----------------------------------------------------------------------------

create or replace function public.save_listing_retail_metadata(
  p_listing_id uuid,
  p_listing_type text,
  p_stock integer,
  p_size_stock jsonb default '[]'::jsonb,
  p_acquisition_cost_pesewas integer default 0,
  p_cleaning_repair_cost_pesewas integer default 0,
  p_supplier_id uuid default null,
  p_batch_id uuid default null,
  p_settlement_model text default 'unassigned',
  p_agreed_payout_pesewas integer default null,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_uid text := auth.jwt()->>'sub';
  listing_row public.listings;
  entry record;
  existing_size record;
  normalized_label text;
  size_count integer := 0;
  distinct_size_count integer := 0;
  total_size_stock bigint := 0;
  resolved_stock integer;
  batch_supplier_id uuid;
  existing_creator_uid text;
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  if public.is_thrifted_authorized_seller() is not true then
    raise exception 'Only an active authorized Store Owner can manage listing retail metadata.'
      using errcode = '42501';
  end if;

  if p_listing_id is null then
    raise exception 'A listing ID is required.'
      using errcode = '22023';
  end if;

  if p_listing_type not in ('single', 'multi_stock') then
    raise exception 'Listing type must be single or multi_stock.'
      using errcode = '22023';
  end if;

  if p_acquisition_cost_pesewas is null or p_acquisition_cost_pesewas < 0
     or p_cleaning_repair_cost_pesewas is null or p_cleaning_repair_cost_pesewas < 0 then
    raise exception 'Listing costs cannot be negative.'
      using errcode = '22023';
  end if;

  if p_agreed_payout_pesewas is not null and p_agreed_payout_pesewas < 0 then
    raise exception 'Agreed supplier payout cannot be negative.'
      using errcode = '22023';
  end if;

  if p_settlement_model not in ('consignment', 'wholesale', 'unassigned') then
    raise exception 'Invalid settlement model.'
      using errcode = '22023';
  end if;

  if p_notes is not null and char_length(p_notes) > 1000 then
    raise exception 'Inventory link notes must be 1,000 characters or fewer.'
      using errcode = '22023';
  end if;

  if p_batch_id is not null and p_supplier_id is null then
    raise exception 'Select a supplier before attaching an intake batch.'
      using errcode = '22023';
  end if;

  if p_supplier_id is not null then
    perform 1 from public.suppliers where id = p_supplier_id;
    if not found then
      raise exception 'Supplier not found.'
        using errcode = 'P0002';
    end if;
  end if;

  if p_batch_id is not null then
    select supplier_id
      into batch_supplier_id
      from public.inventory_batches
     where id = p_batch_id;
    if not found then
      raise exception 'Inventory batch not found.'
        using errcode = 'P0002';
    end if;
    if batch_supplier_id <> p_supplier_id then
      raise exception 'Selected intake batch does not belong to the chosen supplier.'
        using errcode = '23514';
    end if;
  end if;

  select *
    into listing_row
    from public.listings
   where id = p_listing_id
   for update;

  if not found then
    raise exception 'Listing not found.'
      using errcode = 'P0002';
  end if;

  if p_listing_type = 'single' then
    if p_stock is null or p_stock not in (0, 1) then
      raise exception 'Single-piece listings must have stock of 0 (sold out) or 1.'
        using errcode = '23514';
    end if;

    perform pg_catalog.set_config('thrifted.skip_size_stock_sync', 'true', true);
    delete from public.listing_size_stock
     where listing_id = p_listing_id;
    perform pg_catalog.set_config('thrifted.skip_size_stock_sync', 'false', true);

    resolved_stock := p_stock;
    update public.listings
       set listing_type = 'single',
           stock = resolved_stock
     where id = p_listing_id;
  else
    if p_size_stock is null or jsonb_typeof(p_size_stock) is distinct from 'array' then
      raise exception 'Per-size stock must be provided as a JSON array.'
        using errcode = '22023';
    end if;

    size_count := jsonb_array_length(p_size_stock);
    if size_count > 0 then
      if exists (
        select 1
          from jsonb_array_elements(p_size_stock) as raw(value)
         where jsonb_typeof(raw.value) is distinct from 'object'
            or jsonb_typeof(raw.value->'size_label') is distinct from 'string'
            or char_length(btrim(coalesce(raw.value->>'size_label', ''))) not between 1 and 32
            or jsonb_typeof(raw.value->'stock_quantity') is distinct from 'number'
            or coalesce(raw.value->>'stock_quantity', '') !~ '^[0-9]+$'
            or (raw.value->>'stock_quantity')::integer not between 0 and 500
      ) then
        raise exception 'Each size entry requires a label (1-32 chars) and whole stock between 0 and 500.'
          using errcode = '22023';
      end if;

      select count(distinct lower(btrim(raw.value->>'size_label')))::integer,
             coalesce(sum((raw.value->>'stock_quantity')::bigint), 0)
        into distinct_size_count, total_size_stock
        from jsonb_array_elements(p_size_stock) as raw(value);

      if distinct_size_count <> size_count then
        raise exception 'Duplicate size labels are not allowed (case-insensitive).'
          using errcode = '23505';
      end if;

      if total_size_stock > 500 then
        raise exception 'Total stock across sizes cannot exceed 500.'
          using errcode = '23514';
      end if;

      resolved_stock := total_size_stock::integer;
    else
      if p_stock is null or p_stock not between 0 and 500 then
        raise exception 'Multi-stock quantity must be a whole number between 0 and 500.'
          using errcode = '23514';
      end if;
      resolved_stock := p_stock;
    end if;

    -- Switch type and set final stock in one update (checks cancellation headroom once)
    update public.listings
       set listing_type = 'multi_stock',
           stock = resolved_stock
     where id = p_listing_id;

    perform pg_catalog.set_config('thrifted.skip_size_stock_sync', 'true', true);

    -- Remove size rows omitted from the incoming array (case-insensitive match)
    delete from public.listing_size_stock as existing
     where existing.listing_id = p_listing_id
       and not exists (
         select 1
           from jsonb_array_elements(p_size_stock) as raw(value)
          where lower(btrim(raw.value->>'size_label')) = lower(existing.size_label)
       );

    -- Upsert or rename existing size rows without colliding on lower(size_label)
    for entry in
      select
        btrim(raw.value->>'size_label') as size_label,
        (raw.value->>'stock_quantity')::integer as stock_quantity
      from jsonb_array_elements(p_size_stock) as raw(value)
    loop
      normalized_label := lower(entry.size_label);

      select existing.id, existing.size_label
        into existing_size
        from public.listing_size_stock as existing
       where existing.listing_id = p_listing_id
         and lower(existing.size_label) = normalized_label
       for update;

      if found then
        update public.listing_size_stock
           set size_label = entry.size_label,
               stock_quantity = entry.stock_quantity
         where id = existing_size.id;
      else
        insert into public.listing_size_stock (listing_id, size_label, stock_quantity)
        values (p_listing_id, entry.size_label, entry.stock_quantity);
      end if;
    end loop;

    perform pg_catalog.set_config('thrifted.skip_size_stock_sync', 'false', true);
  end if;

  insert into public.listing_costs (
    listing_id,
    acquisition_cost_pesewas,
    cleaning_repair_cost_pesewas,
    currency
  )
  values (
    p_listing_id,
    p_acquisition_cost_pesewas,
    p_cleaning_repair_cost_pesewas,
    'GHS'
  )
  on conflict (listing_id) do update
    set acquisition_cost_pesewas = excluded.acquisition_cost_pesewas,
        cleaning_repair_cost_pesewas = excluded.cleaning_repair_cost_pesewas,
        currency = 'GHS';

  if p_supplier_id is not null then
    select created_by_uid
      into existing_creator_uid
      from public.listing_inventory_links
     where listing_id = p_listing_id;

    insert into public.listing_inventory_links (
      listing_id,
      supplier_id,
      batch_id,
      settlement_model,
      agreed_payout_pesewas,
      currency,
      notes,
      created_by_uid
    )
    values (
      p_listing_id,
      p_supplier_id,
      p_batch_id,
      p_settlement_model,
      p_agreed_payout_pesewas,
      'GHS',
      nullif(btrim(coalesce(p_notes, '')), ''),
      coalesce(existing_creator_uid, caller_uid)
    )
    on conflict (listing_id) do update
      set supplier_id = excluded.supplier_id,
          batch_id = excluded.batch_id,
          settlement_model = excluded.settlement_model,
          agreed_payout_pesewas = excluded.agreed_payout_pesewas,
          currency = 'GHS',
          notes = excluded.notes;
  else
    delete from public.listing_inventory_links
     where listing_id = p_listing_id;
  end if;

  return jsonb_build_object(
    'listing_id', p_listing_id,
    'listing_type', p_listing_type,
    'stock', resolved_stock
  );
end;
$$;

revoke all on function public.save_listing_retail_metadata(
  uuid, text, integer, jsonb, integer, integer, uuid, uuid, text, integer, text
) from public;
grant execute on function public.save_listing_retail_metadata(
  uuid, text, integer, jsonb, integer, integer, uuid, uuid, text, integer, text
) to anon, authenticated;

create or replace function public.set_drop_products(
  p_drop_id uuid,
  p_listing_ids uuid[]
)
returns public.clothing_drops
language plpgsql
security definer
set search_path = ''
as $$
declare
  drop_row public.clothing_drops;
  deduped_ids uuid[];
  missing_count integer;
begin
  if public.is_thrifted_firebase_jwt() is not true then
    raise exception 'A valid THRIFTED Firebase account is required.'
      using errcode = '42501';
  end if;

  if public.is_thrifted_authorized_seller() is not true then
    raise exception 'Only an active authorized Store Owner can manage clothing drop products.'
      using errcode = '42501';
  end if;

  if p_drop_id is null then
    raise exception 'A clothing drop ID is required.'
      using errcode = '22023';
  end if;

  select *
    into drop_row
    from public.clothing_drops
   where id = p_drop_id
   for update;

  if not found then
    raise exception 'Clothing drop not found.'
      using errcode = 'P0002';
  end if;

  select coalesce(array_agg(dedup.listing_id order by dedup.first_pos), '{}'::uuid[])
    into deduped_ids
    from (
      select elem.listing_id, min(elem.ord) as first_pos
        from unnest(coalesce(p_listing_ids, '{}'::uuid[])) with ordinality as elem(listing_id, ord)
       where elem.listing_id is not null
       group by elem.listing_id
    ) as dedup;

  if drop_row.status = 'published' and coalesce(array_length(deduped_ids, 1), 0) = 0 then
    raise exception 'A published clothing drop must contain at least one product.'
      using errcode = '23514';
  end if;

  if coalesce(array_length(deduped_ids, 1), 0) > 0 then
    select count(*)::integer
      into missing_count
      from unnest(deduped_ids) as requested(listing_id)
      left join public.listings as listing on listing.id = requested.listing_id
     where listing.id is null;

    if missing_count > 0 then
      raise exception 'One or more selected listings do not exist.'
        using errcode = 'P0002';
    end if;
  end if;

  delete from public.drop_products
   where drop_id = p_drop_id;

  if coalesce(array_length(deduped_ids, 1), 0) > 0 then
    insert into public.drop_products (drop_id, listing_id, position)
    select p_drop_id, elem.listing_id, (elem.ord - 1)::integer
      from unnest(deduped_ids) with ordinality as elem(listing_id, ord);
  end if;

  return drop_row;
end;
$$;

revoke all on function public.set_drop_products(uuid, uuid[]) from public;
grant execute on function public.set_drop_products(uuid, uuid[]) to anon, authenticated;

commit;
