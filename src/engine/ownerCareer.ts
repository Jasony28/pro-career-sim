import type {
  AfterCareerState,
  Career,
  CoachEvent,
  CoachPhilosophy,
  LedgerKey,
  MgmtClub,
  MgmtPlayer,
  OwnerAmbition,
  OwnerCoach,
  OwnerFacility,
  OwnerObjective,
  OwnerProfile,
  OwnerSkill,
  OwnerSponsorOffer,
  SponsorSlot,
} from '../store/types';
import { CLUBS, getClub } from '../data/clubs';
import { getLeague } from '../data/leagues';
import { getPhilosophy } from '../data/coach';
import { AMBITIONS, FACILITIES, FACILITY_MAX, LEDGER_COSTS, LEDGER_INCOME, LOANS, OWNER_SKILL_MAX, OWNER_SKILLS, SPONSOR_BRANDS, SPONSOR_SLOTS } from '../data/owner';
import { addTransaction } from './finance';
import type { MatchSetup } from './management';
import { assignXI, autoSelect, generateMarket, generateSquad, lineupStrength, playerValue, playerWage, rankOf, squadStrength } from './management';
import { getPositionInfo } from './progression';
import { clamp, Rng } from './random';
import { generatePersonName } from './squad';

// ============================================================================
// Président 2.0 : un vrai club à diriger. Effectif, entraîneur, infrastructures,
// sponsors, finances détaillées, fair-play financier, événements, compétences.
// ============================================================================

type Note = { text: string; tone: 'good' | 'bad' | 'neutral' };

