import type { AfterCareerMode, AfterCareerState, Career, DiplomaLevel, MgmtClub, MgmtKnockout } from '../store/types';
import { CLUBS, getClub } from '../data/clubs';
import { getLeague, NATIONAL_CUPS } from '../data/leagues';
import { DIPLOMAS, getDiploma, STADIUM_EXPANSIONS, UEFA_COURSE_MIN_AGE, UEFA_SEASON_COST } from '../data/afterCareer';
import { legendScore } from './awards';
import { addTransaction } from './finance';
import { createAgency, endSeasonAgency, weeklyAgency } from './agency';
import {
  afterMatchSquad,
  ageSquad,
  autoSelect,
  baseStrength,
  buildLeague,
  countryLeagues,
  createKnockout,
  expectedRank,
  generateSquad,
  playKnockout,
  matchdayBench,
  fieldedXI,
  createEuropeCup,
  cupProgress,
  EUROPE_MATCHES,
  playLeagueRound,
  rankOf,
  sortedTable,
  squadStrength,
} from './management';
import type { MatchReport, MatchSetup } from './management';
import {
  captainEvent,
  checkPromises,
  closeSpell,
  coachMatchStrength,
  coachSetup,
  endSeasonCoach,
  ensureCoach,
  maybeCoachEvent,
  myFixtureThisWeek,
  nationalOfferEvent,
  objectiveProgress,
  openSpell,
  recordCoachResult,
  rotateSquad,
  setupObjectives,
  staffLevel,
  weeklyTraining,
} from './coachCareer';
import { getPhilosophy } from '../data/coach';
import { weeklyAfterLife, yearlyAfterLife } from './afterLife';
import { ensureLedger, ledgerCloseSeason, ledgerMatch } from './coachStats';
import { resolvePress } from './press';
import { endSeasonAcademy, ensureAcademy, weeklyAcademy } from './academy';
import { resolveDerby, weeklyClubLife } from './clubLife';
import { endSeasonHonours, trackHonours, weeklyHonours } from './honours';
import { weeklyScouting } from './scouting';
import { buildReview, contractReminder } from './contracts';
import { endSeasonDressingRoom, recordPlaytime, sanitizeCoach, weeklyDressingRoom } from './dressingRoom';
import { endSeasonMercato, ensureMercato, refreshMarket, resetMercato, weeklyMercato } from './transfers';
import { aiFor, coachLabel, DIFFICULTIES, difficultyOf, replaceRival, rivalOf, seedRivals, rivalsEndSeason, rivalsRecord, rivalsWeekly } from './rivals';
import {
  addLedger,
  cupPrize,
  endSeasonOwner,
  ensureOwner,
  injuryMultiplier,
  maybeOwnerEvent,
  ownerAgeOptions,
  ownerMatchStrength,
  ownerSetup,
  recordOwnerResult,
  refreshOwnerMarket,
  sellOwnedClub,
  setupClubForOwner,
  startOwnerSeason,
  weeklyOwnerClub,
} from './ownerCareer';
import { clamp, Rng } from './random';
import { clubLeagueId } from './world';
import { drawCups } from './coachMatch';
import type { CoachWeekSummary } from '../store/types';

// ============================================================================
// Après-carrière jouable (v3) : diplômes UEFA, Entraîneur, Président, Agent.
// ============================================================================

export const AGENT_SEASON_WEEKS = 40;
const MAX_LOG = 60;

type Note = { text: string; tone: 'good' | 'bad' | 'neutral' };

// ---------------------------------------------------------------------------
// Diplômes
// ---------------------------------------------------------------------------

export function nextDiploma(level: DiplomaLevel): (typeof DIPLOMAS)[number] | null {
  return DIPLOMAS[level + 1] ?? null;
}

/** Session de cours UEFA pendant la carrière de joueur (dès 33 ans). */
export function takeUefaCourse(career: Career, rng: Rng): { text: string; tone: 'good' | 'neutral' } {
  const d = career.diplomas;
  const next = nextDiploma(d.level);
  if (!next) return { text: 'Tu possèdes déjà la Licence UEFA Pro.', tone: 'neutral' };
  if (career.player.age < UEFA_COURSE_MIN_AGE) return { text: `Les cours UEFA sont accessibles dès ${UEFA_COURSE_MIN_AGE} ans.`, tone: 'neutral' };
  // Le coût (UEFA_COURSE_COST) est prélevé par le moteur des actions hebdomadaires.
  const iq = (career.player.attributes.vision + career.player.attributes.leadership) / 2;
  d.progress += Math.round(10 + (iq - 60) / 8 + rng.float(0, 4));
  if (d.progress >= next.required) {
    d.level = next.level;
    d.progress = 0;
    career.player.relations.coach = clamp(career.player.relations.coach + 2, 0, 100);
    return { text: `Diplôme obtenu : ${next.name} ! (${next.access})`, tone: 'good' };
  }
  return { text: `Cours UEFA : ${d.progress}/${next.required} vers la ${next.name}.`, tone: 'good' };
}

// ---------------------------------------------------------------------------
// Offres d'emploi (mode entraîneur)
// ---------------------------------------------------------------------------

/** Niveau maximal de championnat accessible selon le diplôme (1 = D1). */
function maxTierForDiploma(level: DiplomaLevel): number | null {
  if (level >= 4) return 1;
  if (level === 3) return 2;
  if (level === 2) return 3;
  return null;
}

function clubAllowed(clubId: string, level: DiplomaLevel): boolean {
  const max = maxTierForDiploma(level);
  if (max === null) return false;
  const league = getLeague(getClub(clubId).leagueId);
  if (league.tier >= max) return true;
  // UEFA B : les clubs modestes de deuxième division acceptent aussi (pas de D3 dans tous les pays)
  return level === 2 && league.tier === 2 && getClub(clubId).avgGen <= 64;
}

