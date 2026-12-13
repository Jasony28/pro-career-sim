import type { AgentTier, Career, ClubDef, Contract, ContractRole, OfferTerms, PendingEvent, PerformanceBonuses, SquadStatus, TransferOffer } from '../store/types';
import { CLUBS, getClub, getDerbyRivals } from '../data/clubs';
import { AGENTS, getAgent } from '../data/agents';
import { getLeague } from '../data/leagues';
import { generateSeason, SUMMER_WINDOW, WINTER_WINDOW } from './calendar';
import { addTransaction } from './finance';
import { pushMessage } from './inbox';
import { computeGen } from './progression';
import { clamp, Rng } from './random';
import { computeSquadStatus, generatePersonName, generateRivals, SQUAD_STATUS_ORDER } from './squad';
import { absoluteWeek, weeksBetween } from './time';
import { contractYearsLeft, marketValue, referenceWeeklyWage, roundMoney, suggestedReleaseClause } from './transferEngine';
import { clubLeagueId, leagueClubIds } from './world';
import { resetSetPiecesForClub } from './setPieces';
import { createDuo, installNewCoach } from './tactics';
import { onTransfer } from './privateLife';
import { grantTributes } from './legacy';
import type { ProgressEvent } from './europe';

// ============================================================================
// Mercato : offres dynamiques, négociation (jauge de patience), bras de fer,
// prêts, prolongations, changement d'agent.
// ============================================================================

export const ROLE_ORDER: ContractRole[] = ['Jeune / Réserve', 'Remplaçant', 'Rotation', 'Titulaire', 'Joueur clé'];
const ROLE_TO_STATUS: Record<ContractRole, SquadStatus> = {
  'Jeune / Réserve': 'reserve',
  Remplaçant: 'substitute',
  Rotation: 'rotation',
  Titulaire: 'starter',
  'Joueur clé': 'starter',
};
const MAX_OPEN_OFFERS = 4;

export type TransferWindow = 'summer' | 'winter' | null;

export function transferWindow(week: number): TransferWindow {
  if (week >= SUMMER_WINDOW[0] && week <= SUMMER_WINDOW[1]) return 'summer';
  if (week >= WINTER_WINDOW[0] && week <= WINTER_WINDOW[1]) return 'winter';
  return null;
}

/** Dernière semaine de la fenêtre en cours (pour l'expiration des offres). */
function windowEnd(week: number): number {
  const w = transferWindow(week);
  return w === 'summer' ? SUMMER_WINDOW[1] : w === 'winter' ? WINTER_WINDOW[1] : week;
}

export function nowAbs(career: Career): number {
  return absoluteWeek(career.clock.year, career.clock.week);
}

function roleFromGap(gap: number): ContractRole | null {
  if (gap >= 4) return 'Joueur clé';
  if (gap >= 0) return 'Titulaire';
  if (gap >= -4) return 'Rotation';
  if (gap >= -8) return 'Remplaçant';
  return null;
}

function seasonAvg(career: Career): number {
  const s = career.seasonStats;
  return s.ratedMatches >= 3 ? s.ratingSum / s.ratedMatches : 6.5;
}

/** Attractivité du joueur sur le marché (0–1,5). */
export function marketInterest(career: Career): number {
  const gen = computeGen(career.player.attributes, career.player.position);
  const club = getClub(career.clubId);
  const perf = (seasonAvg(career) - 6.5) * 0.35;
  const youth = career.player.age <= 21 && career.player.potential - gen >= 10 ? 0.25 : 0;
  const outgrown = gen - club.avgGen >= 4 ? 0.3 : 0;
  const rep = career.player.gauges.reputation / 200;
  const standoff = career.standoff ? 0.3 : 0;
  return clamp(0.35 + perf + youth + outgrown + rep + standoff, 0.1, 1.5);
}

function currentValue(career: Career): number {
  const gen = computeGen(career.player.attributes, career.player.position);
  return marketValue({
    gen,
    age: career.player.age,
    yearsLeft: contractYearsLeft(career.contract, career.clock),
    leagueId: clubLeagueId(career, career.clubId),
    reputation: career.player.gauges.reputation,
  });
}

/** Primes de performance standard pour un salaire hebdomadaire donné. */
export function defaultBonuses(wage: number): PerformanceBonuses {
  return {
    goal: Math.max(100, roundMoney(wage * 0.15)),
    assist: Math.max(50, roundMoney(wage * 0.08)),
    cleanSheet: Math.max(50, roundMoney(wage * 0.1)),
  };
}

/** Rapport moyen entre des primes demandées et les primes standard. */
export function perfRatio(bonuses: PerformanceBonuses, wage: number): number {
  const d = defaultBonuses(wage);
  return (bonuses.goal / d.goal + bonuses.assist / d.assist + bonuses.cleanSheet / d.cleanSheet) / 3;
}

