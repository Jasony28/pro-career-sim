import type {
  AttributeKey,
  Career,
  Fixture,
  FixtureResult,
  PlannedAction,
  Relations,
  ReportTone,
  SquadStatus,
  VitalGauges,
  WeekReport,
} from '../store/types';
import { ACTION_POINTS_PER_WEEK, getAction } from '../data/actions';
import { getClub } from '../data/clubs';
import { INJURIES } from '../data/injuries';
import { getHousing, getStaff } from '../data/investments';
import { getLeague } from '../data/leagues';
import { MAX_ACTIVE_TRAITS, OPPOSING_TRAITS, TRAITS } from '../data/traits';
import { createCupFixture, CUP_ROUNDS, fixturesOfWeek, INTERNATIONAL_BREAKS, isBigMatch, isKnockout, weekInfo } from './calendar';
import { progressEurope, tickEuropeTables } from './europe';
import { checkObjectives, resolveObjectives } from './objectives';
import { applySpecialAction, specialLockReason } from './specialActions';
import { socialReactions, weeklyTeammates } from './socialWorld';
import { evaluateCallUp, nationalThreshold, progressTournament, selectionScore, startTournament } from './national';
import { generateWeeklyOffers, maybeExtensionOffer, tickMercato } from './mercato';
import { weeklyNarrative } from './eventEngine';
import { payPassiveIncome } from './wealth';
import { addTransaction, weeklyBreakdown } from './finance';
import { attributesByCategory, computeGen, getPositionInfo, keyAttributes } from './progression';
import { resolveFixture, traitMod, traitMult } from './quickMatch';
import { applyQuickSetPieces, recordSetPieces, reviewSetPieceRoles } from './setPieces';
import { recordNemesisMeeting, weeklyNemesis } from './nemesis';
import { mentorSession, weeklyMentee } from './mentorship';
import { takeUefaCourse } from './afterCareer';
import { weeklyPrivateLife } from './privateLife';
import { weeklyLife } from './life';
import { weeklyCrises } from './crises';
import { checkRecords, trackMatchRecords } from './legacy';
import { checkScenario } from './scenarios';
import { tacticalMismatch, trainTacticalRole, updateChemistry, weeklyTactics } from './tactics';
import { getWeather } from '../data/conditions';
import { clamp, Rng } from './random';
import { absoluteWeek } from './time';
import { computeSquadStatus, SQUAD_STATUS_LABELS, SQUAD_STATUS_ORDER } from './squad';
import { endSeason } from './seasonEngine';
import { clubLeagueId, simulateWorldWeek } from './world';
import { opponentInfo } from './teams';
import { pushMessage } from './inbox';
import { SEASON_WEEKS } from './time';
import { applyAttributeGain, BASE_SESSION_GAIN, learnablePositions, naturalDevelopment, secondaryPositionGain } from './training';

/** Contexte mutable de la résolution d'une semaine. */
interface WeekContext {
  career: Career;
  rng: Rng;
  report: WeekReport;
  /** Multiplicateur de risque de blessure appliqué cette semaine (récupération, cryo…). */
  injuryRiskMult: number;
  bonuses: number;
}

export { absoluteWeek };

function addGauge(gauges: VitalGauges, key: keyof VitalGauges, delta: number): void {
  gauges[key] = Math.round(clamp(gauges[key] + delta, 0, 100) * 10) / 10;
}

function addRelation(relations: Relations, key: keyof Relations, delta: number): void {
  relations[key] = Math.round(clamp(relations[key] + delta, 0, 100) * 10) / 10;
}

function event(ctx: WeekContext, text: string, tone: ReportTone): void {
  ctx.report.events.push({ text, tone });
}

function spend(ctx: WeekContext, amount: number, label: string): void {
  if (amount <= 0) return;
  const { career } = ctx;
  career.finances = addTransaction(career.finances, { season: career.clock.year, week: career.clock.week, label, amount: -amount, category: 'divers' });
}

/** Facteur de risque de blessure lié à l'énergie. */
export function energyRiskFactor(energy: number): number {
  if (energy < 35) return 3;
  if (energy < 50) return 1.7;
  if (energy < 65) return 1.2;
  return 1;
}

/** Multiplicateur global de risque (traits, kiné personnel, âge). */
export function injuryRiskMultiplier(career: Career): number {
  const staff = career.lifestyle.staff.reduce((m, id) => m * (getStaff(id).effects.injuryRiskMult ?? 1), 1);
  const age = career.player.age >= 30 ? 1.25 : 1;
  return traitMult(career, 'injuryRiskMult') * staff * age;
}

/** Tire une blessure ; `maxSeverity` limite la gravité (ex. à l'entraînement). */
function inflictInjury(ctx: WeekContext, context: string, maxSeverity: 'légère' | 'moyenne' | 'grave'): void {
  event(ctx, applyInjury(ctx.career, ctx.rng, context, maxSeverity), 'bad');
}

