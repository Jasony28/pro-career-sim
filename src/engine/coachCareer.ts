import type {
  AfterCareerState,
  Career,
  CoachEvent,
  CoachLiveEvent,
  CoachLiveMatch,
  CoachObjective,
  CoachPhilosophy,
  CoachProfile,
  CoachSkill,
  CoachStats,
  HalftimeChoice,
  MgmtClub,
  MgmtPlayer,
  StaffRole,
  TrainingFocus,
  TrainingIntensity,
} from '../store/types';
import { getClub } from '../data/clubs';
import { getLeague } from '../data/leagues';
import { NATIONS, getNation } from '../data/nations';
import { getPhilosophy, SKILL_MAX, SKILLS, STAFF_MAX, STAFF_ROLES, TRAINING_INTENSITY } from '../data/coach';
import { MENTALITIES, getFormation } from '../data/afterCareer';
import { legendScore } from './awards';
import { autoSelect, fieldedXI, generateMgmtPlayer, lineupStrength, pickScorer, playerValue, playerWage, rankOf, simulateScore } from './management';
import type { MatchSetup } from './management';
import { getPositionInfo } from './progression';
import { clamp, Rng } from './random';

// ============================================================================
// Entraîneur 2.0 : profil, compétences, entraînement, staff, vestiaire,
// événements à choix, match en direct, objectifs, sélection nationale.
// ============================================================================

type Note = { text: string; tone: 'good' | 'bad' | 'neutral' };

export function emptyStats(): CoachStats {
  return { matches: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0 };
}

function freshProfile(career: Career, ac: AfterCareerState): CoachProfile {
  const rep = clamp(Math.round(12 + legendScore(career) / 22 + career.diplomas.level * 2 + ac.seasonsManaged * 3), 10, 60);
  return {
    philosophy: null,
    reputation: rep,
    skills: { tactics: 0, motivation: 0, development: 0, management: 0, scouting: 0 },
    // Les entraîneurs déjà expérimentés (anciennes sauvegardes) récupèrent leurs points.
    skillPoints: 1 + ac.seasonsManaged,
    stats: emptyStats(),
    seasonStats: emptyStats(),
    awards: [],
    contractYears: 2,
    wageMult: 1,
    training: { focus: 'balanced', intensity: 'normal' },
    cohesion: 50,
    staff: {},
    objectives: [],
    event: null,
    live: null,
    captainId: null,
    autoRotate: true,
    nextMatchMod: 0,
    promises: [],
    national: null,
    spells: ac.club && ac.league && !ac.unemployed ? [{ clubId: ac.club.clubId, youth: ac.league.youth, from: ac.year, to: null, matches: 0, wins: 0, trophies: 0 }] : [],
    report: [],
    lastResults: [],
    homeUnbeaten: true,
  };
}

/** Profil d'entraîneur (créé à la volée : compatible avec les anciennes sauvegardes). */
export function ensureCoach(career: Career): CoachProfile | null {
  const ac = career.afterCareer;
  if (!ac) return null;
  if (!ac.coach) ac.coach = freshProfile(career, ac);
  const c = ac.coach;
  // Champs ajoutés au fil des versions
  c.lastResults ??= [];
  c.promises ??= [];
  c.spells ??= [];
  c.awards ??= [];
  c.report ??= [];
  c.staff ??= {};
  c.objectives ??= [];
  if (c.homeUnbeaten === undefined) c.homeUnbeaten = true;
  return c;
}

export function skillLevel(ac: AfterCareerState, skill: CoachSkill): number {
  return ac.coach?.skills[skill] ?? 0;
}

export function staffLevel(ac: AfterCareerState, role: StaffRole): number {
  return ac.coach?.staff[role] ?? 0;
}

// ---------------------------------------------------------------------------
// Force en match
// ---------------------------------------------------------------------------

/** Bonus de cohésion : de −1,5 (groupe divisé) à +1,2 (groupe soudé). */
export function cohesionBonus(coach: CoachProfile): number {
  return clamp((coach.cohesion - 55) / 30, -1.5, 1.2);
}

/** Force de ton équipe pour le prochain match (hors bonus ponctuels). */
export function coachMatchStrength(career: Career, ac: AfterCareerState, oppStrength?: number): number {
  const club = ac.club;
  if (!club) return 50;
  const coach = ensureCoach(career);
  const diplomaBonus = Math.min(1.5, career.diplomas.level * 0.25 + ac.seasonsManaged * 0.1);
  if (!coach) return lineupStrength(club, diplomaBonus);
  const motivation = coach.skills.motivation;
  // La motivation amplifie l'effet de la causerie.
  let s = lineupStrength(club, diplomaBonus) + (club.talk !== 'calm' ? motivation * 0.15 : 0);
  s += coach.skills.tactics * 0.25 + staffLevel(ac, 'assistant') * 0.25 + staffLevel(ac, 'analyst') * 0.15;
  s += cohesionBonus(coach);
  const captain = coach.captainId ? club.squad.find((p) => p.id === coach.captainId) : null;
  if (captain && captain.starter && captain.injuredWeeks === 0) s += captain.morale >= 60 ? 0.3 : -0.2;
  const philo = getPhilosophy(coach.philosophy);
  if (philo && oppStrength !== undefined && oppStrength > club.strength + 2) s += philo.underdogBonus;
  // Possession : la cohésion compte double.
  if (coach.philosophy === 'possession') s += cohesionBonus(coach) * 0.5;
  return s + coach.nextMatchMod;
}

/** Réglages de match (mentalité, système, pressing, philosophie). */
export function coachSetup(ac: AfterCareerState): MatchSetup | undefined {
  const club = ac.club;
  if (!club) return undefined;
  const philo = getPhilosophy(ac.coach?.philosophy);
  return { mentality: club.mentality, formation: club.formation, pressing: club.pressing, forMult: philo?.forMult, againstMult: philo?.againstMult };
}

// ---------------------------------------------------------------------------
// Résultats & statistiques
// ---------------------------------------------------------------------------

export function recordCoachResult(ac: AfterCareerState, myGoals: number, oppGoals: number, home: boolean): void {
  const coach = ac.coach;
  if (!coach) return;
  const r: 'W' | 'D' | 'L' = myGoals > oppGoals ? 'W' : myGoals < oppGoals ? 'L' : 'D';
  for (const st of [coach.stats, coach.seasonStats]) {
    st.matches++;
    st.goalsFor += myGoals;
    st.goalsAgainst += oppGoals;
    if (r === 'W') st.wins++;
    else if (r === 'D') st.draws++;
    else st.losses++;
  }
  coach.lastResults = [...coach.lastResults, r].slice(-5);
  if (home && r === 'L') coach.homeUnbeaten = false;
  const spell = coach.spells[coach.spells.length - 1];
  if (spell && spell.to === null) {
    spell.matches++;
    if (r === 'W') spell.wins++;
  }
  coach.nextMatchMod = 0;
}

export function winRate(st: CoachStats): number {
  return st.matches > 0 ? Math.round((st.wins / st.matches) * 100) : 0;
}

// ---------------------------------------------------------------------------
// Entraînement hebdomadaire
// ---------------------------------------------------------------------------

