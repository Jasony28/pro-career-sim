import type {
  AttributeCategory,
  AttributeKey,
  Attributes,
  Origin,
  Position,
  PositionGroup,
  ReputationTier,
  TraitId,
} from '../store/types';
import { clamp, Rng } from './random';

// ---------------------------------------------------------------------------
// Attributs : métadonnées
// ---------------------------------------------------------------------------

export const ATTRIBUTE_KEYS: AttributeKey[] = [
  'finishing',
  'passing',
  'dribbling',
  'defending',
  'pace',
  'stamina',
  'strength',
  'agility',
  'vision',
  'composure',
  'leadership',
  'consistency',
];

export const ATTRIBUTE_CATEGORY: Record<AttributeKey, AttributeCategory> = {
  finishing: 'technique',
  passing: 'technique',
  dribbling: 'technique',
  defending: 'technique',
  pace: 'physique',
  stamina: 'physique',
  strength: 'physique',
  agility: 'physique',
  vision: 'mental',
  composure: 'mental',
  leadership: 'mental',
  consistency: 'mental',
};

export const CATEGORY_LABELS: Record<AttributeCategory, string> = {
  technique: 'Technique',
  physique: 'Physique',
  mental: 'Mental',
};

const ATTRIBUTE_LABELS: Record<AttributeKey, string> = {
  finishing: 'Finition',
  passing: 'Passes',
  dribbling: 'Dribbles',
  defending: 'Défense',
  pace: 'Vitesse',
  stamina: 'Endurance',
  strength: 'Puissance',
  agility: 'Agilité',
  vision: 'Vision',
  composure: 'Sang-froid',
  leadership: 'Leadership',
  consistency: 'Régularité',
};

/** Libellé d'un attribut, adapté au poste (gardien : Arrêts / Placement). */
export function attributeLabel(key: AttributeKey, position: Position): string {
  if (position === 'G') {
    if (key === 'finishing') return 'Arrêts';
    if (key === 'defending') return 'Placement';
    if (key === 'dribbling') return 'Jeu au pied';
  }
  return ATTRIBUTE_LABELS[key];
}

export function attributesByCategory(category: AttributeCategory): AttributeKey[] {
  return ATTRIBUTE_KEYS.filter((k) => ATTRIBUTE_CATEGORY[k] === category);
}

// ---------------------------------------------------------------------------
// Postes
// ---------------------------------------------------------------------------

export interface PositionInfo {
  code: Position;
  label: string;
  group: PositionGroup;
  /** Coordonnées sur un terrain normalisé (x : gauche→droite, y : attaque→défense) en %. */
  pitch: { x: number; y: number };
}

export const POSITIONS: PositionInfo[] = [
  { code: 'BU', label: 'Buteur', group: 'ATT', pitch: { x: 50, y: 12 } },
  { code: 'AG', label: 'Ailier gauche', group: 'ATT', pitch: { x: 16, y: 22 } },
  { code: 'AD', label: 'Ailier droit', group: 'ATT', pitch: { x: 84, y: 22 } },
  { code: 'MOC', label: 'Meneur de jeu', group: 'MIL', pitch: { x: 50, y: 34 } },
  { code: 'MC', label: 'Relayeur', group: 'MIL', pitch: { x: 50, y: 50 } },
  { code: 'MDC', label: 'Sentinelle', group: 'MIL', pitch: { x: 50, y: 64 } },
  { code: 'DG', label: 'Latéral gauche', group: 'DEF', pitch: { x: 14, y: 72 } },
  { code: 'DC', label: 'Défenseur central', group: 'DEF', pitch: { x: 50, y: 78 } },
  { code: 'DD', label: 'Latéral droit', group: 'DEF', pitch: { x: 86, y: 72 } },
  { code: 'G', label: 'Gardien', group: 'GK', pitch: { x: 50, y: 92 } },
];