const money = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} €`;

export function emptyLedger(): Record<LedgerKey, number> {
  return { tv: 0, gate: 0, sponsors: 0, merch: 0, prizes: 0, sales: 0, wages: 0, coach: 0, facilities: 0, purchases: 0, loan: 0, other: 0 };
}

function emptyStats() {
  return { matches: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0 };
}

function leagueOf(ac: AfterCareerState) {
  return getLeague(ac.league?.leagueId ?? getClub(ac.club?.clubId ?? 'psg').leagueId);
}

/** Richesse « effective » de la ligue (jamais nulle pour les petits championnats). */
function wealthOf(ac: AfterCareerState): number {
  return 0.15 + leagueOf(ac).wealth;
}

// ---------------------------------------------------------------------------
// Profil
// ---------------------------------------------------------------------------

function freshOwner(career: Career): OwnerProfile {
  const rep = clamp(Math.round(15 + career.trophies.length * 1.5 + (career.afterCareer?.seasonsManaged ?? 0) * 2), 10, 55);
  return {
    reputation: rep,
    popularity: 60,
    skills: { negotiation: 0, marketing: 0, vision: 0, charisma: 0 },
    skillPoints: 1,
    facilities: { training: 2, academy: 2, medical: 1, scouting: 1, commercial: 1 },
    building: null,
    sponsors: [],
    sponsorOffers: [],
    coach: null,
    coachCandidates: [],
    ambition: 'top_half',
    ledger: emptyLedger(),
    lastLedger: null,
    injected: 0,
    ffpWarnings: 0,
    transferBan: 0,
    loan: null,
    objectives: [],
    event: null,
    share: 100,
    listed: [],
    stats: emptyStats(),
    seasonStats: emptyStats(),
    lastResults: [],
    awards: [],
    report: [],
    valueHistory: [],
    seasonsOwned: 0,
    homeGames: 0,
    fillSum: 0,
  };
}

/** Profil de président (créé à la volée : compatible avec les anciennes sauvegardes). */
export function ensureOwner(career: Career, rng?: Rng): OwnerProfile | null {
  const ac = career.afterCareer;
  if (!ac || ac.mode !== 'owner') return null;
  if (!ac.owner) {
    ac.owner = freshOwner(career);
    // Ancienne sauvegarde : le club racheté reçoit un vrai effectif.
    if (ac.club) setupClubForOwner(ac, rng ?? new Rng(career.rngState ^ 0x5eed));
  }
  const o = ac.owner;
  o.listed ??= [];
  o.awards ??= [];
  o.valueHistory ??= [];
  return o;
}

/** Prépare un club fraîchement racheté (ou d'une ancienne sauvegarde). */
export function setupClubForOwner(ac: AfterCareerState, rng: Rng): void {
  const club = ac.club;
  const o = ac.owner;
  if (!club || !o) return;
  if (club.squad.length < 16) {
    club.squad = generateSquad(club.clubId, club.strength, false, rng);
    club.strength = squadStrength(club);
  }
  for (const p of club.squad) p.fitness ??= 100;
  const f = getClub(club.clubId).facilities;
  o.facilities = { training: f, academy: f, medical: Math.max(1, f - 1), scouting: Math.max(1, f - 1), commercial: Math.max(1, f - 1) };
  o.building = null;
  o.share = 100;
  o.listed = [];
  o.loan = null;
  o.ffpWarnings = 0;
  o.transferBan = 0;
  o.event = null;
  o.lastResults = [];
  o.seasonStats = emptyStats();
  o.ledger = emptyLedger();
  o.lastLedger = null;
  o.injected = 0;
  o.valueHistory = [];
  o.seasonsOwned = 0;
  o.homeGames = 0;
  o.fillSum = 0;
  // Sponsors en place au rachat
  o.sponsors = (Object.keys(SPONSOR_SLOTS) as SponsorSlot[]).map((slot) => {
    const offer = sponsorOffer(ac, slot, rng, 0.9);
    return { slot, brand: offer.brand, weekly: offer.weekly, years: rng.int(1, 2), bonus: offer.bonus };
  });
  o.sponsorOffers = [];
  // L'entraîneur en place
  o.coachCandidates = generateCoaches(ac, rng);
  const incumbent = generateCoach(ac, rng, -4);
  incumbent.contractYears = rng.int(1, 2);
  o.coach = incumbent;
  applyCoachFormation(club, incumbent.philosophy);
  club.hiredCoach = null;
  club.coachCandidates = [];
  club.ticketPrice = fairTicketPrice(club);
}

// ---------------------------------------------------------------------------
// Entraîneur salarié
// ---------------------------------------------------------------------------

const PHILOS: CoachPhilosophy[] = ['possession', 'counter', 'gegenpress', 'lowblock', 'youth'];

function coachWageFor(rating: number, ac: AfterCareerState): number {
  return Math.round((1_500 * Math.pow(1.1, rating - 50) * (0.6 + wealthOf(ac) * 0.5)) / 100) * 100;
}

function generateCoach(ac: AfterCareerState, rng: Rng, offset: number): OwnerCoach {
  const club = ac.club;
  const nation = getLeague(getClub(club?.clubId ?? 'psg').leagueId).countryCode;
  const n = generatePersonName(rng.chance(0.7) ? nation : rng.pick(['ESP', 'ITA', 'GER', 'POR', 'ARG', 'NED', 'FRA']), rng);
  const rep = ac.owner?.reputation ?? 30;
  const rating = clamp(Math.round((club?.strength ?? 60) + offset + rng.int(-3, 3) + (rep - 30) / 10), 40, 95);
  return {
    name: `${n.firstName} ${n.lastName}`,
    age: rng.int(36, 64),
    rating,
    weeklyWage: coachWageFor(rating, ac),
    philosophy: rng.pick(PHILOS),
    contractYears: rng.int(2, 3),
    relation: 55,
    development: rng.int(0, 5),
    seasons: 0,
  };
}

function generateCoaches(ac: AfterCareerState, rng: Rng): OwnerCoach[] {
  return [-6, 0, 5, 10].map((off) => generateCoach(ac, rng, off));
}

function applyCoachFormation(club: MgmtClub, philosophy: CoachPhilosophy): void {
  club.formation = philosophy === 'possession' || philosophy === 'gegenpress' ? '4-3-3' : philosophy === 'counter' ? '4-2-3-1' : philosophy === 'lowblock' ? '5-4-1' : '4-4-2';
  club.mentality = philosophy === 'lowblock' ? 'defensive' : philosophy === 'gegenpress' ? 'attacking' : 'balanced';
  club.pressing = philosophy === 'gegenpress';
  autoSelect(club.squad, club.formation);
}

/** Indemnité de licenciement : la moitié du contrat restant. */
export function firingCost(o: OwnerProfile): number {
  const c = o.coach;
  if (!c) return 0;
  return Math.round(c.weeklyWage * 30 * c.contractYears * 0.5);
}

export function hireOwnerCoach(career: Career, index: number): string {
  const ac = career.afterCareer;
  const o = ac?.owner;
  const club = ac?.club;
  const cand = o?.coachCandidates[index];
  if (!ac || !o || !club || !cand) return '';
  const fee = firingCost(o);
  if (club.balance - fee < -20_000_000) return 'Trésorerie insuffisante pour payer l\'indemnité de départ.';
  const old = o.coach;
  if (fee > 0) addLedger(ac, 'coach', -fee);
  o.coach = { ...cand, relation: clamp(55 + o.skills.charisma * 3, 0, 100), seasons: 0 };
  o.coachCandidates.splice(index, 1);
  applyCoachFormation(club, cand.philosophy);
  for (const p of club.squad) p.morale = clamp(p.morale + 3, 10, 100);
  return `${cand.name} (note ${cand.rating}, ${getPhilosophy(cand.philosophy)?.label}) est le nouvel entraîneur${old ? ` à la place de ${old.name}${fee > 0 ? ` (indemnité ${money(fee)})` : ''}` : ''}.`;
}

export function extendCoach(career: Career): string {
  const ac = career.afterCareer;
  const o = ac?.owner;
  const c = o?.coach;
  if (!ac || !o || !c) return '';
  if (c.contractYears >= 3) return `${c.name} est déjà sous contrat pour ${c.contractYears} saisons.`;
  if (c.relation < 40) return `${c.name} ne veut pas prolonger : votre relation est trop tendue.`;
  c.contractYears += 2;
  c.weeklyWage = Math.round((c.weeklyWage * 1.15) / 100) * 100;
  c.relation = clamp(c.relation + 6, 0, 100);
  return `${c.name} prolonge de 2 saisons (${money(c.weeklyWage)}/sem.).`;
}

export function setAmbition(career: Career, a: OwnerAmbition): string {
  const ac = career.afterCareer;
  const o = ac?.owner;
  const league = ac?.league;
  const club = ac?.club;
  if (!ac || !o || !league || !club) return '';
  if (ac.week > 3) return 'L\'ambition se fixe pendant la préparation (3 premières semaines).';
  const target = AMBITIONS[a].rankOf(league.clubIds.length);
  const realistic = club.objectiveRank;
  o.ambition = a;
  if (o.coach) {
    // Une ambition irréaliste braque l'entraîneur ; une ambition prudente le rassure.
    const gap = realistic - target;
    o.coach.relation = clamp(o.coach.relation + (gap > 4 ? -8 : gap > 1 ? -3 : gap < -4 ? 4 : 1), 0, 100);
  }
  o.popularity = clamp(o.popularity + (a === 'title' ? 4 : a === 'europe' ? 2 : a === 'survival' ? -3 : 0), 0, 100);
  return `Ambition annoncée : ${AMBITIONS[a].label.toLowerCase()} (top ${target}).`;
}

export function ambitionRank(ac: AfterCareerState): number {
  const n = ac.league?.clubIds.length ?? 18;
  return AMBITIONS[ac.owner?.ambition ?? 'top_half'].rankOf(n);
}

// ---------------------------------------------------------------------------
// Infrastructures
// ---------------------------------------------------------------------------

export function facilityCost(ac: AfterCareerState, f: OwnerFacility): number {
  const o = ac.owner;
  const next = (o?.facilities[f] ?? 0) + 1;
  const base = 1_500_000 * Math.pow(next, 1.6) * wealthOf(ac) * (1 - (o?.skills.vision ?? 0) * 0.08);
  return Math.round(base / 50_000) * 50_000;
}

export function facilityWeeks(ac: AfterCareerState, f: OwnerFacility): number {
  const o = ac.owner;
  const next = (o?.facilities[f] ?? 0) + 1;
  return Math.max(3, Math.round((5 + next * 3) * (1 - (o?.skills.vision ?? 0) * 0.08)));
}

/** Entretien hebdomadaire des infrastructures. */
export function facilitiesUpkeep(ac: AfterCareerState): number {
  const o = ac.owner;
  if (!o) return 0;
  const levels = Object.values(o.facilities).reduce((s, l) => s + l, 0);
  return Math.round(levels * 2_500 * wealthOf(ac));
}

export function upgradeFacility(career: Career, f: OwnerFacility): string {
  const ac = career.afterCareer;
  const o = ac?.owner;
  const club = ac?.club;
  if (!ac || !o || !club) return '';
  if (o.building) return `Un chantier est déjà en cours (${FACILITIES[o.building.facility].label}).`;
  if (o.facilities[f] >= FACILITY_MAX) return 'Niveau maximal atteint.';
  const cost = facilityCost(ac, f);
  if (club.balance < cost) return 'Trésorerie du club insuffisante.';
  addLedger(ac, 'facilities', -cost);
  o.building = { facility: f, weeksLeft: facilityWeeks(ac, f) };
  return `Chantier lancé : ${FACILITIES[f].label} niveau ${o.facilities[f] + 1} (${o.building.weeksLeft} semaines, ${money(cost)}).`;
}

// ---------------------------------------------------------------------------
// Sponsors
// ---------------------------------------------------------------------------

function sponsorOffer(ac: AfterCareerState, slot: SponsorSlot, rng: Rng, mult = 1): OwnerSponsorOffer {
  const club = ac.club;
  const o = ac.owner;
  const prestige = getClub(club?.clubId ?? 'psg').prestige;
  const pool = prestige * 600 * (0.5 + leagueOf(ac).wealth / 2);
  const factor =
    (1 + (o?.facilities.commercial ?? 1) * 0.08) *
    (1 + (o?.skills.marketing ?? 0) * 0.06) *
    (0.8 + (club?.fanMood ?? 60) / 250) *
    (1 + (o?.reputation ?? 30) / 400) *
    (1 + Math.min(10, ac.trophies.length) * 0.015);
  const def = SPONSOR_SLOTS[slot];
  const years = rng.int(def.years[0], def.years[1]);
  // Contrat long = montant annuel un peu plus bas, mais sécurisé.
  const weekly = Math.round((pool * def.share * factor * mult * rng.float(0.85, 1.15) * (1.08 - years * 0.025)) / 100) * 100;
  return { id: rng.id('spo'), slot, brand: rng.pick(SPONSOR_BRANDS[slot]), weekly, years, bonus: Math.round((weekly * rng.float(2, 6)) / 1000) * 1000 };
}

export function refreshSponsorOffers(ac: AfterCareerState, rng: Rng): void {
  const o = ac.owner;
  if (!o) return;
  o.sponsorOffers = [];
  for (const slot of Object.keys(SPONSOR_SLOTS) as SponsorSlot[]) {
    const cur = o.sponsors.find((s) => s.slot === slot);
    if (cur && cur.years > 0) continue;
    for (let i = 0; i < 3; i++) o.sponsorOffers.push(sponsorOffer(ac, slot, rng));
  }
}

export function signSponsor(career: Career, offerId: string): string {
  const ac = career.afterCareer;
  const o = ac?.owner;
  const offer = o?.sponsorOffers.find((x) => x.id === offerId);
  if (!ac || !o || !offer) return '';
  o.sponsors = o.sponsors.filter((s) => s.slot !== offer.slot);
  const { id: _id, ...deal } = offer;
  o.sponsors.push(deal);
  o.sponsorOffers = o.sponsorOffers.filter((x) => x.slot !== offer.slot);
  return `${SPONSOR_SLOTS[offer.slot].label} : ${offer.brand} signe pour ${offer.years} ans (${money(offer.weekly)}/sem.).`;
}

// ---------------------------------------------------------------------------
// Finances
// ---------------------------------------------------------------------------

export function addLedger(ac: AfterCareerState, key: LedgerKey, amount: number): void {
  const o = ac.owner;
  const club = ac.club;
  if (!club) return;
  club.balance += Math.round(amount);
  if (o) o.ledger[key] += Math.round(amount);
}

export function ledgerNet(l: Record<LedgerKey, number>): number {
  return [...LEDGER_INCOME, ...LEDGER_COSTS].reduce((s, k) => s + l[k], 0);
}

export function fairTicketPrice(club: MgmtClub): number {
  const p = getClub(club.clubId).prestige;
  return p >= 80 ? 45 : p >= 65 ? 30 : p >= 45 ? 20 : 15;
}

export function wageBill(ac: AfterCareerState): number {
  const club = ac.club;
  if (!club) return 0;
  return Math.round(club.squad.reduce((s, p) => s + p.weeklyWage, 0) * leagueOf(ac).wageFactor);
}

export interface OwnerWeekly {
  tv: number;
  sponsors: number;
  merch: number;
  wages: number;
  coach: number;
  facilities: number;
  loan: number;
}

/** Recettes et charges récurrentes d'une semaine (hors billetterie). */
export function ownerWeeklyBudget(ac: AfterCareerState): OwnerWeekly {
  const o = ac.owner;
  const club = ac.club;
  const l = leagueOf(ac);
  if (!o || !club) return { tv: 0, sponsors: 0, merch: 0, wages: 0, coach: 0, facilities: 0, loan: 0 };
  const europe = ac.cups.some((c) => c.kind === 'europe' && (c.alive || c.won));
  const tv = Math.round((l.tier === 1 ? 160_000 : l.tier === 2 ? 35_000 : 9_000) * l.wealth * (europe ? 1.25 : 1));
  const sponsors = o.sponsors.filter((s) => s.years > 0).reduce((s, x) => s + x.weekly, 0);
  const prestige = getClub(club.clubId).prestige;
  const merch = Math.round(prestige * 160 * (0.3 + l.wealth) * (0.4 + club.fanMood / 100) * (1 + o.facilities.commercial * 0.1) * (1 + o.skills.marketing * 0.06) * (1 + o.reputation / 300));
  return { tv, sponsors, merch, wages: wageBill(ac), coach: o.coach?.weeklyWage ?? 0, facilities: facilitiesUpkeep(ac), loan: o.loan?.weeklyRepayment ?? 0 };
}

/** Recette d'un match à domicile (affluence × prix + hospitalités). */
export function gateReceipts(club: MgmtClub, o: OwnerProfile, attendance: number): number {
  return Math.round(attendance * club.ticketPrice * (1 + o.facilities.commercial * 0.05));
}

export function takeLoan(career: Career, index: number): string {
  const ac = career.afterCareer;
  const o = ac?.owner;
  const club = ac?.club;
  const def = LOANS[index];
  if (!ac || !o || !club || !def) return '';
  if (o.loan) return 'Un emprunt est déjà en cours.';
  const principal = Math.round((clubValuation(ac) * def.share) / 100_000) * 100_000;
  if (principal <= 0) return '';
  club.balance += principal;
  o.loan = { principal, weeklyRepayment: Math.round((principal * (1 + def.rate)) / def.weeks), weeksLeft: def.weeks };
  return `${def.label} accordé : ${money(principal)} (remboursement ${money(o.loan.weeklyRepayment)}/sem. pendant ${def.weeks} semaines).`;
}

export function repayLoan(career: Career): string {
  const ac = career.afterCareer;
  const o = ac?.owner;
  const club = ac?.club;
  if (!ac || !o || !club || !o.loan) return '';
  const rest = o.loan.weeklyRepayment * o.loan.weeksLeft;
  if (club.balance < rest) return 'Trésorerie insuffisante pour solder l\'emprunt.';
  addLedger(ac, 'loan', -rest);
  o.loan = null;
  return `Emprunt soldé (${money(rest)}).`;
}

/** Valeur du club (100 % des parts). */
export function clubValuation(ac: AfterCareerState): number {
  const club = ac.club;
  const o = ac.owner;
  if (!club) return 0;
  const fac = o ? Object.values(o.facilities).reduce((s, l) => s + l, 0) / 5 : 2;
  const base = 400_000 * Math.pow(1.22, club.strength - 50) * (0.7 + club.fanMood / 200) * (1 + fac * 0.05) * (1 + Math.min(1, club.stadiumCapacity / 80_000) * 0.25) * (1 + (o?.reputation ?? 30) / 500);
  const debt = o?.loan ? o.loan.weeklyRepayment * o.loan.weeksLeft : 0;
  return Math.max(0, Math.round((base + club.balance - debt) / 100_000) * 100_000);
}

// ---------------------------------------------------------------------------
// Effectif & mercato
// ---------------------------------------------------------------------------

export function transferWindowOpen(ac: AfterCareerState): boolean {
  const mid = Math.floor(ac.seasonWeeks / 2);
  return ac.week <= 4 || (ac.week >= mid && ac.week <= mid + 2);
}

export function ownerMarketSize(ac: AfterCareerState): number {
  return 8 + (ac.owner?.facilities.scouting ?? 1) * 3;
}

export function refreshOwnerMarket(ac: AfterCareerState, rng: Rng): void {
  const club = ac.club;
  const o = ac.owner;
  if (!club || !o) return;
  const bonus = Math.floor(o.facilities.scouting / 2);
  club.market = generateMarket(club, false, rng, ownerMarketSize(ac)).map((p) => {
    const gen = p.gen - 2 + bonus;
    return { ...p, gen, potential: Math.max(p.potential + bonus, gen), weeklyWage: playerWage(gen), fee: playerValue(gen, p.age) };
  });
}

/** Le poste que l'entraîneur réclame : la ligne la plus faible du onze. */
export function coachWish(club: MgmtClub): 'GK' | 'DEF' | 'MIL' | 'ATT' {
  const xi = assignXI(club.squad, club.formation, false);
  const sums: Record<string, { s: number; n: number }> = {};
  for (const x of xi) {
    const g = getPositionInfo(x.slot).group;
    sums[g] ??= { s: 0, n: 0 };
    sums[g].s += x.rating;
    sums[g].n++;
  }
  let worst: 'GK' | 'DEF' | 'MIL' | 'ATT' = 'MIL';
  let min = Infinity;
  for (const [g, v] of Object.entries(sums)) {
    const avg = v.s / v.n;
    if (avg < min) {
      min = avg;
      worst = g as typeof worst;
    }
  }
  return worst;
}

export const GROUP_LABEL: Record<'GK' | 'DEF' | 'MIL' | 'ATT', string> = { GK: 'un gardien', DEF: 'un défenseur', MIL: 'un milieu', ATT: 'un attaquant' };

export function ownerPrice(ac: AfterCareerState, fee: number, factor: number): number {
  const neg = ac.owner?.skills.negotiation ?? 0;
  return Math.round((fee * factor * (1 - neg * 0.04)) / 1000) * 1000;
}

export function ownerBid(career: Career, playerId: string, factor: number, rng: Rng): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const o = ac?.owner;
  if (!ac || !club || !o) return '';
  if (o.transferBan > 0) return 'Interdiction de recrutement (fair-play financier).';
  if (!transferWindowOpen(ac)) return 'Le mercato est fermé.';
  const idx = club.market.findIndex((p) => p.id === playerId);
  const target = club.market[idx];
  if (!target) return 'Joueur introuvable.';
  if (club.squad.length >= 32) return 'Effectif complet (32 joueurs maximum).';
  const price = ownerPrice(ac, target.fee, factor);
  if (price > club.balance) return 'Trésorerie insuffisante.';
  const accept = factor >= 1 ? 1 : clamp(0.2 + (factor - 0.7) * 2.2 + o.skills.negotiation * 0.06 + o.facilities.scouting * 0.03 + o.reputation / 400, 0.05, 0.95);
  if (!rng.chance(accept)) {
    target.fee = Math.round((target.fee * 1.05) / 1000) * 1000;
    return `Offre de ${money(price)} refusée : le club vendeur relève ses exigences.`;
  }
  addLedger(ac, 'purchases', -price);
  club.market.splice(idx, 1);
  const { fee: _fee, ...player } = target;
  club.squad.push({ ...player, contractYears: Math.max(3, player.contractYears), morale: 75, starter: false, fitness: 100 });
  autoSelect(club.squad, club.formation);
  const notes: string[] = [`${player.name} signe pour ${money(price)} !`];
  if (player.gen >= club.strength + 2) {
    o.popularity = clamp(o.popularity + 4, 0, 100);
    club.fanMood = clamp(club.fanMood + 3, 0, 100);
    notes.push('Les supporters s\'enflamment.');
  }
  if (o.coach && getPositionInfo(player.position).group === coachWish(club)) {
    o.coach.relation = clamp(o.coach.relation + 5, 0, 100);
    notes.push(`${o.coach.name.split(' ').slice(-1)[0]} apprécie le renfort.`);
  }
  club.strength = squadStrength(club);
  if (ac.league) ac.league.strengths[club.clubId] = club.strength;
  return notes.join(' ');
}

function isKeyPlayer(club: MgmtClub, p: MgmtPlayer): boolean {
  return [...club.squad].sort((a, b) => b.gen - a.gen).slice(0, 4).some((x) => x.id === p.id);
}

function removePlayer(ac: AfterCareerState, p: MgmtPlayer, fee: number): string[] {
  const club = ac.club;
  const o = ac.owner;
  if (!club || !o) return [];
  const notes: string[] = [];
  const key = isKeyPlayer(club, p);
  club.squad = club.squad.filter((x) => x.id !== p.id);
  o.listed = o.listed.filter((id) => id !== p.id);
  addLedger(ac, 'sales', fee);
  if (key) {
    o.popularity = clamp(o.popularity - 6, 0, 100);
    club.fanMood = clamp(club.fanMood - 4, 0, 100);
    if (o.coach) o.coach.relation = clamp(o.coach.relation - 6, 0, 100);
    notes.push('Les supporters et l\'entraîneur digèrent mal le départ d\'un cadre.');
  }
  autoSelect(club.squad, club.formation);
  club.strength = squadStrength(club);
  if (ac.league) ac.league.strengths[club.clubId] = club.strength;
  return notes;
}

/** Vente express (prix au rabais, immédiate). */
export function quickSell(career: Career, playerId: string, rng: Rng): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const o = ac?.owner;
  const p = club?.squad.find((x) => x.id === playerId);
  if (!ac || !club || !o || !p) return '';
  if (!transferWindowOpen(ac)) return 'Le mercato est fermé : place-le sur la liste des transferts.';
  if (club.squad.length <= 18) return 'Effectif trop court pour vendre (18 joueurs minimum).';
  const fee = Math.round((playerValue(p.gen, p.age) * rng.float(0.7, 0.9) * (1 + o.skills.negotiation * 0.04)) / 1000) * 1000;
  const extra = removePlayer(ac, p, fee);
  return [`${p.name} est vendu ${money(fee)}.`, ...extra].join(' ');
}

export function toggleListed(career: Career, playerId: string): string {
  const o = career.afterCareer?.owner;
  const p = career.afterCareer?.club?.squad.find((x) => x.id === playerId);
  if (!o || !p) return '';
  if (o.listed.includes(playerId)) {
    o.listed = o.listed.filter((id) => id !== playerId);
    return `${p.name} est retiré de la liste des transferts.`;
  }
  o.listed.push(playerId);
  p.morale = clamp(p.morale - 5, 10, 100);
  return `${p.name} est placé sur la liste des transferts : les offres arriveront dans les prochaines semaines.`;
}

export function renewOwnerPlayer(career: Career, playerId: string, rng: Rng): string {
  const ac = career.afterCareer;
  const o = ac?.owner;
  const p = ac?.club?.squad.find((x) => x.id === playerId);
  if (!ac || !o || !p) return '';
  if (p.contractYears > 2) return `${p.name} est encore sous contrat pour ${p.contractYears} ans.`;
  const chance = clamp(0.4 + (p.morale - 50) / 70 + o.skills.charisma * 0.05 + (p.starter ? 0.1 : -0.1) + (o.coach ? (o.coach.relation - 50) / 200 : 0), 0.05, 0.98);
  if (!rng.chance(chance)) {
    p.morale = clamp(p.morale - 4, 10, 100);
    return `${p.name} refuse de prolonger pour l'instant (moral ${Math.round(p.morale)}).`;
  }
  p.contractYears += 3;
  p.weeklyWage = Math.round(Math.max(p.weeklyWage, playerWage(p.gen)) * 1.15);
  p.morale = clamp(p.morale + 8, 10, 100);
  p.leaving = false;
  return `${p.name} prolonge de 3 ans (${money(p.weeklyWage)}/sem. avant coefficient du championnat).`;
}

