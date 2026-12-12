import type { Career, Fixture, NationDef, PendingEvent } from '../store/types';
import { findNation, getNation, NATIONS } from '../data/nations';
import { getLeague } from '../data/leagues';
import { computeGen } from './progression';
import { clamp, Rng } from './random';
import { clubLeagueId } from './world';
import type { ProgressEvent } from './europe';

// ============================================================================
// Équipe nationale : convocations, double nationalité, tournois (Euro / Mondial).
// ============================================================================

export const TOURNAMENT_GROUP = 'Phase de groupes';
export const TOURNAMENT_KO = ['Huitièmes de finale', 'Quarts de finale', 'Demi-finales', 'Finale'];
const CONTINENTAL: Record<NationDef['confederation'], string> = {
  UEFA: 'Euro',
  CONMEBOL: 'Copa América',
  CAF: "Coupe d'Afrique des Nations",
  AFC: "Coupe d'Asie",
  CONCACAF: 'Gold Cup',
};

/** Niveau de sélection requis pour être appelé en équipe A. */
export function nationalThreshold(code: string): number {
  return Math.round(45 + getNation(code).teamStrength * 0.35);
}

/** Note moyenne de la saison (6,5 par défaut). */
export function seasonAverageRating(career: Career): number {
  const s = career.seasonStats;
  return s.ratedMatches >= 3 ? s.ratingSum / s.ratedMatches : 6.5;
}

/** Score de sélection : GEN + forme de la saison + réputation − exposition de la ligue. */
export function selectionScore(career: Career): number {
  const gen = computeGen(career.player.attributes, career.player.position);
  const league = getLeague(clubLeagueId(career, career.clubId));
  const exposure = league.exotic ? -4 : league.tier === 1 ? 0 : league.tier === 2 ? -3 : -6;
  const playing = career.seasonStats.appearances >= 3 ? 0 : -2;
  return gen + (seasonAverageRating(career) - 6.5) * 4 + career.player.gauges.reputation / 25 + exposure + playing;
}

/** Tournoi de l'été suivant la saison (null si pas d'année de tournoi). */
export function tournamentName(seasonYear: number, nationCode: string): string | null {
  const year = seasonYear + 1;
  if (year % 4 === 2) return `Coupe du Monde ${year}`;
  if (year % 4 === 0) return `${CONTINENTAL[getNation(nationCode).confederation]} ${year}`;
  return null;
}

function competitionFor(week: number, seasonYear: number, nation: NationDef): string {
  const next = tournamentName(seasonYear, nation.code) ?? tournamentName(seasonYear + 1, nation.code);
  if (week >= 32 && !tournamentName(seasonYear, nation.code) && nation.confederation === 'UEFA') return 'Ligue des Nations';
  if (next) return `Qualifications ${next.replace(/ \d{4}$/, '')}`;
  return 'Match amical international';
}

function drawNationOpponent(nation: NationDef, rng: Rng, exclude: string[]): string {
  const same = NATIONS.filter((n) => n.code !== nation.code && !exclude.includes(n.code) && n.confederation === nation.confederation);
  const pool = same.length >= 2 && rng.chance(0.8) ? same : NATIONS.filter((n) => n.code !== nation.code && !exclude.includes(n.code));
  return rng.pick(pool).code;
}

function nationalFixture(rng: Rng, career: Career, week: number, competition: string, round: string, opponentId: string): Fixture {
  const slot = career.season.fixtures.filter((f) => f.week === week).length + 1;
  return { id: rng.id('fx'), week, slot, kind: 'national', competition, round, opponentId, home: rng.chance(0.5), derby: false, result: null };
}

/** Ajoute les 2 matchs de la trêve internationale pour la sélection du joueur. */
export function addBreakFixtures(career: Career, week: number, rng: Rng): void {
  const code = career.player.nationalTeam;
  if (!code) return;
  const nation = getNation(code);
  const competition = competitionFor(week, career.clock.year, nation);
  const used: string[] = [];
  for (let i = 0; i < 2; i++) {
    const opp = drawNationOpponent(nation, rng, used);
    used.push(opp);
    career.season.fixtures.push(nationalFixture(rng, career, week, competition, competition.startsWith('Match amical') ? 'Amical' : `Match ${i + 1}`, opp));
  }
  career.season.fixtures.sort((a, b) => a.week - b.week || a.slot - b.slot);
  career.national.calledUp = true;
}