function buildTerms(career: Career, club: ClubDef, role: ContractRole, rng: Rng, exotic: boolean): { terms: OfferTerms; limits: TransferOffer['limits'] } {
  const gen = computeGen(career.player.attributes, career.player.position);
  const agent = getAgent(career.agent);
  const age = career.player.age;
  let wage = referenceWeeklyWage({ gen, age, club, wageBoost: agent.wageBoost }) * rng.float(0.92, 1.1);
  if (exotic) wage *= rng.float(1.8, 2.6);
  wage = roundMoney(Math.max(wage, career.contract.weeklyWage * (club.prestige >= getClub(career.clubId).prestige ? 1.05 : 0.9)));
  const years = age <= 23 ? rng.int(4, 5) : age <= 29 ? rng.int(3, 4) : rng.int(1, 2);
  const signingBonus = roundMoney(wage * rng.float(4, 10));
  const minClause = roundMoney(suggestedReleaseClause(currentValue(career), club.prestige) * rng.float(0.55, 0.8));
  const roleIdx = ROLE_ORDER.indexOf(role);
  const bestRole = ROLE_ORDER[Math.min(ROLE_ORDER.length - 1, roleIdx + (rng.chance(0.4) ? 1 : 0))] ?? role;
  const negotiationRoom = rng.float(1.12, 1.35) + (career.agent === 'super' ? 0.1 : 0);
  return {
    terms: { weeklyWage: wage, years, signingBonus, releaseClause: null, role, bonuses: defaultBonuses(wage) },
    limits: {
      maxWage: roundMoney(wage * negotiationRoom),
      maxYears: Math.min(5, years + 1),
      minYears: age >= 31 ? 1 : Math.max(1, years - 2),
      maxBonus: roundMoney(signingBonus * rng.float(1.4, 2.2)),
      minClause,
      bestRole,
    },
  };
}

function offerPitch(career: Career, offer: TransferOffer): string {
  const club = getClub(offer.clubId);
  const league = getLeague(clubLeagueId(career, club.id));
  if (offer.kind === 'extension') return `${club.name} souhaite prolonger ton contrat. Le président est prêt à faire un effort.`;
  if (offer.kind === 'loan') return `${club.name} (${league.name}) te veut en prêt pour la saison avec un rôle de ${offer.terms.role.toLowerCase()}. Idéal pour du temps de jeu.`;
  if (league.exotic) return `Offre XXL de ${club.name} (${league.name}) : un salaire hors normes, mais une exposition réduite pour la sélection et le Ballon d'Or.`;
  return `${club.name} (${league.name}, prestige ${club.prestige}) propose ${offer.fee.toLocaleString('fr-FR')} € à ton club et un rôle de ${offer.terms.role.toLowerCase()}.`;
}

function makeOffer(career: Career, club: ClubDef, kind: TransferOffer['kind'], role: ContractRole, rng: Rng, expires: number): TransferOffer {
  const exotic = getLeague(clubLeagueId(career, club.id)).exotic;
  const { terms, limits } = buildTerms(career, club, role, rng, exotic);
  const value = currentValue(career);
  let fee = 0;
  if (kind === 'transfer') {
    fee = roundMoney(value * rng.float(0.8, 1.3) * (exotic ? 1.2 : 1));
    if (career.contract.releaseClause && rng.chance(0.25)) fee = Math.max(fee, career.contract.releaseClause);
  }
  if (kind === 'loan') {
    terms.weeklyWage = career.contract.weeklyWage;
    terms.years = 1;
    terms.signingBonus = 0;
    limits.maxWage = career.contract.weeklyWage;
    limits.maxYears = 1;
    limits.minYears = 1;
    limits.maxBonus = 0;
    terms.bonuses = { ...career.contract.bonuses };
    limits.maxPerf = 1;
  }
  const offer: TransferOffer = {
    id: rng.id('of'),
    kind,
    clubId: club.id,
    fee,
    terms,
    limits,
    patience: 100,
    expires,
    status: 'open',
    pitch: '',
    log: [],
    rounds: 0,
  };
  offer.pitch = offerPitch(career, offer);
  return offer;
}

/** Clubs susceptibles de recruter le joueur. */
function candidateClubs(career: Career, gen: number, forLoan: boolean): Array<{ club: ClubDef; role: ContractRole }> {
  const agent = getAgent(career.agent);
  const current = getClub(career.clubId);
  const result: Array<{ club: ClubDef; role: ContractRole }> = [];
  for (const club of CLUBS) {
    if (club.id === career.clubId || club.id === career.contract.parentClubId) continue;
    if (career.offers.some((o) => o.clubId === club.id && o.status === 'open')) continue;
    const exotic = getLeague(clubLeagueId(career, club.id)).exotic;
    if (!exotic && club.prestige > agent.maxClubPrestige) continue;
    if (exotic && career.player.age < 25 && gen < 80) continue;
    const role = roleFromGap(gen - club.avgGen);
    if (!role) continue;
    if (forLoan) {
      if (club.avgGen > current.avgGen - 3 || ROLE_ORDER.indexOf(role) < 2) continue;
    } else if (club.prestige + 12 < current.prestige && !exotic && gen < current.avgGen + 4) {
      continue;
    }
    result.push({ club, role });
  }
  return result;
}