/** Effets d'une semaine d'entraînement : condition, progression, cohésion, blessures. */
export function weeklyTraining(career: Career, ac: AfterCareerState, rng: Rng): Note[] {
  const club = ac.club;
  const coach = ensureCoach(career);
  if (!club || !coach) return [];
  const notes: Note[] = [];
  const { focus, intensity } = coach.training;
  const int = TRAINING_INTENSITY[intensity];
  const philo = getPhilosophy(coach.philosophy);
  const devMult = (1 + coach.skills.development * 0.15) * int.progress;
  const youthStaff = staffLevel(ac, 'youth');
  const fitnessStaff = staffLevel(ac, 'fitness');
  const report: string[] = [];
  const improved: string[] = [];
  let injuries = 0;

  for (const p of club.squad) {
    // Récupération
    let rec = 14 + fitnessStaff * 3 - int.fatigue;
    if (focus === 'recovery') rec += 14;
    if (focus === 'physical') rec += 4;
    p.fitness = clamp((p.fitness ?? 100) + rec, 20, 100);
    // Progression
    if (p.injuredWeeks === 0 && p.gen < p.potential) {
      let chance = p.age <= 21 ? 0.016 : p.age <= 25 ? 0.009 : p.age <= 29 ? 0.003 : 0;
      if (focus === 'technical') chance *= 1.5;
      if (focus === 'balanced') chance *= 1.1;
      if (focus === 'youth' && p.age <= 21) chance *= 1.9;
      if (p.age <= 21) chance *= 1 + youthStaff * 0.2 + (philo?.youthBoost ?? 0);
      if (rng.chance(chance * devMult)) {
        p.gen++;
        improved.push(`${p.name.split(' ').slice(-1)[0]} (${p.gen})`);
      }
    }
    // Blessures à l'entraînement
    const injuryRisk = int.injury * (focus === 'physical' ? 0.6 : 1) * (1 - fitnessStaff * 0.15) * ((p.fitness ?? 100) < 50 ? 2 : 1);
    if (p.injuredWeeks === 0 && rng.chance(injuryRisk)) {
      p.injuredWeeks = rng.int(1, 3);
      injuries++;
      report.push(`${p.name} se blesse à l'entraînement (${p.injuredWeeks} sem.).`);
    }
    // Moral : les jeunes adorent les séances qui leur sont dédiées.
    if (focus === 'youth' && p.age <= 21) p.morale = clamp(p.morale + 1, 10, 100);
    if (intensity === 'hard') p.morale = clamp(p.morale - 0.6 + coach.skills.motivation * 0.1, 10, 100);
  }
  // Cohésion
  let coh = 0.15 + staffLevel(ac, 'assistant') * 0.15 + coach.skills.management * 0.08 - (coach.cohesion - 50) * 0.04;
  if (focus === 'tactical') coh += 1.1 + (philo?.cohesionBoost ?? 0) * 0.6;
  if (focus === 'balanced') coh += 0.35;
  const captain = coach.captainId ? club.squad.find((p) => p.id === coach.captainId) : null;
  if (captain) coh += captain.morale >= 60 ? 0.3 : -0.3;
  const avgMorale = club.squad.reduce((s, p) => s + p.morale, 0) / Math.max(1, club.squad.length);
  if (avgMorale < 45) coh -= 1;
  coach.cohesion = clamp(coach.cohesion + coh, 0, 100);
  // La motivation stabilise le moral vers 60.
  if (coach.skills.motivation > 0) for (const p of club.squad) p.morale = clamp(p.morale + ((60 - p.morale) / 60) * coach.skills.motivation * 0.4, 10, 100);

  if (improved.length > 0) report.unshift(`Progrès à l'entraînement : ${improved.slice(0, 5).join(', ')}${improved.length > 5 ? '…' : ''}.`);
  const avgFit = Math.round(club.squad.reduce((s, p) => s + (p.fitness ?? 100), 0) / Math.max(1, club.squad.length));
  report.push(`Condition moyenne ${avgFit} % · cohésion ${Math.round(coach.cohesion)}/100.`);
  coach.report = report;
  if (improved.length >= 3) notes.push({ text: `Belle semaine d'entraînement : ${improved.length} joueurs progressent.`, tone: 'good' });
  if (injuries > 0) notes.push({ text: `${injuries} blessure(s) à l'entraînement.`, tone: 'bad' });
  return notes;
}

/** Rotation automatique : laisse souffler les joueurs émoussés avant le match. */
export function rotateSquad(club: MgmtClub): void {
  autoSelect(club.squad, club.formation);
}

/** Promesses de temps de jeu : vérifiées après chaque match. */
export function checkPromises(ac: AfterCareerState, round: number): Note[] {
  const coach = ac.coach;
  const club = ac.club;
  if (!coach || !club) return [];
  const notes: Note[] = [];
  const xi = new Set(fieldedXI(club).map((p) => p.id));
  coach.promises = coach.promises.filter((pr) => {
    const p = club.squad.find((x) => x.id === pr.playerId);
    if (!p) return false;
    if (xi.has(p.id)) {
      p.morale = clamp(p.morale + 2, 10, 100);
      return round < pr.until;
    }
    if (p.injuredWeeks > 0) return round < pr.until;
    p.morale = clamp(p.morale - 7, 10, 100);
    coach.cohesion = clamp(coach.cohesion - 2, 0, 100);
    if (round >= pr.until) {
      notes.push({ text: `${p.name} estime que tu n'as pas tenu ta promesse de temps de jeu.`, tone: 'bad' });
      return false;
    }
    return true;
  });
  return notes;
}

// ---------------------------------------------------------------------------
// Match en direct
// ---------------------------------------------------------------------------

function poisson(lambda: number, rng: Rng): number {
  const l = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng.next();
  } while (p > l && k < 10);
  return k - 1;
}

/** Espérance de buts (toi, adversaire) pour un match complet. */
export function matchLambdas(myStrength: number, oppStrength: number, home: boolean, setup: MatchSetup | undefined): [number, number] {
  const diff = (myStrength - oppStrength) / 14;
  let me = (home ? 1.38 : 1.12) * Math.exp(diff);
  let opp = (home ? 1.12 : 1.38) * Math.exp(-diff);
  if (setup) {
    const m = MENTALITIES[setup.mentality];
    const f = getFormation(setup.formation);
    me *= m.forMult * (1 + f.attack) * (setup.pressing ? 1.06 : 1) * (setup.forMult ?? 1);
    opp *= m.againstMult * (1 - f.defense) * (setup.pressing ? 1.04 : 1) * (setup.againstMult ?? 1);
  }
  return [clamp(me, 0.15, 4.5), clamp(opp, 0.15, 4.5)];
}

/** Match de championnat de ton club cette semaine. */
export function myFixtureThisWeek(ac: AfterCareerState): { opponentId: string; home: boolean; round: number } | null {
  const league = ac.league;
  const club = ac.club;
  if (!league || !club || ac.unemployed) return null;
  const round = ac.week - 2;
  if (round < 1 || round > league.rounds) return null;
  const f = league.fixtures.find((x) => x.round === round && x.hg === null && (x.home === club.clubId || x.away === club.clubId));
  if (!f) return null;
  return { opponentId: f.home === club.clubId ? f.away : f.home, home: f.home === club.clubId, round };
}

const CHANCE_LINES = ['frappe de peu à côté', 'tête sur la barre', 'occasion manquée face au gardien', 'tir détourné en corner', 'reprise au-dessus'];
const SAVE_LINES = ['parade décisive de ton gardien', 'sauvetage sur la ligne', 'ton gardien s\'interpose'];

function lastName(p: MgmtPlayer): string {
  return p.name.split(' ').slice(-1)[0] ?? p.name;
}

/** Simule une période (minutes from–to) et ajoute les faits de jeu. */
function playPeriod(live: CoachLiveMatch, club: MgmtClub, lMe: number, lOpp: number, from: number, to: number, rng: Rng): void {
  const share = (to - from + 1) / 90;
  const myG = poisson(lMe * share, rng);
  const oppG = poisson(lOpp * share, rng);
  const xi = fieldedXI(club);
  const opp = getClub(live.opponentId).shortName;
  const minute = () => rng.int(from, to);
  const evs: CoachLiveEvent[] = [];
  for (let i = 0; i < myG; i++) {
    const s = pickScorer(xi, rng);
    if (!s) continue;
    live.scorerIds.push(s.id);
    evs.push({ minute: minute(), side: 'me', kind: 'goal', text: `BUT ! ${s.name}` });
  }
  for (let i = 0; i < oppG; i++) evs.push({ minute: minute(), side: 'opp', kind: 'goal', text: `But de ${opp}` });
  const chances = rng.int(1, 3);
  for (let i = 0; i < chances; i++) {
    const mine = rng.chance(lMe / (lMe + lOpp));
    if (mine) {
      const s = pickScorer(xi, rng);
      evs.push({ minute: minute(), side: 'me', kind: 'chance', text: `${s ? lastName(s) : 'Ton équipe'} : ${rng.pick(CHANCE_LINES)}` });
    } else evs.push({ minute: minute(), side: 'opp', kind: 'save', text: `${opp} pousse : ${rng.pick(SAVE_LINES)}` });
  }
  if (rng.chance(0.45) && xi.length > 0) {
    const p = rng.pick(xi);
    evs.push({ minute: minute(), side: 'me', kind: 'yellow', text: `Carton jaune pour ${p.name}` });
  }
  if (rng.chance(0.35)) evs.push({ minute: minute(), side: 'opp', kind: 'yellow', text: `Carton jaune côté ${opp}` });
  evs.sort((a, b) => a.minute - b.minute);
  // Les buts dans l'ordre chronologique : on réordonne les buteurs.
  const goalsMine = evs.filter((e) => e.side === 'me' && e.kind === 'goal').length;
  live.myGoals += goalsMine;
  live.oppGoals += oppG;
  live.events.push(...evs);
  // Statistiques
  const shotsMe = goalsMine + rng.int(2, 5) + Math.round(lMe * 2 * share * 2);
  const shotsOpp = oppG + rng.int(1, 4) + Math.round(lOpp * 2 * share * 2);
  live.shots = [live.shots[0] + shotsMe, live.shots[1] + shotsOpp];
}

