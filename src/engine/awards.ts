import { friendStars } from './league';
import type { Career, LegacyRecord, Position, ReportTone, StarPlayer } from '../store/types';
import { buildCeremony } from './ceremony';
import { getClub } from '../data/clubs';
import { getLeague, LEAGUES } from '../data/leagues';
import { getPositionInfo, computeGen } from './progression';
import { clamp, Rng } from './random';
import { clubLeagueId } from './world';
import { seasonLabel } from './time';

// ============================================================================
// Distinctions individuelles (Ballon d'Or, Soulier d'Or, Golden Boy, trophées
// de championnat) et calcul du « Bilan de Légende ».
// ============================================================================

export interface BallonDorEntry {
  name: string;
  clubId: string;
  nationality: string;
  score: number;
  isPlayer: boolean;
  position?: Position;
  goals?: number;
  assists?: number;
  avg?: number;
}

export interface AwardsOutcome {
  events: Array<{ text: string; tone: ReportTone }>;
  awards: string[];
  ballonDorRank: number | null;
  /** Classement du rival de génération (null si hors top 30 ou absent). */
  nemesisRank: number | null;
  ranking: BallonDorEntry[];
}

const LEAGUE_BY_NAME = new Map(LEAGUES.map((l) => [l.name, l]));
const TOP5 = ['FRA', 'ENG', 'ESP', 'ITA', 'GER'];

export function leagueWeight(leagueId: string): number {
  const l = getLeague(leagueId);
  if (l.exotic) return 0.55;
  if (l.tier >= 3) return 0.45;
  if (l.tier === 2) return 0.7;
  return TOP5.includes(l.countryCode) ? 1 : 0.85;
}

/** Coefficient « Soulier d'Or » : 2 pour les 5 grands championnats, 1,5 pour les autres D1, 1 sinon. */
export function shoeCoef(leagueId: string): number {
  const l = getLeague(leagueId);
  if (l.tier === 1 && TOP5.includes(l.countryCode)) return 2;
  if (l.tier === 1 && !l.exotic) return 1.5;
  return 1;
}

/** Le Ballon d'Or sourit aux attaquants : un défenseur ou un gardien doit faire une saison hors norme. */
function positionAura(group: string): number {
  return group === 'DEF' || group === 'GK' ? 0.85 : 1;
}

export function starScore(star: StarPlayer, champions: Set<string>, uclWinner: string | null, uelWinner: string | null): number {
  if (star.matches < 10) return 0;
  const avg = star.ratingSum / star.matches;
  const group = getPositionInfo(star.position).group;
  const contrib = group === 'DEF' || group === 'GK' ? (star.goals + star.assists) * 1.2 + star.matches * 0.35 : star.goals + star.assists * 0.6;
  let titles = 0;
  if (champions.has(star.clubId)) titles += 10;
  if (uclWinner === star.clubId) titles += 18;
  if (uelWinner === star.clubId) titles += 6;
  return (((avg - 6.5) * 22 + contrib) * Math.min(1, star.matches / 30) * leagueWeight(getClub(star.clubId).leagueId) + titles + star.gen * 0.35 + (star.gen - 70) * 0.8) * positionAura(group);
}

function playerScore(career: Career, champion: boolean): number {
  const s = career.seasonStats;
  if (s.appearances < 8) return 0;
  const avg = s.ratedMatches > 0 ? s.ratingSum / s.ratedMatches : 6;
  const group = getPositionInfo(career.player.position).group;
  // Même barème que les stars du monde simulé (+ un peu pour les clean sheets), sinon un défenseur rafle les Ballons d'Or.
  const contrib = group === 'DEF' || group === 'GK' ? s.cleanSheets * 0.3 + (s.goals + s.assists) * 1.2 + s.appearances * 0.35 : s.goals + s.assists * 0.6;
  const year = career.clock.year;
  let titles = 0;
  const leagueId = clubLeagueId(career, career.clubId);
  if (champion) titles += getLeague(leagueId).tier === 1 ? 10 : 2;
  const euro = career.flags[`europeWin_${year}`] ?? 0;
  titles += euro === 2 ? 18 : euro === 1 ? 6 : 0;
  const intl = career.flags[`intlWin_${year}`] ?? 0;
  titles += intl === 2 ? 18 : intl === 1 ? 10 : 0;
  if (career.trophies.some((t) => t.kind === 'cup' && t.season === year)) titles += 3;
  const gen = computeGen(career.player.attributes, career.player.position);
  return (
    (((avg - 6.5) * 22 + contrib) * Math.min(1, s.appearances / 30) * leagueWeight(leagueId) +
      titles +
      gen * 0.35 +
      career.player.gauges.reputation * 0.12 +
      career.national.goals * 0.05) *
    positionAura(group)
  );
}

