import type { AttributeKey, Position, TacticalRoleId, TacticalStyle } from '../store/types';

// ============================================================================
// Systèmes de jeu des entraîneurs et rôles tactiques spécialisés (données pures).
// ============================================================================

export interface TacticalRoleDef {
  id: TacticalRoleId;
  name: string;
  description: string;
  /** Postes naturels concernés par ce rôle. */
  positions: Position[];
  /** Attributs qui accélèrent l'apprentissage et bénéficient d'un bonus une fois le rôle maîtrisé. */
  keyAttributes: AttributeKey[];
}

export interface CoachSystemDef {
  id: string;
  name: string;
  formation: string;
  description: string;
  /** Rôle spécialisé exigé selon le poste naturel du joueur. */
  demands: Partial<Record<Position, TacticalRoleId>>;
  /** Styles de club qui favorisent ce système lors du choix d'un entraîneur. */
  affinity: TacticalStyle[];
}

export const TACTICAL_ROLES: Record<TacticalRoleId, TacticalRoleDef> = {
  false9: {
    id: 'false9',
    name: 'Faux 9',
    description: 'L\'avant-centre décroche entre les lignes pour créer le surnombre et libérer la profondeur pour les ailiers.',
    positions: ['BU'],
    keyAttributes: ['vision', 'passing'],
  },
  regista: {
    id: 'regista',
    name: 'Regista',
    description: 'Le chef d\'orchestre bas : il oriente le jeu, casse les lignes à la passe et dicte le tempo.',
    positions: ['MDC', 'MC'],
    keyAttributes: ['vision', 'passing'],
  },
  inverted_fullback: {
    id: 'inverted_fullback',
    name: 'Latéral intérieur',
    description: 'Le latéral rentre dans l\'axe à la relance pour former un double pivot et sécuriser la possession.',
    positions: ['DG', 'DD'],
    keyAttributes: ['passing', 'composure'],
  },
  inverted_winger: {
    id: 'inverted_winger',
    name: 'Ailier inversé',
    description: 'L\'ailier joue sur son mauvais côté pour repiquer dans l\'axe et frapper.',
    positions: ['AG', 'AD'],
    keyAttributes: ['dribbling', 'finishing'],
  },
};

export const COACH_SYSTEMS: CoachSystemDef[] = [
  {
    id: 'classic_442',
    name: '4-4-2 classique',
    formation: '4-4-2',
    description: 'Deux lignes de quatre, deux attaquants : chacun à son poste naturel.',
    demands: {},
    affinity: ['counter', 'lowblock'],
  },
  {
    id: 'positional_433',
    name: 'Jeu de position',
    formation: '4-3-3 (faux 9)',
    description: 'Possession patiente, un faux 9 qui décroche et une sentinelle meneuse de jeu.',
    demands: { BU: 'false9', MDC: 'regista' },
    affinity: ['possession'],
  },
  {
    id: 'build_325',
    name: 'Construction 3-2-5',
    formation: '4-3-3 → 3-2-5',
    description: 'À la relance, les latéraux rentrent au milieu pour étouffer l\'adversaire.',
    demands: { DG: 'inverted_fullback', DD: 'inverted_fullback' },
    affinity: ['possession', 'pressing'],
  },
  {
    id: 'inverted_4231',
    name: 'Ailes inversées',
    formation: '4-2-3-1',
    description: 'Des ailiers sur leur mauvais pied qui repiquent pour frapper.',
    demands: { AG: 'inverted_winger', AD: 'inverted_winger' },
    affinity: ['pressing', 'counter'],
  },
  {
    id: 'regista_352',
    name: '3-5-2 avec regista',
    formation: '3-5-2',
    description: 'Trois centraux, des pistons et un regista qui distribue depuis la base du milieu.',
    demands: { MC: 'regista', MDC: 'regista' },
    affinity: ['lowblock', 'possession'],
  },
  {
    id: 'pressing_433',
    name: 'Pressing tout-terrain',
    formation: '4-3-3',
    description: 'Intensité maximale, récupération haute : chaque poste reste classique.',
    demands: {},
    affinity: ['pressing'],
  },
  {
    id: 'lowblock_541',
    name: 'Bloc bas',
    formation: '5-4-1',
    description: 'Compacité et contres : un système qui ne demande pas de rôle particulier.',
    demands: {},
    affinity: ['lowblock', 'counter'],
  },
];

export const DEFAULT_COACH_SYSTEM = 'classic_442';

export function findCoachSystem(id: string): CoachSystemDef {
  return COACH_SYSTEMS.find((s) => s.id === id) ?? (COACH_SYSTEMS[0] as CoachSystemDef);
}

export function getTacticalRole(id: TacticalRoleId): TacticalRoleDef {
  return TACTICAL_ROLES[id];
}

/** Paliers de la jauge d'alchimie et combinaisons débloquées. */
export const CHEMISTRY_TIERS: Array<{ min: number; name: string; description: string }> = [
  { min: 0, name: 'Découverte', description: 'Vous apprenez à vous connaître.' },
  { min: 40, name: 'Automatismes', description: 'Combinaison spéciale débloquée en match (une-deux / couverture).' },
  { min: 70, name: 'Connexion', description: 'La combinaison devient nettement plus fiable.' },
  { min: 90, name: 'Télépathie', description: 'Vous vous trouvez les yeux fermés : bonus maximal.' },
];
