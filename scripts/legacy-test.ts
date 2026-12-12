// Vie privée, crises, académie, records et défis : npx tsx scripts/legacy-test.ts [saisons]
import { createCareer } from '../src/engine/careerFactory';
import { advanceWeek } from '../src/engine/weekEngine';
import { resolveEvent } from '../src/engine/eventEngine';
import { foundAcademy, recordLines, upgradeAcademy } from '../src/engine/legacy';
import { applyScenario, scenarioClub } from '../src/engine/scenarios';
import { serializeCareer } from '../src/store/saveManager';
import { getClub } from '../src/data/clubs';
import { Rng } from '../src/engine/random';
import type { Career, CreationInput, ScenarioId } from '../src/store/types';

const seasons = Number(process.argv[2] ?? 20);
let failed = 0;
const check = (label: string, ok: boolean) => {
  console.log(`${ok ? '✔' : '✘'} ${label}`);
  if (!ok) failed++;
};
const seen: Record<string, number> = {};
function play(career: Career, years: number, rng: Rng, hook?: (c: Career) => void): Career {
  const end = career.clock.year + years;
  while (!career.retired && career.clock.year < end) {
    for (const ev of [...career.pendingEvents]) {
      seen[ev.eventId] = (seen[ev.eventId] ?? 0) + 1;
      const preferred = ['date', 'yes', 'propose', 'joy', 'therapy', 'appeal', 'settle', 'mental', 'cut', 'accept'];
      const opt = ev.options.find((o) => preferred.includes(o.id))?.id ?? ev.options[0]?.id ?? '';
      resolveEvent(career, ev.uid, opt, rng);
    }
    hook?.(career);
    career.plannedActions = [null, null, null];
    career = advanceWeek(career).career;
  }
  return career;
}

const base: CreationInput = { firstName: 'Héritage', lastName: 'Test', nationality: 'FRA', secondNationality: null, origin: 'academy', position: 'BU', preferredFoot: 'right', clubId: 'lyon', seed: 4321 };
{
  const rng = new Rng(7);
  let c = createCareer(base);
  c = play(c, seasons, rng, (k) => {
    if (!k.foundation && k.player.age >= 24 && k.finances.balance > 2_500_000) foundAcademy(k, rng);
    if (k.foundation && k.finances.balance > 20_000_000 && k.foundation.level < 3) upgradeAcademy(k);
  });
  const life = c.privateLife;
  console.log(`Vie privée : ${life.status}, ${life.partnerName ?? '—'}, harmonie ${Math.round(life.harmony)}, enfants ${life.children.map((x) => `${x.firstName} (${x.birthYear})`).join(', ') || '—'}, ruptures ${life.breakups}`);
  console.log('Crises :', c.crises.history.map((h) => `${h.season} ${h.id} → ${h.outcome}`).join(' | ') || '—', '| actives', c.crises.active.map((a) => a.id).join(','));
  const f = c.foundation;
  console.log(f ? `Académie ${f.city} niv. ${f.level} : ${f.graduates.length} jeunes, ${f.pros} pros, stars : ${f.graduates.filter((g) => g.star).map((g) => `${g.firstName} ${g.lastName}`).join(', ') || '—'}` : 'Pas d\'académie');
  console.log('Records battus :', c.records.broken.map((r) => `${r.label} (${r.value})`).join(' | ') || '—');
  console.log('Hommages :', c.tributes.map((t) => t.label).join(' | ') || '—');
  console.log('Événements vus :', JSON.stringify(seen));
  check('une relation a commencé', life.status !== 'single' || life.breakups > 0);
  check('lignes de records calculées', recordLines(c).length >= 6);
  check('académie fondée', !!c.foundation);
  check(`sauvegarde < 1 Mo (${(serializeCareer(c).length / 1024).toFixed(0)} Ko)`, serializeCareer(c).length < 1_000_000);
}

for (const id of ['redemption', 'impossible', 'survival'] as ScenarioId[]) {
  const rng = new Rng(11);
  const input = { ...base, scenario: id, seed: 900 + id.length };
  let c = createCareer({ ...input, clubId: scenarioClub(input) });
  applyScenario(c, id);
  const start = `${getClub(c.clubId).name} (${c.player.age} ans)`;
  c = play(c, id === 'impossible' ? 4 : 3, rng);
  console.log(`Défi ${id} : départ ${start} → ${c.scenario?.status} (club actuel ${getClub(c.clubId).name})`);
  check(`défi ${id} suivi`, !!c.scenario && c.scenario.id === id);
}
if (failed > 0) process.exit(1);
