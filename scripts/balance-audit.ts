// Audit d'équilibrage : simule N carrières complètes et résume progression, distinctions, argent, blessures.
// Usage : npx tsx scripts/balance-audit.ts [carrières=30] [saisonsMax=25] [smart]
// smart : entraînement auto du jeu + vise toujours un club plus prestigieux (comme un joueur ambitieux).
import { createCareer } from '../src/engine/careerFactory';
import { advanceWeek, autoPlan } from '../src/engine/weekEngine';
import { computeGen } from '../src/engine/progression';
import { resolveEvent } from '../src/engine/eventEngine';
import { acceptTerms, finalizeAgreedOffer, availableAgents, changeAgent } from '../src/engine/mercato';
import { getClub } from '../src/data/clubs';
import { getLeague } from '../src/data/leagues';
import { clubLeagueId } from '../src/engine/world';
import { legendScore } from '../src/engine/awards';
import { Rng } from '../src/engine/random';
import type { Origin, Position } from '../src/store/types';

const N = Number(process.argv[2] ?? 30);
const MAX_SEASONS = Number(process.argv[3] ?? 25);
const SMART = process.argv[4] === 'smart';
const POSITIONS: Position[] = ['BU', 'AG', 'AD', 'MOC', 'MC', 'MDC', 'DC', 'DD', 'DG', 'G'];
const ORIGINS: Origin[] = ['academy', 'academy', 'amateur', 'street'];
const CLUBS = ['lyon', 'lens', 'nantes', 'rennes', 'marseille', 'monaco', 'strasbourg', 'toulouse'];

interface Row {
  pos: Position;
  origin: string;
  club: string;
  gen16: number;
  age80: number | null;
  age85: number | null;
  age90: number | null;
  peak: number;
  peakAge: number;
  bo: number;
  boTop3: number;
  boTop10: number;
  trophies: number;
  leagueTitles: number;
  goals: number;
  apps: number;
  transfers: number;
  injuries: number;
  balance25: number;
  balance30: number;
  balanceEnd: number;
  earnedTotal: number;
  spentTotal: number;
  retireAge: number;
  legend: number;
  topLeagueAge: number | null;
}

