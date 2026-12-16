import type { AfterCareerState, Career, MgmtPlayer, PlayerStatus, SeasonReview } from '../store/types';
import { getClub } from '../data/clubs';
import { playerWage } from './management';
import { clamp } from './random';
import type { Rng } from './random';
import { STATUS_LABEL, STATUS_ORDER, statusOf, traitOf } from './dressingRoom';
import { ensureMercato, wageBill } from './transfers';

// ============================================================================
// Prolongations négociées (salaire, durée, statut) et bilan de fin de saison.
// ============================================================================

export const RENEW_TRIES = 3;

export interface RenewalDemand {
  wage: number;
  years: number;
  status: PlayerStatus;
}

/** Ce que l'agent du joueur réclame. */
export function renewalDemand(ac: AfterCareerState, p: MgmtPlayer): RenewalDemand {
  const club = ac.club!;
  const st = statusOf(club, p);
  const trait = traitOf(p);
  const base = Math.max(p.weeklyWage, playerWage(p.gen));
  const mult = { key: 1.45, starter: 1.25, rotation: 1.08, backup: 0.95, youth: 0.9 }[st] * (trait === 'ambitious' ? 1.1 : 1) * ((p.form ?? 6.5) >= 7.2 ? 1.08 : 1);
  const years = p.age <= 24 ? 4 : p.age <= 29 ? 3 : p.age <= 32 ? 2 : 1;
  // Un titulaire sous-utilisé ou un ambitieux réclame un rôle plus important.
  const wantsMore = (trait === 'ambitious' && p.gen >= club.strength) || (p.playtime ?? 1) < 0.3;
  const idx = STATUS_ORDER.indexOf(st);
  const status = wantsMore && idx > 0 && st !== 'youth' ? STATUS_ORDER[idx - 1]! : st;
  return { wage: Math.round((base * mult) / 10) * 10, years, status };
}

/** Probabilité qu'il signe l'offre. */
export function renewalChance(ac: AfterCareerState, p: MgmtPlayer, wage: number, years: number, status: PlayerStatus): number {
  const d = renewalDemand(ac, p);
  const mgmt = ac.coach?.skills.management ?? 0;
  const ratio = wage / Math.max(1, d.wage);
  const statusGap = STATUS_ORDER.indexOf(status) - STATUS_ORDER.indexOf(d.status);
  let c = 0.45 + (ratio - 1) * 1.6 + (p.morale - 60) / 120 + mgmt * 0.04 - Math.abs(years - d.years) * 0.06 - Math.max(0, statusGap) * 0.18 + (p.homegrown ? 0.08 : 0);
  if (p.wantsOut) c -= 0.35;
  if (traitOf(p) === 'pro') c += 0.05;
  return clamp(c, 0.02, 0.97);
}

export function triesLeft(ac: AfterCareerState, p: MgmtPlayer): number {
  return p.renewal && p.renewal.year === ac.year ? Math.max(0, RENEW_TRIES - p.renewal.tries) : RENEW_TRIES;
}

export function offerRenewal(career: Career, playerId: string, wage: number, years: number, status: PlayerStatus, rng: Rng): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  if (!ac || !club) return '';
  const p = club.squad.find((x) => x.id === playerId);
  if (!p || p.loanFrom) return '';
  if (p.contractYears > 2) return `${p.name} est encore sous contrat pour ${p.contractYears} ans.`;
  if (triesLeft(ac, p) <= 0) return `${p.name} ne veut plus entendre parler de prolongation cette saison.`;
  const m = ensureMercato(ac);
  if (wageBill(club) - p.weeklyWage + wage > m.wageBudget * 1.05) return `Masse salariale dépassée : ce salaire ne rentre pas dans ton plafond (${m.wageBudget.toLocaleString('fr-FR')} €/sem.).`;
  const chance = renewalChance(ac, p, wage, years, status);
  p.renewal = { year: ac.year, tries: (p.renewal?.year === ac.year ? p.renewal.tries : 0) + 1 };
  if (!rng.chance(chance)) {
    p.morale = clamp(p.morale - 3, 10, 100);
    if (triesLeft(ac, p) <= 0) {
      if (p.contractYears <= 1) p.leaving = true;
      return `${p.name} claque la porte : il ne prolongera pas${p.contractYears <= 1 ? ' et partira libre en fin de saison' : ' cette saison'}.`;
    }
    return `${p.name} refuse cette offre (encore ${triesLeft(ac, p)} tentative(s)).`;
  }
  p.contractYears = years;
  p.weeklyWage = wage;
  p.status = status;
  p.leaving = false;
  p.wantsOut = false;
  p.unrest = 0;
  p.morale = clamp(p.morale + 8, 10, 100);
  p.renewal = undefined;
  return `${p.name} prolonge de ${years} an(s) (${wage.toLocaleString('fr-FR')} €/sem., ${STATUS_LABEL[status].toLowerCase()}) !`;
}

/** Rappel : cadres en fin de contrat (fin de saison approchante). */
export function contractReminder(ac: AfterCareerState): { text: string; tone: 'bad' } | null {
  const club = ac.club;
  if (!club || ac.mode !== 'coach' || ac.week !== ac.seasonWeeks - 8) return null;
  const list = club.squad.filter((p) => p.contractYears <= 1 && !p.leaving && !p.loanFrom && p.gen >= club.strength - 3 && p.age <= 32);
  if (list.length === 0) return null;
  return { text: `📝 Fin de contrat en vue pour ${list.length} joueur(s) (${list.slice(0, 3).map((p) => p.name).join(', ')}${list.length > 3 ? '…' : ''}) : sans prolongation, ils risquent de partir libres.`, tone: 'bad' };
}

// ---------------------------------------------------------------------------
// Bilan de saison
// ---------------------------------------------------------------------------

export function seasonGrade(rank: number, objectiveRank: number, trophies: number, teams: number): SeasonReview['grade'] {
  let score = objectiveRank - rank + trophies * 2;
  if (rank === 1) score += 1;
  if (rank > teams - 3) score -= 2;
  return score >= 3 ? 'A' : score >= 1 ? 'B' : score >= 0 ? 'C' : score >= -3 ? 'D' : 'E';
}

const VERDICT: Record<SeasonReview['grade'], string> = {
  A: 'Saison exceptionnelle : le président ne tarit pas d\'éloges.',
  B: 'Contrat rempli et même un peu plus : le club est satisfait.',
  C: 'Objectif atteint de justesse : on attend plus la saison prochaine.',
  D: 'Saison décevante : le président s\'interroge.',
  E: 'Saison ratée : ta place est clairement remise en question.',
};

export function buildReview(ac: AfterCareerState, data: Omit<SeasonReview, 'grade' | 'verdict' | 'clubId' | 'year' | 'best' | 'scorer' | 'young'>): SeasonReview | null {
  const club = ac.club;
  const coach = ac.coach;
  if (!club || !coach) return null;
  const grade = seasonGrade(data.rank, data.objectiveRank, data.trophies.length, data.teams);
  const aw = coach.clubAwards?.[coach.clubAwards.length - 1];
  const mine = aw && aw.year === ac.year && aw.clubId === club.clubId ? aw : undefined;
  return { ...data, year: ac.year, clubId: club.clubId, grade, verdict: VERDICT[grade], best: mine?.best, scorer: mine?.scorer, young: mine?.young };
}

export function dismissReview(career: Career): void {
  const r = career.afterCareer?.coach?.review;
  if (r) r.seen = true;
}

export function clubLabel(id: string): string {
  return getClub(id).name;
}