/** Génère jusqu'à 3 offres d'emploi selon le diplôme, la réputation et l'expérience. */
export function generateJobOffers(career: Career, rng: Rng, mood: 'up' | 'same' | 'down', excludeClubId?: string): AfterCareerState['jobOffers'] {
  const level = career.diplomas.level;
  const offers: AfterCareerState['jobOffers'] = [];
  const formerClub = career.history[career.history.length - 1]?.clubId ?? career.clubId;
  const seasons = career.afterCareer?.seasonsManaged ?? 0;
  if (level >= 1 && seasons === 0) offers.push({ clubId: formerClub, leagueId: clubLeagueId(career, formerClub), youth: true });
  if (level >= 2) {
    const rep = career.afterCareer?.coach?.reputation;
    const ceiling = clamp(42 + legendScore(career) / 30 + seasons * 3 + (rep !== undefined ? (rep - 35) / 2 : 0) + (mood === 'up' ? 12 : mood === 'down' ? -8 : 0), 35, 97);
    const pool = CLUBS.filter((c) => c.id !== excludeClubId && clubAllowed(c.id, level) && c.prestige <= ceiling);
    const picks = [...pool].sort((a, b) => b.prestige - a.prestige).slice(0, 14);
    while (offers.length < 3 && picks.length > 0) {
      const c = rng.weighted(picks, picks.map((p) => p.prestige));
      picks.splice(picks.indexOf(c), 1);
      offers.push({ clubId: c.id, leagueId: c.leagueId, youth: false });
    }
  }
  if (offers.length === 0 && level >= 1) {
    const pool = CLUBS.filter((c) => c.id !== excludeClubId && c.prestige <= 70);
    const c = rng.pick(pool);
    offers.push({ clubId: c.id, leagueId: c.leagueId, youth: true });
  }
  return offers;
}

// ---------------------------------------------------------------------------
// Démarrage des modes
// ---------------------------------------------------------------------------

function baseState(career: Career, mode: AfterCareerMode): AfterCareerState {
  const prev = career.afterCareer;
  return {
    active: true,
    mode,
    year: prev?.year ?? career.clock.year,
    week: 1,
    seasonWeeks: AGENT_SEASON_WEEKS,
    club: null,
    league: null,
    cups: [],
    agency: null,
    lastMatch: null,
    log: prev?.log ?? [],
    history: prev?.history ?? [],
    trophies: prev?.trophies ?? [],
    jobOffers: [],
    unemployed: false,
    studying: false,
    seasonsManaged: prev?.seasonsManaged ?? 0,
    // Profils conservés d'une aventure à l'autre (compétences, réputation, palmarès).
    coach: prev?.coach,
    owner: prev?.owner,
    lifeInit: prev?.lifeInit,
  };
}

function emptyClub(clubId: string, strength: number): MgmtClub {
  const club = getClub(clubId);
  return {
    clubId,
    budget: 0,
    balance: 0,
    squad: [],
    formation: '4-4-2',
    mentality: 'balanced',
    pressing: false,
    talk: 'calm',
    market: [],
    boardConfidence: 60,
    objectiveRank: 10,
    stadiumCapacity: Math.round((4_000 + club.prestige * 520) / 500) * 500,
    ticketPrice: club.prestige >= 70 ? 45 : club.prestige >= 50 ? 30 : 15,
    fanMood: 60,
    expansion: null,
    hiredCoach: null,
    coachCandidates: [],
    purchasePrice: 0,
    strength,
  };
}

function log(ac: AfterCareerState, text: string, tone: Note['tone'] = 'neutral'): void {
  ac.log.unshift({ year: ac.year, week: ac.week, text, tone });
  if (ac.log.length > MAX_LOG) ac.log.length = MAX_LOG;
}

/** Prépare une saison de gestion (championnat, coupes, mercato). */
function startManagedSeason(career: Career, ac: AfterCareerState, leagueId: string, youth: boolean, europe: 'ucl' | 'uel' | null, rng: Rng): void {
  const club = ac.club;
  if (!club) return;
  const prev = ac.league?.strengths ?? {};
  const league = buildLeague(career, leagueId, club.clubId, youth, prev);
  club.strength = club.squad.length > 0 ? squadStrength(club) : club.strength;
  league.strengths[club.clubId] = club.strength;
  ac.league = league;
  seedRivals(ac);
  ac.seasonWeeks = league.rounds + 3;
  club.objectiveRank = Math.min(league.clubIds.length, expectedRank(league, club.clubId, club.strength) + 1);
  club.boardConfidence = clamp(club.boardConfidence * 0.5 + 30, 30, 80);
  club.market = [];
  if (ac.mode === 'coach') {
    ensureMercato(ac);
    refreshMarket(ac, rng, marketSize(ac));
  }
  const last = ac.seasonWeeks - 2;
  const spread = (start: number, count: number) => Array.from({ length: count }, (_, i) => start + i * 6).filter((w) => w <= last);
  const cups: MgmtKnockout[] = [];
  const countryCode = getLeague(leagueId).countryCode;
  const cupName = youth ? 'Coupe nationale U19' : NATIONAL_CUPS[countryCode] ?? 'Coupe nationale';
  cups.push(createKnockout(cupName, 'cup', spread(5, 5)));
  if (europe && !youth) {
    // 13 dates : 6 journées de groupe, huitièmes, quarts et demies en aller-retour, finale.
    const national = new Set(cups[0]?.weeks ?? []);
    const first = 6;
    const step = (last - first) / (EUROPE_MATCHES - 1);
    const weeks: number[] = [];
    for (let i = 0; i < EUROPE_MATCHES; i++) {
      let w = Math.round(first + i * step);
      if (national.has(w) && !weeks.includes(w + 1) && w + 1 <= last) w++;
      while (weeks.includes(w)) w++;
      weeks.push(Math.min(w, last + 1));
    }
    cups.push(createEuropeCup(europe === 'ucl' ? 'Ligue des Champions' : 'Ligue Europa', weeks, club.clubId, club.strength, countryCode, rng));
  }
  ac.cups = cups;
  if (ac.mode === 'owner') startOwnerSeason(career, ac, rng);
  log(ac, `Saison ${ac.year} : ${league.name}. Objectif du conseil : top ${club.objectiveRank}.${europe && !youth ? ` Qualifié pour la ${europe === 'ucl' ? 'Ligue des Champions' : 'Ligue Europa'} !` : ''}`, 'neutral');
  if (ac.mode === 'coach') {
    const coach = ensureCoach(career);
    setupObjectives(ac, rng);
    if (coach) {
      for (const p of club.squad) p.fitness ??= 100;
      // Début de saison : la fédération peut appeler, sinon le vestiaire attend un capitaine.
      if (!coach.event) coach.event = nationalOfferEvent(career, rng) ?? (coach.captainId ? null : captainEvent(ac, rng));
    }
  }
}

/** Taille de la liste du mercato (recruteur, compétence). */
function marketSize(ac: AfterCareerState): number {
  return 10 + staffLevel(ac, 'scout') * 3 + (ac.coach?.skills.scouting ?? 0);
}

/** Qualification européenne initiale : d'après la hiérarchie des forces en D1. */
function initialEurope(career: Career, leagueId: string, clubId: string): 'ucl' | 'uel' | null {
  const league = getLeague(leagueId);
  if (league.tier !== 1 || league.exotic) return null;
  const rivals = CLUBS.filter((c) => clubLeagueId(career, c.id) === leagueId).sort((a, b) => b.avgGen - a.avgGen);
  const rank = rivals.findIndex((c) => c.id === clubId) + 1;
  if (rank >= 1 && rank <= 4) return 'ucl';
  if (rank >= 5 && rank <= 6) return 'uel';
  return null;
}

