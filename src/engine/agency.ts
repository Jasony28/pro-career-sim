import type { AfterCareerState, AgencyState, AgentClient, AgentOffer, AgentProspect, Career } from '../store/types';
import { CLUBS, getClub } from '../data/clubs';
import { getLeague, LEAGUES } from '../data/leagues';
import { AGENT_ACTIONS_PER_WEEK, AGENT_FEE_SHARE, AGENT_MAX_CLIENTS, AGENT_WAGE_SHARE, SCOUT_REGIONS } from '../data/afterCareer';
import { addTransaction } from './finance';
import { legendScore } from './awards';
import { playerValue, playerWage } from './management';
import { clamp, Rng } from './random';
import { generatePersonName } from './squad';
import type { Position } from '../store/types';

// ============================================================================
// Mode Agent (v3) : dénicher des pépites de 16 ans, négocier, toucher des commissions.
// ============================================================================

const POSITIONS: Position[] = ['G', 'DG', 'DD', 'DC', 'MDC', 'MC', 'MOC', 'AG', 'AD', 'BU'];
/** Fenêtres de transferts du mode agent (semaines). */
export const AGENT_WINDOWS: Array<[number, number]> = [
  [1, 6],
  [20, 23],
];

export function agentWindowOpen(week: number): boolean {
  return AGENT_WINDOWS.some(([a, b]) => week >= a && week <= b);
}

