import type { Position, SetPieceKind } from '../store/types';
import { getSetPieceDef } from '../data/setPieces';
import { clamp, Rng } from './random';

// ============================================================================
// Terrain tactique 2D (v3) : génération des scènes des moments clés et des
// animations de l'action décisive. Données pures, rendues par un Canvas.
// Repère : x = longueur (0 = ton but, 1 = but adverse), y = largeur (0 = haut).
// Ton équipe attaque toujours vers la droite.
// ============================================================================

export interface Pt {
  x: number;
  y: number;
}

export type Team = 'me' | 'opp';

export interface PitchToken {
  id: string;
  team: Team;
  x: number;
  y: number;
  label: string;
  hero: boolean;
  keeper: boolean;
}

export interface ShotZone {
  x: number;
  y: number;
  /** Rayon en mètres. */
  r: number;
  /** Probabilité de but estimée (xG) depuis cette zone. */
  quality: number;
}

export interface PassLane {
  toId: string;
  /** Risque d'interception (0–1). */
  risk: number;
}

export type SceneFocus = 'attack' | 'defense' | 'keeper' | 'setpiece';

export interface PitchScene {
  focus: SceneFocus;
  tokens: PitchToken[];
  ball: Pt;
  /** Porteur du ballon au moment de la décision. */
  carrierId: string | null;
  shotZones: ShotZone[];
  passLanes: PassLane[];
  /** Niveau de pression défensive autour du joueur (0–100). */
  pressure: number;
  pressers: string[];
  /** Joueurs adverses formant le mur (coup franc). */
  wall: string[];
  /** Point visé par chaque option (aperçu au survol). */
  targets: Record<string, Pt>;
  setPiece: SetPieceKind | null;
  /** xG estimé depuis la position du joueur (scènes offensives). */
  heroXg: number;
}

export interface ReplaySegment {
  ball: Pt;
  /** Courbure de la trajectoire (−1 à 1). */
  curve: number;
  /** Hauteur maximale du ballon (0 = au sol, 1 = très haut). */
  lift: number;
  /** Durée en millisecondes. */
  duration: number;
  /** Positions cibles des pions à la fin du segment. */
  moves: Record<string, Pt>;
}

export type ReplayOutcome = 'goal_for' | 'goal_against' | 'success' | 'fail';

export interface PitchReplay {
  id: number;
  scene: PitchScene;
  segments: ReplaySegment[];
  outcome: ReplayOutcome;
}

/** Instantané « ambiant » pendant le jeu courant (hors moment clé). */
export interface AmbientFrame {
  tokens: PitchToken[];
  ball: Pt;
  carrierId: string;
}

// ---------------------------------------------------------------------------
// Géométrie
// ---------------------------------------------------------------------------

const LENGTH = 105;
const WIDTH = 68;
const GOAL_FOR: Pt = { x: 1, y: 0.5 };
const GOAL_AGAINST: Pt = { x: 0, y: 0.5 };

/** Distance en mètres entre deux points normalisés. */
export function meters(a: Pt, b: Pt): number {
  return Math.hypot((a.x - b.x) * LENGTH, (a.y - b.y) * WIDTH);
}

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const ax = a.x * LENGTH;
  const ay = a.y * WIDTH;
  const bx = b.x * LENGTH;
  const by = b.y * WIDTH;
  const px = p.x * LENGTH;
  const py = p.y * WIDTH;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** xG simplifié selon la distance et l'angle face au but adverse. */
export function expectedGoal(p: Pt): number {
  const d = meters(p, GOAL_FOR);
  const lateral = Math.abs(p.y - 0.5) * WIDTH;
  const depth = Math.max(0.5, (1 - p.x) * LENGTH);
  const angle = Math.atan2(lateral, depth);
  return clamp(1.15 * Math.exp(-d / 7.2) * (0.35 + 0.65 * Math.cos(angle)), 0.01, 0.85);
}

// ---------------------------------------------------------------------------
// Formations
// ---------------------------------------------------------------------------

interface Slot {
  key: string;
  label: string;
  /** Profondeur depuis son propre but (0–1). */
  depth: number;
  /** Position latérale pour ton équipe (0 = haut = flanc gauche en attaquant vers la droite). */
  lateral: number;
}

const SLOTS: Slot[] = [
  { key: 'G', label: 'G', depth: 0, lateral: 0.5 },
  { key: 'DG', label: 'DG', depth: 0.2, lateral: 0.14 },
  { key: 'DC1', label: 'DC', depth: 0.16, lateral: 0.38 },
  { key: 'DC2', label: 'DC', depth: 0.16, lateral: 0.62 },
  { key: 'DD', label: 'DD', depth: 0.2, lateral: 0.86 },
  { key: 'MDC', label: 'MDC', depth: 0.33, lateral: 0.5 },
  { key: 'MC', label: 'MC', depth: 0.43, lateral: 0.32 },
  { key: 'MOC', label: 'MOC', depth: 0.5, lateral: 0.64 },
  { key: 'AG', label: 'AG', depth: 0.62, lateral: 0.15 },
  { key: 'BU', label: 'BU', depth: 0.68, lateral: 0.5 },
  { key: 'AD', label: 'AD', depth: 0.62, lateral: 0.85 },
];

