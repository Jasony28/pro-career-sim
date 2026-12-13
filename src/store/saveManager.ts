import type { Career, SaveFile, SlotSummary } from './types';
import { SAVE_VERSION } from './types';
import { findClub } from '../data/clubs';
import { MAX_TRANSACTIONS } from '../engine/finance';
import { computeGen } from '../engine/progression';
import { seasonLabel } from '../engine/time';
import { emptyCounters, emptyExtendedState } from '../engine/careerFactory';
import { generateSeason } from '../engine/calendar';
import { Rng } from '../engine/random';
import { generatePersonName } from '../engine/squad';
import { autoPlan } from '../engine/weekEngine';
import { createWorld, leagueClubIds } from '../engine/world';
import { getClub } from '../data/clubs';
import { getLeague } from '../data/leagues';
import { createSetPieceState } from '../engine/setPieces';
import { createNemesis } from '../engine/nemesis';
import { createDuo, pickCoachSystem } from '../engine/tactics';
import { emptyPrivateLife } from '../engine/privateLife';
import { emptyCrises } from '../engine/crises';
import { emptyRecords } from '../engine/legacy';
import { hashString } from '../engine/conditions';

export const SLOT_COUNT = 3;
export const SLOTS: number[] = Array.from({ length: SLOT_COUNT }, (_, i) => i + 1);

const KEY_PREFIX = 'pro-career-sim:slot:';
const LAST_SLOT_KEY = 'pro-career-sim:last-slot';
/** Nombre maximal de messages conservés (hygiène mémoire). */
export const MAX_INBOX = 60;

function slotKey(slot: number): string {
  return `${KEY_PREFIX}${slot}`;
}

