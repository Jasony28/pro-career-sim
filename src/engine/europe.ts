import type { Career, EuropeTable, Fixture, ReportTone, SeasonState, WorldState } from '../store/types';
import { CLUBS, getClub } from '../data/clubs';
import { Rng } from './random';
import { applyResult, emptyRow, simulateScore, sortStandings } from './world';

// ============================================================================
// Coupes d'Europe : Ligue des Champions & Ligue Europa
// Phase de ligue (6 matchs), barrages, puis élimination directe sur un match.
// ============================================================================

export const EUROPE_NAMES = { ucl: 'Ligue des Champions', uel: 'Ligue Europa' } as const;
export const EUROPE_LEAGUE_PHASE_WEEKS = [8, 11, 15, 19, 25, 27];
export const EUROPE_KNOCKOUT: Array<{ week: number; round: string }> = [
  { week: 30, round: 'Barrages' },
  { week: 31, round: 'Huitièmes de finale' },
  { week: 34, round: 'Quarts de finale' },
  { week: 38, round: 'Demi-finales' },
  { week: 44, round: 'Finale' },
];
export const LEAGUE_PHASE = 'Phase de ligue';
/** Nombre de clubs en phase de ligue. */
export const LEAGUE_PHASE_SIZE = 36;

/** Seuils de classement (sur 36) : Top 8 qualifiés, 9–24 barrages, 25–36 éliminés. */
export function europeZones(size: number): { direct: number; playoff: number } {
  return { direct: Math.round((size * 8) / 36), playoff: Math.round((size * 24) / 36) };
}

/** Les 36 clubs de la phase de ligue : qualifiés via leur championnat, complétés par les meilleurs clubs restants. */
export function europeField(world: WorldState, comp: 'ucl' | 'uel'): string[] {
  const field = [...world.europe[comp]];
  const taken = new Set([...world.europe.ucl, ...world.europe.uel]);
  const fillers = CLUBS.filter((c) => !taken.has(c.id) && world.membership[c.id])
    .sort((a, b) => b.prestige - a.prestige || b.avgGen - a.avgGen || a.id.localeCompare(b.id));
  // La Ligue Europa prend les clubs suivants ceux de la Ligue des Champions
  const skip = comp === 'uel' ? Math.max(0, LEAGUE_PHASE_SIZE - world.europe.ucl.length) : 0;
  for (const c of fillers.slice(skip)) {
    if (field.length >= LEAGUE_PHASE_SIZE) break;
    field.push(c.id);
  }
  return field;
}

function freshTable(world: WorldState, comp: 'ucl' | 'uel', year: number): EuropeTable {
  return { year, round: 0, rows: europeField(world, comp).map(emptyRow) };
}

/** Classement européen de la saison (créé à la demande). */
export function europeTable(career: Career, comp: 'ucl' | 'uel'): EuropeTable {
  const world = career.world;
  world.europeTables ??= {};
  let table = world.europeTables[comp];
  if (!table || table.year !== career.clock.year) {
    table = freshTable(world, comp, career.clock.year);
    world.europeTables[comp] = table;
  }
  return table;
}

/** Lecture seule (interface) : classement de la saison, ou classement vierge s'il n'existe pas encore. */
export function peekEuropeTable(career: Career, comp: 'ucl' | 'uel'): EuropeTable {
  const table = career.world.europeTables?.[comp];
  return table && table.year === career.clock.year ? table : freshTable(career.world, comp, career.clock.year);
}

