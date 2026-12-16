import type { AfterCareerState, Career, CoachProfile, MercatoState, MgmtClub, MgmtMarketPlayer, MgmtPlayer, Position, TransferBid, TransferNegotiation, TransferNews } from '../store/types';
import { CLUBS, getClub } from '../data/clubs';
import { getLeague } from '../data/leagues';
import { ledgerBuy, ledgerSale } from './coachStats';
import { baseStrength, countryOfClub, generateMgmtPlayer, playerValue, playerWage, SQUAD_TEMPLATE } from './management';
import { clamp, Rng } from './random';

// ============================================================================
// Mercato vivant : joueurs rattachés à de vrais clubs, négociation en deux
// temps (indemnité puis contrat), offres reçues, prêts, joueurs libres,
// transferts entre clubs adverses et masse salariale.
// ============================================================================

type Note = { text: string; tone: 'good' | 'bad' | 'neutral' };

export const SQUAD_MAX = 32;
export const SQUAD_MIN = 16;
const NEWS_MAX = 80;

export type ContractRole = 'starter' | 'rotation' | 'prospect';
export const ROLE_LABEL: Record<ContractRole, string> = { starter: 'Titulaire', rotation: 'Rotation', prospect: 'Espoir' };

// ---------------------------------------------------------------------------
// Fenêtres
// ---------------------------------------------------------------------------

export interface WindowInfo {
  open: boolean;
  /** Dernière semaine de la fenêtre en cours (ou de la prochaine). */
  closes: number;
  opens: number;
  /** Dernière semaine : le « deadline day ». */
  deadline: boolean;
  label: string;
}

export function windowInfo(ac: AfterCareerState): WindowInfo {
  const mid = Math.floor(ac.seasonWeeks / 2);
  const summer = ac.week <= 4;
  const winter = ac.week >= mid && ac.week <= mid + 2;
  if (summer) return { open: true, closes: 4, opens: 1, deadline: ac.week === 4, label: 'Mercato d\'été' };
  if (winter) return { open: true, closes: mid + 2, opens: mid, deadline: ac.week === mid + 2, label: 'Mercato d\'hiver' };
  return ac.week < mid ? { open: false, closes: mid + 2, opens: mid, deadline: false, label: `Mercato d'hiver : semaines ${mid} à ${mid + 2}` } : { open: false, closes: 4, opens: 1, deadline: false, label: 'Mercato d\'été : début de saison prochaine' };
}

// ---------------------------------------------------------------------------
// État
// ---------------------------------------------------------------------------

export function wageBill(club: MgmtClub): number {
  return club.squad.reduce((s, p) => s + p.weeklyWage, 0);
}

export function ensureMercato(ac: AfterCareerState): MercatoState {
  if (!ac.mercato) {
    ac.mercato = { bids: [], negotiation: null, loansOut: [], news: [], wageBudget: ac.club ? Math.round(wageBill(ac.club) * 1.12) : 0, brokenOff: [] };
  }
  return ac.mercato;
}

function pushNews(m: MercatoState, n: TransferNews): void {
  m.news.push(n);
  if (m.news.length > NEWS_MAX) m.news.splice(0, m.news.length - NEWS_MAX);
}

function rep(ac: AfterCareerState): number {
  return ac.coach?.reputation ?? 30;
}

function prestigeOf(clubId: string | null | undefined): number {
  if (!clubId) return 40;
  try {
    return getClub(clubId).prestige;
  } catch {
    return 40;
  }
}

function strengthOf(ac: AfterCareerState, clubId: string): number {
  const s = ac.league?.strengths[clubId];
  if (s !== undefined) return s;
  try {
    return baseStrength(clubId, !!ac.league?.youth);
  } catch {
    return 60;
  }
}

// ---------------------------------------------------------------------------
// Liste de recrutement
// ---------------------------------------------------------------------------

/** Clubs d'où viennent les joueurs ciblés : même pays d'abord, niveau proche. */
function sourceClubs(ac: AfterCareerState, around: number): string[] {
  const club = ac.club;
  if (!club) return [];
  const country = countryOfClub(club.clubId);
  const youth = !!ac.league?.youth;
  return CLUBS.filter((c) => c.id !== club.clubId && Math.abs(baseStrength(c.id, youth) - around) <= 9 && (youth ? getLeague(c.leagueId).countryCode === country : true))
    .sort((a, b) => (getLeague(a.leagueId).countryCode === country ? 0 : 1) - (getLeague(b.leagueId).countryCode === country ? 0 : 1))
    .slice(0, 40)
    .map((c) => c.id);
}