export const GROUP_LABELS: Record<PositionGroup, string> = {
  ATT: 'Attaque',
  MIL: 'Milieu',
  DEF: 'Défense',
  GK: 'Gardien',
};

export function getPositionInfo(position: Position): PositionInfo {
  const info = POSITIONS.find((p) => p.code === position);
  if (!info) throw new Error(`Poste inconnu : ${position}`);
  return info;
}

// ---------------------------------------------------------------------------
// GEN (note générale) : moyenne pondérée selon le poste
// ---------------------------------------------------------------------------

type Weights = Partial<Record<AttributeKey, number>>;

const W_STRIKER: Weights = {
  finishing: 0.22, pace: 0.14, composure: 0.12, dribbling: 0.12, strength: 0.1,
  vision: 0.08, passing: 0.07, agility: 0.06, stamina: 0.05, consistency: 0.04,
};
const W_WINGER: Weights = {
  dribbling: 0.2, pace: 0.18, passing: 0.12, finishing: 0.12, agility: 0.1,
  vision: 0.08, stamina: 0.08, composure: 0.06, consistency: 0.06,
};
const W_PLAYMAKER: Weights = {
  vision: 0.2, passing: 0.2, dribbling: 0.15, finishing: 0.1, composure: 0.1,
  agility: 0.08, consistency: 0.07, pace: 0.05, stamina: 0.05,
};
const W_BOX_TO_BOX: Weights = {
  passing: 0.2, vision: 0.14, stamina: 0.14, defending: 0.1, dribbling: 0.1,
  consistency: 0.1, composure: 0.07, strength: 0.05, finishing: 0.05, leadership: 0.05,
};
const W_HOLDING: Weights = {
  defending: 0.22, passing: 0.16, strength: 0.12, stamina: 0.12, vision: 0.1,
  consistency: 0.1, composure: 0.08, leadership: 0.06, agility: 0.04,
};
const W_CENTRE_BACK: Weights = {
  defending: 0.28, strength: 0.18, composure: 0.1, pace: 0.1, leadership: 0.08,
  consistency: 0.08, passing: 0.06, agility: 0.06, vision: 0.06,
};
const W_FULL_BACK: Weights = {
  defending: 0.18, pace: 0.18, stamina: 0.16, passing: 0.12, dribbling: 0.1,
  agility: 0.08, consistency: 0.08, vision: 0.05, strength: 0.05,
};
const W_GOALKEEPER: Weights = {
  finishing: 0.3, defending: 0.22, agility: 0.14, composure: 0.12, consistency: 0.08,
  passing: 0.06, leadership: 0.04, strength: 0.04,
};

export const GEN_WEIGHTS: Record<Position, Weights> = {
  BU: W_STRIKER,
  AG: W_WINGER,
  AD: W_WINGER,
  MOC: W_PLAYMAKER,
  MC: W_BOX_TO_BOX,
  MDC: W_HOLDING,
  DC: W_CENTRE_BACK,
  DG: W_FULL_BACK,
  DD: W_FULL_BACK,
  G: W_GOALKEEPER,
};

export function attributeWeight(position: Position, key: AttributeKey): number {
  return GEN_WEIGHTS[position][key] ?? 0;
}

/** Note générale (1–99). */
export function computeGen(attributes: Attributes, position: Position): number {
  const weights = GEN_WEIGHTS[position];
  let total = 0;
  let weightSum = 0;
  for (const key of ATTRIBUTE_KEYS) {
    const w = weights[key] ?? 0;
    total += attributes[key] * w;
    weightSum += w;
  }
  return Math.round(clamp(total / weightSum, 1, 99));
}

/** Attributs les plus importants pour un poste (triés par poids décroissant). */
export function keyAttributes(position: Position, count = 4): AttributeKey[] {
  return [...ATTRIBUTE_KEYS]
    .sort((a, b) => attributeWeight(position, b) - attributeWeight(position, a))
    .slice(0, count);
}