/** Joue les journées de phase de ligue écoulées (tous les clubs), en reprenant les résultats du joueur. */
export function tickEuropeTables(career: Career, rng: Rng): void {
  const week = career.clock.week;
  for (const comp of ['ucl', 'uel'] as const) {
    const table = europeTable(career, comp);
    const mine = career.season.europe === comp;
    while (table.round < EUROPE_LEAGUE_PHASE_WEEKS.length && (EUROPE_LEAGUE_PHASE_WEEKS[table.round] ?? 99) <= week) {
      const label = `${LEAGUE_PHASE} · J${table.round + 1}`;
      const fx = mine ? career.season.fixtures.find((f) => f.kind === 'europe' && f.round === label) : undefined;
      if (fx && !fx.result) break;
      const ids = table.rows.map((r) => r.clubId);
      const busy = new Set<string>();
      if (fx?.result) {
        if (!ids.includes(fx.opponentId)) table.rows.push(emptyRow(fx.opponentId));
        const home = fx.home ? career.clubId : fx.opponentId;
        const away = fx.home ? fx.opponentId : career.clubId;
        const hg = fx.home ? fx.result.goalsFor : fx.result.goalsAgainst;
        const ag = fx.home ? fx.result.goalsAgainst : fx.result.goalsFor;
        applyResult(table.rows, home, away, hg, ag);
        busy.add(career.clubId).add(fx.opponentId);
      }
      const pool = rng.shuffle(ids.filter((id) => !busy.has(id)));
      for (let i = 0; i + 1 < pool.length; i += 2) {
        const home = pool[i] as string;
        const away = pool[i + 1] as string;
        const [hg, ag] = simulateScore(career, home, away, rng);
        applyResult(table.rows, home, away, hg, ag);
      }
      table.rows = sortStandings(table.rows);
      table.round++;
    }
  }
}

/** Rang du club dans la phase de ligue (1 = premier), null si absent. */
export function europeRank(career: Career, comp: 'ucl' | 'uel', clubId: string): number | null {
  const idx = europeTable(career, comp).rows.findIndex((r) => r.clubId === clubId);
  return idx >= 0 ? idx + 1 : null;
}

export interface ProgressEvent {
  text: string;
  tone: ReportTone;
}

/** Compétition européenne du club cette saison. */
export function europeOf(world: WorldState, clubId: string): 'ucl' | 'uel' | null {
  if (world.europe.ucl.includes(clubId)) return 'ucl';
  if (world.europe.uel.includes(clubId)) return 'uel';
  return null;
}

function europeFixture(rng: Rng, season: SeasonState, comp: 'ucl' | 'uel', week: number, round: string, opponentId: string, home: boolean): Fixture {
  const slot = season.fixtures.filter((f) => f.week === week).length + 1;
  return { id: rng.id('fx'), week, slot, kind: 'europe', competition: EUROPE_NAMES[comp], round, opponentId, home, derby: false, result: null };
}

function drawEuropeOpponent(world: WorldState, comp: 'ucl' | 'uel', clubId: string, rng: Rng, exclude: string[], strong: boolean): string {
  const country = getClub(clubId).country;
  let pool = world.europe[comp].filter((id) => id !== clubId && !exclude.includes(id) && getClub(id).country !== country);
  if (pool.length === 0) pool = world.europe[comp].filter((id) => id !== clubId);
  if (pool.length === 0) pool = world.europe.ucl.concat(world.europe.uel).filter((id) => id !== clubId);
  const weights = pool.map((id) => Math.pow(getClub(id).prestige / 50, strong ? 3 : 1));
  return rng.weighted(pool, weights);
}

/** Ajoute la phase de ligue européenne au calendrier de la saison si le club est qualifié. */
export function attachEurope(season: SeasonState, world: WorldState, clubId: string, rng: Rng, fromWeek = 1): void {
  const comp = europeOf(world, clubId);
  season.europe = comp;
  season.europeAlive = comp !== null && fromWeek <= (EUROPE_LEAGUE_PHASE_WEEKS[0] ?? 8);
  if (!comp || !season.europeAlive) return;
  const met: string[] = [];
  EUROPE_LEAGUE_PHASE_WEEKS.forEach((week, i) => {
    const opp = drawEuropeOpponent(world, comp, clubId, rng, met, i % 2 === 0);
    met.push(opp);
    season.fixtures.push(europeFixture(rng, season, comp, week, `${LEAGUE_PHASE} · J${i + 1}`, opp, i % 2 === 0));
  });
  season.fixtures.sort((a, b) => a.week - b.week || a.slot - b.slot);
}

function leaguePhasePoints(season: SeasonState): number {
  return season.fixtures
    .filter((f) => f.kind === 'europe' && f.round.startsWith(LEAGUE_PHASE) && f.result)
    .reduce((s, f) => {
      const r = f.result;
      if (!r) return s;
      return s + (r.goalsFor > r.goalsAgainst ? 3 : r.goalsFor === r.goalsAgainst ? 1 : 0);
    }, 0);
}