/** Renouvelle la liste des joueurs ciblés par ta cellule de recrutement (ouverture de fenêtre). */
export function refreshMarket(ac: AfterCareerState, rng: Rng, size: number): void {
  const club = ac.club;
  if (!club) return;
  const youth = !!ac.league?.youth;
  const summer = ac.week <= 4;
  const pool = sourceClubs(ac, club.strength);
  const out: MgmtMarketPlayer[] = [];
  for (let i = 0; i < size; i++) {
    const roll = rng.next();
    const kind: 'club' | 'free' | 'loan' = youth ? 'club' : summer && roll < 0.2 ? 'free' : roll < 0.36 ? 'loan' : 'club';
    const from = kind === 'free' ? null : rng.pick(pool.length > 0 ? pool : [club.clubId]);
    const age = youth ? rng.int(16, 18) : kind === 'free' ? rng.int(26, 33) : kind === 'loan' ? rng.int(18, 22) : rng.int(19, 31);
    const gen = club.strength + rng.int(-6, 7) + (kind === 'loan' ? -2 : 0);
    const nation = from ? countryOfClub(from) : rng.pick(['BRA', 'ARG', 'SEN', 'POR', 'NED', 'CIV', 'ESP', 'SRB', countryOfClub(club.clubId)]);
    const p = generateMgmtPlayer(rng, nation, rng.pick(SQUAD_TEMPLATE), gen, age);
    const value = playerValue(p.gen, p.age) * (youth ? 0.15 : 1);
    const fee = kind === 'free' ? 0 : kind === 'loan' ? Math.round((value * 0.06) / 1000) * 1000 : Math.round(value / 1000) * 1000;
    out.push({ ...p, fee, clubId: from, loan: kind === 'loan' || undefined, contractYears: kind === 'free' ? 0 : p.contractYears });
  }
  // Les rapports de la cellule de recrutement restent en tête de liste.
  const reports = club.market.filter((p) => p.report && p.report.year >= ac.year - 1);
  club.market = [...reports, ...out.sort((a, b) => b.gen - a.gen)];
  const m = ensureMercato(ac);
  m.brokenOff = [];
}

// ---------------------------------------------------------------------------
// Négociation
// ---------------------------------------------------------------------------

/** Salaire réclamé : plus élevé si tu viens d'un club moins huppé que le sien. */
function wageAskFor(ac: AfterCareerState, p: MgmtMarketPlayer): number {
  const club = ac.club;
  if (!club) return p.weeklyWage;
  const gap = prestigeOf(p.clubId) - prestigeOf(club.clubId);
  const factor = 1 + clamp(gap / 60, -0.15, 0.35) + (p.clubId === null ? 0.1 : 0) - (ac.coach?.skills.scouting ?? 0) * 0.02;
  return Math.round((playerWage(p.gen) * factor) / 10) * 10;
}

export function startNegotiation(career: Career, playerId: string, rng: Rng): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  if (!ac || !club) return '';
  const m = ensureMercato(ac);
  if (!windowInfo(ac).open) return 'Le mercato est fermé.';
  if (club.squad.length >= SQUAD_MAX) return `Effectif complet (${SQUAD_MAX} joueurs maximum).`;
  if (m.brokenOff.includes(playerId)) return 'Ce club ne veut plus entendre parler de toi pour l\'instant.';
  const p = club.market.find((x) => x.id === playerId);
  if (!p) return 'Joueur introuvable.';
  const scouting = (ac.coach?.skills.scouting ?? 0) * 0.02 + (ac.coach?.staff.scout ?? 0) * 0.015;
  // Plancher : un club vend plus cher un titulaire important ou à un rival plus faible.
  const importance = p.clubId && p.gen >= strengthOf(ac, p.clubId) ? 0.08 : 0;
  const floor = Math.round((p.fee * clamp(rng.float(0.8, 0.96) + importance - scouting, 0.65, 1)) / 1000) * 1000;
  const direct = p.fee === 0 || p.loan;
  m.negotiation = {
    playerId,
    stage: direct ? 'contract' : 'fee',
    asking: p.fee,
    floor,
    patience: 3,
    counter: null,
    fee: direct ? p.fee : 0,
    wageAsk: wageAskFor(ac, p),
    message: direct ? (p.fee === 0 ? `${p.name} est libre : discute directement de son contrat.` : `Prêt jusqu'à la fin de saison : discute de son salaire.`) : `${p.clubId ? getClub(p.clubId).name : 'Le club'} demande environ ${p.fee.toLocaleString('fr-FR')} €.`,
    tone: 'neutral',
  };
  return '';
}

