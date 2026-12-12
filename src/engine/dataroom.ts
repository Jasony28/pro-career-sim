import type { Attributes, Career, Position } from '../store/types';
import { getClub } from '../data/clubs';
import { getLeague } from '../data/leagues';
import { CLUBS } from '../data/clubs';
import { computeGen, getPositionInfo } from './progression';
import { contractYearsLeft, marketValue } from './transferEngine';
import { clamp } from './random';
import { clubLeagueId } from './world';

// ============================================================================
// Data Room (v3) : courbes de carrière et radars comparatifs.
// ============================================================================

export const RADAR_AXES = ['Finition', 'Création', 'Technique', 'Physique', 'Défense', 'Mental'] as const;
export type RadarProfile = [number, number, number, number, number, number];

/** Profil radar à partir des attributs réels. */
export function profileFromAttributes(a: Attributes): RadarProfile {
  return [
    a.finishing,
    (a.passing + a.vision) / 2,
    (a.dribbling + a.agility) / 2,
    (a.pace + a.stamina + a.strength) / 3,
    a.defending,
    (a.composure + a.leadership + a.consistency) / 3,
  ].map((v) => Math.round(v)) as RadarProfile;
}

/** Écarts typiques d'un poste par rapport à sa GEN, axe par axe. */
const POSITION_SHAPE: Record<string, RadarProfile> = {
  GK: [-35, -8, -12, -4, -2, 4],
  DEF: [-22, -6, -8, 2, 6, 0],
  MIL: [-8, 5, 2, -2, -6, 1],
  ATT: [5, -2, 3, 1, -30, -3],
};

/** Profil synthétique (rival, moyenne de championnat) d'après la GEN et le poste. */
export function syntheticProfile(gen: number, position: Position): RadarProfile {
  const shape = POSITION_SHAPE[getPositionInfo(position).group] ?? POSITION_SHAPE.MIL ?? [0, 0, 0, 0, 0, 0];
  return shape.map((d) => Math.round(clamp(gen + d, 20, 99))) as RadarProfile;
}

/** GEN moyenne des clubs du championnat actuel. */
export function leagueAverageGen(career: Career): number {
  const leagueId = clubLeagueId(career, career.clubId);
  const clubs = CLUBS.filter((c) => clubLeagueId(career, c.id) === leagueId);
  if (clubs.length === 0) return getClub(career.clubId).avgGen;
  return Math.round(clubs.reduce((s, c) => s + c.avgGen, 0) / clubs.length);
}

export interface CareerPoint {
  age: number;
  season: number;
  gen: number;
  value: number;
  /** Point courant (saison en cours, non terminée). */
  current: boolean;
  rivalGen: number | null;
}

/** Points de la courbe de carrière (une saison = un point), saison en cours incluse. */
export function careerCurve(career: Career): CareerPoint[] {
  const rivalBySeason = new Map((career.nemesis?.history ?? []).map((h) => [h.season, h.gen]));
  const points: CareerPoint[] = career.history.map((h) => ({ age: h.age, season: h.season, gen: h.genEnd, value: h.marketValue, current: false, rivalGen: rivalBySeason.get(h.season) ?? null }));
  if (!career.retired) {
    const p = career.player;
    const gen = computeGen(p.attributes, p.position);
    points.push({
      age: p.age,
      season: career.clock.year,
      gen,
      value: marketValue({ gen, age: p.age, yearsLeft: contractYearsLeft(career.contract, career.clock), leagueId: clubLeagueId(career, career.clubId), reputation: p.gauges.reputation }),
      current: true,
      rivalGen: career.nemesis && !career.nemesis.retired ? career.nemesis.gen : null,
    });
  }
  return points;
}

export function leagueName(career: Career): string {
  return getLeague(clubLeagueId(career, career.clubId)).name;
}
