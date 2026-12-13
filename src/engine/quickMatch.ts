import type { Career, Fixture, FixtureResult, Position, SquadStatus } from '../store/types';
import { getClub } from '../data/clubs';
import { getTrait } from '../data/traits';
import { getPositionInfo } from './progression';
import { clamp, Rng } from './random';
import { myTeamStrength, opponentStrength } from './teams';
import { isBigMatch, isKnockout } from './calendar';
import { nationalStartProbability } from './national';
import { getWeather } from '../data/conditions';
import { composurePenalty, matchConditions } from './conditions';
import { tacticalStartFactor } from './tactics';

/**
 * Résolution rapide d'un match du club (sans moments clés).
 * Utilisée pour la simulation accélérée des semaines et en mode « Instantané ».
 */

export function poisson(lambda: number, rng: Rng): number {
  const limit = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng.next();
  } while (p > limit && k < 12);
  return k - 1;
}

// Part des buts de l'équipe marqués par le joueur (qualité 1). Calibrée sur 20 carrières : un buteur star ≈ 0,8 but/match au pic, ≈ 0,6 sur une carrière.
const GOAL_SHARE: Record<Position, number> = { BU: 0.22, AG: 0.15, AD: 0.15, MOC: 0.12, MC: 0.08, MDC: 0.045, DG: 0.035, DD: 0.035, DC: 0.045, G: 0 };
const ASSIST_SHARE: Record<Position, number> = { BU: 0.12, AG: 0.2, AD: 0.2, MOC: 0.26, MC: 0.14, MDC: 0.07, DG: 0.12, DD: 0.12, DC: 0.03, G: 0.01 };

const START_PROB: Record<'league' | 'cup', Record<SquadStatus, number>> = {
  league: { reserve: 0, substitute: 0.08, rotation: 0.5, starter: 0.93, star: 1 },
  cup: { reserve: 0.1, substitute: 0.35, rotation: 0.65, starter: 0.8, star: 0.9 },
};
const SUB_PROB: Record<'league' | 'cup', Record<SquadStatus, number>> = {
  league: { reserve: 0.1, substitute: 0.55, rotation: 0.6, starter: 0.9, star: 1 },
  cup: { reserve: 0.3, substitute: 0.6, rotation: 0.7, starter: 0.9, star: 1 },
};

/** Multiplicateur combiné d'un effet de trait (produit des traits actifs). */
export function traitMult(career: Career, key: 'injuryRiskMult' | 'cardRiskMult' | 'recoveryMult' | 'staminaDrainMult' | 'fansGainMult' | 'ratingVarianceMult' | 'wageDemandMult'): number {
  return career.player.traits.reduce((m, id) => m * (getTrait(id).effects[key] ?? 1), 1);
}

/** Somme d'un modificateur additif de trait. */
export function traitMod(career: Career, key: 'bigMatchMod' | 'finishingMod' | 'passingMod' | 'setPieceMod' | 'captaincyBonus'): number {
  return career.player.traits.reduce((s, id) => s + (getTrait(id).effects[key] ?? 0), 0);
}

export type Participation =
  | { kind: 'absent'; absence: string }
  | { kind: 'start'; minutes: number }
  | { kind: 'sub'; minutes: number };

/** Décide si le joueur est titulaire, entre en jeu ou reste absent (blessure, suspension, choix du coach). */
export function decideParticipation(career: Career, fixture: Fixture, rng: Rng): Participation {
  const { player } = career;
  const official = fixture.kind !== 'friendly';
  if (player.injury) return { kind: 'absent', absence: `Blessé (${player.injury.name})` };
  if (official && player.suspension > 0) return { kind: 'absent', absence: 'Suspendu' };
  if (fixture.kind === 'national') {
    const p = nationalStartProbability(career);
    if (rng.chance(p.start)) return { kind: 'start', minutes: rng.chance(0.3) ? rng.int(60, 85) : 90 };
    if (rng.chance(p.sub)) return { kind: 'sub', minutes: rng.int(10, 30) };
    return { kind: 'absent', absence: 'Sur le banc de la sélection' };
  }
  if (fixture.kind === 'friendly') {
    return rng.chance(0.6) ? { kind: 'start', minutes: rng.int(45, 75) } : { kind: 'sub', minutes: rng.int(30, 45) };
  }
  const k: 'league' | 'cup' = fixture.kind === 'cup' ? 'cup' : 'league';
  let startP = START_PROB[k][player.squadStatus];
  if (player.gauges.energy < 35) startP *= 0.4;
  startP *= tacticalStartFactor(career);
  if (rng.chance(startP)) return { kind: 'start', minutes: rng.chance(0.25) ? rng.int(60, 85) : 90 };
  if (rng.chance(SUB_PROB[k][player.squadStatus] * (player.gauges.energy < 35 ? 0.6 : 1))) return { kind: 'sub', minutes: rng.int(8, 30) };
  return { kind: 'absent', absence: player.squadStatus === 'reserve' ? 'Non convoqué (réserve)' : 'Sur le banc, pas entré en jeu' };
}

