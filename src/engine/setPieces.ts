import type { Career, Fixture, FixtureResult, SetPieceKind, SetPieceState, SetPieceTally } from '../store/types';
import { getSetPieceDef, SET_PIECE_KINDS } from '../data/setPieces';
import { getClub } from '../data/clubs';
import { getLeague } from '../data/leagues';
import { getPositionInfo } from './progression';
import { traitMod } from './quickMatch';
import { clamp, Rng } from './random';
import { generatePersonName } from './squad';
import { absoluteWeek } from './time';
import { pushMessage } from './inbox';

// ============================================================================
// Hiérarchie des tireurs (v3) : penaltys, coups francs directs, corners.
// ============================================================================

/** Délai minimal (semaines) entre deux démarches auprès du coach ou de la star. */
export const SET_PIECE_TALK_COOLDOWN = 3;

function emptyTally(): Record<SetPieceKind, SetPieceTally> {
  return { penalty: { attempts: 0, scored: 0 }, freeKick: { attempts: 0, scored: 0 }, corner: { attempts: 0, scored: 0 } };
}

/** Nom de la star du vestiaire générée pour le club. */
function generateStarName(clubId: string, rng: Rng): string {
  const club = getClub(clubId);
  const country = getLeague(club.leagueId).countryCode;
  const p = generatePersonName(country, rng);
  return `${p.firstName} ${p.lastName}`;
}

/** État initial pour un club (nouvelle carrière, migration ou transfert). */
export function createSetPieceState(clubId: string, rng: Rng, stats?: Record<SetPieceKind, SetPieceTally>): SetPieceState {
  return {
    roles: { penalty: false, freeKick: false, corner: false },
    starName: generateStarName(clubId, rng),
    starRelation: 50,
    lastTalk: null,
    stats: stats ?? emptyTally(),
  };
}

/** Réinitialise la hiérarchie à l'arrivée dans un nouveau club (le bilan en carrière est conservé). */
export function resetSetPiecesForClub(career: Career, rng: Rng): void {
  career.setPieces = createSetPieceState(career.clubId, rng, career.setPieces?.stats);
}

/** Compétence du joueur pour un type de coup de pied arrêté (échelle d'attribut). */
export function setPieceSkill(career: Career, kind: SetPieceKind): number {
  const a = career.player.attributes;
  const bonus = career.player.traits.includes('set_piece') ? 8 : 0;
  switch (kind) {
    case 'penalty':
      return (a.composure * 0.55 + a.finishing * 0.45) + bonus;
    case 'freeKick':
      return (a.finishing * 0.45 + a.vision * 0.35 + a.composure * 0.2) + bonus;
    case 'corner':
      return (a.passing * 0.55 + a.vision * 0.45) + bonus;
  }
}

/** Compétence estimée de la star du vestiaire (dépend du niveau du club). */
export function starSkill(career: Career, kind: SetPieceKind): number {
  const club = getClub(career.clubId);
  const spread = kind === 'penalty' ? 4 : kind === 'freeKick' ? 2 : 3;
  return club.avgGen + spread;
}

/** Le joueur est-il le tireur désigné pour ce match ? (gardien exclu) */
export function isDesignatedTaker(career: Career, fixture: Pick<Fixture, 'kind'>, kind: SetPieceKind): boolean {
  if (getPositionInfo(career.player.position).group === 'GK') return false;
  if (fixture.kind === 'national') {
    const rep = career.player.gauges.reputation;
    return rep >= 78 || (career.setPieces.roles[kind] && rep >= 60);
  }
  return career.setPieces.roles[kind];
}

export interface SetPieceAttemptPreview {
  canAct: boolean;
  reason: string | null;
  negotiateChance: number;
  challengeChance: number;
}

function statusBonus(career: Career): number {
  switch (career.player.squadStatus) {
    case 'star':
      return 0.18;
    case 'starter':
      return 0.06;
    case 'rotation':
      return -0.08;
    default:
      return -0.3;
  }
}

/** Probabilités affichées avant de tenter une démarche. */
export function previewSetPieceAttempt(career: Career, kind: SetPieceKind): SetPieceAttemptPreview {
  const { player } = career;
  const skillGap = setPieceSkill(career, kind) - starSkill(career, kind);
  const negotiateChance = clamp(0.25 + skillGap / 25 + (player.relations.coach - 50) / 100 + statusBonus(career) + (player.isCaptain ? 0.1 : 0), 0.03, 0.9);
  const challengeChance = clamp(0.5 + skillGap / 20 + (player.gauges.form - 50) / 250 + traitMod(career, 'setPieceMod') * 2, 0.08, 0.9);
  let reason: string | null = null;
  if (getPositionInfo(player.position).group === 'GK') reason = 'Les gardiens ne tirent pas les coups de pied arrêtés.';
  else if (career.setPieces.roles[kind]) reason = 'Tu es déjà le tireur n°1.';
  else if (player.squadStatus === 'reserve' || player.squadStatus === 'substitute') reason = 'Il faut au moins être joueur de rotation pour revendiquer ce rôle.';
  else if (player.injury) reason = 'Impossible pendant une blessure.';
  else {
    const now = absoluteWeek(career.clock.year, career.clock.week);
    const last = career.setPieces.lastTalk;
    if (last !== null && now - last < SET_PIECE_TALK_COOLDOWN) reason = `Attends encore ${SET_PIECE_TALK_COOLDOWN - (now - last)} semaine(s) avant une nouvelle démarche.`;
  }
  return { canAct: reason === null, reason, negotiateChance, challengeChance };
}