// ---------------------------------------------------------------------------
// Match
// ---------------------------------------------------------------------------

export function ownerSetup(ac: AfterCareerState): MatchSetup | undefined {
  const club = ac.club;
  const c = ac.owner?.coach;
  if (!club) return undefined;
  const philo = getPhilosophy(c?.philosophy);
  return { mentality: club.mentality, formation: club.formation, pressing: club.pressing, forMult: philo?.forMult, againstMult: philo?.againstMult };
}

/** Force de ton équipe : onze choisi par l'entraîneur, sa note, ta relation, le centre d'entraînement. */
export function ownerMatchStrength(ac: AfterCareerState, oppStrength?: number): number {
  const club = ac.club;
  const o = ac.owner;
  if (!club || !o) return club?.strength ?? 50;
  autoSelect(club.squad, club.formation);
  const c = o.coach;
  const philo = getPhilosophy(c?.philosophy);
  // Un entraîneur meilleur que son effectif le sublime ; un entraîneur dépassé le plombe.
  let bonus = clamp(((c?.rating ?? 50) - club.strength) / 6, -2, 1.8) + (o.facilities.training - 2) * 0.15 + ((c?.relation ?? 50) - 50) / 100;
  if (philo && oppStrength !== undefined && oppStrength > club.strength + 2) bonus += philo.underdogBonus;
  // Les supporters poussent (ou sifflent).
  bonus += (club.fanMood - 60) / 120;
  return lineupStrength(club, bonus);
}

