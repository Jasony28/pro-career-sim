import type {
  AfterCareerState,
  AgencyLedger,
  AgencyPro,
  AgencyState,
  AgentClient,
  AgentObjective,
  AgentOffer,
  AgentProspect,
  AgentSkill,
  AgentStaffRole,
  Career,
  ClientPriority,
  CoachEvent,
} from '../store/types';
import { CLUBS, getClub } from '../data/clubs';
import { getLeague, LEAGUES } from '../data/leagues';
import { AGENT_FEE_SHARE, AGENT_WAGE_SHARE, SCOUT_REGIONS } from '../data/afterCareer';
import { AGENT_SKILL_MAX, AGENT_SKILLS, AGENT_STAFF, AGENT_STAFF_MAX, ENDORSEMENT_BRANDS, ENDORSEMENT_SHARE, INTERNATIONAL_WEEKS, getOffice, RIVAL_AGENCIES } from '../data/agent';
import { addTransaction } from './finance';
import { legendScore } from './awards';
import { playerValue, playerWage } from './management';
import { getPositionInfo } from './progression';
import { clamp, Rng } from './random';
import { generatePersonName } from './squad';
import type { Position } from '../store/types';

// ============================================================================
// Mode Agent 2.0 : dénicher des pépites, suivre leur saison, négocier transferts,
// prolongations, prêts et sponsors, faire grandir son agence.
// ============================================================================

type Note = { text: string; tone: 'good' | 'bad' | 'neutral' };

