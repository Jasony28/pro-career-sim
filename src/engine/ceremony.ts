import type { Career, Ceremony, CeremonyAward, CeremonyEntry, StarPlayer } from '../store/types';
import { getClub } from '../data/clubs';
import { getLeague, LEAGUES } from '../data/leagues';
import type { BallonDorEntry } from './awards';
import { leagueWeight, shoeCoef, starScore } from './awards';
import { getPositionInfo } from './progression';
import { Rng } from './random';
import { generatePersonName, leagueNationCode } from './squad';
import { clubLeagueId } from './world';

// ============================================================================
// Cérémonie annuelle : Ballon d'Or, Soulier d'Or, Golden Boy, Trophée Yachine,
// meilleur passeur, équipe type de l'année, club et entraîneur de l'année,
// champions des grands championnats et vainqueurs européens.
// ============================================================================

interface CeremonyContext {
  ranking: BallonDorEntry[];
  me: BallonDorEntry;
  myRank: number | null;
  champions: Set<string>;
  europeWinners: { ucl: string | null; uel: string | null };
  wonShoe: boolean;
  wonGoldenBoy: boolean;
}

interface Candidate {
  entry: CeremonyEntry;
  score: number;
  goals: number;
  assists: number;
  avg: number;
  age: number;
  shoe: number;
  group: string;
}

const TOP5 = ['FRA', 'ENG', 'ESP', 'ITA', 'GER'];

function fmtAvg(v: number): string {
  return v.toFixed(2).replace('.', ',');
}