/** Lance ton match de championnat de la semaine en direct (1re mi-temps). */
export function startCoachLiveMatch(career: Career, rng: Rng): string {
  const ac = career.afterCareer;
  const coach = ensureCoach(career);
  const club = ac?.club;
  if (!ac || !coach || !club || !ac.league) return '';
  if (coach.event) return 'Réponds d\'abord à l\'événement en cours.';
  const fx = myFixtureThisWeek(ac);
  if (!fx) return 'Pas de match de championnat cette semaine.';
  if (coach.autoRotate) rotateSquad(club);
  const oppStrength = (ac.league.strengths[fx.opponentId] ?? 60) + rng.normal(0, 1.5);
  const myStrength = coachMatchStrength(career, ac, oppStrength);
  const setup = coachSetup(ac);
  const [lMe, lOpp] = matchLambdas(myStrength, oppStrength, fx.home, setup);
  const live: CoachLiveMatch = {
    phase: 'half',
    competition: `${ac.league.name} — J${fx.round}`,
    opponentId: fx.opponentId,
    home: fx.home,
    myStrength,
    oppStrength,
    myGoals: 0,
    oppGoals: 0,
    scorerIds: [],
    events: [{ minute: 0, side: 'me', kind: 'info', text: `Coup d'envoi ! ${club.formation} · ${MENTALITIES[club.mentality].label.toLowerCase()}${club.pressing ? ' · pressing haut' : ''}.` }],
    possession: clamp(Math.round(50 + (myStrength - oppStrength) * 1.2 + (coach.philosophy === 'possession' ? 7 : coach.philosophy === 'counter' || coach.philosophy === 'lowblock' ? -8 : 0)), 28, 72),
    shots: [0, 0],
    halftime: null,
    motm: null,
  };
  playPeriod(live, club, lMe, lOpp, 1, 45, rng);
  live.events.push({ minute: 45, side: 'me', kind: 'info', text: `Mi-temps : ${live.myGoals}–${live.oppGoals}.` });
  coach.live = live;
  return '';
}

/** Effet d'un choix de mi-temps sur les espérances de buts de la 2e période. */
export function halftimeEffect(choice: HalftimeChoice, live: CoachLiveMatch, motivation: number, avgMorale: number): { me: number; opp: number; text: string } {
  const diff = live.myGoals - live.oppGoals;
  const m = 1 + motivation * 0.04;
  switch (choice) {
    case 'push':
      return { me: 1.3 * m, opp: 1.22, text: 'Tu fais monter tout le monde !' };
    case 'protect':
      return { me: 0.7, opp: 0.68 / m, text: 'Consigne : on garde le résultat.' };
    case 'rally':
      if (diff < 0) return { me: 1.25 * m, opp: 0.95, text: 'Le vestiaire tremble : tes joueurs reviennent piqués au vif.' };
      if (avgMorale >= 65) return { me: 1.08 * m, opp: 1, text: 'Ton coup de gueule maintient la pression.' };
      return { me: 0.92, opp: 1.08, text: 'Ton coup de gueule tombe à plat : le groupe se crispe.' };
    case 'calm':
      if (diff > 0 || avgMorale < 50) return { me: 1.04 * m, opp: 0.88, text: 'Tes mots apaisent le groupe.' };
      return { me: 1, opp: 0.97, text: 'Discours rassurant, effet modéré.' };
    default:
      return { me: 1, opp: 1, text: 'Pas de changement.' };
  }
}

/** Joue la 2e mi-temps puis termine la semaine (le score est imposé au championnat). */
export function finishCoachLiveMatch(career: Career, choice: HalftimeChoice, rng: Rng): { myGoals: number; oppGoals: number; scorerIds: string[] } | null {
  const ac = career.afterCareer;
  const coach = ac?.coach;
  const club = ac?.club;
  const live = coach?.live;
  if (!ac || !coach || !club || !live || live.phase !== 'half') return null;
  const setup = coachSetup(ac);
  const [lMe, lOpp] = matchLambdas(live.myStrength, live.oppStrength, live.home, setup);
  const avgMorale = club.squad.reduce((s, p) => s + p.morale, 0) / Math.max(1, club.squad.length);
  const eff = halftimeEffect(choice, live, coach.skills.motivation, avgMorale);
  live.halftime = choice;
  live.events.push({ minute: 46, side: 'me', kind: 'info', text: eff.text });
  playPeriod(live, club, lMe * eff.me, lOpp * eff.opp, 46, 90, rng);
  live.events.push({ minute: 90, side: 'me', kind: 'info', text: `Coup de sifflet final : ${live.myGoals}–${live.oppGoals}.` });
  live.phase = 'full';
  // Homme du match : buteur le plus prolifique, sinon un titulaire.
  const counts = new Map<string, number>();
  for (const id of live.scorerIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const xi = fieldedXI(club);
  const motm = best ? club.squad.find((p) => p.id === best[0]) : live.oppGoals === 0 ? xi.find((p) => getPositionInfo(p.position).group === 'GK') ?? xi[0] : xi[0];
  live.motm = motm?.name ?? null;
  return { myGoals: live.myGoals, oppGoals: live.oppGoals, scorerIds: [...live.scorerIds] };
}

// ---------------------------------------------------------------------------
// Objectifs de saison (en plus du classement)
// ---------------------------------------------------------------------------

export function setupObjectives(ac: AfterCareerState, rng: Rng): void {
  const coach = ac.coach;
  const club = ac.club;
  const league = ac.league;
  if (!coach || !club || !league) return;
  const objs: CoachObjective[] = [];
  const cup = ac.cups.findIndex((c) => c.kind === 'cup');
  const europe = ac.cups.findIndex((c) => c.kind === 'europe');
  if (europe >= 0) {
    const target = league.strengths[club.clubId] !== undefined && club.strength >= 82 ? 3 : 2;
    objs.push({ kind: 'cup', cupIndex: europe, target, label: `${ac.cups[europe]?.name} : franchir ${target} tour(s)` });
  } else if (cup >= 0) {
    const target = club.objectiveRank <= 3 ? 3 : 2;
    objs.push({ kind: 'cup', cupIndex: cup, target, label: `${ac.cups[cup]?.name} : franchir ${target} tour(s)` });
  }
  if (league.youth || coach.philosophy === 'youth' || rng.chance(0.35)) {
    const target = league.youth ? 6 : 3;
    objs.push({ kind: 'youth', target, label: `Lancer ${target} joueurs de 21 ans ou moins (8 matchs chacun)` });
  }
  const rounds = league.rounds;
  if (coach.philosophy === 'lowblock' || coach.philosophy === 'counter') {
    const target = Math.round(rounds * (club.objectiveRank <= 4 ? 0.85 : 1.15));
    objs.push({ kind: 'conceded', target, label: `Encaisser au plus ${target} buts en championnat` });
  } else if (coach.philosophy === 'possession' || coach.philosophy === 'gegenpress' || rng.chance(0.4)) {
    const target = Math.round(rounds * (club.objectiveRank <= 4 ? 1.9 : 1.3));
    objs.push({ kind: 'goals', target, label: `Marquer au moins ${target} buts en championnat` });
  } else objs.push({ kind: 'unbeaten_home', target: 1, label: 'Rester invaincu à domicile' });
  coach.objectives = objs;
}

/** Avancement d'un objectif : [valeur, atteint ?]. */
export function objectiveProgress(ac: AfterCareerState, o: CoachObjective): { value: number; done: boolean; text: string } {
  const club = ac.club;
  const league = ac.league;
  if (!club || !league) return { value: 0, done: false, text: '—' };
  const row = league.table.find((r) => r.clubId === club.clubId);
  switch (o.kind) {
    case 'cup': {
      const c = ac.cups[o.cupIndex ?? -1];
      const v = c ? c.round : 0;
      return { value: v, done: v >= o.target, text: `${v}/${o.target} tour(s)${c?.won ? ' · vainqueur !' : c && !c.alive ? ' · éliminé' : ''}` };
    }
    case 'youth': {
      const v = club.squad.filter((p) => p.age <= 21 && p.apps >= 8).length;
      return { value: v, done: v >= o.target, text: `${v}/${o.target}` };
    }
    case 'goals': {
      const v = row?.gf ?? 0;
      return { value: v, done: v >= o.target, text: `${v}/${o.target} buts` };
    }
    case 'conceded': {
      const v = row?.ga ?? 0;
      const finished = (row?.played ?? 0) >= league.rounds;
      return { value: v, done: finished ? v <= o.target : v <= o.target, text: `${v} encaissé(s) (max ${o.target})` };
    }
    case 'unbeaten_home':
      return { value: ac.coach?.homeUnbeaten ? 1 : 0, done: !!ac.coach?.homeUnbeaten, text: ac.coach?.homeUnbeaten ? 'invaincu' : 'défaite concédée' };
    default:
      return { value: 0, done: false, text: '—' };
  }
}

// ---------------------------------------------------------------------------
// Compétences, staff, réglages
// ---------------------------------------------------------------------------

export function spendSkillPoint(career: Career, skill: CoachSkill): string {
  const coach = ensureCoach(career);
  if (!coach) return '';
  if (coach.skillPoints <= 0) return 'Aucun point de compétence disponible.';
  if (coach.skills[skill] >= SKILL_MAX) return 'Compétence déjà au maximum.';
  coach.skillPoints--;
  coach.skills[skill]++;
  return `${SKILLS[skill].label} : niveau ${coach.skills[skill]} !`;
}

/** Coût d'embauche (budget transferts du club) du niveau suivant d'un membre du staff. */
export function staffCost(ac: AfterCareerState, role: StaffRole): number {
  const lvl = staffLevel(ac, role) + 1;
  const league = ac.league;
  const base = !league || league.youth ? 20_000 : league.tier === 1 ? 600_000 : league.tier === 2 ? 150_000 : 50_000;
  return Math.round((base * lvl * (role === 'assistant' || role === 'scout' ? 1.2 : 1)) / 1000) * 1000;
}

export function hireStaff(career: Career, role: StaffRole): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const coach = ensureCoach(career);
  if (!ac || !club || !coach) return '';
  const lvl = staffLevel(ac, role);
  if (lvl >= STAFF_MAX) return 'Ce poste est déjà occupé par le meilleur spécialiste.';
  const cost = staffCost(ac, role);
  if (club.budget < cost) return 'Budget du club insuffisant.';
  club.budget -= cost;
  coach.staff[role] = lvl + 1;
  const def = STAFF_ROLES.find((s) => s.role === role);
  return `${def?.label ?? 'Staff'} de niveau ${lvl + 1} recruté (${cost.toLocaleString('fr-FR')} €).`;
}