export function recordOwnerResult(ac: AfterCareerState, my: number, opp: number): 'W' | 'D' | 'L' {
  const o = ac.owner;
  const r: 'W' | 'D' | 'L' = my > opp ? 'W' : my < opp ? 'L' : 'D';
  if (!o) return r;
  for (const st of [o.stats, o.seasonStats]) {
    st.matches++;
    st.goalsFor += my;
    st.goalsAgainst += opp;
    if (r === 'W') st.wins++;
    else if (r === 'D') st.draws++;
    else st.losses++;
  }
  o.lastResults = [...o.lastResults, r].slice(-5);
  o.popularity = clamp(o.popularity + (r === 'W' ? 1.2 : r === 'L' ? -1.2 : 0), 0, 100);
  if (o.coach) {
    const behind = ac.league && ac.club ? rankOf(ac.league, ac.club.clubId) > ambitionRank(ac) + 2 : false;
    o.coach.relation = clamp(o.coach.relation + (r === 'W' ? 0.8 : r === 'L' && behind ? -1.5 : 0), 0, 100);
  }
  return r;
}

export function injuryMultiplier(ac: AfterCareerState): number {
  return 1.25 - (ac.owner?.facilities.medical ?? 1) * 0.1;
}

/** Prime de coupe à chaque tour franchi. */
export function cupPrize(ac: AfterCareerState, kind: 'cup' | 'europe', round: number, trophy: boolean): number {
  const w = leagueOf(ac).wealth;
  const base = kind === 'europe' ? 900_000 * (round + 1) : 150_000 * (round + 1) * (0.3 + w);
  return Math.round((base * (trophy ? 2 : 1)) / 10_000) * 10_000;
}

// ---------------------------------------------------------------------------
// Semaine
// ---------------------------------------------------------------------------

/** Vie du club hors match : finances, récupération, progression, chantiers, relation. */
export function weeklyOwnerClub(career: Career, ac: AfterCareerState, homeAttendance: number | null, rng: Rng): Note[] {
  const club = ac.club;
  const o = ac.owner;
  if (!club || !o) return [];
  const notes: Note[] = [];
  const b = ownerWeeklyBudget(ac);
  addLedger(ac, 'tv', b.tv);
  addLedger(ac, 'sponsors', b.sponsors);
  addLedger(ac, 'merch', b.merch);
  addLedger(ac, 'wages', -b.wages);
  addLedger(ac, 'coach', -b.coach);
  addLedger(ac, 'facilities', -b.facilities);
  if (homeAttendance !== null) {
    addLedger(ac, 'gate', gateReceipts(club, o, homeAttendance));
    o.homeGames++;
    o.fillSum += homeAttendance / Math.max(1, club.stadiumCapacity);
    // Billets trop chers : les supporters grognent contre toi.
    const fair = fairTicketPrice(club);
    if (club.ticketPrice > fair * 1.4) o.popularity = clamp(o.popularity - 0.6, 0, 100);
    else if (club.ticketPrice < fair * 0.8) o.popularity = clamp(o.popularity + 0.3, 0, 100);
  }
  if (o.loan) {
    addLedger(ac, 'loan', -o.loan.weeklyRepayment);
    o.loan.weeksLeft--;
    if (o.loan.weeksLeft <= 0) {
      o.loan = null;
      notes.push({ text: 'Dernière échéance payée : le club n\'a plus de dette bancaire.', tone: 'good' });
    }
  }
  // Récupération et progression (centre d'entraînement, médical, entraîneur)
  const c = o.coach;
  const philo = getPhilosophy(c?.philosophy);
  const improved: string[] = [];
  for (const p of club.squad) {
    p.fitness = clamp((p.fitness ?? 100) + 13 + o.facilities.medical * 2 - (philo?.fatigue ?? 0) * 0.5, 20, 100);
    if (p.injuredWeeks === 0 && p.gen < p.potential) {
      let chance = p.age <= 21 ? 0.014 : p.age <= 25 ? 0.008 : p.age <= 29 ? 0.003 : 0;
      chance *= (0.7 + o.facilities.training * 0.12) * (1 + (c?.development ?? 0) * 0.08);
      if (p.age <= 21) chance *= 1 + (philo?.youthBoost ?? 0);
      if (rng.chance(chance)) {
        p.gen++;
        improved.push(`${p.name.split(' ').slice(-1)[0]} (${p.gen})`);
      }
    }
    // Les joueurs listés sans offre perdent patience.
    if (o.listed.includes(p.id)) p.morale = clamp(p.morale - 0.5, 10, 100);
  }
  o.report = [
    improved.length > 0 ? `Progrès : ${improved.slice(0, 5).join(', ')}${improved.length > 5 ? '…' : ''}.` : 'Pas de progrès notable cette semaine.',
    `Condition moyenne ${Math.round(club.squad.reduce((s, p) => s + (p.fitness ?? 100), 0) / Math.max(1, club.squad.length))} %.`,
  ];
  if (improved.length >= 3) notes.push({ text: `Le centre d'entraînement tourne à plein : ${improved.length} joueurs progressent.`, tone: 'good' });
  // Chantier
  if (o.building) {
    o.building.weeksLeft--;
    if (o.building.weeksLeft <= 0) {
      const f = o.building.facility;
      o.facilities[f] = Math.min(FACILITY_MAX, o.facilities[f] + 1);
      o.building = null;
      o.popularity = clamp(o.popularity + 2, 0, 100);
      o.reputation = clamp(o.reputation + 1, 0, 100);
      notes.push({ text: `Inauguration : ${FACILITIES[f].label} niveau ${o.facilities[f]} !`, tone: 'good' });
    }
  }
  // Relation avec l'entraîneur : tend vers un équilibre (charisme)
  if (c) c.relation = clamp(c.relation + (55 + o.skills.charisma * 3 - c.relation) * 0.03, 0, 100);
  // Popularité : tend lentement vers l'humeur des supporters
  o.popularity = clamp(o.popularity + (club.fanMood - o.popularity) * 0.02, 0, 100);
  if (club.balance < -10_000_000 && ac.week % 4 === 0) notes.push({ text: 'Trésorerie dans le rouge : banque et supporters s\'inquiètent.', tone: 'bad' });
  void career;
  return notes;
}

