// Vie hors terrain : simule une longue carrière en utilisant agenda, achats et événements, et vérifie les invariants.
// Usage : npx tsx scripts/life-test.ts [saisons=14]
import { createCareer } from '../src/engine/careerFactory';
import { advanceWeek, autoPlan } from '../src/engine/weekEngine';
import { resolveEvent } from '../src/engine/eventEngine';
import { serializeCareer, parseSave } from '../src/store/saveManager';
import { Rng } from '../src/engine/random';
import { bookVacation, buyCar, donate, giveGift, giveInterview, lifeOf, psySession, setFocus, startBusiness, defaultLife, heirFromFamily, ensureLife } from '../src/engine/life';
import { BUSINESSES, CARS, CAUSES, LIFE_FOCUS, VACATIONS } from '../src/data/life';
import type { LifeFocus } from '../src/store/types';

const seasons = Number(process.argv[2] ?? 14);
let failures = 0;
function check(label: string, ok: boolean, detail = ''): void {
  if (!ok) failures++;
  console.log(`${ok ? '✔' : '✘'} ${label}${detail ? ` — ${detail}` : ''}`);
}

// Ancienne sauvegarde : pas de champ life → état par défaut déterministe
let career = createCareer({ firstName: 'Vie', lastName: 'Privée', nationality: 'FRA', secondNationality: null, origin: 'academy', position: 'AG', preferredFoot: 'right', clubId: 'lyon', seed: 4242 });
delete career.life;
const a = defaultLife(career);
const b = defaultLife(career);
check('Famille par défaut déterministe', JSON.stringify(a) === JSON.stringify(b), `${a.relatives.length} proches, ${a.friends.length} amis`);
check('Lecture sans effet de bord', lifeOf(career) !== undefined && career.life === undefined);

const rng = new Rng(77);
const seen = new Map<string, number>();
const startYear = career.clock.year;
let maxBalanceDrop = 0;
while (!career.retired && career.clock.year < startYear + seasons) {
  // Le joueur fait vivre sa vie : agenda tournant, achats, dons, cadeaux
  const week = career.clock.week;
  if (week === 2) setFocus(career, LIFE_FOCUS[(career.clock.year - startYear) % LIFE_FOCUS.length]!.id as LifeFocus);
  if (week === 10) {
    for (const car of CARS) if (career.finances.balance > car.price * 3) buyCar(career, car.id);
    for (const biz of BUSINESSES) if (career.finances.balance > biz.cost * 3) startBusiness(career, biz.id, rng);
    bookVacation(career, VACATIONS[(career.clock.year - startYear) % VACATIONS.length]!.id);
  }
  if (week === 20 && career.finances.balance > 2_000_000) donate(career, CAUSES[0]!.id, CAUSES[0]!.amounts[1]!);
  if (week % 7 === 0) {
    giveGift(career, 'partner');
    giveGift(career, 'kids');
    psySession(career);
    giveInterview(career, rng);
  }
  career.plannedActions = autoPlan(career);
  if (week % 5 === 0) career.plannedActions = [{ id: 'night_out', param: null }, { id: 'family_rest', param: null }, { id: 'rest_physio', param: null }];
  const before = career.finances.balance;
  career = advanceWeek(career).career;
  maxBalanceDrop = Math.max(maxBalanceDrop, before - career.finances.balance);
  let guard = 0;
  while (career.pendingEvents.length > 0 && guard++ < 10) {
    const ev = career.pendingEvents[0]!;
    seen.set(ev.eventId, (seen.get(ev.eventId) ?? 0) + 1);
    const opt = ev.eventId === 'life_meet' || ev.eventId === 'life_move_in' || ev.eventId === 'life_proposal' ? ev.options[0]! : rng.pick(ev.options);
    const text = resolveEvent(career, ev.uid, opt.id, rng);
    if (ev.eventId.startsWith('lx_') && (!text || text.length < 5)) check(`Texte de résolution ${ev.eventId}/${opt.id}`, false, JSON.stringify(text));
  }
}
const life = ensureLife(career);
const lxSeen = [...seen.entries()].filter(([id]) => id.startsWith('lx_') || id.startsWith('life_'));
console.log('Événements de vie vus :', lxSeen.map(([id, n]) => `${id}×${n}`).join(', '));
check('Au moins 6 types d\'événements de vie', lxSeen.length >= 6, String(lxSeen.length));
const inRange = (v: number) => v >= 0 && v <= 100 && Number.isFinite(v);
check('Jauges dans [0,100]', [life.wellbeing, life.image, life.buzz, life.temptation].every(inRange), `bien-être ${life.wellbeing.toFixed(0)} image ${life.image.toFixed(0)} buzz ${life.buzz.toFixed(0)} tentation ${life.temptation.toFixed(0)}`);
check('Liens familiaux valides', career.privateLife.children.every((c) => inRange(c.bond ?? 60)) && life.relatives.every((r) => inRange(r.bond) && inRange(r.health)));
check('Solde fini', Number.isFinite(career.finances.balance), `${Math.round(career.finances.balance).toLocaleString('fr-FR')} €`);
check('Journal de vie alimenté', life.moments.length > 0, `${life.moments.length} moments`);
console.log('Moments :', life.moments.slice(0, 8).map((m) => `${m.season} ${m.icon} ${m.text}`).join(' | '));
console.log(`Garage ${life.cars.join(',') || '—'} | affaires ${life.businesses.map((x) => `${x.name} ${Math.round(x.health)}`).join(', ') || '—'} | dons ${JSON.stringify(life.charity)} | enfants ${career.privateLife.children.map((c) => `${c.firstName}(${c.bond?.toFixed(0)},${c.school ?? '-'},${c.dream ?? '-'})`).join(' ')}`);
console.log('Héritier :', JSON.stringify(heirFromFamily(career)));

// Sauvegarde / rechargement
const json = serializeCareer(career);
const back = parseSave(json).career;
check('Sauvegarde et rechargement de la vie', JSON.stringify(back.life) === JSON.stringify(career.life));

if (failures > 0) {
  console.error(`${failures} échec(s)`);
  process.exit(1);
}
console.log('Vie hors terrain : OK');
