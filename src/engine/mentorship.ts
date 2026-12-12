import type { Career, MenteeState, PendingEvent, TraitId } from '../store/types';
import { CLUBS, getClub } from '../data/clubs';
import { getLeague } from '../data/leagues';
import { getTrait } from '../data/traits';
import { getPositionInfo } from './progression';
import { clamp, Rng } from './random';
import { generatePersonName } from './squad';
import { absoluteWeek, weeksBetween } from './time';
import { pushMessage } from './inbox';

// ============================================================================
// Mentorat (v3) : à partir de 30 ans, encadrer une pépite de 17 ans du club.
// Elle progresse plus vite, hérite d'un PlayStyle (trait) et te cite lors de son explosion.
// ============================================================================

export const MENTOR_MIN_AGE = 30;
/** Séances nécessaires avant la transmission d'un PlayStyle. */
export const SESSIONS_FOR_PLAYSTYLE = 6;
/** GEN à partir de laquelle la pépite « explose ». */
export const EXPLOSION_GEN = 76;
const OFFER_COOLDOWN = 20;

export function menteeName(m: MenteeState): string {
  return `${m.firstName} ${m.lastName}`;
}

/** Propose une pépite à encadrer (décision en attente). */
export function maybeMentorOffer(career: Career, rng: Rng): PendingEvent | null {
  if (career.mentee || career.player.age < MENTOR_MIN_AGE || career.retired) return null;
  const now = absoluteWeek(career.clock.year, career.clock.week);
  const last = career.eventLog.mentor_offer;
  if (last !== undefined && weeksBetween(last, now) < OFFER_COOLDOWN) return null;
  if (!rng.chance(0.12)) return null;
  career.eventLog.mentor_offer = now;
  const club = getClub(career.clubId);
  const country = getLeague(club.leagueId).countryCode;
  const kid = generatePersonName(country, rng);
  const position = career.player.position;
  career.flags.mentor_candidate_seed = rng.int(1, 0x7fffffff);
  return {
    uid: rng.id('ev'),
    eventId: 'mentor_offer',
    title: 'Une pépite à encadrer',
    body: `Le directeur du centre de formation de ${club.name} vient te voir : « ${kid.firstName} ${kid.lastName}, 17 ans, joue au même poste que toi (${getPositionInfo(position).label}). Il a un talent fou mais il lui manque un modèle. Accepterais-tu de le prendre sous ton aile ? »\n\nUne pépite encadrée progresse plus vite, peut hériter de l'un de tes PlayStyles et se souviendra de toi.`,
    from: `Centre de formation — ${club.shortName}`,
    options: [
      { id: 'accept', label: 'Devenir son mentor', hint: 'Nouvelle action hebdomadaire « Séance de mentorat »' },
      { id: 'decline', label: 'Me concentrer sur ma carrière', hint: null },
    ],
    context: { firstName: kid.firstName, lastName: kid.lastName },
    style: 'event',
  };
}

/** Démarre le mentorat (réponse positive à l'offre). */
export function startMentorship(career: Career, context: Record<string, string>, rng: Rng): string {
  const club = getClub(career.clubId);
  const local = new Rng(career.flags.mentor_candidate_seed ?? rng.int(1, 0x7fffffff));
  const mentee: MenteeState = {
    firstName: context.firstName ?? 'Jeune',
    lastName: context.lastName ?? 'Talent',
    nationality: getLeague(club.leagueId).countryCode,
    position: career.player.position,
    age: 17,
    gen: clamp(Math.round(club.avgGen * 0.78) + local.int(-2, 3), 52, 68),
    potential: local.int(84, 93),
    clubId: club.id,
    sessions: 0,
    inheritedTrait: null,
    exploded: false,
    startedSeason: career.clock.year,
  };
  career.mentee = mentee;
  career.player.relations.dressingRoom = clamp(career.player.relations.dressingRoom + 3, 0, 100);
  career.player.relations.coach = clamp(career.player.relations.coach + 2, 0, 100);
  return `Tu prends ${menteeName(mentee)} sous ton aile. Planifie des « Séances de mentorat » pour accélérer sa progression.`;
}

