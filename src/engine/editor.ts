import type { ClubDef, Position, StarPlayer } from '../store/types';
import { CLUBS } from '../data/clubs';
import { NATIONS } from '../data/nations';
import { clamp } from './random';

// ============================================================================
// Éditeur intégré (v3) : packs JSON qui modifient les clubs (noms, couleurs,
// budgets, niveau) et ajoutent des joueurs personnalisés au monde simulé.
// ============================================================================

export const PACK_APP = 'pro-career-sim-pack';
export const PACK_VERSION = 1;

export interface ClubOverride {
  name?: string;
  shortName?: string;
  colors?: { primary: string; secondary: string };
  budget?: number;
  prestige?: number;
  avgGen?: number;
}

export interface CustomStar {
  firstName: string;
  lastName: string;
  nationality: string;
  position: Position;
  clubId: string;
  age: number;
  gen: number;
}

export interface EditorPack {
  app: typeof PACK_APP;
  version: number;
  name: string;
  clubs: Record<string, ClubOverride>;
  stars: CustomStar[];
}

const POSITIONS: Position[] = ['G', 'DG', 'DC', 'DD', 'MDC', 'MC', 'MOC', 'AG', 'AD', 'BU'];
const HEX = /^#[0-9a-fA-F]{6}$/;

/** Valeurs d'origine (avant tout pack), pour pouvoir revenir en arrière. */
const DEFAULTS = new Map<string, ClubDef>(CLUBS.map((c) => [c.id, structuredClone(c)]));
let activeStars: CustomStar[] = [];

export function emptyPack(name = 'Mon pack'): EditorPack {
  return { app: PACK_APP, version: PACK_VERSION, name, clubs: {}, stars: [] };
}

export function defaultClub(id: string): ClubDef | undefined {
  return DEFAULTS.get(id);
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Valide et normalise un pack (lève une erreur explicite en cas de problème). */
export function validatePack(raw: unknown): EditorPack {
  if (!isObj(raw)) throw new Error('Le pack doit être un objet JSON.');
  if (raw.app !== PACK_APP) throw new Error(`Champ "app" attendu : "${PACK_APP}".`);
  if (typeof raw.version !== 'number' || raw.version > PACK_VERSION) throw new Error('Version de pack non prise en charge.');
  const clubs: Record<string, ClubOverride> = {};
  if (raw.clubs !== undefined) {
    if (!isObj(raw.clubs)) throw new Error('"clubs" doit être un objet { idDuClub: modifications }.');
    for (const [id, o] of Object.entries(raw.clubs)) {
      if (!DEFAULTS.has(id)) throw new Error(`Club inconnu : "${id}".`);
      if (!isObj(o)) throw new Error(`Modifications invalides pour "${id}".`);
      const out: ClubOverride = {};
      if (o.name !== undefined) {
        if (typeof o.name !== 'string' || o.name.trim().length < 2 || o.name.length > 40) throw new Error(`Nom invalide pour "${id}" (2 à 40 caractères).`);
        out.name = o.name.trim();
      }
      if (o.shortName !== undefined) {
        if (typeof o.shortName !== 'string' || o.shortName.trim().length < 2 || o.shortName.length > 16) throw new Error(`Nom court invalide pour "${id}" (2 à 16 caractères).`);
        out.shortName = o.shortName.trim();
      }
      if (o.colors !== undefined) {
        if (!isObj(o.colors) || typeof o.colors.primary !== 'string' || typeof o.colors.secondary !== 'string' || !HEX.test(o.colors.primary) || !HEX.test(o.colors.secondary)) {
          throw new Error(`Couleurs invalides pour "${id}" (format #RRGGBB).`);
        }
        out.colors = { primary: o.colors.primary, secondary: o.colors.secondary };
      }
      if (o.budget !== undefined) {
        if (typeof o.budget !== 'number' || !Number.isFinite(o.budget)) throw new Error(`Budget invalide pour "${id}".`);
        out.budget = Math.round(clamp(o.budget, 100_000, 2_000_000_000));
      }
      if (o.prestige !== undefined) {
        if (typeof o.prestige !== 'number') throw new Error(`Prestige invalide pour "${id}".`);
        out.prestige = Math.round(clamp(o.prestige, 1, 100));
      }
      if (o.avgGen !== undefined) {
        if (typeof o.avgGen !== 'number') throw new Error(`GEN moyenne invalide pour "${id}".`);
        out.avgGen = Math.round(clamp(o.avgGen, 40, 92));
      }
      clubs[id] = out;
    }
  }
  const stars: CustomStar[] = [];
  if (raw.stars !== undefined) {
    if (!Array.isArray(raw.stars)) throw new Error('"stars" doit être une liste.');
    if (raw.stars.length > 60) throw new Error('60 joueurs personnalisés au maximum.');
    raw.stars.forEach((s, i) => {
      if (!isObj(s)) throw new Error(`Joueur n°${i + 1} invalide.`);
      const { firstName, lastName, nationality, position, clubId, age, gen } = s;
      if (typeof firstName !== 'string' || typeof lastName !== 'string' || !firstName.trim() || !lastName.trim()) throw new Error(`Joueur n°${i + 1} : prénom et nom requis.`);
      if (typeof nationality !== 'string' || !NATIONS.some((n) => n.code === nationality)) throw new Error(`Joueur n°${i + 1} : nationalité inconnue (code à 3 lettres, ex. FRA).`);
      if (typeof position !== 'string' || !POSITIONS.includes(position as Position)) throw new Error(`Joueur n°${i + 1} : poste invalide (${POSITIONS.join(', ')}).`);
      if (typeof clubId !== 'string' || !DEFAULTS.has(clubId)) throw new Error(`Joueur n°${i + 1} : club inconnu.`);
      if (typeof age !== 'number' || typeof gen !== 'number') throw new Error(`Joueur n°${i + 1} : âge et GEN numériques requis.`);
      stars.push({ firstName: firstName.trim(), lastName: lastName.trim(), nationality, position: position as Position, clubId, age: Math.round(clamp(age, 16, 38)), gen: Math.round(clamp(gen, 60, 97)) });
    });
  }
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 60) : 'Pack sans nom';
  return { app: PACK_APP, version: PACK_VERSION, name, clubs, stars };
}

