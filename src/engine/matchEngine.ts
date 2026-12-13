import type { AttributeKey, Career, Fixture, FixtureResult, MatchStats, Position, SetPieceKind, SetPieceTally } from '../store/types';
import { getPitchState, getWeather } from '../data/conditions';
import { getSetPieceDef } from '../data/setPieces';
import { getPositionInfo } from './progression';
import { traitMod, traitMult } from './quickMatch';
import { clamp, Rng } from './random';
import { isBigMatch, isKnockout } from './calendar';
import { myTeamName, myTeamStrength, opponentInfo, opponentStrength } from './teams';
import type { MatchConditions } from './conditions';
import { composurePenalty, conditionsSummary, effectiveAttribute, matchConditions } from './conditions';
import { isDesignatedTaker } from './setPieces';
import { comboBonus } from './tactics';
import type { PitchReplay, PitchScene, ReplayOutcome } from './pitch2d';
import { buildReplay, buildScene } from './pitch2d';
import { scoutingBonus } from './specialActions';

// ============================================================================
// Moteur de match interactif : simulation minute par minute + moments clés.
// P(succès) = clamp(0.15, 0.92, 0.50 + (StatJoueur − StatAdverse)/120 + ModFatigue + ModMoral + ModTrait)
// ============================================================================

export type LogType = 'goal_for' | 'goal_against' | 'chance_for' | 'chance_against' | 'card' | 'info' | 'key' | 'sub' | 'whistle';

export interface LogEntry {
  minute: number;
  text: string;
  type: LogType;
}

export type MomentType =
  | 'one_on_one'
  | 'edge_of_box'
  | 'header'
  | 'wing_duel'
  | 'through_ball'
  | 'long_shot'
  | 'counter_stop'
  | 'duel'
  | 'aerial'
  | 'buildup'
  | 'gk_one_on_one'
  | 'gk_cross'
  | 'gk_long_shot'
  | 'penalty_kick'
  | 'penalty_save'
  | 'free_kick'
  | 'corner_kick'
  | 'muscle_warning'
  | 'draw_penalty'
  | 'card_management'
  | 'halftime';

/** Choix en deux temps (zone puis effet) des coups de pied arrêtés. */
export interface SetPiecePicker {
  kind: SetPieceKind;
  zones: Array<{ id: string; label: string; description: string; risk: string | null }>;
  effects: Array<{ id: string; label: string; description: string }>;
}

export interface KeyOption {
  id: string;
  label: string;
  description: string;
  /** Probabilité de réussite estimée (0–1). */
  prob: number;
  risk: string | null;
}

export interface KeyMoment {
  type: MomentType;
  title: string;
  context: string;
  zone: string;
  options: KeyOption[];
  /** Coups de pied arrêtés : les options sont les combinaisons `zone:effet`. */
  picker: SetPiecePicker | null;
  /** Scène tactique 2D (null pour les moments hors jeu). */
  scene: PitchScene | null;
}

export interface LiveMatch {
  fixtureId: string;
  kind: Fixture['kind'];
  knockout: boolean;
  competition: string;
  round: string;
  home: boolean;
  derby: boolean;
  bigMatch: boolean;
  myName: string;
  myShort: string;
  oppName: string;
  oppShort: string;
  oppClubId: string | null;
  oppFlag: string | null;
  myStrength: number;
  oppStrength: number;
  minute: number;
  addedTime: number;
  goalsFor: number;
  goalsAgainst: number;
  possession: number;
  momentum: number;
  participation: 'start' | 'sub';
  enterMinute: number;
  exitMinute: number;
  onPitch: boolean;
  energy: number;
  instruction: string | null;
  instructionContext: 'lead' | 'draw' | 'trail' | null;
  keyMinutes: number[];
  pending: KeyMoment | null;
  log: LogEntry[];
  stats: MatchStats;
  goals: number;
  assists: number;
  ratingDelta: number;
  yellow: boolean;
  red: boolean;
  forcedInjury: boolean;
  warningShown: boolean;
  penaltyUsed: boolean;
  finished: boolean;
  penalties: 'won' | 'lost' | null;
  rngState: number;
  /** Relations impactées en direct par les choix (ego vs collectif…). */
  relationDelta: { coach: number; dressingRoom: number; fans: number };
  /** Météo, pelouse et hostilité du stade (v3). */
  conditions: MatchConditions;
  /** Rôles de tireur du joueur pour ce match. */
  takers: Record<SetPieceKind, boolean>;
  /** Tireur désigné quand ce n'est pas le joueur. */
  otherTaker: string;
  /** Coups de pied arrêtés tirés par le joueur. */
  setPieceTally: Partial<Record<SetPieceKind, SetPieceTally>>;
  freeKicks: number;
  corners: number;
  /** Animation de la dernière action décisive. */
  replay: PitchReplay | null;
  replaySeq: number;
  /** Graine des animations ambiantes. */
  visualSeed: number;
  /** Partenaire de duo et alchimie (0 en sélection). */
  duoPartner: string;
  duoChemistry: number;
  /** Actions décisives rejouées dans le résumé d'après-match. */
  highlights?: PitchReplay[];
  /** Causerie de mi-temps déjà tenue. */
  halftimeDone?: boolean;
  /** Penalty obtenu par le joueur : à tirer à la minute suivante. */
  forcePenalty?: boolean;
}

/** Nombre maximal d'actions conservées pour le résumé. */
const MAX_HIGHLIGHTS = 6;

const AVG = (a: number, b: number): number => (a + b) / 2;

// ---------------------------------------------------------------------------
// Création
// ---------------------------------------------------------------------------

function scheduleKeyMinutes(rng: Rng, from: number, to: number, count: number): number[] {
  const span = Math.max(1, to - from);
  const minutes = new Set<number>();
  for (let i = 0; i < count; i++) {
    const slice = span / count;
    minutes.add(Math.min(to, Math.round(from + slice * i + rng.float(1, Math.max(1.5, slice - 1)))));
  }
  return [...minutes].sort((a, b) => a - b);
}

export function createLiveMatch(career: Career, fixture: Fixture, participation: { kind: 'start' | 'sub'; minutes: number }, rng: Rng): LiveMatch {
  const opp = opponentInfo(fixture);
  const me = myTeamName(career, fixture);
  const isStart = participation.kind === 'start';
  const enterMinute = isStart ? 0 : clamp(90 - participation.minutes, 55, 82);
  const exitMinute = isStart ? participation.minutes : 90;
  const count = isStart ? rng.int(3, 5) : rng.int(1, 2);
  const bigMatch = isBigMatch(fixture);
  const conditions = matchConditions(career, fixture);
  const takers: Record<SetPieceKind, boolean> = {
    penalty: isDesignatedTaker(career, fixture, 'penalty'),
    freeKick: isDesignatedTaker(career, fixture, 'freeKick'),
    corner: isDesignatedTaker(career, fixture, 'corner'),
  };
  const openingLog: LogEntry[] = [{ minute: 0, text: `Coup d'envoi ! ${fixture.home ? me.name : opp.name} – ${fixture.home ? opp.name : me.name}.`, type: 'whistle' }];
  openingLog.unshift({ minute: 0, text: `Conditions : ${conditionsSummary(conditions)}. ${getWeather(conditions.weather).description}`, type: 'info' });
  const penalty = composurePenalty(career, conditions.hostility);
  if (penalty > 0) openingLog.unshift({ minute: 0, text: `${conditions.crowdLabel} (hostilité ${conditions.hostility}/100) : ton sang-froid perd ${penalty} points ce soir.`, type: 'info' });
  return {
    fixtureId: fixture.id,
    kind: fixture.kind,
    knockout: isKnockout(fixture),
    competition: fixture.competition,
    round: fixture.round,
    home: fixture.home,
    derby: fixture.derby,
    bigMatch,
    myName: me.name,
    myShort: me.shortName,
    oppName: opp.name,
    oppShort: opp.shortName,
    oppClubId: opp.clubId,
    oppFlag: opp.flag,
    myStrength: myTeamStrength(career, fixture) + (fixture.home ? 2 : 0),
    oppStrength: opponentStrength(career, fixture) + (fixture.home ? 0 : 2),
    minute: 0,
    addedTime: rng.int(1, 5),
    goalsFor: 0,
    goalsAgainst: 0,
    possession: 50,
    momentum: 0,
    participation: participation.kind,
    enterMinute,
    exitMinute,
    onPitch: isStart,
    energy: career.player.gauges.energy,
    instruction: null,
    instructionContext: null,
    keyMinutes: scheduleKeyMinutes(rng, enterMinute + 3, Math.min(exitMinute, 90) - 1, count),
    pending: null,
    log: openingLog,
    stats: { shots: 0, shotsOnTarget: 0, passes: 0, passesCompleted: 0, defensive: 0, saves: 0, xg: 0 },
    goals: 0,
    assists: 0,
    ratingDelta: 0,
    yellow: false,
    red: false,
    forcedInjury: false,
    warningShown: false,
    penaltyUsed: false,
    finished: false,
    penalties: null,
    rngState: rng.state,
    relationDelta: { coach: 0, dressingRoom: 0, fans: 0 },
    conditions,
    takers,
    otherTaker: fixture.kind === 'national' ? 'Le capitaine de la sélection' : career.setPieces.starName,
    setPieceTally: {},
    freeKicks: 0,
    corners: 0,
    replay: null,
    replaySeq: 0,
    visualSeed: rng.int(1, 0x7fffffff),
    duoPartner: career.duo.partnerName,
    duoChemistry: fixture.kind === 'national' || career.duo.clubId !== career.clubId ? 0 : career.duo.chemistry,
  };
}

