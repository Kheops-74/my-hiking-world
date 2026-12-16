-- À coller dans Supabase > SQL Editor > New query > Run
create table if not exists public.user_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.user_data enable row level security;
drop policy if exists "own row" on public.user_data;
create policy "own row" on public.user_data
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Limite du nombre de comptes (réglable : table app_settings, ligne max_users)
create table if not exists public.app_settings (key text primary key, value text not null);
alter table public.app_settings enable row level security;
insert into public.app_settings (key, value) values ('max_users', '3') on conflict (key) do nothing;
create or replace function public.check_signup_limit() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare mx int; n int;
begin
  select value::int into mx from public.app_settings where key = 'max_users';
  select count(*) into n from auth.users;
  if mx is not null and n >= mx then
    raise exception 'Les inscriptions sont fermees (limite de % comptes atteinte)', mx;
  end if;
  return new;
end $$;
drop trigger if exists signup_limit on auth.users;
create trigger signup_limit before insert on auth.users for each row execute function public.check_signup_limit();
