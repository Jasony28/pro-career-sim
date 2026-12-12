import type { Career, CreationInput, ScenarioId } from '../store/types';
import { SCENARIOS } from '../data/dynasty';
import { CLUBS, getClub } from '../data/clubs';
import { getLeague, LEAGUES } from '../data/leagues';
import { computeGen, keyAttributes } from './progression';
import { referenceWeeklyWage } from './transferEngine';
import { clamp } from './random';
import { clubLeagueId, leaguePosition } from './world';

// ============================================================================
// Scénarios de défi (v3) : Rédemption, L'Impossible, Opération Maintien.
// ============================================================================

function countryOf(code: string): string {
  return LEAGUES.some((l) => l.countryCode === code) ? code : 'FRA';
}

/** Club imposé par le scénario (le choix du joueur est remplacé). */
export function scenarioClub(input: CreationInput): string {
  const country = countryOf(input.nationality);
  const leagues = LEAGUES.filter((l) => l.countryCode === country);
  switch (input.scenario) {
    case 'redemption': {
      const tier2 = leagues.find((l) => l.tier === 2) ?? LEAGUES.find((l) => l.tier === 2);
      const clubs = CLUBS.filter((c) => c.leagueId === tier2?.id).sort((a, b) => a.prestige - b.prestige);
      return clubs[Math.floor(clubs.length / 2)]?.id ?? input.clubId;
    }
    case 'impossible': {
      const lowest = [...leagues].sort((a, b) => b.tier - a.tier)[0];
      const clubs = CLUBS.filter((c) => c.leagueId === lowest?.id).sort((a, b) => a.avgGen - b.avgGen);
      return clubs[0]?.id ?? input.clubId;
    }
    case 'survival': {
      const top = leagues.find((l) => l.tier === 1 && !l.exotic) ?? LEAGUES.find((l) => l.id === 'fr1');
      const clubs = CLUBS.filter((c) => c.leagueId === top?.id).sort((a, b) => a.avgGen - b.avgGen);
      return clubs[0]?.id ?? input.clubId;
    }
    default:
      return input.clubId;
  }
}

/** Applique les conditions de départ du scénario à une carrière fraîchement créée. */
export function applyScenario(career: Career, id: ScenarioId): void {
  const p = career.player;
  const def = SCENARIOS[id];
  const club = getClub(career.clubId);
  if (id === 'redemption') {
    p.age = 27;
    const target = 74;
    const keys = keyAttributes(p.position, 12);
    for (let i = 0; i < 40 && computeGen(p.attributes, p.position) < target; i++) for (const k of keys) p.attributes[k] = clamp(p.attributes[k] + 1, 1, 92);
    p.attributes.pace = clamp(p.attributes.pace - 4, 1, 99);
    p.attributes.stamina = clamp(p.attributes.stamina - 4, 1, 99);
    p.potential = computeGen(p.attributes, p.position) + 5;
    p.gauges.morale = 35;
    p.gauges.reputation = 45;
    p.relations.media = 20;
    p.relations.fans = 30;
    p.discipline = 40;
    p.squadStatus = 'rotation';
  } else if (id === 'impossible') {
    p.gauges.reputation = 5;
    p.relations.coach = 45;
  } else {
    p.age = 24;
    const target = Math.max(66, club.avgGen - 2);
    const keys = keyAttributes(p.position, 12);
    for (let i = 0; i < 40 && computeGen(p.attributes, p.position) < target; i++) for (const k of keys) p.attributes[k] = clamp(p.attributes[k] + 1, 1, 90);
    p.potential = Math.max(p.potential, computeGen(p.attributes, p.position) + 6);
    p.squadStatus = 'starter';
    p.gauges.reputation = 35;
  }
  const gen = computeGen(p.attributes, p.position);
  career.seasonGenStart = gen;
  career.seasonAttributesStart = { ...career.player.attributes };
  career.contract.weeklyWage = referenceWeeklyWage({ gen, age: p.age, club });
  career.scenario = {
    id,
    startYear: career.clock.year,
    deadlineYear: id === 'impossible' ? career.clock.year + (35 - p.age) : career.clock.year + def.seasons - 1,
    status: 'active',
    clubId: career.clubId,
  };
}

/** Vérification hebdomadaire des objectifs atteints en cours de saison. */
export function checkScenario(career: Career): string | null {
  const s = career.scenario;
  if (!s || s.status !== 'active') return null;
  if (s.id === 'redemption') {
    const big = getClub(career.clubId).prestige >= 75;
    if (big || career.national.caps > 0) {
      s.status = 'success';
      return `DÉFI RÉUSSI — Rédemption : ${big ? `tu as rejoint ${getClub(career.clubId).name}` : 'tu as retrouvé la sélection nationale'} !`;
    }
  }
  if (s.id === 'impossible' && career.trophies.some((t) => t.kind === 'europe' && /champions/i.test(t.name))) {
    s.status = 'success';
    return 'DÉFI RÉUSSI — L\'Impossible : tu as soulevé la Ligue des Champions !';
  }
  return null;
}

/** Bilan de fin de saison (à appeler avant le passage à la saison suivante). */
export function endSeasonScenario(career: Career): string | null {
  const s = career.scenario;
  if (!s || s.status !== 'active') return null;
  const year = career.clock.year;
  if (s.id === 'survival') {
    const leagueId = clubLeagueId(career, s.clubId);
    const size = getLeague(leagueId).teamCount;
    const pos = leaguePosition(career, s.clubId);
    if (pos !== null && pos <= size - 3) {
      s.status = 'success';
      return `DÉFI RÉUSSI — Opération Maintien : ${getClub(s.clubId).name} se maintient (${pos}e) !`;
    }
    s.status = 'failed';
    return `Défi échoué — Opération Maintien : ${getClub(s.clubId).name} est relégué${pos ? ` (${pos}e)` : ''}.`;
  }
  if (s.id === 'impossible' && career.flags[`europeWin_${year}`] === 2) {
    s.status = 'success';
    return 'DÉFI RÉUSSI — L\'Impossible : tu as soulevé la Ligue des Champions !';
  }
  if (year >= s.deadlineYear) {
    s.status = 'failed';
    return `Défi échoué — ${SCENARIOS[s.id].name} : l'objectif n'a pas été atteint à temps.`;
  }
  return null;
}