// ---------------------------------------------------------------------------
// Probabilités
// ---------------------------------------------------------------------------

/** ModFatigue : nul au-dessus de 60 % d'énergie, jusqu'à −0,18 sous 25 %. */
export function fatigueModifier(energy: number): number {
  if (energy >= 60) return 0;
  if (energy <= 25) return -0.18;
  return -0.18 * ((60 - energy) / 35);
}

function moraleModifier(career: Career): number {
  return (career.player.gauges.morale - 60) / 400;
}

function probability(career: Career, m: LiveMatch, stat: number, optionMod: number, traitBonus = 0): number {
  const opp = m.oppStrength + 2;
  const big = m.bigMatch ? traitMod(career, 'bigMatchMod') : 0;
  return clamp(0.5 + (stat - opp) / 120 + optionMod + fatigueModifier(m.energy) + moraleModifier(career) + traitBonus + big + scoutingBonus(career), 0.15, 0.92);
}

/** Modificateurs liés à la météo et à la pelouse, par famille de gestes. */
interface ConditionMods {
  /** Dribbles, conduites de balle, relances courtes. */
  tech: number;
  /** Frappes placées, contrôles, reprises. */
  touch: number;
  /** Centres, transversales, jeu aérien, frappes lointaines. */
  air: number;
  /** Parades et prises de balle du gardien. */
  gk: number;
}

function conditionMods(c: MatchConditions): ConditionMods {
  const w = getWeather(c.weather);
  const p = getPitchState(c.pitch);
  return { tech: w.technicalMod + p.dribbleMod, touch: w.technicalMod * 0.6, air: w.longBallMod, gk: w.keeperMod };
}

// ---------------------------------------------------------------------------
// Génération des moments clés
// ---------------------------------------------------------------------------

function zoneLabel(type: MomentType): string {
  switch (type) {
    case 'one_on_one':
    case 'header':
    case 'penalty_kick':
      return 'Surface adverse';
    case 'edge_of_box':
    case 'long_shot':
      return 'Entrée de surface (25 m)';
    case 'wing_duel':
      return 'Couloir, dernier tiers';
    case 'through_ball':
      return 'Milieu offensif';
    case 'counter_stop':
      return 'Rond central';
    case 'duel':
    case 'aerial':
      return 'Ta surface';
    case 'buildup':
      return 'Relance, propre camp';
    case 'gk_one_on_one':
    case 'gk_cross':
    case 'gk_long_shot':
    case 'penalty_save':
      return 'Ta cage';
    case 'free_kick':
      return 'Coup franc direct';
    case 'corner_kick':
      return 'Poteau de corner';
    case 'muscle_warning':
      return 'Banc de touche';
    case 'draw_penalty':
      return 'Surface adverse';
    case 'card_management':
      return 'Milieu de terrain';
    case 'halftime':
      return 'Vestiaire';
  }
}

function pickMomentType(career: Career, m: LiveMatch, rng: Rng): MomentType {
  const pos: Position = career.player.position;
  const group = getPositionInfo(pos).group;
  const late = m.minute >= 84;
  const close = Math.abs(m.goalsFor - m.goalsAgainst) <= 1;
  if (!m.warningShown && m.energy < 35 && m.minute < 85) return 'muscle_warning';
  if (m.forcePenalty) {
    m.forcePenalty = false;
    return 'penalty_kick';
  }
  if (m.yellow && !m.red && group !== 'GK' && rng.chance(0.4)) return 'card_management';
  if (!m.penaltyUsed && (group === 'ATT' || pos === 'MOC') && rng.chance(0.12)) return 'draw_penalty';
  const fouls = getWeather(m.conditions.weather).foulMult;
  if (late && close && !m.penaltyUsed && rng.chance(0.3 * fouls)) return group === 'GK' ? 'penalty_save' : 'penalty_kick';
  if (group !== 'GK') {
    if (m.takers.freeKick && m.freeKicks < 2 && rng.chance(0.13 * fouls)) return 'free_kick';
    if (m.takers.corner && m.corners < 2 && rng.chance(0.14)) return 'corner_kick';
    if (m.takers.penalty && !m.penaltyUsed && rng.chance(0.05 * fouls)) return 'penalty_kick';
  }
  if (group === 'GK') return rng.weighted<MomentType>(['gk_one_on_one', 'gk_cross', 'gk_long_shot'], [4, 3, 3]);
  if (group === 'DEF') {
    if (pos === 'DC') return rng.weighted<MomentType>(['duel', 'aerial', 'buildup', 'counter_stop'], [4, 3, 2, 1]);
    return rng.weighted<MomentType>(['duel', 'wing_duel', 'buildup', 'counter_stop'], [4, 2, 2, 2]);
  }
  if (pos === 'MOC') return rng.weighted<MomentType>(['through_ball', 'edge_of_box', 'one_on_one', 'long_shot'], [4, 3, 1, 2]);
  if (group === 'MIL') return rng.weighted<MomentType>(['through_ball', 'long_shot', 'counter_stop', 'buildup'], [3, 2, 3, 2]);
  if (pos === 'BU') return rng.weighted<MomentType>(['one_on_one', 'edge_of_box', 'header'], [3, 4, 3]);
  return rng.weighted<MomentType>(['wing_duel', 'one_on_one', 'edge_of_box'], [5, 2, 3]);
}

function opt(id: string, label: string, description: string, prob: number, risk: string | null = null): KeyOption {
  return { id, label, description, prob, risk };
}

/** Moment de coup de pied arrêté : options = toutes les combinaisons zone × effet. */
function setPieceMoment(career: Career, m: LiveMatch, type: MomentType, kind: SetPieceKind, a: (k: AttributeKey) => number): KeyMoment {
  const def = getSetPieceDef(kind);
  const sp = traitMod(career, 'setPieceMod');
  const mods = conditionMods(m.conditions);
  const score = scoreLine(m);
  const base =
    kind === 'penalty'
      ? probability(career, m, AVG(a('composure'), a('finishing')), 0.25, sp)
      : kind === 'freeKick'
        ? probability(career, m, AVG(a('finishing'), a('vision')), -0.3, sp)
        : probability(career, m, AVG(a('passing'), a('vision')), 0.02, sp);
  const options: KeyOption[] = [];
  for (const zone of def.zones) {
    for (const effect of def.effects) {
      const synergy = def.synergy[`${zone.id}:${effect.id}`] ?? 0;
      const weather = effect.weatherSensitive ? mods.air + mods.touch : mods.touch * 0.5;
      const prob = clamp(base + zone.mod + effect.mod + synergy + (a(effect.stat) - 70) / 300 + weather, 0.05, 0.95);
      options.push(opt(`${zone.id}:${effect.id}`, `${zone.label} · ${effect.label}`, `${zone.description} ${effect.description}`, prob, zone.risk ?? null));
    }
  }
  const distance = 18 + (m.minute % 9);
  const title = kind === 'penalty' ? `Penalty à la ${m.minute}e !` : kind === 'freeKick' ? `Coup franc direct à ${distance} m` : 'Corner pour ton équipe';
  const context =
    kind === 'penalty'
      ? `Tireur désigné, tu poses le ballon au point de penalty. Le gardien sautille sur sa ligne. Score : ${score}.`
      : kind === 'freeKick'
        ? `Faute à l'entrée de la surface. Le mur se place, le ballon est à toi. Score : ${score}.`
        : `Tu poses le ballon dans l'arc de cercle, les grands gabarits montent. Score : ${score}.`;
  return {
    type,
    zone: zoneLabel(type),
    title,
    context,
    options,
    picker: {
      kind,
      zones: def.zones.map((z) => ({ id: z.id, label: z.label, description: z.description, risk: z.risk ?? null })),
      effects: def.effects.map((e) => ({ id: e.id, label: e.label, description: e.description })),
    },
    scene: null,
  };
}

const COMBO_ATTACK: MomentType[] = ['one_on_one', 'edge_of_box', 'wing_duel', 'through_ball', 'long_shot', 'header'];
const COMBO_DEFENSE: MomentType[] = ['duel', 'counter_stop', 'aerial', 'buildup'];