const POSITIONS: Position[] = ['G', 'DG', 'DD', 'DC', 'MDC', 'MC', 'MOC', 'AG', 'AD', 'BU'];
const PRIORITY_LIST: ClientPriority[] = ['money', 'playtime', 'prestige'];
const money = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} €`;

/** Fenêtres de transferts du mode agent (semaines). */
export const AGENT_WINDOWS: Array<[number, number]> = [
  [1, 6],
  [20, 23],
];

export function agentWindowOpen(week: number): boolean {
  return AGENT_WINDOWS.some(([a, b]) => week >= a && week <= b);
}

function emptyLedger(): AgencyLedger {
  return { transfers: 0, renewals: 0, endorsements: 0, costs: 0 };
}

function freshPro(agency: AgencyState, rng?: Rng): AgencyPro {
  return {
    skills: { negotiation: 0, network: 0, scouting: 0, charisma: 0 },
    skillPoints: 1,
    staff: {},
    office: agency.clients.length > 10 ? 2 : 1,
    ledger: emptyLedger(),
    lastLedger: null,
    objectives: [],
    event: null,
    awards: [],
    report: [],
    seasonDeals: 0,
    gemSigned: false,
    topClubDeal: false,
    seasonCaps: 0,
    rival: rng ? rng.pick(RIVAL_AGENCIES) : RIVAL_AGENCIES[0]!,
    history: [],
  };
}

export function createAgency(career: Career): AgencyState {
  const agency: AgencyState = {
    name: `${career.player.lastName} Sports Management`,
    reputation: clamp(Math.round(15 + legendScore(career) / 25), 15, 60),
    clients: [],
    prospects: [],
    offers: [],
    actionsLeft: 3,
    earnings: 0,
    deals: 0,
  };
  agency.pro = freshPro(agency);
  // Un agent garde ses compétences d'une aventure à l'autre.
  const prev = career.afterCareer?.agency?.pro;
  if (prev) {
    agency.pro.skills = { ...prev.skills };
    agency.pro.skillPoints = prev.skillPoints;
    agency.pro.awards = [...prev.awards];
  }
  setupAgentObjectives(agency);
  return agency;
}

/** Agence 2.0 (créée à la volée : compatible avec les anciennes sauvegardes). */
export function ensureAgency(ac: AfterCareerState | null | undefined, rng?: Rng): AgencyPro | null {
  const agency = ac?.agency;
  if (!agency) return null;
  if (!agency.pro) {
    agency.pro = freshPro(agency, rng);
    setupAgentObjectives(agency);
  }
  for (const c of agency.clients) {
    c.priority ??= PRIORITY_LIST[(c.id.charCodeAt(c.id.length - 1) || 0) % 3];
    c.apps ??= 0;
    c.goals ??= 0;
    c.assists ??= 0;
    c.rating ??= 6.5;
    c.injuredWeeks ??= 0;
    c.caps ??= 0;
    c.endorsements ??= [];
    c.awards ??= [];
  }
  return agency.pro;
}

export function maxClients(agency: AgencyState): number {
  return getOffice(agency.pro?.office ?? 1).maxClients;
}

export function actionsPerWeek(agency: AgencyState): number {
  return getOffice(agency.pro?.office ?? 1).actions;
}

function staffLvl(agency: AgencyState, role: AgentStaffRole): number {
  return agency.pro?.staff[role] ?? 0;
}

function skill(agency: AgencyState, s: AgentSkill): number {
  return agency.pro?.skills[s] ?? 0;
}

function record(career: Career, ac: AfterCareerState, key: keyof AgencyLedger, amount: number, label: string): void {
  const agency = ac.agency;
  if (!agency) return;
  career.finances = addTransaction(career.finances, { season: ac.year, week: ac.week, label, amount, category: amount >= 0 ? 'agent' : 'divers' });
  if (agency.pro) agency.pro.ledger[key] += amount;
  if (amount > 0) agency.earnings += amount;
}

/** Club formateur plausible pour un jeune d'une nation donnée. */
function youthClub(nation: string, rng: Rng): string {
  const leagues = LEAGUES.filter((l) => l.countryCode === nation).map((l) => l.id);
  const pool = CLUBS.filter((c) => leagues.includes(c.leagueId));
  const fallback = CLUBS.filter((c) => ['fr1', 'fr2', 'be1', 'nl1'].includes(c.leagueId));
  return rng.pick(pool.length > 0 ? pool : fallback.length > 0 ? fallback : CLUBS).id;
}

/** Estimation du potentiel selon le niveau de scouting. */
export function potentialRange(p: { potential: number; scouted: number; id: string }): [number, number] {
  const width = [10, 6, 3, 0][p.scouted] ?? 0;
  // Décalage déterministe pour que l'estimation ne soit pas centrée sur la vraie valeur.
  const seed = p.id.split('').reduce((s, c) => s + c.charCodeAt(0), 0);
  const shift = width === 0 ? 0 : (seed % (width + 1)) - Math.floor(width / 2);
  const mid = p.potential + shift;
  return [clamp(mid - width, 40, 99), clamp(mid + width, 40, 99)];
}

function spendAction(agency: AgencyState): boolean {
  if (agency.actionsLeft <= 0) return false;
  agency.actionsLeft--;
  return true;
}

export function missionCost(agency: AgencyState, base: number): number {
  return Math.round((base * (1 - skill(agency, 'scouting') * 0.05)) / 100) * 100;
}

/** Mission de scouting dans une région : découvre 1 à 3 jeunes de 16 ans (plus avec un recruteur). */
export function scoutRegion(career: Career, regionId: string, rng: Rng): string {
  const ac = career.afterCareer;
  const agency = ac?.agency;
  const region = SCOUT_REGIONS.find((r) => r.id === regionId);
  if (!ac || !agency || !region) return '';
  const cost = missionCost(agency, region.cost);
  if (career.finances.balance < cost) return 'Fonds personnels insuffisants pour cette mission.';
  if (!spendAction(agency)) return 'Plus d\'action disponible cette semaine.';
  record(career, ac, 'costs', -cost, `Mission de scouting — ${region.label}`);
  const found = rng.int(1, 3) + (staffLvl(agency, 'scout') >= 2 ? 1 : 0);
  const names: string[] = [];
  for (let i = 0; i < found; i++) {
    const nation = rng.pick(region.nations);
    const n = generatePersonName(nation, rng);
    const potential = clamp(Math.round(68 + region.talent * 4 + skill(agency, 'scouting') * 0.8 + rng.normal(0, 7)), 62, 96);
    const prospect: AgentProspect = {
      id: rng.id('pr'),
      name: `${n.firstName} ${n.lastName}`,
      age: 16,
      position: rng.pick(POSITIONS),
      nationality: nation,
      clubId: youthClub(nation, rng),
      gen: clamp(Math.round(potential * 0.6 + rng.int(-4, 4)), 42, 66),
      potential,
      // Le recruteur fournit une première évaluation.
      scouted: Math.min(3, staffLvl(agency, 'scout') >= 1 ? 1 : 0),
      signingBonus: Math.round((2_000 + Math.max(0, potential - 70) * 1_500) / 500) * 500,
    };
    agency.prospects.unshift(prospect);
    names.push(`${prospect.name} (${prospect.position})`);
  }
  agency.prospects = agency.prospects.slice(0, 15);
  return `Mission ${region.label} : ${names.join(', ')} repéré${found > 1 ? 's' : ''}.`;
}

/** Observation approfondie : affine l'estimation du potentiel. */
export function observeProspect(career: Career, prospectId: string): string {
  const agency = career.afterCareer?.agency;
  const p = agency?.prospects.find((x) => x.id === prospectId);
  if (!agency || !p) return '';
  if (p.scouted >= 3) return 'Ce joueur est déjà parfaitement évalué.';
  if (!spendAction(agency)) return 'Plus d\'action disponible cette semaine.';
  p.scouted = Math.min(3, p.scouted + 1 + (skill(agency, 'scouting') >= 3 ? 1 : 0));
  const [lo, hi] = potentialRange(p);
  return `${p.name} observé : potentiel estimé ${lo === hi ? lo : `${lo}–${hi}`}.`;
}

/** Chance de convaincre un jeune de signer avec l'agence. */
export function signChance(agency: AgencyState, p: AgentProspect): number {
  return clamp(0.55 + (agency.reputation - (p.potential - 50)) / 80 + skill(agency, 'charisma') * 0.05, 0.1, 0.95);
}

function newClient(p: AgentProspect, rng: Rng, year: number): AgentClient {
  return {
    id: p.id,
    name: p.name,
    age: p.age,
    position: p.position,
    nationality: p.nationality,
    clubId: p.clubId,
    gen: p.gen,
    potential: p.potential,
    weeklyWage: Math.round(playerWage(p.gen) * 0.4),
    contractYears: 2,
    happiness: 75,
    earned: 0,
    priority: rng.pick(PRIORITY_LIST),
    apps: 0,
    goals: 0,
    assists: 0,
    rating: 6.5,
    injuredWeeks: 0,
    caps: 0,
    endorsements: [],
    loanFrom: null,
    awards: [],
    signedYear: year,
  };
}

export function signProspect(career: Career, prospectId: string, rng: Rng): string {
  const ac = career.afterCareer;
  const agency = ac?.agency;
  const idx = agency?.prospects.findIndex((x) => x.id === prospectId) ?? -1;
  const p = agency?.prospects[idx];
  if (!ac || !agency || !p) return '';
  if (agency.clients.length >= maxClients(agency)) return `Tes bureaux ne permettent pas de gérer plus de ${maxClients(agency)} clients.`;
  if (career.finances.balance < p.signingBonus) return 'Fonds personnels insuffisants pour la prime de signature.';
  if (!spendAction(agency)) return 'Plus d\'action disponible cette semaine.';
  agency.prospects.splice(idx, 1);
  if (!rng.chance(signChance(agency, p))) return `${p.name} et sa famille préfèrent une agence plus réputée.`;
  record(career, ac, 'costs', -p.signingBonus, `Prime de signature — ${p.name}`);
  agency.clients.push(newClient(p, rng, ac.year));
  if (agency.pro && p.potential >= 82) agency.pro.gemSigned = true;
  return `${p.name} rejoint ton agence ! Il est formé à ${getClub(p.clubId).name}.`;
}

export function careForClient(career: Career, clientId: string): string {
  const agency = career.afterCareer?.agency;
  const c = agency?.clients.find((x) => x.id === clientId);
  if (!agency || !c) return '';
  if (!spendAction(agency)) return 'Plus d\'action disponible cette semaine.';
  c.happiness = clamp(c.happiness + 15 + skill(agency, 'charisma') * 2, 0, 100);
  return `Tu passes du temps avec ${c.name} : il se sent soutenu.`;
}

export function releaseClient(career: Career, clientId: string): string {
  const agency = career.afterCareer?.agency;
  const c = agency?.clients.find((x) => x.id === clientId);
  if (!agency || !c) return '';
  agency.clients = agency.clients.filter((x) => x.id !== clientId);
  agency.offers = agency.offers.filter((o) => o.clientId !== clientId);
  return `Tu mets fin à ta collaboration avec ${c.name}.`;
}

// ---------------------------------------------------------------------------
// Statut des clients
// ---------------------------------------------------------------------------

export type ClientRole = 'academy' | 'star' | 'starter' | 'rotation' | 'bench';

export const ROLE_LABEL: Record<ClientRole, string> = {
  academy: 'Centre de formation',
  star: 'Star de l\'équipe',
  starter: 'Titulaire',
  rotation: 'Rotation',
  bench: 'Remplaçant',
};

export function roleAt(gen: number, age: number, clubId: string): ClientRole {
  const diff = gen - getClub(clubId).avgGen;
  if (age <= 18 && diff < -6) return 'academy';
  if (diff >= 4) return 'star';
  if (diff >= -1) return 'starter';
  if (diff >= -6) return 'rotation';
  return 'bench';
}

export function clientRole(c: AgentClient): ClientRole {
  return roleAt(c.gen, c.age, c.clubId);
}

export function clientValue(c: AgentClient): number {
  return Math.round(playerValue(c.gen, c.age) * getLeague(getClub(c.clubId).leagueId).valueCoef);
}

function marketWage(c: Pick<AgentClient, 'gen' | 'clubId'>): number {
  return Math.round((playerWage(c.gen) * getLeague(getClub(c.clubId).leagueId).wageFactor) / 10) * 10;
}

// ---------------------------------------------------------------------------
// Offres, négociations
// ---------------------------------------------------------------------------

function commissionOf(offer: Pick<AgentOffer, 'fee' | 'weeklyWage'>, agency?: AgencyState): number {
  const feeShare = AGENT_FEE_SHARE + (agency ? staffLvl(agency, 'lawyer') * 0.005 : 0);
  return Math.round(offer.fee * feeShare + offer.weeklyWage * 52 * AGENT_WAGE_SHARE);
}

export function offerCommission(offer: AgentOffer, agency?: AgencyState): number {
  return commissionOf(offer, agency);
}

function makeOffer(ac: AfterCareerState, agency: AgencyState, c: AgentClient, rng: Rng, ambition = 0): AgentOffer | null {
  const current = getClub(c.clubId);
  const reach = 3 + skill(agency, 'network') + ambition;
  const candidates = CLUBS.filter((k) => k.id !== c.clubId && k.id !== c.loanFrom && k.avgGen >= c.gen - 8 && k.avgGen <= c.gen + reach && k.prestige >= current.prestige - 5);
  if (candidates.length === 0) return null;
  const club = rng.weighted(candidates, candidates.map((k) => k.prestige + ambition * 10));
  const fee = c.loanFrom ? 0 : Math.round((playerValue(c.gen, c.age) * rng.float(0.75, 1.15) * getLeague(club.leagueId).valueCoef) / 1000) * 1000;
  return {
    id: rng.id('ao'),
    clientId: c.id,
    clubId: club.id,
    fee,
    weeklyWage: Math.round((playerWage(c.gen) * getLeague(club.leagueId).wageFactor * rng.float(0.9, 1.25)) / 10) * 10,
    years: rng.int(3, 5),
    pushes: 0,
    expiresWeek: ac.week + 3,
  };
}

/** Nouvelles offres de clubs pour les clients (fenêtres de transferts). */
function generateOffers(ac: AfterCareerState, agency: AgencyState, rng: Rng): string[] {
  const notes: string[] = [];
  for (const c of agency.clients) {
    if (c.loanFrom || c.movedYear === ac.year || agency.offers.some((o) => o.clientId === c.id)) continue;
    const current = getClub(c.clubId);
    const form = ((c.rating ?? 6.5) - 6.5) / 10;
    const interest = clamp(0.05 + (c.gen - current.avgGen) / 80 + agency.reputation / 600 + skill(agency, 'network') * 0.02 + form, 0.02, 0.4);
    if (!rng.chance(interest)) continue;
    const offer = makeOffer(ac, agency, c, rng);
    if (!offer) continue;
    agency.offers.push(offer);
    notes.push(`${getClub(offer.clubId).name} veut ${c.name} (${money(offer.fee)}).`);
  }
  return notes;
}

/** Tu proposes toi-même ton client aux clubs (action). */
export function shopClient(career: Career, clientId: string, rng: Rng): string {
  const ac = career.afterCareer;
  const agency = ac?.agency;
  const c = agency?.clients.find((x) => x.id === clientId);
  if (!ac || !agency || !c) return '';
  if (!agentWindowOpen(ac.week)) return 'Les clubs ne recrutent que pendant les fenêtres de transferts.';
  if (c.loanFrom) return `${c.name} est prêté : il reviendra en fin de saison.`;
  if (c.movedYear === ac.year) return `${c.name} vient de changer de club : laisse-le s'installer.`;
  if (agency.offers.some((o) => o.clientId === c.id)) return `${c.name} a déjà une offre sur la table.`;
  if (!spendAction(agency)) return 'Plus d\'action disponible cette semaine.';
  const chance = clamp(0.35 + skill(agency, 'network') * 0.08 + agency.reputation / 300 + ((c.rating ?? 6.5) - 6.5) * 0.15, 0.1, 0.9);
  if (!rng.chance(chance)) return `Tu fais le tour des clubs pour ${c.name}… sans succès cette semaine.`;
  const offer = makeOffer(ac, agency, c, rng, 2);
  if (!offer) return `Aucun club adapté pour ${c.name}.`;
  agency.offers.push(offer);
  return `${getClub(offer.clubId).name} se positionne sur ${c.name} : ${money(offer.fee)}, ${money(offer.weeklyWage)}/sem.`;
}