export function coachWeeklyWage(leagueId: string, youth: boolean): number {
  if (youth) return 1_500;
  const l = getLeague(leagueId);
  const base = l.tier === 1 ? 45_000 : l.tier === 2 ? 9_000 : 3_000;
  return Math.round(base * l.wageFactor);
}

/** Salaire réel (réputation, contrat) + prime de sélectionneur. */
export function coachWage(ac: AfterCareerState): { club: number; national: number } {
  const league = ac.league;
  const coach = ac.coach;
  const club = league ? Math.round(coachWeeklyWage(league.leagueId, league.youth) * (coach?.wageMult ?? 1)) : 0;
  const national = coach?.national ? Math.round((8_000 + coach.reputation * 250) / 100) * 100 : 0;
  return { club, national };
}

/** Accepte un poste d'entraîneur. */
export function takeCoachJob(career: Career, offerIndex: number, rng: Rng): string {
  const ac = career.afterCareer?.active ? career.afterCareer : baseState(career, 'coach');
  const offer = ac.jobOffers[offerIndex];
  if (!offer) return '';
  const strength = baseStrength(offer.clubId, offer.youth);
  // Ton ancien club engage un nouvel entraîneur ; tu prends la place de celui de ton nouveau club.
  const predecessor = ac.rivals?.[offer.clubId];
  // Ton ancien club (si tu le quittes de toi-même) nomme un successeur.
  const oldClubId = ac.club?.clubId;
  const successor = ac.club && !ac.unemployed && ac.mode === 'coach' && ac.club.clubId !== offer.clubId ? replaceRival(ac, ac.club.clubId, rng) : null;
  if (ac.rivals) delete ac.rivals[offer.clubId];
  const club = emptyClub(offer.clubId, strength);
  club.squad = generateSquad(offer.clubId, strength, offer.youth, rng);
  club.strength = squadStrength(club);
  club.budget = offer.youth ? 150_000 : Math.round(getClub(offer.clubId).budget * 0.12);
  autoSelect(club.squad, club.formation);
  ac.mode = 'coach';
  ac.club = club;
  ac.week = 1;
  ac.jobOffers = [];
  ac.unemployed = false;
  ac.league = null;
  resetMercato(ac);
  career.afterCareer = ac;
  openSpell(career, offer.clubId, offer.youth, offer.youth ? 2 : rng.int(2, 4));
  // Ton staff te suit ; le budget du club permet d'en recruter davantage.
  startManagedSeason(career, ac, offer.leagueId, offer.youth, offer.youth ? null : initialEurope(career, offer.leagueId, offer.clubId), rng);
  const text = `Tu deviens l'entraîneur ${offer.youth ? 'des U19 de' : 'de'} ${getClub(offer.clubId).name} !${predecessor && !offer.youth ? ` Tu succèdes à ${predecessor.name}.` : ''}${successor && oldClubId ? ` ${coachLabel(successor)} prend ta place à ${getClub(oldClubId).shortName}.` : ''}`;
  log(ac, text, 'good');
  return text;
}

/** Prix d'achat d'un club (mode président). */
export function clubPrice(clubId: string): number {
  const c = getClub(clubId);
  return Math.round((400_000 * Math.pow(1.22, c.avgGen - 50)) / 100_000) * 100_000;
}

/** Clubs achetables avec le patrimoine actuel. */
export function purchasableClubs(career: Career): string[] {
  return CLUBS.filter((c) => clubPrice(c.id) <= career.finances.balance)
    .sort((a, b) => b.prestige - a.prestige)
    .slice(0, 12)
    .map((c) => c.id);
}

export function cheapestClubPrice(): number {
  return CLUBS.reduce((m, c) => Math.min(m, clubPrice(c.id)), Number.POSITIVE_INFINITY);
}

/** Rachat d'un club. */
export function buyClub(career: Career, clubId: string, rng: Rng): string {
  const price = clubPrice(clubId);
  if (price > career.finances.balance) return 'Patrimoine insuffisant.';
  const ac = career.afterCareer?.active ? career.afterCareer : baseState(career, 'owner');
  const leagueId = clubLeagueId(career, clubId);
  const strength = baseStrength(clubId, false);
  const club = emptyClub(clubId, strength);
  club.purchasePrice = price;
  club.balance = Math.round(getClub(clubId).budget * 0.15);
  club.budget = 0;
  club.boardConfidence = 70;
  career.finances = addTransaction(career.finances, { season: career.clock.year, week: career.clock.week, label: `Rachat de ${getClub(clubId).name}`, amount: -price, category: 'investissement' });
  ac.mode = 'owner';
  ac.club = club;
  ac.week = 1;
  ac.league = null;
  career.afterCareer = ac;
  const hadProfile = !!ac.owner;
  ensureOwner(career, rng);
  if (hadProfile) setupClubForOwner(ac, rng);
  startManagedSeason(career, ac, leagueId, false, initialEurope(career, leagueId, clubId), rng);
  const text = `Tu rachètes ${getClub(clubId).name} pour ${price.toLocaleString('fr-FR')} € !`;
  log(ac, text, 'good');
  return text;
}

/** Ouvre une agence de joueurs. */
export function openAgency(career: Career): string {
  const ac = baseState(career, 'agent');
  ac.mode = 'agent';
  ac.agency = createAgency(career);
  ac.seasonWeeks = AGENT_SEASON_WEEKS;
  ac.week = 1;
  career.afterCareer = ac;
  const text = `${ac.agency.name} ouvre ses portes. Déniche les pépites de 16 ans avant tout le monde !`;
  log(ac, text, 'good');
  return text;
}

/** Démarre l'après-carrière dans le mode choisi (offres d'emploi pour le mode entraîneur). */
export function beginAfterCareer(career: Career, mode: AfterCareerMode, rng: Rng): string {
  if (mode === 'agent') return openAgency(career);
  const ac = baseState(career, mode);
  career.afterCareer = ac;
  if (mode === 'coach') {
    ac.unemployed = true;
    ac.jobOffers = generateJobOffers(career, rng, 'same');
    return ac.jobOffers.length > 0 ? 'Des clubs te proposent un banc : choisis ton premier poste.' : 'Aucun club ne peut t\'embaucher sans diplôme : suis une année de formation UEFA.';
  }
  return 'Choisis le club que tu veux racheter.';
}

