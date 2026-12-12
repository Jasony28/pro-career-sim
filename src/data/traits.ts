import type { TraitDef, TraitId } from '../store/types';

/** Nombre maximal de traits actifs simultanément. */
export const MAX_ACTIVE_TRAITS = 5;

export const TRAITS: TraitDef[] = [
  // ------------------------------------------------------------- Positifs
  {
    id: 'killer_box',
    name: 'Tueur dans la surface',
    kind: 'positive',
    description: 'Un instinct de prédateur : +8 % de réussite sur les frappes dans la surface.',
    effects: { finishingMod: 0.08 },
    unlock: { kind: 'seasonGoals', min: 20 },
    unlockText: 'Marquer au moins 20 buts sur une saison.',
  },
  {
    id: 'metronome',
    name: 'Métronome',
    kind: 'positive',
    description: 'Tu dictes le tempo : +7 % de réussite sur les passes et notes de match plus régulières.',
    effects: { passingMod: 0.07, ratingVarianceMult: 0.8 },
    unlock: { kind: 'seasonAssists', min: 12 },
    unlockText: 'Délivrer au moins 12 passes décisives sur une saison.',
  },
  {
    id: 'clutch',
    name: 'Clutch (grands matchs)',
    kind: 'positive',
    description: 'Tu te transcendes quand la pression est maximale : +10 % lors des finales et derbys.',
    effects: { bigMatchMod: 0.1 },
    unlock: { kind: 'decisiveBigMatches', min: 3 },
    unlockText: 'Être décisif dans 3 grands matchs (finales, derbys, matchs à élimination).',
  },
  {
    id: 'iron_lungs',
    name: "Poumons d'acier",
    kind: 'positive',
    description: "Une caisse inépuisable : la fatigue en match diminue de 25 % et la récupération s'accélère.",
    effects: { staminaDrainMult: 0.75, recoveryMult: 1.1 },
    unlock: { kind: 'attributeAtLeast', attribute: 'stamina', min: 85 },
    unlockText: 'Atteindre 85 en Endurance.',
  },
  {
    id: 'born_captain',
    name: 'Capitaine né',
    kind: 'positive',
    description: 'Le vestiaire te suit naturellement : relation vestiaire renforcée et brassard plus accessible.',
    effects: { captaincyBonus: 15 },
    unlock: { kind: 'captainSeasons', min: 1 },
    unlockText: 'Porter le brassard pendant une saison complète.',
  },
  {
    id: 'crowd_favorite',
    name: 'Chouchou du public',
    kind: 'positive',
    description: 'Les tribunes chantent ton nom : +50 % de gain de popularité auprès des fans.',
    effects: { fansGainMult: 1.5 },
    unlock: { kind: 'relationAtLeast', relation: 'fans', min: 90 },
    unlockText: 'Atteindre 90 de relation avec les fans.',
  },
  {
    id: 'set_piece',
    name: 'Spécialiste coups de pied arrêtés',
    kind: 'positive',
    description: 'Coups francs et penalties deviennent des armes : +12 % de réussite sur les CPA.',
    effects: { setPieceMod: 0.12 },
    unlock: { kind: 'setPieceGoals', min: 5 },
    unlockText: 'Marquer 5 buts sur coups de pied arrêtés.',
  },
  // ------------------------------------------------------------- Négatifs
  {
    id: 'glass',
    name: 'En verre',
    kind: 'negative',
    description: 'Un corps fragile : risque de blessure augmenté de 30 %.',
    effects: { injuryRiskMult: 1.3 },
    unlock: { kind: 'injuriesCount', min: 6 },
    unlockText: 'Subir au moins 6 blessures moyennes ou graves.',
  },
  {
    id: 'mercenary',
    name: 'Mercenaire',
    kind: 'negative',
    description: "L'argent avant tout : les fans s'attachent moins à toi, mais tes exigences salariales grimpent.",
    effects: { fansGainMult: 0.7, wageDemandMult: 1.15 },
    unlock: { kind: 'transfersForMoney', min: 2 },
    unlockText: 'Changer deux fois de club pour un meilleur salaire dans un club moins prestigieux.',
  },
  {
    id: 'hothead',
    name: 'Tête brûlée',
    kind: 'negative',
    description: 'Tu pars au quart de tour : risque de carton augmenté de 35 %.',
    effects: { cardRiskMult: 1.35 },
    unlock: { kind: 'redCards', min: 3 },
    unlockText: 'Recevoir 3 cartons rouges (ou être un prodige de rue indiscipliné).',
  },
  {
    id: 'party_animal',
    name: 'Fêtard',
    kind: 'negative',
    description: 'Les nuits sont courtes : récupération d\'énergie réduite de 20 %.',
    effects: { recoveryMult: 0.8 },
    unlock: { kind: 'nightOuts', min: 6 },
    unlockText: 'Accepter 6 sorties nocturnes avant des matchs.',
  },
  {
    id: 'nervous',
    name: 'Fébrile',
    kind: 'negative',
    description: 'La pression te paralyse : -10 % de réussite en finale et en derby.',
    effects: { bigMatchMod: -0.1 },
    unlock: { kind: 'bigMatchFailures', min: 3 },
    unlockText: 'Rater 3 moments décisifs en grand match.',
  },
];

const TRAIT_INDEX: Record<TraitId, TraitDef> = Object.fromEntries(TRAITS.map((t) => [t.id, t])) as Record<TraitId, TraitDef>;

export function getTrait(id: TraitId): TraitDef {
  return TRAIT_INDEX[id];
}

/** Traits incompatibles : l'obtention de l'un retire l'autre. */
export const OPPOSING_TRAITS: Array<[TraitId, TraitId]> = [
  ['clutch', 'nervous'],
  ['iron_lungs', 'party_animal'],
  ['crowd_favorite', 'mercenary'],
];