export function cancelNegotiation(career: Career): string {
  const m = career.afterCareer?.mercato;
  if (m) m.negotiation = null;
  return '';
}

function breakOff(m: MercatoState, neg: TransferNegotiation, text: string): string {
  m.brokenOff.push(neg.playerId);
  m.negotiation = null;
  return text;
}

/** Offre d'indemnité (part du prix demandé). */
export function offerFee(career: Career, factor: number, rng: Rng): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const m = ac?.mercato;
  const neg = m?.negotiation;
  if (!ac || !club || !m || !neg || neg.stage !== 'fee') return '';
  const p = club.market.find((x) => x.id === neg.playerId);
  if (!p) return cancelNegotiation(career);
  const amount = Math.round((neg.asking * factor) / 1000) * 1000;
  if (amount > club.budget) {
    neg.message = `Budget insuffisant : il te reste ${club.budget.toLocaleString('fr-FR')} €.`;
    neg.tone = 'bad';
    return '';
  }
  if (amount >= neg.floor) {
    neg.fee = amount;
    neg.stage = 'contract';
    neg.counter = null;
    neg.message = `Accord trouvé à ${amount.toLocaleString('fr-FR')} € ! Place au contrat de ${p.name}.`;
    neg.tone = 'good';
    return '';
  }
  neg.patience--;
  if (neg.patience <= 0) {
    p.fee = Math.round((p.fee * 1.08) / 1000) * 1000;
    return breakOff(m, neg, `${p.clubId ? getClub(p.clubId).name : 'Le vendeur'} met fin aux discussions pour ${p.name}.`);
  }
  // Contre-proposition entre ton offre et le prix demandé, jamais sous le plancher.
  const step = neg.asking >= 1_000_000 ? 10_000 : 1000;
  neg.counter = Math.min(neg.asking, Math.round(Math.max(neg.floor, (amount + neg.asking) / 2 + rng.int(-2, 2) * step) / step) * step);
  neg.message = `Offre de ${amount.toLocaleString('fr-FR')} € refusée. Contre-proposition : ${neg.counter.toLocaleString('fr-FR')} €.`;
  neg.tone = 'neutral';
  return '';
}

export function acceptCounter(career: Career): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const neg = ac?.mercato?.negotiation;
  if (!ac || !club || !neg || neg.counter === null) return '';
  if (neg.counter > club.budget) {
    neg.message = 'Budget insuffisant pour la contre-proposition.';
    neg.tone = 'bad';
    return '';
  }
  neg.fee = neg.counter;
  neg.counter = null;
  neg.stage = 'contract';
  neg.message = `Indemnité fixée à ${neg.fee.toLocaleString('fr-FR')} €. Place au contrat.`;
  neg.tone = 'good';
  return '';
}

/** Chance que le joueur accepte ton contrat (affichée comme indication). */
export function contractChance(ac: AfterCareerState, p: MgmtMarketPlayer, wageFactor: number, role: ContractRole): number {
  const club = ac.club;
  if (!club) return 0;
  const inXI = p.gen >= club.strength - 1;
  const roleBonus = role === 'starter' ? (inXI ? 0.2 : 0.08) : role === 'prospect' ? (p.age <= 21 ? 0.12 : -0.3) : p.age >= 30 ? 0.05 : -0.05;
  const prestige = (prestigeOf(club.clubId) - prestigeOf(p.clubId)) / 70;
  return clamp(0.5 + (wageFactor - 1) * 2.2 + roleBonus + prestige + (rep(ac) - 40) / 300 + (p.loan ? 0.15 : 0), 0.05, 0.97);
}