export function setPhilosophy(career: Career, id: CoachPhilosophy): string {
  const coach = ensureCoach(career);
  if (!coach) return '';
  if (coach.philosophy === id) return '';
  const first = coach.philosophy === null;
  coach.philosophy = id;
  if (!first) coach.cohesion = clamp(coach.cohesion - 15, 0, 100);
  const def = getPhilosophy(id);
  return first ? `Ta philosophie : ${def?.label}. « ${def?.tagline} »` : `Nouvelle philosophie : ${def?.label}. Le groupe doit s'adapter (cohésion −15).`;
}

export function setTraining(career: Career, focus: TrainingFocus | null, intensity: TrainingIntensity | null): string {
  const coach = ensureCoach(career);
  if (!coach) return '';
  if (focus) coach.training.focus = focus;
  if (intensity) coach.training.intensity = intensity;
  return '';
}

export function setCaptain(career: Career, playerId: string): string {
  const ac = career.afterCareer;
  const coach = ensureCoach(career);
  const p = ac?.club?.squad.find((x) => x.id === playerId);
  if (!coach || !p || !ac?.club) return '';
  const previous = coach.captainId ? ac.club.squad.find((x) => x.id === coach.captainId) : null;
  if (previous && previous.id !== p.id) previous.morale = clamp(previous.morale - 6, 10, 100);
  coach.captainId = p.id;
  p.morale = clamp(p.morale + 10, 10, 100);
  return `${p.name} portera le brassard.`;
}

/** Prolongation de contrat d'un joueur. */
export function renewPlayer(career: Career, playerId: string, rng: Rng): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const p = club?.squad.find((x) => x.id === playerId);
  if (!ac || !club || !p) return '';
  if (p.contractYears > 2) return `${p.name} est encore sous contrat pour ${p.contractYears} ans.`;
  const chance = clamp(0.35 + (p.morale - 50) / 70 + skillLevel(ac, 'management') * 0.05 + (p.starter ? 0.1 : -0.1), 0.05, 0.98);
  if (!rng.chance(chance)) {
    p.morale = clamp(p.morale - 4, 10, 100);
    return `${p.name} refuse de prolonger pour l'instant (moral ${Math.round(p.morale)}).`;
  }
  p.contractYears += 3;
  p.weeklyWage = Math.round(Math.max(p.weeklyWage, playerWage(p.gen)) * 1.2);
  p.morale = clamp(p.morale + 8, 10, 100);
  p.leaving = false;
  return `${p.name} prolonge de 3 ans !`;
}

/** Potentiel estimé (fourchette) selon le recrutement. */
export function potentialEstimate(ac: AfterCareerState, p: MgmtPlayer): [number, number] {
  const precision = staffLevel(ac, 'scout') * 2 + skillLevel(ac, 'scouting');
  const width = Math.max(0, 8 - precision);
  if (width === 0) return [p.potential, p.potential];
  let h = 0;
  for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const offset = (h % (width + 1)) - Math.floor(width / 2);
  const lo = clamp(p.potential - Math.floor(width / 2) + offset, p.gen, 99);
  return [lo, Math.max(lo, clamp(lo + width, p.gen, 99))];
}

/** Offre pour un joueur du mercato (facteur appliqué au prix demandé). */
export function bidForPlayer(career: Career, playerId: string, factor: number, rng: Rng): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const coach = ensureCoach(career);
  if (!ac || !club || !coach) return '';
  const idx = club.market.findIndex((p) => p.id === playerId);
  const target = club.market[idx];
  if (!target) return 'Joueur introuvable.';
  if (club.squad.length >= 32) return 'Effectif complet (32 joueurs maximum).';
  const price = Math.round((target.fee * factor) / 1000) * 1000;
  if (price > club.budget) return 'Budget transferts insuffisant.';
  const accept = factor >= 1 ? 1 : clamp(0.2 + (factor - 0.7) * 2.2 + coach.skills.scouting * 0.06 + staffLevel(ac, 'scout') * 0.05 + coach.reputation / 400, 0.05, 0.95);
  if (!rng.chance(accept)) {
    target.fee = Math.round((target.fee * 1.05) / 1000) * 1000;
    return `Offre de ${price.toLocaleString('fr-FR')} € refusée : le club vendeur relève ses exigences.`;
  }
  club.budget -= price;
  club.market.splice(idx, 1);
  const { fee: _fee, ...player } = target;
  club.squad.push({ ...player, contractYears: Math.max(2, player.contractYears), morale: 75, starter: false, fitness: 100 });
  coach.cohesion = clamp(coach.cohesion - 2, 0, 100);
  return `${player.name} signe pour ${price.toLocaleString('fr-FR')} € !${factor < 1 ? ' Belle négociation.' : ''}`;
}

/** Rapport de l'analyste vidéo sur l'adversaire. */
export function opponentReport(ac: AfterCareerState, opponentId: string): string[] {
  const lvl = staffLevel(ac, 'analyst');
  const league = ac.league;
  const club = ac.club;
  if (!league || !club) return [];
  const opp = getClub(opponentId);
  const s = league.strengths[opponentId] ?? 60;
  const row = league.table.find((r) => r.clubId === opponentId);
  const lines: string[] = [];
  lines.push(`${opp.name} : force ${lvl >= 1 ? s : '≈ ' + Math.round(s / 5) * 5}, ${rankOf(league, opponentId)}e du classement.`);
  if (lvl >= 1 && row) lines.push(`Bilan ${row.won}V ${row.drawn}N ${row.lost}D · ${row.gf} buts marqués, ${row.ga} encaissés.`);
  if (lvl >= 2) {
    const style = opp.style;
    lines.push(`Style : ${style === 'possession' ? 'possession, aime avoir le ballon' : style === 'counter' ? 'contre-attaque rapide' : style === 'pressing' ? 'pressing haut' : 'défensif, bloc bas'}.`);
  }
  if (lvl >= 3) {
    const diff = club.strength - s;
    lines.push(diff >= 4 ? 'Conseil de l\'analyste : impose ton jeu, mentalité offensive.' : diff <= -4 ? 'Conseil de l\'analyste : bloc compact et contres, mentalité défensive.' : 'Conseil de l\'analyste : match serré, reste équilibré.');
  }
  if (lvl === 0) lines.push('Recrute un analyste vidéo pour des rapports détaillés.');
  return lines;
}

