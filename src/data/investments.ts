import type { HousingDef, HousingId, InvestmentProductDef, StaffDef, StaffId } from '../store/types';

/** Train de vie : logement (loyer hebdomadaire ; à l'achat, seul l'entretien (15 %) reste dû). */
export const HOUSING: HousingDef[] = [
  {
    id: 'studio',
    name: 'Studio basique',
    weeklyCost: 150,
    purchasePrice: 0,
    moraleBonus: 0,
    recoveryBonus: 0,
    description: 'Un 25 m² près du centre d\'entraînement. Fonctionnel, sans plus.',
  },
  {
    id: 'apartment',
    name: 'Appartement moderne',
    weeklyCost: 600,
    purchasePrice: 450_000,
    moraleBonus: 2,
    recoveryBonus: 1,
    description: 'Trois pièces lumineuses avec balcon. Le début du confort.',
  },
  {
    id: 'house',
    name: 'Maison avec jardin',
    weeklyCost: 2_000,
    purchasePrice: 1_500_000,
    moraleBonus: 4,
    recoveryBonus: 2,
    description: 'Une maison familiale au calme, idéale pour souffler entre deux matchs.',
  },
  {
    id: 'villa',
    name: 'Villa avec piscine',
    weeklyCost: 8_000,
    purchasePrice: 6_000_000,
    moraleBonus: 6,
    recoveryBonus: 3,
    description: 'Salle de sport privée, piscine chauffée et vue dégagée.',
  },
  {
    id: 'palace',
    name: 'Domaine de prestige',
    weeklyCost: 25_000,
    purchasePrice: 20_000_000,
    moraleBonus: 8,
    recoveryBonus: 4,
    description: 'Un domaine sécurisé digne d\'une superstar mondiale.',
  },
];

/** Staff privé. */
export const STAFF: StaffDef[] = [
  {
    id: 'chef',
    name: 'Chef privé',
    weeklyCost: 1_500,
    description: 'Nutrition sur mesure : récupération d\'énergie améliorée chaque semaine.',
    effects: { recoveryBonus: 4 },
  },
  {
    id: 'trainer',
    name: 'Préparateur physique',
    weeklyCost: 2_500,
    description: 'Séances individuelles : progression accélérée et déclin physique atténué.',
    effects: { progressionMult: 1.12, declineReduction: 1 },
  },
  {
    id: 'physio',
    name: 'Kiné personnel',
    weeklyCost: 2_000,
    description: 'Soins quotidiens : risque de blessure réduit et retours plus rapides.',
    effects: { injuryRiskMult: 0.8, declineReduction: 1 },
  },
  {
    id: 'mental',
    name: 'Préparateur mental',
    weeklyCost: 1_800,
    description: 'Gestion de la pression médiatique : protège du burn-out et accélère la sortie de crise.',
    effects: {},
  },
];

/** Placements financiers disponibles. */
export const INVESTMENT_PRODUCTS: InvestmentProductDef[] = [
  {
    id: 'studio-rental',
    kind: 'realEstate',
    name: 'Studio locatif',
    minAmount: 120_000,
    expectedYield: 0.01,
    volatility: 0.02,
    weeklyIncomeRate: 0.0009,
    minReputation: 0,
    minAge: 18,
    description: 'Un petit bien loué à des étudiants. Revenu passif modeste mais très sûr.',
  },
  {
    id: 'building',
    kind: 'realEstate',
    name: 'Immeuble de rapport',
    minAmount: 1_500_000,
    expectedYield: 0.015,
    volatility: 0.03,
    weeklyIncomeRate: 0.001,
    minReputation: 30,
    minAge: 20,
    description: 'Plusieurs appartements en centre-ville. Revenus réguliers et patrimoine solide.',
  },
  {
    id: 'index-fund',
    kind: 'stocks',
    name: 'Portefeuille boursier diversifié',
    minAmount: 10_000,
    expectedYield: 0.06,
    volatility: 0.15,
    weeklyIncomeRate: 0,
    minReputation: 0,
    minAge: 18,
    description: 'Un fonds indiciel mondial. Volatil à court terme, rentable à long terme.',
  },
  {
    id: 'tech-startup',
    kind: 'startup',
    name: 'Start-up tech',
    minAmount: 250_000,
    expectedYield: 0.12,
    volatility: 0.6,
    weeklyIncomeRate: 0,
    minReputation: 25,
    minAge: 20,
    description: 'Une application de santé connectée en levée de fonds. Peut décupler… ou s\'effondrer.',
  },
  {
    id: 'personal-brand',
    kind: 'brand',
    name: 'Marque personnelle',
    minAmount: 500_000,
    expectedYield: 0.08,
    volatility: 0.25,
    weeklyIncomeRate: 0,
    minReputation: 55,
    minAge: 21,
    description: 'Ta propre ligne de vêtements. Son succès dépend directement de ta réputation.',
  },
  {
    id: 'club-shares',
    kind: 'clubShares',
    name: 'Parts d\'un club',
    minAmount: 5_000_000,
    expectedYield: 0.03,
    volatility: 0.2,
    weeklyIncomeRate: 0,
    minReputation: 50,
    minAge: 30,
    description: 'Entrer au capital d\'un club pour préparer ta reconversion de dirigeant.',
  },
];

export function getHousing(id: HousingId): HousingDef {
  const h = HOUSING.find((x) => x.id === id);
  if (!h) throw new Error(`Logement inconnu : ${id}`);
  return h;
}

export function getStaff(id: StaffId): StaffDef {
  const s = STAFF.find((x) => x.id === id);
  if (!s) throw new Error(`Staff inconnu : ${id}`);
  return s;
}
