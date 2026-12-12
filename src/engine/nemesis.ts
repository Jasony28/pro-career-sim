import type { Career, Fixture, FixtureResult, NemesisState, PendingEvent, Position } from '../store/types';
import { CLUBS, findClub, getClub } from '../data/clubs';
import { NATIONS } from '../data/nations';
import { MY_ANSWERS, NEMESIS_QUOTES } from '../data/nemesis';
import type { NemesisMood } from '../data/nemesis';
import { FIRST_LEAGUE_WEEK, LAST_LEAGUE_WEEK, weekInfo } from './calendar';
import { computeGen, getPositionInfo } from './progression';
import { clamp, Rng } from './random';
import { generatePersonName } from './squad';
import { absoluteWeek, weeksBetween } from './time';
import { pushMessage } from './inbox';
import { clubLeagueId } from './world';

// ============================================================================
// Rival de génération (v3) : un prodige du même âge suivi pendant toute la carrière.
// ============================================================================

const MAX_MEETINGS = 15;
const MAX_QUOTES = 14;
const PRESS_COOLDOWN = 6;

export function nemesisName(n: NemesisState): string {
  return `${n.firstName} ${n.lastName}`;
}

/** Génère le rival : même âge, poste proche, autre club (et autre championnat). */
export function createNemesis(career: Pick<Career, 'player' | 'clubId'>, rng: Rng): NemesisState {
  const { player } = career;
  const myClub = getClub(career.clubId);
  const nations = NATIONS.filter((n) => n.teamStrength >= 70 && n.code !== player.nationality);
  const nation = rng.weighted(nations, nations.map((n) => n.teamStrength - 60));
  const name = generatePersonName(nation.code, rng);
  const group = getPositionInfo(player.position).group;
  const position: Position = group === 'GK' ? 'G' : group === 'DEF' ? 'DC' : group === 'MIL' ? (player.position === 'MOC' ? 'MOC' : 'MC') : rng.pick<Position>(['BU', 'AG', 'AD']);
  const clubs = CLUBS.filter((c) => c.leagueId !== myClub.leagueId && c.prestige >= 55 && c.prestige <= 82 && c.id !== career.clubId);
  const club = rng.pick(clubs.length > 0 ? clubs : CLUBS);
  const myGen = computeGen(player.attributes, player.position);
  return {
    firstName: name.firstName,
    lastName: name.lastName,
    nationality: nation.code,
    position,
    clubId: club.id,
    age: player.age,
    gen: clamp(myGen + rng.int(0, 3), 45, 80),
    potential: clamp(player.potential + rng.int(-1, 4), 86, 97),
    season: { goals: 0, assists: 0, matches: 0, ratingSum: 0 },
    totals: { goals: 0, assists: 0, matches: 0, trophies: 0, ballonsDor: 0 },
    headToHead: { played: 0, wins: 0, draws: 0, losses: 0, myGoals: 0, hisGoals: 0, uclMeetings: 0 },
    meetings: [],
    history: [],
    quotes: [],
    retired: false,
  };
}

const GOAL_RATE: Record<Position, number> = { BU: 0.62, AG: 0.42, AD: 0.42, MOC: 0.32, MC: 0.14, MDC: 0.06, DG: 0.05, DD: 0.05, DC: 0.06, G: 0 };
const ASSIST_RATE: Record<Position, number> = { BU: 0.2, AG: 0.3, AD: 0.3, MOC: 0.38, MC: 0.18, MDC: 0.08, DG: 0.14, DD: 0.14, DC: 0.03, G: 0.01 };

function poissonLike(lambda: number, rng: Rng): number {
  let k = 0;
  let p = Math.exp(-lambda);
  let sum = p;
  const u = rng.next();
  while (u > sum && k < 6) {
    k++;
    p *= lambda / k;
    sum += p;
  }
  return k;
}

/** Simulation hebdomadaire du rival (un match de championnat par semaine de championnat). */
export function weeklyNemesis(career: Career, rng: Rng): void {
  const n = career.nemesis;
  if (!n || n.retired) return;
  const week = career.clock.week;
  const info = weekInfo(week);
  if (week < FIRST_LEAGUE_WEEK || week > LAST_LEAGUE_WEEK || info.internationalBreak) return;
  const club = getClub(n.clubId);
  const ratio = n.gen / Math.max(45, club.avgGen);
  const startP = clamp(0.35 + (n.gen - club.avgGen) / 12, 0.1, 0.97);
  if (!rng.chance(startP)) return;
  const quality = clamp(((n.gen - 58) / 22) * (0.75 + ratio * 0.25), 0.25, 1.7);
  const goals = poissonLike(GOAL_RATE[n.position] * quality, rng);
  const assists = poissonLike(ASSIST_RATE[n.position] * quality, rng);
  n.season.matches++;
  n.season.goals += goals;
  n.season.assists += assists;
  n.season.ratingSum += clamp(6.4 + (n.gen - club.avgGen) / 12 + goals * 0.8 + assists * 0.45 + rng.normal(0, 0.5), 4, 10);
}