// ---------------------------------------------------------------------------
// Événements du vestiaire (à choix)
// ---------------------------------------------------------------------------

function ev(rng: Rng, e: Omit<CoachEvent, 'uid'>): CoachEvent {
  return { uid: rng.id('cev'), ...e };
}

/** Tire éventuellement un événement de la semaine. */
export function maybeCoachEvent(career: Career, ac: AfterCareerState, rng: Rng): CoachEvent | null {
  const coach = ensureCoach(career);
  const club = ac.club;
  const league = ac.league;
  if (!coach || !club || !league || coach.event || ac.unemployed) return null;
  if (ac.week < 2 || !rng.chance(0.2)) return null;
  const candidates: Array<{ w: number; make: () => CoachEvent | null }> = [];
  const short = getClub(club.clubId).shortName;
  const strength = club.strength;

  // Star mécontente de son temps de jeu
  const benched = club.squad.filter((p) => !p.starter && p.injuredWeeks === 0 && p.gen >= strength - 1 && p.morale < 55 && !coach.promises.some((pr) => pr.playerId === p.id));
  if (benched.length > 0)
    candidates.push({
      w: 3,
      make: () => {
        const p = rng.pick(benched);
        return ev(rng, {
          kind: 'bench_star',
          title: 'Un cadre frappe à ta porte',
          text: `${p.name} (GEN ${p.gen}) ne supporte plus le banc. « Coach, je mérite de jouer. »`,
          playerId: p.id,
          options: [
            { id: 'promise', label: 'Lui promettre du temps de jeu', hint: 'Moral +15, mais il doit jouer les prochains matchs' },
            { id: 'talk', label: 'Lui expliquer tes choix', hint: 'Réussite selon ta motivation' },
            { id: 'list', label: 'Le placer sur la liste des transferts', hint: 'Un club fera vite une offre' },
          ],
        });
      },
    });

  // Conférence de presse avant un gros match
  const fx = myFixtureThisWeek({ ...ac, week: ac.week + 1 });
  if (fx) {
    const oppS = league.strengths[fx.opponentId] ?? 60;
    candidates.push({
      w: oppS >= strength ? 3 : 1.5,
      make: () =>
        ev(rng, {
          kind: 'press',
          title: 'Conférence de presse',
          text: `Avant d'affronter ${getClub(fx.opponentId).name}, un journaliste te demande : « Pouvez-vous gagner ce match ? »`,
          clubId: fx.opponentId,
          options: [
            { id: 'confident', label: '« Nous allons gagner. »', hint: 'Groupe galvanisé (+1 de force), mais gare à la défaite' },
            { id: 'humble', label: '« Ce sera très difficile. »', hint: 'Pression retirée, moral +2' },
            { id: 'mind', label: 'Piquer l\'entraîneur adverse', hint: 'Pari : déstabilise l\'adversaire… ou ton propre groupe' },
          ],
        }),
    });
  }

  // Indiscipline
  if (club.squad.length > 0)
    candidates.push({
      w: 1.5,
      make: () => {
        const p = rng.pick(club.squad);
        const what = rng.pick(['arrivé en retard à l\'entraînement', 'aperçu en boîte de nuit à 3 h du matin', 'en conflit avec un coéquipier', 'qui a critiqué tes choix sur les réseaux sociaux']);
        return ev(rng, {
          kind: 'discipline',
          title: 'Indiscipline',
          text: `${p.name} a été ${what}.`,
          playerId: p.id,
          options: [
            { id: 'fine', label: 'Amende', hint: 'Moral du joueur −6, cohésion +3' },
            { id: 'bench', label: 'Mise à l\'écart', hint: 'Il perd sa place, moral −12, cohésion +5' },
            { id: 'forgive', label: 'Passer l\'éponge', hint: 'Moral du joueur +3, cohésion −4' },
          ],
        });
      },
    });

  // Offre pour un de tes joueurs (fenêtres de transferts)
  const mid = Math.floor(ac.seasonWeeks / 2);
  const window = ac.week <= 5 || (ac.week >= mid - 1 && ac.week <= mid + 3);
  const sellable = club.squad.filter((p) => p.gen >= strength - 2 && p.injuredWeeks === 0);
  if (window && sellable.length > 0 && club.squad.length > 18)
    candidates.push({
      w: 3,
      make: () => {
        const p = rng.weighted(sellable, sellable.map((x) => x.gen - strength + 6));
        const buyer = rng.pick(league.clubIds.filter((id) => id !== club.clubId).concat([]));
        const fee = Math.round((playerValue(p.gen, p.age) * rng.float(0.95, 1.4)) / 10_000) * 10_000;
        return ev(rng, {
          kind: 'offer',
          title: 'Offre de transfert',
          text: `${getClub(buyer).name} propose ${fee.toLocaleString('fr-FR')} € pour ${p.name} (GEN ${p.gen}, ${p.age} ans).`,
          playerId: p.id,
          clubId: buyer,
          amount: fee,
          options: [
            { id: 'accept', label: 'Accepter', hint: `+${fee.toLocaleString('fr-FR')} € au budget transferts` },
            { id: 'counter', label: 'Demander 25 % de plus', hint: 'Le club peut se retirer' },
            { id: 'refuse', label: 'Refuser', hint: 'Le joueur peut mal le prendre' },
          ],
        });
      },
    });

  // Pépite du centre de formation
  candidates.push({
    w: 1 + staffLevel(ac, 'youth') * 0.6 + (coach.philosophy === 'youth' ? 1 : 0),
    make: () => {
      const nation = getLeague(getClub(club.clubId).leagueId).countryCode;
      const pos = rng.pick(['DC', 'MC', 'MOC', 'AG', 'AD', 'BU', 'DG', 'DD'] as const);
      const gen = clamp(strength - rng.int(9, 14), 35, 90);
      const p = generateMgmtPlayer(rng, nation, pos, gen, league.youth ? 16 : rng.int(16, 17));
      p.potential = clamp(strength + rng.int(4, 14) + staffLevel(ac, 'youth') * 2, p.gen + 6, 95);
      p.homegrown = true;
      coach.pendingYouth = p;
      return ev(rng, {
        kind: 'academy',
        title: 'Pépite au centre de formation',
        text: `Ton staff ne parle que de ${p.name}, ${p.age} ans (${p.position}, GEN ${p.gen}). Potentiel estimé : ${potentialEstimate(ac, p).join('–')}.`,
        options: [
          { id: 'promote', label: 'Le faire monter en équipe première', hint: 'Il rejoint l\'effectif' },
          { id: 'wait', label: 'Le laisser mûrir', hint: 'Il reste au centre (perdu pour toi)' },
        ],
      });
    },
  });

  // Crise de blessures
  const injured = club.squad.filter((p) => p.injuredWeeks > 0).length;
  if (injured >= 4)
    candidates.push({
      w: 4,
      make: () =>
        ev(rng, {
          kind: 'injuries',
          title: 'Infirmerie pleine',
          text: `${injured} joueurs sont blessés. Le préparateur physique tire la sonnette d'alarme.`,
          options: [
            { id: 'sign', label: 'Signer un joker (joueur libre)', hint: `Coûte ${(staffCostBase(ac) / 2).toLocaleString('fr-FR')} € au budget` },
            { id: 'rest', label: 'Alléger les séances', hint: 'Entraînement en récupération, cohésion −2' },
          ],
        }),
    });

  // Le conseil d'administration
  if (ac.week >= 6)
    candidates.push({
      w: 1.2,
      make: () => {
        const rank = rankOf(league, club.clubId);
        const good = rank <= club.objectiveRank;
        return ev(rng, {
          kind: 'board',
          title: 'Réunion avec le président',
          text: good ? `Le président est ravi (${rank}e, objectif top ${club.objectiveRank}). « Que puis-je faire pour vous ? »` : `Le président s'inquiète (${rank}e, objectif top ${club.objectiveRank}). « J'attends une réaction. »`,
          options: good
            ? [
                { id: 'budget', label: 'Demander une rallonge budgétaire', hint: 'Selon la confiance du conseil' },
                { id: 'staff', label: 'Demander des moyens pour le staff', hint: 'Un membre du staff gratuit… si accepté' },
                { id: 'nothing', label: 'Le remercier', hint: 'Confiance +4' },
              ]
            : [
                { id: 'promise_results', label: 'Promettre des résultats', hint: 'Confiance +6 tout de suite, −10 si la série noire continue' },
                { id: 'defend', label: 'Défendre ton projet', hint: 'Réussite selon ton management' },
              ],
        });
      },
    });

  // Contrat d'un cadre
  const expiring = club.squad.filter((p) => p.contractYears <= 1 && p.gen >= strength && !p.leaving && p.age <= 31);
  if (expiring.length > 0)
    candidates.push({
      w: 2,
      make: () => {
        const p = rng.pick(expiring);
        return ev(rng, {
          kind: 'renewal',
          title: 'Fin de contrat en vue',
          text: `L'agent de ${p.name} (GEN ${p.gen}) réclame une revalorisation : +40 % de salaire pour prolonger.`,
          playerId: p.id,
          options: [
            { id: 'accept', label: 'Accepter', hint: 'Prolongation de 3 ans, moral +10' },
            { id: 'negotiate', label: 'Négocier', hint: 'Selon ton management et son moral' },
            { id: 'refuse', label: 'Refuser', hint: 'Il partira libre en fin de saison' },
          ],
        });
      },
    });

  // Supporters après une mauvaise série
  if (coach.lastResults.length >= 3 && coach.lastResults.slice(-3).every((r) => r === 'L'))
    candidates.push({
      w: 5,
      make: () =>
        ev(rng, {
          kind: 'fans',
          title: 'Les supporters grondent',
          text: `Trois défaites d'affilée : une banderole « ${short} mérite mieux » est déployée devant le centre d'entraînement.`,
          options: [
            { id: 'meet', label: 'Aller à leur rencontre', hint: 'Réputation +2, cohésion +3 si ça se passe bien' },
            { id: 'closed', label: 'Huis clos à l\'entraînement', hint: 'Cohésion +4, supporters −' },
            { id: 'ignore', label: 'Ignorer', hint: 'Confiance −3' },
          ],
        }),
    });

  // Derby / provocation
  if (fx && rng.chance(0.5))
    candidates.push({
      w: 1,
      make: () =>
        ev(rng, {
          kind: 'rival',
          title: 'Provocation',
          text: `L'entraîneur de ${getClub(fx.opponentId).name} déclare : « Leur coach ? Un ancien joueur qui joue à l'entraîneur. »`,
          clubId: fx.opponentId,
          options: [
            { id: 'reply', label: 'Répondre sèchement', hint: 'Groupe remonté (+1,5 de force), réputation en jeu' },
            { id: 'ignore', label: 'Rester au-dessus de ça', hint: 'Réputation +1' },
          ],
        }),
    });

  if (candidates.length === 0) return null;
  const pick = rng.weighted(candidates, candidates.map((c) => c.w));
  return pick.make();
}