/** Année sabbatique de formation (sans poste) : +1 niveau de diplôme. */
export function studyYear(career: Career, rng: Rng): string {
  const ac = career.afterCareer;
  const next = nextDiploma(career.diplomas.level);
  if (!ac || !next) return 'Tu possèdes déjà le diplôme le plus élevé.';
  if (career.finances.balance < UEFA_SEASON_COST) return 'Fonds insuffisants pour la formation.';
  career.finances = addTransaction(career.finances, { season: ac.year, week: ac.week, label: `Formation — ${next.name}`, amount: -UEFA_SEASON_COST, category: 'divers' });
  career.diplomas = { level: next.level, progress: 0 };
  ac.year++;
  ac.jobOffers = generateJobOffers(career, rng, 'same');
  const text = `Une année d'études plus tard : ${next.name} obtenue (${next.access}).`;
  log(ac, text, 'good');
  return text;
}

// ---------------------------------------------------------------------------
// Président : stade, billetterie, entraîneur, investissements
// ---------------------------------------------------------------------------

export function setTicketPrice(career: Career, price: number): string {
  const club = career.afterCareer?.club;
  if (!club) return '';
  club.ticketPrice = price;
  return `Prix moyen du billet fixé à ${price} €.`;
}

export function startExpansion(career: Career, index: number): string {
  const club = career.afterCareer?.club;
  const def = STADIUM_EXPANSIONS[index];
  if (!club || !def) return '';
  if (club.expansion) return 'Des travaux sont déjà en cours.';
  const cost = def.seats * def.costPerSeat;
  if (club.balance < cost) return 'Trésorerie du club insuffisante.';
  club.balance -= cost;
  club.expansion = { seats: def.seats, weeksLeft: def.weeks };
  return `Travaux lancés : ${def.label} (+${def.seats.toLocaleString('fr-FR')} places, ${def.weeks} semaines).`;
}

/** Injecte de l'argent personnel dans la trésorerie du club. */
export function injectFunds(career: Career, amount: number): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  if (!ac || !club) return '';
  if (career.finances.balance < amount) return 'Patrimoine personnel insuffisant.';
  career.finances = addTransaction(career.finances, { season: ac.year, week: ac.week, label: `Apport au club ${getClub(club.clubId).shortName}`, amount: -amount, category: 'investissement' });
  if (ac.mode === 'owner') {
    club.balance += amount;
    const o = ensureOwner(career);
    if (o) o.injected += amount;
  } else club.budget += amount;
  return `${amount.toLocaleString('fr-FR')} € injectés dans le club.`;
}

/** Affluence d'un match à domicile. */
export function attendance(club: MgmtClub): number {
  const c = getClub(club.clubId);
  const demand = (3_000 + c.prestige * 600) * (club.fanMood / 60) * Math.pow(25 / Math.max(5, club.ticketPrice), 0.55);
  return Math.round(Math.min(club.stadiumCapacity, demand));
}

// ---------------------------------------------------------------------------
// Semaine
// ---------------------------------------------------------------------------

function myStrengthFor(career: Career, ac: AfterCareerState, oppStrength?: number): number {
  const club = ac.club;
  if (!club) return 50;
  if (ac.mode === 'owner') return ownerMatchStrength(ac, oppStrength);
  return coachMatchStrength(career, ac, oppStrength);
}

function setupFor(ac: AfterCareerState): MatchSetup | undefined {
  const club = ac.club;
  if (!club) return undefined;
  if (ac.mode === 'owner') return ownerSetup(ac);
  if (ac.mode !== 'coach') return undefined;
  return coachSetup(ac);
}

export interface AdvanceOptions {
  /** Score de ton match de championnat joué en direct (ancien format, tests). */
  forced?: { myGoals: number; oppGoals: number; scorerIds: string[] };
}

/** Avance l'après-carrière d'une semaine. */
export function advanceAfterCareer(career: Career, rng: Rng, opts: AdvanceOptions = {}): Note[] {
  const notes = advanceWeek(career, rng, opts);
  if (career.afterCareer?.mode === 'coach') sanitizeCoach(career.afterCareer);
  return notes;
}

