import type { AcademyGraduate, Career, Fixture, FixtureResult, Foundation, RecordsState, Tribute } from '../store/types';
import { ACADEMY_POSITIONS, FOUNDATION_LEVELS, SHIRT_NUMBERS, hometownsFor } from '../data/dynasty';
import { CLUBS, getClub } from '../data/clubs';
import { getLeague } from '../data/leagues';
import { findNation } from '../data/nations';
import { addTransaction } from './finance';
import { legendScore } from './awards';
import { clamp, Rng } from './random';
import { generatePersonName } from './squad';
import { hashString } from './conditions';
import { pushMessage } from './inbox';
import { clubLeagueId } from './world';

// ============================================================================
// Héritage sportif (v3) : académie / fondation, records & Hall of Fame, hommages.
// ============================================================================

// ---------------------------------------------------------------------------
// Académie
// ---------------------------------------------------------------------------

export const FOUNDATION_MIN_AGE = 22;

export function foundationLevelDef(level: number) {
  return FOUNDATION_LEVELS[clamp(level, 1, FOUNDATION_LEVELS.length) - 1] ?? FOUNDATION_LEVELS[0]!;
}

export function canFound(career: Career): string | null {
  if (career.foundation) return 'Ton académie existe déjà.';
  if (career.player.age < FOUNDATION_MIN_AGE) return `Accessible dès ${FOUNDATION_MIN_AGE} ans.`;
  const cost = FOUNDATION_LEVELS[0]?.cost ?? 0;
  if (career.finances.balance < cost) return `Il te faut ${cost.toLocaleString('fr-FR')} €.`;
  return null;
}

export function foundAcademy(career: Career, rng: Rng): string {
  const reason = canFound(career);
  if (reason) return reason;
  const def = foundationLevelDef(1);
  const city = rng.pick(hometownsFor(career.player.nationality));
  career.finances = addTransaction(career.finances, { season: career.clock.year, week: career.clock.week, label: `Fondation de l'académie (${city})`, amount: -def.cost, category: 'investissement' });
  career.foundation = { city, foundedYear: career.clock.year, level: 1, graduates: [], pros: 0 };
  career.player.relations.fans = clamp(career.player.relations.fans + 5, 0, 100);
  career.player.gauges.reputation = clamp(career.player.gauges.reputation + 2, 0, 100);
  return `L'Académie ${career.player.lastName} ouvre ses portes à ${city} ! Les premiers jeunes arriveront dès la fin de saison.`;
}

export function upgradeAcademy(career: Career): string {
  const f = career.foundation;
  if (!f) return '';
  const next = FOUNDATION_LEVELS[f.level];
  if (!next) return 'Ton académie est déjà au niveau maximal.';
  if (career.finances.balance < next.cost) return 'Fonds insuffisants.';
  career.finances = addTransaction(career.finances, { season: career.clock.year, week: career.clock.week, label: `Académie — niveau ${next.level}`, amount: -next.cost, category: 'investissement' });
  f.level = next.level;
  return `Académie niveau ${next.level} : ${next.label}.`;
}

function graduate(career: Career, f: Foundation, rng: Rng): AcademyGraduate {
  const def = foundationLevelDef(f.level);
  const n = generatePersonName(career.player.nationality, rng);
  const potential = clamp(Math.round(66 + def.potentialBonus + rng.normal(0, 6)), 55, 96);
  return {
    id: rng.id('ag'),
    firstName: n.firstName,
    lastName: n.lastName,
    position: rng.pick(ACADEMY_POSITIONS),
    birthYear: career.clock.year - 15,
    gen: clamp(Math.round(potential * 0.55 + rng.int(-3, 3)), 35, 60),
    potential,
    clubId: null,
    status: 'academy',
    star: false,
  };
}

