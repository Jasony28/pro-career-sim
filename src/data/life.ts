import type { LifeFocus } from '../store/types';

// ============================================================================
// Vie hors terrain : agenda, garage, vacances, business, causes, cadeaux.
// ============================================================================

export interface FocusDef {
  id: LifeFocus;
  name: string;
  icon: string;
  description: string;
}

export const LIFE_FOCUS: FocusDef[] = [
  { id: 'balanced', name: 'Équilibré', icon: '⚖️', description: 'Un peu de tout : aucun gros bonus, aucun oubli.' },
  { id: 'family', name: 'Famille', icon: '🏡', description: 'Harmonie du couple et lien avec les enfants en hausse. Les parents se sentent entourés.' },
  { id: 'rest', name: 'Repos', icon: '🛌', description: 'Énergie et bien-être récupèrent plus vite. Le reste attend.' },
  { id: 'friends', name: 'Amis', icon: '🍻', description: 'Bien-être et moral en hausse, les amitiés se renforcent… les tentations aussi.' },
  { id: 'image', name: 'Image', icon: '📸', description: 'Réseaux, shootings, apparitions : image et exposition montent, sponsors ravis. Fatigant.' },
  { id: 'business', name: 'Affaires', icon: '💼', description: 'Tu suis de près tes entreprises : elles tournent mieux. Moins de temps pour les tiens.' },
];

export function getFocus(id: LifeFocus): FocusDef {
  return LIFE_FOCUS.find((f) => f.id === id) ?? LIFE_FOCUS[0]!;
}

export interface CarDef {
  id: string;
  name: string;
  icon: string;
  price: number;
  /** Entretien et assurance (€/semaine). */
  weeklyCost: number;
  /** Exposition gagnée à l'achat. */
  buzz: number;
  /** Risque d'excès de vitesse / accident (chance hebdomadaire). */
  risk: number;
  /** Prix de revente (part du prix). */
  resale: number;
  minReputation: number;
}

export const CARS: CarDef[] = [
  { id: 'citadine', name: 'Citadine électrique', icon: '🚗', price: 35_000, weeklyCost: 60, buzz: 0, risk: 0, resale: 0.6, minReputation: 0 },
  { id: 'suv', name: 'SUV familial premium', icon: '🚙', price: 120_000, weeklyCost: 250, buzz: 2, risk: 0.0005, resale: 0.6, minReputation: 15 },
  { id: 'sport', name: 'Coupé sportif allemand', icon: '🏎️', price: 260_000, weeklyCost: 700, buzz: 5, risk: 0.0025, resale: 0.55, minReputation: 35 },
  { id: 'super', name: 'Supercar italienne', icon: '🔥', price: 650_000, weeklyCost: 2_000, buzz: 9, risk: 0.005, resale: 0.6, minReputation: 55 },
  { id: 'hyper', name: 'Hypercar en série limitée', icon: '💎', price: 3_200_000, weeklyCost: 6_500, buzz: 14, risk: 0.006, resale: 0.85, minReputation: 75 },
  { id: 'classic', name: 'Voiture de collection', icon: '🕰️', price: 900_000, weeklyCost: 1_200, buzz: 6, risk: 0.001, resale: 1.05, minReputation: 50 },
];

export function getCar(id: string): CarDef | undefined {
  return CARS.find((c) => c.id === id);
}

export interface VacationDef {
  id: string;
  name: string;
  icon: string;
  description: string;
  cost: number;
  energy: number;
  wellbeing: number;
  harmony: number;
  image: number;
  buzz: number;
  /** Risque de blessure (aventure). */
  injuryRisk: number;
  /** Forme à la reprise. */
  form: number;
}

export const VACATIONS: VacationDef[] = [
  { id: 'home', name: 'Retour au pays', icon: '🏠', description: 'Chez tes parents, avec tes amis d\'enfance. Simple et ressourçant.', cost: 5_000, energy: 15, wellbeing: 12, harmony: 4, image: 2, buzz: 0, injuryRisk: 0, form: 0 },
  { id: 'beach', name: 'Plage & farniente', icon: '🏖️', description: 'Récupération maximale, retour un peu rouillé.', cost: 40_000, energy: 30, wellbeing: 15, harmony: 6, image: 0, buzz: 2, injuryRisk: 0, form: -6 },
  { id: 'family', name: 'Voyage en famille', icon: '👨‍👩‍👧', description: 'Parcs, découvertes, souvenirs : la famille d\'abord.', cost: 60_000, energy: 18, wellbeing: 12, harmony: 18, image: 3, buzz: 1, injuryRisk: 0, form: -2 },
  { id: 'adventure', name: 'Aventure (trek, surf, safari)', icon: '🧗', description: 'Inoubliable et revigorant… mais une chute est vite arrivée.', cost: 80_000, energy: 10, wellbeing: 20, harmony: 8, image: 2, buzz: 4, injuryRisk: 0.12, form: 2 },
  { id: 'luxury', name: 'Jet-set à Dubaï', icon: '🛥️', description: 'Yachts, soirées, photos partout : l\'exposition explose, l\'image un peu moins.', cost: 250_000, energy: 8, wellbeing: 8, harmony: 2, image: -4, buzz: 14, injuryRisk: 0, form: -5 },
  { id: 'camp', name: 'Stage perso de préparation', icon: '🏋️', description: 'Pas vraiment des vacances : tu arrives affûté à la reprise.', cost: 70_000, energy: -5, wellbeing: -4, harmony: -8, image: 2, buzz: 0, injuryRisk: 0.02, form: 12 },
];

