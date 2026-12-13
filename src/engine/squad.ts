import type { ClubDef, ContractRole, Position, Rival, SquadStatus } from '../store/types';
import { getLeague } from '../data/leagues';
import { NATIONS, getNation } from '../data/nations';
import { NAME_POOLS } from '../data/names';
import { clamp, Rng } from './random';

export const SQUAD_STATUS_ORDER: SquadStatus[] = ['reserve', 'substitute', 'rotation', 'starter', 'star'];

export const SQUAD_STATUS_LABELS: Record<SquadStatus, string> = {
  reserve: 'Réserve',
  substitute: 'Remplaçant',
  rotation: 'Rotation',
  starter: 'Titulaire',
  star: 'Star / Capitaine',
};

export const SQUAD_STATUS_COLORS: Record<SquadStatus, string> = {
  reserve: 'bg-slate-600 text-slate-100',
  substitute: 'bg-amber-500/20 text-amber-300',
  rotation: 'bg-sky-500/20 text-sky-300',
  starter: 'bg-emerald-500/20 text-emerald-300',
  star: 'bg-amber-400 text-slate-900',
};

/** Temps de jeu attendu (part des matchs) selon le statut. */
export const STATUS_PLAYING_TIME: Record<SquadStatus, string> = {
  reserve: 'Matchs avec la réserve, rares apparitions',
  substitute: 'Entrées en jeu en fin de match',
  rotation: 'Environ un match sur deux',
  starter: 'Titulaire indiscutable',
  star: 'Pilier absolu de l\'équipe',
};

export function statusToContractRole(status: SquadStatus): ContractRole {
  switch (status) {
    case 'reserve':
      return 'Jeune / Réserve';
    case 'substitute':
      return 'Remplaçant';
    case 'rotation':
      return 'Rotation';
    case 'starter':
      return 'Titulaire';
    case 'star':
      return 'Joueur clé';
  }
}

/** Pays de la ligue → code nation pour les noms générés. */
export function leagueNationCode(club: ClubDef): string {
  return getLeague(club.leagueId).countryCode;
}

export function generatePersonName(nationCode: string, rng: Rng): { firstName: string; lastName: string } {
  const pool = NAME_POOLS[getNation(nationCode).namePool];
  return { firstName: rng.pick(pool.first), lastName: rng.pick(pool.last) };
}

/**
 * Génère 1 à 2 concurrents directs au poste du joueur.
 * Les grands clubs (prestige ≥ 60) alignent systématiquement deux concurrents.
 */
export function generateRivals(club: ClubDef, position: Position, rng: Rng): Rival[] {
  const count = club.prestige >= 60 ? 2 : rng.chance(0.5) ? 2 : 1;
  const localNation = leagueNationCode(club);
  const rivals: Rival[] = [];
  for (let i = 0; i < count; i++) {
    const nationality = rng.chance(0.6) ? localNation : rng.pick(NATIONS).code;
    const { firstName, lastName } = generatePersonName(nationality, rng);
    const isFirstChoice = i === 0;
    const gen = clamp(club.avgGen + (isFirstChoice ? rng.int(1, 5) : rng.int(-5, 1)), 40, 94);
    rivals.push({
      id: rng.id('riv'),
      firstName,
      lastName,
      nationality,
      age: isFirstChoice ? rng.int(23, 31) : rng.int(19, 29),
      position,
      gen,
      form: rng.int(50, 75),
      relation: rng.int(40, 60),
      injuredWeeks: 0,
    });
  }
  return rivals.sort((a, b) => b.gen - a.gen);
}

/** Score de hiérarchie d'un concurrent (GEN + forme). */
export function rivalScore(rival: Rival): number {
  return rival.gen + (rival.form - 50) / 20;
}

/** Score de hiérarchie du joueur (GEN + forme + confiance du coach). */
export function playerHierarchyScore(gen: number, form: number, coachRelation: number): number {
  return gen + (form - 50) / 20 + (coachRelation - 50) / 10;
}

/**
 * Détermine le statut dans l'effectif à partir de l'écart avec le niveau du club
 * et du nombre de concurrents mieux placés.
 */
export function computeSquadStatus(params: {
  gen: number;
  form: number;
  coachRelation: number;
  reputation: number;
  clubAvgGen: number;
  rivals: Rival[];
}): SquadStatus {
  const { gen, form, coachRelation, reputation, clubAvgGen, rivals } = params;
  const diff = gen - clubAvgGen;
  if (diff <= -12) return 'reserve';
  const myScore = playerHierarchyScore(gen, form, coachRelation);
  const ahead = rivals.filter((r) => rivalScore(r) > myScore).length;
  if (ahead === 0) {
    return diff >= 6 && reputation >= 55 && coachRelation >= 65 ? 'star' : 'starter';
  }
  if (ahead === 1) return diff >= -4 ? 'rotation' : 'substitute';
  return diff <= -8 ? 'reserve' : 'substitute';
}
