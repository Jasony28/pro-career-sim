import type { AfterCareerState, Career, MgmtClub, MgmtMarketPlayer, Position, PositionGroup, ScoutMission, ScoutProfile, ScoutRegion } from '../store/types';
import { CLUBS, getClub } from '../data/clubs';
import { getLeague } from '../data/leagues';
import { baseStrength, countryOfClub, generateMgmtPlayer, playerValue, SQUAD_TEMPLATE } from './management';
import { getPositionInfo } from './progression';
import { clamp, Rng } from './random';
import { ensureMercato } from './transfers';

// ============================================================================
// Cellule de recrutement : tu envoies tes recruteurs sur un marché précis ;
// quelques semaines plus tard, ils reviennent avec des rapports détaillés
// (note A/B/C, potentiel affiné) sur des joueurs ajoutés à tes cibles.
// ============================================================================

type Note = { text: string; tone: 'good' | 'bad' | 'neutral' };

export const REGIONS: Record<ScoutRegion, { label: string; hint: string; countries: string[]; fee: number; cost: number }> = {
  home: { label: 'Ton championnat', hint: 'Joueurs adaptés tout de suite ; les rivaux vendent cher.', countries: [], fee: 1.1, cost: 30_000 },
  top5: { label: 'Grands championnats', hint: 'Angleterre, Espagne, Italie, Allemagne : du niveau, au prix fort.', countries: ['ENG', 'ESP', 'ITA', 'GER', 'FRA'], fee: 1.25, cost: 90_000 },
  bene: { label: 'Belgique & Pays-Bas', hint: 'Vivier de jeunes talents à potentiel, prix raisonnables.', countries: ['BEL', 'NED'], fee: 0.8, cost: 50_000 },
  exotic: { label: 'MLS & Arabie saoudite', hint: 'Joueurs expérimentés à prix cassé.', countries: ['USA', 'KSA'], fee: 0.6, cost: 40_000 },
};

export const PROFILES: Record<ScoutProfile, string> = { any: 'Tous profils', young: 'Jeunes (≤ 21 ans)', prime: 'Maturité (23–28 ans)' };

export function missionSlots(ac: AfterCareerState): number {
  return 1 + ((ac.coach?.staff.scout ?? 0) >= 1 ? 1 : 0) + ((ac.coach?.staff.scout ?? 0) >= 3 ? 1 : 0);
}

export function missionWeeks(ac: AfterCareerState): number {
  return Math.max(1, 4 - Math.floor((ac.coach?.staff.scout ?? 0) / 2) - ((ac.coach?.skills.scouting ?? 0) >= 3 ? 1 : 0));
}

export function reportsPerMission(ac: AfterCareerState): number {
  return 2 + ((ac.coach?.staff.scout ?? 0) >= 2 ? 1 : 0) + ((ac.coach?.skills.scouting ?? 0) >= 2 ? 1 : 0);
}

export function missionCost(ac: AfterCareerState, region: ScoutRegion): number {
  const prestige = ac.club ? getClub(ac.club.clubId).prestige : 50;
  return Math.round((REGIONS[region].cost * (0.6 + prestige / 100)) / 1000) * 1000;
}

export function launchMission(career: Career, region: ScoutRegion, group: PositionGroup | 'any', profile: ScoutProfile, rng: Rng): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  if (!ac || !club || ac.mode !== 'coach') return '';
  const m = ensureMercato(ac);
  m.missions ??= [];
  if (m.missions.length >= missionSlots(ac)) return 'Tous tes recruteurs sont déjà en mission.';
  const cost = missionCost(ac, region);
  if (club.budget < cost) return `Budget insuffisant (${cost.toLocaleString('fr-FR')} €).`;
  club.budget -= cost;
  const weeks = missionWeeks(ac);
  m.missions.push({ id: rng.id('msn'), region, group, profile, weeksLeft: weeks, total: weeks });
  return `Mission lancée : ${REGIONS[region].label.toLowerCase()}, rapport dans ${weeks} semaine(s).`;
}

export function cancelMission(career: Career, id: string): string {
  const m = career.afterCareer?.mercato;
  if (!m?.missions) return '';
  m.missions = m.missions.filter((x) => x.id !== id);
  return 'Mission annulée (les frais ne sont pas remboursés).';
}

