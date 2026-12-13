-- Pro Career Sim : ligues entre amis (monde partagé, semaines synchronisées).
-- À exécuter une seule fois dans Supabase → SQL Editor → New query → Run.

create table if not exists public.league_rooms (
  id          uuid        primary key default gen_random_uuid(),
  code        text        not null unique,
  name        text        not null,
  world_seed  bigint      not null,
  start_week  int         not null,
  host        uuid        not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table if not exists public.league_members (
  league_id   uuid        not null references public.league_rooms (id) on delete cascade,
  user_id     uuid        not null references auth.users (id) on delete cascade,
  name        text        not null,
  player_name text        not null default '',
  club_id     text,
  ready_week  int         not null default 0,
  gen         int         not null default 0,
  stats       jsonb,
  updated_at  timestamptz not null default now(),
  primary key (league_id, user_id)
);

create table if not exists public.league_reports (
  league_id  uuid  not null references public.league_rooms (id) on delete cascade,
  user_id    uuid  not null references auth.users (id) on delete cascade,
  week       int   not null,
  matches    jsonb not null default '[]',
  primary key (league_id, user_id, week)
);

alter table public.league_rooms   enable row level security;
alter table public.league_members enable row level security;
alter table public.league_reports enable row level security;

-- Membre d'une ligue ? (security definer : évite la récursion des règles)
create or replace function public.is_league_member(lid uuid) returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.league_members where league_id = lid and user_id = auth.uid());
$$;

drop policy if exists "rooms: membres" on public.league_rooms;
drop policy if exists "members: lecture" on public.league_members;
drop policy if exists "members: modif perso" on public.league_members;
drop policy if exists "members: départ" on public.league_members;
drop policy if exists "reports: lecture" on public.league_reports;
drop policy if exists "reports: ajout perso" on public.league_reports;
drop policy if exists "reports: modif perso" on public.league_reports;

create policy "rooms: membres" on public.league_rooms for select using (public.is_league_member(id));
create policy "members: lecture" on public.league_members for select using (public.is_league_member(league_id));
create policy "members: modif perso" on public.league_members for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "members: départ" on public.league_members for delete using (
  auth.uid() = user_id or exists (select 1 from public.league_rooms r where r.id = league_id and r.host = auth.uid())
);
create policy "reports: lecture" on public.league_reports for select using (public.is_league_member(league_id));
create policy "reports: ajout perso" on public.league_reports for insert with check (auth.uid() = user_id and public.is_league_member(league_id));
create policy "reports: modif perso" on public.league_reports for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Création d'une ligue : code à 6 caractères, le créateur en est le premier membre.
create or replace function public.create_league(p_name text, p_pseudo text, p_world_seed bigint, p_start_week int)
returns public.league_rooms language plpgsql security definer set search_path = public as $$
declare
  r public.league_rooms;
  c text;
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if auth.uid() is null then raise exception 'Connecte-toi à ton compte.'; end if;
  loop
    c := '';
    for i in 1..6 loop c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
    exit when not exists (select 1 from public.league_rooms where code = c);
  end loop;
  insert into public.league_rooms (code, name, world_seed, start_week, host)
    values (c, left(trim(p_name), 40), p_world_seed, p_start_week, auth.uid()) returning * into r;
  insert into public.league_members (league_id, user_id, name) values (r.id, auth.uid(), left(trim(p_pseudo), 24));
  return r;
end $$;

-- Rejoindre avec un code (avant que la ligue ait commencé, 8 joueurs maximum).
create or replace function public.join_league(p_code text, p_pseudo text)
returns public.league_rooms language plpgsql security definer set search_path = public as $$
declare
  r public.league_rooms;
begin
  if auth.uid() is null then raise exception 'Connecte-toi à ton compte.'; end if;
  select * into r from public.league_rooms where code = upper(trim(p_code));
  if not found then raise exception 'Code inconnu.'; end if;
  if exists (select 1 from public.league_members where league_id = r.id and user_id = auth.uid()) then return r; end if;
  if (select count(*) from public.league_members where league_id = r.id) >= 8 then raise exception 'Ligue complète (8 joueurs).'; end if;
  if exists (select 1 from public.league_members where league_id = r.id and ready_week > r.start_week) then
    raise exception 'Cette ligue a déjà commencé.';
  end if;
  insert into public.league_members (league_id, user_id, name) values (r.id, auth.uid(), left(trim(p_pseudo), 24));
  return r;
end $$;

grant execute on function public.create_league(text, text, bigint, int) to authenticated;
grant execute on function public.join_league(text, text) to authenticated;
grant execute on function public.is_league_member(uuid) to authenticated;

-- Temps réel : chacun est prévenu dès qu'un ami clique « Suivant ».
do $$ begin
  alter publication supabase_realtime add table public.league_members;
exception when duplicate_object then null; when undefined_object then null;
end $$;