// ---------------------------------------------------------------------------
// Objectifs & compétences
// ---------------------------------------------------------------------------

export function setupOwnerObjectives(ac: AfterCareerState, rng: Rng): void {
  const o = ac.owner;
  const club = ac.club;
  if (!o || !club) return;
  const pool: OwnerObjective[] = [
    { kind: 'profit', label: 'Exercice bénéficiaire', target: 0 },
    { kind: 'attendance', label: 'Stade rempli à 85 % en moyenne', target: 85 },
    { kind: 'youth', label: '2 jeunes du centre avec 8 matchs ou plus', target: 2 },
    { kind: 'cup', label: 'Atteindre les quarts de la coupe nationale', target: 2 },
    { kind: 'facility', label: 'Améliorer une infrastructure', target: 1, base: Object.values(o.facilities).reduce((s, l) => s + l, 0) },
  ];
  const picks: OwnerObjective[] = [{ kind: 'rank', label: `Finir dans le top ${club.objectiveRank} (attente des supporters)`, target: club.objectiveRank }];
  while (picks.length < 3 && pool.length > 0) {
    const p = rng.pick(pool);
    pool.splice(pool.indexOf(p), 1);
    picks.push(p);
  }
  o.objectives = picks;
}

export function ownerObjectiveProgress(ac: AfterCareerState, obj: OwnerObjective): { done: boolean; text: string } {
  const o = ac.owner;
  const club = ac.club;
  const league = ac.league;
  if (!o || !club || !league) return { done: false, text: '—' };
  switch (obj.kind) {
    case 'rank': {
      const r = rankOf(league, club.clubId);
      return { done: r <= obj.target, text: `${r}e` };
    }
    case 'profit': {
      const net = ledgerNet(o.ledger);
      return { done: net >= 0, text: `${net >= 0 ? '+' : ''}${(net / 1_000_000).toFixed(1)} M€` };
    }
    case 'attendance': {
      const fill = o.homeGames > 0 ? Math.round((o.fillSum / o.homeGames) * 100) : 0;
      return { done: o.homeGames > 0 && fill >= obj.target, text: `${fill} %` };
    }
    case 'youth': {
      const n = club.squad.filter((p) => p.homegrown && p.apps >= 8).length;
      return { done: n >= obj.target, text: `${n}/${obj.target}` };
    }
    case 'cup': {
      const cup = ac.cups.find((c) => c.kind === 'cup');
      const reached = cup ? (cup.won ? 5 : cup.round) : 0;
      return { done: reached >= obj.target, text: cup?.won ? 'Vainqueur' : cup?.alive ? `tour ${reached + 1}` : `éliminé (tour ${reached + 1})` };
    }
    case 'facility': {
      const sum = Object.values(o.facilities).reduce((s, l) => s + l, 0);
      return { done: sum > (obj.base ?? 99), text: sum > (obj.base ?? 99) ? 'fait' : o.building ? 'chantier en cours' : 'à lancer' };
    }
  }
}

export function spendOwnerSkill(career: Career, skill: OwnerSkill): string {
  const o = career.afterCareer?.owner;
  if (!o) return '';
  if (o.skillPoints <= 0) return 'Aucun point disponible.';
  if (o.skills[skill] >= OWNER_SKILL_MAX) return 'Compétence au maximum.';
  o.skills[skill]++;
  o.skillPoints--;
  return `${OWNER_SKILLS[skill].label} niveau ${o.skills[skill]}.`;
}

// ---------------------------------------------------------------------------
// Événements (décisions de président)
// ---------------------------------------------------------------------------

function ev(rng: Rng, e: Omit<CoachEvent, 'uid'>): CoachEvent {
  return { uid: rng.id('oev'), ...e };
}

function biggerClub(ac: AfterCareerState, rng: Rng): string {
  const mine = getClub(ac.club?.clubId ?? 'psg').prestige;
  const pool = CLUBS.filter((c) => c.prestige > mine + 3 && c.id !== ac.club?.clubId);
  return (pool.length > 0 ? rng.pick(pool) : rng.pick(CLUBS.filter((c) => c.id !== ac.club?.clubId))).id;
}