/** Proposition de contrat au joueur. */
export function offerContract(career: Career, wageFactor: number, years: number, role: ContractRole, rng: Rng): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const m = ac?.mercato;
  const neg = m?.negotiation;
  const coach = ac?.coach;
  if (!ac || !club || !m || !neg || !coach || neg.stage !== 'contract') return '';
  const idx = club.market.findIndex((x) => x.id === neg.playerId);
  const p = club.market[idx];
  if (!p) return cancelNegotiation(career);
  // Prêt : le club prêteur garde la moitié du salaire à sa charge.
  const wage = Math.round((neg.wageAsk * wageFactor * (p.loan ? 0.5 : 1)) / 10) * 10;
  const bonus = p.clubId === null ? wage * 4 : 0;
  if (wageBill(club) + wage > m.wageBudget) {
    neg.message = `Masse salariale dépassée : ${(wageBill(club) + wage).toLocaleString('fr-FR')} € pour un plafond de ${m.wageBudget.toLocaleString('fr-FR')} €/sem. Vends ou libère un salaire.`;
    neg.tone = 'bad';
    return '';
  }
  if (neg.fee + bonus > club.budget) {
    neg.message = 'Budget transferts insuffisant pour finaliser.';
    neg.tone = 'bad';
    return '';
  }
  if (club.squad.length >= SQUAD_MAX) return breakOff(m, neg, `Effectif complet (${SQUAD_MAX} joueurs maximum).`);
  if (!rng.chance(contractChance(ac, p, wageFactor, role))) {
    neg.patience--;
    const why = wageFactor < 1 ? 'le salaire proposé ne lui convient pas' : role === 'prospect' && p.age > 21 ? 'il refuse d\'être considéré comme un espoir' : 'il hésite à rejoindre ton projet';
    if (neg.patience <= 0) return breakOff(m, neg, `${p.name} refuse définitivement : ${why}.`);
    neg.message = `${p.name} refuse : ${why}. Il reste ouvert à une meilleure offre.`;
    neg.tone = 'bad';
    return '';
  }
  // Signature
  club.budget -= neg.fee + bonus;
  club.market.splice(idx, 1);
  const { fee: _fee, clubId: from, loan, report: _report, ...base } = p;
  const signed: MgmtPlayer = { ...base, weeklyWage: wage, contractYears: loan ? 1 : years, morale: role === 'starter' ? 80 : 74, starter: false, fitness: 100, status: role === 'starter' ? 'starter' : role === 'prospect' ? 'youth' : 'rotation', playtime: undefined, unrest: 0, wantsOut: false };
  if (loan && from) signed.loanFrom = from;
  club.squad.push(signed);
  m.negotiation = null;
  coach.cohesion = clamp(coach.cohesion - 2, 0, 100);
  if (role === 'starter' && ac.week > 2) coach.promises.push({ playerId: signed.id, until: ac.week - 2 + 6 });
  if (neg.fee > 0 && !loan) ledgerBuy(ac, coach, p.name, neg.fee);
  else if (!loan) ensureLedgerIn(ac, coach);
  if (from && !loan && ac.league?.strengths[from] !== undefined && p.gen >= (ac.league.strengths[from] ?? 60)) ac.league.strengths[from] = Math.round(((ac.league.strengths[from] ?? 60) - 0.4) * 10) / 10;
  pushNews(m, { y: ac.year, w: ac.week, name: p.name, pos: p.position, gen: p.gen, from: from ?? null, to: club.clubId, fee: neg.fee, kind: loan ? 'loan' : from ? 'transfer' : 'free', mine: true });
  return loan
    ? `${p.name} arrive en prêt de ${from ? getClub(from).name : '?'} jusqu'à la fin de la saison.`
    : `${p.name} signe ${years} an(s) (${wage.toLocaleString('fr-FR')} €/sem., ${ROLE_LABEL[role].toLowerCase()})${neg.fee > 0 ? ` pour ${neg.fee.toLocaleString('fr-FR')} €` : ' libre de tout contrat'} !`;
}

function ensureLedgerIn(ac: AfterCareerState, coach: CoachProfile): void {
  const t = coach.ledger?.transfers;
  if (t) t.in++;
  void ac;
}

// ---------------------------------------------------------------------------
// Offres reçues
// ---------------------------------------------------------------------------

/** Clubs capables d'acheter un joueur : plus forts que lui, de préférence du même pays. */
function buyerFor(ac: AfterCareerState, p: MgmtPlayer, rng: Rng): string | null {
  const club = ac.club;
  if (!club) return null;
  const country = countryOfClub(club.clubId);
  const pool = CLUBS.filter((c) => c.id !== club.clubId && c.avgGen >= p.gen - 3 && c.avgGen <= p.gen + 10);
  if (pool.length === 0) return null;
  const weights = pool.map((c) => (getLeague(c.leagueId).countryCode === country ? 2 : 1) * (1 + c.prestige / 50));
  return rng.weighted(pool, weights).id;
}

function makeBid(ac: AfterCareerState, p: MgmtPlayer, rng: Rng, deadline: boolean, listed = false): TransferBid | null {
  const club = ac.club;
  const buyer = buyerFor(ac, p, rng);
  if (!club || !buyer) return null;
  const value = playerValue(p.gen, p.age);
  const fee = Math.round((value * (listed ? rng.float(0.7, 1) : rng.float(0.9, deadline ? 1.5 : 1.35))) / 10_000) * 10_000;
  const w = windowInfo(ac);
  return { id: rng.id('bid'), playerId: p.id, clubId: buyer, fee, until: Math.min(ac.week + 2, w.closes), wantsMove: !!p.wantsOut || (!listed && prestigeOf(buyer) >= prestigeOf(club.clubId) + 6) };
}

