import type { AttributeKey, Career, Fixture, PitchStateId, WeatherId } from '../store/types';
import type { ClimateId, SeasonPeriod } from '../data/conditions';
import { CLIMATE_WEATHER, COUNTRY_CLIMATE, getPitchState, getWeather, WEATHER_TEMPERATURE } from '../data/conditions';
import { findClub, getClub } from '../data/clubs';
import { findNation } from '../data/nations';
import { isBigMatch, isKnockout } from './calendar';
import { clamp, Rng } from './random';

// ============================================================================
// Conditions de match (v3) : météo, pelouse, hostilité du stade.
// Les conditions sont dérivées de façon déterministe de la graine de carrière et
// de l'identifiant du match : aucune donnée supplémentaire n'est sauvegardée et
// la « météo annoncée » d'un match à venir est identique le jour J.
// ============================================================================

export interface MatchConditions {
  weather: WeatherId;
  pitch: PitchStateId;
  /** Température en °C. */
  temperature: number;
  /** Hostilité du public adverse (0 = à domicile, 100 = enfer). */
  hostility: number;
  /** Pays du stade. */
  venueCountry: string;
  /** Description courte de l'ambiance. */
  crowdLabel: string;
}

/** Hachage FNV-1a 32 bits (graine locale déterministe). */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function seasonPeriod(week: number): SeasonPeriod {
  if (week <= 9 || week >= 41) return 'summer';
  if (week >= 18 && week <= 34) return 'winter';
  return 'autumn';
}

function climateOf(country: string): ClimateId {
  return COUNTRY_CLIMATE[country] ?? 'oceanic';
}

/** Pays et équipement du stade où se joue le match. */
function venue(career: Career, fixture: Fixture): { country: string; facilities: number } {
  if (fixture.kind === 'national') {
    const code = fixture.home ? (career.player.nationalTeam ?? career.player.nationality) : fixture.opponentId;
    return { country: findNation(code)?.name ?? 'France', facilities: 5 };
  }
  const homeClub = fixture.home ? getClub(career.clubId) : findClub(fixture.opponentId);
  return { country: homeClub?.country ?? 'France', facilities: homeClub?.facilities ?? 3 };
}

function rollPitch(weather: WeatherId, facilities: number, period: SeasonPeriod, rng: Rng): PitchStateId {
  const good = facilities >= 4;
  switch (weather) {
    case 'heavy_rain':
      return rng.chance(good ? 0.25 : 0.65) ? 'waterlogged' : rng.chance(0.4) ? 'worn' : 'perfect';
    case 'snow':
      return rng.chance(good ? 0.3 : 0.6) ? 'frozen' : 'worn';
    case 'heatwave':
      return rng.chance(0.7) ? 'dry' : good ? 'perfect' : 'worn';
    default:
      if (period === 'winter' && rng.chance(good ? 0.1 : 0.35)) return 'worn';
      return rng.chance(good ? 0.85 : 0.6) ? 'perfect' : 'worn';
  }
}

function hostilityFor(fixture: Fixture): number {
  if (fixture.kind === 'friendly') return fixture.home ? 0 : 15;
  if (fixture.round === 'Finale') return 35;
  if (fixture.home) return 0;
  let h: number;
  if (fixture.kind === 'national') {
    const nation = findNation(fixture.opponentId);
    h = 40 + (nation ? nation.teamStrength * 0.25 : 10);
  } else {
    const opp = findClub(fixture.opponentId);
    h = 22 + (opp ? opp.prestige * 0.35 : 15);
  }
  if (fixture.derby) h += 25;
  if (isBigMatch(fixture)) h += 8;
  if (fixture.kind === 'europe' && isKnockout(fixture)) h += 10;
  return Math.round(clamp(h, 0, 100));
}

function crowdLabel(hostility: number, home: boolean): string {
  if (home) return 'Ton public pousse derrière toi';
  if (hostility >= 80) return 'Chaudron infernal';
  if (hostility >= 60) return 'Stade hostile';
  if (hostility >= 40) return 'Ambiance tendue';
  return 'Public calme';
}

/** Conditions du match (déterministes pour une carrière et un match donnés). */
export function matchConditions(career: Career, fixture: Fixture): MatchConditions {
  const rng = new Rng(hashString(`${career.seed}:${fixture.id}:${fixture.week}`));
  const place = venue(career, fixture);
  const period = seasonPeriod(fixture.week);
  const table = CLIMATE_WEATHER[climateOf(place.country)][period];
  const ids = Object.keys(table) as WeatherId[];
  const weather = rng.weighted(ids, ids.map((id) => table[id] ?? 0));
  const [tMin, tMax] = WEATHER_TEMPERATURE[weather];
  const temperature = Math.round(rng.float(tMin, tMax));
  const pitch = rollPitch(weather, place.facilities, period, rng);
  const hostility = hostilityFor(fixture);
  return { weather, pitch, temperature, hostility, venueCountry: place.country, crowdLabel: crowdLabel(hostility, fixture.home && fixture.kind !== 'friendly') };
}

/**
 * Points de sang-froid perdus face au public adverse.
 * Le trait « Fébrile » amplifie l'effet, « Clutch » et le capitanat l'atténuent.
 */
export function composurePenalty(career: Career, hostility: number): number {
  if (hostility <= 0) return 0;
  const traits = career.player.traits;
  let mult = 1;
  if (traits.includes('nervous')) mult *= 1.6;
  if (traits.includes('clutch')) mult *= 0.5;
  if (traits.includes('crowd_favorite')) mult *= 0.85;
  if (career.player.isCaptain) mult *= 0.85;
  const experience = clamp((career.player.age - 18) / 14, 0, 1);
  return Math.round(hostility * 0.16 * mult * (1 - experience * 0.35));
}

/** Attribut effectif pendant le match (le sang-froid subit l'hostilité du stade). */
export function effectiveAttribute(career: Career, conditions: MatchConditions, key: AttributeKey): number {
  const base = career.player.attributes[key];
  if (key !== 'composure') return base;
  return clamp(base - composurePenalty(career, conditions.hostility), 1, 99);
}

/** Multiplicateur de fatigue (canicule : +25 %). */
export function fatigueMultiplier(conditions: Pick<MatchConditions, 'weather'>): number {
  return getWeather(conditions.weather).fatigueMult;
}

/** Résumé lisible pour l'interface. */
export function conditionsSummary(c: MatchConditions): string {
  const w = getWeather(c.weather);
  const p = getPitchState(c.pitch);
  return `${w.icon} ${w.label}, ${c.temperature} °C · Pelouse ${p.label.toLowerCase()}`;
}
