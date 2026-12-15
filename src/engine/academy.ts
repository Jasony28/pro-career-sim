import type { AcademyProspect, AfterCareerState, Career, CoachAcademy } from '../store/types';
import { getClub } from '../data/clubs';
import { countryOfClub, generateMgmtPlayer, playerWage, SQUAD_TEMPLATE } from './management';
import { clamp, Rng } from './random';
import { youthFacilityBonus } from './clubLife';

// ============================================================================
// Centre de formation : des jeunes de 15 à 18 ans qui progressent chaque
// semaine. Tu décides qui signe son premier contrat pro ; à 19 ans, ceux qui
// n'ont pas été lancés partent.
// ============================================================================

type Note = { text: string; tone: 'good' | 'bad' | 'neutral' };

export const ACADEMY_MAX = 12;
const LEAVE_AGE = 19;

function youthStaff(ac: AfterCareerState): number {
  return ac.coach?.staff.youth ?? 0;
}

/** Qualité du recrutement des jeunes : staff, philosophie, prestige du club. */
function scouting(ac: AfterCareerState): number {
  const club = ac.club;
  const prestige = club ? getClub(club.clubId).prestige : 50;
  return youthStaff(ac) * 2 + (ac.coach?.philosophy === 'youth' ? 3 : 0) + (prestige - 60) / 10 + youthFacilityBonus(club) * 1.5;
}

function makeProspect(ac: AfterCareerState, rng: Rng, age?: number): AcademyProspect {
  const club = ac.club;
  const strength = club?.strength ?? 60;
  const youth = !!ac.league?.youth;
  const a = age ?? rng.int(15, 17);
  // Plus il est jeune, plus il est loin du niveau pro.
  const gen = clamp(Math.round(strength - (youth ? 8 : 16) - (17 - a) * 3 + rng.normal(0, 3)), 30, 85);
  const nation = club ? (rng.chance(0.85) ? countryOfClub(club.clubId) : rng.pick(['SEN', 'CIV', 'MAR', 'POR', 'BRA', 'CMR'])) : 'FRA';
  const p = generateMgmtPlayer(rng, nation, rng.pick(SQUAD_TEMPLATE), gen, a);
  // Potentiel : la plupart plafonnent sous le niveau du club, quelques pépites le dépassent.
  const pot = strength - 4 + rng.normal(0, 6) + scouting(ac) + (rng.chance(0.12) ? rng.int(6, 12) : 0);
  p.potential = clamp(Math.round(pot), gen + 4, 95);
  p.homegrown = true;
  p.contractYears = 0;
  p.weeklyWage = 0;
  return { ...p, joined: ac.year, startGen: gen, xp: 0 };
}

/** Le centre du club entraîné (créé au besoin, recréé si tu changes de club). */
export function ensureAcademy(ac: AfterCareerState, rng: Rng): CoachAcademy | null {
  const club = ac.club;
  if (!club || ac.mode !== 'coach') return null;
  if (!ac.academy || ac.academy.clubId !== club.clubId) {
    const seed = new Rng(rng.int(1, 1e9));
    ac.academy = { clubId: club.clubId, prospects: [], graduates: 0, lost: 0 };
    const n = 6 + Math.min(2, youthStaff(ac));
    for (let i = 0; i < n; i++) ac.academy.prospects.push(makeProspect(ac, seed));
  }
  return ac.academy;
}

/** Une pépite : potentiel au-dessus du niveau actuel de l'équipe. */
export function isGem(ac: AfterCareerState, p: AcademyProspect): boolean {
  return p.potential >= (ac.club?.strength ?? 60) + 3;
}

/** Prêt pour l'équipe première ? */
export function isReady(ac: AfterCareerState, p: AcademyProspect): boolean {
  return p.gen >= (ac.club?.strength ?? 60) - 8;
}

