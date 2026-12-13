import type { ActionId, AttributeKey, Career, ReportTone } from '../store/types';
import { getClub } from '../data/clubs';
import { getNation } from '../data/nations';
import { fixturesOfWeek } from './calendar';
import { attributesByCategory, keyAttributes } from './progression';
import { clamp, Rng } from './random';
import { leagueNationCode } from './squad';
import { absoluteWeek } from './time';
import { applyAttributeGain, BASE_SESSION_GAIN } from './training';

// ============================================================================
// Actions spéciales : elles débloquent quelque chose (potentiel, adaptation,
// préparation de match) au lieu d'un simple gain d'énergie ou d'attribut.
// ============================================================================

export const SPECIAL_ACTIONS: ActionId[] = ['legend_session', 'abroad_camp', 'scout_opponent', 'charity_visit', 'language_course'];

const LEGEND_COOLDOWN = 6;

function nowAbs(career: Career): number {
  return absoluteWeek(career.clock.year, career.clock.week);
}

/** Le joueur évolue-t-il dans un pays dont il ne parle pas la langue ? */
export function languageTarget(career: Career): { key: string; country: string } | null {
  const club = getClub(career.clubId);
  const code = leagueNationCode(club);
  const clubNation = getNation(code);
  const myNation = getNation(career.player.nationality);
  if (clubNation.namePool === myNation.namePool) return null;
  return { key: `lang_${clubNation.namePool}`, country: clubNation.name };
}

/** Raison pour laquelle une action spéciale est indisponible (null = disponible). */
export function specialLockReason(career: Career, id: ActionId): string | null {
  const { player } = career;
  const officialThisWeek = fixturesOfWeek(career.season, career.clock.week).some((f) => f.kind !== 'friendly');
  switch (id) {
    case 'legend_session': {
      if (player.gauges.reputation < 30) return 'Réputation 30 requise : les légendes ne reçoivent pas n\'importe qui';
      const last = career.flags.legend_last;
      if (last !== undefined && nowAbs(career) - last < LEGEND_COOLDOWN) return `Prochaine séance dans ${LEGEND_COOLDOWN - (nowAbs(career) - last)} sem.`;
      return null;
    }
    case 'abroad_camp':
      if (career.flags[`abroad_camp_${career.clock.year}`]) return 'Une seule fois par saison';
      if (officialThisWeek) return 'Uniquement lors d\'une semaine sans match officiel (trêve)';
      return null;
    case 'scout_opponent':
      if (!officialThisWeek) return 'Aucun match officiel cette semaine';
      return null;
    case 'charity_visit':
      if (player.gauges.reputation < 15) return 'Réputation 15 requise';
      return null;
    case 'language_course': {
      const target = languageTarget(career);
      if (!target) return 'Tu parles déjà la langue du pays';
      if ((career.flags[target.key] ?? 0) >= 100) return `Tu parles couramment (${target.country})`;
      return null;
    }
    default:
      return null;
  }
}

export interface SpecialResult {
  text: string;
  tone: ReportTone;
  /** Événement marquant à afficher dans le bilan de la semaine. */
  headline?: string;
}

/** Exécute une action spéciale. */
export function applySpecialAction(career: Career, id: ActionId, rng: Rng, gains: Partial<Record<AttributeKey, number>>): SpecialResult {
  const { player } = career;
  const rel = (key: keyof typeof player.relations, d: number): void => {
    player.relations[key] = clamp(player.relations[key] + d, 0, 100);
  };
  switch (id) {
    case 'legend_session': {
      career.flags.legend_last = nowAbs(career);
      applyAttributeGain(career, keyAttributes(player.position, 2), BASE_SESSION_GAIN * 2.2, rng, gains);
      applyAttributeGain(career, ['composure', 'vision'], BASE_SESSION_GAIN * 0.8, rng, gains);
      player.gauges.morale = clamp(player.gauges.morale + 4, 0, 100);
      if (player.potential < 99 && rng.chance(0.3)) {
        player.potential = Math.min(99, player.potential + 1);
        return { text: 'Une ancienne gloire du club te transmet un secret de carrière : potentiel +1 !', tone: 'good', headline: 'Le conseil d\'une légende fait grimper ton potentiel (+1).' };
      }
      return { text: 'Séance particulière avec une légende du club : gestes affinés et confiance en hausse.', tone: 'good' };
    }
    case 'abroad_camp': {
      career.flags[`abroad_camp_${career.clock.year}`] = 1;
      applyAttributeGain(career, attributesByCategory('physique'), BASE_SESSION_GAIN * 2.4, rng, gains);
      applyAttributeGain(career, ['consistency', 'composure'], BASE_SESSION_GAIN * 1.2, rng, gains);
      player.gauges.form = clamp(player.gauges.form + 6, 0, 100);
      player.gauges.morale = clamp(player.gauges.morale + 5, 0, 100);
      player.gauges.reputation = clamp(player.gauges.reputation + 0.5, 0, 100);
      return { text: 'Stage intensif à l\'étranger avec un préparateur réputé : physique transformé, forme au sommet.', tone: 'good', headline: 'Ton stage à l\'étranger porte ses fruits : forme et physique en hausse.' };
    }
    case 'scout_opponent':
      career.flags.scouted = nowAbs(career);
      applyAttributeGain(career, ['vision'], BASE_SESSION_GAIN * 0.5, rng, gains);
      return { text: 'Tu as décortiqué les vidéos du prochain adversaire : +5 % de réussite sur tes moments clés cette semaine.', tone: 'good' };
    case 'charity_visit':
      rel('fans', 5);
      rel('media', 4);
      player.gauges.reputation = clamp(player.gauges.reputation + 0.6, 0, 100);
      player.gauges.morale = clamp(player.gauges.morale + 3, 0, 100);
      return { text: 'Ta visite à l\'hôpital pédiatrique émeut le public. Les médias saluent ton geste.', tone: 'good' };
    case 'language_course': {
      const target = languageTarget(career);
      if (!target) return { text: 'Tu parles déjà la langue du pays.', tone: 'neutral' };
      const progress = Math.min(100, (career.flags[target.key] ?? 0) + rng.int(18, 28));
      career.flags[target.key] = progress;
      rel('dressingRoom', 2);
      if (progress >= 100) {
        rel('dressingRoom', 8);
        rel('media', 4);
        player.gauges.morale = clamp(player.gauges.morale + 5, 0, 100);
        return { text: `Tu parles désormais couramment la langue (${target.country}) ! Le vestiaire t'adopte.`, tone: 'good', headline: `Tu maîtrises la langue du pays : intégration réussie (${target.country}).` };
      }
      return { text: `Cours de langue : ${progress}/100. Les échanges avec tes coéquipiers deviennent plus faciles.`, tone: 'good' };
    }
    default:
      return { text: '', tone: 'neutral' };
  }
}

/** Bonus de réussite en match si le joueur a étudié l'adversaire cette semaine. */
export function scoutingBonus(career: Career): number {
  return career.flags.scouted === nowAbs(career) ? 0.05 : 0;
}
