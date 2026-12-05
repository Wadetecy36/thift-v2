create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.is_thrifted_firebase_jwt()
returns boolean
language sql
stable
set search_path = ''
as $$
  select
    auth.jwt()->>'iss' = 'https://securetoken.google.com/thrifted-173b8'
    and auth.jwt()->>'aud' = 'thrifted-173b8'
    and auth.jwt()->>'role' = 'authenticated';
$$;

create table public.profiles (
  id text primary key check (char_length(btrim(id)) between 1 and 128),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  phone text check (
    phone is null or phone ~ '^(0[0-9]{9}|\+233[0-9]{9})$'
  ),
  default_location text check (
    default_location is null or default_location in (
      'Accra', 'Madina', 'Osu', 'East Legon', 'Kasoa', 'Tema',
      'Kumasi', 'Takoradi', 'Cape Coast'
    )
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.seller_profiles (
  user_id text primary key references public.profiles (id) on delete cascade,
  shop_name text not null check (char_length(btrim(shop_name)) between 2 and 100),
  bio text check (bio is null or char_length(bio) <= 1000),
  location text not null check (location in (
    'Accra', 'Madina', 'Osu', 'East Legon', 'Kasoa', 'Tema',
    'Kumasi', 'Takoradi', 'Cape Coast'
  )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null unique,
  sort_order smallint not null default 0 check (sort_order >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.categories (slug, name, sort_order)
values
  ('womens-clothing', 'Women''s Clothing', 1),
  ('mens-clothing', 'Men''s Clothing', 2),
  ('shoes', 'Shoes', 3),
  ('bags', 'Bags', 4),
  ('accessories', 'Accessories', 5),
  ('streetwear', 'Streetwear', 6),
  ('vintage', 'Vintage', 7),
  ('sportswear', 'Sportswear', 8);

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id text not null references public.seller_profiles (user_id) on delete restrict,
  category_id uuid not null references public.categories (id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 4 and 160),
  description text not null check (char_length(btrim(description)) between 15 and 5000),
  defects text check (defects is null or char_length(defects) <= 2000),
  gender text not null check (gender in ('Women', 'Men', 'Unisex')),
  brand text not null default 'Local / Unbranded' check (char_length(brand) <= 120),
  price_pesewas integer not null check (price_pesewas > 0),
  previous_price_pesewas integer check (
    previous_price_pesewas is null or previous_price_pesewas > price_pesewas
  ),
  currency text not null default 'GHS' check (currency = 'GHS'),
  condition text not null check (condition in ('New', 'Slightly used', 'Used')),
  size text not null check (char_length(btrim(size)) between 1 and 32),
  location text not null check (location in (
    'Accra', 'Madina', 'Osu', 'East Legon', 'Kasoa', 'Tema',
    'Kumasi', 'Takoradi', 'Cape Coast'
  )),
  stock smallint not null default 1 check (stock between 0 and 20),
  negotiable boolean not null default false,
  delivery_option text not null check (
    delivery_option in ('Pickup & Rider Delivery', 'Pickup only', 'Rider Delivery')
  ),
  garment_art jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (
    status in ('draft', 'published', 'paused', 'removed')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index listings_public_feed_idx
  on public.listings (category_id, created_at desc)
  where status = 'published' and stock > 0;
create index listings_seller_status_idx
  on public.listings (seller_id, status, updated_at desc);
create index listings_location_idx
  on public.listings (location, created_at desc)
  where status = 'published' and stock > 0;

create table public.listing_images (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  storage_path text not null unique check (
    storage_path !~ '(^/|(^|/)\.\.(/|$))'
  ),
  position smallint not null default 0 check (position between 0 and 4),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (listing_id, position)
);

create index listing_images_listing_idx
  on public.listing_images (listing_id, position);

create table public.favorites (
  user_id text not null references public.profiles (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

create index favorites_listing_idx on public.favorites (listing_id);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.profiles (id) on delete cascade,
  label text not null default 'Home' check (char_length(btrim(label)) between 1 and 60),
  recipient_name text not null check (char_length(btrim(recipient_name)) between 2 and 120),
  phone text not null check (phone ~ '^(0[0-9]{9}|\+233[0-9]{9})$'),
  location text not null check (location in (
    'Accra', 'Madina', 'Osu', 'East Legon', 'Kasoa', 'Tema',
    'Kumasi', 'Takoradi', 'Cape Coast'
  )),
  address text not null check (char_length(btrim(address)) between 5 and 500),
  instructions text check (instructions is null or char_length(instructions) <= 1000),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index addresses_user_idx on public.addresses (user_id);
create unique index addresses_one_default_per_user_idx
  on public.addresses (user_id)
  where is_default;

create table public.notification_preferences (
  user_id text primary key references public.profiles (id) on delete cascade,
  essential_transactions boolean not null default true check (essential_transactions),
  offer_updates boolean not null default true,
  order_updates boolean not null default true,
  marketing_emails boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles',
    'seller_profiles',
    'categories',
    'listings',
    'listing_images',
    'favorites',
    'addresses',
    'notification_preferences'
  ]
  loop
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      table_name
    );
  end loop;
end;
$$;

alter table public.profiles enable row level security;
alter table public.seller_profiles enable row level security;
alter table public.categories enable row level security;
alter table public.listings enable row level security;
alter table public.listing_images enable row level security;
alter table public.favorites enable row level security;
alter table public.addresses enable row level security;
alter table public.notification_preferences enable row level security;

grant select, insert, update on public.profiles to authenticated;
grant select on public.seller_profiles to anon, authenticated;
grant insert, update, delete on public.seller_profiles to authenticated;
grant select on public.categories to anon, authenticated;
grant select, insert, update, delete on public.listings to authenticated;
grant select on public.listings to anon;
grant select, insert, update, delete on public.listing_images to authenticated;
grant select on public.listing_images to anon;
grant select, insert, delete on public.favorites to authenticated;
grant select, insert, update, delete on public.addresses to authenticated;
grant select, insert, update on public.notification_preferences to authenticated;
grant select on storage.objects to anon, authenticated;
grant insert, update, delete on storage.objects to authenticated;

create policy "firebase thrifted issuer is required for private tables"
  on public.profiles as restrictive
  to authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);

create policy "firebase thrifted issuer is required for seller profiles"
  on public.seller_profiles as restrictive
  to authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);

create policy "firebase thrifted issuer is required for listings"
  on public.listings as restrictive
  to authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);

create policy "firebase thrifted issuer is required for listing images"
  on public.listing_images as restrictive
  to authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);

create policy "firebase thrifted issuer is required for favorites"
  on public.favorites as restrictive
  to authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);

create policy "firebase thrifted issuer is required for addresses"
  on public.addresses as restrictive
  to authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);

create policy "firebase thrifted issuer is required for notification preferences"
  on public.notification_preferences as restrictive
  to authenticated
  using ((select public.is_thrifted_firebase_jwt()) is true);

create policy "users read own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.jwt()->>'sub'));
create policy "users create own profile"
  on public.profiles for insert to authenticated
  with check (id = (select auth.jwt()->>'sub'));
create policy "users update own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.jwt()->>'sub'))
  with check (id = (select auth.jwt()->>'sub'));

create policy "seller profiles are public"
  on public.seller_profiles for select to anon, authenticated
  using (true);
create policy "users create own seller profile"
  on public.seller_profiles for insert to authenticated
  with check (user_id = (select auth.jwt()->>'sub'));
create policy "users update own seller profile"
  on public.seller_profiles for update to authenticated
  using (user_id = (select auth.jwt()->>'sub'))
  with check (user_id = (select auth.jwt()->>'sub'));
create policy "users remove own seller profile"
  on public.seller_profiles for delete to authenticated
  using (user_id = (select auth.jwt()->>'sub'));

create policy "active categories are public"
  on public.categories for select to anon, authenticated
  using (is_active);

create policy "published available listings are public"
  on public.listings for select to anon, authenticated
  using (status = 'published' and stock > 0);
create policy "sellers read own listings"
  on public.listings for select to authenticated
  using (seller_id = (select auth.jwt()->>'sub'));
create policy "sellers create own listings"
  on public.listings for insert to authenticated
  with check (seller_id = (select auth.jwt()->>'sub'));
create policy "sellers update own listings"
  on public.listings for update to authenticated
  using (seller_id = (select auth.jwt()->>'sub'))
  with check (seller_id = (select auth.jwt()->>'sub'));
create policy "sellers remove own listings"
  on public.listings for delete to authenticated
  using (seller_id = (select auth.jwt()->>'sub'));

create policy "published listing images or own images are readable"
  on public.listing_images for select to anon, authenticated
  using (
    exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and (
          (listing.status = 'published' and listing.stock > 0)
          or listing.seller_id = (select auth.jwt()->>'sub')
        )
    )
  );