/** Moment clé, enrichi de la combinaison spéciale du duo quand l'alchimie le permet. */
export function buildMoment(career: Career, m: LiveMatch, type: MomentType): KeyMoment {
  const moment = baseMoment(career, m, type);
  const bonus = comboBonus(m.duoChemistry);
  if (bonus <= 0) return moment;
  const a = (k: AttributeKey): number => effectiveAttribute(career, m.conditions, k);
  const first = m.duoPartner.split(' ')[0] ?? m.duoPartner;
  if (COMBO_ATTACK.includes(type)) {
    moment.options.push(opt('combo', `Une-deux avec ${first}`, `Votre alchimie (${Math.round(m.duoChemistry)}/100) : il sait exactement où tu vas.`, probability(career, m, AVG(a('passing'), a('vision')), 0.02 + bonus)));
  } else if (COMBO_DEFENSE.includes(type)) {
    moment.options.push(opt('combo', `Couverture avec ${first}`, `Votre alchimie (${Math.round(m.duoChemistry)}/100) : il anticipe ton intervention.`, probability(career, m, AVG(a('defending'), a('vision')), 0.06 + bonus)));
  }
  return moment;
}

function resolveCombo(m: LiveMatch, type: MomentType, ok: boolean, rng: Rng): void {
  const partner = m.duoPartner;
  if (COMBO_DEFENSE.includes(type)) {
    m.stats.defensive++;
    if (ok) {
      m.ratingDelta += 0.35;
      m.momentum = clamp(m.momentum + 5, -50, 50);
      log(m, `Couverture parfaite avec ${partner} : l'attaque adverse s'éteint.`, 'info');
    } else {
      m.ratingDelta -= 0.25;
      opponentChance(m, rng, 0.3, 'Le décalage entre vous deux est exploité.');
    }
    return;
  }
  m.stats.passes++;
  if (!ok) {
    m.ratingDelta -= 0.15;
    log(m, `Le une-deux avec ${partner} est intercepté.`, 'info');
    return;
  }
  m.stats.passesCompleted++;
  m.ratingDelta += 0.25;
  if (rng.chance(0.55)) shotOrGoal(m, rng, `Une-deux parfait avec ${partner}, tu conclus en une touche !`, 0.35, 1.1);
  else if (rng.chance(0.5)) {
    m.assists++;
    m.ratingDelta += 0.5;
    scoreFor(m, `${partner} conclut votre combinaison.`);
  } else log(m, `Superbe combinaison avec ${partner}, la frappe est repoussée.`, 'chance_for');
}

