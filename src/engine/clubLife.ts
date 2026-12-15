import type { AfterCareerState, BoardRequest, Career, MgmtClub, MgmtPlayer } from '../store/types';
import { getClub, getDerbyRivals } from '../data/clubs';
import { rankOf } from './management';
import { clamp, Rng } from './random';

// ============================================================================
// Vie du club (entraîneur) : derbies, demandes à la direction et chantiers
// d'installations, infirmerie.
// ============================================================================

type Note = { text: string; tone: 'good' | 'bad' | 'neutral' };

// ---------------------------------------------------------------------------
// Derbies
// ---------------------------------------------------------------------------

export function derbyName(ac: AfterCareerState, opponentId: string): string | null {
  const club = ac.club;
  if (!club) return null;
  return getDerbyRivals(club.clubId).find((d) => d.clubId === opponentId)?.name ?? null;
}

/** Après un derby : supporters, président, vestiaire. */
export function resolveDerby(ac: AfterCareerState, opponentId: string, gf: number, ga: number, wonTie = false): Note[] {
  const name = derbyName(ac, opponentId);
  const club = ac.club;
  const coach = ac.coach;
  if (!name || !club || !coach || ac.mode !== 'coach') return [];
  const d = (coach.derbies ??= { w: 0, d: 0, l: 0 });
  const won = gf > ga || wonTie;
  const lost = gf < ga && !wonTie;
  const opp = getClub(opponentId).shortName;
  if (won) {
    d.w++;
    club.fanMood = clamp(club.fanMood + 8, 5, 100);
    club.boardConfidence = clamp(club.boardConfidence + 4, 0, 100);
    coach.cohesion = clamp(coach.cohesion + 2, 0, 100);
    coach.reputation = clamp(coach.reputation + 1, 0, 100);
    for (const p of club.squad) p.morale = clamp(p.morale + 3, 10, 100);
    return [{ text: `🔥 ${name} remporté face à ${opp} : la ville est à vous !`, tone: 'good' }];
  }
  if (lost) {
    d.l++;
    club.fanMood = clamp(club.fanMood - 9, 5, 100);
    club.boardConfidence = clamp(club.boardConfidence - 5, 0, 100);
    for (const p of club.squad) p.morale = clamp(p.morale - 2, 10, 100);
    return [{ text: `💢 ${name} perdu contre ${opp} : les supporters ne digèrent pas.`, tone: 'bad' }];
  }
  d.d++;
  return [{ text: `${name} : partage des points avec ${opp}, personne ne pavoise.`, tone: 'neutral' }];
}

// ---------------------------------------------------------------------------
// Installations
// ---------------------------------------------------------------------------

export const FACILITY_MAX = 5;
export const WORKS_WEEKS = 10;

export function trainingLevel(club: MgmtClub): number {
  return club.trainingLevel ?? clamp(getClub(club.clubId).facilities, 1, FACILITY_MAX);
}

export function youthLevel(club: MgmtClub): number {
  return club.youthLevel ?? clamp(getClub(club.clubId).facilities, 1, FACILITY_MAX);
}

/** Effet des installations d'entraînement : progression et blessures (niveau 3 = neutre). */
export function trainingFacilityMult(club: MgmtClub | null | undefined): { progress: number; injury: number } {
  if (!club) return { progress: 1, injury: 1 };
  const lvl = trainingLevel(club) - 3;
  return { progress: 1 + lvl * 0.08, injury: 1 - lvl * 0.07 };
}

/** Effet du centre de formation : recrutement et progression des jeunes. */
export function youthFacilityBonus(club: MgmtClub | null | undefined): number {
  return club ? youthLevel(club) - 3 : 0;
}

export function worksCost(club: MgmtClub, kind: 'training' | 'youth'): number {
  const lvl = kind === 'training' ? trainingLevel(club) : youthLevel(club);
  return Math.round(((1_500_000 + getClub(club.clubId).prestige * 60_000) * (lvl + 1)) / 100_000) * 100_000;
}