function advanceWeek(career: Career, rng: Rng, opts: AdvanceOptions): Note[] {
  const ac = career.afterCareer;
  if (!ac) return [];
  const notes: Note[] = [];
  const coach = ac.mode === 'coach' ? ensureCoach(career) : null;
  // Un événement du vestiaire, un match en direct ou un événement de vie en attente bloque la semaine.
  if (coach && (coach.event || (coach.live && coach.live.phase !== 'full'))) return [];
  const owner = ac.mode === 'owner' && ac.club ? ensureOwner(career, rng) : null;
  if (owner?.event) return [];
  if (ac.mode === 'agent' && ac.agency?.pro?.event) return [];
  if (career.pendingEvents.length > 0) return [];
  if (coach?.live) coach.live = null;
  const push = (n: Note) => {
    notes.push(n);
    log(ac, n.text, n.tone);
  };
  // Matchs joués en direct cette semaine (championnat et coupes).
  const played = coach?.weekPlayed ?? [];
  const playedLeague = played.find((m) => m.kind === 'league');
  const forcedLeague = opts.forced ?? (playedLeague ? { myGoals: playedLeague.myGoals, oppGoals: playedLeague.oppGoals, scorerIds: playedLeague.scorerIds } : undefined);
  const summary: CoachWeekSummary = { year: ac.year, week: ac.week, matches: [], notes };

  if (ac.mode === 'agent') {
    for (const n of weeklyAgency(career, rng)) push(n);
  } else if (ac.club && ac.league && !ac.unemployed) {
    const club = ac.club;
    const league = ac.league;
    const round = ac.week - 2;
    if (coach && coach.autoRotate && !forcedLeague) rotateSquad(club);
    const fx = myFixtureThisWeek(ac);
    const strength = myStrengthFor(career, ac, fx ? league.strengths[fx.opponentId] : undefined);
    const setup = setupFor(ac);
    const philo = getPhilosophy(coach?.philosophy ?? owner?.coach?.philosophy);
    const matchOpts = coach
      ? { fatigue: (philo?.fatigue ?? 0) + (coach.training.intensity === 'hard' ? 2 : 0), injuryMult: (coach.training.focus === 'physical' ? 0.75 : 1) * (1 - staffLevel(ac, 'fitness') * 0.15), benchIds: matchdayBench(club.squad, fieldedXI(club).map((p) => p.id)).map((p) => p.id) }
      : { fatigue: philo?.fatigue ?? 0, injuryMult: injuryMultiplier(ac) };
    let homeMatch = false;
    if (round >= 1 && round <= league.rounds) {
      const r = playLeagueRound(league, round, club.clubId, strength, setup, rng, forcedLeague, aiFor(ac));
      rivalsRecord(ac, league, round);
      if (r.opponentId) {
        homeMatch = r.home;
        const outcome = r.myGoals > r.oppGoals ? 'win' : r.myGoals < r.oppGoals ? 'loss' : 'draw';
        const liveOpts = playedLeague ? { assistIds: playedLeague.assistIds, playedIds: playedLeague.playedIds, ratings: playedLeague.ratings, injuries: playedLeague.injuries } : {};
        const report: MatchReport = { played: [], scorerIds: [], assistIds: [] };
        const scorers = afterMatchSquad(club, r.myGoals, outcome, rng, { ...matchOpts, ...liveOpts, scorerIds: forcedLeague?.scorerIds, conceded: r.oppGoals, report });
        summary.matches.push({ competition: `${league.name} — J${round}`, opponentId: r.opponentId, home: r.home, myGoals: r.myGoals, oppGoals: r.oppGoals, scorers, live: !!forcedLeague });
        if (owner) recordOwnerResult(ac, r.myGoals, r.oppGoals);
        if (coach) {
          recordCoachResult(ac, r.myGoals, r.oppGoals, r.home);
          playtimeFrom(club, report);
          trackHonours(ac, report, r.myGoals, r.oppGoals, true);
          ledgerMatch(ac, coach, club, { kind: 'league', name: `${league.name} — J${round}`, opponentId: r.opponentId, home: r.home, gf: r.myGoals, ga: r.oppGoals, live: !!playedLeague, report, oppCoach: rivalOf(ac, r.opponentId).name });
          for (const n of checkPromises(ac, round)) push(n);
        }
        ac.lastMatch = { opponent: getClub(r.opponentId).name, home: r.home, score: `${r.myGoals}–${r.oppGoals}`, scorers, competition: league.name };
        const oppStrength = league.strengths[r.opponentId] ?? 60;
        const surprise = (oppStrength - club.strength) / 4;
        const patience = coach ? 1 - coach.skills.management * 0.08 - (coach.philosophy === 'youth' ? 0.1 : 0) : 1;
        const lossHit = (-4 + Math.max(0, surprise)) * (outcome === 'loss' ? patience * DIFFICULTIES[difficultyOf(ac)].board : 1);
        club.boardConfidence = clamp(club.boardConfidence + (outcome === 'win' ? 3 + Math.max(0, surprise) : outcome === 'loss' ? lossHit : 0.5), 0, 100);
        if (coach?.boardPromise !== undefined && round >= coach.boardPromise) {
          const wins = coach.lastResults.slice(-4).filter((x) => x === 'W').length;
          if (wins <= 1) {
            club.boardConfidence = clamp(club.boardConfidence - 10, 0, 100);
            push({ text: 'Promesse non tenue : le président perd patience.', tone: 'bad' });
          } else push({ text: 'Tu as tenu ta promesse : le président respire.', tone: 'good' });
          coach.boardPromise = undefined;
        }
        club.fanMood = clamp(club.fanMood + (outcome === 'win' ? 3 : outcome === 'loss' ? -3 : 0) - (club.ticketPrice > 45 ? 0.5 : 0), 5, 100);
        push({ text: `J${round} : ${r.home ? `${getClub(club.clubId).shortName} ${r.myGoals}–${r.oppGoals} ${getClub(r.opponentId).shortName}` : `${getClub(r.opponentId).shortName} ${r.oppGoals}–${r.myGoals} ${getClub(club.clubId).shortName}`}${scorers.length > 0 ? ` (${scorers.join(', ')})` : ''} — ${rankOf(league, club.clubId)}e.`, tone: outcome === 'win' ? 'good' : outcome === 'loss' ? 'bad' : 'neutral' });
        for (const n of resolvePress(ac, r.opponentId, r.myGoals, r.oppGoals)) push(n);
        for (const n of resolveDerby(ac, r.opponentId, r.myGoals, r.oppGoals)) push(n);
      }
    }
    ac.cups.forEach((cup, cupIndex) => {
      const liveCup = played.find((m) => m.kind !== 'league' && m.cupIndex === cupIndex);
      const forcedCup = liveCup ? { opponentId: liveCup.opponentId, mine: liveCup.myGoals, theirs: liveCup.oppGoals, pensWon: liveCup.pensWon, pensScore: liveCup.pensScore } : undefined;
      const res = playKnockout(cup, ac.week, strength, setup, league.countryCode, club.clubId, league.youth, rng, forcedCup, aiFor(ac));
      if (!res) return;
      const mine = res.mine;
      const theirs = res.theirs;
      if (coach) recordCoachResult(ac, mine, theirs, res.home);
      if (owner) {
        recordOwnerResult(ac, mine ?? 0, theirs ?? 0);
        if (res.advanced) {
          const prize = cupPrize(ac, cup.kind, cupProgress(cup), res.trophy);
          addLedger(ac, 'prizes', prize);
        }
      }
      let cupScorers: string[] = [];
      const cupReport: MatchReport = { played: [], scorerIds: [], assistIds: [] };
      if (coach || owner) {
        const liveOpts = liveCup ? { scorerIds: liveCup.scorerIds, assistIds: liveCup.assistIds, playedIds: liveCup.playedIds, ratings: liveCup.ratings, injuries: liveCup.injuries } : {};
        cupScorers = afterMatchSquad(club, mine, mine > theirs ? 'win' : mine === theirs ? 'draw' : 'loss', rng, { ...matchOpts, ...liveOpts, conceded: theirs, report: cupReport });
      }
      if (coach) playtimeFrom(club, cupReport);
      if (coach) trackHonours(ac, cupReport, mine, theirs, false);
      if (coach) ledgerMatch(ac, coach, club, { kind: cup.kind, name: cup.name, opponentId: res.opponentId, home: res.home, gf: mine, ga: theirs, pensWon: res.pens ? res.won : undefined, pensScore: liveCup?.pensScore, live: !!liveCup, report: cupReport, oppCoach: rivalOf(ac, res.opponentId).name });
      summary.matches.push({ competition: cup.name, opponentId: res.opponentId, home: res.home, myGoals: mine, oppGoals: theirs, pens: res.pens ? (res.won ? 'gagnés' : 'perdus') + (liveCup?.pensScore ? ` ${liveCup.pensScore}` : '') : undefined, scorers: cupScorers, live: !!liveCup });
      push({ text: res.text, tone: res.trophy || res.advanced || res.won ? 'good' : mine === theirs ? 'neutral' : 'bad' });
      for (const n of resolvePress(ac, res.opponentId, mine, theirs, res.pens && res.won)) push(n);
      for (const n of resolveDerby(ac, res.opponentId, mine, theirs, res.pens && res.won)) push(n);
      if (res.trophy) {
        ac.trophies.push(`${cup.name} ${ac.year}`);
        club.boardConfidence = clamp(club.boardConfidence + 15, 0, 100);
        club.fanMood = clamp(club.fanMood + 15, 0, 100);
      }
    });
    if (coach) coach.weekPlayed = [];
    // Le banc qui saute chez les adversaires.
    for (const n of rivalsWeekly(ac, rng)) push(n);
    if (ac.mode === 'owner') {
      for (const n of weeklyOwnerClub(career, ac, homeMatch ? attendance(club) : null, rng)) push(n);
      if (ac.week === Math.floor(ac.seasonWeeks / 2)) {
        refreshOwnerMarket(ac, rng);
        push({ text: 'Mercato d\'hiver ouvert : ta cellule de recrutement a ciblé de nouveaux joueurs.', tone: 'neutral' });
      }
      if (club.expansion) {
        club.expansion.weeksLeft--;
        if (club.expansion.weeksLeft <= 0) {
          club.stadiumCapacity += club.expansion.seats;
          push({ text: `Travaux terminés : le stade compte désormais ${club.stadiumCapacity.toLocaleString('fr-FR')} places.`, tone: 'good' });
          club.expansion = null;
        }
      }
      if (owner && !owner.event) {
        owner.event = maybeOwnerEvent(career, ac, rng);
        if (owner.event) push({ text: `Décision : ${owner.event.title}.`, tone: 'neutral' });
      }
    } else {
      // Salaire de l'entraîneur (et de sélectionneur)
      // Salaire net d'impôts (pays du club).
      const wage = coachWage(ac);
      const taxRate = getLeague(getClub(club.clubId).leagueId).taxRate;
      career.finances = addTransaction(career.finances, { season: ac.year, week: ac.week, label: 'Salaire d\'entraîneur (net)', amount: Math.round(wage.club * (1 - taxRate)), category: 'salaire' });
      if (wage.national > 0) career.finances = addTransaction(career.finances, { season: ac.year, week: ac.week, label: 'Salaire de sélectionneur (net)', amount: Math.round(wage.national * (1 - taxRate)), category: 'salaire' });
      if (coach) for (const n of weeklyTraining(career, ac, rng)) push(n);
      if (coach) {
        ensureAcademy(ac, rng);
        for (const n of weeklyAcademy(ac, rng)) push(n);
        for (const n of weeklyDressingRoom(career, rng)) push(n);
        for (const n of weeklyClubLife(ac, rng)) push(n);
        for (const n of weeklyScouting(ac, rng)) push(n);
        for (const n of weeklyHonours(ac)) push(n);
        const reminder = contractReminder(ac);
        if (reminder) push(reminder);
      }
      // Limogeage
      if (club.boardConfidence <= 8 && ac.week >= 8) {
        push({ text: `Le conseil d'administration de ${getClub(club.clubId).name} te limoge.`, tone: 'bad' });
        ac.history.push({ year: ac.year, label: `${getClub(club.clubId).name} — limogé`, detail: `${rankOf(league, club.clubId)}e après ${round} journées` });
        ac.unemployed = true;
        if (coach) {
          ledgerCloseSeason(ac, coach, { left: 'limogé' });
          coach.reputation = clamp(coach.reputation - 6, 0, 100);
          coach.event = null;
          closeSpell(ac);
        }
        ac.jobOffers = generateJobOffers(career, rng, 'down', club.clubId);
        push({ text: `${coachLabel(replaceRival(ac, club.clubId, rng))} te succède sur le banc de ${getClub(club.clubId).shortName}.`, tone: 'neutral' });
      } else if (coach && !coach.event) {
        coach.event = maybeCoachEvent(career, ac, rng);
        if (coach.event) push({ text: `Événement : ${coach.event.title}.`, tone: 'neutral' });
      }
    }
  } else if (ac.mode === 'coach' && ac.unemployed && ac.jobOffers.length === 0 && ac.week % 6 === 0) {
    ac.jobOffers = generateJobOffers(career, rng, 'down');
    if (ac.jobOffers.length > 0) push({ text: 'De nouvelles offres d\'emploi sont arrivées.', tone: 'good' });
  }

  // Vie privée (famille, train de vie, placements, événements)
  for (const n of weeklyAfterLife(career, rng)) push(n);

  ac.week++;
  // Les offres reçues à l'intersaison ne restent valables que pendant la préparation.
  if (!ac.unemployed && ac.week > 3 && ac.mode === 'coach') ac.jobOffers = [];
  if (ac.week > ac.seasonWeeks) {
    for (const n of endAfterSeason(career, rng)) notes.push(n);
    summary.seasonEnd = true;
  }
  if (ac.poachOffer && (ac.week > ac.poachOffer.until || ac.unemployed || summary.seasonEnd)) {
    const id = ac.poachOffer.clubId;
    ac.poachOffer = null;
    if (!summary.seasonEnd && !ac.unemployed) push({ text: `Sans réponse de ta part, ${getClub(id).name} titularise ${rivalOf(ac, id).name}.`, tone: 'neutral' });
  }
  if (ac.mode === 'coach' && ac.club && !ac.unemployed && !summary.seasonEnd) {
    // Mercato : ouverture d'hiver, offres pour tes joueurs, transferts adverses.
    if (ac.week === Math.floor(ac.seasonWeeks / 2)) {
      refreshMarket(ac, rng, marketSize(ac));
      push({ text: 'Mercato d\'hiver ouvert : ta cellule de recrutement a ciblé de nouveaux joueurs.', tone: 'neutral' });
    }
    for (const n of weeklyMercato(career, rng)) push(n);
  }
  if (ac.mode === 'coach' && ac.coach) {
    ac.coach.lastWeek = summary;
    drawCups(ac, rng);
  }
  return notes;
}

