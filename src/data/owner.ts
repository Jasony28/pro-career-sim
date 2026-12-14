import type { LedgerKey, OwnerAmbition, OwnerFacility, OwnerSkill, SponsorSlot } from '../store/types';

// ============================================================================
// Président 2.0 : infrastructures, compétences, sponsors, ambitions.
// ============================================================================

export const FACILITY_MAX = 5;
export const OWNER_SKILL_MAX = 5;

export const FACILITIES: Record<OwnerFacility, { label: string; description: string; perLevel: string }> = {
  training: {
    label: 'Centre d\'entraînement',
    description: 'Terrains, salle de musculation, vidéo : les joueurs progressent plus vite et l\'équipe est mieux préparée.',
    perLevel: 'Progression des joueurs et force en match',
  },
  academy: {
    label: 'Centre de formation',
    description: 'Les pépites qui sortent chaque été sont plus nombreuses et plus talentueuses.',
    perLevel: 'Nombre et potentiel des jeunes promus',
  },
  medical: {
    label: 'Centre médical',
    description: 'Moins de blessures, récupération plus rapide entre deux matchs.',
    perLevel: 'Blessures et récupération',
  },
  scouting: {
    label: 'Cellule de recrutement',
    description: 'Plus de joueurs ciblés au mercato, de meilleur niveau, et un potentiel mieux estimé.',
    perLevel: 'Taille et qualité du mercato',
  },
  commercial: {
    label: 'Pôle commercial',
    description: 'Boutiques, hospitalités, marketing : le merchandising et les sponsors rapportent davantage.',
    perLevel: 'Merchandising et contrats de sponsoring',
  },
};

export const OWNER_SKILLS: Record<OwnerSkill, { label: string; description: string; perLevel: string }> = {
  negotiation: { label: 'Négociation', description: 'Tu achètes moins cher et revends plus cher.', perLevel: '−4 % à l\'achat, +4 % à la vente' },
  marketing: { label: 'Marketing', description: 'Ta marque personnelle fait grimper les contrats commerciaux.', perLevel: '+6 % sponsors et merchandising' },
  vision: { label: 'Vision', description: 'Tes chantiers coûtent moins et sortent de terre plus vite.', perLevel: '−8 % coût et durée des travaux' },
  charisma: { label: 'Charisme', description: 'Supporters, entraîneur et joueurs t\'écoutent davantage.', perLevel: 'Popularité, relation avec le coach, prolongations' },
};

export const SPONSOR_SLOTS: Record<SponsorSlot, { label: string; share: number; years: [number, number] }> = {
  shirt: { label: 'Sponsor maillot', share: 0.5, years: [2, 4] },
  kit: { label: 'Équipementier', share: 0.32, years: [3, 5] },
  stadium: { label: 'Nom du stade', share: 0.18, years: [4, 8] },
};

export const SPONSOR_BRANDS: Record<SponsorSlot, string[]> = {
  shirt: ['Novabank', 'AeroLink', 'Voltis Énergie', 'Kaori Motors', 'Helix Telecom', 'Lumina Air', 'Brava Assurances', 'Orbita Crypto', 'Saveurs du Sud', 'Polaris Tech'],
  kit: ['Stride', 'Kinetik', 'Velox', 'Apex Sport', 'Hurrikan', 'Fennec'],
  stadium: ['Arena Novabank', 'Voltis Park', 'Helix Stadium', 'Polaris Arena', 'Stade Brava', 'Kaori Dome'],
};

export const AMBITIONS: Record<OwnerAmbition, { label: string; description: string; rankOf: (n: number) => number }> = {
  title: { label: 'Le titre', description: 'Pression maximale : le coach joue gros, les supporters rêvent.', rankOf: () => 1 },
  europe: { label: 'L\'Europe', description: 'Viser les places européennes (ou la montée).', rankOf: () => 4 },
  top_half: { label: 'Première moitié', description: 'Progresser sereinement.', rankOf: (n) => Math.ceil(n / 2) },
  survival: { label: 'Le maintien', description: 'Aucune pression : priorité à la stabilité.', rankOf: (n) => n - 3 },
};

export const LEDGER_LABELS: Record<LedgerKey, string> = {
  tv: 'Droits TV',
  gate: 'Billetterie',
  sponsors: 'Sponsors',
  merch: 'Merchandising',
  prizes: 'Primes de compétition',
  sales: 'Ventes de joueurs',
  wages: 'Salaires des joueurs',
  coach: 'Entraîneur',
  facilities: 'Infrastructures',
  purchases: 'Achats de joueurs',
  loan: 'Remboursement d\'emprunt',
  other: 'Divers',
};

export const LEDGER_INCOME: LedgerKey[] = ['tv', 'gate', 'sponsors', 'merch', 'prizes', 'sales'];
export const LEDGER_COSTS: LedgerKey[] = ['wages', 'coach', 'facilities', 'purchases', 'loan', 'other'];

/** Emprunts bancaires : part de la valeur du club, durée en semaines, taux total. */
export const LOANS = [
  { label: 'Prêt court', share: 0.1, weeks: 40, rate: 0.06 },
  { label: 'Prêt d\'investissement', share: 0.25, weeks: 110, rate: 0.14 },
];
