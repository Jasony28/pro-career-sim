// Teste les trois modes d'après-carrière : npx tsx scripts/aftercareer-test.ts [saisons]
import { createCareer } from '../src/engine/careerFactory';
import { retireCareer } from '../src/engine/awards';
import { acceptNewJob, acceptPoachOffer, declinePoachOffer, advanceAfterCareer, beginAfterCareer, buyClub, purchasableClubs, sellClub, takeCoachJob } from '../src/engine/afterCareer';
import { answerOwnerEvent, clubValuation, hireOwnerCoach, ledgerNet, ownerBid, signSponsor, spendOwnerSkill, takeLoan, toggleListed, transferWindowOpen, upgradeFacility } from '../src/engine/ownerCareer';
import { answerAgentEvent, answerOffer, clientRole, ensureAgency, hireAgentStaff, loanClient, observeProspect, renegotiate, scoutRegion, shopClient, signProspect, spendAgentSkill, upgradeOffice } from '../src/engine/agency';
import { rankOf } from '../src/engine/management';
import { answerCoachEvent, ensureCoach, hireStaff, setPhilosophy, setTraining, spendSkillPoint } from '../src/engine/coachCareer';
import { closeCoachLive, coachHalftime, coachLiveChange, finalizeCoachLive, pendingLiveMatches, startCoachLive } from '../src/engine/coachMatch';
import { serializeCareer, parseSave } from '../src/store/saveManager';
import { Rng } from '../src/engine/random';
import { resolveEvent } from '../src/engine/eventEngine';
import { getClub } from '../src/data/clubs';
import { rivalBonus } from '../src/engine/rivals';
import { acceptCounter, loanOutPlayer, offerContract, offerFee, respondBid, startNegotiation, wageBill, windowInfo } from '../src/engine/transfers';
import { askBoard, boardCooldown, BOARD_REQUESTS, canRush, rushReturn, trainingLevel, youthLevel } from '../src/engine/clubLife';
import { launchMission, missionSlots, REGIONS } from '../src/engine/scouting';
import { offerRenewal, renewalDemand, triesLeft } from '../src/engine/contracts';
import { campPending, chooseCamp, CAMPS, setDevPlan, talkAvailable, talksLeft, TALKS, talkToPlayer } from '../src/engine/dressingRoom';
import { isReady, promoteProspect, releaseProspect } from '../src/engine/academy';
import { bigMatchThisWeek, holdPress, PRESS_TONES, pressDone } from '../src/engine/press';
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
  let cupLives = 0;
  let shootouts = 0;
  let liveErrors = 0;
  let negotiations = 0;
  let poachOffers = 0;
  let poached = 0;
  let poachErrors = 0;
  let signedMine = 0;
  let bidsSeen = 0;
  let loans = 0;
  let wageErrors = 0;
  let pressHeld = 0;
  let pressErrors = 0;
  let promoted = 0;
  let academyErrors = 0;
  let maxSeasonSubs = 0;
  let talks = 0;
  let camps = 0;
  let plans = 0;
  let talkErrors = 0;
  const wantsOutSeen = new Set<string>();
  let boardAsks = 0;
  let boardYes = 0;
  let rushes = 0;
  let boardErrors = 0;
  let worksDone = 0;
  let missions = 0;
  let renewals = 0;
  let renewOffers = 0;
  let minSquad = 99;
  let reportsSeen = 0;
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
    if (a.poachOffer) {
      poachOffers++;
      if (rng.chance(0.6)) {
        const target = a.poachOffer.clubId;
        acceptPoachOffer(k, rng);
        poached++;
        if (a.club?.clubId !== target || !a.league?.clubIds.includes(target) || a.club.squad.length < 18 || (a.rivals ?? {})[target]) poachErrors++;
      } else declinePoachOffer(k);
    }
    // Conférence de presse avant les gros matchs ; la précédente doit avoir été tranchée.
    if (coach.press && coach.press.week >= 0 && (coach.press.year !== a.year || coach.press.week !== a.week)) pressErrors++;
    const big = bigMatchThisWeek(a);
    if (big && !pressDone(a) && rng.chance(0.8)) {
      holdPress(k, rng.pick(PRESS_TONES).id, rng);
      pressHeld++;
      if (!pressDone(a) || coach.press?.opponentId !== big.opponentId) pressErrors++;
    }
    // Vestiaire : stage, entretiens, plans individuels
    if (a.club && campPending(a)) {
      chooseCamp(k, rng.pick(CAMPS).id, rng);
      if (!campPending(a)) camps++;
    }
    if (a.club) {
      for (const p of a.club.squad) if (p.wantsOut) wantsOutSeen.add(`${a.year}:${p.id}`);
      const unhappy = [...a.club.squad].sort((x, y) => (y.unrest ?? 0) - (x.unrest ?? 0) || x.morale - y.morale);
      for (const p of unhappy.slice(0, 3)) {
        if (talksLeft(a) <= 0 || !rng.chance(0.5)) break;
        const opts = TALKS.filter((t) => talkAvailable(a, p, t.id));
        const before = talksLeft(a);
        const msg = talkToPlayer(k, p.id, rng.pick(opts).id, rng);
        if (msg && !msg.includes('récemment') && !msg.includes('sort d') && talksLeft(a) !== before - 1) talkErrors++;
        if (talksLeft(a) === before - 1) talks++;
      }
      if (a.week === 3 && (coach.devPlans ?? []).length === 0) {
        const young = a.club.squad.filter((p) => p.age <= 23 && p.gen < p.potential).slice(0, 2);
        for (const p of young) if (setDevPlan(k, p.id, 'progress').includes('plan')) plans++;
        const df = a.club.squad.find((p) => p.position === 'DC');
        if (df && setDevPlan(k, df.id, 'position', 'MDC').includes('reconversion')) plans++;
      }
    }
    // Prolongations négociées
    if (a.club) {
      minSquad = Math.min(minSquad, a.club.squad.length);
      for (const p of a.club.squad.filter((x) => x.contractYears <= 1 && !x.loanFrom && !x.leaving && x.gen >= a.club!.strength - 2)) {
        if (triesLeft(a, p) <= 0 || !rng.chance(0.25)) continue;
        const d = renewalDemand(a, p);
        const msg = offerRenewal(k, p.id, Math.round(d.wage * rng.pick([0.95, 1, 1.1])), d.years, d.status, rng);
        if (msg.includes('Masse')) continue;
        renewOffers++;
        if (msg.includes('prolonge de')) renewals++;
      }
    }
    // Cellule de recrutement
    if (a.club && (a.mercato?.missions?.length ?? 0) < missionSlots(a) && rng.chance(0.3)) {
      const msg = launchMission(k, rng.pick(Object.keys(REGIONS) as Array<keyof typeof REGIONS>), rng.pick(['any', 'DEF', 'ATT'] as const), rng.pick(['any', 'young', 'prime'] as const), rng);
      if (msg.includes('lancée')) missions++;
    }
    if (a.club) reportsSeen = Math.max(reportsSeen, a.club.market.filter((p) => p.report).length);
    // Direction et infirmerie
    if (a.club && boardCooldown(a) === 0 && rng.chance(0.5)) {
      const conf = a.club.boardConfidence;
      const lvl = trainingLevel(a.club) + youthLevel(a.club);
      const msg = askBoard(k, rng.pick(BOARD_REQUESTS).id, rng);
      if (msg && !msg.includes('chantier est') && !msg.includes('maximum') && !msg.includes('longtemps')) {
        boardAsks++;
        if (!msg.includes('confiance −')) boardYes++;
        else if (a.club.boardConfidence >= conf) boardErrors++;
        if (boardCooldown(a) === 0) boardErrors++;
      }
      if (trainingLevel(a.club) + youthLevel(a.club) < lvl) boardErrors++;
    }
    if (a.club?.works?.weeksLeft === 1) worksDone++;
    if (a.club) for (const p of a.club.squad) if (canRush(p) && rng.chance(0.3)) {
      const w = p.injuredWeeks;
      rushReturn(k, p.id);
      if (p.injuredWeeks < w && p.fragile) rushes++;
      else boardErrors++;
    }
    // Centre de formation
    const acad = a.academy;
    if (acad && a.club && acad.clubId === a.club.clubId) {
      if (acad.prospects.length > 12 || acad.prospects.some((p) => p.age > 18 || p.age < 14)) {
        academyErrors++;
        console.log('  ! centre :', acad.prospects.length, acad.prospects.map((p) => p.age).join(','));
      }
      const ready = acad.prospects.find((p) => isReady(a, p));
      if (ready && a.club.squad.length < 30 && rng.chance(0.3)) {
        const n = a.club.squad.length;
        promoteProspect(k, ready.id);
        if (a.club.squad.length === n + 1 && !acad.prospects.some((p) => p.id === ready.id)) promoted++;
        else {
          academyErrors++;
          console.log('  ! promotion :', n, a.club.squad.length);
        }
      }
      if (acad.prospects.length > 10 && a.week === 5) releaseProspect(k, acad.prospects[acad.prospects.length - 1]!.id);
    }
    if (a.week === a.seasonWeeks && a.club) maxSeasonSubs = Math.max(maxSeasonSubs, a.club.squad.filter((p) => !p.starter && (p.apps ?? 0) > 3).length);
    if (a.week === 1 && a.jobOffers.length > 0) acceptNewJob(k, 0, rng);
    if (a.unemployed && a.jobOffers.length > 0) takeCoachJob(k, 0, rng);
    while (coach.skillPoints > 0) spendSkillPoint(k, rng.pick(['tactics', 'motivation', 'development', 'management', 'scouting'] as const));
    if (a.club && a.week === 2) {
      hireStaff(k, 'fitness');
      hireStaff(k, 'assistant');
    }
    // Mercato : négociations complètes, réponses aux offres, prêts.
    if (a.club && windowInfo(a).open) {
      const m = a.mercato!;
      if (a.week === 2 || a.week === Math.floor(a.seasonWeeks / 2)) {
        for (const target of a.club.market.slice(0, 3)) {
          negotiations++;
          if (startNegotiation(k, target.id, rng)) continue;
          let guardN = 0;
          while (m.negotiation && guardN++ < 8) {
            if (m.negotiation.stage === 'fee') {
              if (m.negotiation.counter !== null && rng.chance(0.6)) acceptCounter(k);
              else offerFee(k, rng.pick([0.75, 0.85, 0.95, 1]), rng);
            } else offerContract(k, rng.pick([0.9, 1, 1.15]), 3, rng.pick(['starter', 'rotation'] as const), rng);
            if (m.negotiation && m.negotiation.tone === 'bad' && m.negotiation.message.includes('insuffisant')) m.negotiation = null;
            if (m.negotiation && m.negotiation.message.includes('Masse salariale')) m.negotiation = null;
          }
        }
        signedMine = m.news.filter((x) => x.mine && x.to === a.club!.clubId && x.kind !== 'return').length;
        const young = a.club.squad.find((p) => p.age <= 20 && !p.starter && !p.loanFrom);
        if (young && rng.chance(0.5) && loanOutPlayer(k, young.id, rng).includes('prêté')) loans++;
      }
      for (const b of [...m.bids]) {
        bidsSeen++;
        respondBid(k, b.id, rng.pick(['accept', 'refuse', 'counter'] as const), rng);
      }
      if (wageBill(a.club) > m.wageBudget * 1.6) wageErrors++;
    }
    // Environ un match sur trois en direct (championnat et coupes), avec changements et consignes
    if (!coach.event && a.club && pendingLiveMatches(a).length > 0 && rng.chance(0.4)) {
      for (const m of pendingLiveMatches(a)) {
        startCoachLive(k, rng, { kind: m.kind, cupIndex: m.cupIndex });
        const live = coach.live;
        if (!live) {
          liveErrors++;
          break;
        }
        coachLiveChange(k, { type: 'pressing', value: true }, 20, rng);
        coachHalftime(k, rng.pick(['keep', 'push', 'protect', 'rally', 'calm'] as const), rng);
        const bench = a.club.squad.find((p) => !live.onPitch!.includes(p.id) && p.injuredWeeks === 0 && !live.sentOff!.includes(p.id));
        const out = live.onPitch![live.onPitch!.length - 1];
        if (bench && out) coachLiveChange(k, { type: 'sub', outId: out, inId: bench.id }, 62, rng);
        coachLiveChange(k, { type: 'mentality', value: rng.pick(['attacking', 'defensive', 'balanced'] as const) }, 75, rng);
        finalizeCoachLive(k, rng);
        const goals = live.events.filter((e) => e.kind === 'goal' && e.side === 'me').length;
        if (live.phase !== 'full' || goals !== live.myGoals || (live.subs?.length ?? 0) > 5 || (bench && out && !live.events.some((e) => e.kind === 'sub'))) liveErrors++;
        if (live.kind !== 'league' && live.myGoals === live.oppGoals && !live.pens) liveErrors++;
        if (live.pens) shootouts++;
        if (Object.keys(live.ratings ?? {}).length < 11) liveErrors++;
        lives++;
        if (m.kind !== 'league') cupLives++;
        closeCoachLive(k);
      }
    }
  });
  const coach = ac.coach!;
  console.log(`  Bilan : ${coach.stats.matches} matchs, ${coach.stats.wins}V ${coach.stats.draws}N ${coach.stats.losses}D · réputation ${coach.reputation} · cohésion ${Math.round(coach.cohesion)} · staff ${JSON.stringify(coach.staff)} · compétences ${JSON.stringify(coach.skills)}`);
  console.log(`  ${events} événements (${[...kinds].join(', ')}), ${lives} matchs en direct · distinctions : ${coach.awards.join(' | ') || '—'}${coach.national ? ` · sélectionneur ${coach.national.nation} (${coach.national.tournaments.join(', ') || 'aucun tournoi'})` : ''}`);
  check('statistiques d\'entraîneur tenues', coach.stats.matches > 20 && coach.stats.wins + coach.stats.draws + coach.stats.losses === coach.stats.matches);
  check('événements du vestiaire', events > 3);
  check('matchs en direct joués', lives > 3);
  check('matchs de coupe joués en direct', cupLives > 0);
  check('matchs en direct cohérents (score, changements, notes, t.a.b.)', liveErrors === 0);
  console.log(`  ${lives} matchs en direct dont ${cupLives} en coupe, ${shootouts} séance(s) de tirs au but`);
  check('aucun match en direct bloqué', !coach.live || coach.live.phase === 'full');
  check('bilan de la semaine tenu', !!coach.lastWeek && coach.lastWeek.year >= ac.year - 1);
  {
    const L = coach.ledger;
    const st = coach.stats;
    const comp = L ? L.byComp.league.matches + L.byComp.cup.matches + L.byComp.europe.matches : -1;
    const h2h = L ? Object.values(L.h2h).reduce((a, h) => a + h.p, 0) : -1;
    const wins = L ? L.byComp.league.wins + L.byComp.cup.wins + L.byComp.europe.wins : -1;
    check('carnet de statistiques créé', !!L);
    check(`carnet cohérent (compétitions ${comp}, dom./ext. ${L ? L.home.matches + L.away.matches : -1}, face-à-face ${h2h} = ${st.matches})`, comp === st.matches && h2h === st.matches && wins === st.wins && !!L && L.home.matches + L.away.matches === st.matches);
    check('journal des matchs tenu', !!L && L.log.length === Math.min(st.matches, 400) && L.log.every((m) => m.gf >= 0 && m.ga >= 0));
    check('saisons enregistrées', !!L && L.seasons.length >= ac.seasonsManaged && L.seasons.every((x) => x.rank >= 1 && x.rank <= x.teams));
    check('joueurs suivis (apparitions, notes)', !!L && Object.keys(L.players).length >= 18 && Object.values(L.players).every((r) => r.rN === r.apps && r.goals >= 0));
    const goalsLedger = L ? Object.values(L.players).reduce((a, r) => a + r.goals, 0) : -1;
    check(`buts des joueurs = buts marqués (${goalsLedger}/${st.goalsFor})`, goalsLedger <= st.goalsFor && goalsLedger >= st.goalsFor * 0.95);
    check('records et séries', !!L && L.best.unbeaten >= L.best.win && (!L.bestWin || L.bestWin.gf > L.bestWin.ga));
    const rivals = ac.rivals ?? {};
    const leagueIds = ac.league ? ac.league.clubIds.filter((id) => id !== ac.club?.clubId) : [];
    check(`entraîneurs adverses (${Object.keys(rivals).length})`, leagueIds.every((id) => !!rivals[id] && rivals[id]!.rating >= 1 && rivals[id]!.rating <= 10));
    const duels = L?.duels ? Object.values(L.duels).reduce((a, d) => a + d.p, 0) : 0;
    check(`duels d'entraîneurs comptés (${duels}/${st.matches})`, duels === st.matches);
    const names = leagueIds.map((id) => rivals[id]?.name);
    check('noms d\'entraîneurs uniques dans le championnat', new Set(names).size === names.length);
    check('ton club n\'a pas d\'entraîneur adverse', !ac.club || !rivals[ac.club.clubId]);
    const sample = leagueIds[0];
    if (sample) {
      const before = rivalBonus(ac, sample);
      coach.difficulty = 'hard';
      const hard = rivalBonus(ac, sample);
      coach.difficulty = 'easy';
      const easy = rivalBonus(ac, sample);
      coach.difficulty = 'normal';
      check('la difficulté pèse sur les adversaires', hard > before && before > easy);
    }
    const changes = c.afterCareer!.log?.filter?.((x: { text: string }) => x.text.includes('🔄') || x.text.includes('👋')).length ?? 0;
    console.log(`  Bancs : ${changes} changement(s) d'entraîneur annoncés`);
    if (L) console.log(`  Carnet : ${L.seasons.length} saison(s), ${Object.keys(L.players).length} joueurs, ${Object.keys(L.h2h).length} adversaires, série record ${L.best.win} V / ${L.best.unbeaten} invaincu, ${L.cleanSheets} clean sheets, ${L.transfers.in} achats`);
  }
  {
    const m = ac.mercato;
    const news = m?.news ?? [];
    console.log(`  Mercato : ${negotiations} négociations, ${signedMine} arrivées, ${bidsSeen} offres reçues, ${loans} prêt(s), ${news.length} transferts dans l'actualité, masse ${ac.club ? wageBill(ac.club) : 0}/${m?.wageBudget ?? 0}`);
    console.log(`  Marché des entraîneurs : ${poachOffers} offre(s) de débauchage, ${poached} acceptée(s), ${ac.coachPool?.length ?? 0} entraîneur(s) sans club`);
    check('débauchage en cours de saison cohérent', poachErrors === 0);
    check('vivier d\'entraîneurs sans club', (ac.coachPool ?? []).every((r) => r.rating >= 1 && r.rating <= 10));
    check('mercato initialisé', !!m && m.wageBudget > 0);
    check('négociations menées à terme', negotiations > 0 && signedMine > 0);
    check('offres reçues pour tes joueurs', bidsSeen > 0);
    check('actualité du mercato (transferts adverses)', news.some((x) => !x.mine));
    check('masse salariale tenue', wageErrors === 0);
    check('aucune négociation hors fenêtre', !m?.negotiation || windowInfo(ac).open);
    check('prêtés rentrés en fin de saison', !ac.club || ac.week > 1 || ac.club.squad.every((p) => !p.loanFrom));
  }
  console.log(`  Presse : ${pressHeld} conférence(s) · Formation : ${ac.academy?.prospects.length ?? 0} jeunes, ${promoted} promu(s), ${ac.academy?.graduates ?? 0} formé(s) au club · remplaçants utilisés : ${maxSeasonSubs}`);
  console.log(`  Vestiaire : ${talks} entretien(s), ${camps} stage(s), ${plans} plan(s) individuel(s), ${wantsOutSeen.size} joueur·saison(s) avec demande de départ`);
  console.log(`  Direction : ${boardAsks} demande(s), ${boardYes} acceptée(s), ${worksDone} chantier(s) livré(s), ${rushes} retour(s) anticipé(s), derbies ${JSON.stringify(ac.coach?.derbies ?? null)}`);
  console.log(`  Recrutement : ${missions} mission(s), jusqu'à ${reportsSeen} rapport(s) · distinctions : ${coach.monthAwards ?? 0} entraîneur du mois, dernier joueur du mois ${coach.lastPlayerOfMonth?.name ?? '—'}, ${coach.clubAwards?.length ?? 0} palmarès de saison`);
  console.log(`  Contrats : ${renewOffers} offre(s), ${renewals} prolongation(s), effectif minimal ${minSquad} · bilan ${ac.coach?.review ? `${ac.coach.review.year} note ${ac.coach.review.grade} (${ac.coach.review.rank}e, ${ac.coach.review.departures.length} départs)` : '—'}`);
  check('prolongations négociées', renewOffers > 2 && renewals > 0);
  check('bilan de saison', !!ac.coach?.review && ac.coach.review.teams > 0);
  check('effectif jamais trop court', minSquad >= 16);
  check('missions de recrutement', missions > 3 && reportsSeen > 0 && reportsSeen <= 10);
  check('joueur du mois et trophées du club', !!coach.lastPlayerOfMonth && (coach.clubAwards?.length ?? 0) >= seasons - 1);
  check('demandes à la direction cohérentes', boardAsks > 3 && boardYes > 0 && boardErrors === 0);
  check('retours anticipés de blessure', rushes > 0);
  check('entretiens individuels', talks > 10 && talkErrors === 0);
  check('stages de présaison', camps >= seasons - 1);
  check('plans individuels', plans > 0);
  check('statuts et temps de jeu suivis', !ac.club || ac.club.squad.some((p) => p.playtime !== undefined) || ac.week <= 3);
  check('conférences de presse tenues', pressHeld > 0 && pressErrors === 0);
  check('centre de formation cohérent', !!ac.academy && academyErrors === 0 && promoted > 0);
  check('les remplaçants jouent aussi', maxSeasonSubs >= 3);
  check('condition physique bornée', !ac.club || ac.club.squad.every((p) => (p.fitness ?? 100) >= 20 && (p.fitness ?? 100) <= 100));
  const json = serializeCareer(c);
  check('relecture de la sauvegarde (entraîneur)', parseSave(json).career.afterCareer?.coach?.stats.matches === coach.stats.matches);
  console.log('  Historique :', ac.history.map((h) => `${h.year} ${h.label} ${h.detail}`).join(' | '));
  console.log('  Trophées :', ac.trophies.join(', ') || '—', '| salaire cumulé', c.finances.balance.toLocaleString('fr-FR'));
  check('saisons d\'entraîneur jouées', ac.seasonsManaged >= seasons - 1);
  check('classement complet', !ac.league || ac.league.table.every((r) => r.played <= ac.league!.rounds));
}

