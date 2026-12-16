import type { EuropeGroup, EuropeGroupRow, Career, MgmtClub, MgmtFixture, MgmtKnockout, MgmtLeague, MgmtMarketPlayer, MgmtPlayer, MgmtRow, Position } from '../store/types';
import { CLUBS, getClub } from '../data/clubs';
import { getLeague, LEAGUES } from '../data/leagues';
import { getFormation, MENTALITIES } from '../data/afterCareer';
import { getPositionInfo } from './progression';
import { clamp, Rng } from './random';
import { generatePersonName } from './squad';
import { clubLeagueId } from './world';

// ============================================================================
// Moteur de gestion (v3) : championnat autonome, effectif, matchs, mercato.
// Partagé par les modes Entraîneur et Président de l'après-carrière.
// ============================================================================

export const MAX_LEAGUE_CLUBS = 18;
export const SQUAD_TEMPLATE: Position[] = ['G', 'G', 'G', 'DG', 'DG', 'DD', 'DD', 'DC', 'DC', 'DC', 'DC', 'MDC', 'MDC', 'MC', 'MC', 'MC', 'MOC', 'MOC', 'AG', 'AG', 'AD', 'AD', 'BU', 'BU'];

/** Force (GEN moyenne) d'un club : réserve U19 nettement plus faible. */
export function baseStrength(clubId: string, youth: boolean): number {
  const g = getClub(clubId).avgGen;
  return youth ? Math.round(g * 0.78) : g;
}

/** Valeur marchande simplifiée d'un joueur géré. */
export function playerValue(gen: number, age: number): number {
  const ageCoef = age <= 21 ? 1.4 : age <= 25 ? 1.2 : age <= 29 ? 1 : age <= 32 ? 0.6 : 0.3;
  return Math.round((50_000 * Math.pow(1.17, gen - 50) * ageCoef) / 1000) * 1000;
}

export function playerWage(gen: number): number {
  return Math.round((500 * Math.pow(1.13, gen - 50)) / 10) * 10;
}

export function countryOfClub(clubId: string): string {
  return getLeague(getClub(clubId).leagueId).countryCode;
}

export function generateMgmtPlayer(rng: Rng, nation: string, position: Position, gen: number, age: number): MgmtPlayer {
  const name = generatePersonName(nation, rng);
  const potential = clamp(Math.round(gen + (age <= 20 ? rng.int(6, 18) : age <= 24 ? rng.int(2, 8) : rng.int(0, 2))), gen, Math.max(94, gen));
  return {
    id: rng.id('mp'),
    name: `${name.firstName} ${name.lastName}`,
    age,
    position,
    gen: clamp(Math.round(gen), 35, 95),
    potential,
    morale: rng.int(55, 75),
    weeklyWage: playerWage(gen),
    contractYears: rng.int(1, 4),
    starter: false,
    injuredWeeks: 0,
    goals: 0,
    apps: 0,
  };
}

export function generateSquad(clubId: string, strength: number, youth: boolean, rng: Rng): MgmtPlayer[] {
  const nation = countryOfClub(clubId);
  const squad = SQUAD_TEMPLATE.map((pos, i) => {
    const age = youth ? rng.int(16, 19) : rng.int(18, 33);
    const core = i % 2 === 0 ? 2 : -3;
    return generateMgmtPlayer(rng, rng.chance(0.75) ? nation : rng.pick(['BRA', 'SEN', 'POR', 'ESP', 'CIV', 'ARG', 'MAR']), pos, strength + core + rng.int(-4, 4), age);
  });
  autoSelect(squad, '4-4-2');
  return squad;
}

// ---------------------------------------------------------------------------
// Composition
// ---------------------------------------------------------------------------

/** Malus d'un joueur émoussé (condition physique < 75). */
export function fitnessPenalty(player: MgmtPlayer): number {
  const f = player.fitness ?? 100;
  return f >= 75 ? 0 : Math.round((75 - f) / 6);
}

function fit(player: MgmtPlayer, slot: Position): number {
  const base = player.gen - fitnessPenalty(player);
  if (player.position === slot) return base;
  if (getPositionInfo(player.position).group === getPositionInfo(slot).group) return base - 4;
  return base - 12;
}

/** Affecte des joueurs aux postes de la formation (glouton, meilleur ajustement d'abord). */
/** Taille du banc de touche un jour de match. */
export const BENCH_SIZE = 9;

/**
 * Remplaçants du jour : ceux que tu as choisis d'abord, puis l'adjoint complète
 * (un gardien, puis la meilleure couverture de chaque ligne).
 */
export function matchdayBench(squad: MgmtPlayer[], xiIds: Iterable<string | undefined>): MgmtPlayer[] {
  const xi = new Set(xiIds);
  const free = squad.filter((p) => p.injuredWeeks === 0 && !xi.has(p.id));
  const out = free.filter((p) => p.bench).sort((a, b) => b.gen - a.gen).slice(0, BENCH_SIZE);
  const rest = free.filter((p) => !out.includes(p)).sort((a, b) => b.gen - a.gen);
  const take = (p: MgmtPlayer | undefined) => {
    if (p && out.length < BENCH_SIZE && !out.includes(p)) out.push(p);
  };
  const groupOf = (p: MgmtPlayer) => getPositionInfo(p.position).group;
  if (!out.some((p) => groupOf(p) === 'GK')) take(rest.find((p) => groupOf(p) === 'GK'));
  for (const g of ['DEF', 'MIL', 'ATT'] as const) if (!out.some((p) => groupOf(p) === g)) take(rest.find((p) => groupOf(p) === g));
  for (const p of rest) if (groupOf(p) !== 'GK' || !out.some((x) => groupOf(x) === 'GK')) take(p);
  for (const p of rest) take(p);
  const order: Record<string, number> = { GK: 0, DEF: 1, MIL: 2, ATT: 3 };
  return out.sort((a, b) => (order[groupOf(a)] ?? 4) - (order[groupOf(b)] ?? 4) || b.gen - a.gen);
}

