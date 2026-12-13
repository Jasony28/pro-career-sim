import type { Career, DeferredMatch, LeagueLink, LeagueMatchReport, LeagueMember, StarPlayer, StandingRow } from '../store/types';
import { getClub } from '../data/clubs';
import { computeGen } from './progression';
import { Rng } from './random';

// ============================================================================
// Ligue entre amis : plusieurs carrières dans le même monde.
//
// Principe : chaque appareil simule le même monde grâce à une graine commune et
// à un hasard propre à chaque rencontre (même match = même score partout).
// Les matchs des clubs tenus par des amis sont mis de côté, puis intégrés avec
// leur vrai résultat quand tout le monde a cliqué « Suivant ».
// ============================================================================

export function weekIndex(year: number, week: number): number {
  return year * 100 + week;
}

export function currentWeekIndex(career: Career): number {
  return weekIndex(career.clock.year, career.clock.week);
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Graine du monde : commune en ligue, propre à la carrière sinon. */
export function worldSeedOf(career: Career): number {
  return career.league?.worldSeed ?? career.seed;
}

/** Hasard partagé, identique sur tous les appareils de la ligue. */
export function sharedRng(career: Career, ...parts: Array<string | number>): Rng {
  return new Rng(hash(`${worldSeedOf(career)}:${parts.join(':')}`));
}

/** Hasard d'une rencontre de championnat. */
export function matchRng(career: Career, week: number, home: string, away: string): Rng {
  return sharedRng(career, 'match', career.clock.year, week, home, away);
}

/** Hasard des statistiques individuelles d'une rencontre (séparé du score). */
export function creditRng(career: Career, year: number, week: number, home: string, away: string): Rng {
  return sharedRng(career, 'credit', year, week, home, away);
}

/** Les amis (sans moi). */
export function otherMembers(career: Career): LeagueMember[] {
  const lg = career.league;
  return lg ? lg.members.filter((m) => m.userId !== lg.userId) : [];
}

/** Clubs tenus par les amis. */
export function friendClubs(career: Career): Set<string> {
  return new Set(otherMembers(career).map((m) => m.clubId).filter((c): c is string => !!c));
}

export function newLeagueLink(params: { id: string; code: string; name: string; worldSeed: number; userId: string; members: LeagueMember[] }): LeagueLink {
  return { ...params, syncedThrough: 0, deferred: [], outbox: {} };
}

/** Enregistre mon match de championnat de la semaine (envoyé aux amis au prochain « Suivant »). */
export function recordOwnMatch(career: Career, week: number, report: LeagueMatchReport | null): void {
  const lg = career.league;
  if (!lg) return;
  const key = String(weekIndex(career.clock.year, week));
  const list = lg.outbox[key] ?? [];
  if (report) list.push(report);
  lg.outbox[key] = list;
}

export function deferMatch(career: Career, match: DeferredMatch): void {
  career.league?.deferred.push({ ...match, year: career.clock.year });
}

/** Ce que j'envoie pour signaler que je suis prêt : statistiques et club. */
export function memberSnapshot(career: Career): Pick<LeagueMember, 'playerName' | 'clubId' | 'gen' | 'stats'> {
  const p = career.player;
  const s = career.seasonStats;
  return {
    playerName: `${p.firstName} ${p.lastName}`,
    clubId: career.retired ? null : career.clubId,
    gen: computeGen(p.attributes, p.position),
    stats: {
      goals: s.goals,
      assists: s.assists,
      matches: s.appearances,
      rating: s.ratedMatches > 0 ? Math.round((s.ratingSum / s.ratedMatches) * 100) / 100 : 0,
      position: p.position,
      age: p.age,
      nationality: p.nationality,
    },
  };
}

/** Les amis vus comme des stars du monde (Ballon d'Or commun). */
export function friendStars(career: Career): StarPlayer[] {
  return otherMembers(career)
    .filter((m) => m.clubId && m.stats)
    .map((m) => {
      const [firstName, ...rest] = m.playerName.split(' ');
      const st = m.stats!;
      return {
        id: `friend-${m.userId}`,
        firstName: firstName ?? m.playerName,
        lastName: `${rest.join(' ')} (${m.name})`.trim(),
        nationality: st.nationality,
        age: st.age,
        position: st.position,
        clubId: m.clubId!,
        gen: m.gen,
        goals: st.goals,
        assists: st.assists,
        matches: st.matches,
        ratingSum: st.rating * st.matches,
      };
    });
}

// ---------------------------------------------------------------------------
// Intégration des résultats des amis
// ---------------------------------------------------------------------------

export interface WorldHooks {
  applyResult(rows: StandingRow[], home: string, away: string, hg: number, ag: number): void;
  sortStandings(rows: StandingRow[]): StandingRow[];
  simulateScore(career: Career, home: string, away: string, rng: Rng): [number, number];
  /** Met à jour stars et joueurs clés pour un match (avec son hasard propre). */
  creditMatch(career: Career, home: string, away: string, hg: number, ag: number, mineHome: number, mineAway: number, rng: Rng): void;
}

export interface ReconcileOutcome {
  texts: string[];
}

/**
 * Intègre les rapports des amis pour toutes les semaines ≤ `through`.
 * `reports[userId][weekIndex]` = matchs joués par cet ami cette semaine-là.
 */
export function reconcileLeague(
  career: Career,
  reports: Record<string, Record<string, LeagueMatchReport[]>>,
  through: number,
  hooks: WorldHooks,
): ReconcileOutcome {
  const lg = career.league;
  const texts: string[] = [];
  if (!lg) return { texts };
  const yearNow = career.clock.year;
  const byWeek = new Map<number, LeagueMatchReport[]>();
  for (const perWeek of Object.values(reports)) {
    for (const [wk, list] of Object.entries(perWeek)) {
      const wi = Number(wk);
      if (wi <= lg.syncedThrough || wi > through) continue;
      const arr = byWeek.get(wi) ?? [];
      arr.push(...list);
      byWeek.set(wi, arr);
    }
  }
  const touched = new Set<string>();
  const find = (wi: number, home: string, away: string, clubId: string): LeagueMatchReport | undefined =>
    (byWeek.get(wi) ?? []).find((r) => r.home === home && r.away === away && r.clubId === clubId);

  // 1. Matchs mis de côté : on les joue avec les vrais résultats.
  const keep: DeferredMatch[] = [];
  for (const d of lg.deferred) {
    const wi = weekIndex(d.year ?? yearNow, d.week);
    if (wi > through) {
      keep.push(d);
      continue;
    }
    const rows = career.world.standings[d.leagueId];
    if (Math.floor(wi / 100) !== yearNow || !rows) continue;
    const year = d.year ?? yearNow;
    const ai = hooks.simulateScore(career, d.home, d.away, sharedRng(career, 'match', year, d.week, d.home, d.away));
    const reportOf = (clubId: string): { goals: number; mine: number; conceded: number } | undefined =>
      clubId === career.clubId && d.own ? d.own : find(wi, d.home, d.away, clubId);
    // Mes buts viennent de mon rapport ; face à l'ordinateur, ceux de l'adversaire aussi.
    const side = (clubId: string, otherId: string, isHome: boolean): { goals: number; mine: number } => {
      const r = reportOf(clubId);
      if (r) return { goals: r.goals, mine: r.mine };
      const o = reportOf(otherId);
      if (o) return { goals: o.conceded, mine: 0 };
      return { goals: isHome ? ai[0] : ai[1], mine: 0 };
    };
    const h = side(d.home, d.away, true);
    const a = side(d.away, d.home, false);
    hooks.applyResult(rows, d.home, d.away, h.goals, a.goals);
    hooks.creditMatch(career, d.home, d.away, h.goals, a.goals, h.mine, a.mine, creditRng(career, year, d.week, d.home, d.away));
    touched.add(d.leagueId);
    // Choc entre amis : mon score final dépend aussi des buts de mon ami.
    if (d.own) {
      const myHome = d.home === career.clubId;
      const theirs = myHome ? a.goals : h.goals;
      const fx = career.season.fixtures.find((f) => f.kind === 'league' && f.week === d.week && f.opponentId === (myHome ? d.away : d.home));
      if (fx?.result && theirs !== d.own.conceded) fx.result.goalsAgainst = theirs;
      const friend = otherMembers(career).find((m) => m.clubId === (myHome ? d.away : d.home));
      if (friend) texts.push(`Choc entre amis contre ${friend.name} : ${getClub(d.home).shortName} ${h.goals}-${a.goals} ${getClub(d.away).shortName}.`);
    }
  }
  lg.deferred = keep;

  for (const id of touched) {
    const rows = career.world.standings[id];
    if (rows) career.world.standings[id] = hooks.sortStandings(rows);
  }
  lg.syncedThrough = Math.max(lg.syncedThrough, through);
  return { texts };
}