const HERO_SLOT: Record<Position, string> = {
  BU: 'BU',
  AG: 'AG',
  AD: 'AD',
  MOC: 'MOC',
  MC: 'MC',
  MDC: 'MDC',
  DG: 'DG',
  DC: 'DC1',
  DD: 'DD',
  G: 'G',
};

export function heroId(position: Position): string {
  return `m-${HERO_SLOT[position]}`;
}

/** Abscisse d'un poste selon l'engagement de l'équipe (push : 0 = bloc bas, 1 = tout à l'attaque). */
function slotX(depth: number, push: number): number {
  if (depth === 0) return 0.035 + 0.05 * push;
  return 0.05 + depth * (0.6 + 0.45 * push) + 0.12 * push;
}

/** Les deux équipes en place, selon l'engagement de chacune. */
export function formation(pushMe: number, pushOpp: number, heroKey: string | null): PitchToken[] {
  const tokens: PitchToken[] = [];
  for (const s of SLOTS) {
    tokens.push({ id: `m-${s.key}`, team: 'me', x: slotX(s.depth, pushMe), y: s.lateral, label: s.label, hero: `m-${s.key}` === heroKey, keeper: s.depth === 0 });
  }
  for (const s of SLOTS) {
    tokens.push({ id: `o-${s.key}`, team: 'opp', x: 1 - slotX(s.depth, pushOpp), y: 1 - s.lateral, label: '', hero: false, keeper: s.depth === 0 });
  }
  return tokens;
}

function find(tokens: PitchToken[], id: string): PitchToken | undefined {
  return tokens.find((t) => t.id === id);
}

function place(tokens: PitchToken[], id: string, p: Pt): void {
  const t = find(tokens, id);
  if (t) {
    t.x = clamp(p.x, 0.005, 0.995);
    t.y = clamp(p.y, 0.01, 0.99);
  }
}

function jitter(tokens: PitchToken[], rng: Rng, amount: number, exclude: string[]): void {
  for (const t of tokens) {
    if (t.keeper || exclude.includes(t.id)) continue;
    t.x = clamp(t.x + rng.float(-amount, amount), 0.02, 0.98);
    t.y = clamp(t.y + rng.float(-amount, amount) * 1.4, 0.03, 0.97);
  }
}

function nearest(tokens: PitchToken[], from: Pt, team: Team, count: number, exclude: string[] = []): PitchToken[] {
  return tokens
    .filter((t) => t.team === team && !t.keeper && !exclude.includes(t.id))
    .sort((a, b) => meters(a, from) - meters(b, from))
    .slice(0, count);
}

/** Rapproche n adversaires du point donné (pression). */
function applyPressure(tokens: PitchToken[], at: Pt, count: number, rng: Rng, exclude: string[] = []): string[] {
  const chosen = nearest(tokens, at, 'opp', count, exclude);
  chosen.forEach((t, i) => {
    const angle = rng.float(0, Math.PI * 2) + i * 2.1;
    const dist = rng.float(2.2, 4.5);
    t.x = clamp(at.x + (Math.cos(angle) * dist) / LENGTH, 0.02, 0.98);
    t.y = clamp(at.y + (Math.sin(angle) * dist) / WIDTH, 0.03, 0.97);
  });
  return chosen.map((t) => t.id);
}

function pressureLevel(tokens: PitchToken[], at: Pt, team: Team): number {
  const close = tokens.filter((t) => t.team === team && !t.keeper && meters(t, at) < 7);
  const score = close.reduce((s, t) => s + clamp((7 - meters(t, at)) / 7, 0, 1) * 45, 0);
  return Math.round(clamp(score, 0, 100));
}

function laneRisk(tokens: PitchToken[], from: Pt, to: Pt): number {
  const opp = tokens.filter((t) => t.team === 'opp' && !t.keeper);
  const minDist = opp.reduce((m, t) => Math.min(m, distToSegment(t, from, to)), 99);
  return clamp(1 - minDist / 6, 0, 1);
}

function passLanes(tokens: PitchToken[], carrier: PitchToken): PassLane[] {
  return tokens
    .filter((t) => t.team === 'me' && t.id !== carrier.id && !t.keeper && t.x >= carrier.x - 0.12)
    .map((t) => ({ t, score: t.x - meters(t, carrier) / 200 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ t }) => ({ toId: t.id, risk: Math.round(laneRisk(tokens, carrier, t) * 100) / 100 }));
}

const SHOT_SPOTS: Pt[] = [
  { x: 0.965, y: 0.5 },
  { x: 0.895, y: 0.5 },
  { x: 0.9, y: 0.32 },
  { x: 0.9, y: 0.68 },
  { x: 0.8, y: 0.5 },
  { x: 0.82, y: 0.28 },
  { x: 0.82, y: 0.72 },
];

