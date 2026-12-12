import type { Career, Position, ReportTone, StandingRow, StarPlayer, WorldState } from '../store/types';
import { customStars } from './editor';
import { CLUBS, getClub } from '../data/clubs';
import { getLeague, LEAGUES } from '../data/leagues';
import { NATIONS } from '../data/nations';
import { allocateLeagueSlots, roundRobin } from './calendar';
import { pushMessage } from './inbox';
import { poisson } from './quickMatch';
import { clamp, Rng } from './random';
import { generatePersonName } from './squad';

// ---------------------------------------------------------------------------
// Création du monde
// ---------------------------------------------------------------------------

function emptyRow(clubId: string): StandingRow {
  return { clubId, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0, form: '' };
}

export function sortStandings(rows: StandingRow[]): StandingRow[] {
  return [...rows].sort(
    (a, b) =>
      b.points - a.points ||
      b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) ||
      b.goalsFor - a.goalsFor ||
      a.clubId.localeCompare(b.clubId),
  );
}

const STAR_POSITIONS: Position[] = ['BU', 'BU', 'BU', 'AG', 'AD', 'AG', 'AD', 'MOC', 'MOC', 'MC', 'MC', 'MDC', 'DC', 'DC', 'DG', 'DD', 'G', 'G'];

function createStar(rng: Rng, clubId: string, genMin: number, genMax: number, ageMin = 19, ageMax = 32): StarPlayer {
  const nation = rng.pick(NATIONS);
  const { firstName, lastName } = generatePersonName(nation.code, rng);
  return {
    id: rng.id('star'),
    firstName,
    lastName,
    nationality: nation.code,
    age: rng.int(ageMin, ageMax),
    position: rng.pick(STAR_POSITIONS),
    clubId,
    gen: rng.int(genMin, genMax),
    goals: 0,
    assists: 0,
    matches: 0,
    ratingSum: 0,
  };
}

/** 40 stars mondiales réparties dans les clubs les plus prestigieux. */
export function createStars(rng: Rng): StarPlayer[] {
  const elite = CLUBS.filter((c) => c.prestige >= 72 && !getLeague(c.leagueId).exotic).sort((a, b) => b.prestige - a.prestige);
  const stars: StarPlayer[] = [];
  for (let i = 0; i < 40; i++) {
    const club = elite[i % elite.length];
    if (!club) break;
    const top = club.prestige >= 88;
    stars.push(createStar(rng, club.id, top ? 85 : 81, top ? 93 : 88));
  }
  // Joueurs personnalisés de l'éditeur (pack actif)
  return [...stars, ...customStars()];
}

function initialEurope(membership: Record<string, string>): { ucl: string[]; uel: string[] } {
  const ucl: string[] = [];
  const uel: string[] = [];
  for (const league of LEAGUES) {
    if (league.europeanSpots.ucl + league.europeanSpots.uel === 0) continue;
    const clubs = CLUBS.filter((c) => membership[c.id] === league.id).sort((a, b) => b.prestige - a.prestige);
    clubs.slice(0, league.europeanSpots.ucl).forEach((c) => ucl.push(c.id));
    clubs.slice(league.europeanSpots.ucl, league.europeanSpots.ucl + league.europeanSpots.uel).forEach((c) => uel.push(c.id));
  }
  return { ucl, uel };
}

function freshSeasonFields(rng: Rng, membership: Record<string, string>): Pick<WorldState, 'standings' | 'leagueSeeds' | 'clubForm'> {
  const standings: Record<string, StandingRow[]> = {};
  const leagueSeeds: Record<string, number> = {};
  for (const league of LEAGUES) {
    standings[league.id] = sortStandings(
      CLUBS.filter((c) => membership[c.id] === league.id).map((c) => emptyRow(c.id)),
    );
    leagueSeeds[league.id] = Math.floor(rng.next() * 0xffffffff);
  }
  const clubForm: Record<string, number> = {};
  for (const c of CLUBS) clubForm[c.id] = Math.round(rng.float(-4, 4) * 10) / 10;
  return { standings, leagueSeeds, clubForm };
}

export function createWorld(rng: Rng): WorldState {
  const membership: Record<string, string> = {};
  for (const c of CLUBS) membership[c.id] = c.leagueId;
  return {
    membership,
    ...freshSeasonFields(rng, membership),
    lastChampions: {},
    europe: initialEurope(membership),
    stars: createStars(rng),
  };
}

// ---------------------------------------------------------------------------
// Accès
// ---------------------------------------------------------------------------

export function clubLeagueId(career: Career, clubId: string): string {
  return career.world.membership[clubId] ?? getClub(clubId).leagueId;
}