export function maybeOwnerEvent(career: Career, ac: AfterCareerState, rng: Rng): CoachEvent | null {
  void career;
  const o = ac.owner;
  const club = ac.club;
  const league = ac.league;
  if (!o || !club || !league || o.event || ac.week < 3) return null;
  // Offres pour les joueurs listés (prioritaires)
  if (o.listed.length > 0 && rng.chance(0.3)) {
    const p = club.squad.find((x) => x.id === rng.pick(o.listed));
    if (p) {
      const buyer = rng.pick(league.clubIds.filter((id) => id !== club.clubId));
      const fee = Math.round((playerValue(p.gen, p.age) * rng.float(0.75, 1.05) * (1 + o.skills.negotiation * 0.04)) / 10_000) * 10_000;
      return ev(rng, {
        kind: 'offer_listed',
        title: 'Offre pour un joueur listé',
        text: `${getClub(buyer).name} propose ${money(fee)} pour ${p.name} (${p.position}, ${p.age} ans, GEN ${p.gen}).`,
        playerId: p.id,
        clubId: buyer,
        amount: fee,
        options: [
          { id: 'accept', label: 'Accepter', hint: `+${money(fee)} en trésorerie` },
          { id: 'counter', label: 'Demander 20 % de plus', hint: 'Le club acheteur peut se retirer' },
          { id: 'refuse', label: 'Refuser', hint: 'Le joueur reste listé' },
        ],
      });
    }
  }
  if (!rng.chance(0.16)) return null;
  const top = [...club.squad].filter((p) => p.injuredWeeks === 0).sort((a, b) => b.gen - a.gen);
  const star = top[0];
  const fair = fairTicketPrice(club);
  const rank = rankOf(league, club.clubId);
  const candidates: Array<() => CoachEvent | null> = [
    () => {
      if (!star || !transferWindowOpen(ac)) return null;
      const buyer = biggerClub(ac, rng);
      const fee = Math.round((playerValue(star.gen, star.age) * rng.float(1.1, 1.5)) / 100_000) * 100_000;
      return ev(rng, {
        kind: 'offer_star',
        title: 'Offre colossale pour ta star',
        text: `${getClub(buyer).name} met ${money(fee)} sur la table pour ${star.name} (GEN ${star.gen}). Le joueur est flatté. Ton entraîneur, lui, compte sur lui.`,
        playerId: star.id,
        clubId: buyer,
        amount: fee,
        options: [
          { id: 'accept', label: 'Vendre', hint: `+${money(fee)}, supporters et coach déçus` },
          { id: 'counter', label: 'Exiger 20 % de plus', hint: 'Le club peut renoncer' },
          { id: 'refuse', label: 'Intransférable', hint: 'Les supporters adorent, le joueur peut bouder' },
        ],
      });
    },
    () => {
      if (!o.coach || !transferWindowOpen(ac) || club.market.length === 0) return null;
      const wish = coachWish(club);
      const target = club.market.filter((p) => getPositionInfo(p.position).group === wish).sort((a, b) => b.gen - a.gen)[0];
      if (!target) return null;
      const price = ownerPrice(ac, target.fee, 1);
      return ev(rng, {
        kind: 'coach_request',
        title: `${o.coach.name} réclame un renfort`,
        text: `« Président, il me faut ${GROUP_LABEL[wish]}. ${target.name} (GEN ${target.gen}, ${target.age} ans) serait parfait. » Prix demandé : ${money(price)}.`,
        playerId: target.id,
        amount: price,
        options: [
          { id: 'buy', label: 'Débloquer les fonds', hint: `−${money(price)}, l'entraîneur est ravi` },
          { id: 'cheaper', label: 'Trouver moins cher', hint: 'Un joueur plus modeste arrive' },
          { id: 'no', label: 'Pas cette fois', hint: 'Relation avec le coach en baisse' },
        ],
      });
    },
    () => {
      const c = o.coach;
      if (!c || c.rating < club.strength + 2 || rank > ambitionRank(ac)) return null;
      const buyer = biggerClub(ac, rng);
      return ev(rng, {
        kind: 'coach_poach',
        title: 'On veut ton entraîneur',
        text: `${getClub(buyer).name} veut débaucher ${c.name}. Il est tenté par le projet.`,
        clubId: buyer,
        amount: Math.round(c.weeklyWage * 30),
        options: [
          { id: 'raise', label: 'Augmenter son salaire (+30 %)', hint: 'Il prolonge de 2 saisons' },
          { id: 'release', label: 'Le laisser partir', hint: `Indemnité de ${money(c.weeklyWage * 30)}, un intérimaire prend le relais` },
          { id: 'block', label: 'Bloquer son départ', hint: 'Relation fortement dégradée' },
        ],
      });
    },
    () => {
      if (club.ticketPrice <= fair * 1.3) return null;
      return ev(rng, {
        kind: 'fans_prices',
        title: 'Colère dans les tribunes',
        text: `Les groupes de supporters déploient une banderole : « ${club.ticketPrice} € la place, c'est du vol ! »`,
        options: [
          { id: 'lower', label: `Ramener le billet à ${fair} €`, hint: 'Popularité en hausse' },
          { id: 'season', label: 'Offrir des abonnements à prix réduit', hint: '−500 000 € environ, popularité en hausse' },
          { id: 'ignore', label: 'Assumer', hint: 'Popularité et ambiance en baisse' },
        ],
      });
    },
    () => {
      if (o.share <= 55) return null;
      const value = clubValuation(ac);
      const pct = rng.pick([10, 15, 20, 25]);
      const amount = Math.round((value * (pct / 100) * rng.float(1, 1.3)) / 100_000) * 100_000;
      if (amount <= 0) return null;
      return ev(rng, {
        kind: 'investor',
        title: 'Un fonds d\'investissement frappe à la porte',
        text: `Un fonds propose d'injecter ${money(amount)} dans le club contre ${pct} % du capital. Il pourrait aussi racheter l'ensemble du club avec une prime de 15 %.`,
        amount,
        nation: String(pct),
        options: [
          { id: 'partner', label: `Céder ${pct} % du capital`, hint: `+${money(amount)} en trésorerie` },
          { id: 'sell_all', label: 'Vendre tout le club (+15 %)', hint: 'Fin de ta présidence' },
          { id: 'refuse', label: 'Refuser', hint: 'Tu restes seul maître à bord' },
        ],
      });
    },
    () => {
      if (club.expansion) return null;
      const seats = 15_000;
      const cost = Math.round(seats * 2_600 * 0.6);
      return ev(rng, {
        kind: 'city_stadium',
        title: 'La mairie propose un partenariat',
        text: `La ville co-finance un agrandissement de ${seats.toLocaleString('fr-FR')} places. Il te reste ${money(cost)} à payer (40 semaines de travaux).`,
        amount: cost,
        options: [
          { id: 'accept', label: 'Signer', hint: `−${money(cost)}, +${seats.toLocaleString('fr-FR')} places à terme` },
          { id: 'refuse', label: 'Décliner', hint: 'Rien ne change' },
        ],
      });
    },
    () => {
      const p = rng.pick(club.squad);
      if (!p) return null;
      return ev(rng, {
        kind: 'scandal',
        title: 'Sortie nocturne en une des journaux',
        text: `${p.name} a été photographié en boîte de nuit à deux jours d'un match. La presse se déchaîne.`,
        playerId: p.id,
        options: [
          { id: 'fine', label: 'Lourde amende', hint: 'Moral du joueur en baisse, image préservée' },
          { id: 'suspend', label: 'Mise à pied d\'une semaine', hint: 'Le joueur manque le prochain match' },
          { id: 'cover', label: 'Étouffer l\'affaire', hint: 'Risqué pour ton image' },
        ],
      });
    },
    () => {
      const p = top.slice(0, 5).find((x) => x.contractYears <= 1 && !x.leaving);
      if (!p) return null;
      return ev(rng, {
        kind: 'agent_raise',
        title: 'Ultimatum d\'un agent',
        text: `L'agent de ${p.name} réclame une augmentation de 40 % pour prolonger. Sinon, son client partira libre en fin de saison.`,
        playerId: p.id,
        options: [
          { id: 'pay', label: 'Accepter (+40 %, +3 ans)', hint: 'Masse salariale en hausse' },
          { id: 'refuse', label: 'Refuser', hint: 'Le joueur partira en fin de saison' },
        ],
      });
    },
    () => {
      const gem = club.squad.filter((p) => p.homegrown && p.age <= 20 && p.potential >= club.strength + 4).sort((a, b) => b.potential - a.potential)[0];
      if (!gem) return null;
      const buyer = biggerClub(ac, rng);
      const fee = Math.round((playerValue(gem.gen, gem.age) * rng.float(1.5, 2.5)) / 100_000) * 100_000;
      return ev(rng, {
        kind: 'youth_gem',
        title: 'Une pépite du centre convoitée',
        text: `${getClub(buyer).name} veut ${gem.name} (${gem.age} ans, potentiel annoncé ${gem.potential}). Offre : ${money(fee)}.`,
        playerId: gem.id,
        clubId: buyer,
        amount: fee,
        options: [
          { id: 'contract', label: 'Lui offrir un contrat pro (5 ans)', hint: 'Salaire triplé, il reste' },
          { id: 'sell', label: 'Vendre', hint: `+${money(fee)}` },
        ],
      });
    },
    () =>
      ev(rng, {
        kind: 'media',
        title: 'Grande interview télévisée',
        text: 'Une chaîne nationale te consacre une émission. Quel message fais-tu passer ?',
        options: [
          { id: 'ambitious', label: 'Promettre de grandes choses', hint: 'Popularité en hausse, ambition relevée' },
          { id: 'measured', label: 'Rester mesuré', hint: 'Réputation en légère hausse' },
          { id: 'clash', label: 'Tacler les rivaux et l\'arbitrage', hint: 'Les supporters aiment, le milieu moins' },
        ],
      }),
    () => {
      const c = o.coach;
      if (!c || c.contractYears > 1 || c.relation < 45 || ac.week < 10) return null;
      return ev(rng, {
        kind: 'coach_extension',
        title: `${c.name} veut être fixé`,
        text: `Son contrat s'achève en fin de saison. Il souhaite connaître tes intentions.`,
        options: [
          { id: 'extend', label: 'Prolonger de 2 saisons', hint: 'Salaire +15 %' },
          { id: 'wait', label: 'Attendre la fin de saison', hint: 'Il partira si rien n\'est signé' },
        ],
      });
    },
  ];
  // Mauvaise série : les supporters réclament la tête du coach.
  if (o.coach && o.lastResults.slice(-4).filter((r) => r === 'L').length >= 3 && rank > ambitionRank(ac)) {
    return ev(rng, {
      kind: 'fans_coach',
      title: '« Démission ! »',
      text: `Après une série noire, les tribunes réclament le départ de ${o.coach.name}.`,
      options: [
        { id: 'fire', label: 'Le limoger', hint: `Indemnité de ${money(firingCost(o))}, un intérimaire assure` },
        { id: 'back', label: 'Le soutenir publiquement', hint: 'Relation en hausse, popularité en baisse' },
        { id: 'ultimatum', label: 'Lui poser un ultimatum', hint: 'Pression maximale sur le vestiaire' },
      ],
    });
  }
  for (const make of rng.shuffle(candidates)) {
    const e = make();
    if (e) return e;
  }
  return null;
}

/** Entraîneur intérimaire (l'adjoint prend le relais). */
function interimCoach(ac: AfterCareerState, rng: Rng): OwnerCoach {
  const c = generateCoach(ac, rng, -5);
  c.contractYears = 1;
  c.weeklyWage = Math.round(c.weeklyWage * 0.6);
  c.name = `${c.name} (intérim)`;
  return c;
}