// --- Coupes d'Europe (phase de groupes, aller-retour)
{
  console.log('\n▶ Coupes d\'Europe');
  let groupsOk = 0;
  let koLegs = 0;
  let errors = 0;
  let livePens = 0;
  let repeats = 0;
  for (const seed of [21, 22, 23, 24, 25, 26, 27, 28]) {
    const rng = new Rng(seed);
    const c = retiredCareer(seed, 1_000_000, 4);
    beginAfterCareer(c, 'coach', rng);
    const a = c.afterCareer!;
    a.jobOffers = [{ clubId: 'psg', leagueId: getClub('psg').leagueId, youth: false }];
    takeCoachJob(c, 0, rng);
    const eu = () => a.cups.find((x) => x.kind === 'europe');
    if (!eu() || eu()!.format !== 'groups' || eu()!.weeks.length !== 13 || new Set(eu()!.weeks).size !== 13) errors++;
    const cup = eu()!;
    let guard = 0;
    while (a.week < a.seasonWeeks && guard++ < 80) {
      c.pendingEvents = [];
      if (a.coach) a.coach.event = null;
      for (const m of pendingLiveMatches(a)) {
        if (m.kind !== 'europe' || !rng.chance(0.35)) continue;
        startCoachLive(c, rng, { kind: m.kind, cupIndex: m.cupIndex });
        const live = a.coach!.live;
        if (!live) continue;
        finalizeCoachLive(c, rng);
        if (live.pens && (m.round.startsWith('Groupe') || m.round.includes('aller'))) errors++;
        if (live.pens) livePens++;
        closeCoachLive(c);
      }
      advanceAfterCareer(c, rng);
      if (cup.round > 6 && cup.group && cup.group.table.some((r) => r.p !== 6)) errors++;
    }
    // Jamais deux fois le même adversaire en élimination directe (Europe et coupes nationales).
    for (const k of a.cups) {
      const ko = k.results.filter((r) => !r.startsWith('Groupe') && !r.startsWith('Phase') && !r.includes('(retour)')).map((r) => r.split(' contre ').pop());
      if (new Set(ko).size !== ko.length) {
        repeats++;
        console.log('  ! adversaire répété :', k.name, ko.join(', '));
      }
    }
    if (cup.results.some((r) => r.startsWith('Phase de groupes'))) groupsOk++;
    if (cup.results.some((r) => r.includes('(retour)') && r.includes('cumul'))) koLegs++;
    if (cup.results.some((r) => (r.startsWith('Groupe') || r.includes('(aller)')) && r.includes('t.a.b.'))) errors++;
    console.log(`  graine ${seed} : ${cup.results.length} résultats · ${cup.results.slice(6).join(' ; ') || '—'}${cup.won ? ' · VAINQUEUR' : ''}`);
  }
  check('phase de groupes jouée', groupsOk === 8);
  check('aucun adversaire retiré deux fois en élimination directe', repeats === 0);
  check('tours à élimination en aller-retour', koLegs >= 1);
  check(`coupes d'Europe cohérentes (pas de t.a.b. en poule ni à l'aller, ${livePens} séance(s))`, errors === 0);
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
  const o = ac.owner!;
  check('profil de président créé', !!o);
  check('vrai effectif au rachat', ac.club!.squad.length >= 22);
  check('entraîneur en place et sponsors', !!o.coach && o.sponsors.length === 3);
  check('candidats entraîneurs', o.coachCandidates.length === 4);
  hireOwnerCoach(c, 2);
  check('nouvel entraîneur embauché', !!o.coach && o.coach.contractYears >= 2);
  const startStrength = ac.club!.strength;
  const startValue = clubValuation(ac);
  const kinds = new Set<string>();
  let events = 0;
  let buys = 0;
  let upgrades = 0;
  let sponsorsSigned = 0;
  runSeasons(c, rng, (k) => {
    const a = k.afterCareer!;
    const ow = a.owner;
    if (!a.club || !ow) return;
    // Décisions de président : on varie les réponses
    let g = 0;
    while (ow.event && g++ < 3) {
      kinds.add(ow.event.kind);
      events++;
      const opts = ow.event.options;
      const opt = ow.event.kind === 'investor' ? 'refuse' : opts[rng.int(0, opts.length - 1)]!.id;
      answerOwnerEvent(k, opt, rng);
    }
    if (!k.afterCareer?.club) return;
    if (a.week === 2) {
      for (const off of [...ow.sponsorOffers]) if (ow.sponsorOffers.some((x) => x.id === off.id)) {
        signSponsor(k, off.id);
        sponsorsSigned++;
      }
      if (!ow.building) {
        const f = (['training', 'academy', 'medical', 'scouting', 'commercial'] as const).find((x) => ow.facilities[x] < 5);
        if (f && upgradeFacility(k, f).startsWith('Chantier')) upgrades++;
      }
      while (ow.skillPoints > 0) spendOwnerSkill(k, rng.pick(['negotiation', 'marketing', 'vision', 'charisma'] as const));
    }
    if (transferWindowOpen(a) && a.club.balance > 20_000_000 && a.club.market.length > 0 && a.week % 2 === 0) {
      const best = [...a.club.market].sort((x, y) => y.gen - x.gen)[0]!;
      if (ownerBid(k, best.id, 0.9, rng).includes('signe')) buys++;
    }
    if (a.week === 3 && ow.listed.length === 0) {
      const old = [...a.club.squad].sort((x, y) => y.age - x.age)[0];
      if (old) toggleListed(k, old.id);
    }
  });
  const club = ac.club!;
  console.log(`  ${getClub(club.clubId).name} : force ${startStrength} → ${club.strength}, trésorerie ${club.balance.toLocaleString('fr-FR')} €, ${ac.league!.name} ${rankOf(ac.league!, club.clubId)}e`);
  console.log(`  Valeur ${startValue.toLocaleString('fr-FR')} → ${clubValuation(ac).toLocaleString('fr-FR')} € · popularité ${Math.round(o.popularity)} · réputation ${o.reputation} · ${o.stats.wins}V/${o.stats.matches}`);
  console.log(`  Installations ${JSON.stringify(o.facilities)} · compétences ${JSON.stringify(o.skills)} · distinctions ${o.awards.join(', ') || '—'}`);
  console.log(`  ${events} décisions (${[...kinds].join(', ')}), ${buys} achats, ${upgrades} chantiers, ${sponsorsSigned} sponsors signés`);
  if (o.lastLedger) console.log(`  Dernier exercice : ${ledgerNet(o.lastLedger).toLocaleString('fr-FR')} € (${Object.entries(o.lastLedger).map(([key, v]) => `${key} ${Math.round(v / 1000)}k`).join(', ')})`);
  console.log('  Historique :', ac.history.map((h) => `${h.year} ${h.detail}`).join(' | '));
  check('le club joue ses saisons', ac.history.length >= seasons - 1);
  check('des décisions de président tombent', events >= seasons);
  check('les infrastructures progressent', upgrades >= 1);
  check('le grand livre est tenu', !!o.lastLedger && o.lastLedger.tv > 0 && o.lastLedger.wages < 0);
  check(`effectif cohérent (${club.squad.length})`, club.squad.length >= 18 && club.squad.length <= 32);
  check('valeur du club calculée', clubValuation(ac) > 0);
  // Emprunt et sauvegarde
  takeLoan(c, 0);
  check('emprunt accordé', !!o.loan);
  const round = parseSave(serializeCareer(c));
  check('sauvegarde président relue', round.career.afterCareer?.owner?.facilities.training === o.facilities.training);
  const before = c.finances.balance;
  sellClub(c);
  check('revente du club', !ac.club && c.finances.balance > before && ac.owner!.skills !== undefined);
  // Ancienne sauvegarde : club sans effectif ni profil
  const old = retiredCareer(14, 30_000_000, 0);
  beginAfterCareer(old, 'owner', rng);
  buyClub(old, purchasableClubs(old)[0]!, rng);
  old.afterCareer!.owner = undefined;
  old.afterCareer!.club!.squad = [];
  advanceAfterCareer(old, rng);
  check('ancienne sauvegarde président migrée', !!old.afterCareer!.owner && old.afterCareer!.club!.squad.length >= 22);
}

