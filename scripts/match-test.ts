// Statistiques du moteur de match interactif (choix automatiques) : npx tsx scripts/match-test.ts [poste] [niveau] [tireur]
// « tireur » : le joueur détient les trois rôles de tireur n°1 (penaltys, coups francs, corners).
import { createCareer } from '../src/engine/careerFactory';
import { autoFinish, createLiveMatch, finalizeMatch } from '../src/engine/matchEngine';
import { Rng } from '../src/engine/random';
import type { Position } from '../src/store/types';

const position = (process.argv[2] ?? 'BU') as Position;
const career = createCareer({ firstName: 'A', lastName: 'B', nationality: 'FRA', secondNationality: null, origin: 'academy', position, preferredFoot: 'right', clubId: 'lyon', seed: 7 });
const lvl = Number(process.argv[3] ?? 0);
if (process.argv[4] === 'tireur') career.setPieces.roles = { penalty: true, freeKick: true, corner: true };
if (lvl) for (const k of Object.keys(career.player.attributes) as Array<keyof typeof career.player.attributes>) career.player.attributes[k] = lvl;
const league = career.season.fixtures.filter((f) => f.kind === 'league');
let gf = 0, ga = 0, goals = 0, assists = 0, rating = 0, motm = 0, w = 0, spGoals = 0;
const weather: Record<string, number> = {};
const N = 400;
const rng = new Rng(99);
for (let i = 0; i < N; i++) {
  const f = league[i % league.length]!;
  const m = autoFinish(career, createLiveMatch(career, f, { kind: "start", minutes: 90 }, new Rng(rng.int(1, 2_000_000_000))));
  const r = finalizeMatch(career, m);
  gf += r.goalsFor; ga += r.goalsAgainst; goals += r.goals; assists += r.assists; rating += r.rating ?? 0; motm += r.motm ? 1 : 0;
  if (r.goalsFor > r.goalsAgainst) w++;
  spGoals += (r.setPieces?.penalty?.scored ?? 0) + (r.setPieces?.freeKick?.scored ?? 0);
  weather[m.conditions.weather] = (weather[m.conditions.weather] ?? 0) + 1;
  rng.next();
}
console.log(`${position} GEN joueur vs club : buts équipe ${(gf / N).toFixed(2)} encaissés ${(ga / N).toFixed(2)} | victoires ${Math.round((w / N) * 100)}% | buts joueur ${(goals / N).toFixed(2)} PD ${(assists / N).toFixed(2)} | note ${(rating / N).toFixed(2)} | HdM ${Math.round((motm / N) * 100)}% | buts CPA ${(spGoals / N).toFixed(2)}`);
console.log('Météo :', Object.entries(weather).map(([k, v]) => `${k} ${Math.round((v / N) * 100)}%`).join(', '));
