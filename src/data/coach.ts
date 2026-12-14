import type { CoachPhilosophy, CoachSkill, HalftimeChoice, StaffRole, TrainingFocus, TrainingIntensity } from '../store/types';

// ============================================================================
// Entraîneur 2.0 : philosophies, compétences, entraînement, staff, mi-temps.
// ============================================================================

export interface PhilosophyDef {
  id: CoachPhilosophy;
  label: string;
  tagline: string;
  description: string;
  /** Multiplicateurs de buts marqués / encaissés. */
  forMult: number;
  againstMult: number;
  /** Usure physique supplémentaire par match (points de condition). */
  fatigue: number;
  /** Bonus de progression des jeunes (≤ 21 ans). */
  youthBoost: number;
  /** Bonus de force contre un adversaire plus fort. */
  underdogBonus: number;
  /** Gain de cohésion bonus avec l'entraînement tactique. */
  cohesionBoost: number;
}

export const PHILOSOPHIES: PhilosophyDef[] = [
  {
    id: 'possession',
    label: 'Jeu de possession',
    tagline: 'Le ballon, c\'est la vie.',
    description: 'Ton équipe confisque le ballon : plus d\'occasions, moins d\'attaques adverses. Demande un groupe soudé (cohésion).',
    forMult: 1.06,
    againstMult: 0.94,
    fatigue: 0,
    youthBoost: 0,
    underdogBonus: 0,
    cohesionBoost: 1,
  },
  {
    id: 'counter',
    label: 'Contre-attaque',
    tagline: 'Laisser venir pour mieux frapper.',
    description: 'Redoutable face aux gros : bonus de force quand l\'adversaire est plus fort, défense compacte.',
    forMult: 0.98,
    againstMult: 0.9,
    fatigue: 0,
    youthBoost: 0,
    underdogBonus: 1.6,
    cohesionBoost: 0,
  },
  {
    id: 'gegenpress',
    label: 'Gegenpressing',
    tagline: 'Récupérer le ballon en 5 secondes.',
    description: 'Une intensité folle qui étouffe l\'adversaire et fait pleuvoir les buts… mais épuise les organismes.',
    forMult: 1.1,
    againstMult: 0.98,
    fatigue: 5,
    youthBoost: 0,
    underdogBonus: 0,
    cohesionBoost: 0,
  },
  {
    id: 'lowblock',
    label: 'Bloc bas',
    tagline: 'D\'abord ne pas perdre.',
    description: 'Un mur devant ton gardien : très peu de buts encaissés, peu marqués. Le conseil adore en lutte pour le maintien.',
    forMult: 0.86,
    againstMult: 0.78,
    fatigue: -1,
    youthBoost: 0,
    underdogBonus: 0.6,
    cohesionBoost: 0,
  },
  {
    id: 'youth',
    label: 'Formateur',
    tagline: 'Les jeunes d\'abord.',
    description: 'Tes jeunes (21 ans ou moins) progressent beaucoup plus vite et le centre de formation produit davantage de pépites.',
    forMult: 1,
    againstMult: 1.02,
    fatigue: 0,
    youthBoost: 0.6,
    underdogBonus: 0,
    cohesionBoost: 0,
  },
];

export function getPhilosophy(id: CoachPhilosophy | null | undefined): PhilosophyDef | null {
  return PHILOSOPHIES.find((p) => p.id === id) ?? null;
}

export const SKILLS: Record<CoachSkill, { label: string; description: string; perLevel: string }> = {
  tactics: { label: 'Tactique', description: 'Lecture du jeu et plans de match.', perLevel: '+0,25 de force en match par niveau' },
  motivation: { label: 'Motivation', description: 'Causeries, mi-temps et gestion du moral.', perLevel: 'causeries et choix de mi-temps plus efficaces, moral plus stable' },
  development: { label: 'Formation', description: 'Faire progresser les joueurs à l\'entraînement.', perLevel: '+15 % de progression à l\'entraînement par niveau' },
  management: { label: 'Management', description: 'Relations avec le conseil, la presse et le vestiaire.', perLevel: 'conseil plus patient, vestiaire plus soudé' },
  scouting: { label: 'Recrutement', description: 'Dénicher et négocier les bons joueurs.', perLevel: 'plus de joueurs au mercato, négociations plus faciles, potentiel mieux estimé' },
};

export const SKILL_MAX = 5;

export const TRAINING_FOCUS: Record<TrainingFocus, { label: string; description: string }> = {
  balanced: { label: 'Équilibré', description: 'Un peu de tout : aucune faiblesse, aucun point fort.' },
  physical: { label: 'Physique', description: 'Meilleure condition et moins de blessures en match.' },
  tactical: { label: 'Tactique', description: 'La cohésion du groupe grimpe vite.' },
  technical: { label: 'Technique', description: 'Les joueurs progressent plus vite (GEN).' },
  recovery: { label: 'Récupération', description: 'Repos actif : la condition physique remonte fortement.' },
  youth: { label: 'Jeunes', description: 'Séances dédiées aux 21 ans et moins : progression accélérée.' },
};

export const TRAINING_INTENSITY: Record<TrainingIntensity, { label: string; description: string; progress: number; fatigue: number; injury: number }> = {
  light: { label: 'Légère', description: 'Préserve les organismes.', progress: 0.6, fatigue: -5, injury: 0 },
  normal: { label: 'Normale', description: 'Charge habituelle.', progress: 1, fatigue: 0, injury: 0.002 },
  hard: { label: 'Intense', description: 'Progression accrue, mais fatigue et blessures.', progress: 1.5, fatigue: 6, injury: 0.008 },
};

export interface StaffDef {
  role: StaffRole;
  label: string;
  description: string;
  perLevel: string;
}

export const STAFF_ROLES: StaffDef[] = [
  { role: 'assistant', label: 'Entraîneur adjoint', description: 'Prépare les séances et te conseille au bord du terrain.', perLevel: '+0,25 de force en match, cohésion +' },
  { role: 'fitness', label: 'Préparateur physique', description: 'Gère la charge de travail et la récupération.', perLevel: '+3 de condition par semaine, blessures −15 %' },
  { role: 'youth', label: 'Responsable de la formation', description: 'Fait éclore les jeunes du centre.', perLevel: 'progression des jeunes +20 %, meilleures recrues du centre' },
  { role: 'scout', label: 'Chef recruteur', description: 'Sillonne les stades pour toi.', perLevel: '+3 joueurs au mercato, potentiel mieux estimé, négociations' },
  { role: 'analyst', label: 'Analyste vidéo', description: 'Décortique chaque adversaire.', perLevel: 'rapport sur l\'adversaire, +0,15 de force en match' },
];

export const STAFF_MAX = 3;

export const HALFTIME: Record<HalftimeChoice, { label: string; description: string }> = {
  keep: { label: 'Ne rien changer', description: 'On continue sur le même plan.' },
  push: { label: 'Tout pour l\'attaque', description: 'Plus d\'occasions… et plus d\'espaces derrière.' },
  protect: { label: 'Fermer la boutique', description: 'On défend le résultat, bloc bas.' },
  rally: { label: 'Coup de gueule', description: 'Réveille un groupe qui dort (efficace si tu es mené).' },
  calm: { label: 'Rassurer', description: 'Calme les esprits : utile quand on mène ou que le moral est bas.' },
};
