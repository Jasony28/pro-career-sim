import type { Career, ReportTone, SeasonObjective, SeasonObjectiveKind } from '../store/types';
import { addTransaction } from './finance';
import { pushMessage } from './inbox';
import { getPositionInfo } from './progression';
import { clamp, Rng } from './random';

// ============================================================================
// Objectifs de saison fixés par le coach : récompense si atteints, sanction sinon.
// ============================================================================

interface ObjectiveEvent {
  text: string;
  tone: ReportTone;
}

const LABELS: Record<SeasonObjectiveKind, (t: number) => string> = {
  goals: (t) => `Marquer ${t} buts`,
  assists: (t) => `Délivrer ${t} passes décisives`,
  starts: (t) => `Être titulaire ${t} fois`,
  appearances: (t) => `Disputer ${t} matchs`,
  cleanSheets: (t) => `Garder ${t} fois ta cage inviolée`,
  rating: (t) => `Note moyenne ≥ ${t.toFixed(1)}`,
};

/** Valeur actuelle d'un objectif d'après les statistiques de la saison. */
export function objectiveProgress(career: Career, o: SeasonObjective): number {
  const s = career.seasonStats;
  switch (o.kind) {
    case 'goals':
      return s.goals;
    case 'assists':
      return s.assists;
    case 'starts':
      return s.starts;
    case 'appearances':
      return s.appearances;
    case 'cleanSheets':
      return s.cleanSheets;
    case 'rating':
      return s.ratedMatches >= 5 ? Math.round((s.ratingSum / s.ratedMatches) * 100) / 100 : 0;
  }
}

function make(kind: SeasonObjectiveKind, target: number, rewardWeeks: number): SeasonObjective {
  return { kind, target, label: LABELS[kind](target), rewardWeeks, achieved: false };
}

/** Fixe les objectifs de la saison selon le poste et le statut dans l'effectif. */
export function generateObjectives(career: Career): SeasonObjective[] {
  const { player } = career;
  const group = getPositionInfo(player.position).group;
  const status = player.squadStatus;
  const weight = status === 'star' ? 1.25 : status === 'starter' ? 1 : status === 'rotation' ? 0.6 : status === 'substitute' ? 0.35 : 0.2;
  const list: SeasonObjective[] = [];
  const pos = player.position;
  const goalBase = pos === 'BU' ? 15 : pos === 'AG' || pos === 'AD' ? 9 : pos === 'MOC' ? 8 : pos === 'MC' ? 4 : 0;
  const assistBase = pos === 'MOC' ? 9 : pos === 'AG' || pos === 'AD' ? 7 : pos === 'MC' ? 6 : pos === 'DG' || pos === 'DD' ? 4 : pos === 'BU' ? 4 : 0;
  if (goalBase > 0) list.push(make('goals', Math.max(1, Math.round(goalBase * weight)), 6));
  if (assistBase > 0 && list.length < 2) list.push(make('assists', Math.max(1, Math.round(assistBase * weight)), 5));
  if (group === 'DEF' || group === 'GK') list.push(make('cleanSheets', Math.max(2, Math.round((group === 'GK' ? 12 : 10) * weight)), 6));
  if (status === 'star' || status === 'starter') list.push(make('starts', status === 'star' ? 30 : 24, 4));
  else list.push(make('appearances', status === 'rotation' ? 22 : status === 'substitute' ? 12 : 6, 4));
  if (status === 'star' || status === 'starter') list.push(make('rating', status === 'star' ? 7.2 : 6.9, 4));
  return list.slice(0, 3);
}

/** Objectifs de la saison en cours (créés si absents : nouvelle saison ou ancienne sauvegarde). */
export function ensureObjectives(career: Career): SeasonObjective[] {
  if (!career.objectives || career.objectives.year !== career.clock.year) {
    career.objectives = { year: career.clock.year, list: generateObjectives(career) };
  }
  return career.objectives.list;
}

/** Vérifie chaque semaine les objectifs atteints (message du coach à la première réussite). */
export function checkObjectives(career: Career, rng: Rng): ObjectiveEvent[] {
  const events: ObjectiveEvent[] = [];
  for (const o of ensureObjectives(career)) {
    if (o.achieved || o.kind === 'rating') continue;
    if (objectiveProgress(career, o) >= o.target) {
      o.achieved = true;
      career.player.gauges.morale = clamp(career.player.gauges.morale + 3, 0, 100);
      events.push({ text: `Objectif du coach atteint : ${o.label.toLowerCase()} !`, tone: 'good' });
      pushMessage(career, rng, {
        category: 'coach',
        from: career.clubStaff.coach,
        subject: 'Objectif atteint',
        body: `${o.label} : c'est fait. Bravo, continue sur cette lancée. La prime sera versée en fin de saison.`,
      });
    }
  }
  return events;
}

/** Bilan de fin de saison : primes pour les objectifs atteints, sanction pour les autres. */
export function resolveObjectives(career: Career): ObjectiveEvent[] {
  const list = career.objectives?.year === career.clock.year ? career.objectives.list : [];
  if (list.length === 0) return [];
  const { player } = career;
  let reward = 0;
  let hit = 0;
  for (const o of list) {
    if (o.kind === 'rating') o.achieved = objectiveProgress(career, o) >= o.target;
    if (o.achieved) {
      hit++;
      reward += o.rewardWeeks * career.contract.weeklyWage;
    }
  }
  const missed = list.length - hit;
  player.relations.coach = clamp(player.relations.coach + hit * 4 - missed * 5, 0, 100);
  career.statusPressure += hit - missed;
  if (reward > 0) {
    career.finances = addTransaction(career.finances, { season: career.clock.year, week: career.clock.week, label: 'Primes d\'objectifs', amount: reward, category: 'prime' });
  }
  const events: ObjectiveEvent[] = [];
  if (missed === 0) events.push({ text: `Tous les objectifs du coach sont remplis (${hit}/${list.length}). Prime versée.`, tone: 'good' });
  else if (hit > 0) events.push({ text: `Objectifs du coach : ${hit}/${list.length} atteints. Prime partielle, le coach attend plus.`, tone: 'neutral' });
  else events.push({ text: `Aucun objectif du coach atteint cette saison. Ta place est remise en question.`, tone: 'bad' });
  return events;
}