/** Génère les nouvelles offres de la semaine (fenêtre ouverte). */
export function generateWeeklyOffers(career: Career, rng: Rng): ProgressEvent[] {
  const events: ProgressEvent[] = [];
  const week = career.clock.week;
  if (!transferWindow(week) || career.retired) return events;
  const open = career.offers.filter((o) => o.status === 'open' && o.kind !== 'extension').length;
  if (open >= MAX_OPEN_OFFERS) return events;
  const gen = computeGen(career.player.attributes, career.player.position);
  const agent = getAgent(career.agent);
  const expires = absoluteWeek(career.clock.year, Math.min(windowEnd(week), week + 2));

  // Prêt pour les jeunes peu utilisés
  const lowStatus = SQUAD_STATUS_ORDER.indexOf(career.player.squadStatus) <= 1;
  if (!career.contract.isLoan && career.player.age <= 22 && lowStatus && rng.chance(0.3)) {
    const loans = candidateClubs(career, gen, true);
    if (loans.length > 0) {
      const pick = rng.weighted(loans, loans.map((c) => c.club.prestige));
      const offer = makeOffer(career, pick.club, 'loan', pick.role, rng, expires);
      career.offers.push(offer);
      events.push({ text: `Proposition de prêt : ${pick.club.name} (${pick.role}).`, tone: 'good' });
    }
  }

  const p = clamp(0.12 + agent.network / 260 + (marketInterest(career) - 0.5) * 0.35, 0.05, 0.75);
  const count = rng.chance(p) ? (rng.chance(p * 0.4) ? 2 : 1) : 0;
  if (count === 0) return events;
  const candidates = candidateClubs(career, gen, false);
  for (let i = 0; i < count && candidates.length > 0; i++) {
    const pick = rng.weighted(candidates, candidates.map((c) => Math.pow(c.club.prestige / 50, 2) * (getLeague(clubLeagueId(career, c.club.id)).exotic ? 0.4 : 1)));
    candidates.splice(candidates.indexOf(pick), 1);
    const offer = makeOffer(career, pick.club, 'transfer', pick.role, rng, expires);
    if (offer.fee > pick.club.budget * 0.7) continue;
    career.offers.push(offer);
    const derby = getDerbyRivals(career.clubId).some((d) => d.clubId === pick.club.id);
    events.push({ text: `Nouvelle offre : ${pick.club.name} (${offer.fee.toLocaleString('fr-FR')} €).`, tone: 'good' });
    pushMessage(career, rng, {
      from: `${agent.name} (${agent.title})`,
      category: 'agent',
      subject: `Offre de ${pick.club.name}`,
      body: `${offer.pitch}\n\nSalaire proposé : ${offer.terms.weeklyWage.toLocaleString('fr-FR')} €/sem. sur ${offer.terms.years} ans, prime à la signature ${offer.terms.signingBonus.toLocaleString('fr-FR')} €. Rendez-vous dans l'onglet Mercato pour négocier.`,
    });
    if (derby) career.pendingEvents.push(loyaltyEvent(career, offer, rng));
  }
  return events;
}

function loyaltyEvent(career: Career, offer: TransferOffer, rng: Rng): PendingEvent {
  const rival = getClub(offer.clubId);
  const club = getClub(career.clubId);
  return {
    uid: rng.id('ev'),
    eventId: 'loyalty_rival',
    title: 'Trahison ou opportunité ?',
    body: `Le grand rival, ${rival.name}, veut t'arracher à ${club.name}. Les supporters ont eu vent de la rumeur et les réseaux s'enflamment. Que réponds-tu publiquement ?`,
    from: 'Presse locale',
    options: [
      { id: 'refuse', label: 'Refuser publiquement', hint: 'Les supporters t\'adorent, l\'offre est retirée' },
      { id: 'listen', label: '« J\'écoute toutes les offres »', hint: 'L\'offre reste sur la table, tes supporters grincent des dents' },
      { id: 'silence', label: 'Garder le silence', hint: 'Aucun effet immédiat' },
    ],
    context: { offerId: offer.id },
    style: 'mercato',
  };
}

