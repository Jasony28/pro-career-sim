// Simulation headless d'une carrière (équilibrage) : npx tsx scripts/simulate.ts [saisons] [origine] [poste] [club]
import { createCareer } from '../src/engine/careerFactory';
import { advanceWeek } from '../src/engine/weekEngine';
import { computeGen } from '../src/engine/progression';
import { serializeCareer } from '../src/store/saveManager';
import { leaguePosition, clubLeagueId } from '../src/engine/world';
import type { Origin, Position } from '../src/store/types';
import { resolveEvent } from '../src/engine/eventEngine';
import { acceptTerms, finalizeAgreedOffer } from '../src/engine/mercato';
import { getClub } from '../src/data/clubs';
import { Rng } from '../src/engine/random';

const seasons = Number(process.argv[2] ?? 3);
const origin = (process.argv[3] ?? 'academy') as Origin;
const position = (process.argv[4] ?? 'BU') as Position;
const clubId = process.argv[5] ?? 'lyon';

let career = createCareer({
  firstName: 'Test',
  lastName: 'Joueur',
  nationality: 'FRA',
  secondNationality: null,
  origin,
  position,
  preferredFoot: 'right',
  clubId,
  seed: 12345,
});
const t0 = Date.now();
let injuries = 0;
const pick = new Rng(4242);
const log: string[] = [];
const nat = process.argv[6] ?? 'FRA';
career.player.nationality = nat;
for (let s = 0; s < seasons && !career.retired; s++) {
  const year = career.clock.year;
  while (career.clock.year === year && !career.retired) {
    const tired = career.player.gauges.energy < 45 || career.player.injury !== null;
    career.plannedActions = tired ? [{ id: 'rest_physio', param: null }, { id: 'train_mental', param: null }, null] : [{ id: 'train_position', param: null }, { id: 'train_technique', param: null }, { id: 'rest_physio', param: null }];
    const res = advanceWeek(career);
    career = res.career;
    injuries += res.report.events.filter((e) => e.text.startsWith('Blessure')).length;
    for (const e of res.report.events) if (/Transfert|BALLON|Ballon|Soulier|Golden|Meilleur|remporte|Coupe du Monde|retraite|carrière à|Ligue des Champions : vainq|Transfert/.test(e.text)) log.push(`${career.clock.year}-S${res.report.week}: ${e.text}`);
    let guard = 0;
    while (career.pendingEvents.length > 0 && guard++ < 10) {
      const ev = career.pendingEvents[0]!;
      const opt = ev.eventId === 'dual_nationality' ? ev.options[0]! : pick.pick(ev.options);
      const text = resolveEvent(career, ev.uid, opt.id, pick);
      if (['dual_nationality', 'transfer_blocked'].includes(ev.eventId)) log.push(`${career.clock.year}-S${career.clock.week}: [${ev.eventId}] ${opt.label} → ${text}`);
    }
    for (const o of career.offers.filter((x) => x.status === 'open')) {
      const better = o.kind === 'extension' || getClub(o.clubId).prestige > getClub(career.clubId).prestige + 5 || o.kind === 'loan';
      if (better && pick.chance(0.5)) {
        const agreed = acceptTerms(o);
        career.offers = career.offers.map((x) => (x.id === o.id ? agreed : x));
        for (const e of finalizeAgreedOffer(career, o.id, pick)) log.push(`${career.clock.year}-S${career.clock.week}: ${e.text}`);
        break;
      }
    }
  }
  const h = career.history[career.history.length - 1];
  if (h) {
    const st = h.stats;
    console.log(
      `${h.season} | âge ${h.age} | ${h.clubId} (${h.leagueId}) pos ${h.leaguePosition} | GEN ${h.genStart}→${h.genEnd} | ` +
        `MJ ${st.appearances} tit ${st.starts} min ${st.minutes} | B ${st.goals} PD ${st.assists} | note ${(st.ratingSum / Math.max(1, st.ratedMatches)).toFixed(2)} | ` +
        `valeur ${(h.marketValue / 1e6).toFixed(1)}M | statut ${career.player.squadStatus} | pot ${career.player.potential} | ${h.awards.join(',')}`,
    );
  }
}
console.log(log.slice(0, 60).join('\n'));
console.log('Sélections:', JSON.stringify(career.national), '| sponsors', career.sponsors.length, '| trophées', career.trophies.map((t) => t.name + ' ' + t.season).join(', '));
console.log('Blessures:', injuries, '| traits:', career.player.traits.join(','), '| solde', Math.round(career.finances.balance));
console.log('GEN finale', computeGen(career.player.attributes, career.player.position), '| ligue', clubLeagueId(career, career.clubId), 'pos', leaguePosition(career, career.clubId));
console.log('Taille sauvegarde :', Math.round(serializeCareer(career).length / 1024), 'Ko | durée', Date.now() - t0, 'ms');
import { legendScore, legendTitle } from '../src/engine/awards';
for (const h of career.history) if (h.ballonDorRank) console.log('BdO', h.season, h.ballonDorRank);
console.log('Retraité:', career.retired, '| âge', career.player.age, '| légende', legendScore(career), legendTitle(legendScore(career)));
console.log('Legacy:', JSON.stringify(career.legacy));