/** Met à jour la campagne européenne après un match. Renvoie les événements à afficher. */
export function progressEurope(career: Career, fixture: Fixture, won: boolean, rng: Rng): ProgressEvent[] {
  const season = career.season;
  const comp = season.europe;
  if (!comp || fixture.kind !== 'europe') return [];
  const name = EUROPE_NAMES[comp];
  const events: ProgressEvent[] = [];
  const met = season.fixtures.filter((f) => f.kind === 'europe').map((f) => f.opponentId);

  if (fixture.round.startsWith(LEAGUE_PHASE)) {
    const remaining = season.fixtures.some((f) => f.kind === 'europe' && f.round.startsWith(LEAGUE_PHASE) && !f.result);
    if (remaining) return [];
    const pts = leaguePhasePoints(season);
    tickEuropeTables(career, rng);
    const table = europeTable(career, comp);
    const rank = europeRank(career, comp, career.clubId);
    const zones = europeZones(table.rows.length);
    const direct = rank !== null && table.round >= EUROPE_LEAGUE_PHASE_WEEKS.length ? rank <= zones.direct : pts >= 10;
    const playoff = rank !== null && table.round >= EUROPE_LEAGUE_PHASE_WEEKS.length ? rank <= zones.playoff : pts >= 7;
    const rankText = rank !== null ? ` (${rank}e sur ${table.rows.length})` : '';
    if (direct) {
      const ko = EUROPE_KNOCKOUT[1];
      if (ko) season.fixtures.push(europeFixture(rng, season, comp, ko.week, ko.round, drawEuropeOpponent(career.world, comp, career.clubId, rng, met, true), rng.chance(0.5)));
      events.push({ text: `${name} : ${pts} points en phase de ligue${rankText}, qualification directe pour les huitièmes !`, tone: 'good' });
    } else if (playoff) {
      const ko = EUROPE_KNOCKOUT[0];
      if (ko) season.fixtures.push(europeFixture(rng, season, comp, ko.week, ko.round, drawEuropeOpponent(career.world, comp, career.clubId, rng, met, false), rng.chance(0.5)));
      events.push({ text: `${name} : ${pts} points${rankText}, direction les barrages.`, tone: 'neutral' });
    } else {
      season.europeAlive = false;
      events.push({ text: `${name} : ${pts} points${rankText}, élimination dès la phase de ligue.`, tone: 'bad' });
    }
    season.fixtures.sort((a, b) => a.week - b.week || a.slot - b.slot);
    return events;
  }

  const idx = EUROPE_KNOCKOUT.findIndex((k) => k.round === fixture.round);
  if (!won) {
    season.europeAlive = false;
    events.push({ text: `Élimination en ${fixture.round.toLowerCase()} de la ${name}.`, tone: 'bad' });
    return events;
  }
  if (idx === EUROPE_KNOCKOUT.length - 1) {
    season.europeAlive = false;
    career.trophies.push({ id: rng.id('tr'), name, season: career.clock.year, clubId: career.clubId, kind: 'europe' });
    events.push({ text: `🏆 ${getClub(career.clubId).name} remporte la ${name} !`, tone: 'good' });
    career.flags[`europeWin_${career.clock.year}`] = comp === 'ucl' ? 2 : 1;
    return events;
  }
  const next = EUROPE_KNOCKOUT[idx + 1];
  if (next) {
    const opp = drawEuropeOpponent(career.world, comp, career.clubId, rng, met, true);
    season.fixtures.push(europeFixture(rng, season, comp, next.week, next.round, opp, next.round === 'Finale' ? rng.chance(0.5) : rng.chance(0.5)));
    season.fixtures.sort((a, b) => a.week - b.week || a.slot - b.slot);
    events.push({ text: `${name} : qualifié pour les ${next.round.toLowerCase()} (vs ${getClub(opp).name}) !`, tone: 'good' });
  }
  return events;
}

/** Vainqueurs européens simulés (si le joueur ne l'a pas gagnée) : pondérés par la force. */
export function simulateEuropeWinners(world: WorldState, rng: Rng): { ucl: string | null; uel: string | null } {
  const pick = (ids: string[]): string | null => {
    if (ids.length === 0) return null;
    return rng.weighted(
      ids,
      ids.map((id) => Math.pow(getClub(id).avgGen / 70, 12) * (1 + (world.clubForm[id] ?? 0) / 10)),
    );
  };
  return { ucl: pick(world.europe.ucl), uel: pick(world.europe.uel) };
}