export function weeklyClubLife(ac: AfterCareerState, rng: Rng): Note[] {
  const club = ac.club;
  if (!club || ac.mode !== 'coach') return [];
  const notes: Note[] = [];
  if (club.works) {
    club.works.weeksLeft--;
    if (club.works.weeksLeft <= 0) {
      if (club.works.kind === 'training') {
        club.trainingLevel = Math.min(FACILITY_MAX, trainingLevel(club) + 1);
        notes.push({ text: `🏗️ Le nouveau centre d'entraînement est livré (niveau ${club.trainingLevel}/5).`, tone: 'good' });
      } else {
        club.youthLevel = Math.min(FACILITY_MAX, youthLevel(club) + 1);
        notes.push({ text: `🏗️ Le centre de formation rénové ouvre ses portes (niveau ${club.youthLevel}/5).`, tone: 'good' });
      }
      club.works = null;
    }
  }
  notes.push(...weeklyInfirmary(ac, rng));
  return notes;
}

// ---------------------------------------------------------------------------
// Demandes à la direction
// ---------------------------------------------------------------------------

export const BOARD_COOLDOWN = 6;

export const BOARD_REQUESTS: Array<{ id: BoardRequest; label: string; hint: string }> = [
  { id: 'budget', label: 'Rallonge au budget transferts', hint: 'Le président puise dans les caisses pour renforcer l\'équipe.' },
  { id: 'wages', label: 'Hausse de la masse salariale', hint: '+10 % de plafond salarial pour attirer de meilleurs joueurs.' },
  { id: 'training', label: 'Moderniser le centre d\'entraînement', hint: 'Chantier de 10 semaines : progression ↑, blessures ↓.' },
  { id: 'youth', label: 'Rénover le centre de formation', hint: 'Chantier de 10 semaines : meilleurs jeunes, progression plus rapide.' },
  { id: 'contract', label: 'Prolonger mon contrat', hint: '+2 ans et une revalorisation, si le président est conquis.' },
];

export function boardCooldown(ac: AfterCareerState): number {
  const a = ac.coach?.boardAsk;
  if (!a) return 0;
  if (a.year !== ac.year) return Math.max(0, BOARD_COOLDOWN - (ac.week + ac.seasonWeeks - a.week));
  return Math.max(0, BOARD_COOLDOWN - (ac.week - a.week));
}

/** Probabilité que le président dise oui. */
export function boardChance(ac: AfterCareerState, kind: BoardRequest): number {
  const club = ac.club;
  const coach = ac.coach;
  const league = ac.league;
  if (!club || !coach) return 0;
  const form = coach.lastResults.slice(-5).reduce((s, r) => s + (r === 'W' ? 1 : r === 'L' ? -1 : 0), 0);
  const rank = league && !league.youth ? rankOf(league, club.clubId) : club.objectiveRank;
  const onTrack = rank <= club.objectiveRank ? 0.12 : -0.1;
  let c = 0.25 + (club.boardConfidence - 50) * 0.012 + form * 0.04 + onTrack + coach.reputation * 0.002 + coach.skills.management * 0.03;
  if (kind === 'budget') c -= 0.05;
  if (kind === 'training' || kind === 'youth') c -= 0.1 + (getClub(club.clubId).prestige < 60 ? 0.05 : 0);
  if (kind === 'contract') c = club.boardConfidence >= 70 ? c + 0.1 : c - 0.25;
  return clamp(c, 0.05, 0.92);
}

export function boardAvailable(ac: AfterCareerState, kind: BoardRequest): string | null {
  const club = ac.club;
  const coach = ac.coach;
  if (!club || !coach) return 'Sans club.';
  if (kind === 'training' || kind === 'youth') {
    if (club.works) return 'Un chantier est déjà en cours.';
    if ((kind === 'training' ? trainingLevel(club) : youthLevel(club)) >= FACILITY_MAX) return 'Déjà au niveau maximum.';
  }
  if (kind === 'contract' && coach.contractYears >= 4) return 'Ton contrat court encore longtemps.';
  return null;
}

