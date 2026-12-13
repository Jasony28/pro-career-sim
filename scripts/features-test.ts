// Vérifie les fonctionnalités v3.1 (primes, Europe à 36, buteurs, objectifs, actions spéciales,
// événements en chaîne, moments clés, coéquipiers, réseaux sociaux) : npx tsx scripts/features-test.ts
import { createCareer } from '../src/engine/careerFactory';
import { advanceWeek } from '../src/engine/weekEngine';
import { resolveEvent } from '../src/engine/eventEngine';
import { defaultBonuses, demandExcess, negotiate } from '../src/engine/mercato';
import { europeField, LEAGUE_PHASE_SIZE, tickEuropeTables, europeTable } from '../src/engine/europe';
import { generateObjectives } from '../src/engine/objectives';
import { applySpecialAction, specialLockReason } from '../src/engine/specialActions';
import { autoFinish, buildMoment, createLiveMatch, requestSubstitution, resolveMoment } from '../src/engine/matchEngine';
import { ensureTeammates, inviteTeammate } from '../src/engine/socialWorld';
import { findEvent } from '../src/data/events';
import { parseSave, serializeCareer } from '../src/store/saveManager';
import { Rng } from '../src/engine/random';
import type { TransferOffer } from '../src/store/types';
import { compareVersions, planUpdate } from '../src/native/versioning';