function baseMoment(career: Career, m: LiveMatch, type: MomentType): KeyMoment {
  const a = (k: AttributeKey): number => effectiveAttribute(career, m.conditions, k);
  if (type === 'penalty_kick') return setPieceMoment(career, m, type, 'penalty', a);
  if (type === 'free_kick') return setPieceMoment(career, m, type, 'freeKick', a);
  if (type === 'corner_kick') return setPieceMoment(career, m, type, 'corner', a);
  const w = conditionMods(m.conditions);
  const p = (stat: number, mod: number, trait = 0): number => probability(career, m, stat, mod, trait);
  const fin = traitMod(career, 'finishingMod');
  const pas = traitMod(career, 'passingMod');
  const score = scoreLine(m);
  const base = { type, zone: zoneLabel(type), picker: null, scene: null };
  switch (type) {
    case 'one_on_one':
      return {
        ...base,
        title: 'Face-à-face !',
        context: `Appel parfait dans le dos de la défense : tu te retrouves seul face au gardien. Score : ${score}.`,
        options: [
          opt('finesse', 'Frappe en finesse', 'Plat du pied placé, à ras de terre.', p(AVG(a('finishing'), a('composure')), 0.05 + w.touch, fin)),
          opt('power', 'Frappe en force', 'Tout dans le ballon, au premier poteau.', p(AVG(a('finishing'), a('strength')), 0, fin)),
          opt('dribble', 'Dribbler le gardien', 'Le crochet qui rend fou… ou qui fait perdre le ballon.', p(AVG(a('dribbling'), a('agility')), -0.08 + w.tech), 'Perte de balle si échec'),
          opt('pass', 'Servir le coéquipier', 'Un partenaire est démarqué à côté : le choix du collectif.', p(AVG(a('passing'), a('vision')), 0.12, pas)),
        ],
      };
    case 'edge_of_box':
      return {
        ...base,
        title: 'Ballon à l\'entrée de la surface',
        context: `Tu reçois dos au but à 20 mètres, deux défenseurs reculent. Score : ${score}.`,
        options: [
          opt('curl', 'Frappe enroulée', 'Lucarne opposée, geste de grande classe.', p(AVG(a('finishing'), a('vision')), -0.12 + w.air * 0.5, fin)),
          opt('cut', 'Crochet puis frappe', 'Éliminer un défenseur avant de tirer.', p(AVG(a('dribbling'), a('finishing')), -0.05 + w.tech, fin), 'Perte de balle si échec'),
          opt('layoff', 'Décaler un partenaire', 'Ouvrir pour le latéral qui monte.', p(AVG(a('passing'), a('vision')), 0.12, pas)),
        ],
      };
    case 'header':
      return {
        ...base,
        title: 'Centre dans la surface',
        context: `Un centre tendu arrive au point de penalty. Score : ${score}.`,
        options: [
          opt('header', 'Tête smashée', 'Attaquer le ballon plus haut que tout le monde.', p(AVG(a('strength'), a('finishing')), -0.1 + w.air, fin)),
          opt('knockdown', 'Remise de la tête', 'Remettre pour un partenaire lancé.', p(AVG(a('vision'), a('passing')), 0.05 + w.air, pas)),
          opt('volley', 'Reprise de volée', 'Le geste fou qui peut finir dans les tribunes… ou en lucarne.', p(AVG(a('finishing'), a('agility')), -0.2 + w.touch, fin)),
        ],
      };
    case 'wing_duel':
      return {
        ...base,
        title: 'Duel sur l\'aile',
        context: `Ballon dans le couloir, un défenseur face à toi. Score : ${score}.`,
        options: [
          opt('dribble', 'Dribble en un-contre-un', 'Passer son vis-à-vis et filer vers le but.', p(AVG(a('dribbling'), a('pace')), w.tech), 'Perte de balle si échec'),
          opt('cross', 'Centre tendu', 'Ballon fuyant entre le gardien et la défense.', p(AVG(a('passing'), a('vision')), 0.05 + w.air, pas)),
          opt('cutin', 'Repiquer et frapper', 'Rentrer sur ton bon pied et tenter ta chance.', p(AVG(a('finishing'), a('agility')), -0.1 + w.touch, fin)),
        ],
      };
    case 'through_ball':
      return {
        ...base,
        title: 'Une ouverture se dessine',
        context: `L'attaquant fait un appel en profondeur, la ligne défensive est haute. Score : ${score}.`,
        options: [
          opt('laser', 'Passe laser risquée', 'Dans l\'intervalle, au millimètre.', p(AVG(a('vision'), a('passing')), -0.12 + w.touch, pas), 'Contre adverse si interceptée'),
          opt('keep', 'Conserver le ballon', 'Temporiser et faire tourner.', p(AVG(a('passing'), a('composure')), 0.2, pas)),
          opt('shot25', 'Frappe de 25 mètres', 'Surprendre le gardien de loin.', p(AVG(a('finishing'), a('strength')), -0.2 + w.air, fin)),
        ],
      };
    case 'long_shot':
      return {
        ...base,
        title: 'Espace devant toi',
        context: `Personne ne sort sur toi à 25 mètres. Score : ${score}.`,
        options: [
          opt('shot', 'Frappe lointaine', 'Tenter le coup de canon.', p(AVG(a('finishing'), a('strength')), -0.18 + w.air, fin)),
          opt('switch', 'Renverser le jeu', 'Transversale vers l\'ailier opposé.', p(AVG(a('vision'), a('passing')), 0.05 + w.air, pas)),
          opt('carry', 'Percussion balle au pied', 'Avancer et provoquer.', p(AVG(a('dribbling'), a('pace')), -0.05 + w.tech)),
        ],
      };
    case 'counter_stop':
      return {
        ...base,
        title: 'Contre-attaque adverse !',
        context: `Ballon perdu, trois adversaires lancés à toute vitesse. Score : ${score}.`,
        options: [
          opt('foul', 'Faute tactique', 'Casser le contre, quitte à prendre un carton.', p(AVG(a('defending'), a('composure')), 0.25), m.yellow ? 'Déjà averti : risque d\'expulsion !' : 'Carton jaune probable'),
          opt('delay', 'Temporiser', 'Reculer et attendre le retour des coéquipiers.', p(AVG(a('defending'), a('agility')), 0), 'Occasion adverse si échec'),
          opt('tackle', 'Tacler', 'Aller au contact pour récupérer le ballon.', p(AVG(a('defending'), a('strength')), -0.05), 'Grosse occasion adverse si raté'),
        ],
      };
    case 'duel':
      return {
        ...base,
        title: 'Attaquant lancé vers ta surface',
        context: `L'ailier adverse entre dans ta surface balle au pied. Score : ${score}.`,
        options: [
          opt('slide', 'Tacle glissé', 'Tout ou rien : ballon… ou penalty.', p(AVG(a('defending'), a('strength')), -0.05), 'Penalty / carton si raté'),
          opt('contain', 'Contenir l\'attaquant', 'Rester debout, fermer l\'angle.', p(AVG(a('defending'), a('agility')), 0.1)),
          opt('clear', 'Dégagement / relance longue', 'Récupérer et relancer vite vers l\'avant.', p(AVG(a('passing'), a('vision')), 0.05), 'Perte de balle si échec'),
        ],
      };
    case 'aerial':
      return {
        ...base,
        title: 'Corner adverse',
        context: `Le ballon tombe dans ta zone, leur grand attaquant prend son élan. Score : ${score}.`,
        options: [
          opt('header', 'Duel aérien', 'S\'imposer dans les airs.', p(AVG(a('strength'), a('defending')), 0.05 + w.air * 0.5)),
          opt('anticipate', 'Anticiper la trajectoire', 'Couper la course avant le contact.', p(AVG(a('vision'), a('defending')), 0)),
          opt('hold', 'Retenir le maillot', 'Petit vice… sous l\'œil de l\'arbitre.', p(AVG(a('composure'), a('strength')), 0.15), 'Penalty si l\'arbitre voit'),
        ],
      };
    case 'buildup':
      return {
        ...base,
        title: 'Pressing adverse sur la relance',
        context: `Deux joueurs fondent sur toi au moment de relancer. Score : ${score}.`,
        options: [
          opt('short', 'Relance courte risquée', 'Casser la première ligne de pressing.', p(AVG(a('passing'), a('composure')), -0.05 + w.tech), 'Occasion adverse si interceptée'),
          opt('long', 'Relance longue', 'Chercher l\'attaquant dans le dos de la défense.', p(AVG(a('passing'), a('vision')), 0.05 + w.air)),
          opt('safe', 'Dégager en touche', 'Aucun risque, mais ballon rendu.', p(a('strength'), 0.3)),
        ],
      };
    case 'gk_one_on_one':
      return {
        ...base,
        title: 'Attaquant seul face à toi !',
        context: `La défense est prise de vitesse, l'attaquant arrive lancé. Score : ${score}.`,
        options: [
          opt('rush', 'Sortie dans les pieds', 'Fermer l\'angle au maximum.', p(AVG(a('finishing'), a('agility')), w.gk * 0.5), 'Penalty possible si mal timée'),
          opt('stay', 'Rester sur ta ligne', 'Attendre la frappe et réagir.', p(AVG(a('finishing'), a('defending')), -0.05 + w.gk)),
        ],
      };
    case 'gk_cross':
      return {
        ...base,
        title: 'Centre dangereux',
        context: `Un centre flottant arrive dans tes six mètres. Score : ${score}.`,
        options: [
          opt('catch', 'Sortir capter', 'Saisir le ballon au point le plus haut.', p(AVG(a('agility'), a('composure')), 0.05 + w.gk)),
          opt('punch', 'Boxer', 'Repousser loin des poings.', p(a('strength'), 0.1), 'Second ballon dangereux'),
          opt('line', 'Rester sur ta ligne', 'Laisser la défense gérer.', p(a('defending'), -0.1)),
        ],
      };
    case 'gk_long_shot':
      return {
        ...base,
        title: 'Frappe puissante !',
        context: `Un missile part de 25 mètres vers ta lucarne. Score : ${score}.`,
        options: [
          opt('dive', 'Plongeon spectaculaire', 'Claquette au-dessus de la barre.', p(AVG(a('agility'), a('finishing')), w.gk)),
          opt('parry', 'Repousser sur le côté', 'Sécuriser… si le rebond n\'est pas repris.', p(AVG(a('finishing'), a('defending')), 0.08 + w.gk), 'Rebond dangereux'),
        ],
      };
    case 'penalty_save': {
      const stat = AVG(a('finishing'), a('agility'));
      const save = clamp(0.3 + (stat - m.oppStrength) / 120 + fatigueModifier(m.energy), 0.1, 0.55);
      return {
        ...base,
        title: `Penalty contre toi à la ${m.minute}e !`,
        context: `Tu fais face au tireur. Choisis ton côté. Score : ${score}.`,
        options: [
          opt('left', 'Plonger à gauche', 'Le tireur a tendance à ouvrir son pied.', clamp(0.42 * (save + 0.3) + 0.08, 0.05, 0.6)),
          opt('center', 'Rester au centre', 'Parier sur une Panenka ou une frappe axiale.', clamp(0.16 * (save + 0.5) + 0.08, 0.05, 0.6)),
          opt('right', 'Plonger à droite', 'Prendre le côté fort du tireur.', clamp(0.42 * (save + 0.3) + 0.08, 0.05, 0.6)),
        ],
      };
    }
    case 'draw_penalty':
      return {
        ...base,
        title: 'Ballon dans la surface !',
        context: `Tu entres dans la surface, un défenseur te colle et tend la jambe. Score : ${score}.`,
        options: [
          opt('go_down', 'Chercher le contact', 'Provoquer le penalty… si l\'arbitre est convaincu.', p(AVG(a('agility'), a('composure')), -0.06), 'Carton pour simulation si échec'),
          opt('shoot', 'Frapper malgré le défenseur', 'Une frappe en déséquilibre, au premier poteau.', p(AVG(a('finishing'), a('strength')), -0.1 + w.touch, fin)),
          opt('cutback', 'Centre en retrait', 'Un coéquipier arrive lancé au point de penalty.', p(AVG(a('passing'), a('vision')), 0.06, pas)),
        ],
      };
    case 'card_management':
      return {
        ...base,
        title: 'Déjà averti…',
        context: `Tu as un carton jaune et un adversaire part en contre-attaque face à toi. Score : ${score}.`,
        options: [
          opt('foul', 'Faute tactique', 'Casser le contre… au risque d\'un second jaune.', 0.4, 'Expulsion si échec'),
          opt('shoulder', 'Duel à la régulière', 'Épaule contre épaule, sans faute.', p(AVG(a('defending'), a('strength')), -0.04)),
          opt('let_go', 'Le laisser filer', 'Zéro risque disciplinaire, mais le danger est réel.', 0.55, 'Occasion adverse'),
        ],
      };
    case 'halftime':
      return {
        ...base,
        title: 'Causerie de mi-temps',
        context: `Le coach te demande ton avis sur la seconde période. Score : ${score}. Énergie ${Math.round(m.energy)} %.`,
        options: [
          opt('press', 'Presser plus haut', 'Plus d\'occasions… et plus d\'espaces dans ton dos.', 0.85),
          opt('compact', 'Bloc compact', 'Fermer les espaces, jouer en contre.', 0.85),
          opt('ball', 'Réclamer le ballon', 'Une occasion de plus pour toi en seconde période.', 0.8, 'Fatigue accrue'),
          opt('breathe', 'Récupérer', 'Gérer ton effort : +10 % d\'énergie.', 0.95),
        ],
      };
    case 'muscle_warning': {
      const injuryRisk = clamp(0.2 * traitMult(career, 'injuryRiskMult') + (35 - m.energy) / 100, 0.1, 0.6);
      return {
        ...base,
        title: 'Alerte musculaire',
        context: `Tu ressens une pointe à l'arrière de la cuisse (énergie ${Math.round(m.energy)} %). Le banc te regarde.`,
        options: [
          opt('continue', 'Serrer les dents et continuer', 'Rester sur le terrain pour l\'équipe.', 1 - injuryRisk, 'Risque de blessure sérieuse'),
          opt('sub', 'Demander le changement', 'Sortir par précaution.', 0.98),
        ],
      };
    }
  }
}

// ---------------------------------------------------------------------------
// Résolution d'un choix
// ---------------------------------------------------------------------------

/** Score dans l'ordre du tableau d'affichage (domicile – extérieur). */
function scoreLine(m: LiveMatch): string {
  return m.home ? `${m.goalsFor}–${m.goalsAgainst}` : `${m.goalsAgainst}–${m.goalsFor}`;
}

function log(m: LiveMatch, text: string, type: LogType): void {
  m.log.unshift({ minute: m.minute, text, type });
}

function scoreFor(m: LiveMatch, text: string): void {
  m.goalsFor++;
  m.momentum = clamp(m.momentum + 20, -50, 50);
  log(m, `⚽ BUT pour ${m.myName} ! ${text} (${scoreLine(m)})`, 'goal_for');
}

function scoreAgainst(m: LiveMatch, text: string): void {
  m.goalsAgainst++;
  m.momentum = clamp(m.momentum - 20, -50, 50);
  log(m, `⚽ But de ${m.oppName}. ${text} (${scoreLine(m)})`, 'goal_against');
}

function playerGoal(m: LiveMatch, text: string, xg: number, rating = 1.0): void {
  m.goals++;
  m.stats.shots++;
  m.stats.shotsOnTarget++;
  m.stats.xg += xg;
  m.ratingDelta += rating;
  m.relationDelta.fans += 1;
  scoreFor(m, text);
}

/** Tir réussi : la qualité du geste ne garantit pas le but (parade, poteau). */
function shotOrGoal(m: LiveMatch, rng: Rng, text: string, xg: number, rating = 1.0): void {
  if (rng.chance(clamp(0.36 + xg, 0.4, 0.92))) {
    playerGoal(m, text, xg, rating);
    return;
  }
  m.stats.shots++;
  m.stats.shotsOnTarget++;
  m.stats.xg += xg;
  m.ratingDelta += 0.15;
  log(m, rng.chance(0.3) ? 'Le ballon s\'écrase sur le poteau !' : 'Bon geste, mais le gardien sort une parade réflexe.', 'chance_for');
}