/** Fin de saison : promotion, progression et signatures pro des jeunes de l'académie. */
export function endSeasonAcademy(career: Career, rng: Rng): string[] {
  const f = career.foundation;
  if (!f) return [];
  const notes: string[] = [];
  const def = foundationLevelDef(f.level);
  career.finances = addTransaction(career.finances, { season: career.clock.year, week: career.clock.week, label: `Fonctionnement de l'académie (${f.city})`, amount: -def.yearlyCost, category: 'investissement' });
  const year = career.clock.year + 1;
  for (const g of f.graduates) {
    if (g.status === 'retired') continue;
    const age = year - g.birthYear;
    const room = g.potential - g.gen;
    if (age <= 23) g.gen = clamp(Math.round(g.gen + room * rng.float(0.18, 0.38)), 30, g.potential);
    else if (age >= 31) g.gen = clamp(g.gen - rng.int(1, 3), 30, 99);
    if (g.status === 'academy' && age >= 18) {
      const targets = CLUBS.filter((c) => c.avgGen >= g.gen + 4 && c.avgGen <= g.gen + 14);
      const club = targets.length > 0 ? rng.weighted(targets, targets.map((c) => c.prestige)) : rng.pick(CLUBS);
      g.clubId = club.id;
      g.status = 'pro';
      f.pros++;
      notes.push(`${g.firstName} ${g.lastName}, formé à l'Académie ${career.player.lastName}, signe son premier contrat pro à ${club.name} !`);
    } else if (g.status === 'pro' && age >= 35) g.status = 'retired';
    // Les meilleurs deviennent des stars du monde simulé (Ballon d'Or, transferts…)
    if (g.status === 'pro' && !g.star && g.gen >= 82 && g.clubId) {
      g.star = true;
      career.world.stars.push({ id: g.id, firstName: g.firstName, lastName: g.lastName, nationality: career.player.nationality, age, position: g.position, clubId: g.clubId, gen: g.gen, goals: 0, assists: 0, matches: 0, ratingSum: 0 });
      notes.push(`${g.firstName} ${g.lastName}, pur produit de ton académie, est désormais une star mondiale !`);
      pushMessage(career, rng, { from: 'Médias', category: 'médias', subject: `${g.firstName} ${g.lastName}, la fierté de ${f.city}`, body: `Formé à l'Académie ${career.player.lastName}, ${g.firstName} ${g.lastName} fait partie des meilleurs joueurs du monde. Il ne manque jamais de remercier son mentor.` });
    }
    if (g.star) {
      const star = career.world.stars.find((s) => s.id === g.id);
      if (star) g.clubId = star.clubId;
      else g.star = false;
    }
  }
  const [lo, hi] = def.graduates;
  const intake = rng.int(lo, hi);
  for (let i = 0; i < intake; i++) f.graduates.push(graduate(career, f, rng));
  // Conserver l'historique compact : retraités les plus anciens supprimés au-delà de 40 entrées
  if (f.graduates.length > 40) {
    const keep = f.graduates.filter((g) => g.status !== 'retired');
    f.graduates = keep.slice(-40);
  }
  career.player.relations.fans = clamp(career.player.relations.fans + f.level * 0.5, 0, 100);
  return notes;
}

// ---------------------------------------------------------------------------
// Records
// ---------------------------------------------------------------------------

export function emptyRecords(): RecordsState {
  return { broken: [], alerted: [], europeGoals: {} };
}

export interface RecordLine {
  id: string;
  label: string;
  scope: 'club' | 'competition' | 'national' | 'world';
  current: number;
  record: number;
  holder: string;
}

function seeded(id: string, min: number, max: number): number {
  return min + (hashString(id) % (max - min + 1));
}

