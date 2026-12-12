// Génère une sauvegarde avancée pour tester l'interface : npx tsx scripts/make-test-save.ts [saisons] [sortie.json]
import { writeFileSync } from 'node:fs';
import { createCareer } from '../src/engine/careerFactory';
import { advanceWeek } from '../src/engine/weekEngine';
import { resolveEvent } from '../src/engine/eventEngine';
import { serializeCareer } from '../src/store/saveManager';
import { Rng } from '../src/engine/random';

const seasons = Number(process.argv[2] ?? 15);
const out = process.argv[3] ?? 'test-save.json';
let career = createCareer({
  firstName: 'Lucas',
  lastName: 'Testeur',
  nationality: 'FRA',
  secondNationality: 'SEN',
  origin: 'academy',
  position: 'BU',
  preferredFoot: 'right',
  clubId: 'lyon',
  seed: 777,
});
const rng = new Rng(99);
const target = career.clock.year + seasons;
let guard = 0;
while (!(career.clock.year === target && career.clock.week >= 3) && !career.retired && guard++ < 47 * (seasons + 1)) {
  const tired = career.player.gauges.energy < 45 || career.player.injury !== null;
  career.plannedActions = tired
    ? [{ id: 'rest_physio', param: null }, { id: 'train_mental', param: null }, null]
    : [{ id: 'train_position', param: null }, { id: 'train_technique', param: null }, { id: 'rest_physio', param: null }];
  career = advanceWeek(career).career;
  while (career.pendingEvents.length > 0) {
    const ev = career.pendingEvents[0]!;
    resolveEvent(career, ev.uid, ev.eventId === 'dual_nationality' ? ev.options[0]!.id : rng.pick(ev.options).id, rng);
  }
}
writeFileSync(out, serializeCareer(career));
console.log('âge', career.player.age, 'S', career.clock.week, 'offres', career.offers.length, 'events', career.pendingEvents.length, 'trophées', career.trophies.length);