export function assignXI(squad: MgmtPlayer[], formationId: string, onlyStarters: boolean): Array<{ slot: Position; player: MgmtPlayer | null; rating: number }> {
  const slots = getFormation(formationId).slots;
  const healthy = squad.filter((p) => p.injuredWeeks === 0);
  const pool = onlyStarters ? healthy.filter((p) => p.starter) : healthy;
  const used = new Set<string>();
  const result: Array<{ slot: Position; player: MgmtPlayer | null; rating: number }> = slots.map((slot) => ({ slot, player: null, rating: 0 }));
  const pairs: Array<{ i: number; p: MgmtPlayer; r: number }> = [];
  slots.forEach((slot, i) => pool.forEach((p) => pairs.push({ i, p, r: fit(p, slot) })));
  pairs.sort((a, b) => b.r - a.r);
  for (const pair of pairs) {
    const target = result[pair.i];
    if (!target || target.player || used.has(pair.p.id)) continue;
    target.player = pair.p;
    target.rating = pair.r;
    used.add(pair.p.id);
  }
  // Compléter avec les remplaçants si des titulaires manquent
  if (onlyStarters && result.some((r) => !r.player)) {
    for (const r of result) {
      if (r.player) continue;
      const best = healthy.filter((p) => !used.has(p.id)).sort((a, b) => fit(b, r.slot) - fit(a, r.slot))[0];
      if (best) {
        r.player = best;
        r.rating = fit(best, r.slot);
        used.add(best.id);
      }
    }
  }
  return result;
}

/** Choisit automatiquement le meilleur onze pour la formation. */
export function autoSelect(squad: MgmtPlayer[], formationId: string): void {
  const xi = assignXI(squad, formationId, false);
  const ids = new Set(xi.map((x) => x.player?.id).filter((id): id is string => !!id));
  for (const p of squad) p.starter = ids.has(p.id);
}

/** Force effective du onze aligné (moral et causerie compris). */
export function lineupStrength(club: MgmtClub, coachBonus: number): number {
  const xi = assignXI(club.squad, club.formation, true);
  const filled = xi.filter((x) => x.player);
  const avg = filled.reduce((s, x) => s + x.rating, 0) / 11;
  const morale = filled.reduce((s, x) => s + (x.player?.morale ?? 50), 0) / Math.max(1, filled.length);
  let talk = 1;
  if (club.talk === 'encourage') talk = morale < 55 ? 1.5 : 0.4;
  else if (club.talk === 'demand') talk = morale >= 65 ? 1.8 : -1.5;
  else talk = 0.4;
  return avg + clamp((morale - 62) / 16, -2.5, 2) + talk + coachBonus;
}

// ---------------------------------------------------------------------------
// Championnat
// ---------------------------------------------------------------------------

function roundRobin(ids: string[]): MgmtFixture[] {
  const teams = [...ids];
  const n = teams.length;
  const fixtures: MgmtFixture[] = [];
  const half = n / 2;
  let rot = teams.slice(1);
  for (let r = 0; r < n - 1; r++) {
    const line = [teams[0] as string, ...rot];
    for (let i = 0; i < half; i++) {
      const a = line[i] as string;
      const b = line[n - 1 - i] as string;
      const flip = (r + i) % 2 === 0;
      fixtures.push({ round: r + 1, home: flip ? a : b, away: flip ? b : a, hg: null, ag: null });
    }
    rot = [rot[rot.length - 1] as string, ...rot.slice(0, -1)];
  }
  const back = fixtures.map((f) => ({ round: f.round + n - 1, home: f.away, away: f.home, hg: null, ag: null }));
  return [...fixtures, ...back];
}

function emptyRow(clubId: string): MgmtRow {
  return { clubId, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 };
}

/** Construit un championnat autour du club géré (18 clubs max, nombre pair). */
export function buildLeague(career: Career, leagueId: string, myClubId: string, youth: boolean, previous: Record<string, number> = {}): MgmtLeague {
  const league = getLeague(leagueId);
  let ids = CLUBS.filter((c) => clubLeagueId(career, c.id) === leagueId || c.leagueId === leagueId).map((c) => c.id);
  ids = Array.from(new Set([myClubId, ...ids]));
  const byStrength = (a: string, b: string) => getClub(b).avgGen - getClub(a).avgGen;
  const others = ids.filter((id) => id !== myClubId).sort(byStrength);
  const keep = others.slice(0, MAX_LEAGUE_CLUBS - 1);
  ids = [myClubId, ...keep];
  if (ids.length % 2 === 1) ids = ids.slice(0, -1);
  const strengths: Record<string, number> = {};
  for (const id of ids) strengths[id] = previous[id] ?? baseStrength(id, youth);
  const fixtures = roundRobin(ids);
  return {
    leagueId,
    name: youth ? `Championnat U19 — ${league.country}` : league.name,
    tier: youth ? 9 : league.tier,
    countryCode: league.countryCode,
    youth,
    clubIds: ids,
    strengths,
    fixtures,
    table: ids.map(emptyRow),
    rounds: (ids.length - 1) * 2,
  };
}

export function sortedTable(league: MgmtLeague): MgmtRow[] {
  return [...league.table].sort((a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf);
}

export function rankOf(league: MgmtLeague, clubId: string): number {
  return sortedTable(league).findIndex((r) => r.clubId === clubId) + 1;
}

/** Classement attendu d'après la hiérarchie des forces (objectif du conseil). */
export function expectedRank(league: MgmtLeague, clubId: string, myStrength: number): number {
  const others = league.clubIds.filter((id) => id !== clubId).map((id) => league.strengths[id] ?? 60);
  return others.filter((s) => s > myStrength).length + 1;
}

function poisson(lambda: number, rng: Rng): number {
  const l = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng.next();
  } while (p > l && k < 10);
  return k - 1;
}