function shotZones(): ShotZone[] {
  return SHOT_SPOTS.map((p) => ({ x: p.x, y: p.y, r: p.x > 0.95 ? 3 : 4.5, quality: Math.round(expectedGoal(p) * 100) / 100 }));
}

// ---------------------------------------------------------------------------
// Classification des options (cible et type d'animation)
// ---------------------------------------------------------------------------

export type ActionClass = 'shot' | 'pass' | 'dribble' | 'defend' | 'keeper' | 'corner' | 'none';

const SHOT_IDS = ['finesse', 'power', 'curl', 'cut', 'volley', 'cutin', 'shot25', 'shot'];
const PASS_IDS = ['pass', 'layoff', 'knockdown', 'cross', 'laser', 'keep', 'switch', 'short', 'long', 'clear', 'safe'];
const DRIBBLE_IDS = ['dribble', 'carry'];

export function actionClass(momentType: string, optionId: string): ActionClass {
  if (momentType === 'muscle_warning' || momentType === 'halftime') return 'none';
  if (momentType === 'corner_kick') return 'corner';
  if (momentType === 'draw_penalty') return optionId === 'shoot' ? 'shot' : optionId === 'cutback' ? 'pass' : 'dribble';
  if (momentType === 'card_management') return 'defend';
  if (momentType === 'penalty_kick' || momentType === 'free_kick') return 'shot';
  if (momentType.startsWith('gk_') || momentType === 'penalty_save') return 'keeper';
  if (['counter_stop', 'duel', 'aerial'].includes(momentType)) return optionId === 'clear' ? 'pass' : 'defend';
  if (momentType === 'header' && optionId === 'header') return 'shot';
  if (SHOT_IDS.includes(optionId)) return 'shot';
  if (PASS_IDS.includes(optionId)) return 'pass';
  if (DRIBBLE_IDS.includes(optionId)) return 'dribble';
  return 'pass';
}

function goalPoint(rng: Rng): Pt {
  return { x: 1, y: 0.5 + rng.float(-0.04, 0.04) };
}

function bestMate(scene: PitchScene, prefer: 'safe' | 'forward' | 'box' | 'far'): PitchToken | undefined {
  const mates = scene.passLanes.map((l) => ({ lane: l, t: find(scene.tokens, l.toId) })).filter((m): m is { lane: PassLane; t: PitchToken } => !!m.t);
  if (mates.length === 0) return undefined;
  const carrier = scene.carrierId ? find(scene.tokens, scene.carrierId) : undefined;
  switch (prefer) {
    case 'safe':
      return [...mates].sort((a, b) => a.lane.risk - b.lane.risk)[0]?.t;
    case 'forward':
      return [...mates].sort((a, b) => b.t.x - a.t.x)[0]?.t;
    case 'box':
      return [...mates].sort((a, b) => meters(a.t, GOAL_FOR) - meters(b.t, GOAL_FOR))[0]?.t;
    case 'far':
      return [...mates].sort((a, b) => Math.abs(b.t.y - (carrier?.y ?? 0.5)) - Math.abs(a.t.y - (carrier?.y ?? 0.5)))[0]?.t;
  }
}

function passPreference(optionId: string): 'safe' | 'forward' | 'box' | 'far' {
  if (['laser', 'long'].includes(optionId)) return 'forward';
  if (['pass', 'cross', 'knockdown', 'layoff'].includes(optionId)) return 'box';
  if (optionId === 'switch') return 'far';
  return 'safe';
}

function optionTarget(scene: PitchScene, momentType: string, optionId: string, rng: Rng): Pt {
  const hero = scene.tokens.find((t) => t.hero);
  const heroPt: Pt = hero ? { x: hero.x, y: hero.y } : scene.ball;
  if (scene.setPiece) {
    const def = getSetPieceDef(scene.setPiece);
    const zoneId = optionId.split(':')[0] ?? '';
    const zone = def.zones.find((z) => z.id === zoneId);
    if (zone) {
      if (scene.setPiece === 'corner' && scene.ball.y > 0.5) return { x: zone.target.x, y: 1 - zone.target.y };
      return zone.target;
    }
  }
  const cls = actionClass(momentType, optionId);
  switch (cls) {
    case 'shot':
      return goalPoint(rng);
    case 'pass': {
      if (optionId === 'safe') return { x: heroPt.x + 0.05, y: heroPt.y < 0.5 ? 0 : 1 };
      if (optionId === 'clear') return { x: 0.55, y: heroPt.y };
      const mate = bestMate(scene, passPreference(optionId));
      return mate ? { x: mate.x, y: mate.y } : { x: heroPt.x + 0.12, y: heroPt.y };
    }
    case 'dribble':
      return { x: clamp(heroPt.x + 0.1, 0, 0.97), y: clamp(heroPt.y + (heroPt.y < 0.5 ? 0.06 : -0.06), 0.05, 0.95) };
    case 'defend':
    case 'keeper': {
      const carrier = scene.carrierId ? find(scene.tokens, scene.carrierId) : undefined;
      return carrier ? { x: carrier.x, y: carrier.y } : scene.ball;
    }
    case 'corner':
    case 'none':
      return scene.ball;
  }
}

