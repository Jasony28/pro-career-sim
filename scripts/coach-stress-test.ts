// Débogage du mode entraîneur : plusieurs saisons dans des clubs variés, actions au hasard,
// invariants vérifiés chaque semaine. npx tsx scripts/coach-stress-test.ts [saisons]
import { createCareer } from '../src/engine/careerFactory';
import { retireCareer } from '../src/engine/awards';
import { advanceAfterCareer, acceptNewJob, acceptPoachOffer, beginAfterCareer, declinePoachOffer, takeCoachJob } from '../src/engine/afterCareer';
import { answerCoachEvent, hireStaff, setCaptain, setPhilosophy, setTraining, spendSkillPoint } from '../src/engine/coachCareer';
import { closeCoachLive, coachHalftime, coachLiveChange, finalizeCoachLive, pendingLiveMatches, startCoachLive } from '../src/engine/coachMatch';
import { acceptCounter, loanOutPlayer, offerContract, offerFee, quickSell, releasePlayer, respondBid, startNegotiation, toggleListedPlayer, windowInfo } from '../src/engine/transfers';
import { sanitizeCoach, chooseCamp, CAMPS, setDevPlan, talkAvailable, TALKS, talkToPlayer, RETRAIN } from '../src/engine/dressingRoom';
import { askBoard, BOARD_REQUESTS, canRush, rushReturn } from '../src/engine/clubLife';
import { launchMission, REGIONS } from '../src/engine/scouting';
import { offerRenewal, renewalDemand } from '../src/engine/contracts';
import { holdPress, PRESS_TONES, bigMatchThisWeek, pressDone } from '../src/engine/press';
import { promoteProspect, releaseProspect } from '../src/engine/academy';
import { metOpponents } from '../src/engine/management';
import { serializeCareer, parseSave } from '../src/store/saveManager';
import { Rng } from '../src/engine/random';
import { getClub } from '../src/data/clubs';
import type { Career } from '../src/store/types';

const seasons = Number(process.argv[2] ?? 3);
const issues = new Map<string, number>();
const samples = new Map<string, string>();
function bad(label: string, detail = ''): void {
  issues.set(label, (issues.get(label) ?? 0) + 1);
  if (!samples.has(label)) samples.set(label, detail);
}

function numbersOk(obj: unknown, path: string, depth = 0): void {
  if (depth > 6 || obj === null || obj === undefined) return;
  if (typeof obj === 'number') {
    if (!Number.isFinite(obj)) bad('nombre invalide (NaN/Infini)', path);
    return;
  }
  if (typeof obj !== 'object') return;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) numbersOk(v, `${path}.${k}`, depth + 1);
}

function invariants(c: Career, where: string): void {
  const ac = c.afterCareer!;
  numbersOk(ac, where);
  const club = ac.club;
  const coach = ac.coach;
  if (!club || !coach || ac.unemployed) return;
  const ids = club.squad.map((p) => p.id);
  if (new Set(ids).size !== ids.length) bad('joueur en double dans l\'effectif', where);
  if (club.squad.length > 32) bad('effectif > 32', `${where} ${club.squad.length}`);
  if (club.squad.length < 14) bad('effectif < 14', `${where} ${club.squad.length}`);
  for (const p of club.squad) {
    if (p.morale < 10 || p.morale > 100) bad('moral hors bornes', `${where} ${p.name} ${p.morale}`);
    if ((p.fitness ?? 100) < 20 || (p.fitness ?? 100) > 100) bad('condition hors bornes', `${where} ${p.name} ${p.fitness}`);
    if (p.injuredWeeks < 0) bad('blessure négative', where);
    if (p.contractYears < 0) bad('contrat négatif', `${where} ${p.name}`);
    if (p.gen > p.potential + 0.01 && p.age < 30) bad('GEN au-dessus du potentiel', `${where} ${p.name} ${p.gen}/${p.potential}`);
    if (p.weeklyWage < 0) bad('salaire négatif', where);
    if (p.playtime !== undefined && (p.playtime < 0 || p.playtime > 1)) bad('temps de jeu hors bornes', `${where} ${p.playtime}`);
  }
  const starters = club.squad.filter((p) => p.starter).length;
  if (starters > 11) bad('plus de 11 titulaires', `${where} ${starters}`);
  if (coach.captainId && !ids.includes(coach.captainId)) bad('capitaine absent de l\'effectif', where);
  for (const pr of coach.promises) if (!ids.includes(pr.playerId)) bad('promesse vers un joueur parti', where);
  for (const d of coach.devPlans ?? []) if (!ids.includes(d.playerId)) bad('plan individuel vers un joueur parti', where);
  if (coach.cohesion < 0 || coach.cohesion > 100) bad('cohésion hors bornes', where);
  if (coach.reputation < 0 || coach.reputation > 100) bad('réputation hors bornes', where);
  if (club.boardConfidence < 0 || club.boardConfidence > 100) bad('confiance hors bornes', where);
  if (club.fanMood < 0 || club.fanMood > 100) bad('supporters hors bornes', where);
  if (club.budget < -1) bad('budget négatif', `${where} ${club.budget}`);
  const m = ac.mercato;
  if (m) {
    for (const id of m.listed ?? []) if (!ids.includes(id)) bad('joueur listé absent de l\'effectif', where);
    for (const b of m.bids) if (!ids.includes(b.playerId)) bad('offre pour un joueur absent', where);
    if ((m.missions?.length ?? 0) > 3) bad('trop de missions', where);
    if (m.wageBudget <= 0) bad('masse salariale nulle', where);
    if (m.negotiation && !club.market.some((x) => x.id === m.negotiation!.playerId)) bad('négociation sur un joueur introuvable', where);
  }
  if (club.market.some((x) => ids.includes(x.id))) bad('joueur à la fois dans l\'effectif et au marché', where);
  if (club.market.filter((x) => x.report).length > 10) bad('trop de rapports de recrutement', where);
  if (club.market.some((x) => x.clubId === club.clubId)) bad('cible issue de ton propre club', where);
  const a = ac.academy;
  if (a && a.clubId === club.clubId) {
    if (a.prospects.length > 12) bad('centre de formation > 12', where);
    if (a.prospects.some((p) => p.age >= 19 || ids.includes(p.id))) bad('jeune du centre incohérent', where);
  }
  if (club.works && club.works.weeksLeft < 0) bad('chantier négatif', where);
  for (const cup of ac.cups) {
    if (cup.weeks.some((w) => w > ac.seasonWeeks)) bad('coupe programmée après la fin de saison', `${where} ${cup.name}`);
    if (cup.draw && cup.draw.opponentId === club.clubId) bad('tirage contre soi-même', where);
    const ko = cup.results.filter((r) => !r.startsWith('Groupe') && !r.startsWith('Phase') && !r.includes('(retour)')).map((r) => r.split(' contre ').pop());
    if (new Set(ko).size !== ko.length) bad('adversaire répété en élimination directe', `${where} ${cup.name}: ${ko.join(', ')}`);
    if (cup.round > cup.weeks.length) bad('tour de coupe au-delà du calendrier', where);
    void metOpponents;
  }
  const league = ac.league;
  if (league) {
    const t = league.table;
    if (t.some((r) => r.played > league.rounds)) bad('plus de matchs que de journées', where);
    if (t.some((r) => r.won + r.drawn + r.lost !== r.played || r.points !== r.won * 3 + r.drawn)) bad('classement incohérent', where);
  }
  if (coach.live && coach.live.phase === 'full') bad('match en direct terminé non fermé', where);
}