/** Le mercato de la semaine : offres pour tes joueurs, échéances, transferts des clubs adverses. */
export function weeklyMercato(career: Career, rng: Rng): Note[] {
  const ac = career.afterCareer;
  const club = ac?.club;
  if (!ac || !club || ac.unemployed || ac.mode !== 'coach') return [];
  const m = ensureMercato(ac);
  const notes: Note[] = [];
  const w = windowInfo(ac);
  // Échéances dépassées
  m.bids = m.bids.filter((b) => {
    const alive = w.open && ac.week <= b.until && club.squad.some((p) => p.id === b.playerId);
    if (!alive) {
      const p = club.squad.find((x) => x.id === b.playerId);
      if (p && b.wantsMove) {
        p.morale = clamp(p.morale - 6, 10, 100);
        notes.push({ text: `${p.name} est déçu : l'offre de ${getClub(b.clubId).name} est restée sans réponse.`, tone: 'bad' });
      }
    }
    return alive;
  });
  if (m.negotiation && !w.open) m.negotiation = null;
  if (!w.open) return notes;
  const youth = !!ac.league?.youth;
  // Offres pour tes joueurs
  const targets = club.squad.filter((p) => !p.loanFrom && (p.gen >= club.strength - 3 || p.wantsOut) && p.injuredWeeks === 0 && !m.bids.some((b) => b.playerId === p.id));
  const count = youth ? (rng.chance(0.2) ? 1 : 0) : (rng.chance(0.55) ? 1 : 0) + (w.deadline && rng.chance(0.6) ? 1 : 0);
  for (let i = 0; i < count && targets.length > 0 && m.bids.length < 4; i++) {
    const p = rng.weighted(targets, targets.map((x) => Math.max(1, x.gen - club.strength + 5) * (x.age <= 25 ? 1.4 : 1) * (x.wantsOut ? 3 : 1)));
    targets.splice(targets.indexOf(p), 1);
    const bid = makeBid(ac, p, rng, w.deadline);
    if (bid) {
      m.bids.push(bid);
      notes.push({ text: `📨 ${getClub(bid.clubId).name} propose ${bid.fee.toLocaleString('fr-FR')} € pour ${p.name}${w.deadline ? ' (dernier jour du mercato !)' : ''}.`, tone: 'neutral' });
    }
  }
  // Joueurs listés : les acheteurs se manifestent, à prix plus bas.
  const listed = (m.listed ?? []).map((id) => club.squad.find((p) => p.id === id)).filter((p): p is MgmtPlayer => !!p && !m.bids.some((b) => b.playerId === p.id));
  for (const p of listed) {
    if (m.bids.length >= 5 || !rng.chance(youth ? 0.25 : 0.5)) continue;
    const bid = makeBid(ac, p, rng, false, true);
    if (bid) {
      m.bids.push(bid);
      notes.push({ text: `📨 ${getClub(bid.clubId).name} se manifeste pour ${p.name} (listé) : ${bid.fee.toLocaleString('fr-FR')} €.`, tone: 'neutral' });
    }
  }
  // Transferts entre clubs adverses
  if (!youth) for (const n of aiTransfers(ac, rng, w.deadline ? 3 : rng.int(1, 2))) notes.push(n);
  return notes;
}