function inheritablePlayStyle(career: Career): TraitId | null {
  const positives = career.player.traits.filter((t) => getTrait(t).kind === 'positive');
  return positives[0] ?? null;
}

/** Séance de mentorat (action hebdomadaire). */
export function mentorSession(career: Career, rng: Rng): { text: string; tone: 'good' | 'neutral' } {
  const m = career.mentee;
  if (!m) return { text: 'Aucune pépite à encadrer pour le moment.', tone: 'neutral' };
  if (m.clubId !== career.clubId) {
    m.sessions++;
    m.gen = clamp(m.gen + 0.2, 0, m.potential);
    return { text: `Appel vidéo avec ${menteeName(m)} : tu continues de le conseiller à distance.`, tone: 'neutral' };
  }
  m.sessions++;
  m.gen = clamp(m.gen + rng.float(0.4, 0.8), 0, m.potential);
  career.player.relations.dressingRoom = clamp(career.player.relations.dressingRoom + 1, 0, 100);
  career.player.gauges.morale = clamp(career.player.gauges.morale + 1, 0, 100);
  if (!m.inheritedTrait && m.sessions >= SESSIONS_FOR_PLAYSTYLE) {
    const style = inheritablePlayStyle(career);
    if (style) {
      m.inheritedTrait = style;
      pushMessage(career, rng, {
        from: menteeName(m),
        category: 'club',
        subject: 'Merci pour tout',
        body: `« J'ai bossé tout ce que tu m'as montré. Le staff dit que j'ai maintenant ton style "${getTrait(style).name}". »`,
      });
      return { text: `${menteeName(m)} hérite de ton PlayStyle « ${getTrait(style).name} » !`, tone: 'good' };
    }
  }
  return { text: `Séance avec ${menteeName(m)} : GEN ${Math.floor(m.gen)} (potentiel ${m.potential}).`, tone: 'good' };
}

/** Progression passive hebdomadaire de la pépite et détection de son explosion. */
export function weeklyMentee(career: Career, rng: Rng): string | null {
  const m = career.mentee;
  if (!m) return null;
  const youth = m.age <= 19 ? 1.3 : m.age <= 22 ? 1 : 0.4;
  m.gen = clamp(m.gen + 0.06 * youth, 0, m.potential);
  if (!m.exploded && m.gen >= EXPLOSION_GEN) {
    m.exploded = true;
    const me = `${career.player.firstName} ${career.player.lastName}`;
    career.player.gauges.reputation = clamp(career.player.gauges.reputation + 2, 0, 100);
    career.player.relations.fans = clamp(career.player.relations.fans + 3, 0, 100);
    pushMessage(career, rng, {
      from: 'Médias',
      category: 'médias',
      subject: `${menteeName(m)} explose et cite son mentor`,
      body: `Révélation de la saison, ${menteeName(m)} (${m.age} ans) a déclaré en conférence de presse : « Tout ce que je suis devenu, je le dois à ${me}. Il m'a appris à être un pro. »`,
    });
    return `${menteeName(m)} explose au plus haut niveau et te rend hommage dans la presse !`;
  }
  return null;
}

/** Fin de saison : vieillissement et éventuel départ vers un plus grand club. */
export function endSeasonMentee(career: Career, rng: Rng): string | null {
  const m = career.mentee;
  if (!m) return null;
  m.age++;
  const club = getClub(m.clubId);
  if (m.exploded && m.gen >= club.avgGen + 4 && rng.chance(0.4)) {
    const targets = CLUBS.filter((c) => c.prestige > club.prestige + 5 && c.avgGen <= m.gen + 3);
    if (targets.length > 0) {
      const target = rng.pick(targets);
      m.clubId = target.id;
      return `${menteeName(m)}, ta pépite, signe à ${target.name}.`;
    }
  }
  return null;
}