function opponentChance(m: LiveMatch, rng: Rng, rawConv: number, text: string): void {
  const conv = rawConv * 0.7;
  if (rng.chance(conv)) scoreAgainst(m, text);
  else log(m, `${m.oppName} se procure une occasion… qui ne donne rien.`, 'chance_against');
}

function tallySetPiece(m: LiveMatch, kind: SetPieceKind, scored: boolean): void {
  const t = m.setPieceTally[kind] ?? { attempts: 0, scored: 0 };
  t.attempts++;
  if (scored) t.scored++;
  m.setPieceTally[kind] = t;
}

function giveYellow(m: LiveMatch, reason: string): void {
  if (m.yellow) {
    m.red = true;
    m.onPitch = false;
    m.exitMinute = m.minute;
    m.ratingDelta -= 1.5;
    m.relationDelta.coach -= 4;
    log(m, `🟥 Second carton jaune : tu es expulsé ! (${reason})`, 'card');
  } else {
    m.yellow = true;
    m.ratingDelta -= 0.2;
    log(m, `🟨 Carton jaune pour toi (${reason}).`, 'card');
  }
}

export function resolveMoment(career: Career, input: LiveMatch, optionId: string): LiveMatch {
  const m: LiveMatch = structuredClone(input);
  const moment = m.pending;
  if (!moment) return m;
  const option = moment.options.find((o) => o.id === optionId);
  if (!option) return m;
  const rng = new Rng(m.rngState);
  const ok = rng.chance(option.prob);
  const before = { goalsFor: m.goalsFor, goalsAgainst: m.goalsAgainst, onTarget: m.stats.shotsOnTarget, saves: m.stats.saves };
  m.pending = null;
  m.energy = clamp(m.energy - 1.5 * traitMult(career, 'staminaDrainMult'), 0, 100);
  log(m, `🎯 ${moment.title} — ${option.label}…`, 'key');

  if (option.id === 'combo') resolveCombo(m, moment.type, ok, rng);
  else switch (moment.type) {
    case 'one_on_one':
      if (option.id === 'pass') {
        m.stats.passes++;
        if (ok) {
          m.stats.passesCompleted++;
          m.ratingDelta += 0.3;
          m.relationDelta.dressingRoom += 2;
          if (!rng.chance(0.8)) {
            log(m, 'Ton coéquipier, seul au second poteau, rate l\'immanquable !', 'chance_for');
            break;
          }
          m.assists++;
          m.ratingDelta += 0.4;
          scoreFor(m, 'Ton coéquipier n\'a plus qu\'à pousser le ballon au fond après ton offrande.');
        } else {
          m.ratingDelta -= 0.2;
          log(m, 'Ta passe est interceptée in extremis par un défenseur.', 'chance_for');
        }
      } else if (ok) {
        shotOrGoal(m, rng, option.id === 'dribble' ? 'Tu effaces le gardien et marques dans le but vide !' : option.id === 'finesse' ? 'Frappe placée imparable.' : 'Frappe surpuissante sous la barre !', 0.45, option.id === 'dribble' ? 1.2 : 1.0);
        m.relationDelta.dressingRoom -= option.id === 'dribble' ? 0 : 0.5;
      } else {
        m.stats.shots++;
        m.stats.xg += 0.45;
        if (option.id !== 'dribble') m.stats.shotsOnTarget++;
        m.ratingDelta -= option.id === 'dribble' ? 0.4 : 0.25;
        log(m, option.id === 'dribble' ? 'Le gardien plonge dans tes pieds et récupère le ballon.' : 'Le gardien s\'interpose avec une parade décisive !', 'chance_for');
      }
      break;
    case 'edge_of_box':
      if (option.id === 'layoff') {
        m.stats.passes++;
        if (ok) {
          m.stats.passesCompleted++;
          m.ratingDelta += 0.2;
          if (rng.chance(0.25)) {
            m.assists++;
            m.ratingDelta += 0.6;
            m.relationDelta.dressingRoom += 1;
            scoreFor(m, 'Le latéral reprend parfaitement ton décalage.');
          } else log(m, 'Ton décalage amène une frappe repoussée par le gardien.', 'chance_for');
        } else {
          m.ratingDelta -= 0.15;
          log(m, 'Passe trop appuyée, ballon perdu.', 'info');
        }
      } else if (ok) {
        shotOrGoal(m, rng, option.id === 'curl' ? 'Une frappe enroulée somptueuse en pleine lucarne !' : 'Crochet dévastateur et frappe au ras du poteau.', 0.08, option.id === 'curl' ? 1.2 : 1.0);
      } else {
        m.stats.shots++;
        m.stats.xg += 0.08;
        m.ratingDelta -= 0.15;
        log(m, option.id === 'cut' ? 'Le défenseur ne se laisse pas éliminer.' : 'La frappe frôle le montant.', 'chance_for');
      }
      break;
    case 'header':
      if (option.id === 'knockdown') {
        if (ok && rng.chance(0.25)) {
          m.assists++;
          m.ratingDelta += 0.7;
          scoreFor(m, 'Ta remise de la tête est reprise de volée !');
        } else if (ok) {
          m.ratingDelta += 0.1;
          log(m, 'Bonne remise, mais la frappe qui suit est contrée.', 'chance_for');
        } else {
          m.ratingDelta -= 0.1;
          log(m, 'La défense dégage avant toi.', 'info');
        }
      } else if (ok) {
        shotOrGoal(m, rng, option.id === 'volley' ? 'Une reprise de volée d\'anthologie !' : 'Tête rageuse au premier poteau !', option.id === 'volley' ? 0.1 : 0.15, option.id === 'volley' ? 1.3 : 1.0);
      } else {
        m.stats.shots++;
        m.stats.xg += 0.12;
        m.ratingDelta -= 0.15;
        log(m, 'Le ballon passe au-dessus de la transversale.', 'chance_for');
      }
      break;
    case 'wing_duel':
      if (option.id === 'dribble') {
        if (ok) {
          m.ratingDelta += 0.25;
          if (rng.chance(0.45)) shotOrGoal(m, rng, 'Tu passes ton défenseur et conclus toi-même !', 0.3);
          else if (rng.chance(0.4)) {
            m.assists++;
            m.ratingDelta += 0.6;
            scoreFor(m, 'Après ton raid, ton centre en retrait est transformé.');
          } else log(m, 'Ton dribble crée le danger, la défense dégage en corner.', 'chance_for');
        } else {
          m.ratingDelta -= 0.2;
          log(m, 'Le défenseur te subtilise le ballon.', 'info');
        }
      } else if (option.id === 'cross') {
        m.stats.passes++;
        if (ok) {
          m.stats.passesCompleted++;
          if (rng.chance(0.35)) {
            m.assists++;
            m.ratingDelta += 0.7;
            scoreFor(m, 'Ton centre tendu trouve la tête de l\'attaquant !');
          } else {
            m.ratingDelta += 0.1;
            log(m, 'Bon centre, la reprise passe à côté.', 'chance_for');
          }
        } else {
          m.ratingDelta -= 0.1;
          log(m, 'Centre contré.', 'info');
        }
      } else if (ok) shotOrGoal(m, rng, 'Tu repiques dans l\'axe et enroules dans le petit filet.', 0.12, 1.1);
      else {
        m.stats.shots++;
        m.stats.xg += 0.1;
        m.ratingDelta -= 0.15;
        log(m, 'Frappe contrée par un défenseur.', 'chance_for');
      }
      break;
    case 'through_ball':
      m.stats.passes++;
      if (option.id === 'laser') {
        if (ok) {
          m.stats.passesCompleted++;
          if (rng.chance(0.7)) {
            m.assists++;
            m.ratingDelta += 0.8;
            scoreFor(m, 'Ta passe laser met l\'attaquant seul face au but : il ne tremble pas.');
          } else {
            m.ratingDelta += 0.25;
            log(m, 'Passe géniale, mais l\'attaquant bute sur le gardien.', 'chance_for');
          }
        } else {
          m.ratingDelta -= 0.3;
          log(m, 'Passe interceptée, contre adverse !', 'info');
          opponentChance(m, rng, 0.35, 'Le contre est parfaitement conclu.');
        }
      } else if (option.id === 'keep') {
        if (ok) {
          m.stats.passesCompleted++;
          m.ratingDelta += 0.1;
          m.possession = clamp(m.possession + 3, 25, 75);
          m.momentum = clamp(m.momentum + 6, -50, 50);
          log(m, 'Tu fais tourner proprement, ton équipe garde le contrôle.', 'info');
        } else {
          m.ratingDelta -= 0.15;
          log(m, 'Tu perds le ballon sous la pression.', 'info');
        }
      } else if (ok) shotOrGoal(m, rng, 'Frappe de 25 mètres qui fusille le gardien !', 0.04, 1.3);
      else {
        m.stats.shots++;
        m.stats.xg += 0.04;
        m.ratingDelta -= 0.1;
        log(m, 'La frappe s\'envole au-dessus.', 'chance_for');
      }
      break;
    case 'long_shot':
      if (option.id === 'shot') {
        if (ok) shotOrGoal(m, rng, 'Un coup de canon qui termine sous la barre !', 0.05, 1.3);
        else {
          m.stats.shots++;
          m.stats.xg += 0.05;
          m.ratingDelta -= 0.1;
          log(m, 'Le gardien capte sans difficulté.', 'chance_for');
        }
      } else if (option.id === 'switch') {
        m.stats.passes++;
        if (ok) {
          m.stats.passesCompleted++;
          m.ratingDelta += 0.15;
          m.momentum = clamp(m.momentum + 5, -50, 50);
          log(m, 'Superbe transversale, ton équipe s\'installe dans le camp adverse.', 'info');
        } else {
          m.ratingDelta -= 0.1;
          log(m, 'Transversale trop longue.', 'info');
        }
      } else if (ok) {
        m.ratingDelta += 0.3;
        if (rng.chance(0.3)) shotOrGoal(m, rng, 'Percussion plein axe et frappe croisée !', 0.2);
        else log(m, 'Ta percussion provoque une faute bien placée.', 'chance_for');
      } else {
        m.ratingDelta -= 0.15;
        log(m, 'Tu es stoppé net.', 'info');
      }
      break;
    case 'counter_stop':
      m.stats.defensive++;
      if (option.id === 'foul') {
        m.relationDelta.coach += 1;
        if (rng.chance(m.yellow ? 0.5 : 0.65)) giveYellow(m, 'faute tactique');
        if (ok) {
          m.ratingDelta += 0.1;
          log(m, 'Faute intelligente, le contre est cassé.', 'info');
        } else opponentChance(m, rng, 0.25, 'Le coup franc qui suit fait mouche.');
      } else if (ok) {
        m.ratingDelta += option.id === 'tackle' ? 0.35 : 0.2;
        m.momentum = clamp(m.momentum + 5, -50, 50);
        log(m, option.id === 'tackle' ? 'Tacle parfait, ballon récupéré !' : 'Tu temporises juste assez, la défense est revenue.', 'info');
      } else {
        m.ratingDelta -= 0.3;
        opponentChance(m, rng, option.id === 'tackle' ? 0.45 : 0.35, 'Le contre est mené à son terme.');
      }
      break;
    case 'duel':
      m.stats.defensive++;
      if (ok) {
        m.ratingDelta += option.id === 'slide' ? 0.35 : 0.25;
        if (option.id === 'clear' && rng.chance(0.25)) {
          m.ratingDelta += 0.2;
          log(m, 'Ta relance longue lance un contre éclair…', 'info');
          if (rng.chance(0.35)) scoreFor(m, 'Contre conclu après ta relance !');
        } else log(m, option.id === 'slide' ? 'Tacle glissé chirurgical, le danger est écarté !' : 'Tu contiens parfaitement l\'attaquant.', 'info');
      } else if (option.id === 'slide') {
        if (rng.chance(0.3)) {
          m.ratingDelta -= 0.9;
          m.relationDelta.coach -= 2;
          if (rng.chance(0.4)) giveYellow(m, 'tacle dans la surface');
          log(m, 'Penalty pour l\'adversaire ! Ton tacle arrive trop tard.', 'card');
          opponentChance(m, rng, 0.78, 'Le penalty est transformé.');
        } else {
          m.ratingDelta -= 0.4;
          opponentChance(m, rng, 0.4, 'L\'attaquant s\'est joué de toi.');
        }
      } else {
        m.ratingDelta -= 0.3;
        opponentChance(m, rng, option.id === 'clear' ? 0.25 : 0.3, 'La frappe adverse fait mouche.');
      }
      break;
    case 'aerial':
      m.stats.defensive++;
      if (ok) {
        m.ratingDelta += 0.3;
        log(m, 'Tu repousses le ballon de la tête, impérial dans les airs.', 'info');
      } else if (option.id === 'hold' && rng.chance(0.45)) {
        m.ratingDelta -= 0.9;
        giveYellow(m, 'tirage de maillot');
        opponentChance(m, rng, 0.78, 'Penalty transformé.');
      } else {
        m.ratingDelta -= 0.35;
        opponentChance(m, rng, 0.45, 'Tête imparable de l\'attaquant adverse.');
      }
      break;
    case 'buildup':
      m.stats.passes++;
      if (ok) {
        m.stats.passesCompleted++;
        m.ratingDelta += option.id === 'short' ? 0.3 : option.id === 'long' ? 0.2 : 0;
        if (option.id !== 'safe') m.momentum = clamp(m.momentum + 6, -50, 50);
        log(m, option.id === 'safe' ? 'Ballon dégagé en touche, sans risque.' : 'Relance propre qui casse le pressing.', 'info');
      } else {
        m.ratingDelta -= option.id === 'short' ? 0.6 : 0.2;
        if (option.id === 'short') opponentChance(m, rng, 0.5, 'Ta relance est interceptée et punie.');
        else log(m, 'Relance imprécise, ballon rendu.', 'info');
      }
      break;
    case 'gk_one_on_one':
      if (ok) {
        m.stats.saves++;
        m.ratingDelta += 0.6;
        log(m, option.id === 'rush' ? 'Sortie héroïque dans les pieds de l\'attaquant !' : 'Parade réflexe décisive !', 'info');
      } else if (option.id === 'rush' && rng.chance(0.2)) {
        m.ratingDelta -= 0.8;
        giveYellow(m, 'sortie non maîtrisée');
        opponentChance(m, rng, 0.78, 'Penalty transformé.');
      } else {
        m.ratingDelta -= 0.4;
        opponentChance(m, rng, 0.7, 'L\'attaquant te bat d\'une frappe croisée.');
      }
      break;
    case 'gk_cross':
      if (ok) {
        if (option.id !== 'line') m.stats.saves++;
        m.ratingDelta += 0.3;
        log(m, 'Tu règnes sur ta surface.', 'info');
      } else {
        m.ratingDelta -= 0.35;
        opponentChance(m, rng, option.id === 'punch' ? 0.3 : 0.5, 'Le second ballon est repris victorieusement.');
      }
      break;
    case 'gk_long_shot':
      if (ok) {
        m.stats.saves++;
        m.ratingDelta += 0.5;
        log(m, 'Arrêt spectaculaire !', 'info');
        if (option.id === 'parry' && rng.chance(0.15)) opponentChance(m, rng, 0.4, 'Le rebond est repris.');
      } else {
        m.ratingDelta -= 0.3;
        opponentChance(m, rng, 0.55, 'Une frappe imparable.');
      }
      break;
    case 'penalty_kick': {
      m.penaltyUsed = true;
      const [zoneId, effectId] = option.id.split(':');
      const chip = effectId === 'chip';
      if (ok) {
        tallySetPiece(m, 'penalty', true);
        playerGoal(m, chip ? 'PANENKA ! Le stade explose !' : zoneId === 'top_right' ? 'Une frappe en pleine lucarne, imparable !' : 'Penalty transformé avec sang-froid !', 0.78, chip ? 1.4 : 1.1);
        m.relationDelta.fans += 2;
      } else {
        tallySetPiece(m, 'penalty', false);
        m.stats.shots++;
        m.stats.xg += 0.78;
        const overBar = zoneId === 'top_right' && rng.chance(0.5);
        if (!overBar) m.stats.shotsOnTarget++;
        m.ratingDelta -= chip ? 1.2 : 0.8;
        if (chip) m.relationDelta.fans -= 3;
        log(m, chip ? 'La Panenka est captée par le gardien… humiliation.' : overBar ? 'Le ballon passe au-dessus de la barre !' : 'Penalty arrêté !', 'chance_for');
      }
      break;
    }
    case 'free_kick': {
      m.freeKicks++;
      const zoneId = option.id.split(':')[0];
      if (ok) {
        tallySetPiece(m, 'freeKick', true);
        playerGoal(m, zoneId === 'under_wall' ? 'Le mur saute, le ballon file dessous et termine au fond !' : 'Coup franc direct magistral, le gardien n\'a rien pu faire !', 0.07, 1.3);
        m.relationDelta.fans += 2;
      } else {
        tallySetPiece(m, 'freeKick', false);
        m.stats.shots++;
        m.stats.xg += 0.07;
        const roll = rng.next();
        if (roll < 0.35) log(m, 'Ta frappe s\'écrase sur le mur.', 'chance_for');
        else if (roll < 0.7) {
          m.stats.shotsOnTarget++;
          log(m, 'Le gardien s\'envole et détourne ton coup franc.', 'chance_for');
        } else log(m, 'Le ballon passe juste au-dessus de la lucarne.', 'chance_for');
        m.ratingDelta -= 0.1;
      }
      break;
    }
    case 'corner_kick': {
      m.corners++;
      m.stats.passes++;
      const zoneId = option.id.split(':')[0];
      if (ok) {
        m.stats.passesCompleted++;
        m.ratingDelta += 0.15;
        if (rng.chance(0.38)) {
          tallySetPiece(m, 'corner', true);
          m.assists++;
          m.ratingDelta += 0.6;
          m.relationDelta.dressingRoom += 1;
          scoreFor(m, zoneId === 'short' ? 'Le corner joué à deux se termine par une frappe croisée imparable.' : 'Ton corner millimétré est repris de la tête au fond des filets !');
        } else {
          tallySetPiece(m, 'corner', false);
          log(m, 'Corner parfaitement tiré, la reprise frôle le poteau.', 'chance_for');
        }
      } else {
        tallySetPiece(m, 'corner', false);
        m.ratingDelta -= 0.1;
        if (zoneId === 'short') opponentChance(m, rng, 0.25, 'Le corner joué à deux est intercepté et l\'adversaire file au but.');
        else log(m, 'Corner trop long, la défense dégage.', 'info');
      }
      break;
    }
    case 'penalty_save':
      m.penaltyUsed = true;
      if (ok) {
        m.stats.saves++;
        m.ratingDelta += 1.1;
        m.relationDelta.fans += 2;
        log(m, 'PENALTY ARRÊTÉ ! Tu as deviné le bon côté !', 'info');
      } else {
        m.ratingDelta -= 0.2;
        scoreAgainst(m, 'Penalty transformé.');
      }
      break;
    case 'draw_penalty':
      if (option.id === 'go_down') {
        if (ok) {
          m.ratingDelta += 0.3;
          m.relationDelta.fans += 1;
          log(m, 'PENALTY ! L\'arbitre désigne le point blanc après le contact.', 'key');
          m.forcePenalty = true;
          m.keyMinutes.unshift(m.minute + 1);
        } else if (rng.chance(0.5)) {
          giveYellow(m, 'simulation');
        } else {
          m.ratingDelta -= 0.15;
          log(m, 'L\'arbitre te fait signe de te relever. Pas de penalty.', 'info');
        }
      } else if (option.id === 'shoot') {
        if (ok) shotOrGoal(m, rng, 'Frappe en déséquilibre… qui fait mouche !', 0.3, 1.0);
        else {
          m.stats.shots++;
          m.ratingDelta -= 0.1;
          log(m, 'Ta frappe est contrée par le défenseur.', 'chance_for');
        }
      } else {
        m.stats.passes++;
        if (ok) {
          m.stats.passesCompleted++;
          m.ratingDelta += 0.25;
          m.relationDelta.dressingRoom += 1;
          if (rng.chance(0.55)) {
            m.assists++;
            m.ratingDelta += 0.5;
            scoreFor(m, 'Ton centre en retrait est repris victorieusement.');
          } else log(m, 'Ton centre en retrait est repris… au-dessus.', 'chance_for');
        } else log(m, 'Ton centre en retrait est intercepté.', 'info');
      }
      break;
    case 'card_management':
      m.stats.defensive++;
      if (option.id === 'foul') {
        if (ok) {
          m.relationDelta.coach += 1;
          log(m, 'Faute intelligente : l\'arbitre se contente d\'un rappel à l\'ordre.', 'info');
        } else giveYellow(m, 'faute tactique');
      } else if (option.id === 'shoulder') {
        if (ok) {
          m.ratingDelta += 0.35;
          m.momentum = clamp(m.momentum + 5, -50, 50);
          log(m, 'Duel gagné proprement, le contre est stoppé.', 'info');
        } else {
          m.ratingDelta -= 0.2;
          opponentChance(m, rng, 0.45, 'Ton adversaire t\'a pris de vitesse.');
        }
      } else {
        m.relationDelta.coach -= 1;
        if (ok) log(m, 'Un coéquipier couvre : le danger est écarté.', 'info');
        else opponentChance(m, rng, 0.55, 'L\'attaquant file seul au but.');
      }
      break;
    case 'halftime':
      if (option.id === 'press') {
        m.momentum = clamp(m.momentum + (ok ? 14 : -6), -50, 50);
        m.myStrength += ok ? 1.5 : 0;
        m.oppStrength += 0.5;
        log(m, ok ? 'Le pressing haut étouffe l\'adversaire dès la reprise.' : 'Le pressing haut laisse des espaces dans ton dos.', 'info');
      } else if (option.id === 'compact') {
        m.oppStrength -= ok ? 2 : 0.5;
        m.momentum = clamp(m.momentum - 4, -50, 50);
        log(m, ok ? 'Le bloc compact verrouille les espaces.' : 'Le bloc recule trop, l\'adversaire s\'installe.', 'info');
      } else if (option.id === 'ball') {
        const next = Math.min(88, m.minute + rng.int(8, 30));
        if (ok && next < Math.min(m.exitMinute, 90)) {
          m.keyMinutes.push(next);
          m.keyMinutes.sort((x, y) => x - y);
        }
        m.energy = clamp(m.energy - 4, 0, 100);
        m.relationDelta.coach += ok ? 1 : 0;
        log(m, ok ? 'Le coach valide : l\'équipe jouera davantage pour toi.' : 'Le coach préfère garder son plan initial.', 'info');
      } else {
        m.energy = clamp(m.energy + 10, 0, 100);
        log(m, 'Tu récupères pendant la pause : énergie +10 %.', 'info');
      }
      break;
    case 'muscle_warning':
      m.warningShown = true;
      if (option.id === 'sub') {
        m.onPitch = false;
        m.exitMinute = m.minute;
        m.relationDelta.coach += 1;
        log(m, 'Tu sors par précaution. Le staff médical apprécie.', 'sub');
      } else if (ok) {
        m.relationDelta.dressingRoom += 1;
        log(m, 'Tu serres les dents et tu restes sur le terrain.', 'info');
      } else {
        m.forcedInjury = true;
        m.onPitch = false;
        m.exitMinute = m.minute;
        log(m, 'Ta cuisse lâche… tu sors sur blessure.', 'sub');
      }
      break;
  }
  if (moment.scene) {
    const outcome: ReplayOutcome =
      m.goalsFor > before.goalsFor ? 'goal_for' : m.goalsAgainst > before.goalsAgainst ? 'goal_against' : ok ? 'success' : 'fail';
    const effectId = moment.picker ? option.id.split(':')[1] : undefined;
    const effect = moment.picker ? getSetPieceDef(moment.picker.kind).effects.find((e) => e.id === effectId) : undefined;
    m.replaySeq++;
    m.replay = buildReplay(
      {
        id: m.replaySeq,
        scene: moment.scene,
        momentType: moment.type,
        optionId: option.id,
        outcome,
        onTarget: m.stats.shotsOnTarget > before.onTarget || m.stats.saves > before.saves,
        curve: effect?.curve ?? 0,
      },
      rng,
    );
    // Résumé : buts et gestes réussis (les échecs anodins ne sont pas conservés)
    if (m.replay.segments.length > 0 && (outcome !== 'fail' || m.goalsAgainst > before.goalsAgainst)) {
      m.highlights = [...(m.highlights ?? []), m.replay].slice(-MAX_HIGHLIGHTS);
    }
  }
  m.rngState = rng.state;
  return m;
}