/** Fin de saison de l'après-carrière. */
export function endAfterSeason(career: Career, rng: Rng): Note[] {
  const ac = career.afterCareer;
  if (!ac) return [];
  const notes: Note[] = [];
  const push = (n: Note) => {
    notes.push(n);
    log(ac, n.text, n.tone);
  };
  for (const n of yearlyAfterLife(career, rng)) push(n);
  if (ac.mode === 'agent') {
    for (const text of endSeasonAgency(career, rng)) push({ text, tone: 'neutral' });
    const a = ac.agency;
    if (a) ac.history.push({ year: ac.year, label: `${a.name}`, detail: `${a.clients.length} clients · ${a.deals} transferts · ${a.earnings.toLocaleString('fr-FR')} € de commissions` });
  } else if (ac.club && ac.league && !ac.unemployed) {
    const club = ac.club;
    const league = ac.league;
    const rank = rankOf(league, club.clubId);
    const n = league.clubIds.length;
    const table = sortedTable(league);
    if (rank === 1) {
      ac.trophies.push(`${league.name} ${ac.year}`);
      push({ text: `CHAMPION : ${league.name} !`, tone: 'good' });
    }
    ac.history.push({ year: ac.year, label: `${getClub(club.clubId).name} — ${league.name}`, detail: `${rank}e/${n} (objectif top ${club.objectiveRank})${ac.cups.filter((c) => c.won).map((c) => ` · ${c.name}`).join('')}` });
    ac.seasonsManaged++;
    // Promotion / relégation
    let nextLeague = league.leagueId;
    const ladder = countryLeagues(league.countryCode);
    const idx = ladder.indexOf(league.leagueId);
    if (!league.youth) {
      if (rank <= 2 && idx > 0) {
        nextLeague = ladder[idx - 1] ?? nextLeague;
        push({ text: `Promotion en ${getLeague(nextLeague).name} !`, tone: 'good' });
      } else if (rank > n - 3 && idx >= 0 && idx < ladder.length - 1) {
        nextLeague = ladder[idx + 1] ?? nextLeague;
        push({ text: `Relégation en ${getLeague(nextLeague).name}.`, tone: 'bad' });
      }
    }
    const europe: 'ucl' | 'uel' | null = !league.youth && league.tier === 1 && !getLeague(league.leagueId).exotic && nextLeague === league.leagueId ? (rank <= 4 ? 'ucl' : rank <= 6 ? 'uel' : null) : null;
    for (const n2 of rivalsEndSeason(ac, rng)) push(n2);
    // Dérive des forces des autres clubs
    for (const row of table) {
      if (row.clubId === club.clubId) continue;
      const base = baseStrength(row.clubId, league.youth);
      const cur = league.strengths[row.clubId] ?? base;
      league.strengths[row.clubId] = Math.round(cur + (base - cur) * 0.4 + rng.int(-2, 2));
    }
    if (ac.mode === 'coach') {
      const trophiesWon = (rank === 1 ? 1 : 0) + ac.cups.filter((c) => c.won).length;
      const coach1 = ac.coach;
      if (coach1) {
        const met = coach1.objectives.filter((o) => objectiveProgress(ac, o).done).length;
        const won = ac.trophies.filter((t) => t.endsWith(` ${ac.year}`));
        ledgerCloseSeason(ac, coach1, { objectives: [met, coach1.objectives.length], trophies: won });
      }
      const ss = coach1 ? { ...coach1.seasonStats } : null;
      const repBefore = coach1?.reputation ?? 0;
      const myRow = table.find((r) => r.clubId === club.clubId);
      const wonNow = ac.trophies.filter((t) => t.endsWith(` ${ac.year}`));
      const seasonEnd = endSeasonCoach(career, rank, trophiesWon, rng);
      const lastRec = coach1?.ledger?.seasons[coach1.ledger.seasons.length - 1];
      if (coach1 && lastRec && lastRec.year === ac.year) lastRec.rep = coach1.reputation;
      for (const n2 of seasonEnd.notes) push(n2);
      const coach2 = ac.coach;
      const ageOpts = {
        renewChance: 0.4 + (coach2?.skills.management ?? 0) * 0.06,
        intakeBonus: staffLevel(ac, 'youth') * 2 + (coach2?.philosophy === 'youth' ? 3 : 0),
        extraIntake: staffLevel(ac, 'youth') >= 2 || coach2?.philosophy === 'youth' ? 1 : 0,
        noIntake: !!ac.academy && ac.academy.clubId === club.clubId,
      };
      for (const n2 of endSeasonHonours(ac)) push(n2);
      for (const n2 of endSeasonAcademy(ac, rng)) push(n2);
      if (ac.mode === 'coach') endSeasonDressingRoom(club);
      for (const n2 of endSeasonMercato(ac, rng, rank)) push(n2);
      const namesBefore = club.squad.filter((p) => !p.loanFrom).map((p) => p.name);
      for (const text of ageSquad(club, league.youth, rng, ageOpts)) push({ text, tone: 'neutral' });
      if (coach2 && ss) {
        const after = new Set(club.squad.map((p) => p.name));
        coach2.review = buildReview(ac, {
          league: league.name,
          rank,
          teams: n,
          objectiveRank: club.objectiveRank,
          points: myRow?.points ?? 0,
          w: ss.wins,
          d: ss.draws,
          l: ss.losses,
          gf: ss.goalsFor,
          ga: ss.goalsAgainst,
          trophies: wonNow,
          departures: namesBefore.filter((x) => !after.has(x)),
          repDelta: coach2.reputation - repBefore,
        });
      }
      club.budget += Math.round(getClub(club.clubId).budget * (league.youth ? 0.01 : 0.08) * (rank <= club.objectiveRank ? 1.3 : 0.8));
      if (ac.studying) {
        const next = nextDiploma(career.diplomas.level);
        if (next) {
          career.finances = addTransaction(career.finances, { season: ac.year, week: ac.week, label: `Formation continue — ${next.name}`, amount: -UEFA_SEASON_COST, category: 'divers' });
          career.diplomas = { level: next.level, progress: 0 };
          push({ text: `Formation continue validée : ${next.name} (${next.access}).`, tone: 'good' });
        }
        ac.studying = false;
      }
      // Bilan du conseil et offres
      const over = club.objectiveRank - rank;
      if ((over < -4 && rank > n - 3) || seasonEnd.contractOver) {
        if (!seasonEnd.contractOver) {
          push({ text: `Objectif manqué de loin : ${getClub(club.clubId).name} se sépare de toi.`, tone: 'bad' });
          if (coach2) ensureLedger(ac, coach2).sacked++;
        }
        ac.unemployed = true;
        closeSpell(ac);
        ac.jobOffers = generateJobOffers(career, rng, seasonEnd.contractOver ? 'same' : 'down', club.clubId);
      } else if (over >= 2 || rank <= 3 || league.youth) {
        ac.jobOffers = generateJobOffers(career, rng, 'up', club.clubId).filter((o) => !o.youth);
        if (ac.jobOffers.length > 0) push({ text: `Tes résultats attirent l'attention : ${ac.jobOffers.length} club(s) te veulent.`, tone: 'good' });
      } else ac.jobOffers = [];
    } else {
      // Président : bilan financier et sportif, puis l'effectif vieillit (centre de formation).
      const trophiesWon = (rank === 1 ? 1 : 0) + ac.cups.filter((c) => c.won).length;
      const promoted = nextLeague !== league.leagueId && ladder.indexOf(nextLeague) < idx;
      const relegated = nextLeague !== league.leagueId && ladder.indexOf(nextLeague) > idx;
      for (const n2 of endSeasonOwner(career, rank, trophiesWon, promoted, relegated, rng)) push(n2);
      for (const text of ageSquad(club, false, rng, ownerAgeOptions(ac))) push({ text, tone: 'neutral' });
      club.fanMood = clamp(club.fanMood + (club.objectiveRank - rank) * 2, 5, 100);
    }
    ac.year++;
    ac.week = 1;
    if (!ac.unemployed) startManagedSeason(career, ac, nextLeague, league.youth, europe, rng);
    return notes;
  }
  ac.year++;
  ac.week = 1;
  return notes;
}