/** Applique une blessure tirée au sort et renvoie le texte du bilan. */
export function applyInjury(career: Career, rng: Rng, context: string, maxSeverity: 'légère' | 'moyenne' | 'grave'): string {
  const order = ['légère', 'moyenne', 'grave'];
  const pool = INJURIES.filter((i) => order.indexOf(i.severity) <= order.indexOf(maxSeverity));
  const def = rng.weighted(pool, pool.map((i) => i.weight));
  const weeks = rng.int(def.minWeeks, def.maxWeeks);
  career.player.injury = { name: def.name, severity: def.severity, weeksRemaining: weeks };
  if (def.severity !== 'légère') career.counters.injuries++;
  if (def.severity === 'grave') {
    career.counters.seriousInjuries++;
    const loss = rng.int(def.potentialLoss[0], def.potentialLoss[1]);
    if (loss > 0) {
      const gen = computeGen(career.player.attributes, career.player.position);
      career.player.potential = Math.max(gen, career.player.potential - loss);
    }
  }
  addGauge(career.player.gauges, 'morale', def.severity === 'grave' ? -15 : def.severity === 'moyenne' ? -6 : -2);
  pushMessage(career, rng, {
    from: 'Staff médical',
    category: 'club',
    subject: `Blessure : ${def.name}`,
    body: `Diagnostic : ${def.name.toLowerCase()} (${def.severity}). Durée d'indisponibilité estimée : ${weeks} semaine${weeks > 1 ? 's' : ''}.\n\nLa rééducation et le repos t'aideront à revenir plus vite. Ne brûle pas les étapes.`,
  });
  return `Blessure ${context} : ${def.name} (${def.severity}) — indisponible ${weeks} semaine${weeks > 1 ? 's' : ''}.`;
}

// ---------------------------------------------------------------------------
// Planification automatique (simulation rapide)
// ---------------------------------------------------------------------------

