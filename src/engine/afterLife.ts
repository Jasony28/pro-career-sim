import type { Career } from '../store/types';
import type { WeeklyBreakdown } from './finance';
import { addTransaction } from './finance';
import { getClub } from '../data/clubs';
import { getLeague } from '../data/leagues';
import { getStaff } from '../data/investments';
import { coachWeeklyWage } from './afterCareer';
import { ensureLife, maybeLifeEvent, weeklyLife, yearlyLife } from './life';
import { maybePrivateEvent, weeklyPrivateLife } from './privateLife';
import { housingWeeklyCost, weeklyPassiveIncome, yearlyInvestmentReturns } from './wealth';
import { Rng } from './random';
import { pushMessage } from './inbox';

// ============================================================================
// Vie privée pendant l'après-carrière : le temps passe, la famille vit,
// le train de vie coûte, les placements rapportent, les événements tombent.
// (Partagé par les modes Entraîneur, Président et Agent.)
// ============================================================================

type Note = { text: string; tone: 'good' | 'bad' | 'neutral' };

/** Le calendrier de la vie privée suit celui de l'après-carrière. */
export function syncClock(career: Career): void {
  const ac = career.afterCareer;
  if (!ac) return;
  career.clock.year = ac.year;
  career.clock.week = Math.max(1, Math.min(ac.week, 52));
}

/** Pays de résidence fiscale : celui du club dirigé, sinon celui du dernier club. */
function taxCountryLeague(career: Career) {
  const ac = career.afterCareer;
  const clubId = ac?.club?.clubId ?? career.clubId;
  return getLeague(getClub(clubId).leagueId);
}

/** Revenu brut hebdomadaire du métier (entraîneur : club + sélection). */
export function jobWeeklyGross(career: Career): { club: number; national: number } {
  const ac = career.afterCareer;
  if (!ac || ac.mode !== 'coach' || ac.unemployed || !ac.league) return { club: 0, national: 0 };
  const coach = ac.coach;
  const club = Math.round(coachWeeklyWage(ac.league.leagueId, ac.league.youth) * (coach?.wageMult ?? 1));
  const national = coach?.national ? Math.round((8_000 + coach.reputation * 250) / 100) * 100 : 0;
  return { club, national };
}

/** Budget hebdomadaire de l'après-carrière, au même format que celui du joueur. */
export function retiredBreakdown(career: Career): WeeklyBreakdown {
  const gross = jobWeeklyGross(career);
  const total = gross.club + gross.national;
  const league = taxCountryLeague(career);
  const tax = Math.round(total * league.taxRate);
  const housingCost = housingWeeklyCost(career);
  const staffCost = career.lifestyle.staff.reduce((s, id) => s + getStaff(id).weeklyCost, 0);
  return {
    gross: total,
    tax,
    taxRate: league.taxRate,
    agentFee: 0,
    agentRate: 0,
    netSalary: total - tax,
    housingCost,
    staffCost,
    netAfterLifestyle: total - tax - housingCost - staffCost,
  };
}

/** Semaine de vie privée (appelée par la boucle de l'après-carrière, tous modes confondus). */
export function weeklyAfterLife(career: Career, rng: Rng): Note[] {
  const ac = career.afterCareer;
  if (!ac) return [];
  syncClock(career);
  ensureLife(career);
  const notes: Note[] = [];
  if (!ac.lifeInit) {
    ac.lifeInit = true;
    // Les messages du joueur sont archivés : une nouvelle vie commence.
    for (const m of career.inbox) m.read = true;
    const role = ac.mode === 'coach' ? 'entraîneur' : ac.mode === 'owner' ? 'président' : 'agent';
    pushMessage(career, rng, {
      from: 'Ton entourage',
      category: 'système',
      subject: `Nouvelle vie : ${role}`,
      body: `Les crampons sont raccrochés, mais la vie continue. Famille, patrimoine, placements, image publique et bien-être restent entre tes mains dans l'onglet Vie. Ton train de vie, lui, continue de coûter chaque semaine.`,
    });
  }
  // Les contrats d'image de joueur prennent fin avec la retraite sportive.
  if (career.sponsors.length > 0) {
    career.sponsors = [];
    notes.push({ text: 'Tes contrats d\'image de joueur arrivent à leur terme.', tone: 'neutral' });
  }
  weeklyPrivateLife(career, []);
  for (const e of weeklyLife(career, [], rng)) notes.push({ text: e.text, tone: e.tone });
  // Train de vie (logement + staff privé)
  const housing = housingWeeklyCost(career);
  const staff = career.lifestyle.staff.reduce((s, id) => s + getStaff(id).weeklyCost, 0);
  if (housing + staff > 0) career.finances = addTransaction(career.finances, { season: ac.year, week: ac.week, label: 'Train de vie (logement, staff)', amount: -(housing + staff), category: 'train de vie' });
  // Loyers des placements immobiliers
  const rent = weeklyPassiveIncome(career).rent;
  if (rent > 0) career.finances = addTransaction(career.finances, { season: ac.year, week: ac.week, label: 'Loyers perçus', amount: rent, category: 'investissement' });
  // Événements de vie (un à la fois)
  if (career.pendingEvents.length === 0 && ac.week >= 2) {
    const ev = maybePrivateEvent(career, rng) ?? maybeLifeEvent(career, rng);
    if (ev) career.pendingEvents.push(ev);
  }
  if (career.player.gauges.energy < 0 || Number.isNaN(career.player.gauges.energy)) career.player.gauges.energy = 50;
  return notes;
}

/** Fin d'année : placements, vacances, famille, anniversaire. */
export function yearlyAfterLife(career: Career, rng: Rng): Note[] {
  const ac = career.afterCareer;
  if (!ac) return [];
  syncClock(career);
  const notes: Note[] = [];
  for (const e of yearlyInvestmentReturns(career, rng)) notes.push({ text: e.text, tone: e.tone });
  for (const e of yearlyLife(career, rng)) notes.push({ text: e.text, tone: e.tone });
  career.player.age++;
  career.player.injury = null;
  notes.push({ text: `Tu fêtes tes ${career.player.age} ans.`, tone: 'neutral' });
  return notes;
}