function staffCostBase(ac: AfterCareerState): number {
  const league = ac.league;
  return !league || league.youth ? 20_000 : league.tier === 1 ? 2_000_000 : league.tier === 2 ? 400_000 : 100_000;
}

/** Réponse du joueur à l'événement en cours. */
export function answerCoachEvent(career: Career, optionId: string, rng: Rng): string {
  const ac = career.afterCareer;
  const coach = ensureCoach(career);
  const club = ac?.club;
  const e = coach?.event;
  if (!ac || !coach || !club || !e) return '';
  coach.event = null;
  const p = e.playerId ? club.squad.find((x) => x.id === e.playerId) : undefined;
  const mgmt = coach.skills.management;
  const mot = coach.skills.motivation;
  const conf = (d: number) => (club.boardConfidence = clamp(club.boardConfidence + d, 0, 100));
  const coh = (d: number) => (coach.cohesion = clamp(coach.cohesion + d, 0, 100));
  const rep = (d: number) => (coach.reputation = clamp(coach.reputation + d, 0, 100));
  const round = ac.week - 2;

  switch (e.kind) {
    case 'bench_star':
      if (!p) return '';
      if (optionId === 'promise') {
        p.morale = clamp(p.morale + 15, 10, 100);
        coach.promises.push({ playerId: p.id, until: round + 4 });
        p.starter = true;
        return `Promesse faite : ${p.name} sera titulaire lors des 4 prochains matchs.`;
      }
      if (optionId === 'talk') {
        if (rng.chance(0.4 + mot * 0.1)) {
          p.morale = clamp(p.morale + 10, 10, 100);
          return `${p.name} comprend tes choix et se remet au travail.`;
        }
        p.morale = clamp(p.morale - 6, 10, 100);
        coh(-2);
        return `${p.name} sort de ton bureau en claquant la porte.`;
      }
      coh(-2);
      coach.event = transferOfferFor(ac, p, rng, 0.9);
      return `${p.name} est placé sur la liste des transferts.`;

    case 'press':
      if (optionId === 'confident') {
        coach.nextMatchMod += 1;
        rep(1);
        for (const x of club.squad) x.morale = clamp(x.morale + 2, 10, 100);
        return 'Ton assurance galvanise le vestiaire.';
      }
      if (optionId === 'humble') {
        for (const x of club.squad) x.morale = clamp(x.morale + 2, 10, 100);
        return 'Discours mesuré : la pression retombe.';
      }
      if (rng.chance(0.45 + mgmt * 0.08)) {
        coach.nextMatchMod += 1.8;
        rep(2);
        return 'Ta pique fait mouche : l\'adversaire est déstabilisé.';
      }
      coach.nextMatchMod -= 1;
      rep(-2);
      return 'Ta pique se retourne contre toi : la presse s\'en donne à cœur joie.';

    case 'discipline':
      if (!p) return '';
      if (optionId === 'fine') {
        p.morale = clamp(p.morale - 6, 10, 100);
        coh(3);
        return `${p.name} écope d'une amende. Le message est passé.`;
      }
      if (optionId === 'bench') {
        p.morale = clamp(p.morale - 12, 10, 100);
        p.starter = false;
        coh(5);
        return `${p.name} est écarté du groupe. Le vestiaire apprécie la fermeté.`;
      }
      p.morale = clamp(p.morale + 3, 10, 100);
      coh(-4);
      return `Tu passes l'éponge pour ${p.name}. Certains cadres grincent des dents.`;

    case 'offer': {
      if (!p || !e.amount || !e.clubId) return '';
      const sell = (amount: number) => {
        club.budget += amount;
        club.squad = club.squad.filter((x) => x.id !== p.id);
        if (coach.captainId === p.id) coach.captainId = null;
        coach.promises = coach.promises.filter((pr) => pr.playerId !== p.id);
        coh(-3);
        return `${p.name} part à ${getClub(e.clubId as string).name} pour ${amount.toLocaleString('fr-FR')} €.`;
      };
      if (club.squad.length <= 16 && optionId !== 'refuse') return 'Effectif trop court pour vendre (16 joueurs minimum).';
      if (optionId === 'accept') return sell(e.amount);
      if (optionId === 'counter') {
        if (rng.chance(0.4 + coach.skills.scouting * 0.06)) return sell(Math.round((e.amount * 1.25) / 10_000) * 10_000);
        return `${getClub(e.clubId).name} se retire des négociations.`;
      }
      if (rng.chance(0.5)) {
        p.morale = clamp(p.morale - 10, 10, 100);
        return `${p.name} rêvait de ce transfert : il le vit très mal.`;
      }
      p.morale = clamp(p.morale + 4, 10, 100);
      return `${p.name} apprécie ta confiance et reste au club.`;
    }

    case 'academy': {
      const youth = coach.pendingYouth;
      coach.pendingYouth = undefined;
      if (optionId === 'promote' && youth) {
        if (club.squad.length >= 32) return 'Effectif complet : impossible de le faire monter.';
        club.squad.push({ ...youth, morale: 80, fitness: 100 });
        rep(coach.philosophy === 'youth' ? 1 : 0);
        return `${youth.name} signe son premier contrat pro !`;
      }
      return 'Le jeune poursuit sa formation… et finit par signer ailleurs.';
    }

    case 'injuries':
      if (optionId === 'sign') {
        const cost = staffCostBase(ac) / 2;
        if (club.budget < cost) return 'Budget insuffisant pour un joker.';
        club.budget -= cost;
        const nation = getLeague(getClub(club.clubId).leagueId).countryCode;
        const pos = rng.pick(['DC', 'MC', 'BU', 'AG', 'DG'] as const);
        const j = generateMgmtPlayer(rng, nation, pos, club.strength - rng.int(1, 4), rng.int(27, 32));
        j.contractYears = 1;
        club.squad.push({ ...j, fitness: 100 });
        return `${j.name} (${j.position}, GEN ${j.gen}) arrive comme joker médical.`;
      }
      coach.training.focus = 'recovery';
      coh(-2);
      return 'Séances allégées : place à la récupération.';

    case 'board':
      if (optionId === 'budget') {
        if (rng.chance(clamp(club.boardConfidence / 100 + mgmt * 0.05, 0.1, 0.95))) {
          const extra = Math.round((getClub(club.clubId).budget * (ac.league?.youth ? 0.01 : 0.05)) / 10_000) * 10_000;
          club.budget += extra;
          return `Le président débloque ${extra.toLocaleString('fr-FR')} € supplémentaires.`;
        }
        conf(-3);
        return 'Le président refuse : « N\'en demandez pas trop. »';
      }
      if (optionId === 'staff') {
        const free = STAFF_ROLES.map((s) => s.role).filter((r) => staffLevel(ac, r) < STAFF_MAX);
        if (free.length > 0 && rng.chance(clamp(club.boardConfidence / 120 + mgmt * 0.05, 0.1, 0.9))) {
          const r = rng.pick(free);
          coach.staff[r] = staffLevel(ac, r) + 1;
          return `Le club t'offre un ${STAFF_ROLES.find((s) => s.role === r)?.label.toLowerCase()} de niveau ${coach.staff[r]} !`;
        }
        conf(-2);
        return 'Pas de moyens supplémentaires pour le staff cette saison.';
      }
      if (optionId === 'nothing') {
        conf(4);
        return 'Le président apprécie ta modestie.';
      }
      if (optionId === 'promise_results') {
        conf(6);
        coach.boardPromise = round + 4;
        return 'Tu promets une réaction rapide. Le président te laisse quatre matchs.';
      }
      if (rng.chance(0.4 + mgmt * 0.1)) {
        conf(8);
        return 'Ton plaidoyer convainc le conseil.';
      }
      conf(-4);
      return 'Le conseil reste sceptique.';

    case 'renewal':
      if (!p) return '';
      if (optionId === 'accept') {
        p.contractYears += 3;
        p.weeklyWage = Math.round(p.weeklyWage * 1.4);
        p.morale = clamp(p.morale + 10, 10, 100);
        return `${p.name} prolonge de 3 ans.`;
      }
      if (optionId === 'negotiate') {
        if (rng.chance(clamp(0.35 + mgmt * 0.08 + (p.morale - 50) / 100, 0.1, 0.9))) {
          p.contractYears += 3;
          p.weeklyWage = Math.round(p.weeklyWage * 1.15);
          p.morale = clamp(p.morale + 5, 10, 100);
          return `Accord trouvé : ${p.name} prolonge à +15 %.`;
        }
        p.morale = clamp(p.morale - 8, 10, 100);
        return `Les négociations avec ${p.name} sont dans l'impasse.`;
      }
      p.leaving = true;
      p.morale = clamp(p.morale - 15, 10, 100);
      return `${p.name} partira libre en fin de saison.`;

    case 'fans':
      if (optionId === 'meet') {
        if (rng.chance(0.5 + mgmt * 0.08)) {
          rep(2);
          coh(3);
          club.fanMood = clamp(club.fanMood + 8, 0, 100);
          return 'Échange franc avec les supporters : le climat s\'apaise.';
        }
        club.fanMood = clamp(club.fanMood - 5, 0, 100);
        return 'La rencontre tourne court, les esprits s\'échauffent.';
      }
      if (optionId === 'closed') {
        coh(4);
        club.fanMood = clamp(club.fanMood - 6, 0, 100);
        return 'Huis clos : le groupe se resserre.';
      }
      conf(-3);
      return 'Tu ignores la colère : le conseil n\'apprécie pas.';

    case 'rival':
      if (optionId === 'reply') {
        coach.nextMatchMod += 1.5;
        rep(rng.chance(0.5) ? 1 : -1);
        return 'Ta réponse fait le buzz. Tes joueurs veulent te venger sur le terrain.';
      }
      rep(1);
      return 'Tu restes digne : la presse salue ta classe.';

    case 'national':
      if (optionId === 'accept' && e.nation) {
        coach.national = { nation: e.nation, since: ac.year, matches: 0, wins: 0, tournaments: [] };
        rep(3);
        return `Tu deviens sélectionneur de l'équipe nationale (${getNation(e.nation).name}) en parallèle de ton club !`;
      }
      return 'Tu déclines poliment l\'offre de la fédération.';

    case 'extension':
      if (optionId === 'accept') {
        coach.contractYears += e.amount ?? 2;
        coach.wageMult = Math.round((coach.wageMult * 1.15) * 100) / 100;
        return `Tu prolonges de ${e.amount ?? 2} ans avec une revalorisation de salaire.`;
      }
      coach.contractYears = Math.max(coach.contractYears, 1);
      return 'Tu préfères attendre : ton contrat court jusqu\'à son terme.';

    case 'captain': {
      const c = club.squad.find((x) => x.id === optionId);
      if (!c) return '';
      return setCaptain(career, c.id);
    }

    default:
      return '';
  }
}

