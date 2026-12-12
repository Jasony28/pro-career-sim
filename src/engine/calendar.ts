import type { Fixture, FixtureKind, SeasonState, WorldState } from '../store/types';
import { attachEurope } from './europe';
import { CLUBS, getClub, getDerbyRivals } from '../data/clubs';
import { getLeague, NATIONAL_CUPS } from '../data/leagues';
import { Rng } from './random';
import { SEASON_WEEKS } from './time';

// ---------------------------------------------------------------------------
// Structure d'une saison de 46 semaines
// ---------------------------------------------------------------------------

export const PRESEASON_WEEKS = [1, 2, 3, 4, 5];
export const FRIENDLY_WEEKS = [3, 4, 5];
export const FIRST_LEAGUE_WEEK = 6;
export const LAST_LEAGUE_WEEK = 44;
export const INTERNATIONAL_BREAKS = [10, 14, 32, 36];
export const WINTER_BREAK = [23];
export const SUMMER_WINDOW: [number, number] = [1, 8];
export const WINTER_WINDOW: [number, number] = [24, 28];
export const HOLIDAY_WEEKS = [45, 46];

export const CUP_ROUNDS: Array<{ week: number; round: string }> = [
  { week: 13, round: '32es de finale' },
  { week: 17, round: '16es de finale' },
  { week: 21, round: '8es de finale' },
  { week: 29, round: 'Quarts de finale' },
  { week: 35, round: 'Demi-finales' },
  { week: 43, round: 'Finale' },
];

export interface WeekInfo {
  tags: string[];
  transferWindow: 'summer' | 'winter' | null;
  internationalBreak: boolean;
  winterBreak: boolean;
  preseason: boolean;
  holidays: boolean;
}

export function weekInfo(week: number): WeekInfo {
  const tags: string[] = [];
  const preseason = PRESEASON_WEEKS.includes(week);
  const internationalBreak = INTERNATIONAL_BREAKS.includes(week);
  const winterBreak = WINTER_BREAK.includes(week);
  const holidays = HOLIDAY_WEEKS.includes(week);
  let transferWindow: WeekInfo['transferWindow'] = null;
  if (week >= SUMMER_WINDOW[0] && week <= SUMMER_WINDOW[1]) transferWindow = 'summer';
  if (week >= WINTER_WINDOW[0] && week <= WINTER_WINDOW[1]) transferWindow = 'winter';
  if (preseason) tags.push('Pré-saison');
  if (transferWindow === 'summer') tags.push("Mercato d'été");
  if (transferWindow === 'winter') tags.push("Mercato d'hiver");
  if (internationalBreak) tags.push('Trêve internationale');
  if (winterBreak) tags.push('Trêve hivernale');
  if (holidays) tags.push('Vacances');
  return { tags, transferWindow, internationalBreak, winterBreak, preseason, holidays };
}

/** Semaines disponibles pour le championnat. */
export function leagueWeeks(): number[] {
  const weeks: number[] = [];
  for (let w = FIRST_LEAGUE_WEEK; w <= LAST_LEAGUE_WEEK; w++) {
    if (!INTERNATIONAL_BREAKS.includes(w) && !WINTER_BREAK.includes(w)) weeks.push(w);
  }
  return weeks;
}

// ---------------------------------------------------------------------------
// Génération des rencontres
// ---------------------------------------------------------------------------

function shuffle<T>(items: T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = a[i] as T;
    a[i] = a[j] as T;
    a[j] = tmp;
  }
  return a;
}

/**
 * Championnat aller-retour (méthode du cercle).
 * Renvoie 2 × (n − 1) journées de paires [domicile, extérieur].
 */
