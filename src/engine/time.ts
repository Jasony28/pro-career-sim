import type { SeasonClock } from '../store/types';

/** Nombre de semaines dans une saison (pré-saison, championnat, trêves, mercatos, vacances). */
export const SEASON_WEEKS = 46;

/** Année de départ de toute nouvelle carrière (saison 2026/27). */
export const START_YEAR = 2026;

/** Premier lundi à partir du 1er juillet de l'année donnée. */
export function seasonStartDate(year: number): Date {
  const d = new Date(Date.UTC(year, 6, 1));
  const day = d.getUTCDay();
  const offset = (8 - day) % 7;
  d.setUTCDate(d.getUTCDate() + offset);
  return d;
}

/** Date (lundi) correspondant à une semaine de saison. */
export function clockToDate(clock: SeasonClock): Date {
  const d = seasonStartDate(clock.year);
  d.setUTCDate(d.getUTCDate() + (clock.week - 1) * 7);
  return d;
}

const SHORT_DATE = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
const LONG_DATE = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export function formatShortDate(d: Date): string {
  return SHORT_DATE.format(d);
}

export function formatLongDate(d: Date): string {
  return LONG_DATE.format(d);
}

/** « 2026/27 » */
export function seasonLabel(year: number): string {
  return `${year}/${String((year + 1) % 100).padStart(2, '0')}`;
}

/** Période de la saison, utile pour l'affichage. */
export function seasonPhaseLabel(week: number): string {
  if (week <= 5) return 'Pré-saison';
  if (week <= 8) return 'Début de saison · Mercato d\'été';
  if (week <= 26) return 'Phase aller';
  if (week <= 30) return 'Mercato d\'hiver';
  if (week <= 42) return 'Phase retour';
  if (week <= 44) return 'Sprint final';
  return 'Vacances';
}

/** Index absolu d'une semaine (année × 100 + semaine), pour les délais et expirations. */
export function absoluteWeek(year: number, week: number): number {
  return year * 100 + week;
}

/** Ajoute n semaines à un index absolu (passage de saison géré). */
export function addWeeks(abs: number, n: number): number {
  let year = Math.floor(abs / 100);
  let week = (abs % 100) + n;
  while (week > SEASON_WEEKS) {
    week -= SEASON_WEEKS;
    year++;
  }
  return year * 100 + week;
}

/** Nombre de semaines écoulées entre deux index absolus. */
export function weeksBetween(fromAbs: number, toAbs: number): number {
  const lin = (a: number): number => Math.floor(a / 100) * SEASON_WEEKS + (a % 100);
  return lin(toAbs) - lin(fromAbs);
}