/** Attribue les distinctions de fin de saison (à appeler avant la remise à zéro du monde). */
export function seasonAwards(career: Career, rng: Rng, europeWinners: { ucl: string | null; uel: string | null }): AwardsOutcome {
  const events: AwardsOutcome['events'] = [];
  const awards: string[] = [];
  const year = career.clock.year;
  const label = seasonLabel(year);
  const world = career.world;
  const champions = new Set<string>();
  for (const rows of Object.values(world.standings)) {
    const first = rows[0];
    if (first) champions.add(first.clubId);
  }
  const myLeagueId = clubLeagueId(career, career.clubId);
  const champion = world.standings[myLeagueId]?.[0]?.clubId === career.clubId;
  const name = `${career.player.firstName} ${career.player.lastName}`;
  const me: BallonDorEntry = {
    name,
    clubId: career.clubId,
    nationality: career.player.nationalTeam ?? career.player.nationality,
    score: playerScore(career, champion),
    isPlayer: true,
    position: career.player.position,
    goals: career.seasonStats.goals,
    assists: career.seasonStats.assists,
    avg: career.seasonStats.ratedMatches > 0 ? career.seasonStats.ratingSum / career.seasonStats.ratedMatches : undefined,
  };
  const field: BallonDorEntry[] = [...world.stars, ...friendStars(career)].map((s) => ({
    name: `${s.firstName} ${s.lastName}`,
    clubId: s.clubId,
    nationality: s.nationality,
    score: starScore(s, champions, europeWinners.ucl, europeWinners.uel) + rng.float(-3, 3),
    isPlayer: false,
    position: s.position,
    goals: s.goals,
    assists: s.assists,
    avg: s.matches > 0 ? s.ratingSum / s.matches : undefined,
  }));
  const nem = career.nemesis && !career.nemesis.retired ? career.nemesis : null;
  const nemEntry: BallonDorEntry | null = nem
    ? {
        name: `${nem.firstName} ${nem.lastName}`,
        clubId: nem.clubId,
        nationality: nem.nationality,
        score: starScore(
          { id: 'nemesis', firstName: nem.firstName, lastName: nem.lastName, nationality: nem.nationality, age: nem.age, position: nem.position, clubId: nem.clubId, gen: nem.gen, goals: nem.season.goals, assists: nem.season.assists, matches: nem.season.matches, ratingSum: nem.season.ratingSum },
          champions,
          europeWinners.ucl,
          europeWinners.uel,
        ) + rng.float(-3, 3),
        isPlayer: false,
        position: nem.position,
        goals: nem.season.goals,
        assists: nem.season.assists,
        avg: nem.season.matches > 0 ? nem.season.ratingSum / nem.season.matches : undefined,
      }
    : null;
  if (nemEntry) field.push(nemEntry);
  const ranking = [...field, me].sort((a, b) => b.score - a.score).slice(0, 30);
  const nemIdx = nemEntry ? ranking.indexOf(nemEntry) : -1;
  const nemesisRank = nemEntry && nemIdx >= 0 && nemEntry.score > 0 ? nemIdx + 1 : null;
  const rankIdx = ranking.findIndex((e) => e.isPlayer);
  const ballonDorRank = rankIdx >= 0 && rankIdx < 30 && me.score > 0 ? rankIdx + 1 : null;

  const addTrophy = (title: string): void => {
    career.trophies.push({ id: rng.id('tr'), name: title, season: year, clubId: career.clubId, kind: 'individual' });
    awards.push(title);
  };

  if (ballonDorRank === 1) {
    addTrophy('Ballon d\'Or');
    events.push({ text: `🏆 BALLON D'OR ${year + 1} ! Tu es élu meilleur joueur du monde.`, tone: 'good' });
    career.player.gauges.reputation = clamp(career.player.gauges.reputation + 8, 0, 100);
  } else if (ballonDorRank !== null && ballonDorRank <= 10) {
    awards.push(`Ballon d'Or : ${ballonDorRank}e`);
    events.push({ text: `Ballon d'Or ${year + 1} : tu termines ${ballonDorRank}e du classement !`, tone: 'good' });
    career.player.gauges.reputation = clamp(career.player.gauges.reputation + 3, 0, 100);
  }

  // Soulier d'Or
  const myShoe = career.seasonStats.goals * shoeCoef(myLeagueId);
  const bestStarShoe = Math.max(0, ...world.stars.map((s) => s.goals * shoeCoef(getClub(s.clubId).leagueId)));
  const wonShoe = myShoe > 0 && myShoe >= bestStarShoe && career.seasonStats.goals >= 20;
  if (wonShoe) {
    addTrophy('Soulier d\'Or');
    events.push({ text: `👟 Soulier d'Or : meilleur buteur européen avec ${career.seasonStats.goals} buts !`, tone: 'good' });
  }

  // Golden Boy (≤ 21 ans)
  let wonGoldenBoy = false;
  if (career.player.age <= 21) {
    const young = [...world.stars.filter((s) => s.age <= 21).map((s) => starScore(s, champions, europeWinners.ucl, europeWinners.uel)), 40];
    if (me.score > Math.max(...young)) {
      wonGoldenBoy = true;
      addTrophy('Golden Boy');
      events.push({ text: '🌟 Golden Boy : tu es sacré meilleur jeune joueur d\'Europe !', tone: 'good' });
    }
  }

  // Trophées de championnat
  const league = getLeague(myLeagueId);
  const s = career.seasonStats;
  const avg = s.ratedMatches > 0 ? s.ratingSum / s.ratedMatches : 0;
  const leagueStars = world.stars.filter((st) => world.membership[st.clubId] === myLeagueId);
  const topLeagueScorer = Math.max(rng.int(13, 21) * (league.tier === 1 ? 1 : 0.9), ...leagueStars.map((st) => st.goals));
  if (s.goals >= topLeagueScorer) {
    addTrophy(`Meilleur buteur — ${league.name}`);
    events.push({ text: `Meilleur buteur de ${league.name} (${s.goals} buts) !`, tone: 'good' });
  }
  const bestLeagueStar = Math.max(0, ...leagueStars.map((st) => (st.matches > 0 ? st.ratingSum / st.matches : 0)));
  if (s.appearances >= 20 && avg >= 7.15 && avg >= bestLeagueStar) {
    addTrophy(`Meilleur joueur — ${league.name}`);
    events.push({ text: `Élu meilleur joueur de ${league.name} ${label} !`, tone: 'good' });
  }

  world.lastBallonDor = ranking.slice(0, 10).map(({ name, clubId, nationality, score, isPlayer }) => ({ name, clubId, nationality, score, isPlayer }));

  // Cérémonie annuelle (prix, équipe type, clubs) : archivée et affichée au joueur.
  const ceremony = buildCeremony(career, rng, { ranking, me, myRank: ballonDorRank, champions, europeWinners, wonShoe, wonGoldenBoy });
  for (const a of ceremony.extraAwards) addTrophy(a);
  career.ceremonies = [...(career.ceremonies ?? []), ceremony.ceremony].slice(-25);
  career.pendingCeremony = year;
  return { events, awards, ballonDorRank, nemesisRank, ranking };
}