export function autoPlan(career: Career): PlannedAction[] {
  const { player } = career;
  const mk = (id: PlannedAction['id']): PlannedAction => ({ id, param: null });
  if (player.injury) return [mk('rest_rehab'), mk('rest_rehab'), mk('family_rest')];
  if (player.gauges.energy < 45) return [mk('rest_physio'), mk('rest_physio'), mk('train_mental')];
  if (player.gauges.energy < 70) return [mk('train_position'), mk('rest_physio'), mk('train_mental')];
  if (tacticalMismatch(career)) return [mk('train_position'), mk('train_role'), mk(career.mentee ? 'mentor_session' : 'rest_physio')];
  if (career.mentee) return [mk('train_position'), mk('train_position'), mk('mentor_session')];
  return [mk('train_position'), mk('train_position'), mk('rest_physio')];
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function applyAction(ctx: WeekContext, planned: PlannedAction): void {
  const { career, rng, report } = ctx;
  const { player } = career;
  let id = planned.id;
  let note = '';
  if (player.injury && getAction(id).requires === 'healthy') {
    note = ' (remplacé : tu es blessé)';
    id = 'rest_rehab';
  } else if (!player.injury && id === 'rest_rehab') {
    note = ' (remplacé : tu es en pleine santé)';
    id = 'rest_physio';
  }
  const def = getAction(id);
  const label = `${def.name}${note}`;
  const say = (outcome: string, tone: ReportTone): void => {
    report.actions.push({ label, outcome, tone });
  };
  const recovery = traitMult(career, 'recoveryMult');
  if (def.energy < 0) addGauge(player.gauges, 'energy', def.energy * traitMult(career, 'staminaDrainMult'));
  if (def.cost > 0) spend(ctx, def.cost, def.name);
  const gen = computeGen(player.attributes, player.position);

  switch (id) {
    case 'train_position':
    case 'train_technique':
    case 'train_physique':
    case 'train_mental':
    case 'train_intensive': {
      const keys: AttributeKey[] =
        id === 'train_technique'
          ? attributesByCategory('technique')
          : id === 'train_physique'
            ? attributesByCategory('physique')
            : id === 'train_mental'
              ? attributesByCategory('mental')
              : keyAttributes(player.position, 4);
      const base = id === 'train_intensive' ? BASE_SESSION_GAIN * 1.8 : BASE_SESSION_GAIN;
      const before = { ...report.gains };
      applyAttributeGain(career, keys, base, rng, report.gains);
      const total = keys.reduce((s, k) => s + ((report.gains[k] ?? 0) - (before[k] ?? 0)), 0);
      addGauge(player.gauges, 'form', 1);
      addRelation(player.relations, 'coach', 0.4);
      player.discipline = clamp(player.discipline + 0.3, 0, 100);
      const risk = (id === 'train_intensive' ? 0.02 : id === 'train_physique' ? 0.007 : 0.004) * energyRiskFactor(player.gauges.energy) * injuryRiskMultiplier(career) * ctx.injuryRiskMult;
      say(`+${total.toFixed(2)} points répartis sur ${keys.length} attributs.`, 'good');
      if (rng.chance(risk)) inflictInjury(ctx, "à l'entraînement", id === 'train_intensive' ? 'grave' : 'moyenne');
      return;
    }
    case 'train_secondary': {
      const target = planned.param ?? career.secondaryTarget;
      if (!target || !learnablePositions(player.position, player.secondaryPositions).includes(target)) {
        say('Aucun poste secondaire valide sélectionné : séance générale effectuée.', 'neutral');
        applyAttributeGain(career, keyAttributes(player.position, 4), BASE_SESSION_GAIN * 0.5, rng, report.gains);
        return;
      }
      career.secondaryTarget = target;
      const progress = (player.secondaryProgress[target] ?? 0) + secondaryPositionGain(player.age, rng);
      if (progress >= 100) {
        player.secondaryPositions.push(target);
        delete player.secondaryProgress[target];
        career.secondaryTarget = null;
        say(`Poste ${target} maîtrisé !`, 'good');
        event(ctx, `Tu maîtrises désormais le poste de ${getPositionInfo(target).label} (${target}).`, 'good');
        addRelation(player.relations, 'coach', 3);
      } else {
        player.secondaryProgress[target] = progress;
        say(`Apprentissage ${target} : ${progress}/100.`, 'good');
      }
      return;
    }
    case 'rest_physio': {
      addGauge(player.gauges, 'energy', 22 * recovery);
      ctx.injuryRiskMult *= 0.75;
      if (player.injury && rng.chance(0.15) && player.injury.weeksRemaining > 1) {
        player.injury.weeksRemaining--;
        say('Énergie restaurée et guérison accélérée d\'une semaine.', 'good');
      } else {
        say(`Énergie +${Math.round(22 * recovery)}, risque de blessure réduit cette semaine.`, 'good');
      }
      return;
    }
    case 'rest_cryo': {
      addGauge(player.gauges, 'energy', 32 * recovery);
      ctx.injuryRiskMult *= 0.85;
      say(`Énergie +${Math.round(32 * recovery)}.`, 'good');
      return;
    }
    case 'rest_rehab': {
      addGauge(player.gauges, 'energy', 10 * recovery);
      addGauge(player.gauges, 'morale', 2);
      const injury = player.injury;
      if (!injury) {
        say('Aucune blessure à soigner.', 'neutral');
        return;
      }
      const hasPhysio = career.lifestyle.staff.includes('physio');
      if (injury.weeksRemaining > 1 && rng.chance(hasPhysio ? 0.55 : 0.4)) {
        injury.weeksRemaining--;
        say(`Rééducation efficace : retour avancé (${injury.weeksRemaining} sem. restantes).`, 'good');
      } else {
        say('Séance de soins effectuée, progression normale.', 'neutral');
      }
      return;
    }
    case 'coach_playtime': {
      const now = absoluteWeek(career.clock.year, career.clock.week);
      if (career.lastCoachTalk !== null && now - career.lastCoachTalk < 4) {
        addRelation(player.relations, 'coach', -6);
        addGauge(player.gauges, 'morale', -2);
        say("Le coach s'agace : « On en a déjà parlé il y a quelques jours. »", 'bad');
        career.lastCoachTalk = now;
        return;
      }
      career.lastCoachTalk = now;
      if (player.squadStatus === 'starter' || player.squadStatus === 'star') {
        addRelation(player.relations, 'coach', 1);
        say('« Tu joues déjà tous les matchs, continue comme ça. »', 'neutral');
        return;
      }
      const topRival = career.rivals.filter((r) => r.injuredWeeks === 0).reduce((m, r) => Math.max(m, r.gen), 0);
      const p = clamp(0.3 + (gen - topRival) / 15 + (player.relations.coach - 50) / 120 + (player.gauges.form - 50) / 200, 0.05, 0.85);
      if (rng.chance(p)) {
        addRelation(player.relations, 'coach', 4);
        addGauge(player.gauges, 'morale', 4);
        career.statusPressure += 1;
        say('« Je vois tes efforts. Tu vas avoir ta chance très bientôt. »', 'good');
      } else {
        addRelation(player.relations, 'coach', -4);
        addGauge(player.gauges, 'morale', -3);
        say(`« Pour l'instant, ${topRival > gen ? 'les autres sont devant toi' : 'je fais d\'autres choix'}. Montre-le à l'entraînement. »`, 'bad');
      }
      return;
    }
    case 'coach_captaincy': {
      if (player.isCaptain) {
        say('Tu portes déjà le brassard.', 'neutral');
        return;
      }
      const missing: string[] = [];
      if (player.squadStatus !== 'starter' && player.squadStatus !== 'star') missing.push('être titulaire');
      if (player.attributes.leadership < 62) missing.push('Leadership ≥ 62');
      if (player.relations.dressingRoom < 65) missing.push('Vestiaire ≥ 65');
      if (player.relations.coach < 60) missing.push('Coach ≥ 60');
      if (player.age < 21) missing.push('21 ans minimum');
      if (missing.length > 0) {
        addRelation(player.relations, 'coach', -2);
        addRelation(player.relations, 'dressingRoom', -2);
        say(`Refusé. Il faut : ${missing.join(', ')}. Le vestiaire te trouve un peu présomptueux.`, 'bad');
        return;
      }
      const p = clamp(0.55 + (player.attributes.leadership - 62) / 50 + traitMod(career, 'captaincyBonus') / 100, 0.1, 0.95);
      if (rng.chance(p)) {
        player.isCaptain = true;
        addRelation(player.relations, 'dressingRoom', 5);
        addGauge(player.gauges, 'reputation', 2);
        addGauge(player.gauges, 'morale', 6);
        say('Le coach te confie le brassard de capitaine !', 'good');
        event(ctx, 'Tu es nommé capitaine de l\'équipe.', 'good');
      } else {
        addRelation(player.relations, 'coach', -1);
        say('« Pas encore. Le groupe a besoin de stabilité. »', 'neutral');
      }
      return;
    }
    case 'team_outing': {
      addRelation(player.relations, 'dressingRoom', 5);
      addGauge(player.gauges, 'morale', 4);
      const rival = career.rivals.length > 0 ? rng.pick(career.rivals) : null;
      if (rival) rival.relation = clamp(rival.relation + 3, 0, 100);
      const lateP = 0.25 * (1 + (50 - player.discipline) / 100);
      if (rng.chance(lateP)) {
        career.counters.nightOuts++;
        addGauge(player.gauges, 'energy', -8);
        player.discipline = clamp(player.discipline - 2, 0, 100);
        say('Super ambiance… mais tu es rentré bien trop tard.', 'neutral');
      } else {
        say('Le vestiaire apprécie ta présence. Liens renforcés.', 'good');
      }
      return;
    }
    case 'fan_signing': {
      addRelation(player.relations, 'fans', 4 * traitMult(career, 'fansGainMult'));
      addGauge(player.gauges, 'reputation', 0.4);
      say('Les supporters repartent ravis.', 'good');
      return;
    }
    case 'media_training': {
      addRelation(player.relations, 'media', 4);
      player.attributes.composure = Math.min(99, player.attributes.composure + 0.15);
      say('Tu maîtrises mieux ta communication.', 'good');
      return;
    }
    case 'family_rest': {
      addGauge(player.gauges, 'morale', 9);
      addGauge(player.gauges, 'energy', 6 * recovery);
      say('Une parenthèse bienvenue avec tes proches.', 'good');
      return;
    }
    case 'train_role': {
      const res = trainTacticalRole(career, rng);
      applyAttributeGain(career, ['vision', 'composure'], BASE_SESSION_GAIN * 0.4, rng, report.gains);
      say(res.text, res.mastered ? 'good' : 'neutral');
      if (res.mastered) event(ctx, res.text, 'good');
      return;
    }
    case 'uefa_course': {
      const res = takeUefaCourse(career, rng);
      say(res.text, res.tone);
      if (res.text.startsWith('Diplôme')) event(ctx, res.text, 'good');
      return;
    }
    case 'mentor_session': {
      const res = mentorSession(career, rng);
      say(res.text, res.tone);
      return;
    }
    case 'legend_session':
    case 'abroad_camp':
    case 'scout_opponent':
    case 'charity_visit':
    case 'language_course': {
      if (specialLockReason(career, id)) {
        say('Action indisponible cette semaine : séance générale effectuée.', 'neutral');
        applyAttributeGain(career, keyAttributes(player.position, 4), BASE_SESSION_GAIN * 0.5, rng, report.gains);
        return;
      }
      const res = applySpecialAction(career, id, rng, report.gains);
      say(res.text, res.tone);
      if (res.headline) event(ctx, res.headline, 'good');
      return;
    }
    case 'night_out': {
      addGauge(player.gauges, 'morale', 10);
      player.discipline = clamp(player.discipline - 3, 0, 100);
      career.counters.nightOuts++;
      const matchThisWeek = fixturesOfWeek(career.season, career.clock.week).some((f) => f.kind !== 'friendly');
      if (rng.chance(0.3)) {
        addRelation(player.relations, 'media', -3);
        addRelation(player.relations, 'fans', -2);
        if (matchThisWeek) addRelation(player.relations, 'coach', -3);
        say(`Photographié en boîte${matchThisWeek ? ' la veille d\'un match' : ''} : les médias s'en donnent à cœur joie.`, 'bad');
      } else {
        say('Une belle soirée, le moral est au beau fixe.', 'neutral');
      }
      return;
    }
  }
}

// ---------------------------------------------------------------------------
// Matchs
// ---------------------------------------------------------------------------

function playFixture(ctx: WeekContext, fixture: Fixture, provided?: FixtureResult): void {
  const { career, rng, report } = ctx;
  const { player } = career;
  const club = getClub(career.clubId);
  const opp = opponentInfo(fixture);
  const league = getLeague(clubLeagueId(career, career.clubId));
  const official = fixture.kind !== 'friendly';
  const national = fixture.kind === 'national';
  const gen = computeGen(player.attributes, player.position);
  const result = provided ?? resolveFixture(career, fixture, gen, rng);
  if (!provided) applyQuickSetPieces(career, fixture, result, getWeather(result.weather ?? 'clear').foulMult, rng);
  fixture.result = result;
  const setPieceGoals = recordSetPieces(career, result);
  if (setPieceGoals > 0) {
    career.counters.setPieceGoals += setPieceGoals;
    event(ctx, `${setPieceGoals > 1 ? `${setPieceGoals} buts` : 'But'} sur coup de pied arrêté contre ${opp.shortName}.`, 'good');
  }
  trackMatchRecords(career, fixture, result);
  const duel = recordNemesisMeeting(career, fixture, result, rng);
  if (duel) event(ctx, duel, 'neutral');
  if (official && !national) {
    const chem = updateChemistry(career, result, rng);
    if (chem) event(ctx, chem, chem.includes('atteint') ? 'good' : 'bad');
  }

  if (official && !national && player.suspension > 0 && result.absence === 'Suspendu') player.suspension--;

  const won = result.goalsFor > result.goalsAgainst || result.penalties === 'won';
  const lost = result.goalsFor < result.goalsAgainst || result.penalties === 'lost';
  const bigMatch = isBigMatch(fixture);

  if (result.played && result.rating !== null) {
    const s = career.seasonStats;
    if (national) {
      career.national.caps++;
      career.national.goals += result.goals;
      career.national.assists += result.assists;
      if (career.national.caps === 1) event(ctx, `Première sélection en équipe nationale contre ${opp.name} !`, 'good');
      if (bigMatch) {
        if (result.goals > 0 || result.rating >= 8) career.counters.decisiveBigMatches++;
        else if (result.rating <= 5.2) career.counters.bigMatchFailures++;
      }
    } else if (official) {
      s.appearances++;
      if (result.started) s.starts++;
      s.minutes += result.minutes;
      s.goals += result.goals;
      s.assists += result.assists;
      s.ratingSum += result.rating;
      s.ratedMatches++;
      if (result.motm) s.manOfTheMatch++;
      const group = getPositionInfo(player.position).group;
      const cleanSheet = result.goalsAgainst === 0 && result.minutes >= 60 && (group === 'DEF' || group === 'GK');
      if (cleanSheet) s.cleanSheets++;
      if (result.yellow) {
        s.yellowCards++;
        if (s.yellowCards % 5 === 0) {
          player.suspension++;
          event(ctx, `${s.yellowCards}e carton jaune de la saison : suspendu pour le prochain match.`, 'bad');
        }
      }
      if (result.red) {
        s.redCards++;
        career.counters.redCards++;
        const ban = rng.int(1, 3);
        player.suspension += ban;
        event(ctx, `Carton rouge contre ${opp.name} : ${ban} match${ban > 1 ? 's' : ''} de suspension.`, 'bad');
      }
      // Primes de match
      const bonus = result.goals * career.contract.bonuses.goal + result.assists * career.contract.bonuses.assist + (cleanSheet ? career.contract.bonuses.cleanSheet : 0);
      if (bonus > 0) {
        ctx.bonuses += bonus;
        career.finances = addTransaction(career.finances, {
          season: career.clock.year,
          week: career.clock.week,
          label: `Primes de match vs ${opp.shortName}`,
          amount: bonus,
          category: 'prime',
        });
      }
      // Grands matchs : traits Clutch / Fébrile
      if (bigMatch) {
        if (result.goals > 0 || result.rating >= 8) career.counters.decisiveBigMatches++;
        else if (result.rating <= 5.2) career.counters.bigMatchFailures++;
      }
    }

    // Fatigue & blessure en match
    const drain = (result.minutes / 90) * 30 * (1.15 - player.attributes.stamina / 300) * traitMult(career, 'staminaDrainMult') * getWeather(result.weather ?? 'clear').fatigueMult;
    const energyBefore = player.gauges.energy;
    addGauge(player.gauges, 'energy', -drain);
    const risk = 0.03 * (result.minutes / 90) * energyRiskFactor(energyBefore) * injuryRiskMultiplier(career) * ctx.injuryRiskMult;
    if (!player.injury && result.forcedInjury) inflictInjury(ctx, `après l\'alerte musculaire contre ${opp.name}`, 'grave');
    else if (!player.injury && rng.chance(risk)) inflictInjury(ctx, `contre ${opp.name}`, 'grave');

    // Jauges & relations
    const r = result.rating;
    addGauge(player.gauges, 'form', (r - 6.4) * 5 + 2);
    addGauge(player.gauges, 'morale', (won ? 3 : lost ? -3 : 0) + (r >= 7.5 ? 2 : r <= 5.5 ? -2 : 0));
    addRelation(player.relations, 'coach', r >= 7.5 ? 2 : r <= 5.5 ? -2 : 0.3);
    addRelation(player.relations, 'dressingRoom', won ? 0.5 : 0);
    const fansMult = traitMult(career, 'fansGainMult');
    addRelation(player.relations, 'fans', (result.goals * 2 + (result.motm ? 2 : 0) + (fixture.derby && won ? 3 : 0) - (fixture.derby && lost ? 2 : 0)) * fansMult);
    addRelation(player.relations, 'media', (result.motm ? 1.5 : 0) + result.goals * 0.8 + (r <= 5 ? -1 : 0));
    if (official) {
      const tierFactor = national ? 1.4 : league.exotic ? 0.6 : league.tier === 1 ? 1 : league.tier === 2 ? 0.5 : 0.25;
      addGauge(player.gauges, 'reputation', (Math.max(0, r - 6.5) * 0.35 + result.goals * 0.25 + (result.motm ? 0.3 : 0)) * tierFactor);
      // Expérience de match
      applyAttributeGain(career, keyAttributes(player.position, 4), 0.025 * (result.minutes / 90) * (r / 6.5), rng, report.gains);
      applyAttributeGain(career, ['composure', 'consistency'], 0.02 * (result.minutes / 90), rng, report.gains);
      // Hiérarchie : une grosse performance pèse
      if (!national && r >= 7.8) career.statusPressure += 1;
      else if (!national && r <= 5.5) career.statusPressure -= 1;
    }
  } else if (official && !national) {
    addGauge(player.gauges, 'form', -2);
    if ((player.squadStatus === 'starter' || player.squadStatus === 'star') && !player.injury && player.suspension === 0) {
      addGauge(player.gauges, 'morale', -2);
    }
  }

  // Coupe nationale : qualification ou élimination
  if (fixture.kind === 'cup') {
    const roundIndex = CUP_ROUNDS.findIndex((c) => c.round === fixture.round);
    if (won) {
      if (roundIndex === CUP_ROUNDS.length - 1) {
        career.trophies.push({ id: rng.id('tr'), name: career.season.cupName, season: career.clock.year, clubId: career.clubId, kind: 'cup' });
        event(ctx, `${club.name} remporte la ${career.season.cupName} !`, 'good');
        addGauge(player.gauges, 'reputation', 3);
        addRelation(player.relations, 'fans', 5);
        career.season.cupAlive = false;
      } else {
        const next = createCupFixture(career.season, career.clubId, roundIndex + 1, rng);
        if (next) {
          career.season.fixtures.push(next);
          career.season.fixtures.sort((a, b) => a.week - b.week || a.slot - b.slot);
          event(ctx, `Qualifié pour le tour suivant de la ${career.season.cupName} (${next.round} vs ${getClub(next.opponentId).name}).`, 'good');
        }
      }
    } else {
      career.season.cupAlive = false;
      event(ctx, `Élimination en ${fixture.round} de la ${career.season.cupName}.`, 'bad');
    }
  }

  for (const e of progressEurope(career, fixture, won, rng)) event(ctx, e.text, e.tone);
  for (const e of progressTournament(career, fixture, won, rng)) event(ctx, e.text, e.tone);
  if (fixture.kind === 'europe' && won) addGauge(player.gauges, 'reputation', isKnockout(fixture) ? 0.8 : 0.3);

  report.matches.push({ fixtureId: fixture.id, label: `${fixture.competition} · ${fixture.round}`, opponentId: fixture.opponentId, home: fixture.home, result });
}

// ---------------------------------------------------------------------------
// Concurrence & statut
// ---------------------------------------------------------------------------

function updateRivals(ctx: WeekContext): void {
  const { career, rng } = ctx;
  for (const rival of career.rivals) {
    if (rival.injuredWeeks > 0) {
      rival.injuredWeeks--;
      if (rival.injuredWeeks === 0) event(ctx, `${rival.firstName} ${rival.lastName} est de retour de blessure.`, 'neutral');
      continue;
    }
    rival.form = clamp(rival.form + rng.int(-6, 6), 30, 90);
    if (rng.chance(0.02)) {
      rival.injuredWeeks = rng.int(1, 6);
      event(ctx, `Ton concurrent ${rival.firstName} ${rival.lastName} est blessé (${rival.injuredWeeks} sem.). Une porte s'ouvre !`, 'good');
    }
  }
}

function updateSquadStatus(ctx: WeekContext): void {
  const { career, rng } = ctx;
  const { player } = career;
  const club = getClub(career.clubId);
  const gen = computeGen(player.attributes, player.position);
  const target: SquadStatus = computeSquadStatus({
    gen,
    form: player.gauges.form,
    coachRelation: player.relations.coach,
    reputation: player.gauges.reputation,
    clubAvgGen: club.avgGen,
    rivals: career.rivals.filter((r) => r.injuredWeeks === 0),
  });
  const cur = SQUAD_STATUS_ORDER.indexOf(player.squadStatus);
  const tgt = SQUAD_STATUS_ORDER.indexOf(target);
  if (tgt > cur) career.statusPressure += 1;
  else if (tgt < cur) career.statusPressure -= 1;
  else career.statusPressure = career.statusPressure > 0 ? Math.max(0, career.statusPressure - 0.5) : Math.min(0, career.statusPressure + 0.5);

  if (career.statusPressure >= 3 && cur < SQUAD_STATUS_ORDER.length - 1 && tgt > cur) {
    const next = SQUAD_STATUS_ORDER[cur + 1] as SquadStatus;
    player.squadStatus = next;
    career.statusPressure = 0;
    addGauge(player.gauges, 'morale', 6);
    event(ctx, `Promotion dans la hiérarchie : tu passes ${SQUAD_STATUS_LABELS[next]}.`, 'good');
    pushMessage(career, rng, {
      from: `${career.clubStaff.coach} (Entraîneur)`,
      category: 'coach',
      subject: `Nouveau statut : ${SQUAD_STATUS_LABELS[next]}`,
      body: `Tes performances ne sont pas passées inaperçues. À partir de maintenant, ton statut est : ${SQUAD_STATUS_LABELS[next]}. Ne relâche rien.`,
    });
  } else if (career.statusPressure <= -3 && cur > 0 && tgt < cur) {
    const prev = SQUAD_STATUS_ORDER[cur - 1] as SquadStatus;
    player.squadStatus = prev;
    career.statusPressure = 0;
    addGauge(player.gauges, 'morale', -6);
    if (player.isCaptain && prev !== 'star' && prev !== 'starter') {
      player.isCaptain = false;
      event(ctx, 'Tu perds le brassard de capitaine.', 'bad');
    }
    event(ctx, `Tu recules dans la hiérarchie : ${SQUAD_STATUS_LABELS[prev]}.`, 'bad');
    pushMessage(career, rng, {
      from: `${career.clubStaff.coach} (Entraîneur)`,
      category: 'coach',
      subject: `Changement de statut : ${SQUAD_STATUS_LABELS[prev]}`,
      body: `Je dois faire des choix pour l'équipe. Pour l'instant, ton statut devient : ${SQUAD_STATUS_LABELS[prev]}. Prouve-moi que j'ai tort.`,
    });
  }
}

// ---------------------------------------------------------------------------
// Traits
// ---------------------------------------------------------------------------

function checkTraits(ctx: WeekContext): void {
  const { career } = ctx;
  const { player, counters, seasonStats } = career;
  for (const trait of TRAITS) {
    if (player.traits.includes(trait.id)) continue;
    const u = trait.unlock;
    let ok = false;
    switch (u.kind) {
      case 'seasonGoals':
        ok = seasonStats.goals >= u.min;
        break;
      case 'seasonAssists':
        ok = seasonStats.assists >= u.min;
        break;
      case 'decisiveBigMatches':
        ok = counters.decisiveBigMatches >= u.min;
        break;
      case 'attributeAtLeast':
        ok = player.attributes[u.attribute] >= u.min;
        break;
      case 'captainSeasons':
        ok = counters.captainSeasons >= u.min;
        break;
      case 'relationAtLeast':
        ok = player.relations[u.relation] >= u.min;
        break;
      case 'setPieceGoals':
        ok = counters.setPieceGoals >= u.min;
        break;
      case 'injuriesCount':
        ok = counters.injuries >= u.min;
        break;
      case 'transfersForMoney':
        ok = counters.transfersForMoney >= u.min;
        break;
      case 'redCards':
        ok = counters.redCards >= u.min;
        break;
      case 'nightOuts':
        ok = counters.nightOuts >= u.min;
        break;
      case 'bigMatchFailures':
        ok = counters.bigMatchFailures >= u.min;
        break;
      case 'origin':
        ok = false;
        break;
    }
    if (!ok) continue;
    // Un trait opposé est remplacé.
    for (const [a, b] of OPPOSING_TRAITS) {
      const opposite = trait.id === a ? b : trait.id === b ? a : null;
      if (opposite && player.traits.includes(opposite)) {
        player.traits = player.traits.filter((t) => t !== opposite);
        event(ctx, `Le trait « ${TRAITS.find((t) => t.id === opposite)?.name ?? opposite} » disparaît.`, 'neutral');
      }
    }
    if (player.traits.length >= MAX_ACTIVE_TRAITS) continue;
    player.traits.push(trait.id);
    event(ctx, `Nouveau trait ${trait.kind === 'positive' ? 'débloqué' : 'subi'} : « ${trait.name} ».`, trait.kind === 'positive' ? 'good' : 'bad');
  }
}

// ---------------------------------------------------------------------------
// Semaine complète
// ---------------------------------------------------------------------------

export interface AdvanceResult {
  career: Career;
  report: WeekReport;
}

function makeCtx(career: Career, report: WeekReport): WeekContext {
  return { career, rng: new Rng(career.rngState), report, injuryRiskMult: report.riskMult, bonuses: report.bonuses };
}

function saveCtx(ctx: WeekContext): void {
  ctx.career.rngState = ctx.rng.state;
  ctx.report.riskMult = ctx.injuryRiskMult;
  ctx.report.bonuses = ctx.bonuses;
}

/** Étape 1 : applique les 3 actions de la semaine. Renvoie une copie de la carrière. */
export function startWeek(input: Career): AdvanceResult {
  const career: Career = structuredClone(input);
  const { player } = career;
  const genBefore = computeGen(player.attributes, player.position);
  const report: WeekReport = {
    season: career.clock.year,
    week: career.clock.week,
    actions: [],
    gains: {},
    matches: [],
    events: [],
    net: 0,
    bonuses: 0,
    energyBefore: player.gauges.energy,
    energyAfter: player.gauges.energy,
    genBefore,
    genAfter: genBefore,
    seasonEnded: false,
    riskMult: 1,
  };
  const ctx = makeCtx(career, report);
  const planned = career.plannedActions.filter((a): a is PlannedAction => a !== null).slice(0, ACTION_POINTS_PER_WEEK);
  const actions = planned.length > 0 ? planned : autoPlan(career);
  if (planned.length === 0) report.events.push({ text: 'Aucune action planifiée : programme automatique appliqué.', tone: 'neutral' });
  for (const a of actions) applyAction(ctx, a);
  weeklyPrivateLife(career, actions.map((a) => a.id));
  for (const e of weeklyLife(career, actions.map((a) => a.id), ctx.rng)) report.events.push(e);
  saveCtx(ctx);
  return { career, report };
}

/** Matchs de la semaine encore à jouer. */
export function pendingFixtures(career: Career): Fixture[] {
  return fixturesOfWeek(career.season, career.clock.week).filter((f) => !f.result);
}

/** Étape 2 : joue un match (résultat fourni par le moteur interactif ou résolution rapide). Mutation en place. */
export function playWeekFixture(career: Career, report: WeekReport, fixtureId: string, provided?: FixtureResult): void {
  const fixture = career.season.fixtures.find((f) => f.id === fixtureId);
  if (!fixture || fixture.result) return;
  const ctx = makeCtx(career, report);
  playFixture(ctx, fixture, provided);
  saveCtx(ctx);
}

/** Étape 3 : monde, récupération, blessures, statut, finances, traits, passage de semaine. Mutation en place. */
export function finishWeek(career: Career, report: WeekReport): void {
  const ctx = makeCtx(career, report);
  const { rng } = ctx;
  const { player } = career;
  const week = career.clock.week;
  const info = weekInfo(week);
  const fixtures = fixturesOfWeek(career.season, week);

  simulateWorldWeek(career, week, rng);
  tickEuropeTables(career, rng);
  weeklyNemesis(career, rng);
  const menteeNews = weeklyMentee(career, rng);
  if (menteeNews) report.events.push({ text: menteeNews, tone: 'good' });
  const myLeague = clubLeagueId(career, career.clubId);
  const rows = career.world.standings[myLeague] ?? [];
  const pos = rows.findIndex((r) => r.clubId === career.clubId);
  for (const e of weeklyTactics(career, pos >= 0 ? pos + 1 : null, rows.length, rng)) report.events.push(e);
  for (const e of weeklyCrises(career, rng)) report.events.push(e);
  for (const e of checkRecords(career, rng)) report.events.push(e);
  for (const e of checkObjectives(career, rng)) report.events.push(e);
  for (const e of weeklyTeammates(career, rng)) report.events.push(e);
  for (const e of socialReactions(career, report.matches, rng)) report.events.push(e);
  const challenge = checkScenario(career);
  if (challenge) report.events.push({ text: challenge, tone: 'good' });
  const playedOfficial = report.matches.some((m) => m.result.played && career.season.fixtures.find((f) => f.id === m.fixtureId)?.kind !== 'friendly');

  // Match de réserve pour les joueurs non utilisés
  if (!player.injury && player.squadStatus === 'reserve' && !playedOfficial && fixtures.some((f) => f.kind === 'league')) {
    addGauge(player.gauges, 'form', 2);
    addGauge(player.gauges, 'energy', -10);
    applyAttributeGain(career, keyAttributes(player.position, 4), 0.025, rng, report.gains);
    report.events.push({ text: 'Match avec la réserve : du rythme et un peu d\'expérience.', tone: 'neutral' });
  }

  // 3. Récupération passive & dérives
  const housing = getHousing(career.lifestyle.housing);
  const staffRecovery = career.lifestyle.staff.reduce((s, id) => s + (getStaff(id).effects.recoveryBonus ?? 0), 0);
  const passive = (info.holidays ? 30 : info.preseason ? 10 : 12) + housing.recoveryBonus + staffRecovery;
  addGauge(player.gauges, 'energy', passive * traitMult(career, 'recoveryMult'));
  addGauge(player.gauges, 'morale', (62 - player.gauges.morale) * 0.08 + housing.moraleBonus * 0.3);
  if (fixtures.length === 0 && !player.injury) addGauge(player.gauges, 'form', (50 - player.gauges.form) * 0.1);
  if (player.gauges.reputation > 30) addGauge(player.gauges, 'reputation', -0.04);
  if (player.discipline < 70) player.discipline = clamp(player.discipline + 0.2, 0, 100);
  const playtime = playedOfficial ? 1 : player.squadStatus === 'reserve' ? 0.3 : 0.2;
  naturalDevelopment(career, playtime, rng, report.gains);

  // 4. Blessure en cours
  if (player.injury) {
    addGauge(player.gauges, 'form', -4);
    addGauge(player.gauges, 'morale', -1);
    player.injury.weeksRemaining--;
    if (player.injury.weeksRemaining <= 0) {
      report.events.push({ text: `Rétabli : fin de ta blessure (${player.injury.name}).`, tone: 'good' });
      player.injury = null;
    }
  }

  // 5. Concurrence & statut
  updateRivals(ctx);
  updateSquadStatus(ctx);
  const setPieceNews = reviewSetPieceRoles(career, rng);
  if (setPieceNews) event(ctx, setPieceNews, 'bad');

  // 5b. Mercato : expirations, bras de fer, nouvelles offres, prolongations
  for (const e of tickMercato(career, rng)) event(ctx, e.text, e.tone);
  for (const e of generateWeeklyOffers(career, rng)) event(ctx, e.text, e.tone);
  for (const e of maybeExtensionOffer(career, rng)) event(ctx, e.text, e.tone);

  // 5c. Sélection nationale : convocations pour la trêve suivante, tournoi d'été
  if (INTERNATIONAL_BREAKS.includes(week)) career.national.calledUp = false;
  if (INTERNATIONAL_BREAKS.includes(week + 1)) {
    const out = evaluateCallUp(career, week + 1, rng, absoluteWeek(career.clock.year, week + 1));
    for (const e of out.events) event(ctx, e.text, e.tone);
    if (out.pending) career.pendingEvents.push(out.pending);
  }
  if (week === 44 && player.nationalTeam && !player.injury && selectionScore(career) >= nationalThreshold(player.nationalTeam) - 1) {
    const name = startTournament(career, rng);
    if (name) {
      career.national.tournaments.push(name);
      event(ctx, `Sélectionné pour la ${name} cet été !`, 'good');
      pushMessage(career, rng, {
        from: 'Fédération nationale',
        category: 'sélection',
        subject: `Liste pour la ${name}`,
        body: `Le sélectionneur a dévoilé sa liste : tu en fais partie ! Rendez-vous en semaine 45 pour la phase de groupes.`,
      });
    }
  }

  // 6. Finances
  const breakdown = weeklyBreakdown(career.contract, career.agent, career.lifestyle, career.assets.ownedHousing);
  career.finances = addTransaction(career.finances, {
    season: career.clock.year,
    week,
    label: 'Salaire net − train de vie',
    amount: breakdown.netAfterLifestyle,
    category: 'salaire',
  });
  const passiveIncome = payPassiveIncome(career);
  report.net = breakdown.netAfterLifestyle + passiveIncome;
  report.bonuses = ctx.bonuses;

  // 6b. Vie hors terrain : arcs narratifs, événements, sponsors
  for (const e of weeklyNarrative(career, rng)) event(ctx, e.text, e.tone);

  // 7. Anniversaire
  if (week === player.birthWeek) {
    player.age++;
    report.events.push({ text: `Joyeux anniversaire ! Tu fêtes tes ${player.age} ans.`, tone: 'neutral' });
  }

  // 8. Traits
  checkTraits(ctx);

  // Arrondis d'affichage & bornes
  player.gauges.energy = Math.round(player.gauges.energy);
  report.energyAfter = player.gauges.energy;
  report.genAfter = computeGen(player.attributes, player.position);
  if (report.genAfter > report.genBefore) report.events.push({ text: `Ta GEN passe à ${report.genAfter} (+${report.genAfter - report.genBefore}) !`, tone: 'good' });

  // 9. Semaine suivante / fin de saison
  if (week >= SEASON_WEEKS) {
    report.events.push(...resolveObjectives(career));
    const rolled = endSeason(career, rng);
    report.events.push(...rolled.events);
    report.seasonEnded = true;
  } else {
    career.clock.week = week + 1;
  }

  saveCtx(ctx);
}

/** Semaine complète en résolution rapide. */
export function advanceWeek(input: Career): AdvanceResult {
  const { career, report } = startWeek(input);
  let guard = 0;
  for (let f = pendingFixtures(career)[0]; f && guard < 12; f = pendingFixtures(career)[0], guard++) playWeekFixture(career, report, f.id);
  finishWeek(career, report);
  return { career, report };
}

/** Indique s'il faut interrompre la simulation rapide après cette semaine. */
export function shouldStopSimulation(career: Career, report: WeekReport): boolean {
  if (report.seasonEnded) return true;
  if (career.pendingEvents.length > 0) return true;
  if (report.events.some((e) => e.tone !== 'neutral')) return true;
  const { player } = career;
  const upcoming = fixturesOfWeek(career.season, career.clock.week).filter((f) => !f.result && f.kind !== 'friendly');
  if (upcoming.length === 0) return false;
  if (upcoming.some((f) => isBigMatch(f) || f.kind === 'cup' || f.kind === 'europe' || f.kind === 'national')) return true;
  const available = !player.injury && player.suspension === 0;
  return available && SQUAD_STATUS_ORDER.indexOf(player.squadStatus) >= SQUAD_STATUS_ORDER.indexOf('rotation');
}
