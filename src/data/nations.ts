import type { NationDef } from '../store/types';

export const NATIONS: NationDef[] = [
  { code: 'FRA', name: 'France', demonym: 'Français', flag: '🇫🇷', namePool: 'fr', teamStrength: 92, confederation: 'UEFA' },
  { code: 'ENG', name: 'Angleterre', demonym: 'Anglais', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', namePool: 'en', teamStrength: 89, confederation: 'UEFA' },
  { code: 'ESP', name: 'Espagne', demonym: 'Espagnol', flag: '🇪🇸', namePool: 'es', teamStrength: 91, confederation: 'UEFA' },
  { code: 'ITA', name: 'Italie', demonym: 'Italien', flag: '🇮🇹', namePool: 'it', teamStrength: 84, confederation: 'UEFA' },
  { code: 'GER', name: 'Allemagne', demonym: 'Allemand', flag: '🇩🇪', namePool: 'de', teamStrength: 86, confederation: 'UEFA' },
  { code: 'POR', name: 'Portugal', demonym: 'Portugais', flag: '🇵🇹', namePool: 'pt', teamStrength: 87, confederation: 'UEFA' },
  { code: 'NED', name: 'Pays-Bas', demonym: 'Néerlandais', flag: '🇳🇱', namePool: 'nl', teamStrength: 84, confederation: 'UEFA' },
  { code: 'BEL', name: 'Belgique', demonym: 'Belge', flag: '🇧🇪', namePool: 'nl', teamStrength: 81, confederation: 'UEFA' },
  { code: 'CRO', name: 'Croatie', demonym: 'Croate', flag: '🇭🇷', namePool: 'slav', teamStrength: 80, confederation: 'UEFA' },
  { code: 'SUI', name: 'Suisse', demonym: 'Suisse', flag: '🇨🇭', namePool: 'de', teamStrength: 76, confederation: 'UEFA' },
  { code: 'POL', name: 'Pologne', demonym: 'Polonais', flag: '🇵🇱', namePool: 'slav', teamStrength: 72, confederation: 'UEFA' },
  { code: 'SRB', name: 'Serbie', demonym: 'Serbe', flag: '🇷🇸', namePool: 'slav', teamStrength: 72, confederation: 'UEFA' },
  { code: 'BRA', name: 'Brésil', demonym: 'Brésilien', flag: '🇧🇷', namePool: 'br', teamStrength: 90, confederation: 'CONMEBOL' },
  { code: 'ARG', name: 'Argentine', demonym: 'Argentin', flag: '🇦🇷', namePool: 'ar', teamStrength: 93, confederation: 'CONMEBOL' },
  { code: 'URU', name: 'Uruguay', demonym: 'Uruguayen', flag: '🇺🇾', namePool: 'ar', teamStrength: 80, confederation: 'CONMEBOL' },
  { code: 'COL', name: 'Colombie', demonym: 'Colombien', flag: '🇨🇴', namePool: 'ar', teamStrength: 79, confederation: 'CONMEBOL' },
  { code: 'MAR', name: 'Maroc', demonym: 'Marocain', flag: '🇲🇦', namePool: 'maghreb', teamStrength: 83, confederation: 'CAF' },
  { code: 'ALG', name: 'Algérie', demonym: 'Algérien', flag: '🇩🇿', namePool: 'maghreb', teamStrength: 72, confederation: 'CAF' },
  { code: 'TUN', name: 'Tunisie', demonym: 'Tunisien', flag: '🇹🇳', namePool: 'maghreb', teamStrength: 66, confederation: 'CAF' },
  { code: 'SEN', name: 'Sénégal', demonym: 'Sénégalais', flag: '🇸🇳', namePool: 'afr', teamStrength: 78, confederation: 'CAF' },
  { code: 'CIV', name: "Côte d'Ivoire", demonym: 'Ivoirien', flag: '🇨🇮', namePool: 'afr', teamStrength: 75, confederation: 'CAF' },
  { code: 'CMR', name: 'Cameroun', demonym: 'Camerounais', flag: '🇨🇲', namePool: 'afr', teamStrength: 70, confederation: 'CAF' },
  { code: 'MLI', name: 'Mali', demonym: 'Malien', flag: '🇲🇱', namePool: 'afr', teamStrength: 68, confederation: 'CAF' },
  { code: 'COD', name: 'RD Congo', demonym: 'Congolais', flag: '🇨🇩', namePool: 'afr', teamStrength: 67, confederation: 'CAF' },
  { code: 'NGA', name: 'Nigeria', demonym: 'Nigérian', flag: '🇳🇬', namePool: 'afr', teamStrength: 73, confederation: 'CAF' },
  { code: 'KSA', name: 'Arabie saoudite', demonym: 'Saoudien', flag: '🇸🇦', namePool: 'gulf', teamStrength: 62, confederation: 'AFC' },
  { code: 'JPN', name: 'Japon', demonym: 'Japonais', flag: '🇯🇵', namePool: 'us', teamStrength: 77, confederation: 'AFC' },
  { code: 'USA', name: 'États-Unis', demonym: 'Américain', flag: '🇺🇸', namePool: 'us', teamStrength: 74, confederation: 'CONCACAF' },
  { code: 'MEX', name: 'Mexique', demonym: 'Mexicain', flag: '🇲🇽', namePool: 'es', teamStrength: 74, confederation: 'CONCACAF' },
  { code: 'CAN', name: 'Canada', demonym: 'Canadien', flag: '🇨🇦', namePool: 'us', teamStrength: 68, confederation: 'CONCACAF' },
];

const NATION_INDEX: Record<string, NationDef> = Object.fromEntries(NATIONS.map((n) => [n.code, n]));

export function getNation(code: string): NationDef {
  const nation = NATION_INDEX[code];
  if (!nation) throw new Error(`Nation inconnue : ${code}`);
  return nation;
}

export function findNation(code: string | null | undefined): NationDef | undefined {
  return code ? NATION_INDEX[code] : undefined;
}

/** Correspondance pays d'une ligue → nation (pour générer les noms des coéquipiers). */
export const LEAGUE_COUNTRY_TO_NATION: Record<string, string> = {
  FRA: 'FRA',
  ENG: 'ENG',
  ESP: 'ESP',
  ITA: 'ITA',
  GER: 'GER',
  BEL: 'BEL',
  NED: 'NED',
  KSA: 'KSA',
  USA: 'USA',
};