/** Offre spontanée pour un joueur mis sur la liste des transferts. */
function transferOfferFor(ac: AfterCareerState, p: MgmtPlayer, rng: Rng, mult: number): CoachEvent | null {
  const league = ac.league;
  const club = ac.club;
  if (!league || !club) return null;
  const buyer = rng.pick(league.clubIds.filter((id) => id !== club.clubId));
  const fee = Math.round((playerValue(p.gen, p.age) * mult * rng.float(0.85, 1.1)) / 10_000) * 10_000;
  return ev(rng, {
    kind: 'offer',
    title: 'Offre pour un joueur listé',
    text: `${getClub(buyer).name} propose ${fee.toLocaleString('fr-FR')} € pour ${p.name}.`,
    playerId: p.id,
    clubId: buyer,
    amount: fee,
    options: [
      { id: 'accept', label: 'Accepter', hint: `+${fee.toLocaleString('fr-FR')} € au budget transferts` },
      { id: 'counter', label: 'Demander 25 % de plus', hint: 'Le club peut se retirer' },
      { id: 'refuse', label: 'Le garder finalement', hint: 'Le joueur peut mal le prendre' },
    ],
  });
}

/** Choix du capitaine en début de saison. */
export function captainEvent(ac: AfterCareerState, rng: Rng): CoachEvent | null {
  const club = ac.club;
  if (!club || club.squad.length < 3) return null;
  const leaders = [...club.squad].filter((p) => p.age >= 21).sort((a, b) => b.age * 0.6 + b.gen - (a.age * 0.6 + a.gen)).slice(0, 3);
  if (leaders.length === 0) return null;
  return ev(rng, {
    kind: 'captain',
    title: 'Qui portera le brassard ?',
    text: 'Nouvelle saison, nouveau capitaine. Le vestiaire attend ton choix.',
    options: leaders.map((p) => ({ id: p.id, label: `${p.name}`, hint: `${p.position} · ${p.age} ans · GEN ${p.gen} · moral ${Math.round(p.morale)}` })),
  });
}

// ---------------------------------------------------------------------------
// Sélection nationale
// ---------------------------------------------------------------------------

const TOURNAMENT_NAME: Record<string, string> = { UEFA: 'Euro', CONMEBOL: 'Copa América', CAF: 'Coupe d\'Afrique des Nations', AFC: 'Coupe d\'Asie', CONCACAF: 'Gold Cup' };

export function nationalOfferEvent(career: Career, rng: Rng): CoachEvent | null {
  const ac = career.afterCareer;
  const coach = ac?.coach;
  if (!ac || !coach || coach.national || coach.reputation < 60 || !rng.chance(0.35)) return null;
  const ceiling = 52 + coach.reputation * 0.42;
  const pool = NATIONS.filter((n) => n.teamStrength <= ceiling).sort((a, b) => b.teamStrength - a.teamStrength).slice(0, 8);
  if (pool.length === 0) return null;
  const home = pool.find((n) => n.code === career.player.nationality);
  const nation = home ?? rng.pick(pool);
  return ev(rng, {
    kind: 'national',
    title: 'La fédération t\'appelle',
    text: `${nation.flag} La fédération (${nation.name}) te propose le poste de sélectionneur, en parallèle de ton club. Force de l'équipe : ${nation.teamStrength}.`,
    nation: nation.code,
    options: [
      { id: 'accept', label: 'Accepter', hint: 'Grands tournois tous les deux ans, réputation +3' },
      { id: 'decline', label: 'Décliner', hint: 'Rester concentré sur ton club' },
    ],
  });
}