function regionClubs(ac: AfterCareerState, region: ScoutRegion, around: number): string[] {
  const club = ac.club!;
  const home = countryOfClub(club.clubId);
  const youth = !!ac.league?.youth;
  const countries = region === 'home' ? [home] : REGIONS[region].countries.filter((c) => c !== home);
  const all = CLUBS.filter((c) => c.id !== club.clubId && countries.includes(getLeague(c.leagueId).countryCode));
  const near = all.filter((c) => Math.abs(baseStrength(c.id, youth) - around) <= 10);
  return (near.length >= 3 ? near : all).map((c) => c.id);
}

export function gradeOf(club: MgmtClub, p: { gen: number; potential: number; age: number }): 'A' | 'B' | 'C' {
  if (p.gen >= club.strength + 3 || (p.age <= 21 && p.potential >= club.strength + 6)) return 'A';
  if (p.gen >= club.strength || p.potential >= club.strength + 3) return 'B';
  return 'C';
}

const NOTES: Record<'A' | 'B' | 'C', string[]> = {
  A: ['Coup de cœur du recruteur : à prendre sans hésiter.', 'Niveau au-dessus du lot, il ferait la différence chez nous.', 'Talent rare, plusieurs clubs sont déjà sur le coup.'],
  B: ['Solide, fiable, il renforcerait la rotation.', 'Bon profil, à surveiller de près.', 'Joueur sérieux, marge de progression intéressante.'],
  C: ['Profil d\'appoint, pour la profondeur de banc.', 'Pas un titulaire, mais utile à petit prix.', 'Le recruteur reste réservé.'],
};

function makeReport(ac: AfterCareerState, mission: ScoutMission, rng: Rng): MgmtMarketPlayer | null {
  const club = ac.club;
  if (!club) return null;
  const reg = REGIONS[mission.region];
  const young = mission.profile === 'young' || (mission.profile === 'any' && mission.region === 'bene' && rng.chance(0.6));
  const age = young ? rng.int(17, 21) : mission.profile === 'prime' ? rng.int(23, 28) : mission.region === 'exotic' ? rng.int(27, 32) : rng.int(20, 30);
  const level = mission.region === 'top5' ? 2 : mission.region === 'exotic' ? -1 : 0;
  const gen = clamp(Math.round(club.strength + level + rng.int(-5, 6) - (young ? 4 : 0) + (ac.coach?.skills.scouting ?? 0) * 0.5), 40, 92);
  const pool = regionClubs(ac, mission.region, gen);
  const from = pool.length > 0 ? rng.pick(pool) : null;
  if (!from) return null;
  const positions = SQUAD_TEMPLATE.filter((pos: Position) => mission.group === 'any' || getPositionInfo(pos).group === mission.group);
  const nation = mission.region === 'bene' && rng.chance(0.45) ? rng.pick(['BRA', 'SEN', 'CIV', 'NGA', 'MAR', 'COL']) : countryOfClub(from);
  const p = generateMgmtPlayer(rng, nation, rng.pick(positions.length > 0 ? positions : SQUAD_TEMPLATE), gen, age);
  if (young) p.potential = clamp(p.potential + (mission.region === 'bene' ? 4 : 2) + (ac.coach?.staff.scout ?? 0), p.gen, 94);
  const fee = Math.round((playerValue(p.gen, p.age) * reg.fee * (ac.league?.youth ? 0.15 : 1)) / 1000) * 1000;
  const grade = gradeOf(club, p);
  return { ...p, fee, clubId: from, report: { grade, note: rng.pick(NOTES[grade]), region: mission.region, year: ac.year } };
}

export const MAX_REPORTS = 10;

/** Chaque semaine : les missions avancent, les rapports arrivent dans tes cibles. */
export function weeklyScouting(ac: AfterCareerState, rng: Rng): Note[] {
  const club = ac.club;
  const m = ac.mercato;
  if (!club || !m?.missions || ac.mode !== 'coach') return [];
  const notes: Note[] = [];
  m.missions = m.missions.filter((mission) => {
    mission.weeksLeft--;
    if (mission.weeksLeft > 0) return true;
    const found: MgmtMarketPlayer[] = [];
    for (let i = 0; i < reportsPerMission(ac); i++) {
      const r = makeReport(ac, mission, rng);
      if (r) found.push(r);
    }
    const reports = club.market.filter((p) => p.report);
    const others = club.market.filter((p) => !p.report);
    club.market = [...found, ...reports].slice(0, MAX_REPORTS).concat(others);
    const a = found.filter((p) => p.report?.grade === 'A').length;
    notes.push({ text: `🔎 Retour de mission (${REGIONS[mission.region].label}) : ${found.length} rapport(s)${a > 0 ? `, dont ${a} coup(s) de cœur` : ''}.`, tone: a > 0 ? 'good' : 'neutral' });
    return false;
  });
  return notes;
}