export function roundRobin(clubIds: string[], rng: Rng): Array<Array<[string, string]>> {
  const teams = shuffle(clubIds, rng);
  if (teams.length % 2 === 1) teams.push('__BYE__');
  const n = teams.length;
  const half = n / 2;
  let arr = [...teams];
  const firstLeg: Array<Array<[string, string]>> = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: Array<[string, string]> = [];
    for (let i = 0; i < half; i++) {
      const a = arr[i] as string;
      const b = arr[n - 1 - i] as string;
      if (a === '__BYE__' || b === '__BYE__') continue;
      const swap = i === 0 ? r % 2 === 1 : (r + i) % 2 === 1;
      pairs.push(swap ? [b, a] : [a, b]);
    }
    firstLeg.push(pairs);
    const fixed = arr[0] as string;
    const last = arr[n - 1] as string;
    arr = [fixed, last, ...arr.slice(1, n - 1)];
  }
  const secondLeg = firstLeg.map((round) => round.map(([h, a]) => [a, h] as [string, string]));
  return [...firstLeg, ...secondLeg];
}

/** Répartit les journées sur les semaines (doubles semaines si nécessaire, hors semaines de coupe). */
export function allocateLeagueSlots(roundCount: number): Array<{ week: number; slot: number }> {
  const weeks = leagueWeeks();
  const cupWeeks = CUP_ROUNDS.map((c) => c.week);
  if (roundCount <= weeks.length) {
    const picked: Array<{ week: number; slot: number }> = [];
    for (let i = 0; i < roundCount; i++) {
      const idx = Math.floor((i * weeks.length) / roundCount);
      picked.push({ week: weeks[idx] as number, slot: 1 });
    }
    return picked;
  }
  const extra = roundCount - weeks.length;
  const candidates = weeks.filter((w) => !cupWeeks.includes(w) && w > FIRST_LEAGUE_WEEK + 2);
  const doubles = new Set<number>();
  for (let i = 0; i < extra; i++) {
    const idx = Math.floor(((i + 0.5) * candidates.length) / extra);
    doubles.add(candidates[idx] as number);
  }
  const slots: Array<{ week: number; slot: number }> = [];
  for (const w of weeks) {
    slots.push({ week: w, slot: 1 });
    if (doubles.has(w)) slots.push({ week: w, slot: 2 });
  }
  return slots;
}

function makeFixture(params: {
  rng: Rng;
  week: number;
  slot: number;
  kind: FixtureKind;
  competition: string;
  round: string;
  clubId: string;
  opponentId: string;
  home: boolean;
}): Fixture {
  const { rng, week, slot, kind, competition, round, clubId, opponentId, home } = params;
  return {
    id: rng.id('fx'),
    week,
    slot,
    kind,
    competition,
    round,
    opponentId,
    home,
    derby: getDerbyRivals(clubId).some((d) => d.clubId === opponentId),
    result: null,
  };
}

/** Match à élimination directe (prolongation / tirs au but en cas d'égalité). */
export function isKnockout(fixture: Pick<Fixture, 'kind' | 'round'>): boolean {
  if (fixture.kind === 'cup') return true;
  if (fixture.kind === 'europe') return !fixture.round.startsWith('Phase de ligue');
  if (fixture.kind === 'national') return ['Huitièmes de finale', 'Quarts de finale', 'Demi-finales', 'Finale'].includes(fixture.round);
  return false;
}

/** Grand match (derby, demi-finale, finale, phase finale européenne ou internationale). */
export function isBigMatch(fixture: Pick<Fixture, 'kind' | 'round' | 'derby'>): boolean {
  if (fixture.derby) return true;
  if (['Finale', 'Demi-finales'].includes(fixture.round)) return true;
  if (fixture.kind === 'europe' && isKnockout(fixture)) return true;
  return fixture.kind === 'national' && isKnockout(fixture);
}

/** Tire un adversaire de coupe dans le même pays (toutes divisions). */
export function drawCupOpponent(clubId: string, rng: Rng, exclude: string[] = []): string {
  const country = getClub(clubId).country;
  const pool = CLUBS.filter((c) => c.country === country && c.id !== clubId && !exclude.includes(c.id));
  return rng.pick(pool).id;
}

