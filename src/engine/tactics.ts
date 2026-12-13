import type { Career, DuoState, FixtureResult, Position, TacticalRoleId } from '../store/types';
import { CHEMISTRY_TIERS, COACH_SYSTEMS, findCoachSystem, getTacticalRole } from '../data/tactics';
import type { CoachSystemDef } from '../data/tactics';
import { getClub } from '../data/clubs';
import { getLeague } from '../data/leagues';
import { getPositionInfo } from './progression';
import { clamp, Rng } from './random';
import { generatePersonName } from './squad';
import { pushMessage } from './inbox';
import { absoluteWeek, addWeeks } from './time';

// ============================================================================
// Rôles tactiques, changements d'entraîneur et chimie de duo (v3).
// ============================================================================

/** Choisit le système d'un nouvel entraîneur selon le style du club. */
export function pickCoachSystem(clubId: string, rng: Rng, exclude?: string): string {
  const style = getClub(clubId).style;
  const pool = COACH_SYSTEMS.filter((s) => s.id !== exclude);
  return rng.weighted(
    pool.map((s) => s.id),
    pool.map((s) => (s.affinity.includes(style) ? 4 : 1)),
  );
}

export function coachSystem(career: Career): CoachSystemDef {
  return findCoachSystem(career.coachSystem);
}

/** Rôle spécialisé exigé par le coach pour le poste naturel du joueur (null si aucun). */
export function demandedRole(career: Career): TacticalRoleId | null {
  return coachSystem(career).demands[career.player.position] ?? null;
}

export function roleProgress(career: Career, role: TacticalRoleId): number {
  return career.tacticalRoles[role] ?? 0;
}

export function roleMastered(career: Career, role: TacticalRoleId): boolean {
  return roleProgress(career, role) >= 100;
}

/** Le poste du joueur ne correspond pas au schéma du coach et le rôle n'est pas encore maîtrisé. */
export function tacticalMismatch(career: Career): boolean {
  const role = demandedRole(career);
  return role !== null && !roleMastered(career, role);
}

/** Facteur appliqué à la probabilité de titularisation (0,55 en cas d'inadéquation). */
export function tacticalStartFactor(career: Career): number {
  return tacticalMismatch(career) ? 0.55 : 1;
}

/** Séance d'apprentissage du rôle exigé. Mutation en place ; renvoie le compte rendu. */
export function trainTacticalRole(career: Career, rng: Rng): { text: string; mastered: boolean } {
  const role = demandedRole(career);
  if (!role) return { text: 'Le système du coach ne demande aucun rôle particulier : séance tactique générale.', mastered: false };
  if (roleMastered(career, role)) return { text: `Tu maîtrises déjà le rôle de ${getTacticalRole(role).name}.`, mastered: false };
  const def = getTacticalRole(role);
  const a = career.player.attributes;
  const iq = (a.vision + a.composure + (a[def.keyAttributes[0] ?? 'vision'] ?? 60)) / 3;
  const ageFactor = career.player.age <= 23 ? 1.2 : career.player.age <= 29 ? 1 : 0.85;
  const gain = Math.round((7 + (iq - 55) / 8 + rng.float(0, 3)) * ageFactor);
  const progress = clamp(roleProgress(career, role) + Math.max(4, gain), 0, 100);
  career.tacticalRoles[role] = progress;
  if (progress >= 100) {
    for (const key of def.keyAttributes) career.player.attributes[key] = clamp(career.player.attributes[key] + 1, 1, 99);
    career.player.relations.coach = clamp(career.player.relations.coach + 5, 0, 100);
    career.statusPressure += 2;
    pushMessage(career, rng, {
      from: career.clubStaff.coach,
      subject: `Rôle maîtrisé : ${def.name}`,
      body: `« Tu as parfaitement assimilé le rôle de ${def.name}. Tu es désormais une pièce maîtresse de mon ${coachSystem(career).formation}. »`,
      category: 'coach',
    });
    return { text: `Rôle de ${def.name} maîtrisé ! (+1 ${def.keyAttributes.join(', +1 ')})`, mastered: true };
  }
  return { text: `Apprentissage du rôle de ${def.name} : ${progress}/100.`, mastered: false };
}