function adjust(value: number, delta: number): number {
  return clamp(value + delta, 0, 100);
}

/** Négocier le rôle de tireur avec l'entraîneur. Mutation en place, renvoie le message de résultat. */
export function negotiateSetPieceRole(career: Career, kind: SetPieceKind, rng: Rng): string {
  const preview = previewSetPieceAttempt(career, kind);
  if (!preview.canAct) return preview.reason ?? '';
  const def = getSetPieceDef(kind);
  const sp = career.setPieces;
  const { player } = career;
  sp.lastTalk = absoluteWeek(career.clock.year, career.clock.week);
  if (rng.chance(preview.negotiateChance)) {
    sp.roles[kind] = true;
    sp.starRelation = adjust(sp.starRelation, -8);
    player.relations.coach = adjust(player.relations.coach, 1);
    player.gauges.morale = adjust(player.gauges.morale, 4);
    pushMessage(career, rng, {
      from: career.clubStaff.coach,
      subject: `Tireur n°1 : ${def.label.toLowerCase()}`,
      body: `« C'est d'accord, tu prends les ${def.label.toLowerCase()}. ${sp.starName} n'est pas ravi, mais tu as gagné ce droit. Ne me fais pas regretter ce choix. »`,
      category: 'coach',
    });
    return `Le coach te confie les ${def.label.toLowerCase()} ! ${sp.starName} fait la moue.`;
  }
  player.relations.coach = adjust(player.relations.coach, -3);
  player.gauges.morale = adjust(player.gauges.morale, -2);
  return `« ${sp.starName} reste mon tireur. Prouve-le à l'entraînement. » Le coach refuse.`;
}

/** Défier la star du vestiaire lors d'un concours à l'entraînement. */
export function challengeSetPieceStar(career: Career, kind: SetPieceKind, rng: Rng): string {
  const preview = previewSetPieceAttempt(career, kind);
  if (!preview.canAct) return preview.reason ?? '';
  const def = getSetPieceDef(kind);
  const sp = career.setPieces;
  const { player } = career;
  sp.lastTalk = absoluteWeek(career.clock.year, career.clock.week);
  const tries = 5;
  const myRate = clamp(0.55 + (setPieceSkill(career, kind) - 70) / 80, 0.25, 0.95);
  const starRate = clamp(0.55 + (starSkill(career, kind) - 70) / 80, 0.25, 0.95);
  let mine = 0;
  let his = 0;
  for (let i = 0; i < tries; i++) {
    if (rng.chance(myRate)) mine++;
    if (rng.chance(starRate)) his++;
  }
  // Le résultat du concours est pondéré par la probabilité globale (forme, traits).
  const won = mine > his || (mine === his && rng.chance(preview.challengeChance));
  if (won) {
    sp.roles[kind] = true;
    sp.starRelation = adjust(sp.starRelation, -15);
    player.relations.coach = adjust(player.relations.coach, 2);
    player.relations.dressingRoom = adjust(player.relations.dressingRoom, player.traits.includes('born_captain') ? 1 : -3);
    player.gauges.morale = adjust(player.gauges.morale, 6);
    pushMessage(career, rng, {
      from: 'Vestiaire',
      subject: `Concours remporté face à ${sp.starName}`,
      body: `Tu as battu ${sp.starName} ${mine}–${his} au concours de ${def.label.toLowerCase()}. Le coach a tranché : c'est toi le tireur n°1. L'ambiance est électrique dans le vestiaire.`,
      category: 'club',
    });
    return `Victoire ${mine}–${his} face à ${sp.starName} : tu deviens le tireur n°1 (${def.label.toLowerCase()}) !`;
  }
  sp.starRelation = adjust(sp.starRelation, -5);
  player.relations.dressingRoom = adjust(player.relations.dressingRoom, -3);
  player.relations.coach = adjust(player.relations.coach, -1);
  player.gauges.morale = adjust(player.gauges.morale, -5);
  if (player.traits.includes('hothead')) player.discipline = clamp(player.discipline - 3, 0, 100);
  return `Défaite ${mine}–${his} : ${sp.starName} garde les ${def.label.toLowerCase()} et savoure sa victoire.`;
}

