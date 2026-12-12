import type { LeagueDef } from '../store/types';

/**
 * Pyramide des ligues simulées.
 * - promotesTo / relegatesTo relient les divisions d'un même pays.
 * - promotionSpots d'une division inférieure = relegationSpots de la division supérieure.
 * - taxRate : fiscalité moyenne sur les hauts salaires du pays.
 */
export const LEAGUES: LeagueDef[] = [
  // ----------------------------------------------------------------- France
  {
    id: 'fr1', name: 'Ligue 1', shortName: 'L1', country: 'France', countryCode: 'FRA', flag: '🇫🇷', tier: 1, teamCount: 18,
    taxRate: 0.45, wageFactor: 0.9, wealth: 0.85, valueCoef: 0.95,
    promotesTo: null, promotionSpots: 0, relegatesTo: 'fr2', relegationSpots: 2,
    europeanSpots: { ucl: 3, uel: 2 }, exotic: false,
    description: "Championnat formateur, vitrine idéale pour les jeunes talents avant un grand transfert.",
  },
  {
    id: 'fr2', name: 'Ligue 2', shortName: 'L2', country: 'France', countryCode: 'FRA', flag: '🇫🇷', tier: 2, teamCount: 18,
    taxRate: 0.45, wageFactor: 0.18, wealth: 0.2, valueCoef: 0.55,
    promotesTo: 'fr1', promotionSpots: 2, relegatesTo: 'fr3', relegationSpots: 2,
    europeanSpots: { ucl: 0, uel: 0 }, exotic: false,
    description: "Antichambre rugueuse de l'élite : beaucoup d'impact physique et de temps de jeu à prendre.",
  },
  {
    id: 'fr3', name: 'National', shortName: 'NAT', country: 'France', countryCode: 'FRA', flag: '🇫🇷', tier: 3, teamCount: 16,
    taxRate: 0.3, wageFactor: 0.05, wealth: 0.05, valueCoef: 0.3,
    promotesTo: 'fr2', promotionSpots: 2, relegatesTo: null, relegationSpots: 0,
    europeanSpots: { ucl: 0, uel: 0 }, exotic: false,
    description: "Troisième division semi-professionnelle. Les recruteurs y viennent chercher les pépites oubliées.",
  },
  // --------------------------------------------------------------- Angleterre
  {
    id: 'en1', name: 'Premier League', shortName: 'PL', country: 'Angleterre', countryCode: 'ENG', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', tier: 1, teamCount: 20,
    taxRate: 0.45, wageFactor: 1.6, wealth: 1.4, valueCoef: 1.15,
    promotesTo: null, promotionSpots: 0, relegatesTo: 'en2', relegationSpots: 3,
    europeanSpots: { ucl: 4, uel: 2 }, exotic: false,
    description: "Le championnat le plus riche et le plus intense du monde. Aucun match facile.",
  },
  {
    id: 'en2', name: 'Championship', shortName: 'CHA', country: 'Angleterre', countryCode: 'ENG', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', tier: 2, teamCount: 20,
    taxRate: 0.45, wageFactor: 0.45, wealth: 0.35, valueCoef: 0.65,
    promotesTo: 'en1', promotionSpots: 3, relegatesTo: null, relegationSpots: 0,
    europeanSpots: { ucl: 0, uel: 0 }, exotic: false,
    description: "Deuxième division la plus riche d'Europe, calendrier infernal et stades pleins.",
  },
  // ----------------------------------------------------------------- Espagne
  {
    id: 'es1', name: 'La Liga', shortName: 'LIGA', country: 'Espagne', countryCode: 'ESP', flag: '🇪🇸', tier: 1, teamCount: 20,
    taxRate: 0.47, wageFactor: 1.2, wealth: 1.05, valueCoef: 1.05,
    promotesTo: null, promotionSpots: 0, relegatesTo: 'es2', relegationSpots: 3,
    europeanSpots: { ucl: 4, uel: 2 }, exotic: false,
    description: "Le royaume de la technique et de la possession. Idéal pour les meneurs et dribbleurs.",
  },
  {
    id: 'es2', name: 'Segunda División', shortName: 'SEG', country: 'Espagne', countryCode: 'ESP', flag: '🇪🇸', tier: 2, teamCount: 20,
    taxRate: 0.47, wageFactor: 0.25, wealth: 0.22, valueCoef: 0.55,
    promotesTo: 'es1', promotionSpots: 3, relegatesTo: null, relegationSpots: 0,
    europeanSpots: { ucl: 0, uel: 0 }, exotic: false,
    description: "Une division tactique où les clubs historiques luttent pour retrouver l'élite.",
  },
  // ------------------------------------------------------------------ Italie
  {
    id: 'it1', name: 'Serie A', shortName: 'SA', country: 'Italie', countryCode: 'ITA', flag: '🇮🇹', tier: 1, teamCount: 20,
    taxRate: 0.43, wageFactor: 1.0, wealth: 0.95, valueCoef: 1.0,
    promotesTo: null, promotionSpots: 0, relegatesTo: 'it2', relegationSpots: 3,
    europeanSpots: { ucl: 4, uel: 2 }, exotic: false,
    description: "L'école de la rigueur défensive. Les défenseurs et sentinelles y deviennent des maîtres.",
  },
  {
    id: 'it2', name: 'Serie B', shortName: 'SB', country: 'Italie', countryCode: 'ITA', flag: '🇮🇹', tier: 2, teamCount: 20,
    taxRate: 0.43, wageFactor: 0.22, wealth: 0.2, valueCoef: 0.5,
    promotesTo: 'it1', promotionSpots: 3, relegatesTo: null, relegationSpots: 0,
    europeanSpots: { ucl: 0, uel: 0 }, exotic: false,
    description: "Championnat fermé et tactique, tremplin classique des jeunes prêtés par les grands clubs.",
  },
  // --------------------------------------------------------------- Allemagne
  {
    id: 'de1', name: 'Bundesliga', shortName: 'BL', country: 'Allemagne', countryCode: 'GER', flag: '🇩🇪', tier: 1, teamCount: 18,
    taxRate: 0.45, wageFactor: 1.1, wealth: 1.0, valueCoef: 1.0,
    promotesTo: null, promotionSpots: 0, relegatesTo: 'de2', relegationSpots: 2,
    europeanSpots: { ucl: 4, uel: 2 }, exotic: false,
    description: "Pressing, transitions rapides et confiance accordée aux jeunes. Des tribunes incandescentes.",
  },
  {
    id: 'de2', name: '2. Bundesliga', shortName: '2BL', country: 'Allemagne', countryCode: 'GER', flag: '🇩🇪', tier: 2, teamCount: 18,
    taxRate: 0.45, wageFactor: 0.3, wealth: 0.28, valueCoef: 0.55,
    promotesTo: 'de1', promotionSpots: 2, relegatesTo: null, relegationSpots: 0,
    europeanSpots: { ucl: 0, uel: 0 }, exotic: false,
    description: "Deuxième division de clubs mythiques aux affluences record.",
  },
  // -------------------------------------------------------- Ligues tremplins
  {
    id: 'be1', name: 'Pro League', shortName: 'JPL', country: 'Belgique', countryCode: 'BEL', flag: '🇧🇪', tier: 1, teamCount: 16,
    taxRate: 0.5, wageFactor: 0.35, wealth: 0.35, valueCoef: 0.7,
    promotesTo: null, promotionSpots: 0, relegatesTo: null, relegationSpots: 0,
    europeanSpots: { ucl: 1, uel: 1 }, exotic: false,
    description: "Ligue tremplin par excellence : temps de jeu, vitrine européenne et revente rapide.",
  },
  {
    id: 'nl1', name: 'Eredivisie', shortName: 'ERE', country: 'Pays-Bas', countryCode: 'NED', flag: '🇳🇱', tier: 1, teamCount: 18,
    taxRate: 0.495, wageFactor: 0.4, wealth: 0.4, valueCoef: 0.75,
    promotesTo: null, promotionSpots: 0, relegatesTo: null, relegationSpots: 0,
    europeanSpots: { ucl: 2, uel: 1 }, exotic: false,
    description: "Football offensif et formation d'élite : la meilleure rampe de lancement pour les jeunes.",
  },
  // --------------------------------------------------------- Ligues exotiques
  {
    id: 'sa1', name: 'Saudi Pro League', shortName: 'SPL', country: 'Arabie saoudite', countryCode: 'KSA', flag: '🇸🇦', tier: 1, teamCount: 16,
    taxRate: 0.0, wageFactor: 1.9, wealth: 1.2, valueCoef: 0.8,
    promotesTo: null, promotionSpots: 0, relegatesTo: null, relegationSpots: 0,
    europeanSpots: { ucl: 0, uel: 0 }, exotic: true,
    description: "Salaires astronomiques et zéro impôt… mais visibilité réduite pour la sélection et le Ballon d'Or.",
  },
  {
    id: 'us1', name: 'Major League Soccer', shortName: 'MLS', country: 'États-Unis', countryCode: 'USA', flag: '🇺🇸', tier: 1, teamCount: 16,
    taxRate: 0.37, wageFactor: 0.6, wealth: 0.6, valueCoef: 0.6,
    promotesTo: null, promotionSpots: 0, relegatesTo: null, relegationSpots: 0,
    europeanSpots: { ucl: 0, uel: 0 }, exotic: true,
    description: "Ligue fermée en pleine croissance, gros contrats marketing et style de vie hollywoodien.",
  },
];

const LEAGUE_INDEX: Record<string, LeagueDef> = Object.fromEntries(LEAGUES.map((l) => [l.id, l]));

export function getLeague(id: string): LeagueDef {
  const league = LEAGUE_INDEX[id];
  if (!league) throw new Error(`Ligue inconnue : ${id}`);
  return league;
}

/** Pays proposant des ligues, dans l'ordre d'affichage. */
export const LEAGUE_COUNTRIES: string[] = Array.from(new Set(LEAGUES.map((l) => l.country)));

export function getLeaguesByCountry(country: string): LeagueDef[] {
  return LEAGUES.filter((l) => l.country === country).sort((a, b) => a.tier - b.tier);
}

/** Coupe nationale (élimination directe) de chaque pays. */
export const NATIONAL_CUPS: Record<string, string> = {
  FRA: 'Coupe de France',
  ENG: 'FA Cup',
  ESP: 'Copa del Rey',
  ITA: 'Coppa Italia',
  GER: 'DFB-Pokal',
  BEL: 'Coupe de Belgique',
  NED: 'KNVB Beker',
  KSA: 'Coupe du Roi',
  USA: 'US Open Cup',
};