/** Crée la rencontre de coupe du tour donné (index dans CUP_ROUNDS). */
export function createCupFixture(season: SeasonState, clubId: string, roundIndex: number, rng: Rng): Fixture | null {
  const round = CUP_ROUNDS[roundIndex];
  if (!round) return null;
  const alreadyMet = season.fixtures.filter((f) => f.kind === 'cup').map((f) => f.opponentId);
  const opponentId = drawCupOpponent(clubId, rng, alreadyMet);
  const hasLeagueMatch = season.fixtures.some((f) => f.week === round.week && f.kind === 'league');
  return makeFixture({
    rng,
    week: round.week,
    slot: hasLeagueMatch ? 2 : 1,
    kind: 'cup',
    competition: season.cupName,
    round: round.round,
    clubId,
    opponentId,
    home: roundIndex === CUP_ROUNDS.length - 1 ? rng.chance(0.5) : rng.chance(0.5),
  });
}

/**
 * Génère la saison du club : amicaux de pré-saison, championnat complet (aller-retour)
 * et premier tour de coupe nationale.
 */
export function generateSeason(params: {
  clubId: string;
  leagueId: string;
  leagueClubIds: string[];
  leagueSeed: number;
  rng: Rng;
  /** Monde : permet d'ajouter la campagne européenne. */
  world?: WorldState;
  /** Semaine d'arrivée (transfert en cours de saison) : coupes déjà entamées exclues. */
  fromWeek?: number;
}): SeasonState {
  const { clubId, leagueId, leagueClubIds, leagueSeed, rng, world, fromWeek = 1 } = params;
  const league = getLeague(leagueId);
  const club = getClub(clubId);
  const fixtures: Fixture[] = [];

  // Amicaux de pré-saison
  const friendlyPool = CLUBS.filter((c) => c.id !== clubId && Math.abs(c.prestige - club.prestige) <= 20);
  const usedFriendly: string[] = [];
  for (const week of FRIENDLY_WEEKS) {
    const candidates = friendlyPool.filter((c) => !usedFriendly.includes(c.id));
    const opp = rng.pick(candidates.length > 0 ? candidates : friendlyPool);
    usedFriendly.push(opp.id);
    fixtures.push(
      makeFixture({ rng, week, slot: 1, kind: 'friendly', competition: 'Match amical', round: 'Pré-saison', clubId, opponentId: opp.id, home: rng.chance(0.5) }),
    );
  }

  // Championnat
  const rounds = roundRobin([...leagueClubIds].sort(), new Rng(leagueSeed));
  const slots = allocateLeagueSlots(rounds.length);
  rounds.forEach((pairs, idx) => {
    const slot = slots[idx];
    if (!slot) return;
    const pair = pairs.find(([h, a]) => h === clubId || a === clubId);
    if (!pair) return;
    const home = pair[0] === clubId;
    fixtures.push(
      makeFixture({
        rng,
        week: slot.week,
        slot: slot.slot,
        kind: 'league',
        competition: league.name,
        round: `Journée ${idx + 1}`,
        clubId,
        opponentId: home ? pair[1] : pair[0],
        home,
      }),
    );
  });

  const firstCupWeek = CUP_ROUNDS[0]?.week ?? 13;
  const season: SeasonState = {
    fixtures,
    cupName: NATIONAL_CUPS[league.countryCode] ?? 'Coupe nationale',
    cupAlive: fromWeek <= firstCupWeek,
    europe: null,
    europeAlive: false,
    tournament: null,
  };
  if (season.cupAlive) {
    const firstCup = createCupFixture(season, clubId, 0, rng);
    if (firstCup) season.fixtures.push(firstCup);
  }
  if (world) attachEurope(season, world, clubId, rng, fromWeek);
  season.fixtures.sort((a, b) => a.week - b.week || a.slot - b.slot);
  return season;
}

export function fixturesOfWeek(season: SeasonState, week: number): Fixture[] {
  return season.fixtures.filter((f) => f.week === week).sort((a, b) => a.slot - b.slot);
}

export function nextFixture(season: SeasonState, fromWeek: number): Fixture | undefined {
  return season.fixtures.filter((f) => f.week >= fromWeek && !f.result).sort((a, b) => a.week - b.week || a.slot - b.slot)[0];
}

export function isLastWeek(week: number): boolean {
  return week >= SEASON_WEEKS;
}