// --- Agent
{
  const rng = new Rng(3);
  const c = retiredCareer(13, 500_000, 0);
  beginAfterCareer(c, 'agent', rng);
  const ac = c.afterCareer!;
  const pro = ac.agency!.pro!;
  check('agence 2.0 créée', !!pro && pro.objectives.length === 3);
  const kinds = new Set<string>();
  let events = 0;
  let renegos = 0;
  let loans = 0;
  let shops = 0;
  runSeasons(c, rng, (k) => {
    const a = k.afterCareer!.agency!;
    const p2 = a.pro!;
    let g = 0;
    while (p2.event && g++ < 3) {
      kinds.add(p2.event.kind);
      events++;
      answerAgentEvent(k, p2.event.options[0]!.id, rng);
    }
    for (const o of [...a.offers]) answerOffer(k, o.id, o.pushes === 0 && rng.chance(0.5) ? 'push' : 'accept', rng);
    if (k.afterCareer!.week === 2) {
      while (p2.skillPoints > 0) spendAgentSkill(k, rng.pick(['negotiation', 'network', 'scouting', 'charisma'] as const));
      if (k.finances.balance > 400_000 && p2.office < 2) upgradeOffice(k);
      if (k.finances.balance > 100_000) hireAgentStaff(k, rng.pick(['scout', 'lawyer', 'media', 'mentor'] as const));
    }
    for (const cl of [...a.clients]) {
      if (a.actionsLeft <= 1) break;
      const role = clientRole(cl);
      if ((role === 'bench' || role === 'academy') && cl.age <= 21 && !cl.loanFrom && loanClient(k, cl.id, rng).includes('prêté à')) loans++;
      else if ((role === 'star' || role === 'starter') && cl.renegotiated !== k.afterCareer!.year && renegotiate(k, cl.id, rng).includes('prolonge')) renegos++;
      else if (role === 'star' && shopClient(k, cl.id, rng).includes('se positionne')) shops++;
    }
    if (a.clients.length < 9 && a.prospects.length === 0) scoutRegion(k, 'brazil', rng);
    let guardSign = 0;
    while (a.actionsLeft > 0 && a.prospects.length > 0 && a.clients.length < 9 && guardSign++ < 10) {
      const p = [...a.prospects].sort((x, y) => y.scouted - x.scouted)[0]!;
      if (p.scouted < 2) observeProspect(k, p.id);
      else if (k.finances.balance >= p.signingBonus) signProspect(k, p.id, rng);
      else break;
    }
  });
  const a = ac.agency!;
  console.log(`  ${a.name} : ${a.clients.length} clients, ${a.deals} transferts, ${a.earnings.toLocaleString('fr-FR')} € de commissions, réputation ${a.reputation.toFixed(0)}, solde perso ${c.finances.balance.toLocaleString('fr-FR')} €`);
  console.log('  Clients :', a.clients.slice(0, 5).map((x) => `${x.name} ${x.age} ans GEN ${x.gen.toFixed(0)} (${getClub(x.clubId).shortName}, ${x.apps}m ${x.goals}b, note ${x.rating?.toFixed(1)}, ${x.caps} sél.)`).join(' | '));
  console.log(`  ${events} décisions (${[...kinds].join(', ')}), ${renegos} renégociations, ${loans} prêts, ${shops} démarchages · distinctions : ${pro.awards.join(', ') || '—'}`);
  console.log('  Saisons :', pro.history.map((h) => `${h.year} ${Math.round(h.earnings / 1000)}k€/${h.deals}t`).join(' | '), '· compétences', JSON.stringify(pro.skills), '· staff', JSON.stringify(pro.staff));
  check('clients signés', a.clients.length > 0);
  check('commissions perçues', a.earnings > 0);
  check('les clients jouent leurs matchs', a.clients.some((x) => (x.apps ?? 0) > 0) || pro.history.length > 0);
  check('des décisions d\'agent tombent', events >= seasons);
  check('bilans de saison', pro.history.length >= seasons - 1);
  const json = serializeCareer(c);
  check(`sauvegarde < 1 Mo (${(json.length / 1024).toFixed(0)} Ko)`, json.length < 1_000_000);
  check('relecture de la sauvegarde', parseSave(json).career.afterCareer?.agency?.clients.length === a.clients.length);
  // Ancienne sauvegarde : agence sans profil 2.0
  delete ac.agency!.pro;
  for (const cl of ac.agency!.clients) delete cl.apps;
  advanceAfterCareer(c, rng);
  ensureAgency(ac, rng);
  check('ancienne sauvegarde agent migrée', !!ac.agency!.pro && ac.agency!.clients.every((x) => x.apps !== undefined));
}
console.log(`  Vie privée : ${lifeEvents} événements de vie résolus pendant l'après-carrière.`);
check('la vie privée continue après la carrière', lifeEvents > 0);
if (failed > 0) process.exit(1);
