// ============================================================================
// Conditions de match : météo, état de la pelouse, climat des pays (données pures).
// ============================================================================

export type WeatherId = 'clear' | 'cloudy' | 'heavy_rain' | 'snow' | 'heatwave' | 'wind';
export type PitchStateId = 'perfect' | 'worn' | 'waterlogged' | 'frozen' | 'dry';
export type ClimateId = 'oceanic' | 'continental' | 'mediterranean' | 'desert' | 'mixed';

export interface WeatherDef {
  id: WeatherId;
  label: string;
  icon: string;
  description: string;
  /** Modificateur de probabilité des gestes techniques (dribble, contrôle, frappe placée). */
  technicalMod: number;
  /** Modificateur des passes longues / centres / ballons aériens. */
  longBallMod: number;
  /** Multiplicateur du nombre de fautes (et donc de cartons et de coups francs). */
  foulMult: number;
  /** Multiplicateur de la fatigue pendant et après le match. */
  fatigueMult: number;
  /** Multiplicateur des buts marqués (ballon glissant, terrain lourd). */
  goalMult: number;
  /** Modificateur des parades et prises de balle du gardien. */
  keeperMod: number;
}

export interface PitchStateDef {
  id: PitchStateId;
  label: string;
  description: string;
  /** Pénalité sur les dribbles et les relances courtes. */
  dribbleMod: number;
  /** Multiplicateur des blessures pendant le match. */
  injuryMult: number;
}

export const WEATHERS: Record<WeatherId, WeatherDef> = {
  clear: {
    id: 'clear',
    label: 'Temps clair',
    icon: '☀️',
    description: 'Conditions idéales, aucun impact sur le jeu.',
    technicalMod: 0,
    longBallMod: 0,
    foulMult: 1,
    fatigueMult: 1,
    goalMult: 1,
    keeperMod: 0,
  },
  cloudy: {
    id: 'cloudy',
    label: 'Ciel couvert',
    icon: '☁️',
    description: 'Temps frais et neutre.',
    technicalMod: 0,
    longBallMod: 0,
    foulMult: 1,
    fatigueMult: 0.97,
    goalMult: 1,
    keeperMod: 0,
  },
  heavy_rain: {
    id: 'heavy_rain',
    label: 'Pluie battante',
    icon: '🌧️',
    description: 'Ballon glissant, contrôles délicats, tacles qui arrivent en retard : plus de fautes.',
    technicalMod: -0.05,
    longBallMod: -0.03,
    foulMult: 1.4,
    fatigueMult: 1.08,
    goalMult: 1.05,
    keeperMod: -0.06,
  },
  snow: {
    id: 'snow',
    label: 'Neige',
    icon: '🌨️',
    description: 'Terrain blanc, ballon orange : la vitesse et la technique sont bridées.',
    technicalMod: -0.07,
    longBallMod: -0.05,
    foulMult: 1.15,
    fatigueMult: 1.12,
    goalMult: 0.85,
    keeperMod: -0.03,
  },
  heatwave: {
    id: 'heatwave',
    label: 'Canicule',
    icon: '🥵',
    description: 'Plus de 35 °C : la fatigue augmente de 25 %, pauses fraîcheur obligatoires.',
    technicalMod: -0.01,
    longBallMod: 0,
    foulMult: 1.05,
    fatigueMult: 1.25,
    goalMult: 0.95,
    keeperMod: 0,
  },
  wind: {
    id: 'wind',
    label: 'Vent violent',
    icon: '💨',
    description: 'Les ballons aériens et les frappes lointaines deviennent une loterie.',
    technicalMod: -0.01,
    longBallMod: -0.07,
    foulMult: 1,
    fatigueMult: 1.03,
    goalMult: 1,
    keeperMod: -0.02,
  },
};