export interface MatchSetup {
  mentality: MgmtClub['mentality'];
  formation: string;
  pressing: boolean;
  /** Philosophie de l'entraîneur (multiplicateurs de buts marqués / encaissés). */
  forMult?: number;
  againstMult?: number;
}

/** Score d'un match entre deux forces (avantage du terrain pour l'équipe à domicile). */
export function simulateScore(home: number, away: number, rng: Rng, homeSetup?: MatchSetup, awaySetup?: MatchSetup): [number, number] {
  const diff = (home - away) / 14;
  let lh = 1.38 * Math.exp(diff);
  let la = 1.12 * Math.exp(-diff);
  const apply = (setup: MatchSetup | undefined, isHome: boolean) => {
    if (!setup) return;
    const m = MENTALITIES[setup.mentality];
    const f = getFormation(setup.formation);
    const forMult = m.forMult * (1 + f.attack) * (setup.pressing ? 1.06 : 1) * (setup.forMult ?? 1);
    const againstMult = m.againstMult * (1 - f.defense) * (setup.pressing ? 1.04 : 1) * (setup.againstMult ?? 1);
    if (isHome) {
      lh *= forMult;
      la *= againstMult;
    } else {
      la *= forMult;
      lh *= againstMult;
    }
  };
  apply(homeSetup, true);
  apply(awaySetup, false);
  return [poisson(clamp(lh, 0.15, 4.5), rng), poisson(clamp(la, 0.15, 4.5), rng)];
}

function record(league: MgmtLeague, home: string, away: string, hg: number, ag: number): void {
  const h = league.table.find((r) => r.clubId === home);
  const a = league.table.find((r) => r.clubId === away);
  if (!h || !a) return;
  h.played++;
  a.played++;
  h.gf += hg;
  h.ga += ag;
  a.gf += ag;
  a.ga += hg;
  if (hg > ag) {
    h.won++;
    h.points += 3;
    a.lost++;
  } else if (hg < ag) {
    a.won++;
    a.points += 3;
    h.lost++;
  } else {
    h.drawn++;
    a.drawn++;
    h.points++;
    a.points++;
  }
}

export interface RoundOutcome {
  myFixture: MgmtFixture | null;
  myGoals: number;
  oppGoals: number;
  opponentId: string | null;
  home: boolean;
}

/** Joue une journée de championnat. `myStrength` remplace la force du club géré ; `forced` impose le score de ton match (joué en direct). */
/** Les autres clubs ont eux aussi un entraîneur, un vestiaire et une dynamique. */
export interface AiStrength {
  /** Bonus de force d'un club adverse (entraîneur, forme, difficulté). */
  bonus: (clubId: string) => number;
  /** Style de jeu de son entraîneur. */
  setup: (clubId: string) => MatchSetup | undefined;
}

/** Dynamique d'un club après un résultat (−2 à +2). */
export function updateForm(league: MgmtLeague, clubId: string, gf: number, ga: number): void {
  const form = (league.form ??= {});
  const cur = form[clubId] ?? 0;
  form[clubId] = Math.round(clamp(cur * 0.75 + (gf > ga ? 0.5 : gf < ga ? -0.5 : 0.05), -2, 2) * 100) / 100;
}