/** Confrontation directe : appelée après un match contre le club du rival. */
export function recordNemesisMeeting(career: Career, fixture: Fixture, result: FixtureResult, rng: Rng): string | null {
  const n = career.nemesis;
  if (!n || n.retired || fixture.kind === 'national' || fixture.opponentId !== n.clubId) return null;
  const hisGoals = Math.min(result.goalsAgainst, rng.chance(clamp(GOAL_RATE[n.position] * 0.9, 0, 0.7)) ? rng.int(1, Math.max(1, Math.min(2, result.goalsAgainst))) : 0);
  const won = result.goalsFor > result.goalsAgainst || result.penalties === 'won';
  const lost = result.goalsFor < result.goalsAgainst || result.penalties === 'lost';
  const outcome = won ? 'win' : lost ? 'loss' : 'draw';
  const h = n.headToHead;
  h.played++;
  if (won) h.wins++;
  else if (lost) h.losses++;
  else h.draws++;
  h.myGoals += result.goals;
  h.hisGoals += hisGoals;
  const ucl = fixture.kind === 'europe' && /champions/i.test(fixture.competition);
  if (ucl) h.uclMeetings++;
  n.meetings.unshift({ season: career.clock.year, week: career.clock.week, competition: fixture.competition, score: `${result.goalsFor}–${result.goalsAgainst}`, outcome, myGoals: result.goals, hisGoals });
  if (n.meetings.length > MAX_MEETINGS) n.meetings.length = MAX_MEETINGS;
  // Le rival s'exprime après chaque duel : la presse en fait ses gros titres.
  career.flags.nemesis_last_meeting = outcome === 'win' ? 1 : outcome === 'loss' ? -1 : 0;
  career.flags.nemesis_press_due = 1;
  return `Duel face à ${nemesisName(n)}${ucl ? ' en Ligue des Champions' : ''} : ${result.goalsFor}–${result.goalsAgainst}${hisGoals > 0 ? `, il a marqué ${hisGoals} fois` : ''}${result.goals > 0 ? `, toi ${result.goals}` : ''}.`;
}

function pickQuote(mood: NemesisMood, career: Career, rng: Rng): string {
  const n = career.nemesis;
  const me = `${career.player.firstName} ${career.player.lastName}`;
  const text = rng.pick(NEMESIS_QUOTES[mood]);
  return text.replace(/\{me\}/g, me).replace(/\{him\}/g, n ? nemesisName(n) : 'ton rival');
}

/** Déclaration du rival dans les médias : décision en attente (réponse du joueur). */
export function maybeNemesisPress(career: Career, rng: Rng): PendingEvent | null {
  const n = career.nemesis;
  if (!n || n.retired) return null;
  const now = absoluteWeek(career.clock.year, career.clock.week);
  const last = career.eventLog.nemesis_press;
  const due = career.flags.nemesis_press_due === 1;
  if (!due) {
    if (last !== undefined && weeksBetween(last, now) < PRESS_COOLDOWN) return null;
    const hype = career.player.gauges.reputation >= 35 || n.season.goals >= 5;
    if (!hype || !rng.chance(0.05)) return null;
  }
  const meeting = career.flags.nemesis_last_meeting;
  const mood: NemesisMood = due ? (meeting === -1 ? 'after_win' : meeting === 1 ? 'after_loss' : 'season') : career.clock.week <= 3 && n.history.length > 0 ? 'ballon' : 'season';
  career.flags.nemesis_press_due = 0;
  career.eventLog.nemesis_press = now;
  const quote = pickQuote(mood, career, rng);
  n.quotes.unshift({ season: career.clock.year, week: career.clock.week, by: 'him', text: quote });
  if (n.quotes.length > MAX_QUOTES) n.quotes.length = MAX_QUOTES;
  const club = findClub(n.clubId);
  return {
    uid: rng.id('ev'),
    eventId: 'nemesis_press',
    title: `${nemesisName(n)} parle de toi`,
    body: `Interrogé par la presse, ${nemesisName(n)} (${club?.name ?? 'son club'}) a déclaré :\n\n${quote}\n\nLes journalistes attendent ta réaction.`,
    from: 'Salle de presse',
    options: (Object.keys(MY_ANSWERS) as Array<keyof typeof MY_ANSWERS>).map((id) => ({ id, label: MY_ANSWERS[id].label, hint: MY_ANSWERS[id].hint })),
    context: {},
    style: 'press',
  };
}