/** Crée le tournoi d'été (phase de groupes en semaine 45). */
export function startTournament(career: Career, rng: Rng): string | null {
  const code = career.player.nationalTeam;
  if (!code) return null;
  const name = tournamentName(career.clock.year, code);
  if (!name) return null;
  career.season.tournament = { name, alive: true, groupPoints: 0 };
  const nation = getNation(code);
  const used: string[] = [];
  for (let i = 0; i < 3; i++) {
    const pool = name.startsWith('Coupe du Monde') ? NATIONS.filter((n) => n.code !== code && !used.includes(n.code)) : undefined;
    const opp = pool ? rng.pick(pool).code : drawNationOpponent(nation, rng, used);
    used.push(opp);
    career.season.fixtures.push(nationalFixture(rng, career, 45, name, `${TOURNAMENT_GROUP} · J${i + 1}`, opp));
  }
  career.season.fixtures.sort((a, b) => a.week - b.week || a.slot - b.slot);
  return name;
}

/** Progression dans le tournoi après un match de sélection. */
export function progressTournament(career: Career, fixture: Fixture, won: boolean, rng: Rng): ProgressEvent[] {
  const t = career.season.tournament;
  if (!t || fixture.kind !== 'national' || fixture.competition !== t.name || !fixture.result) return [];
  const code = career.player.nationalTeam;
  if (!code) return [];
  const nation = getNation(code);
  const r = fixture.result;
  const used = career.season.fixtures.filter((f) => f.competition === t.name).map((f) => f.opponentId);
  if (fixture.round.startsWith(TOURNAMENT_GROUP)) {
    t.groupPoints += r.goalsFor > r.goalsAgainst ? 3 : r.goalsFor === r.goalsAgainst ? 1 : 0;
    const remaining = career.season.fixtures.some((f) => f.competition === t.name && f.round.startsWith(TOURNAMENT_GROUP) && !f.result);
    if (remaining) return [];
    const qualified = t.groupPoints >= 4 || (t.groupPoints === 3 && rng.chance(0.5));
    if (!qualified) {
      t.alive = false;
      return [{ text: `${nation.flag} ${nation.name} éliminé dès la phase de groupes de la ${t.name} (${t.groupPoints} pts).`, tone: 'bad' }];
    }
    const opp = drawNationOpponent(nation, rng, used);
    career.season.fixtures.push(nationalFixture(rng, career, 46, t.name, TOURNAMENT_KO[0] ?? 'Huitièmes de finale', opp));
    return [{ text: `${nation.flag} Qualifiés pour les huitièmes de finale de la ${t.name} !`, tone: 'good' }];
  }
  const idx = TOURNAMENT_KO.indexOf(fixture.round);
  if (!won) {
    t.alive = false;
    return [{ text: `${nation.flag} Fin de l'aventure en ${fixture.round.toLowerCase()} de la ${t.name}.`, tone: 'bad' }];
  }
  if (idx === TOURNAMENT_KO.length - 1) {
    t.alive = false;
    career.trophies.push({ id: rng.id('tr'), name: t.name, season: career.clock.year, clubId: null, kind: 'national' });
    career.flags[`intlWin_${career.clock.year}`] = t.name.startsWith('Coupe du Monde') ? 2 : 1;
    return [{ text: `🏆 ${nation.flag} ${nation.name} remporte la ${t.name} !`, tone: 'good' }];
  }
  const next = TOURNAMENT_KO[idx + 1];
  if (!next) return [];
  const pool = NATIONS.filter((n) => n.code !== code && !used.includes(n.code));
  const opp = rng.weighted(pool, pool.map((n) => Math.pow(n.teamStrength / 70, 6))).code;
  career.season.fixtures.push(nationalFixture(rng, career, 46, t.name, next, opp));
  return [{ text: `${nation.flag} Qualifiés pour les ${next.toLowerCase()} de la ${t.name} !`, tone: 'good' }];
}

/** Participation à un match de sélection selon le rang dans la hiérarchie nationale. */
export function nationalStartProbability(career: Career): { start: number; sub: number } {
  const code = career.player.nationalTeam ?? career.player.nationality;
  const margin = selectionScore(career) - nationalThreshold(code);
  return {
    start: clamp(0.35 + margin * 0.07, 0.15, 0.95),
    sub: clamp(0.55 + margin * 0.05, 0.3, 0.9),
  };
}

export interface CallUpOutcome {
  events: ProgressEvent[];
  pending: PendingEvent | null;
}

