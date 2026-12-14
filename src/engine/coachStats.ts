import type { AfterCareerState, CoachCompKind, CoachH2H, CoachLedger, CoachMatchLog, CoachPlayerRecord, CoachProfile, CoachSeasonRecord, CoachStats, CoachStreaks, Career, MgmtClub } from '../store/types';
import { getClub } from '../data/clubs';
import { playerValue, rankOf, sortedTable } from './management';
import type { MatchReport } from './management';
import type { Rng } from './random';

// ============================================================================
// Carnet de l'entraîneur : chaque match, chaque saison, chaque joueur,
// chaque adversaire. Tout est agrégé au fil de l'eau (la sauvegarde reste
// légère) ; seul le journal des matchs est plafonné.
// ============================================================================

/** Nombre maximal de matchs détaillés conservés (les agrégats, eux, ne perdent rien). */
export const LOG_MAX = 400;

function zero(): CoachStats {
  return { matches: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0 };
}

function zeroStreaks(): CoachStreaks {
  return { win: 0, unbeaten: 0, loss: 0, clean: 0, winless: 0 };
}

/** Crée le carnet à la volée (anciennes sauvegardes : les totaux existants servent de base). */
export function ensureLedger(ac: AfterCareerState, coach: CoachProfile): CoachLedger {
  if (coach.ledger) return coach.ledger;
  const base = coach.stats;
  coach.ledger = {
    since: ac.year,
    log: [],
    byComp: { league: { ...base }, cup: zero(), europe: zero() },
    home: zero(),
    away: zero(),
    cleanSheets: 0,
    failedToScore: 0,
    shootouts: [0, 0],
    liveMatches: 0,
    cur: zeroStreaks(),
    best: zeroStreaks(),
    h2h: {},
    players: {},
    seasons: [],
    trail: { year: ac.year, ranks: [], pts: [] },
    transfers: { in: 0, out: 0, spent: 0, earned: 0 },
    sacked: 0,
    debuts: 0,
  };
  return coach.ledger;
}

function add(st: CoachStats, gf: number, ga: number): void {
  st.matches++;
  st.goalsFor += gf;
  st.goalsAgainst += ga;
  if (gf > ga) st.wins++;
  else if (gf < ga) st.losses++;
  else st.draws++;
}

export interface LedgerMatch {
  kind: CoachCompKind;
  name: string;
  opponentId: string;
  home: boolean;
  gf: number;
  ga: number;
  pensWon?: boolean;
  pensScore?: string;
  live: boolean;
  report?: MatchReport;
  oppCoach?: string;
}