const CLUBS: Array<[string, boolean]> = [['psg', false], ['lens', false], ['paris-fc', false], ['liverpool', false], ['al-hilal', false], ['ajax', false], ['lyon', true]];

let runs = 0;
for (const [i, [clubId, youth]] of CLUBS.entries()) {
  const rng = new Rng(100 + i);
  const c = createCareer({ firstName: 'Ex', lastName: 'Pro', nationality: 'FRA', secondNationality: null, origin: 'academy', position: 'MC', preferredFoot: 'right', clubId: 'lyon', seed: 100 + i });
  c.player.age = 36;
  retireCareer(c);
  c.diplomas = { level: 4, progress: 0 };
  beginAfterCareer(c, 'coach', rng);
  const ac = c.afterCareer!;
  ac.jobOffers = [{ clubId, leagueId: getClub(clubId).leagueId, youth }];
  takeCoachJob(c, 0, rng);
  setPhilosophy(c, rng.pick(['possession', 'gegenpress', 'counter', 'youth'] as const));
  const start = ac.year;
  let guard = 0;
  while (ac.year < start + seasons && guard++ < 400) {
    const where = `${clubId} ${ac.year} S${ac.week}`;
    c.pendingEvents = [];
    let g = 0;
    while (ac.coach?.event && g++ < 5) answerCoachEvent(c, rng.pick(ac.coach.event.options).id, rng);
    if (ac.poachOffer) (rng.chance(0.3) ? acceptPoachOffer(c, rng) : declinePoachOffer(c));
    if (ac.unemployed && ac.jobOffers.length > 0) takeCoachJob(c, 0, rng);
    if (ac.week === 1 && ac.jobOffers.length > 0 && rng.chance(0.3)) acceptNewJob(c, 0, rng);
    const club = ac.club;
    const coach = ac.coach;
    if (club && coach && !ac.unemployed) {
      while (coach.skillPoints > 0) spendSkillPoint(c, rng.pick(['tactics', 'motivation', 'development', 'management', 'scouting'] as const));
      if (rng.chance(0.1)) hireStaff(c, rng.pick(['fitness', 'assistant', 'youth', 'scout', 'analyst'] as const));
      if (rng.chance(0.1)) setTraining(c, rng.pick(['balanced', 'technical', 'physical', 'tactical', 'recovery', 'youth'] as const), rng.pick(['light', 'normal', 'hard'] as const));
      if (rng.chance(0.05)) setCaptain(c, rng.pick(club.squad).id);
      chooseCamp(c, rng.pick(CAMPS).id, rng);
      const big = bigMatchThisWeek(ac);
      if (big && !pressDone(ac)) holdPress(c, rng.pick(PRESS_TONES).id, rng);
      for (let t = 0; t < 2; t++) {
        const p = rng.pick(club.squad);
        const opts = TALKS.filter((x) => talkAvailable(ac, p, x.id));
        if (opts.length > 0) talkToPlayer(c, p.id, rng.pick(opts).id, rng);
      }
      if (rng.chance(0.1)) {
        const p = rng.pick(club.squad);
        const to = RETRAIN[p.position];
        setDevPlan(c, p.id, rng.chance(0.5) || !to ? 'progress' : 'position', to ? rng.pick(to) : undefined);
      }
      if (rng.chance(0.15)) askBoard(c, rng.pick(BOARD_REQUESTS).id, rng);
      for (const p of club.squad) if (canRush(p) && rng.chance(0.3)) rushReturn(c, p.id);
      if (rng.chance(0.3)) launchMission(c, rng.pick(Object.keys(REGIONS) as Array<keyof typeof REGIONS>), rng.pick(['any', 'GK', 'DEF', 'MIL', 'ATT'] as const), rng.pick(['any', 'young', 'prime'] as const), rng);
      for (const p of club.squad.filter((x) => x.contractYears <= 1).slice(0, 2)) {
        const d = renewalDemand(ac, p);
        offerRenewal(c, p.id, Math.round(d.wage * rng.float(0.85, 1.25)), rng.int(1, 5), d.status, rng);
      }
      const acad = ac.academy;
      if (acad && acad.prospects.length > 0 && rng.chance(0.1)) (rng.chance(0.6) ? promoteProspect(c, acad.prospects[0]!.id) : releaseProspect(c, acad.prospects[0]!.id));
      if (rng.chance(0.05)) toggleListedPlayer(c, rng.pick(club.squad).id);
      if (windowInfo(ac).open) {
        const m = ac.mercato!;
        const target = club.market[rng.int(0, Math.max(0, club.market.length - 1))];
        if (target && rng.chance(0.4) && !startNegotiation(c, target.id, rng)) {
          let n = 0;
          while (m.negotiation && n++ < 6) {
            if (m.negotiation.stage === 'fee') (m.negotiation.counter !== null && rng.chance(0.5) ? acceptCounter(c) : offerFee(c, rng.pick([0.8, 0.95, 1.05]), rng));
            else offerContract(c, rng.pick([0.9, 1, 1.2]), rng.int(1, 5), rng.pick(['starter', 'rotation', 'prospect'] as const), rng);
          }
          m.negotiation = null;
        }
        for (const b of [...m.bids]) respondBid(c, b.id, rng.pick(['accept', 'refuse', 'counter'] as const), rng);
        if (rng.chance(0.05)) quickSell(c, rng.pick(club.squad).id);
        if (rng.chance(0.05)) releasePlayer(c, rng.pick(club.squad).id);
        if (rng.chance(0.05)) loanOutPlayer(c, rng.pick(club.squad).id, rng);
      }
      if (!coach.event && rng.chance(0.3)) {
        for (const mm of pendingLiveMatches(ac)) {
          startCoachLive(c, rng, { kind: mm.kind, cupIndex: mm.cupIndex });
          const live = coach.live;
          if (!live) continue;
          coachLiveChange(c, { type: 'mentality', value: rng.pick(['attacking', 'defensive', 'balanced'] as const) }, 30, rng);
          coachHalftime(c, rng.pick(['keep', 'push', 'protect', 'rally', 'calm'] as const), rng);
          const out = live.onPitch?.[rng.int(1, 10)];
          const inn = club.squad.find((p) => !live.onPitch!.includes(p.id) && p.injuredWeeks === 0 && !live.sentOff!.includes(p.id));
          if (out && inn) coachLiveChange(c, { type: 'sub', outId: out, inId: inn.id }, 60, rng);
          finalizeCoachLive(c, rng);
          const goals = live.events.filter((e) => e.kind === 'goal' && e.side === 'me').length;
          if (goals !== live.myGoals) bad('buts du direct incohérents', where);
          closeCoachLive(c);
        }
      }
    }
    // Comme le magasin du jeu après chaque action du joueur.
    if (ac.mode === 'coach') sanitizeCoach(ac);
    invariants(c, `${where} (avant)`);
    advanceAfterCareer(c, rng);
    invariants(c, `${where} (après)`);
    runs++;
  }
  const json = serializeCareer(c);
  const back = parseSave(json).career;
  if (back.afterCareer?.coach?.stats.matches !== ac.coach?.stats.matches) bad('sauvegarde relue différente', clubId);
  console.log(`  ${clubId}${youth ? ' (U19)' : ''} : ${ac.coach?.stats.matches ?? 0} matchs, club final ${ac.club?.clubId ?? 'sans club'}, ${(json.length / 1024).toFixed(0)} Ko`);
}

console.log(`\n${runs} semaines simulées.`);
if (issues.size === 0) console.log('✔ aucun invariant violé');
for (const [k, n] of issues) console.log(`✘ ${k} ×${n} — ex. ${samples.get(k)}`);
process.exit(issues.size > 0 ? 1 : 0);
