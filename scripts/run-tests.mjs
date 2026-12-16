// Lance toute la suite de tests du moteur : npm test
// Chaque script s'arrête avec un code non nul en cas d'échec.
import { spawnSync } from 'node:child_process';

const TESTS = [
  ['features-test.ts'],
  ['migration-test.ts'],
  ['scene-test.ts'],
  ['editor-test.ts'],
  ['legacy-test.ts'],
  ['aftercareer-test.ts'],
  ['coach-stress-test.ts', '2'],
  ['match-test.ts', 'BU'],
  ['match-test.ts', 'DC'],
  ['dynasty-test.ts', '3'],
  ['life-test.ts', '10'],
  ['league-test.ts', '2'],
];

let failed = 0;
const start = Date.now();
for (const [file, ...args] of TESTS) {
  const t0 = Date.now();
  const res = spawnSync('npx', ['tsx', `scripts/${file}`, ...args], { stdio: 'pipe', encoding: 'utf8', shell: process.platform === 'win32' });
  const ok = res.status === 0;
  if (!ok) failed++;
  console.log(`${ok ? '✔' : '✘'} ${file} ${args.join(' ')} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  if (!ok) console.log((res.stdout ?? '') + (res.stderr ?? ''));
}
console.log(`\n${TESTS.length - failed}/${TESTS.length} suites réussies en ${((Date.now() - start) / 1000).toFixed(0)} s.`);
process.exit(failed > 0 ? 1 : 0);