export function respondBid(career: Career, bidId: string, action: 'accept' | 'refuse' | 'counter', rng: Rng): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const coach = ac?.coach;
  const m = ac?.mercato;
  if (!ac || !club || !coach || !m) return '';
  const bid = m.bids.find((b) => b.id === bidId);
  const p = bid ? club.squad.find((x) => x.id === bid.playerId) : undefined;
  if (!bid || !p) return '';
  const buyer = getClub(bid.clubId).name;
  const sell = (fee: number): string => {
    if (club.squad.length <= SQUAD_MIN) return `Effectif trop court pour vendre (${SQUAD_MIN} joueurs minimum).`;
    club.budget += fee;
    club.squad = club.squad.filter((x) => x.id !== p.id);
    if (coach.captainId === p.id) coach.captainId = null;
    coach.promises = coach.promises.filter((pr) => pr.playerId !== p.id);
    coach.cohesion = clamp(coach.cohesion - (p.starter ? 3 : 1), 0, 100);
    m.bids = m.bids.filter((b) => b.playerId !== p.id);
    m.listed = (m.listed ?? []).filter((id) => id !== p.id);
    ledgerSale(ac, coach, p.name, fee);
    const league = ac.league;
    if (league?.strengths[bid.clubId] !== undefined && p.gen > (league.strengths[bid.clubId] ?? 60)) league.strengths[bid.clubId] = Math.round(((league.strengths[bid.clubId] ?? 60) + 0.5) * 10) / 10;
    pushNews(m, { y: ac.year, w: ac.week, name: p.name, pos: p.position, gen: p.gen, from: club.clubId, to: bid.clubId, fee, kind: 'transfer', mine: true });
    return `${p.name} part à ${buyer} pour ${fee.toLocaleString('fr-FR')} €.`;
  };
  if (action === 'accept') return sell(bid.fee);
  if (action === 'counter') {
    if (bid.countered) return '';
    bid.countered = true;
    const ask = Math.round((bid.fee * 1.2) / 10_000) * 10_000;
    if (rng.chance(0.35 + (coach.skills.scouting ?? 0) * 0.05 + (bid.wantsMove ? 0.1 : 0))) {
      bid.fee = ask;
      return `${buyer} accepte de monter à ${ask.toLocaleString('fr-FR')} €. À toi de valider.`;
    }
    m.bids = m.bids.filter((b) => b.id !== bid.id);
    if (bid.wantsMove) p.morale = clamp(p.morale - 8, 10, 100);
    return `${buyer} se retire : ${p.name}${bid.wantsMove ? ' est furieux' : ' reste au club'}.`;
  }
  m.bids = m.bids.filter((b) => b.id !== bid.id);
  if (bid.wantsMove) {
    p.morale = clamp(p.morale - 12, 10, 100);
    coach.cohesion = clamp(coach.cohesion - 2, 0, 100);
    return `Tu refuses : ${p.name} rêvait de ${buyer} et le vit très mal.`;
  }
  p.morale = clamp(p.morale + 3, 10, 100);
  return `Tu refuses l'offre de ${buyer}. ${p.name} apprécie ta confiance.`;
}

// ---------------------------------------------------------------------------
// Prêts
// ---------------------------------------------------------------------------

export function canLoanOut(ac: AfterCareerState, p: MgmtPlayer): boolean {
  return !!ac.club && windowInfo(ac).open && !p.loanFrom && p.age <= 23 && ac.club.squad.length > 19 && ac.coach?.captainId !== p.id;
}

/** Prête un jeune pour qu'il joue : il revient en fin de saison, plus fort s'il a eu du temps de jeu. */
export function loanOutPlayer(career: Career, playerId: string, rng: Rng): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const coach = ac?.coach;
  if (!ac || !club || !coach) return '';
  const p = club.squad.find((x) => x.id === playerId);
  if (!p) return '';
  if (!canLoanOut(ac, p)) return 'Prêt impossible (mercato fermé, joueur de plus de 23 ans ou effectif trop court).';
  const youth = !!ac.league?.youth;
  const country = countryOfClub(club.clubId);
  const pool = CLUBS.filter((c) => c.id !== club.clubId && getLeague(c.leagueId).countryCode === country && Math.abs(baseStrength(c.id, youth) - (p.gen + 1)) <= 5);
  const dest = pool.length > 0 ? rng.pick(pool).id : rng.pick(CLUBS.filter((c) => c.id !== club.clubId)).id;
  const m = ensureMercato(ac);
  club.squad = club.squad.filter((x) => x.id !== p.id);
  coach.promises = coach.promises.filter((pr) => pr.playerId !== p.id);
  m.bids = m.bids.filter((b) => b.playerId !== p.id);
  m.listed = (m.listed ?? []).filter((id) => id !== p.id);
  m.loansOut.push({ player: { ...p, starter: false }, clubId: dest, level: baseStrength(dest, youth), since: ac.year });
  pushNews(m, { y: ac.year, w: ac.week, name: p.name, pos: p.position, gen: p.gen, from: club.clubId, to: dest, fee: 0, kind: 'loan', mine: true });
  return `${p.name} est prêté à ${getClub(dest).name} jusqu'à la fin de la saison.`;
}

// ---------------------------------------------------------------------------
// Transferts entre clubs adverses
// ---------------------------------------------------------------------------