/** Quitte le poste actuel (entraîneur) pour accepter une offre en cours de saison ou à l'intersaison. */
export function acceptNewJob(career: Career, offerIndex: number, rng: Rng): string {
  const ac = career.afterCareer;
  if (!ac) return '';
  const offer = ac.jobOffers[offerIndex];
  if (!offer) return '';
  if (ac.club && ac.league && !ac.unemployed && ac.week > 3) {
    if (ac.coach) ledgerCloseSeason(ac, ac.coach, { left: 'départ' });
    ac.history.push({ year: ac.year, label: `${getClub(ac.club.clubId).name} — départ`, detail: `${rankOf(ac.league, ac.club.clubId)}e au moment du départ` });
  }
  return takeCoachJob(career, offerIndex, rng);
}

/** Revend le club (président) : valeur actuelle + trésorerie. */
export function sellClub(career: Career): string {
  return sellOwnedClub(career);
}

/** Abandonne le mode en cours pour en choisir un autre. */
export function leaveMode(career: Career): string {
  const ac = career.afterCareer;
  if (!ac) return '';
  if (ac.mode === 'owner' && ac.club) return 'Revends d\'abord ton club.';
  if (ac.mode === 'agent' && ac.agency) ac.history.push({ year: ac.year, label: `${ac.agency.name} — fermeture`, detail: `${ac.agency.deals} transferts, ${ac.agency.earnings.toLocaleString('fr-FR')} € de commissions` });
  if (ac.mode === 'coach') closeSpell(ac);
  if (ac.coach) {
    ac.coach.event = null;
    ac.coach.live = null;
    ac.coach.weekPlayed = [];
  }
  if (ac.mode === 'coach' && ac.coach && ac.club && ac.league && !ac.unemployed && ac.week > 1) ledgerCloseSeason(ac, ac.coach, { left: 'démission' });
  if (ac.mode === 'coach' && ac.club && ac.league && !ac.unemployed) ac.history.push({ year: ac.year, label: `${getClub(ac.club.clubId).name} — démission`, detail: `${rankOf(ac.league, ac.club.clubId)}e au moment du départ` });
  career.afterCareer = { ...ac, active: false, club: null, league: null, cups: [], agency: null, lastMatch: null, jobOffers: [], unemployed: false };
  return 'Tu tournes la page : choisis une nouvelle aventure.';
}