/** Résolution de la réponse du joueur. */
export function answerNemesis(career: Career, optionId: string): string {
  const n = career.nemesis;
  if (!n) return '';
  const answer = MY_ANSWERS[optionId as keyof typeof MY_ANSWERS] ?? MY_ANSWERS.silence;
  const quote = answer.quote.replace(/\{him\}/g, nemesisName(n));
  n.quotes.unshift({ season: career.clock.year, week: career.clock.week, by: 'me', text: quote });
  if (n.quotes.length > MAX_QUOTES) n.quotes.length = MAX_QUOTES;
  const p = career.player;
  if (optionId === 'respect') {
    p.relations.media = clamp(p.relations.media + 2, 0, 100);
    p.gauges.morale = clamp(p.gauges.morale + 1, 0, 100);
    return `${quote} La presse salue ton fair-play.`;
  }
  if (optionId === 'provoke') {
    p.relations.fans = clamp(p.relations.fans + 3, 0, 100);
    p.relations.media = clamp(p.relations.media - 1, 0, 100);
    p.gauges.form = clamp(p.gauges.form + 3, 0, 100);
    return `${quote} Les supporters adorent, la rivalité s'enflamme.`;
  }
  p.relations.coach = clamp(p.relations.coach + 1, 0, 100);
  return `${quote} Le coach apprécie ta sobriété.`;
}

/** Fin de saison : bilan, progression, transfert éventuel, retraite. */
export function endSeasonNemesis(career: Career, rng: Rng, ranks: { his: number | null; mine: number | null }, trophyWon: boolean): string[] {
  const n = career.nemesis;
  if (!n || n.retired) return [];
  const notes: string[] = [];
  const myGen = computeGen(career.player.attributes, career.player.position);
  n.history.push({
    season: career.clock.year,
    age: n.age,
    clubId: n.clubId,
    gen: n.gen,
    goals: n.season.goals,
    assists: n.season.assists,
    matches: n.season.matches,
    ballonDorRank: ranks.his,
    myBallonDorRank: ranks.mine,
    myGoals: career.seasonStats.goals,
    myGen,
  });
  n.totals.goals += n.season.goals;
  n.totals.assists += n.season.assists;
  n.totals.matches += n.season.matches;
  if (trophyWon) n.totals.trophies++;
  if (ranks.his === 1) {
    n.totals.ballonsDor++;
    notes.push(`${nemesisName(n)} remporte le Ballon d'Or !`);
  } else if (ranks.his !== null && ranks.mine !== null) {
    notes.push(ranks.his < ranks.mine ? `Ballon d'Or : ${nemesisName(n)} (${ranks.his}e) devance toi (${ranks.mine}e).` : `Ballon d'Or : tu (${ranks.mine}e) devances ${nemesisName(n)} (${ranks.his}e) !`);
  }
  n.season = { goals: 0, assists: 0, matches: 0, ratingSum: 0 };
  n.age++;
  // Progression : forte jusqu'à 24 ans, plateau, puis déclin.
  const room = n.potential - n.gen;
  if (n.age <= 24) n.gen = clamp(n.gen + Math.max(0, Math.round(room * rng.float(0.22, 0.4))), 40, n.potential);
  else if (n.age <= 29) n.gen = clamp(n.gen + rng.int(-1, room > 2 ? 2 : 1), 40, n.potential);
  else n.gen = clamp(n.gen - rng.int(1, n.age >= 33 ? 4 : 2), 40, 99);
  // Transfert vers un club à sa mesure
  const club = getClub(n.clubId);
  if (n.gen >= club.avgGen + 5 && rng.chance(0.5)) {
    const targets = CLUBS.filter((c) => c.id !== career.clubId && c.prestige > club.prestige && c.avgGen >= n.gen - 8 && c.avgGen <= n.gen + 2);
    const myLeague = clubLeagueId(career, career.clubId);
    const sameLeague = targets.filter((c) => clubLeagueId(career, c.id) === myLeague);
    if (targets.length > 0) {
      // Un retour dans ton championnat relance les duels directs.
      const target = sameLeague.length > 0 && rng.chance(0.35) ? rng.pick(sameLeague) : rng.pick(targets);
      n.clubId = target.id;
      notes.push(`Mercato : ${nemesisName(n)} s'engage avec ${target.name}.`);
      pushMessage(career, rng, { from: 'Médias', category: 'médias', subject: `${nemesisName(n)} signe à ${target.name}`, body: `Ton rival de toujours franchit un cap : ${target.name} (${clubLeagueId(career, target.id) === clubLeagueId(career, career.clubId) ? 'dans ton championnat !' : 'un nouveau défi à l\'étranger'}).` });
    }
  }
  if (n.age >= 36 || (n.age >= 33 && n.gen < 72)) {
    n.retired = true;
    notes.push(`${nemesisName(n)} annonce sa retraite. Fin d'un duel de ${n.history.length} saisons.`);
  }
  return notes;
}