// ---------------------------------------------------------------------------
// Bilan de Légende
// ---------------------------------------------------------------------------

export interface CareerTotals {
  seasons: number;
  appearances: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  manOfTheMatch: number;
  peakGen: number;
  peakValue: number;
  clubs: string[];
  ballonsDor: number;
  bestBallonDorRank: number | null;
}

export function careerTotals(career: Career): CareerTotals {
  const h = career.history;
  const sum = (f: (r: (typeof h)[number]) => number): number => h.reduce((s, r) => s + f(r), 0);
  const clubs: string[] = [];
  for (const r of h) if (!clubs.includes(r.clubId)) clubs.push(r.clubId);
  if (!clubs.includes(career.clubId)) clubs.push(career.clubId);
  const ranks = h.map((r) => r.ballonDorRank ?? null).filter((r): r is number => r !== null);
  return {
    seasons: h.length,
    appearances: sum((r) => r.stats.appearances),
    goals: sum((r) => r.stats.goals),
    assists: sum((r) => r.stats.assists),
    cleanSheets: sum((r) => r.stats.cleanSheets),
    manOfTheMatch: sum((r) => r.stats.manOfTheMatch),
    peakGen: Math.max(computeGen(career.player.attributes, career.player.position), ...h.map((r) => Math.max(r.genStart, r.genEnd))),
    peakValue: Math.max(0, ...h.map((r) => r.marketValue)),
    clubs,
    ballonsDor: career.trophies.filter((t) => t.name === 'Ballon d\'Or').length,
    bestBallonDorRank: ranks.length > 0 ? Math.min(...ranks) : null,
  };
}