let failed = 0;
const check = (label: string, ok: boolean, detail = ''): void => {
  console.log(`${ok ? '✔' : '✘'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed++;
};

const rng = new Rng(2024);
let career = createCareer({ firstName: 'Test', lastName: 'Fonctions', nationality: 'FRA', secondNationality: null, origin: 'academy', position: 'BU', preferredFoot: 'right', clubId: 'lyon', seed: 31337 });

// --- Primes de performance négociables
const wage = 20_000;
const offer: TransferOffer = {
  id: 'of-test', kind: 'transfer', clubId: 'lyon', fee: 1_000_000,
  terms: { weeklyWage: wage, years: 3, signingBonus: 50_000, releaseClause: null, role: 'Titulaire', bonuses: defaultBonuses(wage) },
  limits: { maxWage: 25_000, maxYears: 4, minYears: 2, maxBonus: 100_000, minClause: 0, bestRole: 'Titulaire', maxPerf: 1.5 },
  patience: 100, expires: 999_999, status: 'open', pitch: '', log: [], rounds: 0,
};
const base = defaultBonuses(wage);
check('primes standard dans les limites', demandExcess(offer, offer.terms) === 0);
const greedy = { ...offer.terms, bonuses: { goal: base.goal * 4, assist: base.assist * 4, cleanSheet: base.cleanSheet * 4 } };
check('primes excessives refusées', demandExcess(offer, greedy) > 0);
const counter = negotiate(career, offer, greedy, new Rng(5));
check('contre-proposition sur les primes', counter.outcome !== 'accepted' && (counter.offer.terms.bonuses?.goal ?? 0) >= base.goal);

// --- Simulation de 2 saisons (événements résolus automatiquement)
let sawChain = false;
let sawObjectiveText = false;
const startYear = career.clock.year;
while (career.clock.year < startYear + 2 && !career.retired) {
  for (const ev of [...career.pendingEvents]) {
    if (ev.eventId.startsWith('chain_')) sawChain = true;
    resolveEvent(career, ev.uid, ev.options[0]?.id ?? '', rng);
  }
  const res = advanceWeek(career);
  career = res.career;
  if (res.report.events.some((e) => e.text.includes('Objectif'))) sawObjectiveText = true;
}
check('saisons simulées sans erreur', career.history.length >= 2, `${career.history.length} saisons`);

// --- Mises à jour de l'APK
const remote = { version: '1.3.0', bundle: '1.3.0-abc1234', bundleUrl: 'https://x/ota.zip', minNative: '1.2.0', apkUrl: 'https://x/app.apk' };
check('versions comparées numériquement', compareVersions('1.10.0', '1.9.3') > 0 && compareVersions('1.2.0', '1.2') === 0);
check('nouveau contenu → téléchargement du paquet', planUpdate(remote, { bundle: '1.2.0-cb5bec2', native: '1.2.0', version: '1.2.0' }) === 'bundle');
check('même contenu → rien à faire', planUpdate(remote, { bundle: '1.3.0-abc1234', native: '1.2.0', version: '1.2.0' }) === 'none');
check('APK trop ancien → proposer le nouvel APK', planUpdate({ ...remote, minNative: '1.4.0' }, { bundle: '1.2.0-cb5bec2', native: '1.2.0', version: '1.2.0' }) === 'apk');
check('site plus ancien que l\'APK → pas de retour en arrière', planUpdate({ ...remote, version: '1.2.0', bundle: '1.2.0-old' }, { bundle: '1.2.1-new', native: '1.2.0', version: '1.2.1' }) === 'none');
check('sans paquet publié → rien', planUpdate({ ...remote, bundleUrl: undefined }, { bundle: 'x', native: '1.2.0', version: '1.2.0' }) === 'none');

// --- Cérémonie annuelle
const cer = career.ceremonies?.at(-1);
check('cérémonie archivée chaque saison', (career.ceremonies?.length ?? 0) >= 2, `${career.ceremonies?.length ?? 0}`);
check('Ballon d\'Or : top 10', !!cer && cer.ballonDor.length === 10);
check('prix individuels décernés', !!cer && cer.awards.length >= 3 && cer.awards.every((a) => a.nominees.some((n) => n.name === a.winner.name)));
check('équipe type complète (4-3-3)', !!cer && cer.teamOfYear.length === 11);
check('club et entraîneur de l\'année', !!cer?.clubOfYear && !!cer.coachOfYear && cer.champions.length >= 5);
check('cérémonie en attente d\'affichage', career.pendingCeremony === cer?.season);
const passerAward = cer?.awards.find((a) => a.id === 'assist');
check('meilleur passeur hors gardiens', !passerAward || passerAward.winner.position !== 'G');

// --- Europe : phase de ligue à 36
const field = europeField(career.world, 'ucl');
check('phase de ligue à 36 clubs', field.length === LEAGUE_PHASE_SIZE && new Set(field).size === LEAGUE_PHASE_SIZE, `${field.length}`);
const probe = structuredClone(career);
probe.clock.week = 30;
tickEuropeTables(probe, new Rng(9));
const table = europeTable(probe, 'ucl');
check('6 journées européennes jouées', table.round === 6, `J${table.round}`);
check('points cohérents (36 × 6 matchs)', table.rows.reduce((s, r) => s + r.played, 0) === 36 * 6, `${table.rows.reduce((s, r) => s + r.played, 0)}`);

// --- Buteurs simulés
const scorers = career.world.squadScorers?.players ?? [];
check('joueurs clés générés pour chaque club', scorers.length >= Object.keys(career.world.membership).length * 3, `${scorers.length}`);
check('des buts sont attribués', scorers.some((p) => p.goals > 0));

// --- Objectifs du coach
const objectives = generateObjectives(career);
check('objectifs fixés par le coach', objectives.length >= 2 && objectives.every((o) => o.target > 0));
check('objectifs suivis en saison', !!career.objectives && career.objectives.list.length > 0);
console.log(`  (message d'objectif vu : ${sawObjectiveText ? 'oui' : 'non'})`);

// --- Actions spéciales
const special = structuredClone(career);
special.player.gauges.reputation = 60;
special.flags.legend_last = -100;
check('séance avec une légende disponible', specialLockReason(special, 'legend_session') === null);
const res = applySpecialAction(special, 'legend_session', new Rng(1), {});
check('séance avec une légende appliquée', res.tone === 'good' && specialLockReason(special, 'legend_session') !== null);

// --- Événements en chaîne
check('arc en chaîne déclaré', !!findEvent('chain_rumor') && !!findEvent('chain_coach_clash') && !!findEvent('chain_transfer_push') && !!findEvent('new_coach_meeting'));
console.log(`  (arc déclenché pendant la simulation : ${sawChain ? 'oui' : 'non'})`);

// --- Moments clés du match
const fixture = career.season.fixtures.find((f) => f.kind === 'league') ?? career.season.fixtures[0]!;
let live = createLiveMatch(career, fixture, { kind: 'start', minutes: 90 }, new Rng(77));
for (const type of ['draw_penalty', 'card_management', 'halftime'] as const) {
  const moment = buildMoment(career, live, type);
  check(`moment « ${type} » construit`, moment.options.length >= 3 && moment.options.every((o) => o.prob > 0 && o.prob <= 1));
  const resolved = resolveMoment(career, { ...live, pending: moment }, moment.options[0]!.id);
  check(`moment « ${type} » résolu`, resolved.pending === null || resolved.pending.type === 'penalty_kick');
}
live = { ...live, minute: 60, energy: 25 };
const sub = requestSubstitution(live);
check('demande de changement', !sub.onPitch && sub.exitMinute === 60);
const full = autoFinish(career, createLiveMatch(career, fixture, { kind: 'start', minutes: 90 }, new Rng(78)));
check('match complet avec causerie de mi-temps', full.finished && full.halftimeDone === true);

// --- Coéquipiers et réseaux sociaux
const mates = ensureTeammates(career, rng);
check('5 coéquipiers nommés', mates.length === 5 && mates.every((t) => t.name.length > 3));
const beforeRel = mates[0]!.relation;
career.finances.balance = Math.max(career.finances.balance, 10_000);
inviteTeammate(career, mates[0]!.id, rng);
check('dîner : relation en hausse', mates[0]!.relation > beforeRel);
check('fil presse & réseaux alimenté', (career.socialFeed?.length ?? 0) > 0, `${career.socialFeed?.length ?? 0} publications`);

// --- Sauvegarde : aller-retour
const round = parseSave(serializeCareer(career)).career;
check('sauvegarde aller-retour', round.teammates?.list.length === 5 && !!round.world.europeTables && !!round.objectives);
console.log(`Taille de la sauvegarde : ${(serializeCareer(career).length / 1024).toFixed(0)} Ko`);

if (failed > 0) {
  console.log(`${failed} vérification(s) en échec`);
  process.exit(1);
}
console.log('Toutes les vérifications passent.');
