-- THRIFTED forward-only migration: Supabase Realtime publication configuration
--
-- Adds the remaining marketplace tables subscribed to by the frontend to the
-- `supabase_realtime` publication while keeping all existing RLS policies,
-- restrictive Firebase JWT checks, and grants completely unchanged:
--
--   - public.notifications  (already added in 20261217210000; preserved idempotently)
--       RLS: forced; restrictive Firebase JWT check; SELECT recipient_uid = sub
--   - public.offers
--       RLS: restrictive Firebase JWT check; SELECT buyer_uid = sub OR seller_uid = sub OR admin
--   - public.offer_events
--       RLS: restrictive Firebase JWT check; SELECT parent offer participant OR admin
--   - public.orders
--       RLS: restrictive Firebase JWT check; SELECT can_read_order(id)
--   - public.order_items
--       RLS: restrictive Firebase JWT check; SELECT can_read_order_item(order_id, seller_uid)
--   - public.listings
--       RLS: public SELECT only for status = 'published' AND stock > 0;
--            sellers read own listings (valid Firebase JWT); admins read all
--
-- Private/financial/admin tables (profiles, addresses, listing_costs, admin_users,
-- order_status_events, order_item_status_events) are intentionally excluded.
--
-- Safe to apply repeatedly or when any subset of these tables is already a member
-- of `supabase_realtime`. Uses default REPLICA IDENTITY so DELETE events do not
-- broadcast full historical row snapshots.

begin;

do $$
declare
  target_table text;
  realtime_tables constant text[] := array[
    'offers',
    'offer_events',
    'orders',
    'order_items',
    'listings',
    'notifications'
  ];
begin
  if not exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  ) then
    raise notice 'Publication supabase_realtime does not exist in this environment; skipping table additions.';
    return;
  end if;

  foreach target_table in array realtime_tables loop
    if to_regclass(format('public.%I', target_table)) is null then
      raise notice 'Table public.% does not exist; skipping.', target_table;
    elsif exists (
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