/** Tous les records suivis pour la carrière (valeur courante vs record historique). */
export function recordLines(career: Career): RecordLine[] {
  const lines: RecordLine[] = [];
  const totals = new Map<string, { goals: number; apps: number }>();
  for (const h of career.history) {
    const t = totals.get(h.clubId) ?? { goals: 0, apps: 0 };
    t.goals += h.stats.goals;
    t.apps += h.stats.appearances;
    totals.set(h.clubId, t);
  }
  if (!career.retired) {
    const t = totals.get(career.clubId) ?? { goals: 0, apps: 0 };
    t.goals += career.seasonStats.goals;
    t.apps += career.seasonStats.appearances;
    totals.set(career.clubId, t);
  }
  for (const [clubId, t] of totals) {
    const club = getClub(clubId);
    lines.push({ id: `club_goals:${clubId}`, label: `Meilleur buteur de l'histoire — ${club.name}`, scope: 'club', current: t.goals, record: Math.round(70 + club.prestige * 1.6 + seeded(clubId, 0, 25)), holder: 'Légende du club' });
    lines.push({ id: `club_apps:${clubId}`, label: `Joueur le plus capé — ${club.name}`, scope: 'club', current: t.apps, record: Math.round(330 + club.prestige * 1.5 + seeded(`${clubId}:a`, 0, 60)), holder: 'Fidèle d\'entre les fidèles' });
  }
  // Record de buts sur une saison de championnat (meilleure saison dans chaque championnat)
  const bestByLeague = new Map<string, number>();
  for (const h of career.history) bestByLeague.set(h.leagueId, Math.max(bestByLeague.get(h.leagueId) ?? 0, h.stats.goals));
  if (!career.retired) {
    const leagueId = clubLeagueId(career, career.clubId);
    bestByLeague.set(leagueId, Math.max(bestByLeague.get(leagueId) ?? 0, career.seasonStats.goals));
  }
  for (const [leagueId, best] of bestByLeague) {
    const l = getLeague(leagueId);
    lines.push({ id: `season_goals:${leagueId}`, label: `Buts sur une saison — ${l.name}`, scope: 'competition', current: best, record: l.tier === 1 ? (l.exotic ? 35 : 40 + seeded(leagueId, 0, 8)) : 32 + seeded(leagueId, 0, 6), holder: 'Record de la compétition' });
  }
  const bestEurope = Object.values(career.records.europeGoals).reduce((m, v) => Math.max(m, v), 0);
  lines.push({ id: 'europe_season', label: 'Buts sur une campagne européenne', scope: 'competition', current: bestEurope, record: 17, holder: 'Record de la Ligue des Champions' });
  const nation = findNation(career.player.nationalTeam ?? career.player.nationality);
  if (nation) {
    lines.push({ id: `nat_goals:${nation.code}`, label: `Meilleur buteur de la sélection — ${nation.name}`, scope: 'national', current: career.national.goals, record: Math.round(28 + nation.teamStrength * 0.38 + seeded(nation.code, 0, 10)), holder: 'Icône nationale' });
    lines.push({ id: `nat_caps:${nation.code}`, label: `Recordman des sélections — ${nation.name}`, scope: 'national', current: career.national.caps, record: Math.round(105 + nation.teamStrength * 0.35 + seeded(`${nation.code}:c`, 0, 25)), holder: 'Capitaine historique' });
  }
  const careerGoals = career.history.reduce((s, h) => s + h.stats.goals, 0) + (career.retired ? 0 : career.seasonStats.goals) + career.national.goals;
  lines.push({ id: 'world_goals', label: 'Buts en carrière (record mondial)', scope: 'world', current: careerGoals, record: 900, holder: 'Record absolu' });
  const ballons = career.history.filter((h) => h.ballonDorRank === 1).length;
  lines.push({ id: 'world_ballons', label: 'Ballons d\'Or', scope: 'world', current: ballons, record: 8, holder: 'Record absolu' });
  return lines;
}

