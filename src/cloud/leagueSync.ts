import type { Career, LeagueLink, LeagueMatchReport, LeagueMember } from '../store/types';
import { currentWeekIndex, memberSnapshot, newLeagueLink } from '../engine/league';
import { randomSeed } from '../engine/random';
import { START_YEAR } from '../engine/time';
import { getClient, userId } from './cloudSync';

// ============================================================================
// Ligue entre amis : échanges avec Supabase (cf. supabase/league.sql).
// ============================================================================

interface RoomRow {
  id: string;
  code: string;
  name: string;
  world_seed: number;
  start_week: number;
}

interface MemberRow {
  user_id: string;
  name: string;
  player_name: string;
  club_id: string | null;
  ready_week: number;
  gen: number;
  stats: LeagueMember['stats'] | null;
}

function message(err: unknown): string {
  const raw = err instanceof Error ? err.message : typeof err === 'object' && err && 'message' in err ? String((err as { message: unknown }).message) : String(err);
  if (/fetch|network/i.test(raw)) return 'Pas de connexion internet.';
  if (/create_league|join_league|league_rooms|league_members|schema cache|does not exist/i.test(raw)) return 'Les ligues ne sont pas encore activées sur le serveur.';
  return raw;
}

async function session(): Promise<{ sb: NonNullable<Awaited<ReturnType<typeof getClient>>>; uid: string }> {
  const sb = await getClient();
  const uid = await userId();
  if (!sb || !uid) throw new Error('Connecte-toi d\'abord à ton compte (menu principal → Compte).');
  return { sb, uid };
}

const toMember = (r: MemberRow): LeagueMember => ({
  userId: r.user_id,
  name: r.name,
  playerName: r.player_name,
  clubId: r.club_id,
  readyWeek: r.ready_week,
  gen: r.gen,
  stats: r.stats ?? undefined,
});

export async function fetchMembers(leagueId: string): Promise<LeagueMember[]> {
  const { sb } = await session();
  const { data, error } = await sb.from('league_members').select('user_id,name,player_name,club_id,ready_week,gen,stats').eq('league_id', leagueId);
  if (error) throw new Error(message(error));
  return (data as MemberRow[]).map(toMember).sort((a, b) => a.name.localeCompare(b.name));
}

async function linkFromRoom(room: RoomRow, uid: string): Promise<LeagueLink> {
  const members = await fetchMembers(room.id);
  return newLeagueLink({ id: room.id, code: room.code, name: room.name, worldSeed: Number(room.world_seed) >>> 0, userId: uid, members });
}

export async function createLeague(name: string, pseudo: string): Promise<LeagueLink> {
  try {
    const { sb, uid } = await session();
    const { data, error } = await sb.rpc('create_league', { p_name: name, p_pseudo: pseudo, p_world_seed: randomSeed(), p_start_week: START_YEAR * 100 + 1 });
    if (error) throw error;
    return await linkFromRoom(data as RoomRow, uid);
  } catch (err) {
    throw new Error(message(err));
  }
}

export async function joinLeague(code: string, pseudo: string): Promise<LeagueLink> {
  try {
    const { sb, uid } = await session();
    const { data, error } = await sb.rpc('join_league', { p_code: code, p_pseudo: pseudo });
    if (error) throw error;
    return await linkFromRoom(data as RoomRow, uid);
  } catch (err) {
    throw new Error(message(err));
  }
}

/** Envoie mes matchs en attente et ma fiche (club, GEN, stats). `ready` : je clique « Suivant ». */
export async function pushMember(career: Career, ready: boolean): Promise<void> {
  const lg = career.league;
  if (!lg) return;
  const { sb, uid } = await session();
  const rows = Object.entries(lg.outbox).map(([week, matches]) => ({ league_id: lg.id, user_id: uid, week: Number(week), matches }));
  if (rows.length > 0) {
    const { error } = await sb.from('league_reports').upsert(rows);
    if (error) throw new Error(message(error));
  }
  const snap = memberSnapshot(career);
  const patch: Record<string, unknown> = { player_name: snap.playerName, club_id: snap.clubId, gen: snap.gen, stats: snap.stats, updated_at: new Date().toISOString() };
  if (ready) patch.ready_week = currentWeekIndex(career);
  const { error } = await sb.from('league_members').update(patch).eq('league_id', lg.id).eq('user_id', uid);
  if (error) throw new Error(message(error));
}

/** Matchs des amis joués après `after` et jusqu'à `through` (inclus). */
export async function fetchReports(leagueId: string, after: number, through: number): Promise<Record<string, Record<string, LeagueMatchReport[]>>> {
  const { sb, uid } = await session();
  const { data, error } = await sb.from('league_reports').select('user_id,week,matches').eq('league_id', leagueId).gt('week', after).lte('week', through).neq('user_id', uid);
  if (error) throw new Error(message(error));
  const out: Record<string, Record<string, LeagueMatchReport[]>> = {};
  for (const r of data as Array<{ user_id: string; week: number; matches: LeagueMatchReport[] }>) {
    (out[r.user_id] ??= {})[String(r.week)] = r.matches ?? [];
  }
  return out;
}

export async function leaveLeague(leagueId: string): Promise<void> {
  const { sb, uid } = await session();
  await sb.from('league_members').delete().eq('league_id', leagueId).eq('user_id', uid);
}

/** Prévient dès qu'un membre change (temps réel). Renvoie la fonction de désabonnement. */
let channelCount = 0;

export async function watchMembers(leagueId: string, onChange: () => void): Promise<() => void> {
  const sb = await getClient();
  if (!sb) return () => {};
  try {
    // Un canal par abonnement (la carte et l'attente peuvent écouter en même temps).
    const channel = sb
      .channel(`league-${leagueId}-${++channelCount}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'league_members', filter: `league_id=eq.${leagueId}` }, () => onChange())
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  } catch {
    // Sans temps réel, l'attente vérifie toutes les 5 secondes.
    return () => {};
  }
}