/** Le club propose une prolongation (contrat court ou joueur sous-payé). */
export function maybeExtensionOffer(career: Career, rng: Rng): ProgressEvent[] {
  if (career.contract.isLoan || career.retired) return [];
  if (career.offers.some((o) => o.kind === 'extension' && o.status === 'open')) return [];
  const week = career.clock.week;
  if (week < 10 || week > 42) return [];
  const years = contractYearsLeft(career.contract, career.clock);
  const gen = computeGen(career.player.attributes, career.player.position);
  const club = getClub(career.clubId);
  const valued = SQUAD_STATUS_ORDER.indexOf(career.player.squadStatus) >= 2 || (career.player.age <= 21 && career.player.potential >= 80);
  const reference = referenceWeeklyWage({ gen, age: career.player.age, club, wageBoost: getAgent(career.agent).wageBoost });
  const underpaid = career.contract.weeklyWage < reference * 0.65;
  const extendedThisSeason = career.transfers.some((t) => t.kind === 'extension' && t.season === career.clock.year);
  if (!valued || extendedThisSeason || (years > 1 && !underpaid) || (years > 3) || !rng.chance(0.1)) return [];
  const role = ROLE_ORDER[Math.min(4, Math.max(0, ROLE_ORDER.indexOf(roleFromGap(gen - club.avgGen) ?? 'Rotation')))] ?? 'Rotation';
  const offer = makeOffer(career, club, 'extension', role, rng, absoluteWeek(career.clock.year, Math.min(46, week + 4)));
  offer.terms.weeklyWage = roundMoney(Math.max(offer.terms.weeklyWage, career.contract.weeklyWage * 1.1));
  offer.limits.maxWage = Math.max(offer.limits.maxWage, roundMoney(offer.terms.weeklyWage * 1.2));
  career.offers.push(offer);
  pushMessage(career, rng, {
    from: `${career.clubStaff.president} (Président)`,
    category: 'club',
    subject: 'Proposition de prolongation',
    body: `Nous voulons construire l'avenir avec toi. Nous te proposons de prolonger jusqu'en juin ${career.clock.year + offer.terms.years} à ${offer.terms.weeklyWage.toLocaleString('fr-FR')} €/sem. Ton agent peut négocier depuis l'onglet Mercato.`,
  });
  return [{ text: `${club.name} te propose une prolongation de contrat.`, tone: 'good' }];
}

/** Expiration des offres et gestion du bras de fer. */
export function tickMercato(career: Career, rng: Rng): ProgressEvent[] {
  const events: ProgressEvent[] = [];
  const now = nowAbs(career);
  for (const o of career.offers) {
    if ((o.status === 'open' || o.status === 'agreed') && o.expires < now) {
      o.status = 'expired';
      if (o.kind !== 'extension') events.push({ text: `L'offre de ${getClub(o.clubId).name} a expiré.`, tone: 'neutral' });
    }
  }
  // Ne conserver que les offres récentes (hygiène de sauvegarde)
  career.offers = career.offers.filter((o) => o.status === 'open' || o.status === 'agreed' || o.status === 'blocked' || weeksBetween(o.expires, now) < 10).slice(-12);

  if (career.standoff) {
    const p = career.player;
    p.relations.coach = clamp(p.relations.coach - 3, 0, 100);
    p.relations.dressingRoom = clamp(p.relations.dressingRoom - 1.5, 0, 100);
    p.relations.fans = clamp(p.relations.fans - 2, 0, 100);
    p.gauges.morale = clamp(p.gauges.morale - 1, 0, 100);
    const target = career.offers.find((o) => o.id === career.standoff?.targetOfferId && (o.status === 'blocked' || o.status === 'agreed'));
    if (target && rng.chance(0.3)) {
      events.push(...executeOffer(career, target, rng, 'Le club cède après le bras de fer.'));
      return events;
    }
    if (!transferWindow(career.clock.week)) {
      career.standoff = null;
      career.statusPressure -= 3;
      events.push({ text: 'Le mercato ferme : tu restes au club. L\'ambiance avec le staff est glaciale.', tone: 'bad' });
    }
  }
  return events;
}

// ---------------------------------------------------------------------------
// Négociation
// ---------------------------------------------------------------------------

export interface NegotiationResult {
  offer: TransferOffer;
  outcome: 'accepted' | 'counter' | 'walkaway';
  message: string;
}

/** Écart (0 = acceptable) entre une demande et les limites cachées du club. */
export function demandExcess(offer: TransferOffer, ask: OfferTerms): number {
  const l = offer.limits;
  let ex = 0;
  if (ask.weeklyWage > l.maxWage) ex += (ask.weeklyWage - l.maxWage) / l.maxWage;
  if (ask.signingBonus > l.maxBonus) ex += ((ask.signingBonus - l.maxBonus) / Math.max(1, l.maxBonus)) * 0.4;
  if (ask.years > l.maxYears || ask.years < l.minYears) ex += 0.12;
  if (ask.releaseClause !== null && ask.releaseClause < l.minClause) ex += ((l.minClause - ask.releaseClause) / l.minClause) * 0.5;
  const roleGap = ROLE_ORDER.indexOf(ask.role) - ROLE_ORDER.indexOf(l.bestRole);
  if (roleGap > 0) ex += roleGap * 0.2;
  if (ask.bonuses) {
    const ratio = perfRatio(ask.bonuses, Math.min(ask.weeklyWage, l.maxWage));
    const maxPerf = l.maxPerf ?? 1.5;
    if (ratio > maxPerf) ex += ((ratio - maxPerf) / maxPerf) * 0.35;
  }
  return ex;
}