export function getVacation(id: string): VacationDef | undefined {
  return VACATIONS.find((v) => v.id === id);
}

export interface BusinessDef {
  id: string;
  name: string;
  icon: string;
  description: string;
  cost: number;
  /** Rendement hebdomadaire moyen (part de l'investissement) quand tout va bien. */
  weeklyYield: number;
  /** Volatilité de la santé de l'affaire. */
  volatility: number;
  image: number;
  buzz: number;
  minReputation: number;
}

export const BUSINESSES: BusinessDef[] = [
  { id: 'restaurant', name: 'Restaurant', icon: '🍽️', description: 'Une adresse à ton nom dans ta ville : rentable si bien géré.', cost: 600_000, weeklyYield: 0.0028, volatility: 6, image: 2, buzz: 2, minReputation: 30 },
  { id: 'clothing', name: 'Marque de vêtements', icon: '👕', description: 'Collections capsules et réseaux : explose avec ta popularité.', cost: 1_500_000, weeklyYield: 0.0035, volatility: 9, image: 1, buzz: 6, minReputation: 50 },
  { id: 'academy', name: 'École de foot privée', icon: '⚽', description: 'Stages pour enfants : revenus modestes, très bonne image.', cost: 900_000, weeklyYield: 0.0018, volatility: 3, image: 6, buzz: 1, minReputation: 35 },
  { id: 'esport', name: 'Équipe e-sport', icon: '🎮', description: 'Pari risqué : énorme si ça marche, gouffre sinon.', cost: 2_500_000, weeklyYield: 0.0045, volatility: 13, image: 0, buzz: 8, minReputation: 55 },
  { id: 'hotel', name: 'Hôtel de luxe', icon: '🏨', description: 'Investissement lourd et stable, idéal pour l\'après-carrière.', cost: 8_000_000, weeklyYield: 0.0022, volatility: 2, image: 2, buzz: 2, minReputation: 65 },
];

export function getBusiness(id: string): BusinessDef | undefined {
  return BUSINESSES.find((b) => b.id === id);
}

export interface CauseDef {
  id: string;
  name: string;
  icon: string;
  description: string;
  /** Dons proposés. */
  amounts: number[];
}

export const CAUSES: CauseDef[] = [
  { id: 'hospital', name: 'Hôpital pour enfants', icon: '🏥', description: 'Équipement et chambres pour les familles.', amounts: [50_000, 250_000, 1_000_000] },
  { id: 'school', name: 'École au pays', icon: '🏫', description: 'Construire une école dans ton pays d\'origine.', amounts: [100_000, 500_000, 2_000_000] },
  { id: 'firstclub', name: 'Club de tes débuts', icon: '🏟️', description: 'Nouveau terrain, vestiaires, maillots pour les jeunes du club amateur qui t\'a lancé.', amounts: [50_000, 300_000, 1_500_000] },
  { id: 'refugees', name: 'Aide humanitaire', icon: '🤝', description: 'Soutien aux associations d\'urgence.', amounts: [50_000, 250_000, 1_000_000] },
];

/** Seuils de don cumulé et distinction associée. */
export const PHILANTHROPY_TIERS: Array<{ min: number; label: string }> = [
  { min: 0, label: 'Aucun engagement' },
  { min: 100_000, label: 'Donateur' },
  { min: 1_000_000, label: 'Mécène' },
  { min: 5_000_000, label: 'Grand philanthrope' },
  { min: 15_000_000, label: 'Ambassadeur humanitaire' },
];

export interface GiftDef {
  id: 'partner' | 'teammates' | 'staff' | 'parents' | 'kids';
  name: string;
  icon: string;
  description: string;
  cost: number;
}

export const GIFTS: GiftDef[] = [
  { id: 'partner', name: 'Cadeau pour ton/ta partenaire', icon: '💝', description: 'Bijou, week-end surprise : harmonie du couple en hausse.', cost: 15_000 },
  { id: 'kids', name: 'Surprise pour les enfants', icon: '🎁', description: 'Le lien avec tes enfants se renforce.', cost: 3_000 },
  { id: 'parents', name: 'Offrir une maison à tes parents', icon: '🏡', description: 'Un geste immense : proximité et santé de tes parents en hausse. Une seule fois.', cost: 600_000 },
  { id: 'teammates', name: 'Montres pour le vestiaire', icon: '⌚', description: 'Relation avec les coéquipiers en hausse.', cost: 40_000 },
  { id: 'staff', name: 'Gratifier le staff', icon: '🧑‍🍳', description: 'Kinés, intendants, cuisiniers : le coach apprécie.', cost: 20_000 },
];

export const CHILDHOOD_FRIEND_NICKNAMES = ['le Grand', 'Petit', 'Doudou', 'le Prof', 'Speedy', 'Boss', 'Tonton', 'Lulu'];
