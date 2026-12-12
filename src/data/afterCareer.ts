import type { DiplomaLevel, Mentality, Position, TeamTalk } from '../store/types';

// ============================================================================
// Après-carrière (v3) : diplômes, tactiques, causeries, stade, régions de scouting.
// ============================================================================

export interface DiplomaDef {
  level: DiplomaLevel;
  name: string;
  /** Progression nécessaire pour l'obtenir depuis le niveau précédent. */
  required: number;
  /** Niveau le plus élevé accessible : U19, D3 (plus basse division du pays), D2 ou D1. */
  access: string;
}

export const DIPLOMAS: DiplomaDef[] = [
  { level: 0, name: 'Aucun diplôme', required: 0, access: 'Aucun banc' },
  { level: 1, name: 'Licence UEFA C', required: 100, access: 'Équipe U19' },
  { level: 2, name: 'Licence UEFA B', required: 180, access: 'Troisième division' },
  { level: 3, name: 'Licence UEFA A', required: 260, access: 'Deuxième division' },
  { level: 4, name: 'Licence UEFA Pro', required: 340, access: 'Première division et Ligue des Champions' },
];

export function getDiploma(level: DiplomaLevel): DiplomaDef {
  return DIPLOMAS[level] ?? (DIPLOMAS[0] as DiplomaDef);
}

/** Âge minimum pour suivre les cours UEFA pendant la carrière de joueur. */
export const UEFA_COURSE_MIN_AGE = 33;
export const UEFA_COURSE_COST = 1500;
/** Coût d'une saison de formation continue une fois entraîneur. */
export const UEFA_SEASON_COST = 25_000;

export interface FormationDef {
  id: string;
  name: string;
  /** Postes requis pour les 11 titulaires. */
  slots: Position[];
  attack: number;
  defense: number;
}

export const FORMATIONS: FormationDef[] = [
  { id: '4-4-2', name: '4-4-2', slots: ['G', 'DG', 'DC', 'DC', 'DD', 'MC', 'MC', 'AG', 'AD', 'BU', 'BU'], attack: 0, defense: 0 },
  { id: '4-3-3', name: '4-3-3', slots: ['G', 'DG', 'DC', 'DC', 'DD', 'MDC', 'MC', 'MC', 'AG', 'AD', 'BU'], attack: 0.06, defense: -0.02 },
  { id: '4-2-3-1', name: '4-2-3-1', slots: ['G', 'DG', 'DC', 'DC', 'DD', 'MDC', 'MDC', 'MOC', 'AG', 'AD', 'BU'], attack: 0.03, defense: 0.03 },
  { id: '3-5-2', name: '3-5-2', slots: ['G', 'DC', 'DC', 'DC', 'DG', 'DD', 'MDC', 'MC', 'MOC', 'BU', 'BU'], attack: 0.04, defense: 0 },
  { id: '5-4-1', name: '5-4-1', slots: ['G', 'DG', 'DC', 'DC', 'DC', 'DD', 'MC', 'MC', 'AG', 'AD', 'BU'], attack: -0.08, defense: 0.1 },
];

export function getFormation(id: string): FormationDef {
  return FORMATIONS.find((f) => f.id === id) ?? (FORMATIONS[0] as FormationDef);
}

export const MENTALITIES: Record<Mentality, { label: string; forMult: number; againstMult: number; description: string }> = {
  defensive: { label: 'Défensive', forMult: 0.82, againstMult: 0.78, description: 'Bloc bas, peu de risques.' },
  balanced: { label: 'Équilibrée', forMult: 1, againstMult: 1, description: 'Le juste milieu.' },
  attacking: { label: 'Offensive', forMult: 1.2, againstMult: 1.18, description: 'Tout pour l\'attaque, quitte à se découvrir.' },
};

export const TEAM_TALKS: Record<TeamTalk, { label: string; description: string }> = {
  encourage: { label: 'Encourager', description: 'Rassure le groupe : idéal quand le moral est bas ou face à un plus fort.' },
  demand: { label: 'Exiger plus', description: 'Met la pression : galvanise un groupe en confiance, braque un groupe fragile.' },
  calm: { label: 'Rester calme', description: 'Recentre les joueurs : effet modéré mais sans risque.' },
};

/** Paliers d'agrandissement du stade (président). */
export const STADIUM_EXPANSIONS: Array<{ seats: number; costPerSeat: number; weeks: number; label: string }> = [
  { seats: 2_000, costPerSeat: 1_800, weeks: 8, label: 'Nouvelle tribune latérale' },
  { seats: 5_000, costPerSeat: 2_200, weeks: 16, label: 'Tribune d\'honneur' },
  { seats: 12_000, costPerSeat: 2_800, weeks: 30, label: 'Rénovation complète' },
];

export const TICKET_PRICES = [10, 15, 20, 30, 45, 60, 80];

/** Régions de scouting (agent) : nationalités et qualité moyenne des jeunes. */
export const SCOUT_REGIONS: Array<{ id: string; label: string; nations: string[]; talent: number; cost: number }> = [
  { id: 'france', label: 'Île-de-France & Lyon', nations: ['FRA'], talent: 3, cost: 2_000 },
  { id: 'iberia', label: 'Péninsule ibérique', nations: ['ESP', 'POR'], talent: 3, cost: 3_000 },
  { id: 'brazil', label: 'Brésil & Argentine', nations: ['BRA', 'ARG', 'URU', 'COL'], talent: 4, cost: 6_000 },
  { id: 'africa', label: 'Afrique de l\'Ouest', nations: ['SEN', 'CIV', 'NGA', 'MLI', 'CMR'], talent: 3, cost: 2_500 },
  { id: 'benelux', label: 'Benelux & Allemagne', nations: ['NED', 'BEL', 'GER'], talent: 2, cost: 2_000 },
];

/** Commission de l'agent sur le montant d'un transfert et sur le salaire annuel. */
export const AGENT_FEE_SHARE = 0.06;
export const AGENT_WAGE_SHARE = 0.08;
export const AGENT_ACTIONS_PER_WEEK = 3;
export const AGENT_MAX_CLIENTS = 12;