/** Installe un nouvel entraîneur (nom + système) et prévient le joueur. */
export function installNewCoach(career: Career, rng: Rng, reason: 'sacking' | 'departure' | 'transfer' | 'start'): string {
  const club = getClub(career.clubId);
  const country = getLeague(club.leagueId).countryCode;
  const person = generatePersonName(country, rng);
  const previous = career.coachSystem;
  career.clubStaff = { ...career.clubStaff, coach: `${person.firstName} ${person.lastName}` };
  career.coachSystem = pickCoachSystem(career.clubId, rng, reason === 'sacking' || reason === 'departure' ? previous : undefined);
  const system = coachSystem(career);
  const role = demandedRole(career);
  if (reason === 'start') return '';
  const roleText = role
    ? roleMastered(career, role)
      ? `Bonne nouvelle : tu maîtrises déjà le rôle de ${getTacticalRole(role).name} qu'il exige à ton poste.`
      : `Problème : son système impose un ${getTacticalRole(role).name} à ton poste. Apprends ce rôle à l'entraînement (« Rôle tactique ») ou force un départ.`
    : 'Ton poste naturel a toute sa place dans son schéma.';
  pushMessage(career, rng, {
    from: club.name,
    subject: reason === 'sacking' ? `Nouvel entraîneur : ${career.clubStaff.coach}` : `Ton entraîneur : ${career.clubStaff.coach}`,
    body: `${reason === 'sacking' ? 'Après une série de mauvais résultats, la direction a limogé le coach. ' : reason === 'departure' ? 'L\'entraîneur a quitté le club cet été. ' : ''}${career.clubStaff.coach} arrive avec son ${system.name} (${system.formation}). ${roleText}`,
    category: 'club',
  });
  if (reason === 'sacking') career.player.relations.coach = clamp(50 + (career.player.relations.coach - 50) * 0.3, 0, 100);
  if (reason === 'sacking' || reason === 'departure') {
    // Le nouveau coach repart de zéro : la hiérarchie est rebattue et il convoque le joueur.
    career.statusPressure = rng.int(-2, 2);
    career.lastCoachTalk = null;
    career.scheduledEvents.push({ eventId: 'new_coach_meeting', at: addWeeks(absoluteWeek(career.clock.year, career.clock.week), 1), context: {} });
  }
  if (reason === 'departure') return `Nouvel entraîneur : ${career.clubStaff.coach} (${system.formation}).${role && !roleMastered(career, role) ? ` Il exige un ${getTacticalRole(role).name} à ton poste.` : ''}`;
  return reason === 'sacking' ? `Le coach est limogé : ${career.clubStaff.coach} arrive avec un ${system.formation}.${role && !roleMastered(career, role) ? ` Il exige un ${getTacticalRole(role).name} à ton poste.` : ''}` : '';
}

/**
 * Hebdomadaire : effets de l'inadéquation tactique et risque de limogeage
 * lorsque le club est en difficulté (milieu de saison).
 */
export function weeklyTactics(career: Career, leaguePos: number | null, leagueSize: number, rng: Rng): Array<{ text: string; tone: 'good' | 'bad' | 'neutral' }> {
  const out: Array<{ text: string; tone: 'good' | 'bad' | 'neutral' }> = [];
  const week = career.clock.week;
  if (tacticalMismatch(career) && !career.player.injury) {
    career.statusPressure -= 0.4;
    career.player.relations.coach = clamp(career.player.relations.coach - 0.3, 0, 100);
  }
  if (leaguePos !== null && week >= 12 && week <= 38) {
    const bottom = leaguePos > leagueSize * 0.7;
    if (bottom && rng.chance(0.035)) {
      const text = installNewCoach(career, rng, 'sacking');
      out.push({ text, tone: tacticalMismatch(career) ? 'bad' : 'neutral' });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Chimie de duo
// ---------------------------------------------------------------------------

function partnerPosition(position: Position): { position: Position; kind: DuoState['kind'] } {
  const group = getPositionInfo(position).group;
  if (group === 'DEF' || group === 'GK') return { position: 'DC', kind: 'défensif' };
  if (position === 'MOC') return { position: 'BU', kind: 'passeur' };
  if (group === 'MIL') return { position: position === 'MDC' ? 'MC' : 'MDC', kind: 'défensif' };
  return { position: 'MOC', kind: 'passeur' };
}

/** Nouveau partenaire privilégié au club actuel. */
export function createDuo(career: Pick<Career, 'clubId' | 'player'>, rng: Rng): DuoState {
  const club = getClub(career.clubId);
  const country = getLeague(club.leagueId).countryCode;
  const p = generatePersonName(country, rng);
  const { position, kind } = partnerPosition(career.player.position);
  return { partnerName: `${p.firstName} ${p.lastName}`, partnerPosition: position, kind, chemistry: 10, matchesTogether: 0, clubId: career.clubId };
}

export function chemistryTier(chemistry: number): { min: number; name: string; description: string } {
  let tier = CHEMISTRY_TIERS[0] ?? { min: 0, name: 'Découverte', description: '' };
  for (const t of CHEMISTRY_TIERS) if (chemistry >= t.min) tier = t;
  return tier;
}

/** Bonus de probabilité de la combinaison spéciale (0 si non débloquée). */
export function comboBonus(chemistry: number): number {
  if (chemistry < 40) return 0;
  if (chemistry < 70) return 0.04;
  if (chemistry < 90) return 0.09;
  return 0.14;
}

/** Mise à jour de la chimie après un match officiel du club. Renvoie un message de palier éventuel. */
export function updateChemistry(career: Career, result: FixtureResult, rng: Rng): string | null {
  const duo = career.duo;
  if (duo.clubId !== career.clubId) return null;
  const before = chemistryTier(duo.chemistry).name;
  if (result.played && result.minutes >= 30) {
    const partnerPlays = rng.chance(0.85);
    if (partnerPlays) {
      duo.matchesTogether++;
      const rating = result.rating ?? 6;
      duo.chemistry = clamp(duo.chemistry + 3 + (rating - 6.5) * 1.5 + rng.float(0, 2), 0, 100);
    } else duo.chemistry = clamp(duo.chemistry - 1.5, 0, 100);
  } else duo.chemistry = clamp(duo.chemistry - 2, 0, 100);
  const after = chemistryTier(duo.chemistry).name;
  if (after !== before && duo.chemistry > 0) {
    const up = CHEMISTRY_TIERS.findIndex((t) => t.name === after) > CHEMISTRY_TIERS.findIndex((t) => t.name === before);
    return up ? `Alchimie avec ${duo.partnerName} : palier « ${after} » atteint !` : `Ton alchimie avec ${duo.partnerName} retombe (« ${after} »).`;
  }
  return null;
}