export function askBoard(career: Career, kind: BoardRequest, rng: Rng): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const coach = ac?.coach;
  if (!ac || !club || !coach) return '';
  const cd = boardCooldown(ac);
  if (cd > 0) return `Le président te reçoit dans ${cd} semaine(s).`;
  const why = boardAvailable(ac, kind);
  if (why) return why;
  coach.boardAsk = { year: ac.year, week: ac.week };
  const pres = 'Le président';
  if (!rng.chance(boardChance(ac, kind))) {
    const hit = club.boardConfidence < 35 ? 7 : 3;
    club.boardConfidence = clamp(club.boardConfidence - hit, 0, 100);
    const lines: Record<BoardRequest, string> = {
      budget: `${pres} refuse : « Commence par gagner avec ce que tu as. »`,
      wages: `${pres} refuse d'augmenter la masse salariale : les comptes avant tout.`,
      training: `${pres} juge le chantier trop cher pour l'instant.`,
      youth: `${pres} ne veut pas investir dans la formation cette saison.`,
      contract: `${pres} préfère attendre avant de parler prolongation.`,
    };
    return `${lines[kind]} (confiance −${hit})`;
  }
  const prestige = getClub(club.clubId).prestige;
  switch (kind) {
    case 'budget': {
      const add = Math.round(Math.max(500_000, club.budget * 0.2, prestige * prestige * 400) / 100_000) * 100_000;
      club.budget += add;
      return `${pres} accepte : +${add.toLocaleString('fr-FR')} € au budget transferts. Il attend des résultats.`;
    }
    case 'wages': {
      const m = ac.mercato;
      if (!m) return '';
      m.wageBudget = Math.round(m.wageBudget * 1.1);
      return `${pres} relève la masse salariale à ${m.wageBudget.toLocaleString('fr-FR')} €/sem.`;
    }
    case 'training':
    case 'youth': {
      club.works = { kind, weeksLeft: WORKS_WEEKS };
      return `${pres} valide le chantier (${worksCost(club, kind).toLocaleString('fr-FR')} € à la charge du club) : livraison dans ${WORKS_WEEKS} semaines.`;
    }
    case 'contract': {
      coach.contractYears += 2;
      coach.wageMult = Math.round(coach.wageMult * 1.12 * 100) / 100;
      return `${pres} te prolonge de 2 ans avec une revalorisation de 12 % !`;
    }
  }
  return '';
}

// ---------------------------------------------------------------------------
// Infirmerie
// ---------------------------------------------------------------------------

const INJURIES: Array<[number, string[]]> = [
  [1, ['Contracture', 'Coup reçu', 'Gêne au mollet']],
  [3, ['Élongation', 'Entorse de la cheville', 'Douleur au dos']],
  [6, ['Déchirure musculaire', 'Lésion aux ischios', 'Fissure costale']],
  [99, ['Entorse du genou', 'Fracture du pied', 'Lésion ligamentaire']],
];

export function injuryName(p: MgmtPlayer): string {
  const row = INJURIES.find(([max]) => p.injuredWeeks <= max) ?? INJURIES[INJURIES.length - 1]!;
  let h = 0;
  for (let i = 0; i < p.id.length; i++) h = (h + p.id.charCodeAt(i) * (i + 1)) % 997;
  return row[1][h % row[1].length]!;
}

export function canRush(p: MgmtPlayer): boolean {
  return p.injuredWeeks >= 2 && !p.fragile;
}

/** Retour anticipé : moins de semaines d'absence, mais un joueur fragile. */
export function rushReturn(career: Career, playerId: string): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const coach = ac?.coach;
  if (!ac || !club || !coach) return '';
  const p = club.squad.find((x) => x.id === playerId);
  if (!p || !canRush(p)) return '';
  const before = p.injuredWeeks;
  p.injuredWeeks = Math.max(1, Math.ceil(before / 2));
  p.fitness = Math.min(p.fitness ?? 100, 70);
  p.fragile = 6;
  return `${p.name} brûle les étapes : retour dans ${p.injuredWeeks} semaine(s) au lieu de ${before}. Il reste fragile pendant 6 semaines.`;
}

export function weeklyInfirmary(ac: AfterCareerState, rng: Rng): Note[] {
  const club = ac.club;
  const coach = ac.coach;
  if (!club || !coach) return [];
  const notes: Note[] = [];
  const medic = coach.staff.fitness ?? 0;
  for (const p of club.squad) {
    if (!p.fragile) continue;
    p.fragile--;
    if (p.injuredWeeks === 0 && p.starter && rng.chance(0.09 * (1 - medic * 0.15) * trainingFacilityMult(club).injury)) {
      p.injuredWeeks = rng.int(3, 7);
      p.fragile = 0;
      p.morale = clamp(p.morale - 6, 10, 100);
      notes.push({ text: `🚑 Rechute pour ${p.name} : ${p.injuredWeeks} semaines d'absence. Son retour anticipé coûte cher.`, tone: 'bad' });
    }
    if (p.fragile === 0) p.fragile = undefined;
  }
  return notes;
}