export function answerOwnerEvent(career: Career, optionId: string, rng: Rng): string {
  const ac = career.afterCareer;
  const o = ac?.owner;
  const club = ac?.club;
  const e = o?.event;
  if (!ac || !o || !club || !e) return '';
  o.event = null;
  const p = e.playerId ? club.squad.find((x) => x.id === e.playerId) : undefined;
  const amount = e.amount ?? 0;
  switch (e.kind) {
    case 'offer_listed':
    case 'offer_star': {
      if (!p) return 'Le joueur n\'est plus au club.';
      if (optionId === 'accept') return [`${p.name} rejoint ${getClub(e.clubId ?? 'psg').name} pour ${money(amount)}.`, ...removePlayer(ac, p, amount)].join(' ');
      if (optionId === 'counter') {
        const fee = Math.round((amount * 1.2) / 10_000) * 10_000;
        if (rng.chance(0.5 + o.skills.negotiation * 0.06)) return [`Accord trouvé : ${p.name} part pour ${money(fee)} !`, ...removePlayer(ac, p, fee)].join(' ');
        if (e.kind === 'offer_star') p.morale = clamp(p.morale - 8, 10, 100);
        return `${getClub(e.clubId ?? 'psg').name} se retire des négociations.`;
      }
      if (e.kind === 'offer_star') {
        o.popularity = clamp(o.popularity + 5, 0, 100);
        p.morale = clamp(p.morale - (rng.chance(0.5) ? 12 : 3), 10, 100);
        return `${p.name} est déclaré intransférable. Les supporters exultent.`;
      }
      return 'Offre refusée.';
    }
    case 'coach_request': {
      const target = club.market.find((x) => x.id === e.playerId);
      if (optionId === 'buy' && target) return ownerBid(career, target.id, 1, rng);
      if (optionId === 'cheaper') {
        const wish = coachWish(club);
        const alt = club.market.filter((x) => getPositionInfo(x.position).group === wish && x.id !== e.playerId).sort((a, b) => a.fee - b.fee)[0];
        if (alt) return ownerBid(career, alt.id, 1, rng);
        if (o.coach) o.coach.relation = clamp(o.coach.relation - 3, 0, 100);
        return 'Aucune alternative sur le marché.';
      }
      if (o.coach) o.coach.relation = clamp(o.coach.relation - 8, 0, 100);
      return 'Tu refuses : l\'entraîneur fera avec.';
    }
    case 'coach_poach': {
      const c = o.coach;
      if (!c) return '';
      if (optionId === 'raise') {
        c.weeklyWage = Math.round((c.weeklyWage * 1.3) / 100) * 100;
        c.contractYears += 2;
        c.relation = clamp(c.relation + 12, 0, 100);
        return `${c.name} reste et prolonge (${money(c.weeklyWage)}/sem.).`;
      }
      if (optionId === 'release') {
        addLedger(ac, 'other', amount);
        o.coach = interimCoach(ac, rng);
        applyCoachFormation(club, o.coach.philosophy);
        o.coachCandidates = generateCoaches(ac, rng);
        return `${c.name} s'en va contre ${money(amount)}. ${o.coach.name} assure l'intérim : recrute vite un nouvel entraîneur.`;
      }
      c.relation = clamp(c.relation - 18, 0, 100);
      return `${c.name} reste… à contrecœur.`;
    }
    case 'fans_prices': {
      if (optionId === 'lower') {
        club.ticketPrice = fairTicketPrice(club);
        o.popularity = clamp(o.popularity + 6, 0, 100);
        club.fanMood = clamp(club.fanMood + 4, 0, 100);
        return `Billet ramené à ${club.ticketPrice} €. Les tribunes applaudissent.`;
      }
      if (optionId === 'season') {
        const cost = Math.round((500_000 * wealthOf(ac)) / 10_000) * 10_000;
        addLedger(ac, 'other', -cost);
        o.popularity = clamp(o.popularity + 4, 0, 100);
        return `Abonnements solidaires lancés (−${money(cost)}).`;
      }
      o.popularity = clamp(o.popularity - 7, 0, 100);
      club.fanMood = clamp(club.fanMood - 6, 0, 100);
      return 'Tu assumes tes tarifs. L\'ambiance s\'en ressent.';
    }
    case 'investor': {
      const pct = Number(e.nation ?? 0);
      if (optionId === 'partner') {
        club.balance += amount;
        o.injected += amount;
        o.share = Math.max(0, o.share - pct);
        return `Le fonds entre au capital : +${money(amount)}. Tu détiens désormais ${o.share} % du club.`;
      }
      if (optionId === 'sell_all') return sellOwnedClub(career, 1.15);
      o.reputation = clamp(o.reputation + 1, 0, 100);
      return 'Tu refuses poliment : le club reste entre tes mains.';
    }
    case 'city_stadium': {
      if (optionId !== 'accept') return 'Tu déclines la proposition de la mairie.';
      if (club.balance < amount) return 'Trésorerie insuffisante : la mairie retire son offre.';
      addLedger(ac, 'facilities', -amount);
      club.expansion = { seats: 15_000, weeksLeft: 40 };
      o.popularity = clamp(o.popularity + 5, 0, 100);
      return 'Partenariat signé : le nouveau stade sort de terre !';
    }
    case 'scandal': {
      if (!p) return '';
      if (optionId === 'fine') {
        p.morale = clamp(p.morale - 8, 10, 100);
        addLedger(ac, 'other', Math.round(p.weeklyWage * 2));
        return `${p.name} écope d'une lourde amende.`;
      }
      if (optionId === 'suspend') {
        p.injuredWeeks = Math.max(p.injuredWeeks, 1);
        p.morale = clamp(p.morale - 5, 10, 100);
        o.reputation = clamp(o.reputation + 1, 0, 100);
        return `${p.name} est mis à pied une semaine.`;
      }
      if (rng.chance(0.4)) {
        o.popularity = clamp(o.popularity - 10, 0, 100);
        o.reputation = clamp(o.reputation - 3, 0, 100);
        return 'L\'affaire éclate au grand jour : ton image en prend un coup.';
      }
      p.morale = clamp(p.morale + 4, 10, 100);
      return 'L\'affaire est étouffée. Le joueur te doit une fière chandelle.';
    }
    case 'agent_raise': {
      if (!p) return '';
      if (optionId === 'pay') {
        p.weeklyWage = Math.round(p.weeklyWage * 1.4);
        p.contractYears += 3;
        p.leaving = false;
        p.morale = clamp(p.morale + 8, 10, 100);
        return `${p.name} prolonge de 3 ans.`;
      }
      p.leaving = true;
      return `${p.name} partira libre en fin de saison.`;
    }
    case 'youth_gem': {
      if (!p) return '';
      if (optionId === 'contract') {
        p.weeklyWage = Math.round(p.weeklyWage * 3);
        p.contractYears = 5;
        p.morale = clamp(p.morale + 12, 10, 100);
        o.popularity = clamp(o.popularity + 3, 0, 100);
        return `${p.name} signe son premier contrat pro. Le centre de formation est fier.`;
      }
      return [`${p.name} rejoint ${getClub(e.clubId ?? 'psg').name} pour ${money(amount)}.`, ...removePlayer(ac, p, amount)].join(' ');
    }
    case 'media': {
      if (optionId === 'ambitious') {
        o.popularity = clamp(o.popularity + 5, 0, 100);
        const order: OwnerAmbition[] = ['survival', 'top_half', 'europe', 'title'];
        o.ambition = order[Math.min(3, order.indexOf(o.ambition) + 1)] ?? o.ambition;
        return `Tu promets de grandes choses. Ambition relevée : ${o.ambition === 'title' ? 'le titre' : o.ambition === 'europe' ? 'l\'Europe' : 'la première moitié'}.`;
      }
      if (optionId === 'clash') {
        o.popularity = clamp(o.popularity + 4, 0, 100);
        o.reputation = clamp(o.reputation - 2, 0, 100);
        return 'Tes déclarations font le buzz.';
      }
      o.reputation = clamp(o.reputation + 2, 0, 100);
      return 'Un discours posé, salué par les observateurs.';
    }
    case 'coach_extension': {
      if (optionId === 'extend') return extendCoach(career);
      return 'Tu prends ton temps.';
    }
    case 'fans_coach': {
      const c = o.coach;
      if (!c) return '';
      if (optionId === 'fire') {
        const fee = firingCost(o);
        addLedger(ac, 'coach', -fee);
        o.coach = interimCoach(ac, rng);
        applyCoachFormation(club, o.coach.philosophy);
        o.coachCandidates = generateCoaches(ac, rng);
        o.popularity = clamp(o.popularity + 4, 0, 100);
        return `${c.name} est limogé (indemnité ${money(fee)}). ${o.coach.name} assure l'intérim.`;
      }
      if (optionId === 'back') {
        c.relation = clamp(c.relation + 12, 0, 100);
        o.popularity = clamp(o.popularity - 5, 0, 100);
        return `Tu soutiens ${c.name}. Il ne l'oubliera pas.`;
      }
      c.relation = clamp(c.relation - 6, 0, 100);
      for (const x of club.squad) x.morale = clamp(x.morale + (rng.chance(0.5) ? 3 : -3), 10, 100);
      return 'Ultimatum posé : les deux prochains matchs seront décisifs.';
    }
  }
  return '';
}

