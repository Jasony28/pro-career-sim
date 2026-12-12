import type { Career, Fixture } from '../store/types';
import { findClub, getClub } from '../data/clubs';
import { findNation } from '../data/nations';

/** Niveau (équivalent GEN) d'une sélection nationale. */
export function nationGen(code: string): number {
  const n = findNation(code);
  return n ? Math.round(58 + n.teamStrength * 0.3) : 70;
}

/** Force de l'équipe du joueur pour un match donné. */
export function myTeamStrength(career: Career, fixture: Fixture): number {
  if (fixture.kind === 'national') return nationGen(career.player.nationalTeam ?? career.player.nationality);
  const club = getClub(career.clubId);
  return club.avgGen + (career.world.clubForm[club.id] ?? 0);
}

/** Force de l'adversaire (club ou sélection). */
export function opponentStrength(career: Career, fixture: Fixture): number {
  if (fixture.kind === 'national') return nationGen(fixture.opponentId);
  return getClub(fixture.opponentId).avgGen + (career.world.clubForm[fixture.opponentId] ?? 0);
}

export interface OpponentInfo {
  name: string;
  shortName: string;
  flag: string | null;
  clubId: string | null;
}

export function opponentInfo(fixture: Pick<Fixture, 'kind' | 'opponentId'>): OpponentInfo {
  if (fixture.kind === 'national') {
    const n = findNation(fixture.opponentId);
    return { name: n?.name ?? fixture.opponentId, shortName: fixture.opponentId, flag: n?.flag ?? null, clubId: null };
  }
  const c = findClub(fixture.opponentId);
  return { name: c?.name ?? fixture.opponentId, shortName: c?.shortName ?? fixture.opponentId, flag: null, clubId: c?.id ?? null };
}

/** Nom de l'équipe du joueur pour ce match. */
export function myTeamName(career: Career, fixture: Pick<Fixture, 'kind'>): { name: string; shortName: string; flag: string | null } {
  if (fixture.kind === 'national') {
    const n = findNation(career.player.nationalTeam ?? career.player.nationality);
    return { name: n?.name ?? 'Sélection', shortName: n?.code ?? 'SEL', flag: n?.flag ?? null };
  }
  const c = getClub(career.clubId);
  return { name: c.name, shortName: c.shortName, flag: null };
}