// ---------------------------------------------------------------------------
// Minute par minute
// ---------------------------------------------------------------------------

const GROUP_PASS_RATE: Record<string, number> = { ATT: 0.32, MIL: 0.62, DEF: 0.5, GK: 0.25 };

function instructionFor(m: LiveMatch): { text: string; ctx: LiveMatch['instructionContext'] } {
  if (m.goalsFor > m.goalsAgainst) return { text: 'Préserve le score : reste discipliné et gère les temps faibles.', ctx: 'lead' };
  if (m.goalsFor < m.goalsAgainst) return { text: 'Va chercher l\'égalisation : prends tes responsabilités !', ctx: 'trail' };
  return { text: 'Fais la différence : on a besoin d\'un exploit.', ctx: 'draw' };
}

/** Avance d'une minute. Peut créer un moment clé (m.pending) ou terminer le match. */
export function tickMinute(career: Career, input: LiveMatch): LiveMatch {
  const m: LiveMatch = structuredClone(input);
  if (m.finished || m.pending) return m;
  const rng = new Rng(m.rngState);
  m.minute++;
  const group = getPositionInfo(career.player.position).group;

  // Entrée en jeu
  if (!m.onPitch && m.participation === 'sub' && m.minute === m.enterMinute && !m.red && !m.forcedInjury && m.exitMinute === 90) {
    m.onPitch = true;
    const ins = instructionFor(m);
    m.instruction = ins.text;
    m.instructionContext = ins.ctx;
    log(m, `🔁 Tu entres en jeu ! Consigne du coach : « ${ins.text} »`, 'sub');
  }
  // Sortie programmée
  if (m.onPitch && m.participation === 'start' && m.minute === m.exitMinute && m.exitMinute < 90) {
    m.onPitch = false;
    log(m, '🔁 Le coach te fait sortir sous les applaudissements.', 'sub');
  }
  if (m.minute === 46) {
    log(m, 'Mi-temps. Les équipes rentrent aux vestiaires.', 'whistle');
    if (m.onPitch && !m.halftimeDone) {
      m.halftimeDone = true;
      m.pending = buildMoment(career, m, 'halftime');
      m.rngState = rng.state;
      return m;
    }
  }

  // Fatigue du joueur
  if (m.onPitch) {
    const drain = 0.33 * (1.15 - career.player.attributes.stamina / 300) * traitMult(career, 'staminaDrainMult') * getWeather(m.conditions.weather).fatigueMult;
    m.energy = clamp(m.energy - drain, 0, 100);
    if (rng.chance(GROUP_PASS_RATE[group] ?? 0.4)) {
      m.stats.passes++;
      if (rng.chance(clamp(0.6 + (career.player.attributes.passing - m.oppStrength) / 200 + 0.2, 0.55, 0.95))) m.stats.passesCompleted++;
    }
    if ((group === 'DEF' || career.player.position === 'MDC') && rng.chance(0.04)) m.stats.defensive++;
  }

  // Possession & momentum
  const diff = m.myStrength - m.oppStrength;
  m.possession = clamp(m.possession + (50 + diff * 0.8 - m.possession) * 0.05 + rng.float(-1.5, 1.5), 25, 75);
  m.momentum = clamp(m.momentum * 0.94 + rng.float(-4, 4) + diff * 0.05, -50, 50);

  // Moment clé du joueur
  if (m.onPitch && m.keyMinutes.length > 0 && m.minute >= (m.keyMinutes[0] ?? 999)) {
    m.keyMinutes.shift();
    const type = pickMomentType(career, m, rng);
    if (type === 'penalty_kick' && !m.takers.penalty) {
      // Le tireur désigné n'est pas le joueur : un coéquipier s'en charge.
      m.penaltyUsed = true;
      log(m, `Penalty pour ${m.myName} ! ${m.otherTaker}, tireur désigné, prend le ballon…`, 'key');
      if (rng.chance(0.76)) scoreFor(m, `${m.otherTaker} transforme le penalty.`);
      else log(m, `${m.otherTaker} manque son penalty !`, 'chance_for');
      m.rngState = rng.state;
      return m;
    }
    const moment = buildMoment(career, m, type);
    moment.scene = buildScene(
      {
        position: career.player.position,
        momentType: type,
        optionIds: moment.options.map((o) => o.id),
        setPiece: moment.picker?.kind ?? null,
        strengthGap: m.myStrength - m.oppStrength,
      },
      rng,
    );
    m.pending = moment;
    m.rngState = rng.state;
    return m;
  }

  // Occasions collectives
  // Les moments clés du joueur « remplacent » une partie des occasions collectives de sa zone.
  const attacking = group === 'ATT' || career.player.position === 'MOC';
  const defending = group === 'DEF' || group === 'GK';
  const baseFor = m.onPitch ? (attacking ? 0.03 : 0.043) : 0.05;
  const baseAgainst = m.onPitch ? (group === 'GK' ? 0.028 : defending ? 0.034 : 0.045) : 0.05;
  const pFor = baseFor * Math.exp(diff / 22) * (1 + m.momentum / 120);
  const pAgainst = baseAgainst * Math.exp(-diff / 22) * (1 - m.momentum / 120);
  if (rng.chance(pFor)) {
    if (rng.chance(0.3)) {
      // Contribution éventuelle du joueur sur un but collectif
      if (m.onPitch && group !== 'GK' && rng.chance(group === 'DEF' ? 0.05 : 0.09)) {
        m.assists++;
        m.ratingDelta += 0.5;
        scoreFor(m, 'Tu es à l\'origine de l\'action avec une passe décisive.');
      } else scoreFor(m, 'Action collective bien menée.');
    } else log(m, `Occasion pour ${m.myName}, le gardien adverse veille.`, 'chance_for');
  }
  if (rng.chance(pAgainst)) {
    let conv = 0.3;
    if (m.onPitch && group === 'GK') {
      conv = clamp(0.3 - (AVG(career.player.attributes.finishing, career.player.attributes.defending) - m.oppStrength) / 300, 0.15, 0.45);
    }
    if (rng.chance(conv)) {
      if (m.onPitch && (group === 'GK' || group === 'DEF')) m.ratingDelta -= group === 'GK' ? 0.25 : 0.1;
      scoreAgainst(m, 'L\'adversaire trouve la faille.');
    } else {
      if (m.onPitch && group === 'GK') {
        m.stats.saves++;
        m.ratingDelta += 0.15;
        log(m, 'Arrêt solide de ta part.', 'chance_against');
      } else log(m, `${m.oppName} tente sa chance, sans succès.`, 'chance_against');
    }
  }
  if (rng.chance(0.012 * getWeather(m.conditions.weather).foulMult)) log(m, `🟨 Carton jaune pour un joueur de ${rng.chance(0.5) ? m.myName : m.oppName}.`, 'card');

  // Fin du match
  if (m.minute >= 90 + m.addedTime) {
    m.finished = true;
    if (m.knockout && m.goalsFor === m.goalsAgainst) {
      const won = rng.chance(clamp(0.5 + (m.myStrength - m.oppStrength) / 100, 0.25, 0.75));
      m.penalties = won ? 'won' : 'lost';
      log(m, won ? 'Séance de tirs au but… victoire !' : 'Séance de tirs au but… défaite cruelle.', 'whistle');
    }
    log(m, `Coup de sifflet final : ${m.myName} ${m.goalsFor}–${m.goalsAgainst} ${m.oppName}.`, 'whistle');
  }
  m.rngState = rng.state;
  return m;
}

