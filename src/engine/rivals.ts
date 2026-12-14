import type { AfterCareerState, CoachDifficulty, CoachPhilosophy, MgmtLeague, RivalCoach } from '../store/types';
import { getClub } from '../data/clubs';
import { getPhilosophy, PHILOSOPHIES } from '../data/coach';
import { NATIONS } from '../data/nations';
import type { AiStrength, MatchSetup } from './management';
import { baseStrength, countryOfClub, rankOf } from './management';
import { clamp, Rng } from './random';
import { generatePersonName } from './squad';

// ============================================================================
// Entraîneurs adverses : chaque club a un coach (nom, âge, style, qualité),
// une dynamique et un banc qui peut sauter. Ce sont eux qui font que le monde
// résiste : leurs équipes ont, comme la tienne, un vestiaire et un plan de jeu.
// ============================================================================

type Note = { text: string; tone: 'good' | 'bad' | 'neutral' };

/** Ce que tout club professionnel tire de son staff, de sa causerie et de son vestiaire. */
export const AI_BASE = 1.2;

export const DIFFICULTIES: Record<CoachDifficulty, { label: string; mod: number; board: number; hint: string }> = {
  easy: { label: 'Facile', mod: -2.2, board: 0.7, hint: 'Entraîneurs adverses plus faibles, conseil patient.' },
  normal: { label: 'Normal', mod: 0, board: 1, hint: 'Un monde équilibré : il faut mériter ses titres.' },
  hard: { label: 'Difficile', mod: 1.8, board: 1.3, hint: 'Adversaires mieux coachés, conseil exigeant.' },
};

export const STYLE_LABEL: Record<RivalCoach['style'], string> = {
  possession: 'Possession',
  counter: 'Contre-attaque',
  gegenpress: 'Gegenpressing',
  lowblock: 'Bloc bas',
  youth: 'Formateur',
  pragmatic: 'Pragmatique',
};

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function clubStrength(clubId: string): number {
  try {
    return baseStrength(clubId, false);
  } catch {
    return 60;
  }
}

/** Crée un entraîneur crédible pour un club : les grands clubs attirent les meilleurs. */
export function makeRival(clubId: string, year: number, rng: Rng, taken?: Set<string>): RivalCoach {
  let country = 'FRA';
  try {
    country = countryOfClub(clubId);
  } catch {
    /* club inconnu : nationalité par défaut */
  }
  const nation = rng.chance(0.6) ? country : rng.pick(NATIONS).code;
  let name: { firstName: string; lastName: string } = { firstName: '', lastName: '' };
  // Deux entraîneurs en activité ne portent jamais le même nom (les duels sont suivis par nom).
  for (let tries = 0; tries < 12; tries++) {
    try {
      name = generatePersonName(tries < 8 ? nation : rng.pick(NATIONS).code, rng);
    } catch {
      name = generatePersonName('FRA', rng);
    }
    if (!taken?.has(`${name.firstName} ${name.lastName}`)) break;
  }
  const strength = clubStrength(clubId);
  const rating = clamp(Math.round(4 + (strength - 62) / 6 + rng.normal(0, 1.3)), 1, 10);
  const styles: Array<RivalCoach['style']> = [...PHILOSOPHIES.map((p) => p.id as CoachPhilosophy), 'pragmatic', 'pragmatic'];
  return { name: `${name.firstName} ${name.lastName}`, nation, age: rng.int(38, 63), rating, style: rng.pick(styles), since: year - rng.int(0, 3), matches: 0, wins: 0 };
}

function takenNames(ac: AfterCareerState): Set<string> {
  return new Set(Object.values(ac.rivals ?? {}).map((r) => r.name));
}

/** Lecture sans effet de bord (affichage) : même entraîneur que celui qui sera enregistré. */
export function peekRival(ac: AfterCareerState, clubId: string): RivalCoach {
  return ac.rivals?.[clubId] ?? makeRival(clubId, ac.year, new Rng(hash(`${clubId}:${ac.year}`)), takenNames(ac));
}

/** Crée les entraîneurs de tous les clubs du championnat (début de saison). */
export function seedRivals(ac: AfterCareerState): void {
  for (const id of ac.league?.clubIds ?? []) if (!ac.club || id !== ac.club.clubId) rivalOf(ac, id);
}

/** L'entraîneur d'un club (créé à la volée, de façon stable). */
export function rivalOf(ac: AfterCareerState, clubId: string): RivalCoach {
  const reg = (ac.rivals ??= {});
  let r = reg[clubId];
  if (!r) {
    r = makeRival(clubId, ac.year, new Rng(hash(`${clubId}:${ac.year}`)), takenNames(ac));
    reg[clubId] = r;
  }
  return r;
}

export function difficultyOf(ac: AfterCareerState): CoachDifficulty {
  return ac.mode === 'coach' ? (ac.coach?.difficulty ?? 'normal') : 'normal';
}

/** Bonus de force d'un club adverse : entraîneur, dynamique, difficulté. */
export function rivalBonus(ac: AfterCareerState, clubId: string): number {
  if (ac.club && clubId === ac.club.clubId) return 0;
  const r = rivalOf(ac, clubId);
  const form = ac.league?.form?.[clubId] ?? 0;
  return AI_BASE + (r.rating - 5) * 0.3 + form * 0.6 + DIFFICULTIES[difficultyOf(ac)].mod;
}

/** Plan de jeu d'un club adverse (style de son entraîneur). */
export function rivalSetup(ac: AfterCareerState, clubId: string): MatchSetup | undefined {
  const r = rivalOf(ac, clubId);
  if (r.style === 'pragmatic') return undefined;
  const philo = getPhilosophy(r.style);
  if (!philo) return undefined;
  return { mentality: 'balanced', formation: '4-4-2', pressing: r.style === 'gegenpress', forMult: philo.forMult, againstMult: philo.againstMult };
}