// ---------------------------------------------------------------------------
// Scènes des moments clés
// ---------------------------------------------------------------------------

export interface SceneInput {
  position: Position;
  momentType: string;
  optionIds: string[];
  setPiece: SetPieceKind | null;
  /** Rapport de forces (−20 à +20) : influe sur la pression adverse. */
  strengthGap: number;
}

function heroSide(position: Position, rng: Rng): number {
  if (position === 'AG' || position === 'DG') return 0.12;
  if (position === 'AD' || position === 'DD') return 0.88;
  return rng.chance(0.5) ? 0.2 : 0.8;
}

/** Construit la scène tactique d'un moment clé (null si aucune action de jeu). */
export function buildScene(input: SceneInput, rng: Rng): PitchScene | null {
  const { position, momentType } = input;
  if (momentType === 'muscle_warning' || momentType === 'halftime') return null;
  const hid = heroId(position);
  const pressN = clamp(Math.round(1.5 - input.strengthGap / 10 + rng.float(-0.6, 0.9)), 0, 3);
  let tokens: PitchToken[];
  let ball: Pt;
  let carrierId: string | null = hid;
  let pressers: string[] = [];
  let wall: string[] = [];
  let focus: SceneFocus = 'attack';
  const mid = 0.5 + rng.float(-0.08, 0.08);

  switch (momentType) {
    case 'draw_penalty':
    case 'one_on_one': {
      tokens = formation(0.95, 0.15, hid);
      ball = { x: rng.float(0.82, 0.87), y: mid };
      place(tokens, hid, ball);
      place(tokens, 'o-G', { x: 0.965, y: 0.5 });
      place(tokens, 'o-DC1', { x: ball.x - 0.04, y: ball.y - 0.06 });
      place(tokens, 'o-DC2', { x: ball.x - 0.06, y: ball.y + 0.07 });
      const mate = hid === 'm-BU' ? 'm-MOC' : 'm-BU';
      place(tokens, mate, { x: ball.x - 0.01, y: ball.y > 0.5 ? ball.y - 0.2 : ball.y + 0.2 });
      pressers = ['o-DC1'];
      break;
    }
    case 'edge_of_box': {
      tokens = formation(0.9, 0.1, hid);
      ball = { x: rng.float(0.76, 0.8), y: mid };
      place(tokens, hid, ball);
      if (hid !== 'm-DD') place(tokens, 'm-DD', { x: 0.84, y: 0.85 });
      pressers = applyPressure(tokens, ball, Math.max(1, pressN), rng);
      break;
    }
    case 'header': {
      tokens = formation(0.95, 0.1, hid);
      const side = rng.chance(0.5) ? 0.08 : 0.92;
      const crosserKey = side < 0.5 ? 'm-AG' : 'm-AD';
      const crosser = crosserKey === hid ? 'm-DG' : crosserKey;
      ball = { x: 0.86, y: side };
      place(tokens, crosser, ball);
      if (hid !== 'm-MOC') place(tokens, 'm-MOC', { x: 0.85, y: 0.6 });
      place(tokens, hid, { x: 0.9, y: mid });
      pressers = applyPressure(tokens, { x: 0.9, y: mid }, 2, rng);
      carrierId = crosser;
      break;
    }
    case 'wing_duel': {
      tokens = formation(0.8, 0.25, hid);
      const y = heroSide(position, rng);
      ball = { x: rng.float(0.66, 0.74), y };
      place(tokens, hid, ball);
      const defender = y < 0.5 ? 'o-DD' : 'o-DG';
      place(tokens, defender, { x: ball.x + 0.04, y: y + (y < 0.5 ? 0.03 : -0.03) });
      pressers = [defender];
      break;
    }
    case 'through_ball': {
      tokens = formation(0.75, 0.45, hid);
      ball = { x: rng.float(0.52, 0.58), y: mid };
      place(tokens, hid, ball);
      const runner = hid === 'm-BU' ? 'm-AG' : 'm-BU';
      place(tokens, runner, { x: 0.71, y: 0.45 });
      pressers = applyPressure(tokens, ball, pressN, rng, ['o-DC1', 'o-DC2']);
      break;
    }
    case 'long_shot': {
      tokens = formation(0.8, 0.2, hid);
      ball = { x: rng.float(0.68, 0.72), y: mid };
      place(tokens, hid, ball);
      pressers = [];
      break;
    }
    case 'card_management':
    case 'counter_stop': {
      focus = 'defense';
      tokens = formation(0.85, 0.7, hid);
      ball = { x: rng.float(0.5, 0.56), y: mid };
      place(tokens, 'o-BU', ball);
      place(tokens, 'o-AG', { x: ball.x - 0.03, y: 0.78 });
      place(tokens, 'o-AD', { x: ball.x - 0.02, y: 0.22 });
      place(tokens, hid, { x: ball.x - 0.06, y: ball.y + 0.02 });
      carrierId = 'o-BU';
      pressers = ['o-BU', 'o-AG', 'o-AD'];
      break;
    }
    case 'duel': {
      focus = 'defense';
      tokens = formation(0.15, 0.9, hid);
      const y = position === 'DD' ? 0.72 : position === 'DG' ? 0.28 : rng.float(0.3, 0.7);
      ball = { x: 0.17, y };
      place(tokens, 'o-AG', ball);
      place(tokens, hid, { x: 0.13, y: y + (y < 0.5 ? 0.04 : -0.04) });
      carrierId = 'o-AG';
      pressers = ['o-AG', 'o-BU'];
      place(tokens, 'o-BU', { x: 0.1, y: 0.5 });
      break;
    }
    case 'aerial': {
      focus = 'defense';
      tokens = formation(0.1, 0.9, hid);
      const corner = rng.chance(0.5) ? 0.005 : 0.995;
      ball = { x: 0.005, y: corner };
      place(tokens, 'o-AD', ball);
      place(tokens, hid, { x: 0.07, y: 0.48 });
      place(tokens, 'o-BU', { x: 0.075, y: 0.52 });
      place(tokens, 'o-DC1', { x: 0.09, y: 0.42 });
      place(tokens, 'o-DC2', { x: 0.085, y: 0.6 });
      carrierId = 'o-AD';
      pressers = ['o-BU'];
      break;
    }
    case 'buildup': {
      tokens = formation(0.2, 0.9, hid);
      const y = position === 'DD' ? 0.85 : position === 'DG' ? 0.15 : rng.float(0.4, 0.6);
      ball = { x: 0.14, y };
      place(tokens, hid, ball);
      pressers = applyPressure(tokens, ball, Math.max(2, pressN), rng);
      break;
    }
    case 'gk_one_on_one': {
      focus = 'keeper';
      tokens = formation(0.75, 0.9, hid);
      ball = { x: rng.float(0.12, 0.16), y: mid };
      place(tokens, 'o-BU', ball);
      place(tokens, 'm-DC1', { x: ball.x + 0.05, y: ball.y - 0.05 });
      place(tokens, hid, { x: 0.03, y: 0.5 });
      carrierId = 'o-BU';
      pressers = ['o-BU'];
      break;
    }
    case 'gk_cross': {
      focus = 'keeper';
      tokens = formation(0.1, 0.9, hid);
      const y = rng.chance(0.5) ? 0.08 : 0.92;
      ball = { x: 0.16, y };
      place(tokens, y < 0.5 ? 'o-AD' : 'o-AG', ball);
      carrierId = y < 0.5 ? 'o-AD' : 'o-AG';
      place(tokens, 'o-BU', { x: 0.06, y: 0.47 });
      place(tokens, hid, { x: 0.025, y: 0.5 });
      pressers = ['o-BU'];
      break;
    }
    case 'gk_long_shot': {
      focus = 'keeper';
      tokens = formation(0.3, 0.8, hid);
      ball = { x: rng.float(0.23, 0.27), y: mid };
      place(tokens, 'o-MOC', ball);
      carrierId = 'o-MOC';
      place(tokens, hid, { x: 0.025, y: 0.5 });
      pressers = ['o-MOC'];
      break;
    }
    case 'penalty_kick': {
      focus = 'setpiece';
      tokens = formation(0.9, 0.1, hid);
      ball = { x: 0.895, y: 0.5 };
      place(tokens, hid, { x: 0.87, y: 0.5 });
      place(tokens, 'o-G', { x: 0.995, y: 0.5 });
      tokens.filter((t) => !t.hero && !t.keeper).forEach((t, i) => place(tokens, t.id, { x: 0.8 + (i % 2) * 0.01, y: 0.1 + (i / 20) * 0.8 }));
      break;
    }
    case 'penalty_save': {
      focus = 'keeper';
      tokens = formation(0.1, 0.9, hid);
      ball = { x: 0.105, y: 0.5 };
      place(tokens, 'o-BU', { x: 0.13, y: 0.5 });
      place(tokens, hid, { x: 0.005, y: 0.5 });
      tokens.filter((t) => !t.keeper && t.id !== 'o-BU').forEach((t, i) => place(tokens, t.id, { x: 0.2 - (i % 2) * 0.01, y: 0.1 + (i / 20) * 0.8 }));
      carrierId = 'o-BU';
      break;
    }
    case 'free_kick': {
      focus = 'setpiece';
      tokens = formation(0.9, 0.1, hid);
      ball = { x: rng.float(0.74, 0.8), y: rng.float(0.36, 0.64) };
      place(tokens, hid, { x: ball.x - 0.015, y: ball.y - 0.015 });
      place(tokens, 'o-G', { x: 0.99, y: 0.5 + (ball.y - 0.5) * 0.1 });
      // Mur à 9,15 m dans l'axe ballon → but.
      const dx = (GOAL_FOR.x - ball.x) * LENGTH;
      const dy = (GOAL_FOR.y - ball.y) * WIDTH;
      const norm = Math.hypot(dx, dy) || 1;
      const ux = dx / norm;
      const uy = dy / norm;
      const cx = ball.x * LENGTH + ux * 9.15;
      const cy = ball.y * WIDTH + uy * 9.15;
      wall = ['o-DC1', 'o-DC2', 'o-MDC', 'o-MC'];
      wall.forEach((id, i) => {
        const off = (i - 1.5) * 0.75;
        place(tokens, id, { x: (cx - uy * off) / LENGTH, y: (cy + ux * off) / WIDTH });
      });
      carrierId = hid;
      break;
    }
    case 'corner_kick': {
      focus = 'setpiece';
      tokens = formation(0.95, 0.1, hid);
      const top = rng.chance(0.5);
      ball = { x: 0.995, y: top ? 0.008 : 0.992 };
      place(tokens, hid, { x: 0.99, y: top ? 0.02 : 0.98 });
      const box = (y: number): number => (top ? y : 1 - y);
      const attackers: Array<[string, Pt]> = [
        ['m-BU', { x: 0.93, y: box(0.45) }],
        ['m-DC1', { x: 0.9, y: box(0.52) }],
        ['m-DC2', { x: 0.945, y: box(0.6) }],
        ['m-MDC', { x: 0.875, y: box(0.4) }],
      ];
      for (const [id, p] of attackers) {
        if (id === hid) continue;
        place(tokens, id, p);
        const marker = nearest(tokens, p, 'opp', 1)[0];
        if (marker) place(tokens, marker.id, { x: p.x + 0.008, y: p.y + 0.02 });
      }
      place(tokens, 'o-G', { x: 0.99, y: 0.5 });
      if (hid !== 'm-AG' && hid !== 'm-AD') place(tokens, top ? 'm-AG' : 'm-AD', { x: 0.94, y: box(0.12) });
      break;
    }
    default: {
      tokens = formation(0.6, 0.4, hid);
      const hero = find(tokens, hid);
      ball = hero ? { x: hero.x, y: hero.y } : { x: 0.5, y: 0.5 };
    }
  }

  jitter(tokens, rng, 0.012, [hid, ...pressers, ...wall, ...(carrierId ? [carrierId] : [])]);
  const hero = find(tokens, hid);
  const heroPt: Pt = hero ? { x: hero.x, y: hero.y } : ball;
  const carrier = carrierId ? find(tokens, carrierId) : undefined;
  const attackScene = focus === 'attack' || focus === 'setpiece';
  const scene: PitchScene = {
    focus,
    tokens,
    ball,
    carrierId,
    shotZones: attackScene && momentType !== 'buildup' ? shotZones() : [],
    passLanes: carrier && carrier.team === 'me' && momentType !== 'penalty_kick' ? passLanes(tokens, carrier) : [],
    pressure: focus === 'attack' || momentType === 'buildup' ? pressureLevel(tokens, heroPt, 'opp') : pressureLevel(tokens, GOAL_AGAINST, 'opp') + (focus === 'keeper' ? 25 : 0),
    pressers,
    wall,
    targets: {},
    setPiece: input.setPiece,
    heroXg: attackScene ? Math.round(expectedGoal(heroPt) * 100) / 100 : 0,
  };
  scene.pressure = clamp(scene.pressure, 0, 100);
  for (const id of input.optionIds) scene.targets[id] = optionTarget(scene, momentType, id, rng);
  return scene;
}