/** Fait une contre-proposition au club. */
export function negotiate(career: Career, input: TransferOffer, ask: OfferTerms, rng: Rng): NegotiationResult {
  const offer: TransferOffer = structuredClone(input);
  const agent = getAgent(career.agent);
  offer.rounds++;
  const ex = demandExcess(offer, ask);
  const club = getClub(offer.clubId);
  if (ex <= 0.0001) {
    offer.terms = { ...ask };
    offer.status = 'agreed';
    offer.log.push(`Tour ${offer.rounds} : ${club.shortName} accepte tes conditions !`);
    return { offer, outcome: 'accepted', message: `${club.name} accepte tes conditions.` };
  }
  const skill = agent.network / 100;
  const loss = clamp(10 + ex * 110 * (1 - skill * 0.35) + offer.rounds * 2, 8, 70);
  offer.patience = clamp(offer.patience - loss, 0, 100);
  if (offer.patience <= 0) {
    offer.status = 'refused';
    offer.log.push(`Tour ${offer.rounds} : ${club.shortName} claque la porte.`);
    if (ex > 0.5) career.player.relations.media = clamp(career.player.relations.media - 3, 0, 100);
    return { offer, outcome: 'walkaway', message: `${club.name} met fin aux discussions : tes exigences sont jugées excessives.` };
  }
  // Contre-proposition : le club se rapproche de la demande sans dépasser ses limites
  const l = offer.limits;
  const t = offer.terms;
  const step = 0.45 + rng.float(0, 0.25);
  const toward = (cur: number, target: number, max: number): number => roundMoney(cur + (Math.min(target, max) - cur) * step);
  offer.terms = {
    weeklyWage: Math.max(t.weeklyWage, toward(t.weeklyWage, ask.weeklyWage, l.maxWage)),
    signingBonus: Math.max(t.signingBonus, toward(t.signingBonus, ask.signingBonus, l.maxBonus)),
    years: clamp(ask.years, l.minYears, l.maxYears),
    releaseClause: ask.releaseClause === null ? t.releaseClause : Math.max(ask.releaseClause, l.minClause),
    role: ROLE_ORDER.indexOf(ask.role) <= ROLE_ORDER.indexOf(l.bestRole) ? ask.role : l.bestRole,
    bonuses: counterBonuses(t, ask, l.maxPerf ?? 1.5, step),
  };
  const mood = offer.patience > 60 ? 'ouvert' : offer.patience > 30 ? 'agacé' : 'à bout';
  offer.log.push(`Tour ${offer.rounds} : contre-proposition à ${offer.terms.weeklyWage.toLocaleString('fr-FR')} €/sem. (club ${mood}).`);
  return { offer, outcome: 'counter', message: `${club.name} fait une contre-proposition. Le club est ${mood}.` };
}

function counterBonuses(cur: OfferTerms, ask: OfferTerms, maxPerf: number, step: number): PerformanceBonuses {
  const base = cur.bonuses ?? defaultBonuses(cur.weeklyWage);
  if (!ask.bonuses) return base;
  const cap = defaultBonuses(cur.weeklyWage);
  const toward = (k: keyof PerformanceBonuses): number => {
    const target = Math.min(ask.bonuses![k], cap[k] * maxPerf);
    return Math.max(base[k], roundMoney(base[k] + (target - base[k]) * step));
  };
  return { goal: toward('goal'), assist: toward('assist'), cleanSheet: toward('cleanSheet') };
}

/** Accepte les conditions actuelles du club. */
export function acceptTerms(input: TransferOffer): TransferOffer {
  const offer: TransferOffer = structuredClone(input);
  offer.status = 'agreed';
  offer.log.push('Tu acceptes les conditions proposées.');
  return offer;
}

// ---------------------------------------------------------------------------
// Décision du club actuel & exécution
// ---------------------------------------------------------------------------

/** Le club actuel laisse-t-il partir le joueur ? */
export function clubReleaseDecision(career: Career, offer: TransferOffer, rng: Rng): { accepted: boolean; reason: string } {
  if (offer.kind === 'extension') return { accepted: true, reason: '' };
  const club = getClub(career.clubId);
  if (offer.kind === 'loan') {
    const ok = SQUAD_STATUS_ORDER.indexOf(career.player.squadStatus) <= 1 || rng.chance(0.4);
    return { accepted: ok, reason: ok ? '' : `${club.name} refuse le prêt : le coach compte sur toi.` };
  }
  if (career.contract.isLoan) return { accepted: false, reason: 'Tu es prêté : impossible de signer ailleurs avant ton retour.' };
  if (career.contract.releaseClause && offer.fee >= career.contract.releaseClause) return { accepted: true, reason: 'Clause libératoire payée.' };
  const value = currentValue(career);
  const ratio = offer.fee / Math.max(1, value);
  let p = ratio >= 1.3 ? 0.9 : ratio >= 1.05 ? 0.65 : ratio >= 0.9 ? 0.4 : 0.15;
  const st = career.player.squadStatus;
  if (st === 'star') p -= 0.25;
  else if (st === 'starter') p -= 0.12;
  else if (st === 'reserve' || st === 'substitute') p += 0.25;
  const years = contractYearsLeft(career.contract, career.clock);
  if (years <= 1) p += 0.3;
  if (career.standoff) p += 0.25;
  if (getDerbyRivals(career.clubId).some((d) => d.clubId === offer.clubId)) p -= 0.3;
  const accepted = rng.chance(clamp(p, 0.05, 0.97));
  return { accepted, reason: accepted ? '' : `${club.name} refuse l'offre de ${getClub(offer.clubId).name} : « Tu n'es pas à vendre. »` };
}

