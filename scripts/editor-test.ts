// Packs de l'éditeur : npx tsx scripts/editor-test.ts
import { applyPack, emptyPack, setClubOverride, validatePack } from '../src/engine/editor';
import { createCareer } from '../src/engine/careerFactory';
import { getClub } from '../src/data/clubs';

let failed = 0;
const check = (label: string, ok: boolean) => {
  console.log(`${ok ? '✔' : '✘'} ${label}`);
  if (!ok) failed++;
};
const original = getClub('lyon').name;
let pack = setClubOverride(emptyPack('Test'), 'lyon', { name: 'Lyon Dynastie', colors: { primary: '#123456', secondary: '#abcdef' }, avgGen: 80 });
pack = { ...pack, stars: [{ firstName: 'Ada', lastName: 'Lovelace', nationality: 'ENG', position: 'MOC', clubId: 'lyon', age: 24, gen: 90 }] };
const round = validatePack(JSON.parse(JSON.stringify(pack)));
check('aller-retour JSON validé', round.clubs.lyon?.name === 'Lyon Dynastie' && round.stars.length === 1);
applyPack(round);
check('club renommé et recoloré', getClub('lyon').name === 'Lyon Dynastie' && getClub('lyon').colors.primary === '#123456' && getClub('lyon').avgGen === 80);
const c = createCareer({ firstName: 'A', lastName: 'B', nationality: 'FRA', secondNationality: null, origin: 'academy', position: 'BU', preferredFoot: 'right', clubId: 'psg', seed: 3 });
check('joueur personnalisé dans le monde simulé', c.world.stars.some((s) => s.lastName === 'Lovelace' && s.gen === 90));
applyPack(null);
check('restauration des données d\'origine', getClub('lyon').name === original);
const bad: Array<[string, unknown]> = [
  ['app manquant', { version: 1, clubs: {} }],
  ['club inconnu', { app: 'pro-career-sim-pack', version: 1, clubs: { nope: { name: 'X' } } }],
  ['couleur invalide', { app: 'pro-career-sim-pack', version: 1, clubs: { lyon: { colors: { primary: 'red', secondary: '#000000' } } } }],
  ['poste invalide', { app: 'pro-career-sim-pack', version: 1, stars: [{ firstName: 'a', lastName: 'b', nationality: 'FRA', position: 'XX', clubId: 'lyon', age: 20, gen: 80 }] }],
];
for (const [label, raw] of bad) {
  let threw = false;
  try {
    validatePack(raw);
  } catch {
    threw = true;
  }
  check(`rejet : ${label}`, threw);
}
check('retour à la valeur d\'origine = pas de modification', Object.keys(setClubOverride(pack, 'lyon', { name: original, colors: getClub('lyon').colors, avgGen: getClub('lyon').avgGen }).clubs).length === 0);
if (failed > 0) process.exit(1);
