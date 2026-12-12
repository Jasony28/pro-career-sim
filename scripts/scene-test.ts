// Vérifie la cohérence des scènes 2D (joueur au bon endroit, pression, cibles) : npx tsx scripts/scene-test.ts
import type { Position } from '../src/store/types';
import { buildScene, heroId, meters } from '../src/engine/pitch2d';
import { Rng } from '../src/engine/random';

const cases: Array<[Position, string, string[]]> = [
  ['BU', 'one_on_one', ['finesse', 'power', 'dribble', 'pass']],
  ['MOC', 'one_on_one', ['finesse', 'pass']],
  ['MOC', 'header', ['header', 'knockdown', 'volley']],
  ['BU', 'edge_of_box', ['curl', 'cut', 'layoff']],
  ['AG', 'wing_duel', ['dribble', 'cross', 'cutin']],
  ['MC', 'through_ball', ['laser', 'keep', 'shot25']],
  ['DC', 'duel', ['slide', 'contain', 'clear']],
  ['DD', 'buildup', ['short', 'long', 'safe']],
  ['G', 'gk_one_on_one', ['rush', 'stay']],
  ['BU', 'penalty_kick', ['low_left:placed', 'center:chip']],
  ['MOC', 'free_kick', ['wall_side:curl', 'under_wall:driven']],
  ['AD', 'corner_kick', ['near_post:inswing', 'short:whipped']],
];
let failed = 0;
for (const [pos, type, ids] of cases) {
  for (let seed = 1; seed <= 25; seed++) {
    const setPiece = type === 'penalty_kick' ? 'penalty' : type === 'free_kick' ? 'freeKick' : type === 'corner_kick' ? 'corner' : null;
    const scene = buildScene({ position: pos, momentType: type, optionIds: ids, setPiece, strengthGap: 0 }, new Rng(seed * 97));
    if (!scene) continue;
    const hero = scene.tokens.find((t) => t.hero);
    const problems: string[] = [];
    if (!hero || hero.id !== heroId(pos)) problems.push('joueur absent');
    if (scene.focus === 'attack' && hero && !['header'].includes(type) && meters(hero, scene.ball) > 3) problems.push(`ballon loin du joueur (${meters(hero, scene.ball).toFixed(1)} m)`);
    for (const id of ids) if (!scene.targets[id]) problems.push(`cible manquante ${id}`);
    if (scene.tokens.length !== 22) problems.push('22 joueurs attendus');
    if (problems.length > 0) {
      failed++;
      if (failed < 15) console.log(`✘ ${pos} ${type} graine ${seed} : ${problems.join(', ')}`);
    }
  }
  console.log(`✔ ${pos} ${type}`);
}
if (failed > 0) {
  console.log(`${failed} scène(s) incohérente(s)`);
  process.exit(1);
}