export function createAgency(career: Career): AgencyState {
  return {
    name: `${career.player.lastName} Sports Management`,
    reputation: clamp(Math.round(15 + legendScore(career) / 25), 15, 60),
    clients: [],
    prospects: [],
    offers: [],
    actionsLeft: AGENT_ACTIONS_PER_WEEK,
    earnings: 0,
    deals: 0,
  };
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

/** Mission de scouting dans une région : découvre 1 à 3 jeunes de 16 ans. */
export function scoutRegion(career: Career, regionId: string, rng: Rng): string {
  const ac = career.afterCareer;
  const agency = ac?.agency;
  const region = SCOUT_REGIONS.find((r) => r.id === regionId);
  if (!ac || !agency || !region) return '';
  if (career.finances.balance < region.cost) return 'Fonds personnels insuffisants pour cette mission.';
  if (!spendAction(agency)) return 'Plus d\'action disponible cette semaine.';
  career.finances = addTransaction(career.finances, { season: ac.year, week: ac.week, label: `Mission de scouting — ${region.label}`, amount: -region.cost, category: 'divers' });
  const found = rng.int(1, 3);
  const names: string[] = [];
  for (let i = 0; i < found; i++) {
    const nation = rng.pick(region.nations);
    const n = generatePersonName(nation, rng);
    const potential = clamp(Math.round(68 + region.talent * 4 + rng.normal(0, 7)), 62, 96);
    const prospect: AgentProspect = {
      id: rng.id('pr'),
      name: `${n.firstName} ${n.lastName}`,
      age: 16,
      position: rng.pick(POSITIONS),
      nationality: nation,
      clubId: youthClub(nation, rng),
      gen: clamp(Math.round(potential * 0.6 + rng.int(-4, 4)), 42, 66),
      potential,
      scouted: 0,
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
  p.scouted++;
  const [lo, hi] = potentialRange(p);
  return `${p.name} observé : potentiel estimé ${lo === hi ? lo : `${lo}–${hi}`}.`;
}

/** Chance de convaincre un jeune de signer avec l'agence. */
export function signChance(agency: AgencyState, p: AgentProspect): number {
  return clamp(0.55 + (agency.reputation - (p.potential - 50)) / 80, 0.1, 0.95);
}

export function signProspect(career: Career, prospectId: string, rng: Rng): string {
  const ac = career.afterCareer;
  const agency = ac?.agency;
  const idx = agency?.prospects.findIndex((x) => x.id === prospectId) ?? -1;
  const p = agency?.prospects[idx];
  if (!ac || !agency || !p) return '';
  if (agency.clients.length >= AGENT_MAX_CLIENTS) return `Ton agence ne peut pas gérer plus de ${AGENT_MAX_CLIENTS} clients.`;
  if (career.finances.balance < p.signingBonus) return 'Fonds personnels insuffisants pour la prime de signature.';
  if (!spendAction(agency)) return 'Plus d\'action disponible cette semaine.';
  agency.prospects.splice(idx, 1);
  if (!rng.chance(signChance(agency, p))) return `${p.name} et sa famille préfèrent une agence plus réputée.`;
  career.finances = addTransaction(career.finances, { season: ac.year, week: ac.week, label: `Prime de signature — ${p.name}`, amount: -p.signingBonus, category: 'agent' });
  const client: AgentClient = {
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
  };
  agency.clients.push(client);
  return `${p.name} rejoint ton agence ! Il est formé à ${getClub(p.clubId).name}.`;
}

export function careForClient(career: Career, clientId: string): string {
  const agency = career.afterCareer?.agency;
  const c = agency?.clients.find((x) => x.id === clientId);
  if (!agency || !c) return '';
  if (!spendAction(agency)) return 'Plus d\'action disponible cette semaine.';
  c.happiness = clamp(c.happiness + 15, 0, 100);
  return `Tu passes du temps avec ${c.name} : il se sent soutenu.`;
}

function commissionOf(offer: Pick<AgentOffer, 'fee' | 'weeklyWage'>): number {
  return Math.round(offer.fee * AGENT_FEE_SHARE + offer.weeklyWage * 52 * AGENT_WAGE_SHARE);
}

export function offerCommission(offer: AgentOffer): number {
  return commissionOf(offer);
}

/** Nouvelles offres de clubs pour les clients (fenêtres de transferts). */
function generateOffers(ac: AfterCareerState, agency: AgencyState, rng: Rng): string[] {
  const notes: string[] = [];
  for (const c of agency.clients) {
    if (agency.offers.some((o) => o.clientId === c.id)) continue;
    const current = getClub(c.clubId);
    const interest = clamp(0.05 + (c.gen - current.avgGen) / 80 + agency.reputation / 600, 0.02, 0.35);
    if (!rng.chance(interest)) continue;
    const candidates = CLUBS.filter((k) => k.id !== c.clubId && k.avgGen >= c.gen - 8 && k.avgGen <= c.gen + 3 && k.prestige >= current.prestige - 5);
    if (candidates.length === 0) continue;
    const club = rng.weighted(candidates, candidates.map((k) => k.prestige));
    const fee = Math.round((playerValue(c.gen, c.age) * rng.float(0.75, 1.15) * getLeague(club.leagueId).valueCoef) / 1000) * 1000;
    const offer: AgentOffer = {
      id: rng.id('ao'),
      clientId: c.id,
      clubId: club.id,
      fee,
      weeklyWage: Math.round((playerWage(c.gen) * getLeague(club.leagueId).wageFactor * rng.float(0.9, 1.25)) / 10) * 10,
      years: rng.int(3, 5),
      pushes: 0,
      expiresWeek: ac.week + 3,
    };
    agency.offers.push(offer);
    notes.push(`${club.name} veut ${c.name} (${fee.toLocaleString('fr-FR')} €).`);
  }
  return notes;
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
    const chance = clamp(0.62 - offer.pushes * 0.22 + agency.reputation / 400, 0.1, 0.8);
    offer.pushes++;
    if (rng.chance(chance)) {
      offer.fee = Math.round((offer.fee * rng.float(1.08, 1.18)) / 1000) * 1000;
      offer.weeklyWage = Math.round((offer.weeklyWage * rng.float(1.05, 1.12)) / 10) * 10;
      return `${club.name} accepte de revoir son offre : ${offer.fee.toLocaleString('fr-FR')} € et ${offer.weeklyWage.toLocaleString('fr-FR')} €/sem.`;
    }
    agency.offers.splice(idx, 1);
    client.happiness = clamp(client.happiness - 8, 0, 100);
    return `${club.name} juge tes exigences excessives et se retire.`;
  }
  // Acceptation : transfert et commission
  const commission = commissionOf(offer);
  client.clubId = offer.clubId;
  client.weeklyWage = offer.weeklyWage;
  client.contractYears = offer.years;
  client.happiness = clamp(client.happiness + 15, 0, 100);
  client.earned += commission;
  agency.earnings += commission;
  agency.deals++;
  agency.reputation = clamp(agency.reputation + 1 + offer.fee / 8_000_000, 0, 100);
  agency.offers = agency.offers.filter((o) => o.clientId !== client.id);
  career.finances = addTransaction(career.finances, { season: ac.year, week: ac.week, label: `Commission — transfert de ${client.name}`, amount: commission, category: 'agent' });
  return `Transfert bouclé : ${client.name} signe à ${club.name} (${offer.fee.toLocaleString('fr-FR')} €). Ta commission : ${commission.toLocaleString('fr-FR')} €.`;
}

/** Semaine de l'agence : progression des clients, offres, expiration. */
export function weeklyAgency(ac: AfterCareerState, rng: Rng): Array<{ text: string; tone: 'good' | 'bad' | 'neutral' }> {
  const agency = ac.agency;
  if (!agency) return [];
  const out: Array<{ text: string; tone: 'good' | 'bad' | 'neutral' }> = [];
  agency.actionsLeft = AGENT_ACTIONS_PER_WEEK;
  for (const c of agency.clients) {
    const youth = c.age <= 20 ? 1.4 : c.age <= 24 ? 1 : c.age <= 29 ? 0.3 : -0.6;
    c.gen = clamp(c.gen + (youth > 0 ? (c.potential - c.gen) * 0.006 * youth : youth * 0.05), 30, c.potential);
    c.happiness = clamp(c.happiness - 0.4, 0, 100);
  }
  for (const p of agency.prospects) p.gen = clamp(p.gen + (p.potential - p.gen) * 0.004, 30, p.potential);
  const expired = agency.offers.filter((o) => o.expiresWeek < ac.week);
  if (expired.length > 0) out.push({ text: `${expired.length} offre(s) expirée(s) faute de réponse.`, tone: 'bad' });
  agency.offers = agency.offers.filter((o) => o.expiresWeek >= ac.week);
  if (agentWindowOpen(ac.week)) for (const text of generateOffers(ac, agency, rng)) out.push({ text, tone: 'good' });
  return out;
}

/** Fin de saison : vieillissement, prolongations (commission), départs. */
export function endSeasonAgency(career: Career, rng: Rng): string[] {
  const ac = career.afterCareer;
  const agency = ac?.agency;
  if (!ac || !agency) return [];
  const notes: string[] = [];
  const keep: AgentClient[] = [];
  for (const c of agency.clients) {
    c.age++;
    c.contractYears--;
    if (c.age >= 36) {
      notes.push(`${c.name} prend sa retraite.`);
      continue;
    }
    if (c.happiness < 20) {
      notes.push(`${c.name}, mécontent, quitte ton agence.`);
      continue;
    }
    if (c.contractYears <= 0) {
      const wage = Math.round((playerWage(c.gen) * getLeague(getClub(c.clubId).leagueId).wageFactor) / 10) * 10;
      const commission = Math.round(wage * 52 * AGENT_WAGE_SHARE);
      c.weeklyWage = wage;
      c.contractYears = rng.int(2, 4);
      c.earned += commission;
      agency.earnings += commission;
      career.finances = addTransaction(career.finances, { season: ac.year, week: ac.week, label: `Commission — prolongation de ${c.name}`, amount: commission, category: 'agent' });
      notes.push(`${c.name} prolonge à ${getClub(c.clubId).shortName} (commission ${commission.toLocaleString('fr-FR')} €).`);
    }
    keep.push(c);
  }
  agency.clients = keep;
  agency.prospects = agency.prospects.filter((p) => p.age < 18).map((p) => ({ ...p, age: p.age + 1 }));
  const avgGen = keep.length > 0 ? keep.reduce((s, c) => s + c.gen, 0) / keep.length : 0;
  agency.reputation = clamp(agency.reputation + (keep.length > 0 ? (avgGen - 62) / 10 : -1), 5, 100);
  return notes;
}