// ---------------------------------------------------------------------------
// Saison
// ---------------------------------------------------------------------------

/** Début de saison du président : objectifs, mercato, sponsors, candidats. */
export function startOwnerSeason(career: Career, ac: AfterCareerState, rng: Rng): void {
  const o = ensureOwner(career, rng);
  const club = ac.club;
  if (!o || !club) return;
  o.seasonStats = emptyStats();
  o.ledger = emptyLedger();
  o.injected = 0;
  o.homeGames = 0;
  o.fillSum = 0;
  o.ambition = club.objectiveRank <= 1 ? 'title' : club.objectiveRank <= 4 ? 'europe' : club.objectiveRank <= Math.ceil((ac.league?.clubIds.length ?? 18) / 2) ? 'top_half' : 'survival';
  if (!o.coach) o.coach = interimCoach(ac, rng);
  o.coachCandidates = generateCoaches(ac, rng);
  refreshOwnerMarket(ac, rng);
  refreshSponsorOffers(ac, rng);
  setupOwnerObjectives(ac, rng);
  club.hiredCoach = null;
  club.coachCandidates = [];
}

/** Fin de saison du président. */
export function endSeasonOwner(career: Career, rank: number, trophiesWon: number, promoted: boolean, relegated: boolean, rng: Rng): Note[] {
  const ac = career.afterCareer;
  const o = ac?.owner;
  const club = ac?.club;
  const league = ac?.league;
  if (!ac || !o || !club || !league) return [];
  const notes: Note[] = [];
  const n = league.clubIds.length;
  const l = getLeague(league.leagueId);
  // Prime de classement
  const prize = Math.round(((n - rank + 1) / n) * (l.tier === 1 ? 9_000_000 : l.tier === 2 ? 1_500_000 : 300_000) * l.wealth * (rank === 1 ? 1.5 : 1));
  addLedger(ac, 'prizes', prize);
  notes.push({ text: `Prime de classement : ${money(prize)}.`, tone: 'good' });
  // Primes de victoire des sponsors
  if (trophiesWon > 0) {
    const bonus = o.sponsors.reduce((s, x) => s + x.bonus, 0) * trophiesWon;
    if (bonus > 0) {
      addLedger(ac, 'sponsors', bonus);
      notes.push({ text: `Primes de victoire des sponsors : ${money(bonus)}.`, tone: 'good' });
    }
  }
  // Objectifs
  const done = o.objectives.filter((x) => ownerObjectiveProgress(ac, x).done);
  const net = ledgerNet(o.ledger);
  o.lastLedger = { ...o.ledger };
  // Fair-play financier (apports personnels exclus)
  const limit = Math.max(2_000_000, getClub(club.clubId).budget * 0.15);
  if (net < -limit) {
    o.ffpWarnings++;
    if (o.ffpWarnings >= 2) {
      o.transferBan = 1;
      o.ffpWarnings = 0;
      o.popularity = clamp(o.popularity - 8, 0, 100);
      o.reputation = clamp(o.reputation - 4, 0, 100);
      notes.push({ text: 'Fair-play financier : deux exercices lourdement déficitaires, interdiction de recruter la saison prochaine !', tone: 'bad' });
    } else notes.push({ text: `Fair-play financier : avertissement (déficit de ${money(-net)}, seuil ${money(limit)}).`, tone: 'bad' });
  } else {
    if (o.transferBan > 0) o.transferBan--;
    if (net >= 0 && o.ffpWarnings > 0) o.ffpWarnings--;
  }
  // Réputation & popularité
  const over = club.objectiveRank - rank;
  o.reputation = clamp(Math.round(o.reputation + over * 0.8 + trophiesWon * 5 + (promoted ? 4 : 0) - (relegated ? 6 : 0) + done.length), 0, 100);
  o.popularity = clamp(o.popularity + over * 1.5 + trophiesWon * 8 + (promoted ? 10 : 0) - (relegated ? 15 : 0) + done.length * 2, 0, 100);
  // Compétences
  const points = 1 + (done.length >= 2 ? 1 : 0) + (trophiesWon > 0 ? 1 : 0);
  o.skillPoints += points;
  notes.push({ text: `Objectifs remplis : ${done.length}/${o.objectives.length}. +${points} point(s) de compétence de président.`, tone: done.length >= 2 ? 'good' : 'neutral' });
  // Distinctions
  if (rank === 1 && l.tier === 1) o.awards.push(`Président de l'année ${ac.year}`);
  else if (over >= 5) o.awards.push(`Président révélation ${ac.year}`);
  if (net > 0 && rank <= club.objectiveRank) o.awards.push(`Gestion modèle ${ac.year}`);
  const facAvg = Object.values(o.facilities).reduce((s, x) => s + x, 0) / 5;
  if (facAvg >= 4 && !o.awards.some((a) => a.startsWith('Bâtisseur'))) o.awards.push(`Bâtisseur (${ac.year})`);
  // Entraîneur
  const c = o.coach;
  if (c) {
    c.seasons++;
    c.contractYears--;
    c.rating = clamp(c.rating + (over >= 2 ? 1 : over <= -3 ? -1 : 0) + (c.age >= 62 ? -1 : 0), 40, 95);
    c.age++;
    if (c.contractYears <= 0) {
      notes.push({ text: `${c.name} arrive en fin de contrat et quitte le club.`, tone: 'neutral' });
      o.coach = null;
    } else if (c.relation < 15) {
      notes.push({ text: `${c.name} démissionne : votre relation était devenue impossible.`, tone: 'bad' });
      o.coach = null;
    }
  }
  // Sponsors : une saison de moins
  for (const s of o.sponsors) s.years--;
  const expired = o.sponsors.filter((s) => s.years <= 0);
  if (expired.length > 0) notes.push({ text: `Contrat(s) de sponsoring à renouveler : ${expired.map((s) => SPONSOR_SLOTS[s.slot].label.toLowerCase()).join(', ')}.`, tone: 'neutral' });
  o.sponsors = o.sponsors.filter((s) => s.years > 0);
  o.seasonsOwned++;
  o.valueHistory = [...o.valueHistory, { year: ac.year, value: clubValuation(ac) }].slice(-20);
  o.report = [
    `${rank}e/${n} (attente : top ${club.objectiveRank}).`,
    `Résultat net : ${net >= 0 ? '+' : ''}${money(net)}${o.injected > 0 ? ` (hors apports : ${money(o.injected)})` : ''}.`,
    `Popularité ${Math.round(o.popularity)}/100 · réputation ${o.reputation}/100.`,
  ];
  o.listed = o.listed.filter((id) => club.squad.some((p) => p.id === id));
  void rng;
  return notes;
}

/** Options du centre de formation et des contrats pour ageSquad. */
export function ownerAgeOptions(ac: AfterCareerState) {
  const o = ac.owner;
  const academy = o?.facilities.academy ?? 2;
  return {
    renewChance: 0.7 + (o?.skills.charisma ?? 0) * 0.05,
    intakeBonus: (academy - 2) * 2 + (o?.coach?.development ?? 0) + (o?.coach?.philosophy === 'youth' ? 3 : 0),
    extraIntake: academy >= 5 ? 2 : academy >= 4 ? 1 : 0,
  };
}

/** Revente du club (tes parts) : valeur du club × part détenue. */
export function sellOwnedClub(career: Career, premium = 1): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  if (!ac || !club || ac.mode !== 'owner') return '';
  const o = ac.owner;
  const share = (o?.share ?? 100) / 100;
  const value = Math.round((clubValuation(ac) * share * premium) / 100_000) * 100_000;
  career.finances = addTransaction(career.finances, { season: ac.year, week: ac.week, label: `Revente de ${getClub(club.clubId).name}`, amount: value, category: 'investissement' });
  ac.history.push({ year: ac.year, label: `${getClub(club.clubId).name} — revendu`, detail: `${money(value)} pour ${Math.round(share * 100)} % (acheté ${money(club.purchasePrice)})${o ? ` · ${o.seasonsOwned} saison(s)` : ''}` });
  ac.club = null;
  ac.league = null;
  ac.cups = [];
  ac.lastMatch = null;
  if (o) {
    o.event = null;
    o.coach = null;
    o.sponsors = [];
    o.sponsorOffers = [];
    o.loan = null;
    o.listed = [];
    o.building = null;
    o.objectives = [];
    o.share = 100;
  }
  return `Club revendu ${money(value)}.`;
}