export function aiFor(ac: AfterCareerState): AiStrength {
  return { bonus: (id) => rivalBonus(ac, id), setup: (id) => rivalSetup(ac, id) };
}

/** Classement attendu d'un club d'après la hiérarchie des forces. */
function expected(league: MgmtLeague, clubId: string): number {
  const s = league.strengths[clubId] ?? 60;
  return league.clubIds.filter((id) => id !== clubId && (league.strengths[id] ?? 60) > s).length + 1;
}

/** Remplace l'entraîneur d'un club (limogeage, démission, départ). */
export function replaceRival(ac: AfterCareerState, clubId: string, rng: Rng): RivalCoach {
  const old = ac.rivals?.[clubId];
  const fresh = makeRival(clubId, ac.year, rng, takenNames(ac));
  fresh.since = ac.year;
  if (old) fresh.rating = clamp(fresh.rating + (rng.chance(0.5) ? 1 : 0), 1, 10);
  (ac.rivals ??= {})[clubId] = fresh;
  return fresh;
}

/** Comptabilise les résultats des entraîneurs de la journée. */
export function rivalsRecord(ac: AfterCareerState, league: MgmtLeague, round: number): void {
  for (const f of league.fixtures) {
    if (f.round !== round || f.hg === null || f.ag === null) continue;
    for (const [id, gf, ga] of [
      [f.home, f.hg, f.ag],
      [f.away, f.ag, f.hg],
    ] as const) {
      if (ac.club && id === ac.club.clubId) continue;
      const r = rivalOf(ac, id);
      r.matches++;
      if (gf > ga) r.wins++;
    }
  }
}

/** Le banc qui saute : un club en crise peut limoger son entraîneur en cours de saison. */
export function rivalsWeekly(ac: AfterCareerState, rng: Rng): Note[] {
  const league = ac.league;
  if (!league || league.youth) return [];
  const round = ac.week - 2;
  if (round < 8 || round > league.rounds - 3) return [];
  const notes: Note[] = [];
  const n = league.clubIds.length;
  for (const id of league.clubIds) {
    if (ac.club && id === ac.club.clubId) continue;
    const rank = rankOf(league, id);
    const gap = rank - expected(league, id);
    const form = league.form?.[id] ?? 0;
    const r = rivalOf(ac, id);
    // Sous la barre, en série noire, loin de l'objectif : le président perd patience.
    if (gap >= 4 && form <= -1 && rank > n / 2 && rng.chance(0.18)) {
      const fresh = replaceRival(ac, id, rng);
      notes.push({ text: `🔄 ${getClub(id).name} limoge ${r.name} (${rank}e). ${fresh.name} prend le relais.`, tone: 'neutral' });
      break;
    }
  }
  return notes;
}

/** Bilan des entraîneurs en fin de saison : progression, limogeages, retraites. */
export function rivalsEndSeason(ac: AfterCareerState, rng: Rng): Note[] {
  const league = ac.league;
  if (!league) return [];
  const notes: Note[] = [];
  for (const id of league.clubIds) {
    if (ac.club && id === ac.club.clubId) continue;
    const r = rivalOf(ac, id);
    const rank = rankOf(league, id);
    const gap = expected(league, id) - rank;
    r.age++;
    if (gap >= 3) r.rating = clamp(r.rating + 1, 1, 10);
    else if (gap <= -4) r.rating = clamp(r.rating - 1, 1, 10);
    if (rank === 1 && !league.youth) notes.push({ text: `🏆 ${r.name} offre le titre à ${getClub(id).name}.`, tone: 'neutral' });
    const sacked = !league.youth && gap <= -5 && rng.chance(0.6);
    const retires = r.age >= 66 && rng.chance(0.35);
    if (sacked || retires) {
      const fresh = replaceRival(ac, id, rng);
      notes.push({ text: sacked ? `🔄 ${getClub(id).name} se sépare de ${r.name} (${rank}e, attendu ${expected(league, id)}e). Arrivée de ${fresh.name}.` : `👋 ${r.name} (${r.age} ans) prend sa retraite. ${fresh.name} lui succède à ${getClub(id).name}.`, tone: 'neutral' });
    }
  }
  return notes.slice(0, 4);
}

/** L'entraîneur à surveiller : celui du club juste au-dessus (ou juste en dessous si tu es en tête). */
export function closestRival(ac: AfterCareerState): { clubId: string; coach: RivalCoach } | null {
  const league = ac.league;
  const club = ac.club;
  if (!league || !club) return null;
  const rank = rankOf(league, club.clubId);
  const table = [...league.table].sort((a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf);
  const other = table[rank === 1 ? 1 : rank - 2];
  if (!other) return null;
  return { clubId: other.clubId, coach: peekRival(ac, other.clubId) };
}

/** Sur la sellette : club très en deçà de son rang attendu, en mauvaise passe. */
export function onTheHotSeat(ac: AfterCareerState, clubId: string): boolean {
  const league = ac.league;
  if (!league) return false;
  const gap = rankOf(league, clubId) - expected(league, clubId);
  return gap >= 3 && (league.form?.[clubId] ?? 0) <= -0.6;
}

/** Change le niveau de difficulté (option de jeu, modifiable à tout moment). */
export function setDifficulty(ac: AfterCareerState, d: CoachDifficulty): string {
  if (!ac.coach) return '';
  ac.coach.difficulty = d;
  return `Difficulté : ${DIFFICULTIES[d].label}. ${DIFFICULTIES[d].hint}`;
}