/** Réponse à une offre : accepter, surenchérir ou refuser. */
export function answerOffer(career: Career, offerId: string, answer: 'accept' | 'push' | 'reject', rng: Rng): string {
  const ac = career.afterCareer;
  const agency = ac?.agency;
  const idx = agency?.offers.findIndex((o) => o.id === offerId) ?? -1;
  const offer = agency?.offers[idx];
  if (!ac || !agency || !offer) return '';
  const client = agency.clients.find((c) => c.id === offer.clientId);
  if (!client) {
    agency.offers.splice(idx, 1);
    return '';
  }
  const club = getClub(offer.clubId);
  if (answer === 'reject') {
    agency.offers.splice(idx, 1);
    if (club.prestige > getClub(client.clubId).prestige + 10) client.happiness = clamp(client.happiness - 12, 0, 100);
    return `Offre de ${club.name} refusée.`;
  }
  if (answer === 'push') {
    if (!spendAction(agency)) return 'Plus d\'action disponible cette semaine.';
    const chance = clamp(0.62 - offer.pushes * 0.22 + agency.reputation / 400 + skill(agency, 'negotiation') * 0.05 + staffLvl(agency, 'lawyer') * 0.04, 0.1, 0.9);
    offer.pushes++;
    if (rng.chance(chance)) {
      const boost = 1 + skill(agency, 'negotiation') * 0.02;
      offer.fee = Math.round((offer.fee * rng.float(1.08, 1.18) * boost) / 1000) * 1000;
      offer.weeklyWage = Math.round((offer.weeklyWage * rng.float(1.05, 1.12) * boost) / 10) * 10;
      return `${club.name} accepte de revoir son offre : ${money(offer.fee)} et ${money(offer.weeklyWage)}/sem.`;
    }
    agency.offers.splice(idx, 1);
    client.happiness = clamp(client.happiness - 8, 0, 100);
    return `${club.name} juge tes exigences excessives et se retire.`;
  }
  // Acceptation : transfert et commission
  return completeTransfer(career, ac, agency, client, offer);
}

/** Ce que le client pense d'une offre (selon sa priorité). */
export function offerAppeal(c: AgentClient, offer: AgentOffer): { delta: number; text: string } {
  const newRole = roleAt(c.gen, c.age, offer.clubId);
  const oldPrestige = getClub(c.clubId).prestige;
  const newPrestige = getClub(offer.clubId).prestige;
  switch (c.priority ?? 'money') {
    case 'playtime':
      return newRole === 'star' || newRole === 'starter' ? { delta: 15, text: `Il y serait ${ROLE_LABEL[newRole].toLowerCase()} : il adore.` } : { delta: -6, text: `Il craint d'y être ${ROLE_LABEL[newRole].toLowerCase()}.` };
    case 'prestige':
      return newPrestige >= oldPrestige + 8 ? { delta: 15, text: 'Un club plus prestigieux : son rêve.' } : newPrestige < oldPrestige ? { delta: -8, text: 'Un club moins prestigieux : il hésite.' } : { delta: 4, text: 'Un club de même standing.' };
    default:
      return offer.weeklyWage >= c.weeklyWage * 1.3 ? { delta: 15, text: 'Une belle augmentation : il signe des deux mains.' } : offer.weeklyWage < c.weeklyWage ? { delta: -8, text: 'Il gagnerait moins : il fait la moue.' } : { delta: 3, text: 'Un salaire correct.' };
  }
}