function newContract(career: Career, offer: TransferOffer, clubId: string): Contract {
  const wage = offer.terms.weeklyWage;
  return {
    clubId,
    weeklyWage: wage,
    startYear: career.clock.year,
    endYear: career.clock.year + offer.terms.years,
    signingBonus: offer.terms.signingBonus,
    releaseClause: offer.terms.releaseClause,
    promisedRole: offer.terms.role,
    bonuses: {
      goal: Math.max(100, roundMoney(wage * 0.15)),
      assist: Math.max(50, roundMoney(wage * 0.08)),
      cleanSheet: Math.max(50, roundMoney(wage * 0.1)),
    },
    isLoan: false,
    parentClubId: null,
  };
}

/** Installe le joueur dans un nouveau club (transfert, prêt ou retour de prêt). */
export function moveToClub(career: Career, clubId: string, role: ContractRole, rng: Rng): void {
  const club = getClub(clubId);
  const previousClub = career.clubId;
  if (previousClub !== clubId && !career.contract.isLoan) grantTributes(career, previousClub, rng);
  const coupleNote = onTransfer(career, clubId);
  if (coupleNote) pushMessage(career, rng, { from: 'Vie privée', category: 'club', subject: 'Un déménagement difficile', body: coupleNote });
  const leagueId = clubLeagueId(career, clubId);
  const week = career.clock.week;
  const keep = career.season.fixtures.filter((f) => f.result || f.kind === 'national');
  const fresh = generateSeason({
    clubId,
    leagueId,
    leagueClubIds: leagueClubIds(career, leagueId),
    leagueSeed: career.world.leagueSeeds[leagueId] ?? 1,
    rng,
    world: career.world,
    fromWeek: week,
  });
  const future = fresh.fixtures.filter((f) => f.week >= week && f.kind !== 'national');
  career.season = { ...fresh, fixtures: [...keep, ...future].sort((a, b) => a.week - b.week || a.slot - b.slot), tournament: career.season.tournament };
  career.clubId = clubId;
  career.rivals = generateRivals(club, career.player.position, rng);
  resetSetPiecesForClub(career, rng);
  const gen = computeGen(career.player.attributes, career.player.position);
  const computed = computeSquadStatus({
    gen,
    form: career.player.gauges.form,
    coachRelation: 55,
    reputation: career.player.gauges.reputation,
    clubAvgGen: club.avgGen,
    rivals: career.rivals,
  });
  const promised = ROLE_TO_STATUS[role];
  career.player.squadStatus = SQUAD_STATUS_ORDER.indexOf(computed) >= SQUAD_STATUS_ORDER.indexOf(promised) ? computed : promised;
  career.player.isCaptain = false;
  career.player.relations.coach = 55;
  career.player.relations.dressingRoom = 50;
  career.player.relations.fans = clamp(45 + (career.player.gauges.reputation - 30) / 4, 30, 70);
  career.statusPressure = 0;
  career.lastCoachTalk = null;
  career.standoff = null;
  const country = getLeague(leagueId).countryCode;
  const coach = generatePersonName(country, rng);
  const president = generatePersonName(country, rng);
  career.clubStaff = { coach: `${coach.firstName} ${coach.lastName}`, president: `${president.firstName} ${president.lastName}` };
  installNewCoach(career, rng, 'transfer');
  career.duo = createDuo(career, rng);
}

/** Exécute une offre acceptée par toutes les parties. */
export function executeOffer(career: Career, offer: TransferOffer, rng: Rng, prefix = ''): ProgressEvent[] {
  const events: ProgressEvent[] = [];
  const fromClub = getClub(career.clubId);
  const toClub = getClub(offer.clubId);
  const agent = getAgent(career.agent);
  const prevWage = career.contract.weeklyWage;

  if (offer.kind === 'extension') {
    career.contract = newContract(career, offer, career.clubId);
    career.player.relations.coach = clamp(career.player.relations.coach + 3, 0, 100);
    career.player.relations.fans = clamp(career.player.relations.fans + 3, 0, 100);
    events.push({ text: `Prolongation signée avec ${fromClub.name} jusqu'en juin ${career.contract.endYear} !`, tone: 'good' });
  } else if (offer.kind === 'loan') {
    career.parentContract = { ...career.contract };
    career.contract = { ...career.contract, clubId: toClub.id, isLoan: true, parentClubId: fromClub.id, promisedRole: offer.terms.role, releaseClause: null };
    moveToClub(career, toClub.id, offer.terms.role, rng);
    events.push({ text: `${prefix} Prêt signé : tu rejoins ${toClub.name} jusqu'à la fin de la saison.`.trim(), tone: 'good' });
  } else {
    career.contract = newContract(career, offer, toClub.id);
    moveToClub(career, toClub.id, offer.terms.role, rng);
    if (getLeague(clubLeagueId(career, toClub.id)).exotic || offer.terms.weeklyWage >= prevWage * 1.8) career.counters.transfersForMoney++;
    events.push({ text: `${prefix} Transfert officiel : ${fromClub.name} → ${toClub.name} pour ${offer.fee.toLocaleString('fr-FR')} € !`.trim(), tone: 'good' });
  }

  if (offer.terms.signingBonus > 0) {
    career.finances = addTransaction(career.finances, {
      season: career.clock.year,
      week: career.clock.week,
      label: `Prime à la signature — ${toClub.shortName}`,
      amount: offer.terms.signingBonus,
      category: 'prime',
    });
    const fee = roundMoney(offer.terms.signingBonus * agent.commission);
    if (fee > 0) {
      career.finances = addTransaction(career.finances, {
        season: career.clock.year,
        week: career.clock.week,
        label: `Commission d'agent (${agent.name})`,
        amount: -fee,
        category: 'agent',
      });
    }
  }
  career.transfers.push({
    season: career.clock.year,
    week: career.clock.week,
    fromClubId: fromClub.id,
    toClubId: toClub.id,
    fee: offer.fee,
    kind: offer.kind,
    age: career.player.age,
  });
  if (career.transfers.length > 30) career.transfers.shift();
  offer.status = 'expired';
  if (offer.kind !== 'extension') {
    for (const o of career.offers) if (o.status === 'open' || o.status === 'agreed' || o.status === 'blocked') o.status = 'expired';
    pushMessage(career, rng, {
      from: `${career.clubStaff.president} (Président)`,
      category: 'club',
      subject: `Bienvenue à ${toClub.name} !`,
      body: `Toute l'institution est heureuse de t'accueillir. Ton rôle : ${offer.terms.role}. L'entraîneur ${career.clubStaff.coach} t'attend dès cette semaine.`,
    });
  }
  return events;
}