/**
 * Révision hebdomadaire des rôles : un remplaçant perd ses rôles,
 * un tireur de penalty trop maladroit est démis par le coach.
 */
export function reviewSetPieceRoles(career: Career, rng: Rng): string | null {
  const sp = career.setPieces;
  const held = SET_PIECE_KINDS.filter((k) => sp.roles[k]);
  if (held.length === 0) return null;
  const status = career.player.squadStatus;
  if (status === 'reserve' || status === 'substitute') {
    for (const k of held) sp.roles[k] = false;
    pushMessage(career, rng, {
      from: career.clubStaff.coach,
      subject: 'Hiérarchie des tireurs',
      body: `Tu ne fais plus partie du onze de départ : ${sp.starName} reprend les coups de pied arrêtés.`,
      category: 'coach',
    });
    return `Tu perds ton statut de tireur n°1 au profit de ${sp.starName}.`;
  }
  const pen = sp.stats.penalty;
  if (sp.roles.penalty && pen.attempts >= 4 && pen.scored / pen.attempts < 0.5 && rng.chance(0.25)) {
    sp.roles.penalty = false;
    pushMessage(career, rng, {
      from: career.clubStaff.coach,
      subject: 'Penaltys : changement de tireur',
      body: `Trop d'échecs (${pen.scored}/${pen.attempts}). ${sp.starName} tirera les prochains penaltys.`,
      category: 'coach',
    });
    return 'Le coach te retire les penaltys après plusieurs échecs.';
  }
  return null;
}

/** Fusionne les coups de pied arrêtés d'un match dans le bilan en carrière. Renvoie le nombre de buts sur CPA. */
export function recordSetPieces(career: Career, result: FixtureResult): number {
  if (!result.setPieces) return 0;
  let goals = 0;
  for (const kind of SET_PIECE_KINDS) {
    const t = result.setPieces[kind];
    if (!t) continue;
    career.setPieces.stats[kind].attempts += t.attempts;
    career.setPieces.stats[kind].scored += t.scored;
    if (kind !== 'corner') goals += t.scored;
  }
  return goals;
}

function bumpRating(result: FixtureResult, delta: number): void {
  if (result.rating === null) return;
  result.rating = Math.round(clamp(result.rating + delta, 3, 10) * 10) / 10;
}

/**
 * Résolution rapide (matchs non joués en direct) : le tireur désigné récupère une part
 * des buts collectifs inscrits sur coups de pied arrêtés. Mutation de `result`.
 */
export function applyQuickSetPieces(career: Career, fixture: Fixture, result: FixtureResult, foulMult: number, rng: Rng): void {
  if (!result.played) return;
  const share = result.minutes / 90;
  const tally: Partial<Record<SetPieceKind, SetPieceTally>> = {};
  const credited = (): number => result.goals + result.assists;
  const sp = traitMod(career, 'setPieceMod');

  if (isDesignatedTaker(career, fixture, 'penalty') && rng.chance(0.13 * share * foulMult)) {
    const p = clamp(0.62 + (setPieceSkill(career, 'penalty') - 70) / 140 + sp, 0.45, 0.93);
    const scored = rng.chance(p) && credited() < result.goalsFor;
    tally.penalty = { attempts: 1, scored: scored ? 1 : 0 };
    if (scored) {
      result.goals++;
      bumpRating(result, 0.8);
    } else bumpRating(result, -0.4);
  }
  if (isDesignatedTaker(career, fixture, 'freeKick')) {
    const attempts = rng.chance(0.55 * share * foulMult) ? rng.int(1, 2) : 0;
    let scored = 0;
    for (let i = 0; i < attempts; i++) {
      const p = clamp(0.05 + (setPieceSkill(career, 'freeKick') - 70) / 300 + sp / 2, 0.02, 0.2);
      if (rng.chance(p) && credited() < result.goalsFor) {
        scored++;
        result.goals++;
        bumpRating(result, 0.9);
      }
    }
    if (attempts > 0) tally.freeKick = { attempts, scored };
  }
  if (isDesignatedTaker(career, fixture, 'corner')) {
    const attempts = Math.round(rng.int(2, 7) * share);
    let scored = 0;
    for (let i = 0; i < attempts; i++) {
      const p = clamp(0.03 + (setPieceSkill(career, 'corner') - 70) / 600, 0.01, 0.08);
      if (rng.chance(p) && credited() < result.goalsFor) {
        scored++;
        result.assists++;
        bumpRating(result, 0.5);
      }
    }
    if (attempts > 0) tally.corner = { attempts, scored };
  }
  if (Object.keys(tally).length > 0) result.setPieces = tally;
}