function completeTransfer(career: Career, ac: AfterCareerState, agency: AgencyState, client: AgentClient, offer: AgentOffer): string {
  const club = getClub(offer.clubId);
  const commission = commissionOf(offer, agency);
  const appeal = offerAppeal(client, offer);
  client.clubId = offer.clubId;
  client.loanFrom = null;
  client.movedYear = ac.year;
  client.weeklyWage = offer.weeklyWage;
  client.contractYears = offer.years;
  client.happiness = clamp(client.happiness + appeal.delta, 0, 100);
  client.earned += commission;
  agency.deals++;
  agency.reputation = clamp(agency.reputation + 0.5 + Math.min(3, offer.fee / 15_000_000), 0, 100);
  agency.offers = agency.offers.filter((o) => o.clientId !== client.id);
  if (agency.pro) {
    agency.pro.seasonDeals++;
    if (club.prestige >= 80) agency.pro.topClubDeal = true;
  }
  record(career, ac, 'transfers', commission, `Commission — transfert de ${client.name}`);
  return `Transfert bouclé : ${client.name} signe à ${club.name} (${money(offer.fee)}). Ta commission : ${money(commission)}.`;
}

/** Renégocier le contrat d'un client performant (une fois par saison). */
export function renegotiate(career: Career, clientId: string, rng: Rng): string {
  const ac = career.afterCareer;
  const agency = ac?.agency;
  const c = agency?.clients.find((x) => x.id === clientId);
  if (!ac || !agency || !c) return '';
  if (c.loanFrom) return `${c.name} est prêté : impossible de renégocier.`;
  if (c.renegotiated === ac.year) return `Tu as déjà renégocié le contrat de ${c.name} cette saison.`;
  const role = clientRole(c);
  if (role === 'academy' || role === 'bench') return `${c.name} doit d'abord s'imposer dans l'équipe.`;
  if (!spendAction(agency)) return 'Plus d\'action disponible cette semaine.';
  c.renegotiated = ac.year;
  const market = marketWage(c);
  const chance = clamp(0.4 + skill(agency, 'negotiation') * 0.06 + staffLvl(agency, 'lawyer') * 0.05 + ((c.rating ?? 6.5) - 6.5) * 0.25 + (role === 'star' ? 0.15 : 0) - (c.weeklyWage >= market * 1.1 ? 0.3 : 0), 0.05, 0.92);
  if (!rng.chance(chance)) {
    c.happiness = clamp(c.happiness - 3, 0, 100);
    return `${getClub(c.clubId).name} refuse de revaloriser ${c.name} pour l'instant.`;
  }
  const wage = Math.round((Math.max(c.weeklyWage, market) * rng.float(1.08, 1.25) * (1 + skill(agency, 'negotiation') * 0.02)) / 10) * 10;
  const years = Math.max(c.contractYears, 2) + 1;
  const commission = Math.round(wage * 52 * AGENT_WAGE_SHARE * 0.6);
  c.weeklyWage = wage;
  c.contractYears = years;
  c.happiness = clamp(c.happiness + (c.priority === 'money' ? 14 : 8), 0, 100);
  c.earned += commission;
  record(career, ac, 'renewals', commission, `Commission — prolongation de ${c.name}`);
  return `${c.name} prolonge jusqu'en ${ac.year + years} à ${money(wage)}/sem. Commission : ${money(commission)}.`;
}

/** Prêt d'un jeune qui ne joue pas (pendant une fenêtre). */
export function loanClient(career: Career, clientId: string, rng: Rng): string {
  const ac = career.afterCareer;
  const agency = ac?.agency;
  const c = agency?.clients.find((x) => x.id === clientId);
  if (!ac || !agency || !c) return '';
  if (!agentWindowOpen(ac.week)) return 'Les prêts se signent pendant les fenêtres de transferts.';
  if (c.loanFrom) return `${c.name} est déjà prêté.`;
  if (c.age > 23) return 'Les prêts concernent les joueurs de 23 ans ou moins.';
  const role = clientRole(c);
  if (role === 'star' || role === 'starter') return `${c.name} joue déjà : inutile de le prêter.`;
  if (!spendAction(agency)) return 'Plus d\'action disponible cette semaine.';
  const pool = CLUBS.filter((k) => k.id !== c.clubId && k.avgGen >= c.gen - 4 && k.avgGen <= c.gen + 1);
  if (pool.length === 0) return 'Aucun club ne peut l\'accueillir.';
  const club = rng.pick(pool);
  c.loanFrom = c.clubId;
  c.clubId = club.id;
  c.movedYear = ac.year;
  c.happiness = clamp(c.happiness + 8, 0, 100);
  const commission = Math.round(c.weeklyWage * 52 * AGENT_WAGE_SHARE * 0.3);
  if (commission > 0) {
    c.earned += commission;
    record(career, ac, 'transfers', commission, `Commission — prêt de ${c.name}`);
  }
  return `${c.name} est prêté à ${club.name} pour la saison : il y sera ${ROLE_LABEL[clientRole(c)].toLowerCase()}.`;
}

// ---------------------------------------------------------------------------
// Agence : staff, bureaux, compétences
// ---------------------------------------------------------------------------

export function staffHireCost(agency: AgencyState, role: AgentStaffRole): number {
  return AGENT_STAFF[role].weekly * (staffLvl(agency, role) + 1) * 8;
}

export function hireAgentStaff(career: Career, role: AgentStaffRole): string {
  const ac = career.afterCareer;
  const agency = ac?.agency;
  const pro = ensureAgency(ac);
  if (!ac || !agency || !pro) return '';
  const lvl = staffLvl(agency, role);
  if (lvl >= AGENT_STAFF_MAX) return 'Niveau maximal atteint.';
  const cost = staffHireCost(agency, role);
  if (career.finances.balance < cost) return 'Fonds personnels insuffisants.';
  record(career, ac, 'costs', -cost, `Recrutement — ${AGENT_STAFF[role].label}`);
  pro.staff[role] = lvl + 1;
  return `${AGENT_STAFF[role].label} niveau ${lvl + 1} recruté.`;
}

export function upgradeOffice(career: Career): string {
  const ac = career.afterCareer;
  const agency = ac?.agency;
  const pro = ensureAgency(ac);
  if (!ac || !agency || !pro) return '';
  if (pro.office >= 4) return 'Tu occupes déjà un siège international.';
  const next = getOffice(pro.office + 1);
  if (career.finances.balance < next.cost) return 'Fonds personnels insuffisants.';
  record(career, ac, 'costs', -next.cost, `Emménagement — ${next.label}`);
  pro.office = next.level;
  agency.reputation = clamp(agency.reputation + 2, 0, 100);
  return `${next.label} : jusqu'à ${next.maxClients} clients et ${next.actions} actions par semaine.`;
}

export function agencyWeeklyCost(agency: AgencyState): number {
  const pro = agency.pro;
  if (!pro) return 0;
  const staff = (Object.keys(pro.staff) as AgentStaffRole[]).reduce((s, r) => s + AGENT_STAFF[r].weekly * (pro.staff[r] ?? 0), 0);
  return getOffice(pro.office).weekly + staff;
}

export function spendAgentSkill(career: Career, s: AgentSkill): string {
  const pro = ensureAgency(career.afterCareer);
  if (!pro) return '';
  if (pro.skillPoints <= 0) return 'Aucun point disponible.';
  if (pro.skills[s] >= AGENT_SKILL_MAX) return 'Compétence au maximum.';
  pro.skills[s]++;
  pro.skillPoints--;
  return `${AGENT_SKILLS[s].label} niveau ${pro.skills[s]}.`;
}

// ---------------------------------------------------------------------------
// Objectifs
// ---------------------------------------------------------------------------