/** Fin de prêt : retour au club propriétaire. */
export function returnFromLoan(career: Career, rng: Rng): ProgressEvent[] {
  if (!career.contract.isLoan || !career.parentContract) return [];
  const from = getClub(career.clubId);
  const parent = career.parentContract;
  career.contract = parent;
  career.parentContract = null;
  career.transfers.push({ season: career.clock.year, week: career.clock.week, fromClubId: from.id, toClubId: parent.clubId, fee: 0, kind: 'return', age: career.player.age });
  moveToClub(career, parent.clubId, parent.promisedRole, rng);
  return [{ text: `Fin du prêt à ${from.name} : retour à ${getClub(parent.clubId).name}.`, tone: 'neutral' }];
}

/**
 * Finalise une offre dont les termes sont acceptés : demande l'accord du club actuel.
 * Renvoie le texte à afficher et, si refus, crée la décision « bras de fer ».
 */
export function finalizeAgreedOffer(career: Career, offerId: string, rng: Rng): ProgressEvent[] {
  const offer = career.offers.find((o) => o.id === offerId);
  if (!offer || offer.status !== 'agreed') return [];
  const decision = clubReleaseDecision(career, offer, rng);
  if (decision.accepted) return executeOffer(career, offer, rng, decision.reason);
  offer.status = 'blocked';
  career.pendingEvents.push({
    uid: rng.id('ev'),
    eventId: 'transfer_blocked',
    title: 'Ton club bloque le transfert',
    body: `${decision.reason}\n\nTu as un accord avec ${getClub(offer.clubId).name}, mais ${getClub(career.clubId).name} refuse de te laisser partir. Comment réagis-tu ?`,
    from: `${career.clubStaff.president} (Président)`,
    options: [
      { id: 'accept', label: 'Accepter et rester', hint: 'Moral en baisse, relation avec le club préservée' },
      { id: 'standoff', label: 'Engager un bras de fer', hint: 'Refuser de t\'entraîner : le club peut céder… ou te sanctionner' },
      { id: 'press', label: 'Faire pression via les médias', hint: 'Les supporters et le vestiaire risquent de mal le prendre' },
    ],
    context: { offerId: offer.id },
    style: 'mercato',
  });
  return [{ text: decision.reason, tone: 'bad' }];
}

/** Demande de transfert spontanée (bras de fer sans offre). */
export function requestTransfer(career: Career): string {
  if (career.standoff) return 'Un bras de fer est déjà en cours.';
  if (!transferWindow(career.clock.week)) return 'La fenêtre des transferts est fermée.';
  career.standoff = { since: nowAbs(career), targetOfferId: null };
  career.player.relations.coach = clamp(career.player.relations.coach - 8, 0, 100);
  career.player.relations.fans = clamp(career.player.relations.fans - 6, 0, 100);
  return 'Tu as officiellement demandé à partir. Ton agent va activer son réseau… mais l\'ambiance au club se tend.';
}

