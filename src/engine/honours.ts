import type { AfterCareerState, MgmtClub } from '../store/types';
import type { MatchReport } from './management';
import { clamp } from './random';

// ============================================================================
// Distinctions : joueur du mois, entraîneur du mois, trophées internes de fin
// de saison (joueur de la saison, meilleur buteur, révélation).
// ============================================================================

type Note = { text: string; tone: 'good' | 'bad' | 'neutral' };

const MONTH_WEEKS = 4;

/** Après chaque match : notes des joueurs, points du mois. */
export function trackHonours(ac: AfterCareerState, report: MatchReport, gf: number, ga: number, league: boolean): void {
  const coach = ac.coach;
  if (!coach || ac.mode !== 'coach') return;
  const month = (coach.month ??= { ratings: {}, points: 0, games: 0 });
  const season = (coach.seasonRatings ??= {});
  for (const r of report.played) {
    const m = (month.ratings[r.id] ??= [0, 0]);
    m[0] += r.rating;
    m[1]++;
    const s = (season[r.id] ??= [0, 0]);
    s[0] += r.rating;
    s[1]++;
  }
  if (league) {
    month.points += gf > ga ? 3 : gf === ga ? 1 : 0;
    month.games++;
  }
}

function pick(club: MgmtClub, ratings: Record<string, [number, number]>, minGames: number, filter: (age: number) => boolean = () => true): { id: string; name: string; avg: number } | null {
  let top: { id: string; name: string; avg: number } | null = null;
  for (const [id, [sum, n]] of Object.entries(ratings)) {
    if (n < minGames) continue;
    const p = club.squad.find((x) => x.id === id);
    if (!p || !filter(p.age)) continue;
    const avg = sum / n;
    if (!top || avg > top.avg) top = { id, name: p.name, avg };
  }
  return top;
}

/** Toutes les 4 semaines : joueur et entraîneur du mois. */
export function weeklyHonours(ac: AfterCareerState): Note[] {
  const coach = ac.coach;
  const club = ac.club;
  if (!coach || !club || ac.mode !== 'coach' || ac.week % MONTH_WEEKS !== 0 || !coach.month) return [];
  const month = coach.month;
  coach.month = { ratings: {}, points: 0, games: 0 };
  const notes: Note[] = [];
  const pom = pick(club, month.ratings, 2);
  if (pom) {
    const p = club.squad.find((x) => x.id === pom.id);
    if (p) p.morale = clamp(p.morale + 6, 10, 100);
    coach.lastPlayerOfMonth = { name: pom.name, avg: Math.round(pom.avg * 10) / 10, year: ac.year, week: ac.week };
    notes.push({ text: `🏅 Joueur du mois : ${pom.name} (note moyenne ${pom.avg.toFixed(1)}).`, tone: 'good' });
  }
  if (month.games >= 3 && month.points >= month.games * 2.75 && !ac.league?.youth) {
    coach.monthAwards = (coach.monthAwards ?? 0) + 1;
    coach.reputation = clamp(coach.reputation + 1, 0, 100);
    notes.push({ text: `🏆 Tu es élu entraîneur du mois (${month.points} pts sur ${month.games * 3}).`, tone: 'good' });
  }
  return notes;
}

/** Fin de saison : trophées internes du club (avant le vieillissement de l'effectif). */
export function endSeasonHonours(ac: AfterCareerState): Note[] {
  const coach = ac.coach;
  const club = ac.club;
  if (!coach || !club || ac.mode !== 'coach') return [];
  const ratings = coach.seasonRatings ?? {};
  coach.seasonRatings = {};
  coach.month = { ratings: {}, points: 0, games: 0 };
  const top = pick(club, ratings, 10);
  const young = pick(club, Object.fromEntries(Object.entries(ratings).filter(([id]) => id !== top?.id)) as Record<string, [number, number]>, 6, (age) => age <= 21);
  const scorer = [...club.squad].sort((a, b) => b.goals - a.goals)[0];
  if (!top || !scorer) return [];
  coach.clubAwards = [...(coach.clubAwards ?? []), { year: ac.year, clubId: club.clubId, best: `${top.name} (${top.avg.toFixed(1)})`, scorer: `${scorer.name} (${scorer.goals} buts)`, young: young ? `${young.name} (${young.avg.toFixed(1)})` : undefined }].slice(-30);
  for (const id of [top.id, young?.id]) {
    const p = id ? club.squad.find((x) => x.id === id) : undefined;
    if (p) p.morale = clamp(p.morale + 8, 10, 100);
  }
  return [{ text: `🌟 Trophées du club : joueur de la saison ${top.name}, meilleur buteur ${scorer.name} (${scorer.goals})${young ? `, révélation ${young.name}` : ''}.`, tone: 'good' }];
}