/** Contrôle hebdomadaire : alerte d'approche (≥ 90 %) et record battu. */
export function checkRecords(career: Career, rng: Rng): Array<{ text: string; tone: 'good' | 'neutral' }> {
  const out: Array<{ text: string; tone: 'good' | 'neutral' }> = [];
  const r = career.records;
  for (const line of recordLines(career)) {
    if (line.record <= 0 || line.current <= 0) continue;
    const broken = r.broken.some((b) => b.id === line.id);
    if (!broken && line.current > line.record) {
      r.broken.unshift({ id: line.id, label: line.label, value: line.current, previous: line.record, season: career.clock.year });
      career.player.gauges.reputation = clamp(career.player.gauges.reputation + 2, 0, 100);
      career.player.relations.fans = clamp(career.player.relations.fans + 2, 0, 100);
      pushMessage(career, rng, { from: 'Médias', category: 'médias', subject: `Record battu : ${line.label}`, body: `Historique ! Avec ${line.current}, tu dépasses le record de ${line.record} (${line.holder}). Ton nom entre dans la légende.` });
      out.push({ text: `🏛️ RECORD BATTU — ${line.label} (${line.current}, ancien record ${line.record}) !`, tone: 'good' });
    } else if (!broken && !r.alerted.includes(line.id) && line.current >= line.record * 0.9 && line.record - line.current <= 25) {
      r.alerted.push(line.id);
      out.push({ text: `Record en vue — ${line.label} : plus que ${line.record - line.current + 1} pour le battre.`, tone: 'neutral' });
    }
  }
  return out;
}

/** Suivi des buts européens par saison (records de compétition). */
export function trackMatchRecords(career: Career, fixture: Fixture, result: FixtureResult): void {
  if (fixture.kind !== 'europe' || !result.played || result.goals <= 0) return;
  const key = String(career.clock.year);
  career.records.europeGoals[key] = (career.records.europeGoals[key] ?? 0) + result.goals;
}

// ---------------------------------------------------------------------------
// Hommages
// ---------------------------------------------------------------------------

/** Hommages d'un club au moment où tu le quittes (ou à ta retraite). */
export function clubTributes(career: Career, clubId: string): Tribute[] {
  const seasons = career.history.filter((h) => h.clubId === clubId && !h.isLoan);
  const goals = seasons.reduce((s, h) => s + h.stats.goals, 0);
  const apps = seasons.reduce((s, h) => s + h.stats.appearances, 0);
  const titles = career.trophies.filter((t) => t.clubId === clubId && t.kind !== 'individual').length;
  const club = getClub(clubId);
  const out: Tribute[] = [];
  const year = career.clock.year;
  const already = (kind: Tribute['kind']) => career.tributes.some((t) => t.clubId === clubId && t.kind === kind);
  if (!already('retired_number') && (seasons.length >= 8 || goals >= 150 || (apps >= 250 && titles >= 3))) {
    out.push({ clubId, kind: 'retired_number', label: `${club.name} retire le n°${SHIRT_NUMBERS[career.player.position]} en ton honneur`, season: year });
  }
  if (!already('stand') && seasons.length >= 10 && (titles >= 2 || goals >= 120)) {
    out.push({ clubId, kind: 'stand', label: `Une tribune du stade de ${club.name} porte désormais ton nom`, season: year });
  }
  if (!already('statue') && seasons.length >= 6 && (titles >= 5 || (goals >= 200 && titles >= 2))) {
    out.push({ clubId, kind: 'statue', label: `${club.name} érige ta statue devant le stade`, season: year });
  }
  return out;
}

/** Enregistre les hommages d'un club et prévient le joueur. */
export function grantTributes(career: Career, clubId: string, rng: Rng): string[] {
  const list = clubTributes(career, clubId);
  for (const t of list) {
    career.tributes.push(t);
    pushMessage(career, rng, { from: getClub(clubId).name, category: 'club', subject: 'Un hommage pour l\'éternité', body: `${t.label}. Merci pour tout ce que tu as apporté au club.` });
  }
  return list.map((t) => t.label);
}

/** Score de prestige du Hall of Fame (records + hommages + légende). */
export function hallOfFameScore(career: Career): number {
  return legendScore(career) + career.records.broken.length * 25 + career.tributes.length * 40;
}
