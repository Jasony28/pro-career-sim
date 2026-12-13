-- Pro Career Sim : table des sauvegardes synchronisées.
-- À exécuter une seule fois dans Supabase → SQL Editor → New query → Run.

create table if not exists public.saves (
  user_id   uuid        not null references auth.users (id) on delete cascade,
  slot      smallint    not null check (slot between 1 and 3),
  data      text,
  saved_at  timestamptz not null,
  deleted   boolean     not null default false,
  primary key (user_id, slot)
);

-- Sécurité : chaque joueur ne voit et ne modifie que ses propres sauvegardes.
alter table public.saves enable row level security;

drop policy if exists "saves: lecture perso" on public.saves;
drop policy if exists "saves: ajout perso" on public.saves;
drop policy if exists "saves: modif perso" on public.saves;
drop policy if exists "saves: suppression perso" on public.saves;

create policy "saves: lecture perso" on public.saves for select using (auth.uid() = user_id);
create policy "saves: ajout perso" on public.saves for insert with check (auth.uid() = user_id);
create policy "saves: modif perso" on public.saves for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "saves: suppression perso" on public.saves for delete using (auth.uid() = user_id);