function statLine(c: { goals: number; assists: number; avg: number; group: string }): string {
  if (c.group === 'GK') return `${c.avg > 0 ? `${fmtAvg(c.avg)} de moyenne` : 'Rempart de son équipe'}`;
  return `${c.goals} buts · ${c.assists} passes D${c.avg > 0 ? ` · ${fmtAvg(c.avg)}` : ''}`;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Nom (stable) de l'entraîneur d'un club non suivi en détail. */
function coachName(career: Career, clubId: string): string {
  if (clubId === career.clubId) return career.clubStaff.coach;
  const club = getClub(clubId);
  const p = generatePersonName(leagueNationCode(club), new Rng(hash(`${career.seed}-${clubId}-${career.clock.year}-coach`)));
  return `${p.firstName} ${p.lastName}`;
}

function candidates(career: Career, ctx: CeremonyContext): Candidate[] {
  const { champions, europeWinners } = ctx;
  const out: Candidate[] = career.world.stars
    .filter((s) => s.matches >= 10)
    .map((s: StarPlayer) => {
      const group = getPositionInfo(s.position).group;
      const avg = s.matches > 0 ? s.ratingSum / s.matches : 0;
      return {
        entry: { name: `${s.firstName} ${s.lastName}`, clubId: s.clubId, nationality: s.nationality, position: s.position, isPlayer: false, stat: '' },
        score: starScore(s, champions, europeWinners.ucl, europeWinners.uel),
        goals: s.goals,
        assists: s.assists,
        avg,
        age: s.age,
        shoe: s.goals * shoeCoef(getClub(s.clubId).leagueId),
        group,
      };
    });
  const st = career.seasonStats;
  if (st.appearances >= 8) {
    const group = getPositionInfo(career.player.position).group;
    out.push({
      entry: { name: ctx.me.name, clubId: career.clubId, nationality: ctx.me.nationality, position: career.player.position, isPlayer: true, stat: '' },
      score: ctx.me.score,
      goals: st.goals,
      assists: st.assists,
      avg: st.ratedMatches > 0 ? st.ratingSum / st.ratedMatches : 0,
      age: career.player.age,
      shoe: st.goals * shoeCoef(clubLeagueId(career, career.clubId)),
      group,
    });
  }
  for (const c of out) c.entry.stat = statLine(c);
  return out;
}

/** Lauréat imposé (joueur) ou meilleur candidat selon `key`, avec 3 autres nommés. */
function pickAward(list: Candidate[], key: (c: Candidate) => number, forcePlayer: boolean, playerAllowed: boolean): { winner: Candidate; nominees: Candidate[] } | null {
  const pool = list.filter((c) => playerAllowed || !c.entry.isPlayer).sort((a, b) => key(b) - key(a));
  if (pool.length === 0) return null;
  const me = list.find((c) => c.entry.isPlayer);
  const winner = forcePlayer && me ? me : pool[0]!;
  const nominees = pool.filter((c) => c !== winner).slice(0, 3);
  return { winner, nominees };
}

function award(id: string, title: string, subtitle: string, emoji: string, pick: { winner: Candidate; nominees: Candidate[] } | null, statOf?: (c: Candidate) => string): CeremonyAward | null {
  if (!pick) return null;
  const toEntry = (c: Candidate): CeremonyEntry => ({ ...c.entry, stat: statOf ? statOf(c) : c.entry.stat });
  return { id, title, subtitle, emoji, winner: toEntry(pick.winner), nominees: [pick.winner, ...pick.nominees].map(toEntry) };
}

/** Construit la cérémonie de la saison ; renvoie aussi les prix supplémentaires remportés par le joueur. */
export function buildCeremony(career: Career, rng: Rng, ctx: CeremonyContext): { ceremony: Ceremony; extraAwards: string[] } {
  const year = career.clock.year;
  const world = career.world;
  const list = candidates(career, ctx);
  const me = list.find((c) => c.entry.isPlayer);
  const extraAwards: string[] = [];
  const awards: CeremonyAward[] = [];

  // Soulier d'Or : plus de buts pondérés (coefficient championnat).
  const shoe = award('shoe', "Soulier d'Or", 'Meilleur buteur européen (buts × coefficient du championnat)', '👟', pickAward(list, (c) => c.shoe, ctx.wonShoe, ctx.wonShoe), (c) => `${c.goals} buts · ${c.shoe.toFixed(0)} pts`);
  if (shoe) awards.push(shoe);

  // Meilleur passeur.
  const outfield = list.filter((c) => c.group !== 'GK');
  const passer = pickAward(outfield, (c) => c.assists + c.avg * 0.01, false, true);
  if (passer?.winner.entry.isPlayer && passer.winner.assists >= 10) extraAwards.push('Meilleur passeur de l\'année');
  const passerAward = award('assist', 'Meilleur passeur', 'Le roi des passes décisives', '🎯', passer?.winner.entry.isPlayer && passer.winner.assists < 10 ? pickAward(outfield, (c) => c.assists, false, false) : passer, (c) => `${c.assists} passes D`);
  if (passerAward) awards.push(passerAward);

  // Trophée Yachine : meilleur gardien.
  const keepers = list.filter((c) => c.group === 'GK');
  const yachine = pickAward(keepers, (c) => c.score, false, true);
  if (yachine?.winner.entry.isPlayer) extraAwards.push('Trophée Yachine');
  const yAward = award('yachine', 'Trophée Yachine', 'Meilleur gardien de la saison', '🧤', yachine);
  if (yAward) awards.push(yAward);

  // Golden Boy : meilleur joueur de 21 ans ou moins.
  const young = list.filter((c) => c.age <= 21);
  const golden = award('golden', 'Golden Boy', 'Meilleur jeune joueur (21 ans ou moins)', '🌟', pickAward(young, (c) => c.score, ctx.wonGoldenBoy, ctx.wonGoldenBoy), (c) => `${c.age} ans · ${statLine(c)}`);
  if (golden) awards.push(golden);

  // Équipe type de l'année : 1 gardien, 4 défenseurs, 3 milieux, 3 attaquants.
  const slots: Array<[string, number]> = [['GK', 1], ['DEF', 4], ['MIL', 3], ['ATT', 3]];
  const teamOfYear: CeremonyEntry[] = [];
  for (const [group, n] of slots) {
    const best = list.filter((c) => c.group === group).sort((a, b) => b.score - a.score).slice(0, n);
    teamOfYear.push(...best.map((c) => c.entry));
  }
  if (me && teamOfYear.some((e) => e.isPlayer)) extraAwards.push("Équipe type de l'année");

  // Champions : les grands championnats + celui du joueur.
  const myLeague = clubLeagueId(career, career.clubId);
  const leagues = LEAGUES.filter((l) => (l.tier === 1 && TOP5.includes(l.countryCode)) || l.id === myLeague);
  const champions = leagues
    .map((l) => ({ leagueId: l.id, clubId: world.standings[l.id]?.[0]?.clubId ?? '' }))
    .filter((c) => c.clubId);

  // Club de l'année : titres européens + titre national pondéré + régularité.
  const contenders = new Set<string>([...champions.map((c) => c.clubId), ...[ctx.europeWinners.ucl, ctx.europeWinners.uel].filter((x): x is string => !!x)]);
  let clubOfYear: Ceremony['clubOfYear'] = null;
  let bestClubScore = -Infinity;
  for (const clubId of contenders) {
    const leagueId = clubLeagueId(career, clubId);
    const row = world.standings[leagueId]?.find((r) => r.clubId === clubId);
    const isChamp = world.standings[leagueId]?.[0]?.clubId === clubId;
    const ppg = row && row.played > 0 ? row.points / row.played : 0;
    const score = (ctx.europeWinners.ucl === clubId ? 40 : 0) + (ctx.europeWinners.uel === clubId ? 15 : 0) + (isChamp ? 22 * leagueWeight(leagueId) : 0) + ppg * 6 + rng.float(0, 1);
    if (score > bestClubScore) {
      bestClubScore = score;
      const parts = [ctx.europeWinners.ucl === clubId ? 'vainqueur de la Ligue des champions' : '', ctx.europeWinners.uel === clubId ? 'vainqueur de la Ligue Europa' : '', isChamp ? `champion de ${getLeague(leagueId).name}` : ''].filter(Boolean);
      clubOfYear = { clubId, reason: parts.length > 0 ? parts.join(' et ') : 'saison exceptionnelle' };
    }
  }
  const coachOfYear = clubOfYear ? { name: coachName(career, clubOfYear.clubId), clubId: clubOfYear.clubId } : null;
  if (clubOfYear?.clubId === career.clubId) extraAwards.push("Club de l'année");

  // Ballon d'Or : top 10 (+ le joueur s'il est classé plus loin).
  const toEntry = (e: BallonDorEntry): CeremonyEntry => {
    const group = e.position ? getPositionInfo(e.position).group : 'ATT';
    return { name: e.name, clubId: e.clubId, nationality: e.nationality, position: e.position, isPlayer: e.isPlayer, stat: statLine({ goals: e.goals ?? 0, assists: e.assists ?? 0, avg: e.avg ?? 0, group }) };
  };
  const ballonDor = ctx.ranking.filter((e) => e.score > 0).slice(0, 10).map(toEntry);

  return {
    ceremony: {
      season: year,
      ballonDor,
      myRank: ctx.myRank,
      awards,
      teamOfYear,
      clubOfYear,
      coachOfYear,
      champions,
      ucl: ctx.europeWinners.ucl,
      uel: ctx.europeWinners.uel,
    },
    extraAwards: extraAwards.filter((a) => a !== "Club de l'année"),
  };
}