/** Progression hebdomadaire des jeunes. */
export function weeklyAcademy(ac: AfterCareerState, rng: Rng): Note[] {
  const a = ac.academy;
  const club = ac.club;
  if (!a || !club || a.clubId !== club.clubId || ac.mode !== 'coach') return [];
  const notes: Note[] = [];
  const mult = 1 + youthStaff(ac) * 0.25 + (ac.coach?.philosophy === 'youth' ? 0.35 : 0) + (ac.coach?.skills.development ?? 0) * 0.1 + youthFacilityBonus(club) * 0.08;
  for (const p of a.prospects) {
    const room = p.potential - p.gen;
    if (room <= 0) continue;
    p.xp += Math.max(0.02, room * 0.011 * mult * rng.float(0.5, 1.5));
    while (p.xp >= 1 && p.gen < p.potential) {
      p.xp -= 1;
      p.gen++;
      if (p.gen === Math.round(club.strength - 8) && isGem(ac, p)) notes.push({ text: `🌱 ${p.name} (${p.age} ans) frappe à la porte de l'équipe première.`, tone: 'good' });
    }
  }
  return notes.slice(0, 1);
}

/** Fin de saison : anniversaires, départs des 19 ans, nouvelle génération. */
export function endSeasonAcademy(ac: AfterCareerState, rng: Rng): Note[] {
  const a = ac.academy;
  const club = ac.club;
  if (!a || !club || a.clubId !== club.clubId) return [];
  const notes: Note[] = [];
  for (const p of a.prospects) p.age++;
  const leaving = a.prospects.filter((p) => p.age >= LEAVE_AGE);
  for (const p of leaving) {
    a.lost++;
    const fee = isGem(ac, p) ? Math.round((playerWage(p.gen) * 40) / 1000) * 1000 : 0;
    if (fee > 0) club.budget += fee;
    notes.push({ text: `${p.name} (GEN ${p.gen}) quitte le centre sans contrat pro${fee > 0 ? ` : indemnité de formation de ${fee.toLocaleString('fr-FR')} €` : ''}.`, tone: isGem(ac, p) ? 'bad' : 'neutral' });
  }
  a.prospects = a.prospects.filter((p) => p.age < LEAVE_AGE);
  const intake = Math.min(ACADEMY_MAX - a.prospects.length, rng.int(3, 4) + Math.min(2, youthStaff(ac)));
  const fresh: AcademyProspect[] = [];
  for (let i = 0; i < intake; i++) fresh.push(makeProspect(ac, rng, 15 + (rng.chance(0.3) ? 1 : 0)));
  a.prospects.push(...fresh);
  const best = [...fresh].sort((x, y) => y.potential - x.potential)[0];
  if (fresh.length > 0) notes.push({ text: `Centre de formation : ${fresh.length} nouveaux jeunes${best && isGem(ac, best) ? `, dont ${best.name} que ton staff voit très haut` : ''}.`, tone: 'neutral' });
  return notes.slice(0, 4);
}

/** Premier contrat pro : le jeune rejoint l'effectif. */
export function promoteProspect(career: Career, id: string): string {
  const ac = career.afterCareer;
  const a = ac?.academy;
  const club = ac?.club;
  const coach = ac?.coach;
  if (!ac || !a || !club || !coach) return '';
  const p = a.prospects.find((x) => x.id === id);
  if (!p) return '';
  if (club.squad.length >= 32) return 'Effectif complet (32 joueurs maximum).';
  a.prospects = a.prospects.filter((x) => x.id !== id);
  const { joined: _j, startGen: _s, xp: _x, ...base } = p;
  club.squad.push({ ...base, status: 'youth', contractYears: 3, weeklyWage: Math.round((playerWage(p.gen) * 0.45) / 10) * 10, morale: 82, fitness: 100, starter: false });
  a.graduates++;
  if (coach.philosophy === 'youth') coach.reputation = clamp(coach.reputation + 1, 0, 100);
  coach.cohesion = clamp(coach.cohesion + 1, 0, 100);
  return `${p.name} (${p.age} ans) signe son premier contrat pro !`;
}

/** Libère un jeune (place pour la génération suivante). */
export function releaseProspect(career: Career, id: string): string {
  const a = career.afterCareer?.academy;
  const p = a?.prospects.find((x) => x.id === id);
  if (!a || !p) return '';
  a.prospects = a.prospects.filter((x) => x.id !== id);
  a.lost++;
  return `${p.name} quitte le centre de formation.`;
}

/** Accueille au centre un jeune repéré (événement « pépite »). */
export function addToAcademy(ac: AfterCareerState, p: import('../store/types').MgmtPlayer): boolean {
  const a = ac.academy;
  if (!a || a.prospects.length >= ACADEMY_MAX) return false;
  a.prospects.push({ ...p, joined: ac.year, startGen: p.gen, xp: 0 });
  return true;
}