/** Le joueur demande à sortir (fatigue) : le coach accepte, la relation dépend de l'état physique. */
export function requestSubstitution(input: LiveMatch): LiveMatch {
  const m: LiveMatch = structuredClone(input);
  if (!m.onPitch || m.finished || m.pending) return m;
  m.onPitch = false;
  m.exitMinute = m.minute;
  m.keyMinutes = [];
  if (m.energy < 30) {
    m.relationDelta.coach += 1;
    log(m, `🔁 À bout de forces (énergie ${Math.round(m.energy)} %), tu demandes le changement. Le staff approuve.`, 'sub');
  } else {
    m.relationDelta.coach -= 2;
    m.relationDelta.fans -= 1;
    log(m, `🔁 Tu demandes à sortir (énergie ${Math.round(m.energy)} %). Le coach ne cache pas sa surprise.`, 'sub');
  }
  return m;
}

/** Avance jusqu'au prochain moment clé ou la fin (vitesse « Instantané »). */
export function runUntilPause(career: Career, input: LiveMatch): LiveMatch {
  let m = input;
  let guard = 0;
  while (!m.finished && !m.pending && guard < 200) {
    m = tickMinute(career, m);
    guard++;
  }
  return m;
}

/** Résout automatiquement les moments restants (choix le plus probable) et termine le match. */
export function autoFinish(career: Career, input: LiveMatch): LiveMatch {
  let m = input;
  let guard = 0;
  while (!m.finished && guard < 300) {
    if (m.pending) {
      const rng = new Rng(m.rngState);
      const choice = rng.weighted(m.pending.options, m.pending.options.map((o) => o.prob));
      m = resolveMoment(career, { ...m, rngState: rng.state }, choice.id);
    } else m = tickMinute(career, m);
    guard++;
  }
  return m;
}

