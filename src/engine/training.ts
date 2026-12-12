import type { AttributeKey, Career, Position } from '../store/types';
import { getClub } from '../data/clubs';
import { getStaff } from '../data/investments';
import { ATTRIBUTE_CATEGORY, ATTRIBUTE_KEYS, computeGen, trainingAgeMultiplier } from './progression';
import { clamp, Rng } from './random';

/** Gain de base par séance et par attribut travaillé (avant multiplicateurs). */
export const BASE_SESSION_GAIN = 0.035;

/** Plafond individuel d'un attribut : le potentiel + 8 (les points forts dépassent la GEN). */
export function attributeCap(potential: number): number {
  return Math.min(99, potential + 8);
}

/** Facteur de marge : plus la GEN approche du potentiel, plus la progression ralentit. */
export function roomFactor(gen: number, potential: number): number {
  if (gen >= potential) return 0.05;
  return clamp((potential - gen) / 8, 0.15, 1.2);
}

export function facilitiesMultiplier(career: Career): number {
  return 0.8 + getClub(career.clubId).facilities * 0.08;
}

export function staffProgressionMultiplier(career: Career): number {
  return career.lifestyle.staff.reduce((m, id) => m * (getStaff(id).effects.progressionMult ?? 1), 1);
}

/**
 * Applique un gain d'entraînement à une liste d'attributs.
 * Modifie career.player.attributes et cumule les gains dans `gains`.
 */
export function applyAttributeGain(
  career: Career,
  keys: AttributeKey[],
  baseGain: number,
  rng: Rng,
  gains: Partial<Record<AttributeKey, number>>,
): void {
  const { player } = career;
  const gen = computeGen(player.attributes, player.position);
  const room = roomFactor(gen, player.potential);
  const cap = attributeCap(player.potential);
  const mult = facilitiesMultiplier(career) * staffProgressionMultiplier(career) * room;
  for (const key of keys) {
    const age = trainingAgeMultiplier(player.age, ATTRIBUTE_CATEGORY[key]);
    const delta = baseGain * age * mult * rng.float(0.7, 1.3);
    const before = player.attributes[key];
    const after = Math.min(cap, before + delta);
    player.attributes[key] = Math.round(after * 1000) / 1000;
    const applied = player.attributes[key] - before;
    if (applied > 0) gains[key] = (gains[key] ?? 0) + applied;
  }
}

/** Développement naturel hebdomadaire des jeunes (≤ 23 ans), modulé par le temps de jeu. */
export function naturalDevelopment(career: Career, playtimeFactor: number, rng: Rng, gains: Partial<Record<AttributeKey, number>>): void {
  if (career.player.age > 23) return;
  applyAttributeGain(career, ATTRIBUTE_KEYS, 0.012 * (0.5 + playtimeFactor), rng, gains);
}

/** Vitesse d'apprentissage d'un poste secondaire (points de progression par séance). */
export function secondaryPositionGain(age: number, rng: Rng): number {
  const mult = age <= 23 ? 1.3 : age <= 30 ? 1 : 0.7;
  return Math.round(rng.int(6, 9) * mult);
}

/** Postes pouvant être appris comme poste secondaire (gardien exclu pour les joueurs de champ et inversement). */
export function learnablePositions(main: Position, known: Position[]): Position[] {
  const all: Position[] = ['BU', 'AG', 'AD', 'MOC', 'MC', 'MDC', 'DC', 'DG', 'DD'];
  if (main === 'G') return [];
  return all.filter((p) => p !== main && !known.includes(p));
}