function setupAgentObjectives(agency: AgencyState, rng?: Rng): void {
  const pro = agency.pro;
  if (!pro) return;
  const target = Math.round(Math.max(80_000, agency.reputation * agency.reputation * 400) / 10_000) * 10_000;
  const pool: AgentObjective[] = [
    { kind: 'deals', label: `Boucler ${2 + Math.floor(agency.reputation / 25)} transferts`, target: 2 + Math.floor(agency.reputation / 25) },
    { kind: 'gem', label: 'Signer une pépite (potentiel 82+)', target: 1 },
    { kind: 'topclub', label: 'Placer un client dans un grand club (prestige 80+)', target: 1 },
    { kind: 'caps', label: 'Voir un client appelé en sélection', target: 1 },
    { kind: 'happy', label: 'Satisfaction moyenne des clients ≥ 65', target: 65 },
  ];
  const picks: AgentObjective[] = [{ kind: 'earnings', label: `Générer ${money(target)} de commissions`, target }];
  const order = rng ? rng.shuffle(pool) : pool;
  for (const p of order) {
    if (picks.length >= 3) break;
    picks.push(p);
  }
  pro.objectives = picks;
}

export function agentObjectiveProgress(agency: AgencyState, o: AgentObjective): { done: boolean; text: string } {
  const pro = agency.pro;
  if (!pro) return { done: false, text: '—' };
  switch (o.kind) {
    case 'earnings': {
      const e = pro.ledger.transfers + pro.ledger.renewals + pro.ledger.endorsements;
      return { done: e >= o.target, text: `${Math.round((e / Math.max(1, o.target)) * 100)} %` };
    }
    case 'deals':
      return { done: pro.seasonDeals >= o.target, text: `${pro.seasonDeals}/${o.target}` };
    case 'gem':
      return { done: pro.gemSigned, text: pro.gemSigned ? 'fait' : 'à faire' };
    case 'topclub':
      return { done: pro.topClubDeal, text: pro.topClubDeal ? 'fait' : 'à faire' };
    case 'caps':
      return { done: pro.seasonCaps >= 1, text: `${pro.seasonCaps} sélection(s)` };
    case 'happy': {
      const avg = agency.clients.length > 0 ? Math.round(agency.clients.reduce((s, c) => s + c.happiness, 0) / agency.clients.length) : 0;
      return { done: agency.clients.length > 0 && avg >= o.target, text: `${avg}/100` };
    }
  }
}

// ---------------------------------------------------------------------------
// Événements (décisions d'agent)
// ---------------------------------------------------------------------------

function ev(rng: Rng, e: Omit<CoachEvent, 'uid'>): CoachEvent {
  return { uid: rng.id('aev'), ...e };
}

function maybeAgentEvent(ac: AfterCareerState, agency: AgencyState, rng: Rng): CoachEvent | null {
  const pro = agency.pro;
  if (!pro || pro.event || ac.week < 2 || agency.clients.length === 0) return null;
  if (!rng.chance(0.2)) return null;
  const clients = rng.shuffle(agency.clients);
  const makers: Array<() => CoachEvent | null> = [
    () => {
      const c = clients.find((x) => x.happiness < 55 && x.gen >= 65);
      if (!c) return null;
      return ev(rng, {
        kind: 'poach',
        title: `${pro.rival} tourne autour de ${c.name}`,
        text: `Une agence concurrente promet monts et merveilles à ${c.name} (satisfaction ${Math.round(c.happiness)}/100).`,
        playerId: c.id,
        amount: Math.round(c.weeklyWage * 4),
        options: [
          { id: 'bonus', label: `Lui verser une prime (${money(Math.round(c.weeklyWage * 4))})`, hint: 'Satisfaction +20' },
          { id: 'talk', label: 'Une longue discussion', hint: 'Satisfaction +8, il peut partir quand même' },
          { id: 'let', label: 'Le laisser partir', hint: 'Il quitte l\'agence' },
        ],
      });
    },
    () => {
      const c = clients.find((x) => x.priority === 'playtime' && (clientRole(x) === 'bench' || clientRole(x) === 'rotation') && !x.loanFrom && x.movedYear !== ac.year && x.age >= 18);
      if (!c) return null;
      return ev(rng, {
        kind: 'wants_out',
        title: `${c.name} veut jouer`,
        text: `${c.name} ne supporte plus le banc à ${getClub(c.clubId).name}. Il attend une solution.`,
        playerId: c.id,
        options: [
          { id: 'find', label: 'Lui trouver un club', hint: agentWindowOpen(ac.week) ? 'Une offre arrive' : 'Une offre arrivera au prochain mercato' },
          { id: 'stay', label: 'Le convaincre de se battre', hint: 'Satisfaction incertaine' },
        ],
      });
    },
    () => {
      const c = clients.find((x) => x.gen >= 72 && (x.endorsements?.length ?? 0) < 2);
      if (!c) return null;
      const weekly = Math.round(Math.max(500, (c.gen - 68) * 280 + (c.caps ?? 0) * 40 + (clientRole(c) === 'star' ? 2_000 : 0)) * (1 + staffLvl(agency, 'media') * 0.12) / 100) * 100;
      const brand = rng.pick(ENDORSEMENT_BRANDS);
      return ev(rng, {
        kind: 'endorsement',
        title: `${brand} veut ${c.name}`,
        text: `La marque propose un contrat d'image de ${money(weekly)}/sem. sur 2 ans. Tu touches ${Math.round(ENDORSEMENT_SHARE * 100)} %.`,
        playerId: c.id,
        clubId: brand,
        amount: weekly,
        options: [
          { id: 'accept', label: 'Signer', hint: `+${money(weekly * ENDORSEMENT_SHARE)}/sem. pour toi` },
          { id: 'push', label: 'Négocier (+30 %)', hint: 'La marque peut se retirer' },
          { id: 'refuse', label: 'Refuser', hint: 'Rien ne change' },
        ],
      });
    },
    () => {
      const c = clients.find((x) => x.age >= 18);
      if (!c) return null;
      return ev(rng, {
        kind: 'scandal',
        title: `${c.name} fait la une`,
        text: `Une vidéo de ${c.name} en soirée circule sur les réseaux. Son club est furieux.`,
        playerId: c.id,
        amount: 25_000,
        options: [
          { id: 'pr', label: 'Gestion de crise (25 000 €)', hint: staffLvl(agency, 'media') > 0 ? 'Ton chargé d\'image réduit le coût' : 'Image préservée' },
          { id: 'silence', label: 'Faire le dos rond', hint: 'Réputation de l\'agence en baisse' },
        ],
      });
    },
    () => {
      const c = clients.find((x) => (x.injuredWeeks ?? 0) >= 3);
      if (!c) return null;
      const cost = Math.round((15_000 + c.gen * 300) / 1000) * 1000;
      return ev(rng, {
        kind: 'rehab',
        title: `${c.name} blessé`,
        text: `${c.name} est arrêté ${c.injuredWeeks} semaines. Un centre de rééducation privé pourrait accélérer son retour.`,
        playerId: c.id,
        amount: cost,
        options: [
          { id: 'pay', label: `Payer le centre (${money(cost)})`, hint: 'Retour deux fois plus rapide, satisfaction +10' },
          { id: 'club', label: 'Faire confiance au club', hint: 'Rien ne change' },
        ],
      });
    },
    () => {
      if (!agentWindowOpen(ac.week)) return null;
      const c = clients.find((x) => !x.loanFrom && x.movedYear !== ac.year && x.gen >= 62 && !agency.offers.some((o) => o.clientId === x.id));
      if (!c) return null;
      const group = getPositionInfo(c.position).group;
      const club = rng.pick(CLUBS.filter((k) => k.avgGen >= c.gen - 6 && k.avgGen <= c.gen + 2 && k.id !== c.clubId));
      if (!club) return null;
      return ev(rng, {
        kind: 'club_request',
        title: `${club.name} cherche ${group === 'ATT' ? 'un attaquant' : group === 'MIL' ? 'un milieu' : group === 'DEF' ? 'un défenseur' : 'un gardien'}`,
        text: `Le directeur sportif t'appelle : « Tu as quelqu'un pour nous ? » ${c.name} correspondrait au profil.`,
        playerId: c.id,
        clubId: club.id,
        options: [
          { id: 'propose', label: `Proposer ${c.name}`, hint: 'Une offre arrive aussitôt' },
          { id: 'no', label: 'Personne pour l\'instant', hint: 'Rien ne change' },
        ],
      });
    },
    () => {
      const p = agency.prospects.find((x) => x.potential >= 80);
      if (!p) return null;
      return ev(rng, {
        kind: 'parents',
        title: `La famille de ${p.name} hésite`,
        text: `Plusieurs agences courtisent ${p.name}. Ses parents demandent une prime de signature doublée (${money(p.signingBonus * 2)}).`,
        playerId: p.id,
        amount: p.signingBonus * 2,
        options: [
          { id: 'pay', label: 'Payer', hint: 'Il signe à coup sûr' },
          { id: 'refuse', label: 'Refuser', hint: 'Il signe ailleurs' },
        ],
      });
    },
    () => {
      const c = clients.find((x) => x.contractYears <= 1 && !x.loanFrom && clientRole(x) !== 'academy');
      if (!c) return null;
      const wage = Math.round((marketWage(c) * rng.float(1, 1.2)) / 10) * 10;
      return ev(rng, {
        kind: 'renewal_offer',
        title: `${getClub(c.clubId).name} veut prolonger ${c.name}`,
        text: `Le club propose ${money(wage)}/sem. sur 3 ans (actuellement ${money(c.weeklyWage)}).`,
        playerId: c.id,
        amount: wage,
        options: [
          { id: 'accept', label: 'Accepter', hint: `Commission ≈ ${money(wage * 52 * AGENT_WAGE_SHARE * 0.6)}` },
          { id: 'push', label: 'Demander plus (+15 %)', hint: 'Le club peut se braquer' },
          { id: 'refuse', label: 'Refuser : tester le marché', hint: 'Il sera libre en fin de saison' },
        ],
      });
    },
    () => {
      const c = clients.filter((x) => x.gen >= 70 && !x.loanFrom).sort((a, b) => b.gen - a.gen)[0];
      if (!c) return null;
      return ev(rng, {
        kind: 'journalist',
        title: 'Un journaliste t\'appelle',
        text: `Il veut savoir si ${c.name} est sur le départ. Une rumeur bien placée peut faire monter les enchères…`,
        playerId: c.id,
        options: [
          { id: 'leak', label: 'Laisser fuiter un intérêt étranger', hint: 'Plus d\'offres, réputation en baisse si démenti' },
          { id: 'deny', label: 'Démentir', hint: 'Le club apprécie' },
        ],
      });
    },
  ];
  for (const make of rng.shuffle(makers)) {
    const e = make();
    if (e) return e;
  }
  return null;
}