/** Enregistre un match de l'entraîneur dans le carnet. */
export function ledgerMatch(ac: AfterCareerState, coach: CoachProfile, club: MgmtClub, m: LedgerMatch): void {
  const L = ensureLedger(ac, coach);
  const { gf, ga } = m;
  add(L.byComp[m.kind], gf, ga);
  add(m.home ? L.home : L.away, gf, ga);
  if (ga === 0) L.cleanSheets++;
  if (gf === 0) L.failedToScore++;
  if (gf === ga && m.pensWon !== undefined) L.shootouts[m.pensWon ? 0 : 1]++;
  if (m.live) L.liveMatches++;

  // Séries
  const c = L.cur;
  const win = gf > ga;
  const loss = gf < ga;
  c.win = win ? c.win + 1 : 0;
  c.unbeaten = loss ? 0 : c.unbeaten + 1;
  c.loss = loss ? c.loss + 1 : 0;
  c.clean = ga === 0 ? c.clean + 1 : 0;
  c.winless = win ? 0 : c.winless + 1;
  for (const k of Object.keys(c) as Array<keyof CoachStreaks>) L.best[k] = Math.max(L.best[k], c[k]);

  // Homme du match et bilans individuels
  let motm: string | undefined;
  if (m.report && m.report.played.length > 0) {
    const best = [...m.report.played].sort((a, b) => b.rating - a.rating)[0];
    for (const pl of m.report.played) {
      const p = club.squad.find((x) => x.id === pl.id);
      if (!p) continue;
      const key = `${club.clubId}:${p.id}`;
      let rec: CoachPlayerRecord | undefined = L.players[key];
      if (!rec) {
        rec = { name: p.name, pos: p.position, club: club.clubId, apps: 0, goals: 0, assists: 0, rSum: 0, rN: 0, motm: 0, from: ac.year, to: ac.year, homegrown: p.homegrown || undefined };
        L.players[key] = rec;
        if (p.homegrown) L.debuts++;
      }
      rec.apps++;
      rec.rSum = Math.round((rec.rSum + pl.rating) * 10) / 10;
      rec.rN++;
      rec.to = ac.year;
      rec.pos = p.position;
      if (best && best.id === pl.id) {
        rec.motm++;
        motm = p.name;
      }
    }
    const bump = (id: string, field: 'goals' | 'assists') => {
      const rec = L.players[`${club.clubId}:${id}`];
      if (rec) rec[field]++;
    };
    for (const id of m.report.scorerIds) bump(id, 'goals');
    for (const id of m.report.assistIds) bump(id, 'assists');
  }

  const entry: CoachMatchLog = { y: ac.year, w: ac.week, c: m.kind, n: m.name, club: club.clubId, opp: m.opponentId, h: m.home, gf, ga };
  if (m.pensScore || m.pensWon !== undefined) {
    if (gf === ga) {
      entry.pw = m.pensWon;
      if (m.pensScore) entry.p = m.pensScore;
    }
  }
  if (m.live) entry.live = true;
  if (motm) entry.motm = motm;
  L.log.push(entry);
  if (L.log.length > LOG_MAX) L.log.splice(0, L.log.length - LOG_MAX);

  // Records de matchs
  const diff = gf - ga;
  if (diff > 0 && (!L.bestWin || diff > L.bestWin.gf - L.bestWin.ga || (diff === L.bestWin.gf - L.bestWin.ga && gf > L.bestWin.gf))) L.bestWin = entry;
  if (diff < 0 && (!L.worstLoss || diff < L.worstLoss.gf - L.worstLoss.ga || (diff === L.worstLoss.gf - L.worstLoss.ga && ga > L.worstLoss.ga))) L.worstLoss = entry;
  if (!L.mostGoals || gf + ga > L.mostGoals.gf + L.mostGoals.ga) L.mostGoals = entry;

  // Face-à-face
  const h: CoachH2H = (L.h2h[m.opponentId] ??= { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 });
  h.p++;
  h.gf += gf;
  h.ga += ga;
  if (win) h.w++;
  else if (loss) h.l++;
  else h.d++;

  // Duels d'entraîneurs
  if (m.oppCoach) {
    entry.oc = m.oppCoach;
    const duels = (L.duels ??= {});
    const dd = (duels[m.oppCoach] ??= { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, club: m.opponentId });
    dd.p++;
    dd.gf += gf;
    dd.ga += ga;
    dd.club = m.opponentId;
    if (win) dd.w++;
    else if (loss) dd.l++;
    else dd.d++;
  }

  // Trajectoire en championnat
  if (m.kind === 'league' && ac.league) {
    if (L.trail.year !== ac.year) L.trail = { year: ac.year, ranks: [], pts: [] };
    L.trail.ranks.push(rankOf(ac.league, club.clubId));
    L.trail.pts.push(ac.league.table.find((r) => r.clubId === club.clubId)?.points ?? 0);
  }
}

function cupLine(ac: AfterCareerState): string[] {
  return ac.cups
    .filter((c) => c.results.length > 0 || c.won)
    .map((c) => {
      if (c.won) return `${c.name} : vainqueur`;
      const last = c.results[c.results.length - 1] ?? '';
      const round = last.split(' : ')[0] ?? '';
      return c.alive ? `${c.name} : en course (${round})` : `${c.name} : éliminé (${round.toLowerCase()})`;
    });
}

/** Clôt la saison dans le carnet (fin de saison, limogeage, départ ou démission). */
export function ledgerCloseSeason(ac: AfterCareerState, coach: CoachProfile, opts: { objectives?: [number, number]; trophies?: string[]; left?: string } = {}): void {
  const club = ac.club;
  const league = ac.league;
  if (!club || !league) return;
  const L = ensureLedger(ac, coach);
  // Pas de doublon (fin de saison après un départ déjà enregistré).
  if (L.seasons.some((s) => s.year === ac.year && s.club === club.clubId)) return;
  const row = league.table.find((r) => r.clubId === club.clubId);
  const top = [...club.squad].sort((a, b) => b.goals - a.goals)[0];
  const rec: CoachSeasonRecord = {
    year: ac.year,
    club: club.clubId,
    league: league.name,
    tier: league.tier,
    youth: league.youth,
    rank: rankOf(league, club.clubId),
    teams: league.clubIds.length,
    pts: row?.points ?? 0,
    objectiveRank: club.objectiveRank,
    st: { ...coach.seasonStats },
    cups: cupLine(ac),
    trophies: opts.trophies ?? [],
    rep: coach.reputation,
    ranks: L.trail.year === ac.year ? [...L.trail.ranks] : [],
  };
  if (top && top.goals > 0) rec.scorer = { name: top.name, goals: top.goals };
  if (opts.objectives) rec.objectives = opts.objectives;
  if (opts.left) rec.left = opts.left;
  L.seasons.push(rec);
  if (opts.left === 'limogé') L.sacked++;
}

