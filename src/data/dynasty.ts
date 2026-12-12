import type { CrisisId, Position, ScenarioId } from '../store/types';

// ============================================================================
// Phase 14 (v3) : vie privée, crises, académie, records, hommages, défis.
// ============================================================================

export const FEMALE_FIRST_NAMES = ['Léa', 'Camille', 'Inès', 'Manon', 'Sofia', 'Chloé', 'Yasmine', 'Clara', 'Elena', 'Maya', 'Lina', 'Jade', 'Alicia', 'Nora', 'Emma', 'Zoé', 'Aïcha', 'Lucía', 'Giulia', 'Hannah'];
export const MALE_FIRST_NAMES = ['Gabriel', 'Raphaël', 'Adam', 'Noah', 'Malo', 'Liam', 'Rayan', 'Mattéo', 'Ismaël', 'Samuel', 'Léon', 'Diego', 'Luca', 'Elias', 'Nolan', 'Aaron'];
export const PARTNER_JOBS = ['avocat·e', 'chanteur·se', 'architecte', 'médecin', 'influenceur·se', 'journaliste sportif·ve', 'professeur·e', 'entrepreneur·e', 'mannequin', 'kinésithérapeute', 'styliste', 'pilote de ligne'];

/** Villes natales possibles par nation (académie / fondation). */
export const HOMETOWNS: Record<string, string[]> = {
  FRA: ['Bondy', 'Marseille', 'Roubaix', 'Vénissieux', 'Le Havre', 'Toulouse', 'Montpellier', 'Sarcelles'],
  ENG: ['Manchester', 'Liverpool', 'Croydon', 'Sheffield', 'Leeds'],
  ESP: ['Séville', 'Madrid', 'Bilbao', 'Valence', 'Málaga'],
  ITA: ['Naples', 'Turin', 'Rome', 'Bergame', 'Palerme'],
  GER: ['Gelsenkirchen', 'Dortmund', 'Hambourg', 'Munich', 'Cologne'],
  POR: ['Lisbonne', 'Porto', 'Madère', 'Braga'],
  NED: ['Amsterdam', 'Rotterdam', 'Eindhoven'],
  BEL: ['Anvers', 'Liège', 'Charleroi'],
  BRA: ['São Paulo', 'Rio de Janeiro', 'Salvador', 'Porto Alegre'],
  ARG: ['Rosario', 'Buenos Aires', 'Córdoba'],
  SEN: ['Dakar', 'Thiès', 'Ziguinchor'],
  CIV: ['Abidjan', 'Bouaké'],
  MAR: ['Casablanca', 'Rabat', 'Tanger'],
  ALG: ['Alger', 'Oran'],
};

export function hometownsFor(nation: string): string[] {
  return HOMETOWNS[nation] ?? ['ta ville natale'];
}

/** Coût de création et d'amélioration de l'académie (niveaux 1 à 5). */
export const FOUNDATION_LEVELS: Array<{ level: number; cost: number; yearlyCost: number; graduates: [number, number]; potentialBonus: number; label: string }> = [
  { level: 1, cost: 1_500_000, yearlyCost: 150_000, graduates: [1, 2], potentialBonus: 0, label: 'Terrain synthétique et éducateurs bénévoles' },
  { level: 2, cost: 3_000_000, yearlyCost: 300_000, graduates: [1, 3], potentialBonus: 3, label: 'Internat et éducateurs diplômés' },
  { level: 3, cost: 7_000_000, yearlyCost: 600_000, graduates: [2, 3], potentialBonus: 6, label: 'Centre de performance et scouting régional' },
  { level: 4, cost: 15_000_000, yearlyCost: 1_100_000, graduates: [2, 4], potentialBonus: 9, label: 'Partenariat avec un club pro et data analysts' },
  { level: 5, cost: 30_000_000, yearlyCost: 2_000_000, graduates: [3, 4], potentialBonus: 12, label: 'Académie de renommée mondiale' },
];

export const ACADEMY_POSITIONS: Position[] = ['G', 'DG', 'DD', 'DC', 'DC', 'MDC', 'MC', 'MOC', 'AG', 'AD', 'BU', 'BU'];

/** Crises majeures : textes et options. */
export const CRISES: Record<CrisisId, { title: string; icon: string; description: string }> = {
  doping: { title: 'Contrôle antidopage positif', icon: '🧪', description: 'Un complément alimentaire acheté en ligne contenait une substance interdite.' },
  tax_audit: { title: 'Redressement fiscal', icon: '🧾', description: 'Le fisc épluche tes contrats d\'image et tes montages financiers.' },
  burnout: { title: 'Burn-out médiatique', icon: '🧠', description: 'La pression des médias et des réseaux sociaux t\'épuise mentalement.' },
  toxic_entourage: { title: 'Entourage toxique', icon: '🕳️', description: 'Un proche profite de ta fortune et de ta notoriété.' },
};

export const DOPING_SUPPLEMENTS = ['un brûleur de graisse « naturel »', 'une boisson de récupération importée', 'un complément vitaminé vendu sur un réseau social', 'une crème de soins d\'un guérisseur'];
export const TOXIC_PEOPLE = ['ton cousin', 'un ami d\'enfance', 'ton ancien voisin', 'un « conseiller » autoproclamé'];

/** Scénarios de défi. */
export const SCENARIOS: Record<ScenarioId, { name: string; tagline: string; description: string; objective: string; seasons: number }> = {
  redemption: {
    name: 'Rédemption',
    tagline: 'La star déchue',
    description: 'Tu as 27 ans, tu étais promis au Ballon d\'Or, mais les blessures et les excès t\'ont fait tomber en deuxième division. Moral au plus bas, médias hostiles.',
    objective: 'Retrouver un club de prestige 75+ ou la sélection nationale en 3 saisons.',
    seasons: 3,
  },
  impossible: {
    name: 'L\'Impossible',
    tagline: 'Du bas de l\'échelle au sommet de l\'Europe',
    description: 'Tu démarres dans le club le plus modeste de la plus basse division disponible, sans aucun réseau.',
    objective: 'Remporter la Ligue des Champions avant 35 ans.',
    seasons: 20,
  },
  survival: {
    name: 'Opération Maintien',
    tagline: 'Sauver le club en perdition',
    description: 'Tu rejoins le club le plus faible d\'une première division. Tout le monde le voit déjà relégué.',
    objective: 'Assurer le maintien dès la première saison.',
    seasons: 1,
  },
};

/** Numéro de maillot symbolique par poste (maillot retiré). */
export const SHIRT_NUMBERS: Record<Position, number> = { G: 1, DD: 2, DG: 3, DC: 4, MDC: 6, AD: 7, MC: 8, BU: 9, MOC: 10, AG: 11 };