/** Grand tournoi international (années paires) : phase de groupes puis élimination directe. */
export function playNationalTournament(career: Career, rng: Rng): Note[] {
  const ac = career.afterCareer;
  const coach = ac?.coach;
  const job = coach?.national;
  if (!ac || !coach || !job || ac.year % 2 !== 0) return [];
  const nation = getNation(job.nation);
  const world = ac.year % 4 === 2;
  const name = `${world ? 'Coupe du Monde' : TOURNAMENT_NAME[nation.confederation] ?? 'Tournoi continental'} ${ac.year}`;
  const myS = nation.teamStrength * 0.85 + coach.skills.tactics * 0.5 + coach.skills.motivation * 0.3 + cohesionBonus(coach) * 0.5;
  const field = NATIONS.filter((n) => n.code !== nation.code && (world || n.confederation === nation.confederation || n.teamStrength >= 80));
  const notes: Note[] = [];
  let pts = 0;
  const groupOpp = rng.shuffle(field).slice(0, 3);
  for (const o of groupOpp) {
    const [a, b] = simulateScore(myS, o.teamStrength * 0.85, rng);
    job.matches++;
    if (a > b) {
      pts += 3;
      job.wins++;
    } else if (a === b) pts++;
  }
  const rounds = ['Huitièmes', 'Quarts', 'Demi-finale', 'Finale'];
  if (pts < 4) {
    notes.push({ text: `${nation.flag} ${name} : éliminé en phase de groupes (${pts} pts).`, tone: 'bad' });
    job.tournaments.push(`${name} : phase de groupes`);
    coach.reputation = clamp(coach.reputation - 3, 0, 100);
    return notes;
  }
  let reached = 'Phase de groupes';
  let won = false;
  for (let i = 0; i < rounds.length; i++) {
    const strong = [...field].sort((a, b) => b.teamStrength - a.teamStrength).slice(0, 6 + (3 - i) * 4);
    const o = rng.pick(strong);
    let [a, b] = simulateScore(myS, o.teamStrength * 0.85, rng);
    job.matches++;
    let pens = '';
    if (a === b) {
      const ok = rng.chance(0.5);
      pens = ok ? ' (t.a.b.)' : ' (t.a.b. perdus)';
      if (ok) a++;
      else b++;
    }
    reached = rounds[i] as string;
    if (a > b) {
      job.wins++;
      if (i === rounds.length - 1) won = true;
    } else {
      notes.push({ text: `${nation.flag} ${name} : éliminé en ${reached.toLowerCase()} par ${o.name}${pens}.`, tone: i >= 2 ? 'neutral' : 'bad' });
      break;
    }
  }
  if (won) {
    ac.trophies.push(name);
    coach.awards.push(`Sélectionneur champion — ${name}`);
    coach.reputation = clamp(coach.reputation + 12, 0, 100);
    notes.push({ text: `${nation.flag} ${name} : TU ES CHAMPION AVEC ${nation.name.toUpperCase()} !`, tone: 'good' });
    job.tournaments.push(`${name} : vainqueur`);
  } else {
    job.tournaments.push(`${name} : ${reached.toLowerCase()}`);
    coach.reputation = clamp(coach.reputation + (reached === 'Finale' ? 5 : reached === 'Demi-finale' ? 3 : 0), 0, 100);
  }
  return notes;
}

// ---------------------------------------------------------------------------
// Fin de saison
// ---------------------------------------------------------------------------

/** Bilan d'entraîneur en fin de saison : réputation, points, trophées individuels, contrat. */
export function endSeasonCoach(career: Career, rank: number, trophiesWon: number, rng: Rng): { notes: Note[]; contractOver: boolean } {
  const ac = career.afterCareer;
  const coach = ensureCoach(career);
  const club = ac?.club;
  const league = ac?.league;
  if (!ac || !coach || !club || !league) return { notes: [], contractOver: false };
  const notes: Note[] = [];
  const objectives = coach.objectives.map((o) => ({ o, r: objectiveProgress(ac, o) }));
  const met = objectives.filter((x) => x.r.done).length;
  for (const { o, r } of objectives) notes.push({ text: `Objectif « ${o.label} » : ${r.done ? 'rempli ✔' : 'manqué ✘'} (${r.text}).`, tone: r.done ? 'good' : 'bad' });
  const over = club.objectiveRank - rank;
  const tierWeight = league.youth ? 0.4 : league.tier === 1 ? 1.4 : league.tier === 2 ? 1 : 0.7;
  const repDelta = Math.round((over * 0.9 + met * 1 - (objectives.length - met) + trophiesWon * 3) * tierWeight);
  coach.reputation = clamp(coach.reputation + repDelta, 0, 100);
  notes.push({ text: `Réputation d'entraîneur : ${coach.reputation}/100 (${repDelta >= 0 ? '+' : ''}${repDelta}).`, tone: repDelta >= 0 ? 'good' : 'bad' });
  const points = 1 + (over >= 0 && met === objectives.length && objectives.length > 0 ? 1 : 0) + (trophiesWon > 0 && !league.youth ? 1 : 0);
  coach.skillPoints += points;
  notes.push({ text: `+${points} point(s) de compétence à dépenser.`, tone: 'good' });
  // Trophées individuels
  if (!league.youth && (rank === 1 || over >= 6)) {
    const award = `Entraîneur de l'année — ${league.name} ${ac.year}`;
    coach.awards.push(award);
    coach.reputation = clamp(coach.reputation + 4, 0, 100);
    notes.push({ text: `🏆 ${award} !`, tone: 'good' });
  }
  const promoted = club.squad.filter((p) => p.age <= 21 && p.apps >= 10).length;
  if (!league.youth && promoted >= 4) {
    const award = `Prix du meilleur formateur ${ac.year}`;
    coach.awards.push(award);
    notes.push({ text: `🌱 ${award} : ${promoted} jeunes lancés.`, tone: 'good' });
  }
  const spell = coach.spells[coach.spells.length - 1];
  if (spell && spell.to === null) spell.trophies += trophiesWon;
  // Contrat
  coach.contractYears--;
  let contractOver = false;
  if (coach.contractYears <= 0) {
    if (club.boardConfidence >= 45 || over >= 0) {
      const years = rng.int(2, 3);
      coach.contractYears = years;
      coach.wageMult = Math.round(Math.min(3, coach.wageMult * (1.1 + Math.max(0, over) * 0.02)) * 100) / 100;
      notes.push({ text: `Le club te prolonge pour ${years} ans avec une augmentation.`, tone: 'good' });
    } else {
      contractOver = true;
      notes.push({ text: `Ton contrat arrive à terme et ${getClub(club.clubId).name} ne le renouvelle pas.`, tone: 'bad' });
    }
  }
  // Sélection nationale
  for (const n of playNationalTournament(career, rng)) notes.push(n);
  coach.seasonStats = emptyStats();
  coach.lastResults = [];
  coach.homeUnbeaten = true;
  coach.promises = [];
  // Ceux qui ne sont plus au club ne peuvent pas être capitaine
  if (coach.captainId && !club.squad.some((p) => p.id === coach.captainId)) coach.captainId = null;
  return { notes, contractOver };
}

/** Ferme le passage actuel dans un club (départ, limogeage, fin de contrat). */
export function closeSpell(ac: AfterCareerState): void {
  const spell = ac.coach?.spells[ac.coach.spells.length - 1];
  if (spell && spell.to === null) spell.to = ac.year;
}

/** Ouvre un nouveau passage (signature). */
export function openSpell(career: Career, clubId: string, youth: boolean, years: number): void {
  const ac = career.afterCareer;
  const coach = ensureCoach(career);
  if (!ac || !coach) return;
  closeSpell(ac);
  coach.spells.push({ clubId, youth, from: ac.year, to: null, matches: 0, wins: 0, trophies: 0 });
  coach.contractYears = years;
  coach.wageMult = Math.round((0.8 + coach.reputation / 125) * 100) / 100;
  coach.cohesion = 45;
  coach.captainId = null;
  coach.promises = [];
  coach.event = null;
  coach.live = null;
  coach.nextMatchMod = 0;
  coach.lastResults = [];
  coach.homeUnbeaten = true;
  coach.seasonStats = emptyStats();
}
