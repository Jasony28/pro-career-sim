import type { AgentSkill, AgentStaffRole, ClientPriority } from '../store/types';

// ============================================================================
// Agent 2.0 : compétences, staff, bureaux, priorités des clients.
// ============================================================================

export const AGENT_SKILL_MAX = 5;
export const AGENT_STAFF_MAX = 3;

export const AGENT_SKILLS: Record<AgentSkill, { label: string; description: string; perLevel: string }> = {
  negotiation: { label: 'Négociation', description: 'Tes surenchères passent plus souvent et rapportent davantage.', perLevel: '+5 % de réussite, +2 % sur les montants' },
  network: { label: 'Réseau', description: 'Plus de clubs s\'intéressent à tes clients, et de plus grands.', perLevel: '+offres, clubs plus prestigieux' },
  scouting: { label: 'Détection', description: 'Tu repères mieux les pépites et à moindre coût.', perLevel: '+potentiel des jeunes repérés, −5 % frais de mission' },
  charisma: { label: 'Charisme', description: 'Les familles te font confiance, tes clients restent fidèles.', perLevel: '+5 % signature, satisfaction plus stable' },
};

export const AGENT_STAFF: Record<AgentStaffRole, { label: string; description: string; weekly: number }> = {
  scout: { label: 'Recruteur', description: 'Plus de pépites par mission, potentiel mieux estimé.', weekly: 1_200 },
  lawyer: { label: 'Juriste', description: 'Négociations plus solides, commission sur transfert plus élevée.', weekly: 2_000 },
  media: { label: 'Chargé d\'image', description: 'Plus de contrats de sponsoring pour tes clients, crises mieux gérées.', weekly: 1_500 },
  mentor: { label: 'Préparateur mental', description: 'Tes clients progressent plus vite et restent heureux.', weekly: 1_200 },
};

/** Bureaux : capacité, actions par semaine, loyer, coût d'emménagement. */
export const OFFICES = [
  { level: 1, label: 'Bureau à domicile', maxClients: 10, actions: 3, weekly: 300, cost: 0 },
  { level: 2, label: 'Bureaux en ville', maxClients: 14, actions: 3, weekly: 2_000, cost: 150_000 },
  { level: 3, label: 'Agence nationale', maxClients: 18, actions: 4, weekly: 6_000, cost: 600_000 },
  { level: 4, label: 'Siège international', maxClients: 24, actions: 5, weekly: 15_000, cost: 2_000_000 },
];

export function getOffice(level: number) {
  return OFFICES[Math.max(0, Math.min(OFFICES.length - 1, level - 1))] ?? OFFICES[0]!;
}

export const PRIORITIES: Record<ClientPriority, { label: string; description: string }> = {
  money: { label: 'L\'argent', description: 'Veut un salaire à la hauteur.' },
  playtime: { label: 'Le temps de jeu', description: 'Veut jouer, quitte à viser moins haut.' },
  prestige: { label: 'Le prestige', description: 'Rêve des plus grands clubs.' },
};

export const ENDORSEMENT_BRANDS = ['Stride', 'Kinetik', 'Velox', 'Apex Sport', 'Helix Telecom', 'Lumina Air', 'Kaori Motors', 'Voltis Énergie', 'PixelPlay', 'Aurum Montres', 'FreshUp', 'Nordik Gaming'];

export const RIVAL_AGENCIES = ['Stellar Group', 'Prime Talent', 'Elite Sports Agency', 'Monarch Management', 'Golden Gate Sports'];

/** Semaines de trêve internationale (saison de 40 semaines). */
export const INTERNATIONAL_WEEKS = [9, 17, 29, 35];

/** Part de l'agent sur les contrats de sponsoring de ses clients. */
export const ENDORSEMENT_SHARE = 0.2;
