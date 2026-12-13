import { sharedRng } from './league';
import type { Career, ReportTone, Rival, SeasonRecord } from '../store/types';
import { getClub } from '../data/clubs';
import { getAgent } from '../data/agents';
import { getStaff } from '../data/investments';
import { getLeague } from '../data/leagues';
import { emptySeasonStats } from './careerFactory';
import { generateSeason } from './calendar';
import { pushMessage } from './inbox';
import { annualPhysicalDecline, ATTRIBUTE_CATEGORY, ATTRIBUTE_KEYS, computeGen } from './progression';
import { clamp, Rng } from './random';
import { generateRivals, SQUAD_STATUS_ORDER, statusToContractRole } from './squad';
import { seasonLabel } from './time';
import { contractYearsLeft, marketValue, referenceWeeklyWage, roundMoney } from './transferEngine';
import { clubLeagueId, endWorldSeason, leagueClubIds, leaguePosition } from './world';
import { retireCareer, seasonAwards } from './awards';
import { endSeasonNemesis } from './nemesis';
import { endSeasonMentee } from './mentorship';
import { installNewCoach } from './tactics';
import { endSeasonAcademy, grantTributes } from './legacy';
import { endSeasonScenario } from './scenarios';
import { simulateEuropeWinners } from './europe';
import { returnFromLoan } from './mercato';
import { evaluateSponsors } from './eventEngine';
import { yearlyInvestmentReturns } from './wealth';
import { yearlyLife } from './life';

type SeasonEvent = { text: string; tone: ReportTone };

/** Fait vieillir et évoluer les concurrents, remplace ceux qui partent. */
function evolveRivals(career: Career, rng: Rng, events: SeasonEvent[]): void {
  const club = getClub(career.clubId);
  const kept: Rival[] = [];
  for (const r of career.rivals) {
    r.age++;
    const delta = r.age <= 24 ? rng.int(1, 3) : r.age <= 29 ? rng.int(-1, 1) : rng.int(-3, -1);
    r.gen = clamp(r.gen + delta, 40, 95);
    r.injuredWeeks = 0;
    r.form = rng.int(50, 70);
    const leaves = r.age >= 34 || rng.chance(0.15) || r.gen < club.avgGen - 10;
    if (leaves) events.push({ text: `${r.firstName} ${r.lastName} quitte le club.`, tone: 'neutral' });
    else kept.push(r);
  }
  const target = club.prestige >= 60 ? 2 : Math.max(1, kept.length);
  if (kept.length < target) {
    const recruits = generateRivals(club, career.player.position, rng).slice(0, target - kept.length);
    for (const r of recruits) events.push({ text: `Le club recrute ${r.firstName} ${r.lastName} (GEN ${r.gen}) à ton poste.`, tone: 'bad' });
    kept.push(...recruits);
  }
  career.rivals = kept.sort((a, b) => b.gen - a.gen);
}

/** Évolution du potentiel selon le temps de jeu, les notes et les installations. */
function adjustPotential(career: Career, rng: Rng, events: SeasonEvent[]): void {
  const { player, seasonStats: s } = career;
  const leagueMatches = career.season.fixtures.filter((f) => f.kind === 'league').length || 34;
  const share = s.minutes / (leagueMatches * 90);
  const avg = s.ratedMatches > 0 ? s.ratingSum / s.ratedMatches : 6;
  let delta = 0;
  if (player.age <= 24) {
    if (share >= 0.6 && avg >= 6.8) delta += rng.int(1, 2);
    else if (share >= 0.35) delta += rng.int(0, 1);
    else if (share < 0.15) delta -= rng.int(1, 2);
  }
  if (getClub(career.clubId).facilities >= 5 && rng.chance(0.3)) delta += 1;
  if (career.player.discipline < 35) delta -= 1;
  if (delta === 0) return;
  const gen = computeGen(player.attributes, player.position);
  player.potential = clamp(player.potential + delta, Math.max(70, gen), 99);
  events.push({
    text: delta > 0 ? `Ton potentiel progresse (+${delta}).` : `Le manque de temps de jeu freine ton potentiel (${delta}).`,
    tone: delta > 0 ? 'good' : 'bad',
  });
}