const rows: Row[] = [];
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const pos = POSITIONS[i % POSITIONS.length]!;
  const origin = ORIGINS[i % ORIGINS.length]!;
  const club = CLUBS[i % CLUBS.length]!;
  let c = createCareer({ firstName: 'Audit', lastName: `N${i}`, nationality: 'FRA', secondNationality: null, origin, position: pos, preferredFoot: 'right', clubId: club, seed: 1000 + i * 7919 });
  const pick = new Rng(500 + i);
  const r: Row = {
    pos, origin, club, gen16: computeGen(c.player.attributes, c.player.position), age80: null, age85: null, age90: null, peak: 0, peakAge: 0,
    bo: 0, boTop3: 0, boTop10: 0, trophies: 0, leagueTitles: 0, goals: 0, apps: 0, transfers: 0, injuries: 0,
    balance25: 0, balance30: 0, balanceEnd: 0, earnedTotal: 0, spentTotal: 0, retireAge: 0, legend: 0, topLeagueAge: null,
  };
  const startYear = c.clock.year;
  while (!c.retired && c.clock.year < startYear + MAX_SEASONS) {
    const tired = c.player.gauges.energy < 45 || c.player.injury !== null;
    c.plannedActions = SMART
      ? autoPlan(c)
      : tired
        ? [{ id: 'rest_physio', param: null }, { id: 'train_mental', param: null }, null]
        : [{ id: 'train_position', param: null }, { id: 'train_technique', param: null }, { id: 'rest_physio', param: null }];
    if (SMART && c.clock.week === 1) {
      const best = availableAgents(c).at(-1);
      if (best && best !== c.agent) changeAgent(c, best, pick);
    }
    const res = advanceWeek(c);
    c = res.career;
    r.injuries += res.report.events.filter((e) => e.text.startsWith('Blessure')).length;
    let guard = 0;
    while (c.pendingEvents.length > 0 && guard++ < 10) {
      const ev = c.pendingEvents[0]!;
      const opt = ev.eventId === 'dual_nationality' ? ev.options[0]! : pick.pick(ev.options);
      resolveEvent(c, ev.uid, opt.id, pick);
    }
    for (const o of c.offers.filter((x) => x.status === 'open')) {
      const better = o.kind === 'extension' || getClub(o.clubId).prestige > getClub(c.clubId).prestige + (SMART ? 2 : 5);
      if (better && (SMART || pick.chance(0.6))) {
        const agreed = acceptTerms(o);
        c.offers = c.offers.map((x) => (x.id === o.id ? agreed : x));
        const before = c.clubId;
        finalizeAgreedOffer(c, o.id, pick);
        if (c.clubId !== before) r.transfers++;
        break;
      }
    }
    const gen = computeGen(c.player.attributes, c.player.position);
    const age = c.player.age;
    if (gen >= 80 && r.age80 === null) r.age80 = age;
    if (gen >= 85 && r.age85 === null) r.age85 = age;
    if (gen >= 90 && r.age90 === null) r.age90 = age;
    if (gen > r.peak) {
      r.peak = gen;
      r.peakAge = age;
    }
    const lg = getLeague(clubLeagueId(c, c.clubId));
    if (r.topLeagueAge === null && lg.tier === 1 && ['FRA', 'ENG', 'ESP', 'ITA', 'GER'].includes(lg.countryCode) && getClub(c.clubId).prestige >= 80) r.topLeagueAge = age;
    if (age === 25 && r.balance25 === 0) r.balance25 = c.finances.balance;
    if (age === 30 && r.balance30 === 0) r.balance30 = c.finances.balance;
  }
  for (const t of c.finances.transactions) {
    if (t.amount > 0) r.earnedTotal += t.amount;
    else r.spentTotal -= t.amount;
  }
  for (const h of c.history) {
    r.goals += h.stats.goals;
    r.apps += h.stats.appearances;
    if (h.ballonDorRank === 1) r.bo++;
    if (h.ballonDorRank !== null && h.ballonDorRank !== undefined && h.ballonDorRank <= 3) r.boTop3++;
    if (h.ballonDorRank !== null && h.ballonDorRank !== undefined && h.ballonDorRank <= 10) r.boTop10++;
  }
  r.trophies = c.trophies.length;
  r.leagueTitles = c.trophies.filter((t) => t.kind === 'league').length;
  r.balanceEnd = c.finances.balance;
  r.retireAge = c.player.age;
  r.legend = legendScore(c);
  rows.push(r);
  console.log(
    `#${i} ${pos}/${origin}/${club} GEN16 ${r.gen16} → 80@${r.age80 ?? '-'} 85@${r.age85 ?? '-'} 90@${r.age90 ?? '-'} pic ${r.peak}@${r.peakAge} | BO ${r.bo} (top3 ${r.boTop3}, top10 ${r.boTop10}) | trophées ${r.trophies} (L${r.leagueTitles}) | ${r.goals}b/${r.apps}m | transferts ${r.transfers} | bless ${r.injuries} | ` +
      `€25 ${(r.balance25 / 1e6).toFixed(1)}M €30 ${(r.balance30 / 1e6).toFixed(1)}M fin ${(r.balanceEnd / 1e6).toFixed(1)}M | top club @${r.topLeagueAge ?? '-'} | retraite ${r.retireAge} | légende ${r.legend}`,
  );
}

const avg = (f: (r: Row) => number | null): string => {
  const v = rows.map(f).filter((x): x is number => x !== null);
  return v.length ? `${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)} (${v.length}/${rows.length})` : '—';
};
const med = (f: (r: Row) => number): string => {
  const v = rows.map(f).sort((a, b) => a - b);
  return v.length ? (v[Math.floor(v.length / 2)]! / 1e6).toFixed(1) + 'M' : '—';
};
console.log('\n=== Synthèse ===');
console.log(`Âge moyen GEN 80 : ${avg((r) => r.age80)} | GEN 85 : ${avg((r) => r.age85)} | GEN 90 : ${avg((r) => r.age90)}`);
console.log(`Pic moyen : ${avg((r) => r.peak)} à ${avg((r) => r.peakAge)} ans | GEN à 16 ans : ${avg((r) => r.gen16)}`);
console.log(`Ballons d'Or / carrière : ${avg((r) => r.bo)} | top 3 : ${avg((r) => r.boTop3)} | top 10 : ${avg((r) => r.boTop10)}`);
console.log(`Trophées : ${avg((r) => r.trophies)} | titres de champion : ${avg((r) => r.leagueTitles)} | buts : ${avg((r) => r.goals)} | matchs : ${avg((r) => r.apps)}`);
console.log(`Transferts : ${avg((r) => r.transfers)} | blessures : ${avg((r) => r.injuries)} | grand club à ${avg((r) => r.topLeagueAge)} ans`);
console.log(`Solde médian 25 ans ${med((r) => r.balance25)} | 30 ans ${med((r) => r.balance30)} | fin ${med((r) => r.balanceEnd)} | gagné ${med((r) => r.earnedTotal)} | dépensé ${med((r) => r.spentTotal)}`);
console.log(`Retraite : ${avg((r) => r.retireAge)} ans | légende ${avg((r) => r.legend)} | ${((Date.now() - t0) / 1000).toFixed(0)} s`);
