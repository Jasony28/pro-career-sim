// Vérifie rival, mentorat, coach et duo sur une longue carrière : npx tsx scripts/dynasty-test.ts [saisons] [poste]
import { createCareer } from '../src/engine/careerFactory';
import { advanceWeek } from '../src/engine/weekEngine';
import { resolveEvent } from '../src/engine/eventEngine';
import { serializeCareer } from '../src/store/saveManager';
import { Rng } from '../src/engine/random';
import type { Position } from '../src/store/types';

const seasons = Number(process.argv[2] ?? 20);
const position = (process.argv[3] ?? 'BU') as Position;
let career = createCareer({ firstName: 'Test', lastName: 'Dynastie', nationality: 'FRA', secondNationality: null, origin: 'academy', position, preferredFoot: 'right', clubId: 'lyon', seed: 777 });
const rng = new Rng(99);
const startYear = career.clock.year;
let coachChanges = 0;
let presses = 0;
let mentorOffers = 0;
let lastCoach = career.clubStaff.coach;
const t0 = Date.now();
while (!career.retired && career.clock.year < startYear + seasons) {
  for (const ev of [...career.pendingEvents]) {
    if (ev.eventId === 'nemesis_press') presses++;
    if (ev.eventId === 'mentor_offer') mentorOffers++;
    const opt = ev.eventId === 'mentor_offer' ? 'accept' : (ev.options[0]?.id ?? '');
    resolveEvent(career, ev.uid, opt, rng);
  }
  career.plannedActions = [null, null, null];
  career = advanceWeek(career).career;
  if (career.clubStaff.coach !== lastCoach) {
    coachChanges++;
    lastCoach = career.clubStaff.coach;
  }
}
const n = career.nemesis;
console.log(`Saisons jouées : ${career.history.length} | âge ${career.player.age} | retraité ${career.retired}`);
if (n) {
  console.log(`Rival : ${n.firstName} ${n.lastName} (${n.position}) GEN ${n.gen}/${n.potential} — ${n.totals.goals} buts en ${n.totals.matches} matchs, ${n.totals.ballonsDor} BO, retraité ${n.retired}`);
  console.log(`Face-à-face : ${JSON.stringify(n.headToHead)} | déclarations ${n.quotes.length} (presse ${presses})`);
  console.log('Historique rival :', n.history.map((h) => `${h.season}:${h.gen}/${h.goals}b/BO${h.ballonDorRank ?? '-'}`).join(' '));
}
console.log('Mes buts :', career.history.map((h) => `${h.season}:${h.genEnd}/${h.stats.goals}b/BO${h.ballonDorRank ?? '-'}`).join(' '));
console.log(`Coach : ${career.coachSystem}, changements ${coachChanges}, rôles ${JSON.stringify(career.tacticalRoles)}`);
console.log(`Duo : ${career.duo.partnerName} alchimie ${career.duo.chemistry.toFixed(0)} (${career.duo.matchesTogether} matchs)`);
console.log(`Mentorat : offres ${mentorOffers}, ${career.mentee ? `${career.mentee.firstName} GEN ${career.mentee.gen.toFixed(1)} séances ${career.mentee.sessions} trait ${career.mentee.inheritedTrait} explosé ${career.mentee.exploded}` : 'aucun'}`);
console.log(`Sauvegarde : ${(serializeCareer(career).length / 1024).toFixed(0)} Ko | ${Date.now() - t0} ms`);