function assertSlot(slot: number): void {
  if (!Number.isInteger(slot) || slot < 1 || slot > SLOT_COUNT) {
    throw new Error(`Emplacement de sauvegarde invalide : ${slot}`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Validation structurelle d'une carrière (protège contre les fichiers corrompus ou étrangers). */
export function isCareer(value: unknown): value is Career {
  if (!isRecord(value)) return false;
  const { player, contract, clock, finances, inbox, rivals, lifestyle, history, trophies, settings, seasonStats } = value;
  if (typeof value.id !== 'string' || !isNumber(value.seed) || !isNumber(value.rngState)) return false;
  if (typeof value.clubId !== 'string' || !findClub(value.clubId)) return false;
  if (!isRecord(player) || typeof player.firstName !== 'string' || typeof player.lastName !== 'string') return false;
  if (!isNumber(player.age) || typeof player.position !== 'string' || !isRecord(player.attributes)) return false;
  if (!isRecord(player.gauges) || !isRecord(player.relations) || !Array.isArray(player.traits)) return false;
  for (const v of Object.values(player.attributes)) if (!isNumber(v)) return false;
  if (!isRecord(contract) || typeof contract.clubId !== 'string' || !isNumber(contract.weeklyWage)) return false;
  if (!isRecord(clock) || !isNumber(clock.year) || !isNumber(clock.week)) return false;
  if (!isRecord(finances) || !isNumber(finances.balance) || !Array.isArray(finances.transactions)) return false;
  if (!Array.isArray(inbox) || !Array.isArray(rivals) || !Array.isArray(history) || !Array.isArray(trophies)) return false;
  if (!isRecord(lifestyle) || !isRecord(settings) || !isRecord(seasonStats)) return false;
  if (!isRecord(value.world) || !isRecord(value.season) || !Array.isArray(value.plannedActions) || !isRecord(value.counters)) return false;
  if (!isRecord(value.setPieces) || !isRecord(value.setPieces.roles) || !isRecord(value.setPieces.stats)) return false;
  if (typeof value.coachSystem !== 'string' || !isRecord(value.tacticalRoles) || !isRecord(value.duo)) return false;
  if (!isRecord(value.diplomas)) return false;
  if (!isRecord(value.privateLife) || !isRecord(value.crises) || !isRecord(value.records) || !Array.isArray(value.tributes)) return false;
  return true;
}

/** Réduit la taille de la sauvegarde (messages et transactions anciens). */
export function compactCareer(career: Career): Career {
  return {
    ...career,
    inbox: career.inbox.slice(0, MAX_INBOX),
    finances: { ...career.finances, transactions: career.finances.transactions.slice(0, MAX_TRANSACTIONS) },
  };
}

function toSaveFile(career: Career): SaveFile {
  return { app: 'pro-career-sim', version: SAVE_VERSION, savedAt: new Date().toISOString(), career: compactCareer(career) };
}

/** v1 → v2 : calendrier, monde simulé, actions planifiées, compteurs. */
function migrateV1(raw: Record<string, unknown>): Career {
  const career = raw as unknown as Career;
  const rng = new Rng(isNumber(raw.rngState) ? raw.rngState : 1);
  const club = getClub(career.clubId);
  career.player.isCaptain = false;
  career.player.suspension = 0;
  career.rivals = career.rivals.map((r) => ({ ...r, injuredWeeks: 0 }));
  career.world = createWorld(rng);
  career.season = generateSeason({
    clubId: career.clubId,
    leagueId: club.leagueId,
    leagueClubIds: leagueClubIds(career, club.leagueId),
    leagueSeed: career.world.leagueSeeds[club.leagueId] ?? 1,
    rng,
  });
  career.counters = emptyCounters();
  career.statusPressure = 0;
  career.lastCoachTalk = null;
  career.secondaryTarget = null;
  const country = getLeague(club.leagueId).countryCode;
  const coach = generatePersonName(country, rng);
  const president = generatePersonName(country, rng);
  career.clubStaff = { coach: `${coach.firstName} ${coach.lastName}`, president: `${president.firstName} ${president.lastName}` };
  career.plannedActions = autoPlan(career);
  career.rngState = rng.state;
  return career;
}

/** v2 → v3 : mercato, sélection, événements, sponsors, patrimoine, héritage. */
function migrateV2(career: Career): Career {
  const ext = emptyExtendedState();
  const merged = { ...ext, ...career } as Career;
  merged.season = { ...merged.season, europe: merged.season.europe ?? null, europeAlive: merged.season.europeAlive ?? false, tournament: merged.season.tournament ?? null };
  return merged;
}

/**
 * Format 3 → 4 (extension v3 « Dynastie ») : hiérarchie des tireurs.
 * Les conditions de match (météo, pelouse, hostilité) sont dérivées de la graine :
 * elles ne demandent aucun champ supplémentaire. Idempotent : complète aussi un état partiel.
 * Le RNG de la carrière n'est pas consommé (graine locale) pour ne pas altérer la suite de la partie.
 */
function migrateV3(career: Career): Career {
  const rng = new Rng(hashString(`${career.id}:set-pieces`));
  const fresh = createSetPieceState(career.clubId, rng);
  const current = (career as Partial<Career>).setPieces;
  if (!isRecord(current)) return { ...career, setPieces: fresh };
  return {
    ...career,
    setPieces: {
      roles: { ...fresh.roles, ...(isRecord(current.roles) ? current.roles : {}) },
      starName: typeof current.starName === 'string' && current.starName ? current.starName : fresh.starName,
      starRelation: isNumber(current.starRelation) ? current.starRelation : fresh.starRelation,
      lastTalk: isNumber(current.lastTalk) ? current.lastTalk : null,
      stats: { ...fresh.stats, ...(isRecord(current.stats) ? current.stats : {}) },
    },
  };
}

/**
 * Format 4 → 5 : rival de génération, mentorat, système du coach, rôles tactiques, duo.
 * Un rival est créé pour les carrières en cours (même âge, GEN proche) avec un historique vide.
 * Graine locale : le RNG de la carrière reste intact. Idempotent.
 */
function migrateV4(career: Career): Career {
  const rng = new Rng(hashString(`${career.id}:dynasty-12`));
  const c = career as Partial<Career>;
  return {
    ...career,
    nemesis: c.nemesis === undefined ? (career.retired ? null : createNemesis(career, rng)) : c.nemesis,
    mentee: c.mentee ?? null,
    coachSystem: typeof c.coachSystem === 'string' ? c.coachSystem : pickCoachSystem(career.clubId, rng),
    tacticalRoles: isRecord(c.tacticalRoles) ? c.tacticalRoles : {},
    duo: isRecord(c.duo) ? (c.duo as Career['duo']) : createDuo(career, rng),
  };
}

/** Format 5 → 6 : diplômes d'entraîneur et après-carrière jouable. Idempotent. */
function migrateV5(career: Career): Career {
  const c = career as Partial<Career>;
  const d = c.diplomas;
  return {
    ...career,
    diplomas: isRecord(d) && isNumber(d.level) && isNumber(d.progress) ? d : { level: 0, progress: 0 },
    afterCareer: isRecord(c.afterCareer) ? (c.afterCareer as Career['afterCareer']) : null,
  };
}

/** Format 6 → 7 : vie privée, crises, académie, records, hommages, défis. Idempotent. */
function migrateV6(career: Career): Career {
  const c = career as Partial<Career>;
  const records = isRecord(c.records) ? (c.records as Career['records']) : emptyRecords();
  return {
    ...career,
    privateLife: isRecord(c.privateLife) ? (c.privateLife as Career['privateLife']) : emptyPrivateLife(),
    crises: isRecord(c.crises) ? (c.crises as Career['crises']) : emptyCrises(),
    foundation: isRecord(c.foundation) ? (c.foundation as Career['foundation']) : null,
    records: { ...emptyRecords(), ...records },
    tributes: Array.isArray(c.tributes) ? c.tributes : [],
    scenario: isRecord(c.scenario) ? (c.scenario as Career['scenario']) : null,
  };
}

/**
 * Migration des anciennes versions de sauvegarde vers la version courante.
 * Chaque étape est cumulative : une sauvegarde v1 passe par toutes les étapes.
 */
export function migrateSaveData(file: SaveFile): SaveFile {
  if (file.version > SAVE_VERSION) {
    throw new Error("Cette sauvegarde provient d'une version plus récente du jeu. Mets l'application à jour.");
  }
  let career = file.career;
  if (file.version < 2 && isRecord(career)) career = migrateV1(career as unknown as Record<string, unknown>);
  if (file.version < 3 && isRecord(career)) career = migrateV2(career);
  if (file.version < 4 && isRecord(career)) career = migrateV3(career);
  if (file.version < 5 && isRecord(career)) career = migrateV4(career);
  if (file.version < 6 && isRecord(career)) career = migrateV5(career);
  if (file.version < 7 && isRecord(career)) career = migrateV6(career);
  return { ...file, career, version: SAVE_VERSION };
}

/** Analyse un texte JSON (fichier importé ou localStorage) et renvoie la carrière validée. */
export function parseSave(text: string): { career: Career; savedAt: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Le fichier n'est pas un JSON valide.");
  }
  if (!isRecord(data) || data.app !== 'pro-career-sim' || !isNumber(data.version)) {
    throw new Error("Ce fichier n'est pas une sauvegarde Destin de Légende.");
  }
  if (!isRecord(data.career) || !isRecord(data.career.player)) {
    throw new Error('La sauvegarde est corrompue ou incomplète.');
  }
  const file = migrateSaveData(data as unknown as SaveFile);
  if (!isCareer(file.career)) {
    throw new Error('La sauvegarde est corrompue ou incomplète.');
  }
  return { career: file.career, savedAt: typeof file.savedAt === 'string' ? file.savedAt : new Date().toISOString() };
}

export function serializeCareer(career: Career): string {
  return JSON.stringify(toSaveFile(career));
}

export function writeSlot(slot: number, career: Career): string {
  assertSlot(slot);
  const json = serializeCareer(career);
  try {
    localStorage.setItem(slotKey(slot), json);
    localStorage.setItem(LAST_SLOT_KEY, String(slot));
  } catch (err) {
    if (err instanceof DOMException && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED')) {
      throw new Error("Espace de stockage plein : supprime une ancienne carrière ou exporte-la avant d'en créer une nouvelle.");
    }
    throw new Error("Impossible d'écrire la sauvegarde (stockage local indisponible).");
  }
  return new Date().toISOString();
}

export function readSlot(slot: number): { career: Career; savedAt: string } | null {
  assertSlot(slot);
  const raw = localStorage.getItem(slotKey(slot));
  if (!raw) return null;
  return parseSave(raw);
}

export function deleteSlot(slot: number): void {
  assertSlot(slot);
  localStorage.removeItem(slotKey(slot));
  if (localStorage.getItem(LAST_SLOT_KEY) === String(slot)) localStorage.removeItem(LAST_SLOT_KEY);
}

// ---------------------------------------------------------------------------
// Accès brut (synchronisation cloud) : le texte JSON est échangé tel quel.
// ---------------------------------------------------------------------------

/** Texte JSON brut d'un emplacement (null s'il est vide). */
export function readRawSlot(slot: number): string | null {
  assertSlot(slot);
  return localStorage.getItem(slotKey(slot));
}

/** Date de sauvegarde (ISO) d'un emplacement, null s'il est vide ou illisible. */
export function slotSavedAt(slot: number): string | null {
  const raw = readRawSlot(slot);
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as { savedAt?: unknown };
    return typeof data.savedAt === 'string' ? data.savedAt : null;
  } catch {
    return null;
  }
}

/** Écrit un emplacement depuis une sauvegarde reçue du cloud (validée avant écriture). */
export function writeRawSlot(slot: number, raw: string): void {
  assertSlot(slot);
  parseSave(raw);
  localStorage.setItem(slotKey(slot), raw);
}

/** Efface un emplacement sans toucher au cloud (suppression reçue d'un autre appareil). */
export function clearSlotLocally(slot: number): void {
  assertSlot(slot);
  localStorage.removeItem(slotKey(slot));
}

export function lastUsedSlot(): number | null {
  const raw = localStorage.getItem(LAST_SLOT_KEY);
  const n = raw ? Number(raw) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= SLOT_COUNT ? n : null;
}

export function summarizeSlot(slot: number): SlotSummary {
  assertSlot(slot);
  const raw = localStorage.getItem(slotKey(slot));
  if (!raw) return { slot, empty: true };
  try {
    const { career, savedAt } = parseSave(raw);
    return {
      slot,
      empty: false,
      playerName: `${career.player.firstName} ${career.player.lastName}`,
      age: career.player.age,
      position: career.player.position,
      gen: computeGen(career.player.attributes, career.player.position),
      clubId: career.clubId,
      seasonLabel: seasonLabel(career.clock.year),
      week: career.clock.week,
      savedAt,
      sizeKb: Math.round((raw.length * 2) / 102.4) / 10,
    };
  } catch {
    return { slot, empty: false, corrupted: true, sizeKb: Math.round((raw.length * 2) / 102.4) / 10 };
  }
}

export function listSlots(): SlotSummary[] {
  return SLOTS.map(summarizeSlot);
}

/** Télécharge la carrière au format .json. */
export function downloadCareer(career: Career): void {
  const json = JSON.stringify(toSaveFile(career), null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const safeName = `${career.player.firstName}-${career.player.lastName}`
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9-]/g, '')
    .toLowerCase();
  const a = document.createElement('a');
  a.href = url;
  a.download = `pro-career-sim_${safeName}_${career.clock.year}-s${career.clock.week}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