export function playLeagueRound(league: MgmtLeague, round: number, myClubId: string, myStrength: number, setup: MatchSetup | undefined, rng: Rng, forced?: { myGoals: number; oppGoals: number }, ai?: AiStrength): RoundOutcome {
  const out: RoundOutcome = { myFixture: null, myGoals: 0, oppGoals: 0, opponentId: null, home: false };
  for (const f of league.fixtures) {
    if (f.round !== round || f.hg !== null) continue;
    const mineHome = f.home === myClubId;
    const mineAway = f.away === myClubId;
    const hs = mineHome ? myStrength : (league.strengths[f.home] ?? 60) + (ai?.bonus(f.home) ?? 0) + rng.normal(0, 1.5);
    const as = mineAway ? myStrength : (league.strengths[f.away] ?? 60) + (ai?.bonus(f.away) ?? 0) + rng.normal(0, 1.5);
    let [hg, ag] = simulateScore(hs, as, rng, mineHome ? setup : ai?.setup(f.home), mineAway ? setup : ai?.setup(f.away));
    if (forced && (mineHome || mineAway)) [hg, ag] = mineHome ? [forced.myGoals, forced.oppGoals] : [forced.oppGoals, forced.myGoals];
    f.hg = hg;
    f.ag = ag;
    record(league, f.home, f.away, hg, ag);
    updateForm(league, f.home, hg, ag);
    updateForm(league, f.away, ag, hg);
    if (mineHome || mineAway) {
      out.myFixture = f;
      out.home = mineHome;
      out.myGoals = mineHome ? hg : ag;
      out.oppGoals = mineHome ? ag : hg;
      out.opponentId = mineHome ? f.away : f.home;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Coupes (élimination directe sur un match)
// ---------------------------------------------------------------------------

export const CUP_ROUND_NAMES = ['1er tour', 'Huitièmes', 'Quarts', 'Demi-finale', 'Finale'];
export const EUROPE_ROUND_NAMES = ['Barrages', 'Huitièmes', 'Quarts', 'Demi-finale', 'Finale'];

export function createKnockout(name: string, kind: MgmtKnockout['kind'], weeks: number[]): MgmtKnockout {
  return { name, kind, weeks, round: 0, alive: true, results: [], won: false };
}

// ---------------------------------------------------------------------------
// Coupes d'Europe : phase de groupes puis aller-retour
// ---------------------------------------------------------------------------

/** 6 journées de groupe, huitièmes, quarts et demies en aller-retour, finale sèche. */
export const EUROPE_MATCHES = 13;
const KO_TIERS = ['Huitièmes', 'Quarts', 'Demi-finale'];

export interface CupStage {
  kind: 'group' | 'leg1' | 'leg2' | 'single';
  label: string;
  /** Journée de groupe (1 à 6). */
  md?: number;
  /** Tour à élimination (0 : huitièmes… 3 : finale). */
  tier?: number;
}

/** Étape d'une coupe pour un index de match donné. */
export function cupStage(cup: MgmtKnockout, r = cup.round): CupStage {
  if (cup.format === 'groups') {
    if (r < 6) return { kind: 'group', label: `Groupe · J${r + 1}`, md: r + 1 };
    if (r >= 12) return { kind: 'single', label: 'Finale', tier: 3 };
    const tier = Math.floor((r - 6) / 2);
    const leg2 = (r - 6) % 2 === 1;
    return { kind: leg2 ? 'leg2' : 'leg1', label: `${KO_TIERS[tier] ?? 'Tour'} (${leg2 ? 'retour' : 'aller'})`, tier };
  }
  const names = cup.kind === 'europe' ? EUROPE_ROUND_NAMES : CUP_ROUND_NAMES;
  return { kind: 'single', label: names[Math.min(r + (names.length - cup.weeks.length), names.length - 1)] ?? `Tour ${r + 1}`, tier: r };
}

/** Tours franchis (objectifs, primes) : pour l'Europe, sortir des poules compte pour un. */
export function cupProgress(cup: MgmtKnockout): number {
  if (cup.format !== 'groups') return cup.won ? cup.weeks.length : cup.round;
  if (cup.won) return 5;
  if (cup.round < 6) return 0;
  return 1 + Math.floor((cup.round - 6) / 2);
}

/** Libellé d'un objectif de coupe selon le format. */
export function cupTargetLabel(cup: MgmtKnockout, target: number): string {
  if (cup.format !== 'groups') return `franchir ${target} tour(s)`;
  return target <= 1 ? 'sortir de la phase de groupes' : target === 2 ? 'atteindre les quarts de finale' : target === 3 ? 'atteindre les demi-finales' : 'atteindre la finale';
}

function emptyGroupRow(clubId: string): EuropeGroupRow {
  return { clubId, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
}

export function sortedGroup(g: EuropeGroup): EuropeGroupRow[] {
  return [...g.table].sort((a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf);
}

/** Tirage d'un groupe : trois clubs étrangers de pays différents (un cador, un égal, un plus faible). */
export function createEuropeCup(name: string, weeks: number[], myClubId: string, myStrength: number, countryCode: string, rng: Rng): MgmtKnockout {
  const used = new Set<string>([countryCode]);
  const clubs = [myClubId];
  for (const offset of [7, 1, -5]) {
    const pool = CLUBS.filter((c) => !clubs.includes(c.id) && !used.has(getLeague(c.leagueId).countryCode) && c.prestige >= 55 && !getLeague(c.leagueId).exotic && getLeague(c.leagueId).tier === 1);
    const scored = pool.map((c) => ({ c, d: Math.abs(c.avgGen - (myStrength + offset)) })).sort((a, b) => a.d - b.d).slice(0, 6);
    const pick = scored.length > 0 ? rng.pick(scored).c : rng.pick(CLUBS.filter((c) => !clubs.includes(c.id)));
    clubs.push(pick.id);
    used.add(getLeague(pick.leagueId).countryCode);
  }
  // Double aller-retour à 4 : (0-1, 2-3), (2-0, 3-1), (0-3, 1-2), puis les matchs retour.
  const pairs: Array<Array<[number, number]>> = [
    [[0, 1], [2, 3]],
    [[2, 0], [3, 1]],
    [[0, 3], [1, 2]],
  ];
  const fixtures: EuropeGroup['fixtures'] = [];
  pairs.forEach((md, i) => {
    for (const [h, a] of md) fixtures.push({ md: i + 1, home: clubs[h]!, away: clubs[a]!, hg: null, ag: null });
  });
  pairs.forEach((md, i) => {
    for (const [h, a] of md) fixtures.push({ md: i + 4, home: clubs[a]!, away: clubs[h]!, hg: null, ag: null });
  });
  return { name, kind: 'europe', weeks, round: 0, alive: true, results: [], won: false, format: 'groups', group: { clubs, table: clubs.map(emptyGroupRow), fixtures }, firstLeg: null };
}

function recordGroup(g: EuropeGroup, home: string, away: string, hg: number, ag: number): void {
  for (const [id, gf, ga] of [
    [home, hg, ag],
    [away, ag, hg],
  ] as const) {
    const r = g.table.find((x) => x.clubId === id);
    if (!r) continue;
    r.p++;
    r.gf += gf;
    r.ga += ga;
    if (gf > ga) {
      r.w++;
      r.pts += 3;
    } else if (gf === ga) {
      r.d++;
      r.pts++;
    } else r.l++;
  }
}

/** Clubs déjà affrontés en élimination directe dans cette coupe (anciennes sauvegardes : déduits des résultats). */
export function metOpponents(cup: MgmtKnockout): Set<string> {
  const out = new Set(cup.met ?? []);
  for (const line of cup.results) {
    if (line.startsWith('Groupe') || line.startsWith('Phase de groupes')) continue;
    const short = line.split(' contre ').pop()?.trim();
    if (!short) continue;
    const c = CLUBS.find((x) => x.shortName === short);
    if (c) out.add(c.id);
  }
  return out;
}

/** Adversaire et terrain du prochain match d'Europe (groupe : calendrier ; retour : même adversaire). */
export function europeDraw(cup: MgmtKnockout, myClubId: string, myStrength: number, countryCode: string, youth: boolean, rng: Rng): { opponentId: string; home: boolean } {
  const st = cupStage(cup);
  if (st.kind === 'group' && cup.group) {
    const f = cup.group.fixtures.find((x) => x.md === st.md && (x.home === myClubId || x.away === myClubId));
    if (f) return { opponentId: f.home === myClubId ? f.away : f.home, home: f.home === myClubId };
  }
  if (st.kind === 'leg2' && cup.firstLeg) return { opponentId: cup.firstLeg.opponentId, home: !cup.firstLeg.home };
  const exclude = new Set([...(cup.group?.clubs ?? []), ...metOpponents(cup), myClubId]);
  const target = myStrength + 3 + (st.tier ?? 0) * 2;
  const pool = CLUBS.filter((c) => !exclude.has(c.id) && getLeague(c.leagueId).countryCode !== countryCode && c.prestige >= 60);
  const scored = pool.map((c) => ({ id: c.id, d: Math.abs(baseStrength(c.id, youth) - target) })).sort((a, b) => a.d - b.d).slice(0, 8);
  return { opponentId: rng.pick(scored.length > 0 ? scored : [{ id: rng.pick(CLUBS).id, d: 0 }]).id, home: st.kind === 'single' ? rng.chance(0.5) : rng.chance(0.5) };
}

/** Un match nul doit-il être départagé aux tirs au but ? (coupes à un match, retour à égalité au cumul) */
export function cupNeedsPens(cup: MgmtKnockout | undefined, mine: number, theirs: number): boolean {
  if (!cup) return false;
  const st = cupStage(cup);
  if (st.kind === 'group' || st.kind === 'leg1') return false;
  if (st.kind === 'leg2') return !!cup.firstLeg && mine + cup.firstLeg.mine === theirs + cup.firstLeg.theirs;
  return mine === theirs;
}

/** Adversaire d'un tour de coupe : de plus en plus relevé. */
export function knockoutOpponent(cup: MgmtKnockout, countryCode: string, myClubId: string, myStrength: number, youth: boolean, rng: Rng): string {
  const target = myStrength - 6 + cup.round * 3 + (cup.kind === 'europe' ? 6 : 0);
  const met = metOpponents(cup);
  const pool = CLUBS.filter((c) => c.id !== myClubId && !met.has(c.id) && (cup.kind === 'europe' ? getLeague(c.leagueId).countryCode !== countryCode && c.prestige >= 62 : getLeague(c.leagueId).countryCode === countryCode));
  const scored = pool.map((c) => ({ id: c.id, d: Math.abs(baseStrength(c.id, youth) - target) })).sort((a, b) => a.d - b.d).slice(0, 8);
  return rng.pick(scored.length > 0 ? scored : [{ id: rng.pick(CLUBS).id, d: 0 }]).id;
}

/** Joue le tour de coupe prévu cette semaine. Renvoie un résumé ou null. */
/** Score imposé d'un tour de coupe joué en direct. */
export interface ForcedKnockout {
  opponentId: string;
  mine: number;
  theirs: number;
  pensWon?: boolean;
  pensScore?: string;
}

export interface KnockoutResult {
  text: string;
  /** Victoire (ou qualification aux tirs au but). */
  won: boolean;
  opponentId: string;
  score: string;
  trophy: boolean;
  mine: number;
  theirs: number;
  home: boolean;
  /** Séance de tirs au but disputée. */
  pens: boolean;
  /** Le tour est franchi (qualification) : primes, objectifs. */
  advanced: boolean;
  stage: CupStage;
}

export function playKnockout(cup: MgmtKnockout, week: number, myStrength: number, setup: MatchSetup | undefined, countryCode: string, myClubId: string, youth: boolean, rng: Rng, forced?: ForcedKnockout, ai?: AiStrength): KnockoutResult | null {
  if (!cup.alive || cup.won || cup.weeks[cup.round] !== week) return null;
  const st = cupStage(cup);
  const draw = cup.draw && cup.draw.week === week && (forced || st.kind === 'group' || st.kind === 'leg2' || !metOpponents(cup).has(cup.draw.opponentId)) ? cup.draw : null;
  const planned = cup.format === 'groups' && !draw ? europeDraw(cup, myClubId, myStrength, countryCode, youth, rng) : null;
  const opp = forced?.opponentId ?? draw?.opponentId ?? planned?.opponentId ?? knockoutOpponent(cup, countryCode, myClubId, myStrength, youth, rng);
  const oppStrength = baseStrength(opp, youth) + (ai?.bonus(opp) ?? 0) + rng.normal(0, 1.5);
  const oppSetup = ai?.setup(opp);
  const home = draw ? draw.home : planned ? planned.home : rng.chance(0.5);
  cup.draw = null;
  if (st.kind !== 'group' && !(cup.met ?? []).includes(opp)) cup.met = [...(cup.met ?? []), opp];
  let mine: number;
  let theirs: number;
  if (forced) {
    mine = forced.mine;
    theirs = forced.theirs;
  } else {
    const [hg, ag] = home ? simulateScore(myStrength, oppStrength, rng, setup, oppSetup) : simulateScore(oppStrength, myStrength, rng, oppSetup, setup);
    mine = home ? hg : ag;
    theirs = home ? ag : hg;
  }
  const oppName = getClub(opp).shortName;
  const base = { opponentId: opp, mine, theirs, home, stage: st, trophy: false };
  // Phase de groupes : on joue aussi l'autre match de la journée.
  if (st.kind === 'group' && cup.group) {
    const g = cup.group;
    const f = g.fixtures.find((x) => x.md === st.md && (x.home === myClubId || x.away === myClubId));
    if (f) {
      f.hg = home ? mine : theirs;
      f.ag = home ? theirs : mine;
      recordGroup(g, f.home, f.away, f.hg, f.ag);
    }
    for (const o of g.fixtures.filter((x) => x.md === st.md && x.home !== myClubId && x.away !== myClubId && x.hg === null)) {
      const hs = baseStrength(o.home, youth) + (ai?.bonus(o.home) ?? 0) + rng.normal(0, 1.5);
      const as = baseStrength(o.away, youth) + (ai?.bonus(o.away) ?? 0) + rng.normal(0, 1.5);
      const [hg, ag] = simulateScore(hs, as, rng, ai?.setup(o.home), ai?.setup(o.away));
      o.hg = hg;
      o.ag = ag;
      recordGroup(g, o.home, o.away, hg, ag);
    }
    const score = `${mine}–${theirs}`;
    cup.results.push(`${st.label} : ${score} contre ${oppName}`);
    cup.round++;
    const pos = sortedGroup(g).findIndex((r) => r.clubId === myClubId) + 1;
    let tail = ` ${pos}e du groupe.`;
    let advanced = false;
    if (st.md === 6) {
      if (pos <= 2) {
        advanced = true;
        tail = ` Qualifié pour les huitièmes (${pos}e du groupe) !`;
        cup.results.push(`Phase de groupes : ${pos}e, qualifié`);
      } else {
        cup.alive = false;
        tail = ` Éliminé : ${pos}e du groupe.`;
        cup.results.push(`Phase de groupes : ${pos}e, éliminé`);
      }
    }
    return { ...base, text: `${cup.name} — ${st.label} : ${score} contre ${getClub(opp).name}.${tail}`, won: mine > theirs, score, pens: false, advanced };
  }
  if (st.kind === 'leg1') {
    cup.firstLeg = { opponentId: opp, mine, theirs, home };
    const score = `${mine}–${theirs}`;
    cup.results.push(`${st.label} : ${score} contre ${oppName}`);
    cup.round++;
    return { ...base, text: `${cup.name} — ${st.label} : ${score} contre ${getClub(opp).name}. Tout se jouera au retour.`, won: mine > theirs, score, pens: false, advanced: false };
  }
  // Match à élimination (sec, ou retour avec cumul).
  const first = st.kind === 'leg2' ? cup.firstLeg : null;
  const aggMine = mine + (first?.mine ?? 0);
  const aggTheirs = theirs + (first?.theirs ?? 0);
  let won = aggMine > aggTheirs;
  let suffix = '';
  const pens = aggMine === aggTheirs;
  if (pens) {
    won = forced?.pensWon ?? rng.chance(clamp(0.5 + (myStrength - oppStrength) / 60, 0.25, 0.75));
    suffix = won ? ` (t.a.b. gagnés${forced?.pensScore ? ` ${forced.pensScore}` : ''})` : ` (t.a.b. perdus${forced?.pensScore ? ` ${forced.pensScore}` : ''})`;
  }
  const agg = first ? ` · cumul ${aggMine}–${aggTheirs}` : '';
  const score = `${mine}–${theirs}${suffix}`;
  cup.results.push(`${st.label} : ${score}${agg} contre ${oppName}`);
  cup.firstLeg = null;
  let trophy = false;
  if (won) {
    cup.round++;
    if (cup.round >= cup.weeks.length) {
      cup.won = true;
      cup.alive = false;
      trophy = true;
    }
  } else cup.alive = false;
  return { ...base, trophy, text: `${cup.name} — ${st.label} : ${score}${agg} contre ${getClub(opp).name}.${trophy ? ' TROPHÉE !' : won ? ' Qualifié !' : ' Éliminé.'}`, won, score, pens, advanced: won };
}

// ---------------------------------------------------------------------------
// Effectif : moral, buteurs, blessures, mercato
// ---------------------------------------------------------------------------

const SCORER_WEIGHT: Record<string, number> = { ATT: 5, MIL: 2, DEF: 0.6, GK: 0 };

const ASSIST_WEIGHT: Record<string, number> = { ATT: 3, MIL: 4, DEF: 1, GK: 0.1 };

export interface AfterMatchOptions {
  /** Buteurs imposés (match joué en direct). */
  scorerIds?: string[];
  /** Usure physique supplémentaire (philosophie, intensité). */
  fatigue?: number;
  /** Multiplicateur du risque de blessure. */
  injuryMult?: number;
  /** Buts encaissés (note des défenseurs). */
  conceded?: number;
  /** Match joué en direct : passeurs, joueurs entrés, notes et blessures imposés. */
  assistIds?: string[];
  playedIds?: string[];
  ratings?: Record<string, number>;
  injuries?: Record<string, number>;
  /** Rempli au passage : qui a joué, marqué, fait la passe, avec quelle note (statistiques). */
  report?: MatchReport;
  /** Remplaçants du jour : en match simulé, 3 à 5 entrent en jeu ; les autres ronchonnent moins que les non-convoqués. */
  benchIds?: string[];
}

export interface MatchReport {
  played: Array<{ id: string; rating: number }>;
  scorerIds: string[];
  assistIds: string[];
}

/** Tire un buteur du onze, pondéré par le poste. */
export function pickScorer(xi: MgmtPlayer[], rng: Rng): MgmtPlayer | null {
  const weights = xi.map((p) => SCORER_WEIGHT[getPositionInfo(p.position).group] ?? 1);
  if (xi.length === 0 || weights.every((w) => w === 0)) return null;
  return rng.weighted(xi, weights);
}

/** Onze effectivement aligné (titulaires valides, complété si besoin). */
export function fieldedXI(club: MgmtClub): MgmtPlayer[] {
  return assignXI(club.squad, club.formation, true)
    .map((x) => x.player)
    .filter((p): p is MgmtPlayer => !!p);
}

/** Met à jour l'effectif après un match de ton club ; renvoie les buteurs. */
export function afterMatchSquad(club: MgmtClub, goals: number, result: 'win' | 'draw' | 'loss', rng: Rng, opts: AfterMatchOptions = {}): string[] {
  const fielded = fieldedXI(club);
  const live = !!opts.playedIds;
  // Match simulé : l'adjoint fait entrer 3 à 5 remplaçants du banc en seconde période.
  const subsIn: MgmtPlayer[] = [];
  if (!live && opts.benchIds && opts.benchIds.length > 0) {
    const bench = opts.benchIds.map((id) => club.squad.find((p) => p.id === id)).filter((p): p is MgmtPlayer => !!p && p.injuredWeeks === 0 && getPositionInfo(p.position).group !== 'GK');
    const n = Math.min(bench.length, rng.int(3, 5));
    for (let i = 0; i < n; i++) {
      const p = rng.weighted(bench, bench.map((b) => Math.max(1, b.gen - club.strength + 10) * (getPositionInfo(b.position).group === 'ATT' ? 1.3 : 1)));
      bench.splice(bench.indexOf(p), 1);
      subsIn.push(p);
    }
  }
  const xi = opts.playedIds ? opts.playedIds.map((id) => club.squad.find((p) => p.id === id)).filter((p): p is MgmtPlayer => !!p) : fielded;
  const scorers: string[] = [];
  const scorerPlayers: MgmtPlayer[] = [];
  for (let g = 0; g < goals; g++) {
    const forcedId = opts.scorerIds?.[g];
    const p = (forcedId ? club.squad.find((x) => x.id === forcedId) : null) ?? pickScorer(subsIn.length > 0 && rng.chance(0.18) ? subsIn : xi, rng);
    if (!p) break;
    p.goals++;
    scorerPlayers.push(p);
    opts.report?.scorerIds.push(p.id);
    scorers.push(p.name.split(' ').slice(-1)[0] ?? p.name);
    const mates = xi.filter((m) => m.id !== p.id);
    if (live) {
      const a = opts.assistIds?.[g] ? club.squad.find((x) => x.id === opts.assistIds?.[g]) : null;
      if (a) {
        a.assists = (a.assists ?? 0) + 1;
        opts.report?.assistIds.push(a.id);
      }
    } else if (mates.length > 0 && rng.chance(0.75)) {
      const a = rng.weighted(mates, mates.map((m) => ASSIST_WEIGHT[getPositionInfo(m.position).group] ?? 1));
      a.assists = (a.assists ?? 0) + 1;
      opts.report?.assistIds.push(a.id);
    }
  }
  const delta = result === 'win' ? 3 : result === 'loss' ? -4 : 0;
  // Le moral revient doucement vers la normale : une série ne gonfle pas le vestiaire à l'infini.
  for (const p of club.squad) p.morale = p.morale + (68 - p.morale) * 0.05;
  const ids = new Set(xi.map((p) => p.id));
  const conceded = opts.conceded ?? 0;
  for (const p of club.squad) {
    if (p.injuredWeeks > 0) p.injuredWeeks--;
    if (ids.has(p.id)) {
      p.apps++;
      p.morale = clamp(p.morale + delta + (club.talk === 'demand' && p.morale < 55 ? -3 : 0), 10, 100);
      p.fitness = clamp((p.fitness ?? 100) - (10 + (opts.fatigue ?? 0) + (club.pressing ? 3 : 0)), 20, 100);
      const tired = (p.fitness ?? 100) < 55 ? 1.8 : 1;
      if (!live && rng.chance((club.pressing ? 0.03 : 0.02) * (opts.injuryMult ?? 1) * tired)) p.injuredWeeks = rng.int(1, 6);
      if (opts.injuries?.[p.id]) p.injuredWeeks = Math.max(p.injuredWeeks, opts.injuries[p.id] ?? 0);
      // Note du match (forme) : résultat, buts, solidité défensive.
      const group = getPositionInfo(p.position).group;
      const goalsBy = scorerPlayers.filter((s) => s.id === p.id).length;
      const rating = opts.ratings?.[p.id] ?? clamp(6.2 + (result === 'win' ? 0.6 : result === 'loss' ? -0.6 : 0) + goalsBy * 0.9 + ((group === 'DEF' || group === 'GK') && conceded === 0 ? 0.6 : 0) - ((group === 'DEF' || group === 'GK') ? conceded * 0.25 : 0) + rng.normal(0, 0.45), 3.5, 10);
      p.form = Math.round(((p.form ?? 6.5) * 0.6 + rating * 0.4) * 10) / 10;
      opts.report?.played.push({ id: p.id, rating: Math.round(rating * 10) / 10 });
    } else if (subsIn.includes(p)) {
      // Entré en cours de match : un peu de temps de jeu, un peu de fatigue.
      p.apps++;
      p.morale = clamp(p.morale + delta * 0.6 + 0.4, 10, 100);
      p.fitness = clamp((p.fitness ?? 100) - 4, 20, 100);
      const goalsBy = scorerPlayers.filter((s) => s.id === p.id).length;
      const rating = clamp(6.3 + (result === 'win' ? 0.3 : result === 'loss' ? -0.3 : 0) + goalsBy * 0.9 + rng.normal(0, 0.35), 3.5, 10);
      p.form = Math.round(((p.form ?? 6.5) * 0.75 + rating * 0.25) * 10) / 10;
      opts.report?.played.push({ id: p.id, rating: Math.round(rating * 10) / 10 });
    } else if (opts.benchIds?.includes(p.id)) {
      // Sur le banc sans entrer : frustrant, mais il fait partie du groupe.
      p.morale = clamp(p.morale - (p.gen >= club.strength ? 0.7 : 0.2) + delta * 0.25, 10, 100);
    } else p.morale = clamp(p.morale - (opts.benchIds ? (p.gen >= club.strength - 1 ? 1.8 : 0.5) : p.gen >= club.strength ? 1.2 : 0.3) + delta * 0.25, 10, 100);
  }
  return scorers;
}

/** Joueurs disponibles au mercato, adaptés au niveau du club. */
export function generateMarket(club: MgmtClub, youth: boolean, rng: Rng, count = 10): MgmtMarketPlayer[] {
  const nation = countryOfClub(club.clubId);
  const out: MgmtMarketPlayer[] = [];
  for (let i = 0; i < count; i++) {
    const age = youth ? rng.int(16, 18) : rng.int(19, 31);
    const gen = club.strength + rng.int(-6, 7);
    const pos = rng.pick(SQUAD_TEMPLATE);
    const p = generateMgmtPlayer(rng, rng.chance(0.6) ? nation : rng.pick(['BRA', 'ARG', 'SEN', 'POR', 'NED', 'CIV', 'ESP', 'SRB']), pos, gen, age);
    const fee = youth ? Math.round(playerValue(gen, age) * 0.15) : playerValue(gen, age);
    out.push({ ...p, fee });
  }
  return out.sort((a, b) => b.gen - a.gen);
}

export function buyPlayer(club: MgmtClub, playerId: string): string {
  const idx = club.market.findIndex((p) => p.id === playerId);
  const target = club.market[idx];
  if (!target) return 'Joueur introuvable.';
  if (club.squad.length >= 32) return 'Effectif complet (32 joueurs maximum).';
  if (target.fee > club.budget) return 'Budget transferts insuffisant.';
  club.budget -= target.fee;
  club.market.splice(idx, 1);
  const { fee, ...player } = target;
  club.squad.push({ ...player, contractYears: Math.max(2, player.contractYears), morale: 75, starter: false });
  return `${player.name} signe pour ${fee.toLocaleString('fr-FR')} € !`;
}

export function sellPlayer(club: MgmtClub, playerId: string, rng: Rng): string {
  const idx = club.squad.findIndex((p) => p.id === playerId);
  const p = club.squad[idx];
  if (!p) return 'Joueur introuvable.';
  if (club.squad.length <= 16) return 'Effectif trop court pour vendre (16 joueurs minimum).';
  const fee = Math.round((playerValue(p.gen, p.age) * rng.float(0.8, 1.1)) / 1000) * 1000;
  club.budget += fee;
  club.squad.splice(idx, 1);
  return `${p.name} est vendu ${fee.toLocaleString('fr-FR')} €.`;
}

export interface AgeSquadOptions {
  /** Chance qu'un joueur en fin de contrat (non prolongé par l'entraîneur) re-signe de lui-même. */
  renewChance?: number;
  /** Bonus de potentiel des recrues du centre de formation. */
  intakeBonus?: number;
  /** Nombre de recrues supplémentaires du centre. */
  extraIntake?: number;
  /** Pas de montée automatique : un vrai centre de formation est géré à part. */
  noIntake?: boolean;
}

/** Fin de saison de l'effectif : vieillissement, progression, contrats, centre de formation. */
export function ageSquad(club: MgmtClub, youth: boolean, rng: Rng, opts: AgeSquadOptions = {}): string[] {
  const notes: string[] = [];
  const keep: MgmtPlayer[] = [];
  for (const p of club.squad) {
    p.age++;
    p.goals = 0;
    p.apps = 0;
    p.assists = 0;
    p.fitness = 100;
    if (p.leaving) {
      notes.push(`${p.name} quitte le club en fin de contrat.`);
      continue;
    }
    const room = p.potential - p.gen;
    if (p.age <= 23) p.gen = clamp(p.gen + Math.round(room * rng.float(0.2, 0.45)), 30, p.potential);
    else if (p.age <= 29) p.gen = clamp(p.gen + rng.int(0, room > 0 ? 2 : 0), 30, p.potential);
    else p.gen = clamp(p.gen - rng.int(1, p.age >= 33 ? 4 : 2), 30, 99);
    p.contractYears--;
    if (youth && p.age >= 20) {
      notes.push(`${p.name} quitte les U19 (trop âgé).`);
      continue;
    }
    if (p.age >= 36) {
      notes.push(`${p.name} prend sa retraite.`);
      continue;
    }
    if (p.contractYears <= 0) {
      if (p.gen >= club.strength - 3 && p.age <= 32 && rng.chance(opts.renewChance ?? 1)) {
        p.contractYears = rng.int(2, 4);
        p.weeklyWage = playerWage(p.gen);
      } else {
        notes.push(`${p.name} n'est pas prolongé et quitte le club.`);
        continue;
      }
    }
    keep.push(p);
  }
  club.squad = keep;
  // Centre de formation : 2 à 4 jeunes
  const nation = countryOfClub(club.clubId);
  // Le centre de formation ne fait monter que s'il reste de la place (32 joueurs au maximum).
  const intake = opts.noIntake ? 0 : Math.min(rng.int(2, 4) + (opts.extraIntake ?? 0), Math.max(0, 32 - club.squad.length));
  for (let i = 0; i < intake; i++) {
    const p = generateMgmtPlayer(rng, nation, rng.pick(SQUAD_TEMPLATE), club.strength - rng.int(8, 14), youth ? 16 : 17);
    p.potential = clamp(p.potential + rng.int(0, 8) + (opts.intakeBonus ?? 0), p.gen, 94);
    p.homegrown = true;
    club.squad.push(p);
    notes.push(`Centre de formation : ${p.name} (${p.position}, ${p.age} ans, GEN ${p.gen}) intègre le groupe.`);
  }
  // Compléter jusqu'à 22 joueurs
  while (club.squad.length < 22) club.squad.push(generateMgmtPlayer(rng, nation, rng.pick(SQUAD_TEMPLATE), club.strength + rng.int(-5, 2), youth ? rng.int(16, 18) : rng.int(20, 30)));
  club.strength = squadStrength(club);
  autoSelect(club.squad, club.formation);
  return notes;
}

/** Force moyenne des 11 meilleurs joueurs. */
export function squadStrength(club: MgmtClub): number {
  const xi = assignXI(club.squad, club.formation, false);
  return Math.round(xi.reduce((s, x) => s + x.rating, 0) / 11);
}

/** Les championnats du pays, du plus haut au plus bas. */
export function countryLeagues(countryCode: string): string[] {
  return LEAGUES.filter((l) => l.countryCode === countryCode)
    .sort((a, b) => a.tier - b.tier)
    .map((l) => l.id);
}