function aiTransfers(ac: AfterCareerState, rng: Rng, count: number): Note[] {
  const league = ac.league;
  const club = ac.club;
  if (!league || !club) return [];
  const m = ensureMercato(ac);
  const notes: Note[] = [];
  const others = league.clubIds.filter((id) => id !== club.clubId);
  for (let i = 0; i < count && others.length > 1; i++) {
    // Un club du championnat achète (ou vend) un joueur : sa force évolue.
    const buys = rng.chance(0.55);
    const local = rng.pick(others);
    const ls = league.strengths[local] ?? 60;
    const partnerPool = CLUBS.filter((c) => c.id !== local && c.id !== club.clubId && (buys ? c.avgGen <= ls + 2 && c.avgGen >= ls - 10 : c.avgGen >= ls));
    if (partnerPool.length === 0) continue;
    const partner = rng.pick(partnerPool).id;
    const seller = buys ? partner : local;
    const buyer = buys ? local : partner;
    const ss = strengthOf(ac, seller);
    const gen = clamp(Math.round(ss + rng.int(-1, 5)), 45, 92);
    const age = rng.int(20, 30);
    const pos: Position = rng.pick(SQUAD_TEMPLATE);
    const name = generateMgmtPlayer(new Rng(rng.int(1, 1e9)), countryOfClub(seller), pos, gen, age).name;
    const fee = Math.round((playerValue(gen, age) * rng.float(0.9, 1.3)) / 10_000) * 10_000;
    const delta = clamp((gen - ls) / 10 + 0.25, 0.1, 0.9);
    league.strengths[local] = Math.round((ls + (buys ? delta : -delta)) * 10) / 10;
    pushNews(m, { y: ac.year, w: ac.week, name, pos, gen, from: seller, to: buyer, fee, kind: 'transfer' });
    if (gen >= ls + 3 && fee >= 5_000_000) notes.push({ text: `🔁 ${getClub(buyer).shortName} s'offre ${name} (${pos}, GEN ${gen}) pour ${(fee / 1e6).toFixed(1).replace('.', ',')} M€.`, tone: 'neutral' });
  }
  return notes.slice(0, 1);
}

// ---------------------------------------------------------------------------
// Fin de saison
// ---------------------------------------------------------------------------

/** Retours de prêt (dans les deux sens) et nouvelle masse salariale. */
export function endSeasonMercato(ac: AfterCareerState, rng: Rng, rank: number): Note[] {
  const club = ac.club;
  if (!club) return [];
  const m = ensureMercato(ac);
  const notes: Note[] = [];
  // Joueurs prêtés chez toi : ils rentrent dans leur club.
  const loanees = club.squad.filter((p) => p.loanFrom);
  for (const p of loanees) {
    pushNews(m, { y: ac.year, w: ac.week, name: p.name, pos: p.position, gen: p.gen, from: club.clubId, to: p.loanFrom ?? null, fee: 0, kind: 'return', mine: true });
    notes.push({ text: `Fin de prêt : ${p.name} retourne à ${getClub(p.loanFrom as string).name}.`, tone: 'neutral' });
  }
  club.squad = club.squad.filter((p) => !p.loanFrom);
  // Tes jeunes prêtés reviennent : temps de jeu = progression.
  for (const l of m.loansOut) {
    const p = l.player;
    const played = l.level >= p.gen - 3 && l.level <= p.gen + 6;
    const gain = played ? rng.int(2, 5) : rng.int(0, 2);
    p.gen = clamp(p.gen + gain, 30, Math.max(p.potential, p.gen));
    p.morale = played ? 75 : 60;
    p.fitness = 100;
    p.starter = false;
    p.bench = false;
    if (club.squad.length < SQUAD_MAX) {
      club.squad.push(p);
      notes.push({ text: `Retour de prêt : ${p.name} revient de ${getClub(l.clubId).shortName}${gain > 0 ? ` (+${gain} GEN)` : ''}.`, tone: gain >= 2 ? 'good' : 'neutral' });
    } else notes.push({ text: `${p.name} reste à ${getClub(l.clubId).shortName} : ton effectif est complet.`, tone: 'neutral' });
  }
  m.loansOut = [];
  m.bids = [];
  m.negotiation = null;
  // Masse salariale : le président la relève si les résultats suivent.
  const over = club.objectiveRank - rank;
  m.wageBudget = Math.round(Math.max(wageBill(club) * 1.08, m.wageBudget * (over >= 0 ? 1.08 : 0.97)));
  return notes;
}

/** Plafond salarial d'un nouveau club (signature). */
export function resetMercato(ac: AfterCareerState): void {
  const club = ac.club;
  ac.mercato = { bids: [], negotiation: null, loansOut: [], news: ac.mercato?.news ?? [], wageBudget: club ? Math.round(wageBill(club) * 1.15) : 0, brokenOff: [] };
}