/** Changement d'agent (une fois par saison, selon la réputation). */
export function changeAgent(career: Career, tier: AgentTier, rng: Rng): { ok: boolean; message: string } {
  const target = getAgent(tier);
  if (tier === career.agent) return { ok: false, message: 'C\'est déjà ton agent.' };
  if (career.player.gauges.reputation < target.minReputation) return { ok: false, message: `${target.name} ne s'intéresse pas encore à toi (réputation ${target.minReputation} requise).` };
  if (career.lastAgentChange !== null && Math.floor(career.lastAgentChange / 100) === career.clock.year) {
    return { ok: false, message: 'Tu as déjà changé d\'agent cette saison.' };
  }
  const old = getAgent(career.agent);
  const buyout = career.agent === 'family' ? 0 : roundMoney(career.contract.weeklyWage * 2);
  if (buyout > career.finances.balance) return { ok: false, message: `Indemnité de rupture insuffisante (${buyout.toLocaleString('fr-FR')} €).` };
  if (buyout > 0) {
    career.finances = addTransaction(career.finances, {
      season: career.clock.year,
      week: career.clock.week,
      label: `Rupture avec ${old.name}`,
      amount: -buyout,
      category: 'agent',
    });
  }
  if (career.agent === 'family') {
    career.player.gauges.morale = clamp(career.player.gauges.morale - 4, 0, 100);
    career.flags.leftFamilyAgent = 1;
  }
  career.agent = tier;
  career.lastAgentChange = nowAbs(career);
  pushMessage(career, rng, {
    from: `${target.name} (${target.title})`,
    category: 'agent',
    subject: 'Nouvelle collaboration',
    body: `Ravi de te représenter. Mon réseau (${target.network}/100) et mes contacts jusqu'aux clubs de prestige ${target.maxClubPrestige} sont désormais à ton service. Commission : ${Math.round(target.commission * 100)} %.`,
  });
  return { ok: true, message: `${target.name} est désormais ton agent.${buyout > 0 ? ` Indemnité versée : ${buyout.toLocaleString('fr-FR')} €.` : ''}` };
}

/** Agents accessibles selon la réputation. */
export function availableAgents(career: Career): AgentTier[] {
  return AGENTS.filter((a) => career.player.gauges.reputation >= a.minReputation).map((a) => a.tier);
}

/**
 * Demande de prolongation à l'initiative du joueur (v3 UI) : le club accepte d'ouvrir
 * des discussions s'il tient au joueur, sinon la relation avec le coach se tend légèrement.
 */
export function requestExtension(career: Career, rng: Rng): string {
  if (career.contract.isLoan) return 'Impossible de prolonger pendant un prêt : parle d\'abord à ton club formateur.';
  if (career.offers.some((o) => o.kind === 'extension' && o.status === 'open')) return 'Une proposition de prolongation t\'attend déjà dans tes offres.';
  if (career.transfers.some((t) => t.kind === 'extension' && t.season === career.clock.year)) return 'Tu as déjà prolongé cette saison.';
  const years = contractYearsLeft(career.contract, career.clock);
  if (years >= 4) return 'Le président sourit : « Ton contrat court encore longtemps, reviens plus tard. »';
  const gen = computeGen(career.player.attributes, career.player.position);
  const club = getClub(career.clubId);
  const statusIdx = SQUAD_STATUS_ORDER.indexOf(career.player.squadStatus);
  const p = clamp(0.25 + statusIdx * 0.15 + (career.player.relations.coach - 50) / 200 + (gen - club.avgGen) / 40, 0.05, 0.95);
  if (!rng.chance(p)) {
    career.player.relations.coach = clamp(career.player.relations.coach - 2, 0, 100);
    return 'Le club refuse d\'ouvrir les discussions pour l\'instant : prouve-le sur le terrain.';
  }
  const role = roleFromGap(gen - club.avgGen) ?? 'Rotation';
  const week = career.clock.week;
  const offer = makeOffer(career, club, 'extension', role, rng, absoluteWeek(career.clock.year, Math.min(46, week + 3)));
  offer.terms.weeklyWage = roundMoney(Math.max(offer.terms.weeklyWage, career.contract.weeklyWage * 1.05));
  offer.limits.maxWage = Math.max(offer.limits.maxWage, roundMoney(offer.terms.weeklyWage * 1.15));
  career.offers.push(offer);
  return `${club.name} accepte de discuter : une proposition de prolongation est arrivée dans tes offres.`;
}

/** Demande de prêt à l'initiative du joueur (fenêtre ouverte, faible temps de jeu conseillé). */
export function requestLoan(career: Career, rng: Rng): string {
  if (career.contract.isLoan) return 'Tu es déjà prêté.';
  if (!transferWindow(career.clock.week)) return 'La fenêtre des transferts est fermée.';
  if (career.offers.some((o) => o.kind === 'loan' && o.status === 'open')) return 'Une proposition de prêt t\'attend déjà.';
  const gen = computeGen(career.player.attributes, career.player.position);
  const loans = candidateClubs(career, gen, true);
  if (loans.length === 0) return 'Ton agent ne trouve aucun club intéressé par un prêt pour le moment.';
  const pick = rng.weighted(loans, loans.map((c) => c.club.prestige));
  const week = career.clock.week;
  const offer = makeOffer(career, pick.club, 'loan', pick.role, rng, absoluteWeek(career.clock.year, Math.min(windowEnd(week), week + 2)));
  career.offers.push(offer);
  if (SQUAD_STATUS_ORDER.indexOf(career.player.squadStatus) >= 3) career.player.relations.coach = clamp(career.player.relations.coach - 4, 0, 100);
  return `Ton agent a trouvé une piste : ${pick.club.name} propose un prêt (${pick.role}).`;
}
