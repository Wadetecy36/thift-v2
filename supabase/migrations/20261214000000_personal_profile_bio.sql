begin;

alter table public.profiles
  add column bio text check (bio is null or char_length(bio) <= 1000);

grant update (bio) on public.profiles to anon, authenticated;

commit;