// ---------------------------------------------------------------------------
// Animation de l'action décisive
// ---------------------------------------------------------------------------

function seg(ball: Pt, duration: number, moves: Record<string, Pt> = {}, curve = 0, lift = 0): ReplaySegment {
  return { ball: { x: ball.x, y: ball.y }, duration, moves, curve, lift };
}

function towards(from: Pt, to: Pt, t: number): Pt {
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
}

export interface ReplayInput {
  id: number;
  scene: PitchScene;
  momentType: string;
  optionId: string;
  outcome: ReplayOutcome;
  /** Le tir a-t-il été cadré (arrêt du gardien plutôt que tir non cadré) ? */
  onTarget: boolean;
  /** Courbure liée à l'effet choisi (coups de pied arrêtés). */
  curve: number;
}

/** Construit l'animation de l'action après la décision du joueur. */
export function buildReplay(input: ReplayInput, rng: Rng): PitchReplay {
  const { scene, outcome, optionId, momentType } = input;
  const cls = actionClass(momentType, optionId);
  const hero = scene.tokens.find((t) => t.hero);
  const heroPt: Pt = hero ? { x: hero.x, y: hero.y } : scene.ball;
  const target = scene.targets[optionId] ?? goalPoint(rng);
  const oppKeeper = find(scene.tokens, 'o-G');
  const myKeeper = find(scene.tokens, 'm-G');
  const segments: ReplaySegment[] = [];
  const heroIdValue = hero?.id ?? '';

  const shotTo = (aim: Pt, curve: number, lift: number): void => {
    const keeperId = oppKeeper?.id ?? 'o-G';
    if (outcome === 'goal_for') {
      const net: Pt = { x: 1.01, y: clamp(aim.y, 0.455, 0.545) };
      const dive: Pt = { x: 0.985, y: aim.y > 0.5 ? 0.46 : 0.54 };
      segments.push(seg(net, 750, { [keeperId]: dive }, curve, lift));
      segments.push(seg({ x: 1.02, y: net.y }, 500, { [heroIdValue]: towards(heroPt, { x: heroPt.x - 0.06, y: heroPt.y + 0.08 }, 1) }));
    } else if (input.onTarget) {
      const save: Pt = { x: 0.985, y: clamp(aim.y, 0.46, 0.54) };
      segments.push(seg(save, 700, { [keeperId]: save }, curve, lift));
      segments.push(seg({ x: 0.93, y: save.y < 0.5 ? 0.2 : 0.8 }, 500, {}, 0, 0.3));
    } else {
      const wide: Pt = { x: 1.03, y: clamp(aim.y + (aim.y >= 0.5 ? 0.09 : -0.09), 0.3, 0.7) };
      segments.push(seg(wide, 750, {}, curve, lift + 0.3));
    }
  };

  switch (cls) {
    case 'shot': {
      const lift = momentType === 'free_kick' ? 0.55 : momentType === 'header' ? 0.2 : optionId.includes('chip') ? 0.7 : 0.1;
      if (optionId === 'cut') segments.push(seg({ x: heroPt.x + 0.03, y: heroPt.y + 0.04 }, 400, { [heroIdValue]: { x: heroPt.x + 0.03, y: heroPt.y + 0.04 } }));
      if (momentType === 'header') {
        segments.push(seg(heroPt, 650, {}, 0.2, 0.7));
      }
      if (momentType === 'penalty_kick' || momentType === 'free_kick') segments.push(seg(scene.ball, 300, { [heroIdValue]: { x: scene.ball.x - 0.005, y: scene.ball.y } }));
      shotTo(target, input.curve, lift);
      break;
    }
    case 'pass': {
      if (momentType === 'header') segments.push(seg(heroPt, 650, {}, 0.2, 0.7));
      const ok = outcome !== 'fail';
      const interceptor = scene.pressers[0] ? find(scene.tokens, scene.pressers[0]) : nearest(scene.tokens, target, 'opp', 1)[0];
      const destination: Pt = ok || !interceptor ? target : towards(heroPt, target, 0.45);
      const moves: Record<string, Pt> = {};
      if (!ok && interceptor) moves[interceptor.id] = destination;
      const lift = ['cross', 'long', 'switch', 'clear', 'safe'].includes(optionId) ? 0.5 : 0.05;
      segments.push(seg(destination, 650, moves, 0, lift));
      if (outcome === 'goal_for') segments.push(seg({ x: 1.01, y: 0.5 + rng.float(-0.04, 0.04) }, 650, { [oppKeeper?.id ?? 'o-G']: { x: 0.985, y: rng.chance(0.5) ? 0.46 : 0.54 } }, 0, 0.15));
      else if (outcome === 'goal_against') segments.push(seg({ x: -0.01, y: 0.5 }, 1100, { [myKeeper?.id ?? 'm-G']: { x: 0.015, y: 0.44 } }, 0, 0.1));
      break;
    }
    case 'dribble': {
      const ok = outcome !== 'fail';
      const presser = scene.pressers[0];
      const moves: Record<string, Pt> = { [heroIdValue]: ok ? target : towards(heroPt, target, 0.4) };
      if (presser) moves[presser] = ok ? towards(heroPt, target, 0.3) : towards(heroPt, target, 0.42);
      segments.push(seg(ok ? target : towards(heroPt, target, 0.42), 750, moves));
      if (outcome === 'goal_for') shotTo(goalPoint(rng), 0.1, 0.1);
      break;
    }
    case 'defend': {
      const carrier = scene.carrierId ? find(scene.tokens, scene.carrierId) : undefined;
      const cPt: Pt = carrier ? { x: carrier.x, y: carrier.y } : scene.ball;
      if (outcome === 'success') {
        const meet = towards(cPt, GOAL_AGAINST, 0.15);
        segments.push(seg(meet, 600, { [heroIdValue]: meet, ...(carrier ? { [carrier.id]: towards(cPt, GOAL_AGAINST, 0.13) } : {}) }));
        segments.push(seg({ x: clamp(meet.x + 0.3, 0, 0.7), y: clamp(meet.y + rng.float(-0.25, 0.25), 0.1, 0.9) }, 650, {}, 0, 0.5));
      } else {
        const past = { x: Math.max(0.07, cPt.x - 0.12), y: 0.5 + (cPt.y - 0.5) * 0.4 };
        segments.push(seg(past, 750, { ...(carrier ? { [carrier.id]: past } : {}), [heroIdValue]: towards(heroPt, past, 0.4) }));
        if (outcome === 'goal_against') segments.push(seg({ x: -0.01, y: 0.5 + rng.float(-0.04, 0.04) }, 550, { [myKeeper?.id ?? 'm-G']: { x: 0.015, y: rng.chance(0.5) ? 0.45 : 0.55 } }, 0, 0.1));
        else segments.push(seg({ x: 0.015, y: 0.5 }, 550, { [myKeeper?.id ?? 'm-G']: { x: 0.015, y: 0.5 } }));
      }
      break;
    }
    case 'keeper': {
      const aim: Pt = { x: 0, y: momentType === 'penalty_save' ? 0.5 + rng.float(-0.045, 0.045) : 0.5 + rng.float(-0.04, 0.04) };
      if (momentType === 'gk_cross') segments.push(seg({ x: 0.06, y: 0.48 }, 700, { [heroIdValue]: outcome === 'fail' || outcome === 'goal_against' ? { x: 0.03, y: 0.5 } : { x: 0.055, y: 0.48 } }, 0.3, 0.7));
      if (outcome === 'goal_against') {
        const wrong: Pt = { x: 0.012, y: aim.y > 0.5 ? 0.45 : 0.55 };
        segments.push(seg({ x: -0.01, y: aim.y }, 650, { [heroIdValue]: wrong }, 0, 0.15));
      } else if (outcome === 'success') {
        const save: Pt = { x: 0.012, y: aim.y };
        segments.push(seg(save, 600, { [heroIdValue]: save }, 0, 0.15));
        segments.push(seg({ x: 0.08, y: aim.y < 0.5 ? 0.25 : 0.75 }, 450, {}, 0, 0.4));
      } else {
        segments.push(seg({ x: 0.06, y: 0.5 }, 650, { [heroIdValue]: { x: 0.03, y: 0.52 } }, 0, 0.2));
      }
      break;
    }
    case 'corner': {
      const zoneTarget = target;
      segments.push(seg(zoneTarget, 900, { [heroIdValue]: { x: 0.97, y: scene.ball.y < 0.5 ? 0.04 : 0.96 } }, input.curve, 0.75));
      if (outcome === 'goal_for') segments.push(seg({ x: 1.01, y: 0.5 + rng.float(-0.04, 0.04) }, 500, { [oppKeeper?.id ?? 'o-G']: { x: 0.985, y: 0.45 } }, 0, 0.2));
      else if (outcome === 'success') segments.push(seg({ x: 1.03, y: 0.62 }, 500, {}, 0, 0.4));
      else segments.push(seg({ x: 0.7, y: 0.5 }, 700, {}, 0, 0.6));
      break;
    }
    case 'none':
      break;
  }
  return { id: input.id, scene, segments, outcome };
}