// ---------------------------------------------------------------------------
// Profils d'origine
// ---------------------------------------------------------------------------

export interface OriginProfile {
  id: Origin;
  name: string;
  tagline: string;
  description: string;
  startAge: number;
  genRange: [number, number];
  potentialRange: [number, number];
  attributeBias: Partial<Record<AttributeKey, number>>;
  discipline: number;
  startingTraits: TraitId[];
  savings: number;
  relations: { coach: number; dressingRoom: number; fans: number; media: number };
  reputation: number;
  pros: string[];
  cons: string[];
}

export const ORIGIN_PROFILES: Record<Origin, OriginProfile> = {
  academy: {
    id: 'academy',
    name: 'Centre de formation pro',
    tagline: 'Le parcours royal',
    description: 'Formé dans un club de D1 ou D2, tu débutes à 16 ans en réserve. Potentiel élevé mais concurrence féroce et salaire de jeune.',
    startAge: 16,
    genRange: [50, 56],
    potentialRange: [80, 95],
    attributeBias: { passing: 3, vision: 2, consistency: 3, composure: 1 },
    discipline: 72,
    startingTraits: [],
    savings: 3_000,
    relations: { coach: 55, dressingRoom: 50, fans: 25, media: 25 },
    reputation: 8,
    pros: ['Potentiel très élevé', 'Installations de haut niveau', 'Bonne discipline'],
    cons: ['Début en réserve', 'Concurrence féroce', 'Salaire modeste'],
  },
  amateur: {
    id: 'amateur',
    name: 'Pépite amateur',
    tagline: 'Le guerrier des divisions inférieures',
    description: 'Titulaire à 17 ans en National ou dans un petit club de D2. Gros mental et endurance, il faudra taper dans l\'œil des recruteurs.',
    startAge: 17,
    genRange: [54, 59],
    potentialRange: [74, 88],
    attributeBias: { stamina: 8, composure: 5, consistency: 5, leadership: 4, strength: 3, dribbling: -2 },
    discipline: 78,
    startingTraits: ['iron_lungs'],
    savings: 1_500,
    relations: { coach: 62, dressingRoom: 58, fans: 40, media: 18 },
    reputation: 5,
    pros: ['Titulaire dès le départ', "Poumons d'acier", 'Mental solide'],
    cons: ['Potentiel plus limité', 'Faible exposition', 'Petit salaire'],
  },
  street: {
    id: 'street',
    name: 'Prodige de rue',
    tagline: 'Le génie indomptable',
    description: 'Révélé à 17 ans sur les terrains de quartier : technique et dribbles hors normes, mais discipline fragile et profil clivant pour les coachs.',
    startAge: 17,
    genRange: [53, 58],
    potentialRange: [78, 94],
    attributeBias: { dribbling: 10, agility: 7, finishing: 3, vision: 2, consistency: -8, leadership: -4, defending: -4 },
    discipline: 38,
    startingTraits: ['hothead'],
    savings: 500,
    relations: { coach: 40, dressingRoom: 45, fans: 50, media: 40 },
    reputation: 10,
    pros: ['Dribbles exceptionnels', 'Potentiel très élevé', 'Les fans adorent'],
    cons: ['Tête brûlée', 'Coachs méfiants', 'Régularité faible'],
  },
};

/** Génère les attributs de départ en ciblant une GEN dans la fourchette de l'origine. */
export function generateStartingAttributes(origin: Origin, position: Position, rng: Rng, genBonus = 0): Attributes {
  const profile = ORIGIN_PROFILES[origin];
  const target = rng.int(profile.genRange[0], profile.genRange[1]) + genBonus;
  const attrs = {} as Attributes;
  for (const key of ATTRIBUTE_KEYS) {
    const w = attributeWeight(position, key);
    const roleBias = w >= 0.15 ? 8 : w >= 0.1 ? 5 : w >= 0.05 ? 1 : w > 0 ? -2 : -9;
    const originBias = profile.attributeBias[key] ?? 0;
    attrs[key] = target + roleBias + originBias + rng.int(-6, 6);
  }
  // Recalage itératif pour atteindre la GEN cible.
  for (let i = 0; i < 4; i++) {
    const diff = target - computeGen(attrs, position);
    if (diff === 0) break;
    for (const key of ATTRIBUTE_KEYS) attrs[key] += diff;
  }
  for (const key of ATTRIBUTE_KEYS) attrs[key] = Math.round(clamp(attrs[key], 20, 92));
  return attrs;
}