export function leagueClubIds(career: Career, leagueId: string): string[] {
  return Object.entries(career.world.membership)
    .filter(([, l]) => l === leagueId)
    .map(([id]) => id)
    .sort();
}

/** Calendrier complet (journées) d'une ligue, recalculé depuis sa graine. */
export function leagueSchedule(career: Career, leagueId: string): Array<Array<[string, string]>> {
  return roundRobin(leagueClubIds(career, leagueId), new Rng(career.world.leagueSeeds[leagueId] ?? 1));
}

/** Force effective d'un club (GEN moyen + forme saisonnière). */
export function clubStrength(career: Career, clubId: string): number {
  return getClub(clubId).avgGen + (career.world.clubForm[clubId] ?? 0);
}

export function leaguePosition(career: Career, clubId: string): number | null {
  const rows = career.world.standings[clubLeagueId(career, clubId)];
  if (!rows) return null;
  const idx = rows.findIndex((r) => r.clubId === clubId);
  return idx >= 0 ? idx + 1 : null;
}

// ---------------------------------------------------------------------------
// Simulation hebdomadaire
// ---------------------------------------------------------------------------

function applyResult(rows: StandingRow[], home: string, away: string, hg: number, ag: number): void {
  const h = rows.find((r) => r.clubId === home);
  const a = rows.find((r) => r.clubId === away);
  if (!h || !a) return;
  h.played++;
  a.played++;
  h.goalsFor += hg;
  h.goalsAgainst += ag;
  a.goalsFor += ag;
  a.goalsAgainst += hg;
  const push = (row: StandingRow, c: string): void => {
    row.form = (row.form + c).slice(-5);
  };
  if (hg > ag) {
    h.won++;
    h.points += 3;
    a.lost++;
    push(h, 'V');
    push(a, 'D');
  } else if (hg < ag) {
    a.won++;
    a.points += 3;
    h.lost++;
    push(h, 'D');
    push(a, 'V');
  } else {
    h.drawn++;
    a.drawn++;
    h.points++;
    a.points++;
    push(h, 'N');
    push(a, 'N');
  }
}

export function simulateScore(career: Career, home: string, away: string, rng: Rng): [number, number] {
  const my = clubStrength(career, home) + 2;
  const them = clubStrength(career, away);
  const lh = clamp(1.35 * Math.exp((my - them) / 14), 0.25, 3.6);
  const la = clamp(1.35 * Math.exp((them - my) / 14), 0.25, 3.6);
  return [poisson(lh, rng), poisson(la, rng)];
}

function updateStarsForMatch(career: Career, clubId: string, teamGoals: number, rng: Rng): void {
  for (const star of career.world.stars) {
    if (star.clubId !== clubId || !rng.chance(0.85)) continue;
    star.matches++;
    const share = star.position === 'BU' ? 0.4 : star.position === 'AG' || star.position === 'AD' ? 0.25 : star.position === 'MOC' ? 0.18 : star.position === 'G' ? 0 : 0.06;
    const quality = Math.pow(star.gen / 85, 4);
    let goals = 0;
    for (let g = 0; g < teamGoals; g++) {
      if (rng.chance(clamp(share * quality, 0, 0.7))) {
        goals++;
        star.goals++;
      } else if (rng.chance(0.18 * quality)) star.assists++;
    }
    star.ratingSum += clamp(6.6 + (star.gen - 84) / 9 + goals * 0.7 + rng.normal(0, 0.6), 4, 10);
  }
}

/**
 * Simule toutes les journées de championnat de la semaine dans toutes les ligues.
 * Pour la ligue du joueur, le match de son club reprend le résultat déjà joué.
 */
export function simulateWorldWeek(career: Career, week: number, rng: Rng): void {
  const myLeague = clubLeagueId(career, career.clubId);
  for (const league of LEAGUES) {
    const schedule = leagueSchedule(career, league.id);
    const slots = allocateLeagueSlots(schedule.length);
    const rows = career.world.standings[league.id];
    if (!rows) continue;
    slots.forEach((slot, roundIdx) => {
      if (slot.week !== week) return;
      const round = schedule[roundIdx];
      if (!round) return;
      for (const [home, away] of round) {
        let hg: number;
        let ag: number;
        if (league.id === myLeague && (home === career.clubId || away === career.clubId)) {
          const myHome = home === career.clubId;
          const fx = career.season.fixtures.find((f) => f.kind === 'league' && f.week === week && f.opponentId === (myHome ? away : home) && f.home === myHome);
          if (!fx?.result) continue;
          hg = myHome ? fx.result.goalsFor : fx.result.goalsAgainst;
          ag = myHome ? fx.result.goalsAgainst : fx.result.goalsFor;
        } else {
          [hg, ag] = simulateScore(career, home, away, rng);
        }
        applyResult(rows, home, away, hg, ag);
        updateStarsForMatch(career, home, hg, rng);
        updateStarsForMatch(career, away, ag, rng);
      }
    });
    career.world.standings[league.id] = sortStandings(rows);
  }
}