// ---------------------------------------------------------------------------
// Liste des transferts, vente express, résiliation
// ---------------------------------------------------------------------------

export function isListed(ac: AfterCareerState, playerId: string): boolean {
  return !!ac.mercato?.listed?.includes(playerId);
}

/** Place (ou retire) un joueur sur la liste des transferts : il attire des offres, mais son moral baisse. */
export function toggleListedPlayer(career: Career, playerId: string): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  if (!ac || !club) return '';
  const p = club.squad.find((x) => x.id === playerId);
  if (!p || p.loanFrom) return '';
  const m = ensureMercato(ac);
  m.listed ??= [];
  if (m.listed.includes(playerId)) {
    m.listed = m.listed.filter((id) => id !== playerId);
    p.morale = clamp(p.morale + 4, 10, 100);
    return `${p.name} est retiré de la liste des transferts.`;
  }
  m.listed.push(playerId);
  p.morale = clamp(p.morale - 8, 10, 100);
  return `${p.name} est placé sur la liste des transferts${windowInfo(ac).open ? '' : ' (les offres arriveront à l\'ouverture du mercato)'}.`;
}

/** Prix d'une vente express (fenêtre ouverte) : on brade pour conclure tout de suite. */
export function quickSaleFee(p: MgmtPlayer, youth: boolean): number {
  return Math.round((playerValue(p.gen, p.age) * 0.72 * (youth ? 0.15 : 1)) / 1000) * 1000;
}

export function quickSell(career: Career, playerId: string): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const coach = ac?.coach;
  if (!ac || !club || !coach) return '';
  if (!windowInfo(ac).open) return 'Le mercato est fermé.';
  const p = club.squad.find((x) => x.id === playerId);
  if (!p || p.loanFrom) return '';
  if (club.squad.length <= SQUAD_MIN) return `Effectif trop court pour vendre (${SQUAD_MIN} joueurs minimum).`;
  const fee = quickSaleFee(p, !!ac.league?.youth);
  const m = ensureMercato(ac);
  club.budget += fee;
  club.squad = club.squad.filter((x) => x.id !== p.id);
  if (coach.captainId === p.id) coach.captainId = null;
  coach.promises = coach.promises.filter((pr) => pr.playerId !== p.id);
  m.bids = m.bids.filter((b) => b.playerId !== p.id);
  m.listed = (m.listed ?? []).filter((id) => id !== p.id);
  ledgerSale(ac, coach, p.name, fee);
  pushNews(m, { y: ac.year, w: ac.week, name: p.name, pos: p.position, gen: p.gen, from: club.clubId, to: null, fee, kind: 'transfer', mine: true });
  return `${p.name} est vendu en urgence pour ${fee.toLocaleString('fr-FR')} €.`;
}

/** Indemnité de résiliation : la moitié du salaire restant dû. */
export function releaseCost(ac: AfterCareerState, p: MgmtPlayer): number {
  return Math.round((p.weeklyWage * ac.seasonWeeks * Math.max(1, p.contractYears) * 0.5) / 1000) * 1000;
}

export function releasePlayer(career: Career, playerId: string): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const coach = ac?.coach;
  if (!ac || !club || !coach) return '';
  const p = club.squad.find((x) => x.id === playerId);
  if (!p || p.loanFrom) return '';
  if (club.squad.length <= SQUAD_MIN) return `Effectif trop court (${SQUAD_MIN} joueurs minimum).`;
  const cost = releaseCost(ac, p);
  if (cost > club.budget) return `Indemnité de ${cost.toLocaleString('fr-FR')} € : budget insuffisant.`;
  club.budget -= cost;
  club.squad = club.squad.filter((x) => x.id !== p.id);
  if (coach.captainId === p.id) coach.captainId = null;
  coach.promises = coach.promises.filter((pr) => pr.playerId !== p.id);
  coach.cohesion = clamp(coach.cohesion - 1, 0, 100);
  const m = ensureMercato(ac);
  m.bids = m.bids.filter((b) => b.playerId !== p.id);
  m.listed = (m.listed ?? []).filter((id) => id !== p.id);
  pushNews(m, { y: ac.year, w: ac.week, name: p.name, pos: p.position, gen: p.gen, from: club.clubId, to: null, fee: 0, kind: 'free', mine: true });
  return `Contrat de ${p.name} résilié (${cost.toLocaleString('fr-FR')} € d'indemnité). Sa masse salariale est libérée.`;
}