/** Applique un pack aux données de jeu (ou restaure les valeurs d'origine si null). */
export function applyPack(pack: EditorPack | null): void {
  for (const club of CLUBS) {
    const base = DEFAULTS.get(club.id);
    if (base) Object.assign(club, structuredClone(base));
  }
  activeStars = [];
  if (!pack) return;
  for (const [id, o] of Object.entries(pack.clubs)) {
    const club = CLUBS.find((c) => c.id === id);
    if (!club) continue;
    if (o.name) club.name = o.name;
    if (o.shortName) club.shortName = o.shortName;
    if (o.colors) club.colors = { ...o.colors };
    if (o.budget !== undefined) club.budget = o.budget;
    if (o.prestige !== undefined) club.prestige = o.prestige;
    if (o.avgGen !== undefined) club.avgGen = o.avgGen;
  }
  activeStars = pack.stars.map((s) => ({ ...s }));
}

/** Joueurs personnalisés du pack actif, ajoutés aux stars des nouvelles carrières. */
export function customStars(): StarPlayer[] {
  return activeStars.map((s, i) => ({
    id: `custom-${i}-${s.lastName.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
    firstName: s.firstName,
    lastName: s.lastName,
    nationality: s.nationality,
    age: s.age,
    position: s.position,
    clubId: s.clubId,
    gen: s.gen,
    goals: 0,
    assists: 0,
    matches: 0,
    ratingSum: 0,
  }));
}

/** Modifie un champ de club dans un pack (retire l'entrée si elle revient à la valeur d'origine). */
export function setClubOverride(pack: EditorPack, clubId: string, patch: ClubOverride): EditorPack {
  const base = DEFAULTS.get(clubId);
  if (!base) return pack;
  const merged: ClubOverride = { ...pack.clubs[clubId], ...patch };
  const clean: ClubOverride = {};
  if (merged.name !== undefined && merged.name !== base.name) clean.name = merged.name;
  if (merged.shortName !== undefined && merged.shortName !== base.shortName) clean.shortName = merged.shortName;
  if (merged.colors && (merged.colors.primary !== base.colors.primary || merged.colors.secondary !== base.colors.secondary)) clean.colors = merged.colors;
  if (merged.budget !== undefined && merged.budget !== base.budget) clean.budget = merged.budget;
  if (merged.prestige !== undefined && merged.prestige !== base.prestige) clean.prestige = merged.prestige;
  if (merged.avgGen !== undefined && merged.avgGen !== base.avgGen) clean.avgGen = merged.avgGen;
  const clubs = { ...pack.clubs };
  if (Object.keys(clean).length === 0) delete clubs[clubId];
  else clubs[clubId] = clean;
  return { ...pack, clubs };
}