/**
 * Évalue la convocation pour la trêve de la semaine « breakWeek » (appelé en fin de semaine précédente).
 * Gère le choix de la double nationalité (décision bloquante).
 */
export function evaluateCallUp(career: Career, breakWeek: number, rng: Rng, absWeek: number): CallUpOutcome {
  const { player } = career;
  const events: ProgressEvent[] = [];
  if (player.injury && player.injury.weeksRemaining > 1) return { events, pending: null };
  const score = selectionScore(career) + rng.float(-1.5, 1.5);
  const tournamentNext = breakWeek === 36 && tournamentName(career.clock.year, player.nationalTeam ?? player.nationality) !== null;

  if (!player.nationalTeam) {
    const candidates = [player.nationality, player.secondNationality].filter((c): c is string => !!c && !!findNation(c));
    const calling = candidates.filter((c) => score >= nationalThreshold(c));
    if (calling.length === 0) {
      return youthCallUp(career, score, candidates[0] ?? player.nationality, events);
    }
    if (candidates.length > 1) {
      const nations = calling.map((c) => getNation(c));
      const pending: PendingEvent = {
        uid: rng.id('ev'),
        eventId: 'dual_nationality',
        title: 'Le choix d\'une vie',
        body:
          calling.length > 1
            ? `Les deux fédérations te convoquent pour la prochaine trêve : ${nations.map((n) => `${n.flag} ${n.name}`).join(' et ')}. Ton premier match officiel scellera ton choix, définitivement.`
            : `${nations[0]?.flag} ${nations[0]?.name} te convoque pour la prochaine trêve. Accepter, c'est renoncer pour toujours à l'autre sélection.`,
        from: 'Fédérations nationales',
        options: [
          ...nations.map((n) => ({ id: `choose_${n.code}`, label: `Choisir ${n.name} ${n.flag}`, hint: `Sélection de niveau ${n.teamStrength}/100` })),
          { id: 'wait', label: 'Décliner pour le moment', hint: 'Garder les deux portes ouvertes (risque de vexer les sélectionneurs)' },
        ],
        context: { week: String(breakWeek), absWeek: String(absWeek), tournament: tournamentNext ? '1' : '0' },
        style: 'national',
      };
      return { events, pending };
    }
    player.nationalTeam = calling[0] ?? player.nationality;
  }

  const code = player.nationalTeam;
  if (!code) return { events, pending: null };
  const nation = getNation(code);
  if (score >= nationalThreshold(code)) {
    addBreakFixtures(career, breakWeek, rng);
    career.national.lastCallUp = absWeek;
    events.push({ text: `${nation.flag} Convoqué en équipe de ${nation.name} pour la trêve internationale !`, tone: 'good' });
    if (tournamentNext && score >= nationalThreshold(code) - 1) {
      career.flags[`tournamentSquad_${career.clock.year}`] = 1;
    }
    return { events, pending: null };
  }
  return youthCallUp(career, score, code, events);
}

function youthCallUp(career: Career, score: number, code: string, events: ProgressEvent[]): CallUpOutcome {
  const { player } = career;
  if (player.age <= 21 && score >= nationalThreshold(code) - 9) {
    career.national.youthCaps += 2;
    player.gauges.reputation = clamp(player.gauges.reputation + 0.6, 0, 100);
    player.gauges.morale = clamp(player.gauges.morale + 3, 0, 100);
    const nation = getNation(code);
    events.push({ text: `${nation.flag} Convoqué avec les Espoirs (${nation.name}) : 2 sélections de plus.`, tone: 'good' });
  }
  return { events, pending: null };
}

/** Décision de double nationalité. */
export function resolveDualNationality(career: Career, optionId: string, rng: Rng): string {
  const week = Number(career.pendingEvents[0]?.context.week ?? '0');
  if (optionId === 'wait') {
    career.player.relations.media = clamp(career.player.relations.media - 3, 0, 100);
    return 'Tu prends le temps de la réflexion. Les deux fédérations patienteront… pour l\'instant.';
  }
  const code = optionId.replace('choose_', '');
  const nation = getNation(code);
  career.player.nationalTeam = code;
  if (week > 0) addBreakFixtures(career, week, rng);
  career.national.lastCallUp = career.clock.year * 100 + week;
  career.player.gauges.morale = clamp(career.player.gauges.morale + 6, 0, 100);
  career.player.relations.fans = clamp(career.player.relations.fans + 2, 0, 100);
  return `C'est officiel : tu défendras les couleurs ${nation.flag} de ${nation.name}. Un choix définitif.`;
}