export function diplomaName(level: DiplomaLevel): string {
  return getDiploma(level).name;
}

/** Un club plus huppé du championnat te débauche en cours de saison : tu changes de banc, le championnat continue. */
export function acceptPoachOffer(career: Career, rng: Rng): string {
  const ac = career.afterCareer;
  const offer = ac?.poachOffer;
  const old = ac?.club;
  const league = ac?.league;
  const coach = ac?.coach;
  if (!ac || !offer || !old || !league || !coach || ac.unemployed) return '';
  ac.poachOffer = null;
  if (ac.week > offer.until) return 'L\'offre a expiré.';
  const round = ac.week - 2;
  ledgerCloseSeason(ac, coach, { left: 'débauché' });
  ac.history.push({ year: ac.year, label: `${getClub(old.clubId).name} — départ`, detail: `${rankOf(league, old.clubId)}e, débauché par ${getClub(offer.clubId).name} après ${Math.max(0, round)} journées` });
  // Ton ancien club engage un nouvel entraîneur ; l'intérimaire du nouveau s'en va.
  const successor = replaceRival(ac, old.clubId, rng);
  if (ac.rivals) delete ac.rivals[offer.clubId];
  const strength = league.strengths[offer.clubId] ?? baseStrength(offer.clubId, false);
  const club = emptyClub(offer.clubId, strength);
  club.squad = generateSquad(offer.clubId, strength, false, rng);
  club.strength = squadStrength(club);
  club.budget = Math.round(getClub(offer.clubId).budget * 0.08);
  club.boardConfidence = 62;
  autoSelect(club.squad, club.formation);
  league.strengths[offer.clubId] = club.strength;
  // Objectif revu : finir au moins à la place attendue d'un club de ce rang.
  const expectedRank = league.clubIds.filter((id) => id !== offer.clubId && (league.strengths[id] ?? 60) > club.strength).length + 1;
  club.objectiveRank = Math.min(league.clubIds.length, expectedRank + 1);
  ac.club = club;
  // Les coupes d'Europe ne suivent pas l'entraîneur.
  ac.cups = ac.cups.filter((c) => c.kind !== 'europe');
  openSpell(career, offer.clubId, false, rng.int(2, 4));
  coach.reputation = clamp(coach.reputation + 2, 0, 100);
  const L = ensureLedger(ac, coach);
  L.trail = { year: ac.year, ranks: [], pts: [] };
  resetMercato(ac);
  setupObjectives(ac, rng);
  const text = `Tu quittes ${getClub(old.clubId).name} pour ${getClub(offer.clubId).name} ! ${coachLabel(successor)} te succède sur ton ancien banc.`;
  log(ac, text, 'good');
  return text;
}

export function declinePoachOffer(career: Career): string {
  const ac = career.afterCareer;
  const offer = ac?.poachOffer;
  if (!ac || !offer || !ac.coach || !ac.club) return '';
  ac.poachOffer = null;
  ac.club.boardConfidence = clamp(ac.club.boardConfidence + 8, 0, 100);
  ac.club.fanMood = clamp(ac.club.fanMood + 6, 0, 100);
  ac.coach.cohesion = clamp(ac.coach.cohesion + 4, 0, 100);
  const text = `Tu refuses ${getClub(offer.clubId).name} : ta fidélité ravit le président et les supporters.`;
  log(ac, text, 'good');
  return text;
}

/** Temps de jeu des joueurs après un match (titulaires du jour vs entrés en jeu). */
function playtimeFrom(club: MgmtClub, report: MatchReport): void {
  const xi = new Set(fieldedXI(club).map((p) => p.id));
  const played = new Set<string>();
  const subs = new Set<string>();
  for (const r of report.played) (xi.has(r.id) ? played : subs).add(r.id);
  if (played.size === 0 && subs.size === 0) return;
  recordPlaytime(club, played, subs);
}