/** Résolution rapide d'un match. « forced » impose une participation déjà décidée (absence, entrée…). */
export function resolveFixture(career: Career, fixture: Fixture, gen: number, rng: Rng, forced?: Participation): FixtureResult {
  const { player } = career;
  const club = getClub(career.clubId);
  const group = getPositionInfo(player.position).group;

  // ------------------------------------------------------------ Score
  const damp = fixture.kind === 'friendly' ? 0.6 : 1;
  const conditions = matchConditions(career, fixture);
  const weather = getWeather(conditions.weather);
  const my = myTeamStrength(career, fixture) + (fixture.home ? 2 : 0);
  const oppGen = opponentStrength(career, fixture);
  const them = oppGen + (fixture.home ? 0 : 2);
  const lambdaFor = clamp(1.35 * Math.exp(((my - them) / 14) * damp), 0.25, 3.6);
  const lambdaAgainst = clamp(1.35 * Math.exp(((them - my) / 14) * damp), 0.25, 3.6);
  const goalsFor = poisson(lambdaFor * weather.goalMult, rng);
  const goalsAgainst = poisson(lambdaAgainst * weather.goalMult, rng);
  let penalties: FixtureResult['penalties'] = null;
  if (isKnockout(fixture) && goalsFor === goalsAgainst) {
    penalties = rng.chance(clamp(0.5 + (my - them) / 100, 0.25, 0.75)) ? 'won' : 'lost';
  }

  const base: FixtureResult = {
    goalsFor,
    goalsAgainst,
    penalties,
    played: false,
    started: false,
    minutes: 0,
    goals: 0,
    assists: 0,
    rating: null,
    yellow: false,
    red: false,
    motm: false,
    absence: null,
    weather: conditions.weather,
  };

  // ------------------------------------------------------------ Participation
  const part = forced ?? decideParticipation(career, fixture, rng);
  if (part.kind === 'absent') return { ...base, absence: part.absence };
  const started = part.kind === 'start';
  let minutes = part.minutes;

  // ------------------------------------------------------------ Contribution
  const share = minutes / 90;
  const quality = clamp(Math.pow(gen / Math.max(40, fixture.kind === 'national' ? my : club.avgGen), 2), 0.5, 1.45) * (0.85 + player.gauges.form / 333);
  const goalShare = GOAL_SHARE[player.position] * (1 + traitMod(career, 'finishingMod') * 2.5);
  const assistShare = ASSIST_SHARE[player.position] * (1 + traitMod(career, 'passingMod') * 2.5);
  let goals = 0;
  let assists = 0;
  for (let g = 0; g < goalsFor; g++) {
    if (rng.chance(clamp(goalShare * quality * share, 0, 0.45))) goals++;
    else if (rng.chance(clamp(assistShare * quality * share, 0, 0.7))) assists++;
  }

  // ------------------------------------------------------------ Cartons
  const disciplineFactor = 1 + (50 - player.discipline) / 100;
  const cardMult = traitMult(career, 'cardRiskMult') * disciplineFactor * share * weather.foulMult;
  const yellowBase = group === 'DEF' || player.position === 'MDC' ? 0.16 : 0.09;
  const red = rng.chance(0.012 * cardMult);
  const yellow = !red && rng.chance(yellowBase * cardMult);
  if (red && minutes > 30) minutes = rng.int(Math.max(10, minutes - 60), minutes - 5);

  // ------------------------------------------------------------ Note
  const won = goalsFor > goalsAgainst || penalties === 'won';
  const lost = goalsFor < goalsAgainst || penalties === 'lost';
  let rating = 6.3 + goals * 0.9 + assists * 0.55 + (won ? 0.35 : lost ? -0.35 : 0) + (gen - oppGen) / 25;
  const cleanSheet = goalsAgainst === 0 && minutes >= 60;
  if ((group === 'DEF' || group === 'GK') && cleanSheet) rating += 0.6;
  if (group === 'GK' || player.position === 'DC') rating -= 0.25 * goalsAgainst;
  if (player.gauges.energy < 35) rating -= 0.4;
  if (red) rating -= 1.5;
  rating -= composurePenalty(career, conditions.hostility) / 40;
  if (isBigMatch(fixture)) rating += traitMod(career, 'bigMatchMod') * 5;
  const sd = 0.55 * (1.3 - player.attributes.consistency / 200) * traitMult(career, 'ratingVarianceMult');
  rating += rng.normal(0, sd);
  if (minutes < 30) rating = 6.3 + (rating - 6.3) * 0.5;
  rating = Math.round(clamp(rating, 3, 10) * 10) / 10;

  const motm = !lost && (rating >= 8.8 || (rating >= 8 && (goals > 0 || cleanSheet) && rng.chance(0.7)));

  return { ...base, played: true, started, minutes, goals, assists, rating, yellow, red, motm };
}