create policy "sellers add images to own listings"
  on public.listing_images for insert to authenticated
  with check (
    exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );
create policy "sellers update images on own listings"
  on public.listing_images for update to authenticated
  using (
    exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  )
  with check (
    exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );
create policy "sellers remove images from own listings"
  on public.listing_images for delete to authenticated
  using (
    exists (
      select 1
      from public.listings as listing
      where listing.id = listing_id
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );

create policy "users manage own favorites"
  on public.favorites for all to authenticated
  using (user_id = (select auth.jwt()->>'sub'))
  with check (user_id = (select auth.jwt()->>'sub'));

create policy "users manage own addresses"
  on public.addresses for all to authenticated
  using (user_id = (select auth.jwt()->>'sub'))
  with check (user_id = (select auth.jwt()->>'sub'));

create policy "users manage own notification preferences"
  on public.notification_preferences for all to authenticated
  using (user_id = (select auth.jwt()->>'sub'))
  with check (user_id = (select auth.jwt()->>'sub'));

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'product-images',
  'product-images',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
);

create policy "read own or published product image objects"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'product-images'
    and (
      (
        (storage.foldername(name))[1] = (select auth.jwt()->>'sub')
        and (select auth.jwt()->>'role') = 'authenticated'
      )
      or exists (
        select 1
        from public.listings as listing
        where listing.id::text = (storage.foldername(name))[2]
          and listing.seller_id = (storage.foldername(name))[1]
          and listing.status = 'published'
          and listing.stock > 0
      )
    )
  );

create policy "sellers upload to own listing image paths"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = (select auth.jwt()->>'sub')
    and (select auth.jwt()->>'role') = 'authenticated'
    and (select public.is_thrifted_firebase_jwt()) is true
    and exists (
      select 1
      from public.listings as listing
      where listing.id::text = (storage.foldername(name))[2]
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );

create policy "sellers update own listing image objects"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = (select auth.jwt()->>'sub')
    and (select auth.jwt()->>'role') = 'authenticated'
  )
  with check (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = (select auth.jwt()->>'sub')
    and (select auth.jwt()->>'role') = 'authenticated'
    and (select public.is_thrifted_firebase_jwt()) is true
  );

create policy "sellers delete own listing image objects"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = (select auth.jwt()->>'sub')
    and (select auth.jwt()->>'role') = 'authenticated'
    and (select public.is_thrifted_firebase_jwt()) is true
    and exists (
      select 1
      from public.listings as listing
      where listing.id::text = (storage.foldername(name))[2]
        and listing.seller_id = (select auth.jwt()->>'sub')
    )
  );