export function answerAgentEvent(career: Career, optionId: string, rng: Rng): string {
  const ac = career.afterCareer;
  const agency = ac?.agency;
  const pro = agency?.pro;
  const e = pro?.event;
  if (!ac || !agency || !pro || !e) return '';
  pro.event = null;
  const c = e.playerId ? agency.clients.find((x) => x.id === e.playerId) : undefined;
  const amount = e.amount ?? 0;
  switch (e.kind) {
    case 'poach': {
      if (!c) return '';
      if (optionId === 'bonus') {
        if (career.finances.balance < amount) return 'Fonds insuffisants.';
        record(career, ac, 'costs', -amount, `Prime de fidélité — ${c.name}`);
        c.happiness = clamp(c.happiness + 20, 0, 100);
        return `${c.name} apprécie le geste et reste.`;
      }
      if (optionId === 'talk') {
        c.happiness = clamp(c.happiness + 8 + skill(agency, 'charisma') * 2, 0, 100);
        if (rng.chance(0.3 - skill(agency, 'charisma') * 0.05)) return releaseClient(career, c.id).replace('Tu mets fin à ta collaboration avec', `Malgré tout, ${pro.rival} récupère`);
        return `${c.name} te renouvelle sa confiance.`;
      }
      return `${c.name} rejoint ${pro.rival}. ${releaseClient(career, c.id)}`;
    }
    case 'wants_out': {
      if (!c) return '';
      if (optionId === 'find') {
        if (agentWindowOpen(ac.week)) {
          const offer = makeOffer(ac, agency, c, rng, -2);
          if (offer) {
            agency.offers.push(offer);
            c.happiness = clamp(c.happiness + 6, 0, 100);
            return `${getClub(offer.clubId).name} est intéressé par ${c.name} : regarde l'onglet Offres.`;
          }
        }
        c.happiness = clamp(c.happiness + 3, 0, 100);
        return `Tu promets à ${c.name} une solution au prochain mercato.`;
      }
      c.happiness = clamp(c.happiness + (rng.chance(0.5) ? 6 : -8), 0, 100);
      return `${c.name} accepte de se battre pour sa place… pour l'instant.`;
    }
    case 'endorsement': {
      if (!c || optionId === 'refuse') return 'Proposition déclinée.';
      let weekly = amount;
      if (optionId === 'push') {
        if (!rng.chance(0.5 + skill(agency, 'negotiation') * 0.06 + staffLvl(agency, 'media') * 0.05)) return `${e.clubId} se retire.`;
        weekly = Math.round((amount * 1.3) / 100) * 100;
      }
      c.endorsements = [...(c.endorsements ?? []), { brand: e.clubId ?? 'Marque', weekly, years: 2 }];
      c.happiness = clamp(c.happiness + 6, 0, 100);
      return `${c.name} devient l'égérie de ${e.clubId} (${money(weekly)}/sem.).`;
    }
    case 'scandal': {
      if (!c) return '';
      if (optionId === 'pr') {
        const cost = Math.round(amount * (1 - staffLvl(agency, 'media') * 0.25));
        record(career, ac, 'costs', -cost, `Gestion de crise — ${c.name}`);
        c.happiness = clamp(c.happiness + 5, 0, 100);
        return 'Ton équipe éteint l\'incendie médiatique.';
      }
      agency.reputation = clamp(agency.reputation - 3, 0, 100);
      c.endorsements = (c.endorsements ?? []).slice(1);
      return 'L\'affaire enfle : un sponsor se retire et ta réputation en pâtit.';
    }
    case 'rehab': {
      if (!c) return '';
      if (optionId === 'pay') {
        if (career.finances.balance < amount) return 'Fonds insuffisants.';
        record(career, ac, 'costs', -amount, `Rééducation — ${c.name}`);
        c.injuredWeeks = Math.ceil((c.injuredWeeks ?? 0) / 2);
        c.happiness = clamp(c.happiness + 10, 0, 100);
        return `${c.name} reviendra dans ${c.injuredWeeks} semaine(s).`;
      }
      return 'Le staff médical du club s\'en occupe.';
    }
    case 'club_request': {
      if (!c || optionId !== 'propose') return 'Tu n\'as personne à proposer.';
      const club = getClub(e.clubId ?? c.clubId);
      const fee = Math.round((playerValue(c.gen, c.age) * rng.float(0.95, 1.2) * getLeague(club.leagueId).valueCoef) / 1000) * 1000;
      agency.offers.push({
        id: rng.id('ao'),
        clientId: c.id,
        clubId: club.id,
        fee,
        weeklyWage: Math.round((playerWage(c.gen) * getLeague(club.leagueId).wageFactor * rng.float(1, 1.25)) / 10) * 10,
        years: rng.int(3, 5),
        pushes: 0,
        expiresWeek: ac.week + 3,
      });
      return `${club.name} fait une offre pour ${c.name} : ${money(fee)}.`;
    }
    case 'parents': {
      const idx = agency.prospects.findIndex((x) => x.id === e.playerId);
      const p = agency.prospects[idx];
      if (!p) return '';
      agency.prospects.splice(idx, 1);
      if (optionId !== 'pay') return `${p.name} signe avec ${pro.rival}.`;
      if (career.finances.balance < amount) return 'Fonds insuffisants : la famille se tourne vers une autre agence.';
      if (agency.clients.length >= maxClients(agency)) return 'Tes bureaux sont pleins : impossible de l\'accueillir.';
      record(career, ac, 'costs', -amount, `Prime de signature — ${p.name}`);
      agency.clients.push(newClient(p, rng, ac.year));
      if (p.potential >= 82) pro.gemSigned = true;
      return `${p.name} rejoint ton agence !`;
    }
    case 'renewal_offer': {
      if (!c) return '';
      if (optionId === 'refuse') {
        c.contractYears = Math.min(c.contractYears, 1);
        return `${c.name} ira au bout de son contrat.`;
      }
      let wage = amount;
      if (optionId === 'push') {
        if (!rng.chance(0.5 + skill(agency, 'negotiation') * 0.06 + staffLvl(agency, 'lawyer') * 0.05)) {
          c.happiness = clamp(c.happiness - 4, 0, 100);
          return `${getClub(c.clubId).name} retire son offre.`;
        }
        wage = Math.round((amount * 1.15) / 10) * 10;
      }
      const commission = Math.round(wage * 52 * AGENT_WAGE_SHARE * 0.6);
      c.weeklyWage = wage;
      c.contractYears = 3;
      c.happiness = clamp(c.happiness + 8, 0, 100);
      c.earned += commission;
      record(career, ac, 'renewals', commission, `Commission — prolongation de ${c.name}`);
      return `${c.name} prolonge (${money(wage)}/sem.). Commission : ${money(commission)}.`;
    }
    case 'journalist': {
      if (!c) return '';
      if (optionId === 'leak') {
        if (rng.chance(0.35)) {
          agency.reputation = clamp(agency.reputation - 4, 0, 100);
          return 'La rumeur est démentie par tous : ta crédibilité en prend un coup.';
        }
        c.rating = Math.min(8.5, (c.rating ?? 6.5) + 0.4);
        return `La rumeur enflamme le mercato : ${c.name} attire les regards.`;
      }
      agency.reputation = clamp(agency.reputation + 1, 0, 100);
      return 'Démenti propre : les clubs apprécient ton sérieux.';
    }
  }
  return '';
}