const TROPHY_POINTS: Record<string, number> = { league: 12, cup: 4, europe: 12, national: 25, individual: 3 };

export function legendScore(career: Career): number {
  const t = careerTotals(career);
  let score = t.goals * 0.3 + t.assists * 0.2 + t.appearances * 0.06 + t.cleanSheets * 0.2 + t.manOfTheMatch * 0.3;
  score += Math.max(0, t.peakGen - 65) * 4;
  score += career.national.caps * 0.3 + career.national.goals * 0.3;
  for (const tr of career.trophies) {
    let pts = TROPHY_POINTS[tr.kind] ?? 4;
    if (tr.kind === 'league') {
      const league = LEAGUE_BY_NAME.get(tr.name);
      if (league && (league.exotic || league.tier >= 2)) pts = 4;
    }
    if (tr.name === 'Ligue des Champions') pts = 30;
    if (tr.name.startsWith('Coupe du Monde')) pts = 40;
    if (tr.name === 'Ballon d\'Or') pts = 80;
    if (tr.name === 'Soulier d\'Or') pts = 25;
    if (tr.name === 'Golden Boy') pts = 15;
    score += pts;
  }
  for (const r of career.history) if (r.ballonDorRank && r.ballonDorRank <= 10) score += (11 - r.ballonDorRank) * 3;
  return Math.round(score);
}

export function legendTitle(score: number, majorHonour = true): string {
  if (score >= 750 && majorHonour) return 'Légende immortelle';
  if (score >= 750) return 'Icône mondiale';
  if (score >= 520) return 'Icône mondiale';
  if (score >= 340) return 'Grand joueur de sa génération';
  if (score >= 190) return 'Joueur respecté';
  if (score >= 90) return 'Bon professionnel';
  return 'Carrière discrète';
}

/** Ballon d'Or ou Coupe du Monde : condition pour le statut de légende immortelle. */
export function hasMajorHonour(career: Career): boolean {
  return career.trophies.some((t) => t.name === 'Ballon d\'Or' || t.name.startsWith('Coupe du Monde'));
}

/** Met fin à la carrière : calcule le bilan et l'archive dans l'héritage familial. */
export function retireCareer(career: Career): LegacyRecord {
  const t = careerTotals(career);
  const score = legendScore(career);
  const record: LegacyRecord = {
    name: `${career.player.firstName} ${career.player.lastName}`,
    generation: career.generation,
    position: career.player.position,
    nationality: career.player.nationalTeam ?? career.player.nationality,
    retiredAge: career.player.age,
    seasons: t.seasons,
    goals: t.goals,
    assists: t.assists,
    appearances: t.appearances,
    trophies: career.trophies.length,
    ballonsDor: t.ballonsDor,
    peakGen: t.peakGen,
    legendScore: score,
    title: legendTitle(score, hasMajorHonour(career)),
  };
  career.legacy = [...career.legacy, record];
  career.retired = true;
  career.pendingEvents = [];
  career.offers = [];
  return record;
}

/** Bonus transmis à l'héritier (Mode Héritage). */
export function heritageBonus(score: number): { potential: number; reputation: number; savingsShare: number } {
  return {
    potential: clamp(Math.round(score / 120), 0, 6),
    reputation: clamp(Math.round(score / 30), 0, 20),
    savingsShare: 0.1,
  };
}