// ---------------------------------------------------------------------------
// Jeu courant (hors moments clés)
// ---------------------------------------------------------------------------

/**
 * Positions « ambiantes » du jeu pour une minute donnée : le bloc avance avec le momentum,
 * le ballon circule dans l'équipe qui a la possession. Déterministe (minute + graine).
 */
export function ambientFrame(params: { minute: number; possession: number; momentum: number; position: Position; onPitch: boolean; seed: number; step: number }): AmbientFrame {
  const rng = new Rng((params.seed ^ (params.minute * 7919 + params.step * 104729)) >>> 0);
  const mine = rng.chance(params.possession / 100);
  const lean = params.momentum / 120;
  const pushMe = clamp((mine ? 0.65 : 0.3) + lean, 0.05, 0.95);
  const pushOpp = clamp((mine ? 0.3 : 0.65) - lean, 0.05, 0.95);
  const hid = params.onPitch ? heroId(params.position) : null;
  const tokens = formation(pushMe, pushOpp, hid);
  jitter(tokens, rng, 0.03, []);
  const team = tokens.filter((t) => t.team === (mine ? 'me' : 'opp') && !t.keeper);
  const carrier = team[rng.int(0, team.length - 1)] ?? tokens[0];
  const ball: Pt = carrier ? { x: carrier.x + (mine ? 0.008 : -0.008), y: carrier.y } : { x: 0.5, y: 0.5 };
  // Le porteur est pressé par l'adversaire le plus proche.
  if (carrier) {
    const presser = nearest(tokens, carrier, carrier.team === 'me' ? 'opp' : 'me', 1)[0];
    if (presser) {
      presser.x = carrier.x + (carrier.team === 'me' ? 0.03 : -0.03);
      presser.y = carrier.y + rng.float(-0.03, 0.03);
    }
  }
  return { tokens, ball, carrierId: carrier?.id ?? 'm-MC' };
}