export function generatePotential(origin: Origin, rng: Rng, bonus = 0): number {
  const [min, max] = ORIGIN_PROFILES[origin].potentialRange;
  // Moyenne de deux tirages : distribution en cloche, les extrêmes sont rares.
  const roll = (rng.int(min, max) + rng.int(min, max)) / 2;
  return Math.round(clamp(roll + bonus, 70, 99));
}

/**
 * Fourchette de potentiel visible par le joueur (les recruteurs ne sont jamais certains).
 * Plus le joueur est jeune, plus l'incertitude est grande.
 */
export function potentialEstimate(potential: number, age: number): [number, number] {
  const spread = age <= 18 ? 5 : age <= 21 ? 4 : age <= 24 ? 2 : 0;
  return [Math.max(40, potential - spread), Math.min(99, potential + spread)];
}

// ---------------------------------------------------------------------------
// Courbe d'âge (annexe d'équilibrage)
// ---------------------------------------------------------------------------

/** Multiplicateur des gains d'entraînement selon l'âge et la catégorie d'attribut. */
export function trainingAgeMultiplier(age: number, category: AttributeCategory): number {
  if (age <= 23) return 1.35;
  if (age <= 30) return category === 'mental' ? 1.15 : 1.0;
  if (category === 'mental') return age >= 35 ? 0.8 : 1.15;
  if (category === 'physique') return age >= 34 ? 0.15 : 0.45;
  return age >= 35 ? 0.3 : age >= 33 ? 0.55 : 0.8;
}

/**
 * Perte annuelle de Vitesse et d'Endurance à partir de 31 ans (1 à 4 points/saison),
 * atténuée par le staff privé (declineReduction).
 */
export function annualPhysicalDecline(age: number, rng: Rng, declineReduction = 0): { pace: number; stamina: number } {
  if (age < 31) return { pace: 0, stamina: 0 };
  const base = age <= 32 ? [1, 2] : age <= 34 ? [2, 3] : [3, 4];
  const roll = (): number => Math.max(0, rng.int(base[0] ?? 1, base[1] ?? 2) - declineReduction);
  return { pace: roll(), stamina: roll() };
}

// ---------------------------------------------------------------------------
// Réputation
// ---------------------------------------------------------------------------

export const REPUTATION_TIERS: Array<{ tier: ReputationTier; label: string; min: number }> = [
  { tier: 'local', label: 'Locale', min: 0 },
  { tier: 'national', label: 'Nationale', min: 30 },
  { tier: 'continental', label: 'Continentale', min: 55 },
  { tier: 'superstar', label: 'Superstar', min: 78 },
  { tier: 'legend', label: 'Légende', min: 93 },
];

export function reputationTier(reputation: number): { tier: ReputationTier; label: string } {
  let current = REPUTATION_TIERS[0] ?? { tier: 'local' as const, label: 'Locale', min: 0 };
  for (const t of REPUTATION_TIERS) if (reputation >= t.min) current = t;
  return { tier: current.tier, label: current.label };
}

/** Couleur Tailwind associée à une note GEN. */
export function genColorClass(gen: number): string {
  if (gen >= 85) return 'text-amber-300';
  if (gen >= 75) return 'text-emerald-400';
  if (gen >= 65) return 'text-sky-400';
  if (gen >= 55) return 'text-slate-200';
  return 'text-slate-400';
}
