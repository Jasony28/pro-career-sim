// Vérifie la migration des sauvegardes (format 3 → courant) : npx tsx scripts/migration-test.ts
import { createCareer } from '../src/engine/careerFactory';
import { advanceWeek } from '../src/engine/weekEngine';
import { parseSave, serializeCareer } from '../src/store/saveManager';
import { SAVE_VERSION } from '../src/store/types';

let career = createCareer({ firstName: 'Ancien', lastName: 'Format', nationality: 'FRA', secondNationality: null, origin: 'academy', position: 'MOC', preferredFoot: 'right', clubId: 'lyon', seed: 4242 });
for (let i = 0; i < 12; i++) career = advanceWeek(career).career;

// Fabrique une sauvegarde au format précédent (sans les champs v3).
const file = JSON.parse(serializeCareer(career)) as { version: number; career: Record<string, unknown> };
file.version = 3;
delete file.career.setPieces;
for (const k of ['nemesis', 'mentee', 'coachSystem', 'tacticalRoles', 'duo', 'diplomas', 'afterCareer', 'privateLife', 'crises', 'foundation', 'records', 'tributes', 'scenario']) delete file.career[k];
for (const f of (file.career.season as { fixtures: Array<{ result: Record<string, unknown> | null }> }).fixtures) {
  if (f.result) {
    delete f.result.weather;
    delete f.result.setPieces;
  }
}

const { career: migrated } = parseSave(JSON.stringify(file));
const checks: Array<[string, boolean]> = [
  ['version courante', JSON.parse(serializeCareer(migrated)).version === SAVE_VERSION],
  ['hiérarchie des tireurs créée', !!migrated.setPieces && typeof migrated.setPieces.starName === 'string' && migrated.setPieces.starName.length > 0],
  ['aucun rôle de tireur par défaut', !migrated.setPieces.roles.penalty && !migrated.setPieces.roles.freeKick && !migrated.setPieces.roles.corner],
  ['rival de génération créé', !!migrated.nemesis && migrated.nemesis.age === migrated.player.age && migrated.nemesis.clubId !== migrated.clubId],
  ['système du coach et duo créés', typeof migrated.coachSystem === 'string' && migrated.duo.clubId === migrated.clubId],
  ['diplômes et après-carrière initialisés', migrated.diplomas.level === 0 && migrated.afterCareer === null],
  ['vie privée, crises et records initialisés', migrated.privateLife.status === 'single' && migrated.crises.active.length === 0 && Array.isArray(migrated.records.broken) && migrated.scenario === null],
  ['RNG de carrière intact', migrated.rngState === career.rngState],
  ['semaine conservée', migrated.clock.week === career.clock.week],
  ['migration idempotente', parseSave(serializeCareer(migrated)).career.setPieces.starName === migrated.setPieces.starName],
];
let next = migrated;
for (let i = 0; i < 10; i++) next = advanceWeek(next).career;
checks.push(['la partie continue après migration', next.clock.week === migrated.clock.week + 10]);

let failed = 0;
for (const [label, ok] of checks) {
  console.log(`${ok ? '✔' : '✘'} ${label}`);
  if (!ok) failed++;
}
if (failed > 0) process.exit(1);