/** Achat enregistré dans le carnet. */
export function ledgerBuy(ac: AfterCareerState, coach: CoachProfile, name: string, fee: number): void {
  const t = ensureLedger(ac, coach).transfers;
  t.in++;
  t.spent += fee;
  if (!t.topBuy || fee > t.topBuy.fee) t.topBuy = { name, fee, year: ac.year };
}

/** Vente enregistrée dans le carnet. */
export function ledgerSale(ac: AfterCareerState, coach: CoachProfile, name: string, fee: number): void {
  const t = ensureLedger(ac, coach).transfers;
  t.out++;
  t.earned += fee;
  if (!t.topSale || fee > t.topSale.fee) t.topSale = { name, fee, year: ac.year };
}

/** Vente par l'entraîneur (prix enregistré dans le carnet). */
export function sellCoachPlayer(career: Career, playerId: string, rng: Rng): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const coach = ac?.coach;
  if (!ac || !club || !coach) return '';
  const idx = club.squad.findIndex((p) => p.id === playerId);
  const p = club.squad[idx];
  if (!p) return 'Joueur introuvable.';
  if (club.squad.length <= 16) return 'Effectif trop court pour vendre (16 joueurs minimum).';
  const fee = Math.round((playerValue(p.gen, p.age) * rng.float(0.8, 1.1)) / 1000) * 1000;
  club.budget += fee;
  club.squad.splice(idx, 1);
  if (coach.captainId === p.id) coach.captainId = null;
  ledgerSale(ac, coach, p.name, fee);
  return `${p.name} est vendu ${fee.toLocaleString('fr-FR')} €.`;
}

// ---------------------------------------------------------------------------
// Lectures (affichage)
// ---------------------------------------------------------------------------

export function pct(n: number, d: number): number {
  return d > 0 ? Math.round((n / d) * 100) : 0;
}

export function ratio(n: number, d: number, digits = 2): string {
  return d > 0 ? (n / d).toFixed(digits).replace('.', ',') : '–';
}

export function pointsPerGame(st: CoachStats): string {
  return ratio(st.wins * 3 + st.draws, st.matches);
}

export function avgRating(r: CoachPlayerRecord): number {
  return r.rN > 0 ? Math.round((r.rSum / r.rN) * 100) / 100 : 0;
}

export function clubShort(id: string): string {
  try {
    return getClub(id).shortName;
  } catch {
    return id;
  }
}

export function clubName(id: string): string {
  try {
    return getClub(id).name;
  } catch {
    return id;
  }
}

/** Libellé de score du point de vue de l'entraîneur (« 3–1 », « 1–1 (t.a.b. 4–3) »). */
export function logScore(m: CoachMatchLog): string {
  return `${m.gf}–${m.ga}${m.pw !== undefined ? ` (t.a.b.${m.p ? ` ${m.p}` : ''}${m.pw ? '' : ' perdus'})` : ''}`;
}

export function outcomeOf(m: CoachMatchLog): 'W' | 'D' | 'L' {
  return m.gf > m.ga ? 'W' : m.gf < m.ga ? 'L' : 'D';
}

/** Meilleure saison : rang relatif à l'objectif puis points par match. */
export function bestSeason(L: CoachLedger): CoachSeasonRecord | undefined {
  const full = L.seasons.filter((s) => !s.left && s.st.matches > 0);
  return [...full].sort((a, b) => b.trophies.length - a.trophies.length || (a.tier - b.tier) || a.rank - b.rank || b.pts - a.pts)[0];
}

/** Position actuelle au classement (saison en cours) et rangs voisins. */
export function tablePosition(ac: AfterCareerState): { rank: number; teams: number; gapAbove: number | null; gapBelow: number | null } | null {
  if (!ac.league || !ac.club) return null;
  const t = sortedTable(ac.league);
  const i = t.findIndex((r) => r.clubId === ac.club?.clubId);
  const me = t[i];
  if (!me) return null;
  return { rank: i + 1, teams: t.length, gapAbove: i > 0 ? (t[i - 1]?.points ?? 0) - me.points : null, gapBelow: i < t.length - 1 ? me.points - (t[i + 1]?.points ?? 0) : null };
}