function applyAging(career: Career, rng: Rng, events: SeasonEvent[]): void {
  const { player } = career;
  const reduction = career.lifestyle.staff.reduce((s, id) => s + (getStaff(id).effects.declineReduction ?? 0), 0);
  const decline = annualPhysicalDecline(player.age, rng, reduction);
  if (decline.pace + decline.stamina > 0) {
    player.attributes.pace = Math.max(20, player.attributes.pace - decline.pace);
    player.attributes.stamina = Math.max(20, player.attributes.stamina - decline.stamina);
    if (player.age >= 33) player.attributes.agility = Math.max(20, player.attributes.agility - 1);
    player.attributes.vision = Math.min(99, player.attributes.vision + 0.5);
    player.attributes.composure = Math.min(99, player.attributes.composure + 0.5);
    // Usure générale à partir de 33 ans : le physique puis la technique s'érodent
    if (player.age >= 33) {
      const wear = player.age >= 37 ? 2.6 : player.age >= 35 ? 1.8 : 1;
      for (const key of ATTRIBUTE_KEYS) {
        const cat = ATTRIBUTE_CATEGORY[key];
        if (cat === 'mental') continue;
        const loss = Math.max(0, (cat === 'physique' ? wear * 1.5 : wear) * rng.float(0.5, 1.5) - reduction * 0.5);
        player.attributes[key] = Math.max(20, Math.round((player.attributes[key] - loss) * 1000) / 1000);
      }
    }
    events.push({ text: `Déclin physique : Vitesse −${decline.pace}, Endurance −${decline.stamina}. Ton expérience compense en Vision et Sang-froid.`, tone: 'bad' });
  }
}

/** Contrat arrivé à échéance sans transfert : le club propose une prolongation. */
function handleExpiringContract(career: Career, rng: Rng, events: SeasonEvent[]): void {
  const nextYear = career.clock.year + 1;
  if (career.contract.endYear > nextYear) return;
  const club = getClub(career.clubId);
  const gen = computeGen(career.player.attributes, career.player.position);
  const valued = SQUAD_STATUS_ORDER.indexOf(career.player.squadStatus) >= SQUAD_STATUS_ORDER.indexOf('rotation') || career.player.age <= 21;
  const years = valued ? rng.int(2, 3) : 1;
  const wage = Math.max(career.contract.weeklyWage, referenceWeeklyWage({ gen, age: career.player.age + 1, club, wageBoost: getAgent(career.agent).wageBoost }));
  if (career.contract.isLoan && career.contract.parentClubId) return;
  career.contract = {
    ...career.contract,
    weeklyWage: wage,
    startYear: nextYear,
    endYear: nextYear + years,
    signingBonus: roundMoney(wage * 2),
    promisedRole: statusToContractRole(career.player.squadStatus),
  };
  events.push({ text: `${club.name} prolonge ton contrat de ${years} an${years > 1 ? 's' : ''} (${wage.toLocaleString('fr-FR')} €/sem.).`, tone: 'good' });
  pushMessage(career, rng, {
    from: `${career.clubStaff.president} (Président)`,
    category: 'club',
    subject: 'Prolongation de contrat',
    body: `Ton contrat arrivait à échéance. Le club a décidé de te prolonger jusqu'en juin ${nextYear + years} avec un salaire de ${wage.toLocaleString('fr-FR')} € brut par semaine.`,
  });
}

/**
 * Clôture la saison : historique, potentiel, vieillissement, concurrents, contrat,
 * puis génération de la saison suivante. Mutation en place de `career`.
 */