/** Minutes jouées par le joueur. */
export function minutesPlayed(m: LiveMatch): number {
  const end = Math.min(m.exitMinute, 90);
  return Math.max(0, end - m.enterMinute);
}

/** Convertit le match terminé en résultat (note, homme du match, statistiques). */
export function finalizeMatch(career: Career, m: LiveMatch): FixtureResult {
  const rng = new Rng(m.rngState);
  const group = getPositionInfo(career.player.position).group;
  const minutes = minutesPlayed(m);
  const won = m.goalsFor > m.goalsAgainst || m.penalties === 'won';
  const lost = m.goalsFor < m.goalsAgainst || m.penalties === 'lost';
  let rating = 6.2 + m.ratingDelta + (won ? 0.3 : lost ? -0.3 : 0);
  const cleanSheet = m.goalsAgainst === 0 && minutes >= 60;
  if ((group === 'DEF' || group === 'GK') && cleanSheet) rating += 0.5;
  if (m.instructionContext === 'lead' && won) rating += 0.2;
  if (m.instructionContext === 'trail' && !lost) rating += 0.3;
  rating += rng.normal(0, 0.2);
  if (minutes < 30) rating = 6.2 + (rating - 6.2) * 0.7;
  rating = Math.round(clamp(rating, 3, 10) * 10) / 10;
  const motm = !lost && (rating >= 8.8 || (rating >= 8 && (m.goals > 0 || cleanSheet || m.assists > 0)));
  return {
    goalsFor: m.goalsFor,
    goalsAgainst: m.goalsAgainst,
    penalties: m.penalties,
    played: minutes > 0,
    started: m.participation === 'start',
    minutes,
    goals: m.goals,
    assists: m.assists,
    rating: minutes > 0 ? rating : null,
    yellow: m.yellow && !m.red,
    red: m.red,
    motm,
    absence: null,
    forcedInjury: m.forcedInjury,
    stats: { ...m.stats, xg: Math.round(m.stats.xg * 100) / 100 },
    weather: m.conditions.weather,
    ...(Object.keys(m.setPieceTally).length > 0 ? { setPieces: m.setPieceTally } : {}),
  };
}
