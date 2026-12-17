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

-- Espace administrateur (voir l'appli : Compte > Administration). Désigner un admin :
--   insert into public.admins (user_id) select id from auth.users where email = 'ton@email';
create table if not exists public.admins (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.admins enable row level security;
create or replace function public.is_admin() returns boolean language sql security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
create or replace function public.admin_overview() returns json language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then return json_build_object('is_admin', false); end if;
  return json_build_object('is_admin', true,
    'max_users', (select value::int from public.app_settings where key = 'max_users'),
    'users', coalesce((select json_agg(json_build_object('email', email, 'created_at', created_at, 'last_sign_in_at', last_sign_in_at) order by created_at) from auth.users), '[]'::json));
end $$;
create or replace function public.admin_set_max_users(n int) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Reserve a l''administrateur'; end if;
  if n is null or n < 1 or n > 1000 then raise exception 'Nombre invalide'; end if;
  insert into public.app_settings (key, value) values ('max_users', n::text) on conflict (key) do update set value = excluded.value;
end $$;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.admin_overview() from public, anon;
revoke all on function public.admin_set_max_users(int) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_set_max_users(int) to authenticated;

-- Photos : bucket privé « photos », un dossier par compte (<user_id>/<photo>.jpg), accès réservé à son propriétaire
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false;
create policy "photos: lire les siennes" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: ajouter les siennes" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: modifier les siennes" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: supprimer les siennes" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Strava : jetons de connexion (lus/écrits UNIQUEMENT par la fonction « strava », jamais par le navigateur)
create table if not exists public.strava_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  athlete_id bigint,
  athlete_name text,
  access_token text not null,
  refresh_token text not null,
  expires_at bigint not null,
  scope text,
  updated_at timestamptz not null default now()
);
alter table public.strava_tokens enable row level security;  -- aucune règle = personne côté navigateur
revoke all on public.strava_tokens from anon, authenticated;