// ---------------------------------------------------------------------------
// Semaine
// ---------------------------------------------------------------------------

const GOAL_RATE: Record<string, number> = { ATT: 0.42, MIL: 0.15, DEF: 0.04, GK: 0 };
const ASSIST_RATE: Record<string, number> = { ATT: 0.2, MIL: 0.22, DEF: 0.06, GK: 0.01 };
const APP_CHANCE: Record<ClientRole, number> = { academy: 0, star: 0.95, starter: 0.85, rotation: 0.5, bench: 0.15 };
const DEV_FACTOR: Record<ClientRole, number> = { academy: 1, star: 1.25, starter: 1.2, rotation: 0.95, bench: 0.6 };

/** Semaine de l'agence : matchs des clients, progression, offres, sponsoring, frais. */
export function weeklyAgency(career: Career, rng: Rng): Note[] {
  const ac = career.afterCareer;
  const agency = ac?.agency;
  if (!ac || !agency) return [];
  const pro = ensureAgency(ac, rng);
  const out: Note[] = [];
  agency.actionsLeft = actionsPerWeek(agency);
  const matchWeek = ac.week >= 3 && ac.week <= ac.seasonWeeks - 1;
  const intl = INTERNATIONAL_WEEKS.includes(ac.week);
  let endorsementIncome = 0;
  const highlights: string[] = [];
  for (const c of agency.clients) {
    const role = clientRole(c);
    const diff = c.gen - getClub(c.clubId).avgGen;
    // Match de la semaine
    if ((c.injuredWeeks ?? 0) > 0) c.injuredWeeks = (c.injuredWeeks ?? 0) - 1;
    else if (matchWeek && rng.chance(APP_CHANCE[role])) {
      c.apps = (c.apps ?? 0) + 1;
      const group = getPositionInfo(c.position).group;
      const scoring = 1 + diff / 25;
      let goals = 0;
      if (rng.chance((GOAL_RATE[group] ?? 0.1) * scoring)) goals++;
      if (rng.chance((GOAL_RATE[group] ?? 0.1) * scoring * 0.25)) goals++;
      c.goals = (c.goals ?? 0) + goals;
      if (rng.chance((ASSIST_RATE[group] ?? 0.1) * scoring)) c.assists = (c.assists ?? 0) + 1;
      const rating = clamp(6.4 + diff / 14 + goals * 0.8 + rng.normal(0, 0.55), 4, 10);
      c.rating = Math.round(((c.rating ?? 6.5) * 0.8 + rating * 0.2) * 100) / 100;
      if (goals >= 2) highlights.push(`doublé de ${c.name}`);
      if (rng.chance(0.012)) {
        c.injuredWeeks = rng.int(1, 8);
        out.push({ text: `${c.name} se blesse (${c.injuredWeeks} sem.).`, tone: 'bad' });
      }
    }
    // Progression
    const youth = c.age <= 20 ? 1.4 : c.age <= 24 ? 1 : c.age <= 29 ? 0.3 : -0.6;
    const dev = DEV_FACTOR[role] * (1 + staffLvl(agency, 'mentor') * 0.08);
    c.gen = clamp(c.gen + (youth > 0 ? (c.potential - c.gen) * 0.006 * youth * dev : youth * 0.05), 30, c.potential);
    // Satisfaction
    let h = -0.35 + staffLvl(agency, 'mentor') * 0.08 + skill(agency, 'charisma') * 0.05;
    if (c.priority === 'playtime' && (role === 'bench' || role === 'rotation')) h -= 0.6;
    if (c.priority === 'money' && c.weeklyWage < marketWage(c) * 0.8 && role !== 'academy') h -= 0.4;
    if (c.priority === 'prestige' && getClub(c.clubId).prestige < 60 && c.gen >= 74) h -= 0.4;
    if (role === 'star' || role === 'starter') h += 0.2;
    c.happiness = clamp(c.happiness + h, 0, 100);
    // Sélection nationale
    if (intl && (c.injuredWeeks ?? 0) === 0 && c.gen >= 76 && c.age >= 18) {
      const first = (c.caps ?? 0) === 0;
      c.caps = (c.caps ?? 0) + rng.int(1, 2);
      c.happiness = clamp(c.happiness + 3, 0, 100);
      agency.reputation = clamp(agency.reputation + 0.3, 0, 100);
      if (pro) pro.seasonCaps++;
      if (first) out.push({ text: `Première sélection nationale pour ${c.name} !`, tone: 'good' });
    }
    // Sponsors du client
    for (const s of c.endorsements ?? []) endorsementIncome += s.weekly * ENDORSEMENT_SHARE;
  }
  for (const p of agency.prospects) p.gen = clamp(p.gen + (p.potential - p.gen) * 0.004, 30, p.potential);
  if (endorsementIncome > 0) {
    record(career, ac, 'endorsements', Math.round(endorsementIncome), 'Commissions de sponsoring (clients)');
    for (const c of agency.clients) c.earned += Math.round((c.endorsements ?? []).reduce((s, x) => s + x.weekly, 0) * ENDORSEMENT_SHARE);
  }
  const cost = agencyWeeklyCost(agency);
  if (cost > 0) record(career, ac, 'costs', -cost, 'Frais de l\'agence (bureaux, staff)');
  const expired = agency.offers.filter((o) => o.expiresWeek < ac.week);
  if (expired.length > 0) out.push({ text: `${expired.length} offre(s) expirée(s) faute de réponse.`, tone: 'bad' });
  agency.offers = agency.offers.filter((o) => o.expiresWeek >= ac.week);
  if (agentWindowOpen(ac.week)) for (const text of generateOffers(ac, agency, rng)) out.push({ text, tone: 'good' });
  if (pro) {
    pro.report = [
      matchWeek ? `${agency.clients.filter((c) => (c.apps ?? 0) > 0).length} client(s) ont du temps de jeu cette saison.${highlights.length > 0 ? ` Cette semaine : ${highlights.slice(0, 3).join(', ')}.` : ''}` : 'Pas de match cette semaine.',
      intl ? 'Trêve internationale.' : `Prochaine fenêtre : ${agentWindowOpen(ac.week) ? 'ouverte maintenant' : ac.week < 20 ? 'semaine 20' : 'été prochain'}.`,
    ];
    if (!pro.event) {
      pro.event = maybeAgentEvent(ac, agency, rng);
      if (pro.event) out.push({ text: `Décision : ${pro.event.title}.`, tone: 'neutral' });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Fin de saison
// ---------------------------------------------------------------------------

/** Fin de saison : bilan, distinctions, vieillissement, prolongations, prêts. */
export function endSeasonAgency(career: Career, rng: Rng): string[] {
  const ac = career.afterCareer;
  const agency = ac?.agency;
  if (!ac || !agency) return [];
  const pro = ensureAgency(ac, rng);
  const notes: string[] = [];
  // Bilan & distinctions (avant le vieillissement)
  if (pro) {
    const done = pro.objectives.filter((o) => agentObjectiveProgress(agency, o).done);
    const earnings = pro.ledger.transfers + pro.ledger.renewals + pro.ledger.endorsements;
    const young = agency.clients.filter((c) => c.age <= 21 && c.gen >= 80 && !(c.awards ?? []).some((x) => x.startsWith('Golden Boy'))).sort((a, b) => b.gen - a.gen)[0];
    let award = false;
    if (young) {
      young.awards = [...(young.awards ?? []), `Golden Boy ${ac.year}`];
      pro.awards.push(`Golden Boy ${ac.year} : ${young.name}`);
      agency.reputation = clamp(agency.reputation + 4, 0, 100);
      notes.push(`${young.name} remporte le Golden Boy !`);
      award = true;
    }
    const best = agency.clients.filter((c) => c.gen >= 90).sort((a, b) => b.gen - a.gen)[0];
    if (best) {
      best.awards = [...(best.awards ?? []), `Ballon d'Or ${ac.year}`];
      pro.awards.push(`Ballon d'Or ${ac.year} : ${best.name}`);
      agency.reputation = clamp(agency.reputation + 6, 0, 100);
      notes.push(`${best.name} remporte le Ballon d'Or ! Ton agence est sur toutes les lèvres.`);
      award = true;
    }
    if (earnings >= 3_000_000 && agency.reputation >= 60) {
      pro.awards.push(`Agent de l'année ${ac.year}`);
      notes.push('Tu es élu agent de l\'année !');
      award = true;
    }
    const points = 1 + (done.length >= 2 ? 1 : 0) + (award ? 1 : 0);
    pro.skillPoints += points;
    agency.reputation = clamp(agency.reputation + done.length, 0, 100);
    notes.push(`Objectifs remplis : ${done.length}/${pro.objectives.length}. +${points} point(s) de compétence d'agent.`);
    pro.history = [...pro.history, { year: ac.year, earnings, deals: pro.seasonDeals, clients: agency.clients.length, reputation: Math.round(agency.reputation) }].slice(-20);
    pro.lastLedger = { ...pro.ledger };
    pro.ledger = emptyLedger();
    pro.seasonDeals = 0;
    pro.gemSigned = false;
    pro.topClubDeal = false;
    pro.seasonCaps = 0;
  }
  const keep: AgentClient[] = [];
  for (const c of agency.clients) {
    c.age++;
    c.contractYears--;
    c.apps = 0;
    c.goals = 0;
    c.assists = 0;
    c.endorsements = (c.endorsements ?? []).map((s) => ({ ...s, years: s.years - 1 })).filter((s) => s.years > 0);
    if (c.loanFrom) {
      notes.push(`${c.name} revient de prêt à ${getClub(c.loanFrom).shortName}.`);
      c.clubId = c.loanFrom;
      c.loanFrom = null;
      c.contractYears = Math.max(1, c.contractYears);
    }
    if (c.age >= 36) {
      notes.push(`${c.name} prend sa retraite.`);
      continue;
    }
    if (c.happiness < 20) {
      notes.push(`${c.name}, mécontent, quitte ton agence.`);
      continue;
    }
    if (c.contractYears <= 0) {
      const wage = marketWage(c);
      const commission = Math.round(wage * 52 * AGENT_WAGE_SHARE);
      c.weeklyWage = wage;
      c.contractYears = rng.int(2, 4);
      c.earned += commission;
      record(career, ac, 'renewals', commission, `Commission — prolongation de ${c.name}`);
      notes.push(`${c.name} prolonge à ${getClub(c.clubId).shortName} (commission ${money(commission)}).`);
    }
    keep.push(c);
  }
  agency.clients = keep;
  agency.prospects = agency.prospects.filter((p) => p.age < 18).map((p) => ({ ...p, age: p.age + 1 }));
  const avgGen = keep.length > 0 ? keep.reduce((s, c) => s + c.gen, 0) / keep.length : 0;
  agency.reputation = clamp(agency.reputation + (keep.length > 0 ? (avgGen - 62) / 10 : -1), 5, 100);
  setupAgentObjectives(agency, rng);
  return notes;
}

/** Valeur de marché totale du portefeuille de clients. */
export function portfolioValue(agency: AgencyState): number {
  return agency.clients.reduce((s, c) => s + clientValue(c), 0);
}

export function agencyBlocked(ac: AfterCareerState): boolean {
  return ac.mode === 'agent' && !!ac.agency?.pro?.event;
}

export { AGENT_SKILLS, AGENT_STAFF };
