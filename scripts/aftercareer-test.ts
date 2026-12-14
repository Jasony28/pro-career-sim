// Teste les trois modes d'après-carrière : npx tsx scripts/aftercareer-test.ts [saisons]
import { createCareer } from '../src/engine/careerFactory';
import { retireCareer } from '../src/engine/awards';
import { acceptNewJob, advanceAfterCareer, beginAfterCareer, buyClub, hireCoach, investInSquad, purchasableClubs, takeCoachJob } from '../src/engine/afterCareer';
import { answerOffer, observeProspect, scoutRegion, signProspect } from '../src/engine/agency';
import { rankOf } from '../src/engine/management';
import { answerCoachEvent, bidForPlayer, ensureCoach, finishCoachLiveMatch, hireStaff, myFixtureThisWeek, setPhilosophy, setTraining, spendSkillPoint, startCoachLiveMatch } from '../src/engine/coachCareer';
import { serializeCareer, parseSave } from '../src/store/saveManager';
import { Rng } from '../src/engine/random';
import { resolveEvent } from '../src/engine/eventEngine';
import { getClub } from '../src/data/clubs';
import type { Career } from '../src/store/types';

const seasons = Number(process.argv[2] ?? 5);
function retiredCareer(seed: number, balance: number, diploma: 0 | 1 | 2 | 3 | 4): Career {
  const c = createCareer({ firstName: 'Ex', lastName: 'Pro', nationality: 'FRA', secondNationality: null, origin: 'academy', position: 'MC', preferredFoot: 'right', clubId: 'lyon', seed });
  c.player.age = 36;
  retireCareer(c);
  c.finances.balance = balance;
  c.diplomas = { level: diploma, progress: 0 };
  return c;
}
function runSeasons(c: Career, rng: Rng, perWeek?: (c: Career) => void): void {
  const start = c.afterCareer!.year;
  let guard = 0;
  while (c.afterCareer!.year < start + seasons && guard++ < 400) {
    perWeek?.(c);
    // Vie privée : décisions automatiques
    let g = 0;
    while (c.pendingEvents.length > 0 && g++ < 5) {
      const ev = c.pendingEvents[0]!;
      lifeEvents++;
      resolveEvent(c, ev.uid, ev.options[0]!.id, rng);
    }
    advanceAfterCareer(c, rng);
  }
}
let failed = 0;
let lifeEvents = 0;
const check = (label: string, ok: boolean) => {
  console.log(`${ok ? '✔' : '✘'} ${label}`);
  if (!ok) failed++;
};

// --- Entraîneur
{
  const rng = new Rng(1);
  const c = retiredCareer(11, 2_000_000, 1);
  beginAfterCareer(c, 'coach', rng);
  const ac = c.afterCareer!;
  check('UEFA C : offre U19 du club formateur', ac.jobOffers.length > 0 && ac.jobOffers.every((o) => o.youth));
  takeCoachJob(c, 0, rng);
  check('poste U19 pris, championnat créé', !!ac.club && !!ac.league && ac.league.youth && ac.club.squad.length >= 22);
  c.diplomas.level = 4;
  check('profil d\'entraîneur créé', !!ensureCoach(c));
  setPhilosophy(c, 'gegenpress');
  setTraining(c, 'technical', 'hard');
  let events = 0;
  let lives = 0;
  const kinds = new Set<string>();
  runSeasons(c, rng, (k) => {
    const a = k.afterCareer!;
    const coach = a.coach!;
    // Réponse automatique aux événements (première option)
    let guardEv = 0;
    while (coach.event && guardEv++ < 5) {
      events++;
      kinds.add(coach.event.kind);
      answerCoachEvent(k, coach.event.options[rng.int(0, coach.event.options.length - 1)]!.id, rng);
    }
    if (a.week === 1 && a.jobOffers.length > 0) acceptNewJob(k, 0, rng);
    if (a.unemployed && a.jobOffers.length > 0) takeCoachJob(k, 0, rng);
    while (coach.skillPoints > 0) spendSkillPoint(k, rng.pick(['tactics', 'motivation', 'development', 'management', 'scouting'] as const));
    if (a.club && a.week === 2) {
      hireStaff(k, 'fitness');
      hireStaff(k, 'assistant');
      const target = a.club.market[0];
      if (target) bidForPlayer(k, target.id, 0.9, rng);
    }
    // Un match sur trois en direct
    if (!coach.event && myFixtureThisWeek(a) && rng.chance(0.33)) {
      startCoachLiveMatch(k, rng);
      const forced = finishCoachLiveMatch(k, rng.pick(['keep', 'push', 'protect', 'rally', 'calm'] as const), rng);
      if (forced) {
        lives++;
        advanceAfterCareer(k, rng, { forced });
      }
    }
  });
  const coach = ac.coach!;
  console.log(`  Bilan : ${coach.stats.matches} matchs, ${coach.stats.wins}V ${coach.stats.draws}N ${coach.stats.losses}D · réputation ${coach.reputation} · cohésion ${Math.round(coach.cohesion)} · staff ${JSON.stringify(coach.staff)} · compétences ${JSON.stringify(coach.skills)}`);
  console.log(`  ${events} événements (${[...kinds].join(', ')}), ${lives} matchs en direct · distinctions : ${coach.awards.join(' | ') || '—'}${coach.national ? ` · sélectionneur ${coach.national.nation} (${coach.national.tournaments.join(', ') || 'aucun tournoi'})` : ''}`);
  check('statistiques d\'entraîneur tenues', coach.stats.matches > 20 && coach.stats.wins + coach.stats.draws + coach.stats.losses === coach.stats.matches);
  check('événements du vestiaire', events > 3);
  check('matchs en direct joués', lives > 3);
  check('aucun match en direct bloqué', !coach.live || coach.live.phase === 'full');
  check('condition physique bornée', !ac.club || ac.club.squad.every((p) => (p.fitness ?? 100) >= 20 && (p.fitness ?? 100) <= 100));
  const json = serializeCareer(c);
  check('relecture de la sauvegarde (entraîneur)', parseSave(json).career.afterCareer?.coach?.stats.matches === coach.stats.matches);
  console.log('  Historique :', ac.history.map((h) => `${h.year} ${h.label} ${h.detail}`).join(' | '));
  console.log('  Trophées :', ac.trophies.join(', ') || '—', '| salaire cumulé', c.finances.balance.toLocaleString('fr-FR'));
  check('saisons d\'entraîneur jouées', ac.seasonsManaged >= seasons - 1);
  check('classement complet', !ac.league || ac.league.table.every((r) => r.played <= ac.league!.rounds));
}