export function endSeason(career: Career, rng: Rng): { events: SeasonEvent[] } {
  const events: SeasonEvent[] = [];
  const { player } = career;
  const gen = computeGen(player.attributes, player.position);
  const year = career.clock.year;

  const record: SeasonRecord = {
    season: year,
    age: player.age,
    clubId: career.clubId,
    leagueId: clubLeagueId(career, career.clubId),
    isLoan: career.contract.isLoan,
    genStart: career.seasonGenStart,
    genEnd: gen,
    stats: { ...career.seasonStats },
    leaguePosition: leaguePosition(career, career.clubId),
    marketValue: marketValue({
      gen,
      age: player.age,
      yearsLeft: contractYearsLeft(career.contract, career.clock),
      leagueId: clubLeagueId(career, career.clubId),
      reputation: player.gauges.reputation,
    }),
    awards: [],
  };
  career.history.push(record);

  // Vainqueurs européens et distinctions individuelles (avant la remise à zéro du monde)
  const euro = simulateEuropeWinners(career.world, rng);
  const europeWinners = {
    ucl: career.flags[`europeWin_${year}`] === 2 ? career.clubId : euro.ucl,
    uel: career.flags[`europeWin_${year}`] === 1 ? career.clubId : euro.uel,
  };
  const awards = seasonAwards(career, rng, europeWinners);
  record.awards.push(...awards.awards);
  record.ballonDorRank = awards.ballonDorRank;
  events.push(...awards.events);

  // Rival de génération et pépite encadrée (avant la remise à zéro des classements)
  const nem = career.nemesis;
  if (nem && !nem.retired) {
    const hisLeague = career.world.standings[clubLeagueId(career, nem.clubId)] ?? [];
    const hisTitle = hisLeague[0]?.clubId === nem.clubId || europeWinners.ucl === nem.clubId;
    for (const text of endSeasonNemesis(career, rng, { his: awards.nemesisRank, mine: awards.ballonDorRank }, hisTitle)) events.push({ text, tone: 'neutral' });
  }
  const menteeNews = endSeasonMentee(career, rng);
  if (menteeNews) events.push({ text: menteeNews, tone: 'good' });
  for (const text of endSeasonAcademy(career, rng)) events.push({ text, tone: 'good' });

  // En ligue entre amis, la fin de saison du monde utilise le hasard commun.
  const world = endWorldSeason(career, career.league ? sharedRng(career, 'season', year) : rng);
  events.push(...world.events);
  if (world.champion) {
    career.trophies.push({ id: rng.id('tr'), name: getLeague(world.myLeagueId).name, season: year, clubId: career.clubId, kind: 'league' });
    record.awards.push(`Champion (${getLeague(world.myLeagueId).name})`);
    player.gauges.reputation = clamp(player.gauges.reputation + 4, 0, 100);
  }
  if (world.promoted) record.awards.push('Promotion');

  const challenge = endSeasonScenario(career);
  if (challenge) events.push({ text: challenge, tone: challenge.startsWith('DÉFI RÉUSSI') ? 'good' : 'bad' });
  if (player.isCaptain) career.counters.captainSeasons++;
  career.world.lastEuropeWinners = europeWinners;
  events.push(...returnFromLoan(career, rng));
  events.push(...evaluateSponsors(career, rng));
  events.push(...yearlyInvestmentReturns(career, rng));
  events.push(...yearlyLife(career, rng));
  adjustPotential(career, rng, events);
  applyAging(career, rng, events);
  evolveRivals(career, rng, events);
  // Retraite forcée à 40 ans, ou quand le corps ne suit plus
  const genNow = computeGen(player.attributes, player.position);
  if (player.age >= 40 || (player.age >= 36 && genNow < 55)) {
    for (const text of grantTributes(career, career.clubId, rng)) events.push({ text, tone: 'good' });
    const legacy = retireCareer(career);
    events.push({ text: `Ton corps a dit stop : fin de carrière à ${player.age} ans. Bilan de Légende : ${legacy.title} (${legacy.legendScore} pts).`, tone: 'neutral' });
    return { events };
  }
  handleExpiringContract(career, rng, events);
  // Valse des entraîneurs à l'intersaison
  if (!career.contract.isLoan && rng.chance(0.2)) events.push({ text: installNewCoach(career, rng, 'departure'), tone: 'neutral' });

  const s = career.seasonStats;
  const avg = s.ratedMatches > 0 ? (s.ratingSum / s.ratedMatches).toFixed(2) : '—';
  pushMessage(career, rng, {
    from: 'Destin de Légende',
    category: 'système',
    subject: `Bilan de la saison ${seasonLabel(year)}`,
    body: `${s.appearances} matchs officiels, ${s.goals} buts, ${s.assists} passes décisives, note moyenne ${avg}.\nGEN : ${career.seasonGenStart} → ${gen}. Valeur marchande : ${record.marketValue.toLocaleString('fr-FR')} €.\n\nLes vacances sont terminées : place à la saison ${seasonLabel(year + 1)} !`,
  });

  // Nouvelle saison
  career.clock = { year: year + 1, week: 1 };
  career.seasonStats = emptySeasonStats();
  career.seasonGenStart = computeGen(player.attributes, player.position);
  career.seasonAttributesStart = { ...player.attributes };
  player.gauges.energy = 100;
  player.gauges.form = 55;
  player.suspension = 0;
  career.statusPressure = 0;
  career.lastCoachTalk = null;
  const leagueId = clubLeagueId(career, career.clubId);
  career.season = generateSeason({ clubId: career.clubId, leagueId, leagueClubIds: leagueClubIds(career, leagueId), leagueSeed: career.world.leagueSeeds[leagueId] ?? 1, rng, world: career.world });
  career.national.calledUp = false;
  career.offers = career.offers.filter((o) => o.status === 'open' || o.status === 'agreed');
  events.push({ text: `Fin de la saison ${seasonLabel(year)}. Bienvenue en ${seasonLabel(year + 1)} (${getLeague(leagueId).name}).`, tone: 'neutral' });
  return { events };
}