// ---------------------------------------------------------------------------
// Fin de saison : champions, montées, descentes, qualifications européennes
// ---------------------------------------------------------------------------

export interface WorldSeasonOutcome {
  events: Array<{ text: string; tone: ReportTone }>;
  myPosition: number | null;
  myLeagueId: string;
  champion: boolean;
  promoted: boolean;
  relegated: boolean;
}

export function endWorldSeason(career: Career, rng: Rng): WorldSeasonOutcome {
  const world = career.world;
  const events: WorldSeasonOutcome['events'] = [];
  const myLeagueId = clubLeagueId(career, career.clubId);
  const myPosition = leaguePosition(career, career.clubId);
  const outcome: WorldSeasonOutcome = { events, myPosition, myLeagueId, champion: false, promoted: false, relegated: false };

  // Champions
  for (const league of LEAGUES) {
    const champ = world.standings[league.id]?.[0];
    if (champ) world.lastChampions[league.id] = champ.clubId;
  }
  if (myPosition === 1) outcome.champion = true;

  // Europe (saison suivante)
  const ucl: string[] = [];
  const uel: string[] = [];
  for (const league of LEAGUES) {
    const rows = world.standings[league.id] ?? [];
    rows.slice(0, league.europeanSpots.ucl).forEach((r) => ucl.push(r.clubId));
    rows.slice(league.europeanSpots.ucl, league.europeanSpots.ucl + league.europeanSpots.uel).forEach((r) => uel.push(r.clubId));
  }

  // Montées / descentes
  const newMembership = { ...world.membership };
  for (const league of LEAGUES) {
    if (!league.relegatesTo) continue;
    const lower = getLeague(league.relegatesTo);
    const upperRows = world.standings[league.id] ?? [];
    const lowerRows = world.standings[lower.id] ?? [];
    const spots = Math.min(league.relegationSpots, lower.promotionSpots);
    const down = upperRows.slice(-spots).map((r) => r.clubId);
    const up = lowerRows.slice(0, spots).map((r) => r.clubId);
    for (const id of down) newMembership[id] = lower.id;
    for (const id of up) newMembership[id] = league.id;
    if (down.includes(career.clubId)) outcome.relegated = true;
    if (up.includes(career.clubId)) outcome.promoted = true;
    events.push({
      text: `${league.name} : ${up.map((id) => getClub(id).shortName).join(', ')} montent, ${down.map((id) => getClub(id).shortName).join(', ')} descendent.`,
      tone: 'neutral',
    });
  }

  if (outcome.champion) events.unshift({ text: `${getClub(career.clubId).name} est champion de ${getLeague(myLeagueId).name} !`, tone: 'good' });
  if (outcome.promoted) events.unshift({ text: `Promotion ! ${getClub(career.clubId).name} monte en ${getLeague(newMembership[career.clubId] ?? myLeagueId).name}.`, tone: 'good' });
  if (outcome.relegated) events.unshift({ text: `Relégation : ${getClub(career.clubId).name} descend en ${getLeague(newMembership[career.clubId] ?? myLeagueId).name}.`, tone: 'bad' });

  // Stars : vieillissement, transferts, retraites, nouvelles pépites
  const nextStars: StarPlayer[] = [];
  const elite = CLUBS.filter((c) => c.prestige >= 72);
  for (const s of world.stars) {
    s.age++;
    s.gen = clamp(s.gen + (s.age <= 24 ? rng.int(0, 3) : s.age <= 29 ? rng.int(-1, 1) : rng.int(-3, 0)), 70, 95);
    s.goals = 0;
    s.assists = 0;
    s.matches = 0;
    s.ratingSum = 0;
    if (s.age >= 35 || s.gen < 78) continue;
    if (rng.chance(0.12)) s.clubId = rng.pick(elite).id;
    nextStars.push(s);
  }
  while (nextStars.length < 40) {
    const club = rng.pick(elite.filter((c) => c.prestige >= 80));
    nextStars.push(createStar(rng, club.id, 80, 87, 18, 22));
  }
  world.stars = nextStars;

  world.membership = newMembership;
  Object.assign(world, freshSeasonFields(rng, newMembership));
  world.europe = { ucl, uel };

  pushMessage(career, rng, {
    from: 'Ligue',
    category: 'médias',
    subject: 'Verdicts de fin de saison',
    body: events.map((e) => `• ${e.text}`).join('\n'),
  });
  return outcome;
}
