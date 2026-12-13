// Ligue entre amis : deux carrières dans le même monde doivent voir exactement
// les mêmes classements, les mêmes montées / descentes et la même Europe.
import { createCareer } from '../src/engine/careerFactory';
import { advanceWeek, autoPlan } from '../src/engine/weekEngine';
import { resolveEvent } from '../src/engine/eventEngine';
import { currentWeekIndex, memberSnapshot, newLeagueLink, reconcileLeague } from '../src/engine/league';
import { leagueWorldHooks } from '../src/engine/world';
import { Rng } from '../src/engine/random';
import type { Career, LeagueMatchReport } from '../src/store/types';

const seasons = Number(process.argv[2] ?? 2);
const worldSeed = 987654;
const mk = (seed: number, clubId: string, first: string): Career =>
  createCareer({ firstName: first, lastName: 'Test', nationality: 'FRA', secondNationality: null, origin: 'academy', position: 'BU', preferredFoot: 'right', clubId, seed, worldSeed });
let a = mk(11, 'lens', 'Alice');
let b = mk(22, 'lille', 'Bob');
const members = [
  { userId: 'A', name: 'Alice', playerName: 'Alice Test', clubId: a.clubId, readyWeek: 0, gen: 60 },
  { userId: 'B', name: 'Bob', playerName: 'Bob Test', clubId: b.clubId, readyWeek: 0, gen: 60 },
];
a.league = newLeagueLink({ id: 'L', code: 'ABCD', name: 'Test', worldSeed, userId: 'A', members: structuredClone(members) });
b.league = newLeagueLink({ id: 'L', code: 'ABCD', name: 'Test', worldSeed, userId: 'B', members: structuredClone(members) });

const fail = (m: string): never => {
  console.error('ÉCHEC : ' + m);
  process.exit(1);
};
const sig = (c: Career): string => JSON.stringify({ s: c.world.standings, m: c.world.membership, e: c.world.europe, f: c.world.clubForm, st: c.world.stars.map((s) => [s.id, s.clubId, s.goals, s.gen]) });

const store: Record<string, Record<string, LeagueMatchReport[]>> = { A: {}, B: {} };
const rngs = { A: new Rng(1), B: new Rng(2) };
let h2h = 0;
let checks = 0;
let maxPlayed = 0;
const y0 = a.clock.year;
while (a.clock.year < y0 + seasons) {
  // « Suivant » : chacun envoie ses rapports, puis intègre ceux de l'autre.
  for (const [id, c] of [['A', a], ['B', b]] as const) {
    Object.assign(store[id]!, c.league!.outbox);
    c.league!.outbox = {};
    const me = c.league!.members.find((m) => m.userId === id)!;
    Object.assign(me, memberSnapshot(c));
  }
  for (const [id, c] of [['A', a], ['B', b]] as const) {
    const other = id === 'A' ? 'B' : 'A';
    const otherCareer = id === 'A' ? b : a;
    const friend = c.league!.members.find((m) => m.userId === other)!;
    Object.assign(friend, memberSnapshot(otherCareer));
    const through = currentWeekIndex(c) - 1;
    const out = reconcileLeague(c, { [other]: store[other]! }, c.clock.week === 1 ? (c.clock.year - 1) * 100 + 46 : through, leagueWorldHooks);
    if (id === 'A') h2h += out.texts.length;
  }
  if (a.clock.year !== b.clock.year || a.clock.week !== b.clock.week) fail('horloges désynchronisées');
  if (sig(a) !== sig(b)) {
    for (const lid of Object.keys(a.world.standings)) if (JSON.stringify(a.world.standings[lid]) !== JSON.stringify(b.world.standings[lid])) console.error('ligue différente', lid, a.clock);
    fail(`mondes différents en ${a.clock.year} S${a.clock.week}`);
  }
  checks++;
  const lens = a.world.standings[a.world.membership.lens!]?.find((r) => r.clubId === 'lens');
  maxPlayed = Math.max(maxPlayed, lens?.played ?? 0);
  for (const [id, c] of [['A', a], ['B', b]] as const) {
    c.plannedActions = autoPlan(c);
    const next = advanceWeek(c).career;
    let g = 0;
    while (next.pendingEvents.length && g++ < 10) {
      const ev = next.pendingEvents[0]!;
      resolveEvent(next, ev.uid, ev.options[0]!.id, rngs[id]);
    }
    if (id === 'A') a = next;
    else b = next;
  }
}
if (maxPlayed < 30) fail(`matchs de Lens non intégrés (${maxPlayed})`);
const lastA = a.history.at(-1)!;
const lastB = b.history.at(-1)!;
if (a.world.lastBallonDor && JSON.stringify(a.world.lastBallonDor) === '[]') fail('Ballon d\'Or vide');
if (h2h < 2) fail(`chocs entre amis non intégrés (${h2h})`);
console.log(`✔ ${checks} semaines vérifiées : mondes identiques (classements, montées, Europe, stars) · ${h2h} chocs entre amis · ${maxPlayed} matchs de Lens · classements fin de saison : Lens ${lastA.leaguePosition}e, Lille ${lastB.leaguePosition}e`);
