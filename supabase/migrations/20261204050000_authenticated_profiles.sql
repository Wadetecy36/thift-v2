begin;

alter table public.profiles
  add column email text,
  add column avatar_url text check (
    avatar_url is null
    or (
      char_length(avatar_url) <= 2048
      and avatar_url ~ '^https://'
    )
  );

drop policy "users create own profile" on public.profiles;
create policy "users create own profile"
  on public.profiles for insert to anon, authenticated
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and id = (select auth.jwt()->>'sub')
    and (email is null or email = (select auth.jwt()->>'email'))
  );

drop policy "users update own profile" on public.profiles;
create policy "users update own profile"
  on public.profiles for update to anon, authenticated
  using (
    (select public.is_thrifted_firebase_jwt()) is true
    and id = (select auth.jwt()->>'sub')
  )
  with check (
    (select public.is_thrifted_firebase_jwt()) is true
    and id = (select auth.jwt()->>'sub')
    and (email is null or email = (select auth.jwt()->>'email'))
  );

revoke insert, update on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant insert (id, full_name, email, avatar_url)
  on public.profiles to anon, authenticated;
grant update (full_name, phone, default_location, email, avatar_url)
  on public.profiles to anon, authenticated;

commit;
