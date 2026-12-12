import type { AgentDef, AgentTier } from '../store/types';

export const AGENTS: AgentDef[] = [
  {
    tier: 'family',
    name: 'Tonton Karim',
    title: 'Membre de la famille',
    commission: 0.03,
    network: 15,
    maxClubPrestige: 60,
    wageBoost: 0.95,
    minReputation: 0,
    description: 'Il te connaît depuis tes premiers crampons. Loyal et peu cher, mais son carnet d\'adresses est limité.',
  },
  {
    tier: 'local',
    name: 'Sébastien Morel',
    title: 'Agent local',
    commission: 0.07,
    network: 40,
    maxClubPrestige: 75,
    wageBoost: 1.0,
    minReputation: 15,
    description: 'Bien implanté dans le championnat national, il obtient des offres correctes dans les clubs du pays.',
  },
  {
    tier: 'international',
    name: 'Global Sports Partners',
    title: 'Agence internationale',
    commission: 0.1,
    network: 70,
    maxClubPrestige: 88,
    wageBoost: 1.08,
    minReputation: 35,
    description: 'Une agence avec des bureaux à Londres, Madrid et Milan. Ouvre les portes des grands championnats.',
  },
  {
    tier: 'super',
    name: 'Jorge Valente',
    title: 'Super-Agent',
    commission: 0.15,
    network: 95,
    maxClubPrestige: 100,
    wageBoost: 1.2,
    minReputation: 60,
    description: 'Le plus redouté du marché. Il maximise chaque contrat et parle directement aux présidents des géants européens.',
  },
];

const AGENT_INDEX: Record<AgentTier, AgentDef> = Object.fromEntries(AGENTS.map((a) => [a.tier, a])) as Record<AgentTier, AgentDef>;

export function getAgent(tier: AgentTier): AgentDef {
  return AGENT_INDEX[tier];
}