// --- Président
{
  const rng = new Rng(2);
  const c = retiredCareer(12, 30_000_000, 0);
  beginAfterCareer(c, 'owner', rng);
  const options = purchasableClubs(c);
  check('clubs achetables avec 30 M€', options.length > 0);
  buyClub(c, options[0]!, rng);
  const ac = c.afterCareer!;
  hireCoach(c, 2);
  const startStrength = ac.club!.strength;
  runSeasons(c, rng, (k) => {
    const a = k.afterCareer!;
    if (a.week === 2 && a.club && a.club.balance > 5_000_000) investInSquad(k, 1);
    if (a.week === 1 && a.club) hireCoach(k, 2);
  });
  console.log(`  ${getClub(ac.club!.clubId).name} : force ${startStrength} → ${ac.club!.strength}, trésorerie ${ac.club!.balance.toLocaleString('fr-FR')} €, ${ac.league!.name} ${rankOf(ac.league!, ac.club!.clubId)}e`);
  console.log('  Historique :', ac.history.map((h) => `${h.year} ${h.detail}`).join(' | '));
  check('le club joue ses saisons', ac.history.length >= seasons - 1);
}

// --- Agent
{
  const rng = new Rng(3);
  const c = retiredCareer(13, 500_000, 0);
  beginAfterCareer(c, 'agent', rng);
  const ac = c.afterCareer!;
  runSeasons(c, rng, (k) => {
    const a = k.afterCareer!.agency!;
    for (const o of [...a.offers]) answerOffer(k, o.id, o.pushes === 0 && rng.chance(0.5) ? 'push' : 'accept', rng);
    if (a.clients.length < 8 && a.prospects.length === 0) scoutRegion(k, 'brazil', rng);
    while (a.actionsLeft > 0 && a.prospects.length > 0 && a.clients.length < 8) {
      const p = [...a.prospects].sort((x, y) => y.scouted - x.scouted)[0]!;
      if (p.scouted < 2) observeProspect(k, p.id);
      else signProspect(k, p.id, rng);
    }
  });
  const a = ac.agency!;
  console.log(`  ${a.name} : ${a.clients.length} clients, ${a.deals} transferts, ${a.earnings.toLocaleString('fr-FR')} € de commissions, réputation ${a.reputation.toFixed(0)}`);
  console.log('  Clients :', a.clients.slice(0, 5).map((x) => `${x.name} ${x.age} ans GEN ${x.gen.toFixed(0)} (${getClub(x.clubId).shortName})`).join(' | '));
  check('clients signés', a.clients.length > 0);
  check('commissions perçues', a.earnings > 0);
  const json = serializeCareer(c);
  check(`sauvegarde < 1 Mo (${(json.length / 1024).toFixed(0)} Ko)`, json.length < 1_000_000);
  check('relecture de la sauvegarde', parseSave(json).career.afterCareer?.agency?.clients.length === a.clients.length);
}
console.log(`  Vie privée : ${lifeEvents} événements de vie résolus pendant l'après-carrière.`);
check('la vie privée continue après la carrière', lifeEvents > 0);
if (failed > 0) process.exit(1);
