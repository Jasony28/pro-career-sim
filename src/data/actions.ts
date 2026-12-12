import type { ActionCategory, ActionDef, ActionId } from '../store/types';

/** Nombre de Points d'Action disponibles chaque semaine. */
export const ACTION_POINTS_PER_WEEK = 3;

export const ACTION_CATEGORY_LABELS: Record<ActionCategory, string> = {
  training: 'Entraînement ciblé',
  recovery: 'Récupération',
  relations: 'Relations & Club',
  private: 'Vie privée',
};

export const ACTIONS: ActionDef[] = [
  // ------------------------------------------------------------ Entraînement
  {
    id: 'train_position',
    category: 'training',
    name: 'Spécifique au poste',
    description: 'Travail des 4 attributs clés de ton poste. Le choix le plus rentable pour ta GEN.',
    energy: -14,
    cost: 0,
    requires: 'healthy',
    oncePerWeek: false,
  },
  {
    id: 'train_technique',
    category: 'training',
    name: 'Atelier technique',
    description: 'Finition, passes, dribbles et défense.',
    energy: -12,
    cost: 0,
    requires: 'healthy',
    oncePerWeek: false,
  },
  {
    id: 'train_physique',
    category: 'training',
    name: 'Préparation physique',
    description: 'Vitesse, endurance, puissance et agilité. Fatigant mais essentiel.',
    energy: -18,
    cost: 0,
    requires: 'healthy',
    oncePerWeek: false,
  },
  {
    id: 'train_mental',
    category: 'training',
    name: 'Vidéo & tactique',
    description: 'Vision, sang-froid, leadership et régularité. Peu fatigant.',
    energy: -6,
    cost: 0,
    requires: 'healthy',
    oncePerWeek: false,
  },
  {
    id: 'train_intensive',
    category: 'training',
    name: 'Séance intensive',
    description: 'Gains ×1,8 sur les attributs clés, mais grosse fatigue et risque de blessure accru.',
    energy: -26,
    cost: 0,
    requires: 'healthy',
    oncePerWeek: true,
  },
  {
    id: 'train_secondary',
    category: 'training',
    name: 'Apprendre un poste secondaire',
    description: 'Séances spécifiques pour maîtriser un nouveau poste et élargir tes options.',
    energy: -10,
    cost: 0,
    requires: 'healthy',
    oncePerWeek: false,
  },
  // ------------------------------------------------------------ Récupération
  {
    id: 'rest_physio',
    category: 'recovery',
    name: 'Récupération & kiné',
    description: "Restaure l'énergie et réduit le risque de blessure cette semaine.",
    energy: 22,
    cost: 0,
    requires: 'any',
    oncePerWeek: false,
  },
  {
    id: 'rest_cryo',
    category: 'recovery',
    name: 'Cryothérapie',
    description: 'Récupération express en cabine à -110 °C. Efficace mais payante.',
    energy: 32,
    cost: 600,
    requires: 'any',
    oncePerWeek: true,
  },
  {
    id: 'rest_rehab',
    category: 'recovery',
    name: 'Rééducation',
    description: 'Programme de soins intensifs pour accélérer ton retour de blessure.',
    energy: 10,
    cost: 0,
    requires: 'injured',
    oncePerWeek: false,
  },
  // ------------------------------------------------------------ Relations
  {
    id: 'coach_playtime',
    category: 'relations',
    name: 'Demander du temps de jeu',
    description: "Plaider ta cause auprès du coach. Risqué si tes performances ne suivent pas.",
    energy: 0,
    cost: 0,
    requires: 'healthy',
    oncePerWeek: true,
  },
  {
    id: 'coach_captaincy',
    category: 'relations',
    name: 'Demander le brassard',
    description: 'Exige du leadership, la confiance du vestiaire et un statut de titulaire.',
    energy: 0,
    cost: 0,
    requires: 'healthy',
    oncePerWeek: true,
  },
  {
    id: 'team_outing',
    category: 'relations',
    name: 'Sortie entre coéquipiers',
    description: 'Renforce les liens avec le vestiaire… à condition de rentrer à l\'heure.',
    energy: -6,
    cost: 150,
    requires: 'any',
    oncePerWeek: true,
  },
  {
    id: 'fan_signing',
    category: 'relations',
    name: 'Séance de dédicaces',
    description: 'Rencontre avec les supporters : popularité et réputation en hausse.',
    energy: -4,
    cost: 0,
    requires: 'any',
    oncePerWeek: true,
  },
  {
    id: 'media_training',
    category: 'relations',
    name: 'Média training',
    description: 'Apprendre à gérer les micros : meilleure image médiatique et sang-froid.',
    energy: -2,
    cost: 300,
    requires: 'any',
    oncePerWeek: true,
  },
  // ------------------------------------------------------------ Vie privée
  {
    id: 'family_rest',
    category: 'private',
    name: 'Repos en famille',
    description: 'Couper avec le football : gros boost de moral et un peu d\'énergie.',
    energy: 6,
    cost: 0,
    requires: 'any',
    oncePerWeek: true,
  },
  {
    id: 'night_out',
    category: 'private',
    name: 'Soirée en ville',
    description: 'Le moral s\'envole, l\'énergie et la discipline beaucoup moins. Gare aux paparazzis.',
    energy: -15,
    cost: 400,
    requires: 'any',
    oncePerWeek: true,
  },
];

const ACTION_INDEX: Record<ActionId, ActionDef> = Object.fromEntries(ACTIONS.map((a) => [a.id, a])) as Record<ActionId, ActionDef>;

export function getAction(id: ActionId): ActionDef {
  return ACTION_INDEX[id];
}