export const PITCH_STATES: Record<PitchStateId, PitchStateDef> = {
  perfect: { id: 'perfect', label: 'Billard', description: 'Pelouse parfaite.', dribbleMod: 0, injuryMult: 1 },
  dry: { id: 'dry', label: 'Sèche et rapide', description: 'Le ballon file, les rebonds sont hauts.', dribbleMod: -0.01, injuryMult: 1.05 },
  worn: { id: 'worn', label: 'Abîmée', description: 'Mottes de terre et faux rebonds.', dribbleMod: -0.03, injuryMult: 1.1 },
  waterlogged: { id: 'waterlogged', label: 'Gorgée d\'eau', description: 'Flaques, ballon qui s\'arrête net : dribbles et passes courtes pénalisés.', dribbleMod: -0.06, injuryMult: 1.15 },
  frozen: { id: 'frozen', label: 'Gelée', description: 'Sol dur et glissant, appuis incertains.', dribbleMod: -0.05, injuryMult: 1.25 },
};

/** Climat dominant par pays (nom tel qu'utilisé dans les ligues et les clubs). */
export const COUNTRY_CLIMATE: Record<string, ClimateId> = {
  France: 'oceanic',
  Angleterre: 'oceanic',
  Belgique: 'oceanic',
  'Pays-Bas': 'oceanic',
  Allemagne: 'continental',
  Espagne: 'mediterranean',
  Italie: 'mediterranean',
  Portugal: 'mediterranean',
  'Arabie saoudite': 'desert',
  'États-Unis': 'mixed',
};

/**
 * Probabilités relatives de chaque météo par climat et par période de la saison.
 * summer : semaines 1–9 et 41–46 ; autumn : 10–17 et 35–40 ; winter : 18–34.
 */
export type SeasonPeriod = 'summer' | 'autumn' | 'winter';

export const CLIMATE_WEATHER: Record<ClimateId, Record<SeasonPeriod, Partial<Record<WeatherId, number>>>> = {
  oceanic: {
    summer: { clear: 50, cloudy: 25, heavy_rain: 10, heatwave: 10, wind: 5 },
    autumn: { clear: 20, cloudy: 35, heavy_rain: 30, wind: 15 },
    winter: { clear: 15, cloudy: 35, heavy_rain: 30, snow: 8, wind: 12 },
  },
  continental: {
    summer: { clear: 50, cloudy: 25, heavy_rain: 10, heatwave: 12, wind: 3 },
    autumn: { clear: 20, cloudy: 40, heavy_rain: 25, snow: 5, wind: 10 },
    winter: { clear: 15, cloudy: 35, heavy_rain: 12, snow: 30, wind: 8 },
  },
  mediterranean: {
    summer: { clear: 55, cloudy: 10, heatwave: 32, wind: 3 },
    autumn: { clear: 45, cloudy: 25, heavy_rain: 20, wind: 10 },
    winter: { clear: 35, cloudy: 35, heavy_rain: 22, snow: 2, wind: 6 },
  },
  desert: {
    summer: { clear: 30, heatwave: 65, wind: 5 },
    autumn: { clear: 55, heatwave: 35, wind: 10 },
    winter: { clear: 75, cloudy: 15, wind: 10 },
  },
  mixed: {
    summer: { clear: 45, cloudy: 15, heavy_rain: 10, heatwave: 25, wind: 5 },
    autumn: { clear: 35, cloudy: 30, heavy_rain: 20, wind: 15 },
    winter: { clear: 25, cloudy: 30, heavy_rain: 15, snow: 20, wind: 10 },
  },
};

/** Température indicative (°C) par météo. */
export const WEATHER_TEMPERATURE: Record<WeatherId, [number, number]> = {
  clear: [12, 26],
  cloudy: [6, 18],
  heavy_rain: [5, 16],
  snow: [-6, 1],
  heatwave: [34, 42],
  wind: [4, 15],
};

export function getWeather(id: WeatherId): WeatherDef {
  return WEATHERS[id];
}

export function getPitchState(id: PitchStateId): PitchStateDef {
  return PITCH_STATES[id];
}
