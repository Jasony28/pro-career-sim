import type { Career, EventChoiceDef, EventCondition, EventEffect, EventTemplate, PendingEvent } from '../store/types';
import { EVENTS, findEvent } from '../data/events';
import { getClub, getDerbyRivals } from '../data/clubs';
import { getAgent } from '../data/agents';
import { findNation } from '../data/nations';
import { getSponsor, SPONSORS } from '../data/sponsors';
import { getTrait, MAX_ACTIVE_TRAITS, OPPOSING_TRAITS } from '../data/traits';
import { addTransaction } from './finance';
import { pushMessage } from './inbox';
import { executeOffer, finalizeAgreedOffer, requestTransfer } from './mercato';
import { resolveDualNationality } from './national';
import { computeGen } from './progression';
import { clamp, Rng } from './random';
import { absoluteWeek, addWeeks, weeksBetween } from './time';
import { applyInjury } from './weekEngine';
import type { ProgressEvent } from './europe';
import { answerNemesis, maybeNemesisPress } from './nemesis';
import { maybeMentorOffer, startMentorship } from './mentorship';
import { maybePrivateEvent, resolvePrivateEvent } from './privateLife';
import { maybeLifeEvent, resolveLifeEvent } from './life';
import { maybeCrisis, resolveCrisisEvent } from './crises';

// ============================================================================
// Moteur d'événements : tirage pondéré, conditions, arcs chaînés, résolution.
// ============================================================================

const WEEKLY_EVENT_CHANCE = 0.3;

function now(career: Career): number {
  return absoluteWeek(career.clock.year, career.clock.week);
}

/** Variables de texte disponibles pour les événements. */
export function eventVariables(career: Career): Record<string, string> {
  const club = getClub(career.clubId);
  const rival = career.rivals[0];
  const derby = getDerbyRivals(career.clubId)[0];
  const nation = findNation(career.player.nationalTeam ?? career.player.nationality);
  const agent = getAgent(career.agent);
  return {
    prenom: career.player.firstName,
    club: club.name,
    coach: career.clubStaff.coach,
    president: career.clubStaff.president,
    rival: rival ? `${rival.firstName} ${rival.lastName}` : 'ton concurrent',
    agent: agent.name,
    derby: derby?.name ?? 'derby',
    nation: nation?.name ?? 'ta sélection',
  };
}

export function fillText(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? `{${key}}`);
}

function lastOfficialResult(career: Career): 'win' | 'loss' | 'draw' | null {
  const played = career.season.fixtures.filter((f) => f.result && f.kind !== 'friendly' && f.week <= career.clock.week);
  const last = played[played.length - 1]?.result;
  if (!last) return null;
  if (last.goalsFor > last.goalsAgainst || last.penalties === 'won') return 'win';
  if (last.goalsFor < last.goalsAgainst || last.penalties === 'lost') return 'loss';
  return 'draw';
}

/** Vérifie les conditions déclaratives d'un événement. */
export function conditionMet(career: Career, c: EventCondition | undefined): boolean {
  if (!c) return true;
  const p = career.player;
  const week = career.clock.week;
  if (c.minAge !== undefined && p.age < c.minAge) return false;
  if (c.maxAge !== undefined && p.age > c.maxAge) return false;
  if (c.minRep !== undefined && p.gauges.reputation < c.minRep) return false;
  if (c.maxRep !== undefined && p.gauges.reputation > c.maxRep) return false;
  if (c.minGen !== undefined && computeGen(p.attributes, p.position) < c.minGen) return false;
  if (c.status && !c.status.includes(p.squadStatus)) return false;
  if (c.injured !== undefined && (p.injury !== null) !== c.injured) return false;
  if (c.seriousInjury && p.injury?.severity !== 'grave') return false;
  if (c.flag && !career.flags[c.flag]) return false;
  if (c.noFlag && career.flags[c.noFlag]) return false;
  if (c.minBalance !== undefined && career.finances.balance < c.minBalance) return false;
  if (c.weeks && (week < c.weeks[0] || week > c.weeks[1])) return false;
  if (c.hasRival && career.rivals.length === 0) return false;
  if (c.captain !== undefined && p.isCaptain !== c.captain) return false;
  if (c.trait && !p.traits.includes(c.trait)) return false;
  if (c.minMorale !== undefined && p.gauges.morale < c.minMorale) return false;
  if (c.maxMorale !== undefined && p.gauges.morale > c.maxMorale) return false;
  if (c.maxRelation && p.relations[c.maxRelation.key] > c.maxRelation.value) return false;
  if (c.minRelation && p.relations[c.minRelation.key] < c.minRelation.value) return false;
  if (c.nationalTeam !== undefined && (p.nationalTeam !== null && career.national.caps > 0) !== c.nationalTeam) return false;
  if (c.europeSeason && !career.season.europeAlive) return false;
  if (c.agent && !c.agent.includes(career.agent)) return false;
  if (c.derbySoon) {
    const soon = career.season.fixtures.some((f) => f.derby && !f.result && f.week >= week && f.week <= week + 2);
    if (!soon) return false;
  }
  if (c.lastResult) {
    const r = lastOfficialResult(career);
    if (r !== c.lastResult) return false;
  }
  return true;
}

function choiceHint(career: Career, choice: EventChoiceDef): string | null {
  if (choice.chance) {
    const p = Math.round(chanceOf(career, choice) * 100);
    return `${choice.hint ? `${choice.hint} · ` : ''}Réussite estimée : ${p} %`;
  }
  return choice.hint ?? null;
}

function chanceOf(career: Career, choice: EventChoiceDef): number {
  const c = choice.chance;
  if (!c) return 1;
  let mod = 0;
  if (c.stat === 'reputation') mod = (career.player.gauges.reputation - 40) / 150;
  else if (c.stat === 'morale') mod = (career.player.gauges.morale - 55) / 150;
  else if (c.stat === 'discipline') mod = (career.player.discipline - 55) / 150;
  else if (c.stat) mod = (career.player.attributes[c.stat] - 60) / 120;
  return clamp(c.base + mod, 0.1, 0.9);
}

/** Transforme un modèle en décision en attente. */
export function toPending(career: Career, template: EventTemplate, rng: Rng): PendingEvent {
  const vars = eventVariables(career);
  return {
    uid: rng.id('ev'),
    eventId: template.id,
    title: fillText(template.title, vars),
    body: fillText(template.body, vars),
    from: fillText(template.from, vars),
    options: template.choices.map((c) => ({ id: c.id, label: fillText(c.label, vars), hint: choiceHint(career, c) })),
    context: {},
    style: template.style ?? 'event',
  };
}

function eligible(career: Career, t: EventTemplate): boolean {
  if (t.weight <= 0) return false;
  const last = career.eventLog[t.id];
  if (last !== undefined) {
    if (t.once) return false;
    if (weeksBetween(last, now(career)) < t.cooldown) return false;
  }
  return conditionMet(career, t.when);
}

/** Déclenche les événements de la semaine (arcs programmés, tirage aléatoire, offres de sponsors). */
export function weeklyNarrative(career: Career, rng: Rng): ProgressEvent[] {
  const events: ProgressEvent[] = [];
  if (career.retired) return events;
  const t = now(career);
  // Arcs programmés arrivés à échéance
  const due = career.scheduledEvents.filter((s) => s.at <= t);
  career.scheduledEvents = career.scheduledEvents.filter((s) => s.at > t);
  for (const s of due) {
    const tpl = findEvent(s.eventId);
    if (!tpl) continue;
    career.pendingEvents.push(toPending(career, tpl, rng));
    career.eventLog[tpl.id] = t;
  }
  if (career.pendingEvents.length > 0) return events;

  // Offre de sponsor
  // Crises majeures et vie privée
  const crisis = maybeCrisis(career, rng);
  if (crisis) {
    career.pendingEvents.push(crisis);
    return events;
  }
  const life = maybePrivateEvent(career, rng);
  if (life) {
    career.pendingEvents.push(life);
    return events;
  }
  const offPitch = maybeLifeEvent(career, rng);
  if (offPitch) {
    career.pendingEvents.push(offPitch);
    return events;
  }

  // Rival de génération : déclarations croisées
  const press = maybeNemesisPress(career, rng);
  if (press) {
    career.pendingEvents.push(press);
    return events;
  }

  // Mentorat (30 ans et plus)
  const mentor = maybeMentorOffer(career, rng);
  if (mentor) {
    career.pendingEvents.push(mentor);
    return events;
  }

  const sponsorOffer = maybeSponsorOffer(career, rng);
  if (sponsorOffer) {
    career.pendingEvents.push(sponsorOffer);
    events.push({ text: 'Une marque souhaite t\'associer à son image.', tone: 'good' });
    return events;
  }

  // Événement aléatoire pondéré (priorité aux événements « urgents » de poids élevé)
  const pool = EVENTS.filter((e) => eligible(career, e));
  const urgent = pool.filter((e) => e.weight >= 15);
  if (urgent.length === 0 && !rng.chance(WEEKLY_EVENT_CHANCE)) return events;
  const source = urgent.length > 0 ? urgent : pool;
  if (source.length === 0) return events;
  const pick = rng.weighted(source, source.map((e) => e.weight));
  career.pendingEvents.push(toPending(career, pick, rng));
  career.eventLog[pick.id] = t;
  return events;
}

// ---------------------------------------------------------------------------
// Sponsors
// ---------------------------------------------------------------------------

function maybeSponsorOffer(career: Career, rng: Rng): PendingEvent | null {
  if (career.sponsors.length >= 3) return null;
  const last = career.eventLog.sponsor_offer;
  if (last !== undefined && weeksBetween(last, now(career)) < 12) return null;
  if (!rng.chance(0.12)) return null;
  const takenCategories = career.sponsors.map((s) => getSponsor(s.id)?.category);
  const candidates = SPONSORS.filter(
    (s) => career.player.gauges.reputation >= s.minReputation && !takenCategories.includes(s.category) && !career.sponsors.some((a) => a.id === s.id),
  );
  if (candidates.length === 0) return null;
  const best = rng.weighted(candidates, candidates.map((s) => s.minReputation + 10));
  career.eventLog.sponsor_offer = now(career);
  const obj = describeObjective(best.objective);
  return {
    uid: rng.id('ev'),
    eventId: 'sponsor_offer',
    title: `Contrat d'image : ${best.brand}`,
    body: `${best.description}\n\n• Prime à la signature : ${best.signingFee.toLocaleString('fr-FR')} €\n• Rémunération : ${best.weeklyPay.toLocaleString('fr-FR')} € par semaine pendant ${best.seasons} saison${best.seasons > 1 ? 's' : ''}\n• Objectif annuel : ${obj} (bonus ${best.bonus.toLocaleString('fr-FR')} €)\n\nSi l'objectif n'est pas atteint en fin de saison, la marque peut rompre le contrat.`,
    from: `${best.brand} (${best.category})`,
    options: [
      { id: 'accept', label: 'Signer le contrat', hint: `+${best.signingFee.toLocaleString('fr-FR')} € immédiatement` },
      { id: 'negotiate', label: 'Négocier à la hausse', hint: 'Risque de voir la marque se retirer' },
      { id: 'decline', label: 'Décliner', hint: null },
    ],
    context: { sponsorId: best.id },
    style: 'event',
  };
}

export function describeObjective(o: { kind: string; target: number }): string {
  switch (o.kind) {
    case 'goals':
      return `${o.target} buts sur la saison`;
    case 'assists':
      return `${o.target} passes décisives`;
    case 'appearances':
      return `${o.target} matchs officiels joués`;
    case 'rating':
      return `note moyenne ≥ ${o.target.toFixed(1)}`;
    case 'reputation':
      return `réputation ≥ ${o.target}`;
    case 'cleanSheets':
      return `${o.target} clean sheets`;
    case 'contributions':
      return `${o.target} buts + passes décisives`;
    default:
      return `${o.target}`;
  }
}

/** Progression actuelle d'un objectif de sponsor. */
export function sponsorProgress(career: Career, sponsorId: string): { value: number; target: number; achieved: boolean } {
  const def = getSponsor(sponsorId);
  if (!def) return { value: 0, target: 1, achieved: false };
  const s = career.seasonStats;
  const o = def.objective;
  let value = 0;
  switch (o.kind) {
    case 'goals':
      value = s.goals;
      break;
    case 'assists':
      value = s.assists;
      break;
    case 'appearances':
      value = s.appearances;
      break;
    case 'rating':
      value = s.ratedMatches > 0 ? Math.round((s.ratingSum / s.ratedMatches) * 100) / 100 : 0;
      break;
    case 'reputation':
      value = Math.round(career.player.gauges.reputation);
      break;
    case 'cleanSheets':
      value = s.cleanSheets;
      break;
    case 'contributions':
      value = s.goals + s.assists;
      break;
  }
  return { value, target: o.target, achieved: value >= o.target };
}

function signSponsor(career: Career, sponsorId: string, rng: Rng, feeMult = 1): string {
  const def = getSponsor(sponsorId);
  if (!def) return 'Offre introuvable.';
  const fee = Math.round(def.signingFee * feeMult);
  career.sponsors.push({ id: def.id, until: addWeeks(now(career), def.seasons * 46), progress: 0, achieved: false });
  career.finances = addTransaction(career.finances, {
    season: career.clock.year,
    week: career.clock.week,
    label: `Signature ${def.brand}`,
    amount: fee,
    category: 'sponsor',
  });
  pushMessage(career, rng, {
    from: def.brand,
    category: 'finances',
    subject: 'Bienvenue dans la famille',
    body: `Contrat signé ! Objectif annuel : ${describeObjective(def.objective)}. Ta rémunération hebdomadaire de ${def.weeklyPay.toLocaleString('fr-FR')} € est versée chaque semaine.`,
  });
  return `Contrat signé avec ${def.brand} (+${fee.toLocaleString('fr-FR')} €).`;
}

/** Bilan des sponsors en fin de saison : bonus, ruptures, expirations. */
export function evaluateSponsors(career: Career, rng: Rng): ProgressEvent[] {
  const events: ProgressEvent[] = [];
  const t = now(career);
  const kept: Career['sponsors'] = [];
  for (const sp of career.sponsors) {
    const def = getSponsor(sp.id);
    if (!def) continue;
    const prog = sponsorProgress(career, sp.id);
    if (prog.achieved) {
      career.finances = addTransaction(career.finances, {
        season: career.clock.year,
        week: career.clock.week,
        label: `Bonus objectif ${def.brand}`,
        amount: def.bonus,
        category: 'sponsor',
      });
      events.push({ text: `Objectif ${def.brand} atteint : bonus de ${def.bonus.toLocaleString('fr-FR')} € !`, tone: 'good' });
    } else if (rng.chance(0.5)) {
      events.push({ text: `${def.brand} rompt le contrat : objectif non atteint (${prog.value}/${prog.target}).`, tone: 'bad' });
      continue;
    } else {
      events.push({ text: `${def.brand} est déçu (objectif ${prog.value}/${prog.target}) mais maintient le contrat.`, tone: 'neutral' });
    }
    if (sp.until <= t) {
      events.push({ text: `Fin du contrat d'image avec ${def.brand}.`, tone: 'neutral' });
      continue;
    }
    kept.push({ ...sp, achieved: false, progress: 0 });
  }
  career.sponsors = kept;
  return events;
}

// ---------------------------------------------------------------------------
// Effets
// ---------------------------------------------------------------------------

function applyEffects(career: Career, effects: EventEffect[], rng: Rng): string[] {
  const notes: string[] = [];
  const p = career.player;
  for (const e of effects) {
    switch (e.kind) {
      case 'gauge':
        p.gauges[e.key] = clamp(p.gauges[e.key] + e.delta, 0, 100);
        break;
      case 'relation':
        p.relations[e.key] = clamp(p.relations[e.key] + e.delta, 0, 100);
        break;
      case 'money':
        career.finances = addTransaction(career.finances, { season: career.clock.year, week: career.clock.week, label: e.label, amount: e.amount, category: 'divers' });
        break;
      case 'wages': {
        const amount = Math.round(career.contract.weeklyWage * e.weeks);
        career.finances = addTransaction(career.finances, { season: career.clock.year, week: career.clock.week, label: e.label, amount, category: amount >= 0 ? 'sponsor' : 'divers' });
        break;
      }
      case 'attribute':
        p.attributes[e.key] = clamp(p.attributes[e.key] + e.delta, 1, 99);
        break;
      case 'potential':
        p.potential = clamp(p.potential + e.delta, Math.max(70, computeGen(p.attributes, p.position)), 99);
        break;
      case 'discipline':
        p.discipline = clamp(p.discipline + e.delta, 0, 100);
        break;
      case 'injury':
        if (!p.injury) notes.push(applyInjury(career, rng, 'hors match', e.maxSeverity));
        break;
      case 'flag':
        career.flags[e.key] = e.value;
        break;
      case 'counter':
        career.counters[e.key] += e.delta;
        break;
      case 'status':
        career.statusPressure += e.delta * 2;
        break;
      case 'rival':
        for (const r of career.rivals) r.relation = clamp(r.relation + e.delta, 0, 100);
        break;
      case 'schedule':
        career.scheduledEvents.push({ eventId: e.eventId, at: addWeeks(now(career), Math.max(1, e.inWeeks)), context: {} });
        break;
      case 'trait': {
        if (p.traits.includes(e.id) || p.traits.length >= MAX_ACTIVE_TRAITS) break;
        const opposed = OPPOSING_TRAITS.some(([a, b]) => (a === e.id && p.traits.includes(b)) || (b === e.id && p.traits.includes(a)));
        if (opposed) break;
        p.traits.push(e.id);
        notes.push(`Nouveau trait : « ${getTrait(e.id).name} ».`);
        break;
      }
      case 'captain':
        p.isCaptain = true;
        break;
      case 'transferRequest':
        notes.push(requestTransfer(career));
        break;
    }
  }
  return notes;
}

// ---------------------------------------------------------------------------
// Résolution d'une décision
// ---------------------------------------------------------------------------

function resolveSpecial(career: Career, ev: PendingEvent, optionId: string, rng: Rng): string | null {
  switch (ev.eventId) {
    case 'dual_nationality':
      return resolveDualNationality(career, optionId, rng);
    case 'nemesis_press':
      return answerNemesis(career, optionId);
    case 'life_meet':
    case 'life_move_in':
    case 'life_proposal':
    case 'life_baby':
    case 'life_crisis':
      return resolvePrivateEvent(career, ev.eventId, optionId, ev.context, rng) ?? '';
    case 'crisis_doping':
    case 'crisis_tax_audit':
    case 'crisis_burnout':
    case 'crisis_toxic_entourage':
      return resolveCrisisEvent(career, ev.eventId, optionId, ev.context, rng) ?? '';
    case 'mentor_offer':
      return optionId === 'accept' ? startMentorship(career, ev.context, rng) : 'Tu déclines poliment : ta carrière reste ta priorité.';
    case 'sponsor_offer': {
      const id = ev.context.sponsorId ?? '';
      if (optionId === 'accept') return signSponsor(career, id, rng);
      if (optionId === 'negotiate') {
        if (rng.chance(0.55)) return `${signSponsor(career, id, rng, 1.4)} Ta négociation a payé : +40 % sur la prime.`;
        return 'La marque se retire : « Nous ne pouvons pas aller plus loin. »';
      }
      return 'Tu déclines poliment l\'offre.';
    }
    case 'transfer_blocked': {
      const offer = career.offers.find((o) => o.id === ev.context.offerId);
      if (!offer) return 'L\'offre n\'est plus d\'actualité.';
      if (optionId === 'accept') {
        offer.status = 'refused';
        career.player.gauges.morale = clamp(career.player.gauges.morale - 6, 0, 100);
        career.player.relations.fans = clamp(career.player.relations.fans + 3, 0, 100);
        return 'Tu restes. Les supporters saluent ton professionnalisme, mais tu as un pincement au cœur.';
      }
      if (optionId === 'standoff') {
        career.standoff = { since: now(career), targetOfferId: offer.id };
        career.player.relations.coach = clamp(career.player.relations.coach - 12, 0, 100);
        career.player.relations.fans = clamp(career.player.relations.fans - 10, 0, 100);
        career.statusPressure -= 3;
        if (rng.chance(0.35)) {
          const text = executeOffer(career, offer, rng, 'Face à ta détermination, le club cède !').map((e) => e.text).join(' ');
          return text;
        }
        return 'Tu refuses de t\'entraîner avec le groupe. Le bras de fer est engagé : chaque semaine, le club peut céder… ou te sanctionner.';
      }
      career.player.relations.media = clamp(career.player.relations.media + 3, 0, 100);
      career.player.relations.dressingRoom = clamp(career.player.relations.dressingRoom - 6, 0, 100);
      career.player.relations.fans = clamp(career.player.relations.fans - 6, 0, 100);
      offer.status = 'agreed';
      const second = finalizeAgreedOffer(career, offer.id, rng);
      return second.length > 0 && career.clubId === offer.clubId ? second.map((e) => e.text).join(' ') : 'Ta sortie médiatique fait grand bruit, mais le club ne cède pas.';
    }
    case 'loyalty_rival': {
      const offer = career.offers.find((o) => o.id === ev.context.offerId);
      if (optionId === 'refuse') {
        if (offer) offer.status = 'refused';
        career.player.relations.fans = clamp(career.player.relations.fans + 8, 0, 100);
        career.player.relations.media = clamp(career.player.relations.media + 2, 0, 100);
        return '« Jamais chez eux ! » Les supporters scandent ton nom au stade.';
      }
      if (optionId === 'listen') {
        career.player.relations.fans = clamp(career.player.relations.fans - 8, 0, 100);
        return 'Tes déclarations provoquent la colère des supporters. L\'offre reste sur la table.';
      }
      return 'Ton silence entretient le suspense.';
    }
    default:
      return resolveLifeEvent(career, ev.eventId, optionId, ev.context, rng);
  }
}

/** Résout une décision : applique les effets et renvoie le texte de l'issue. */
export function resolveEvent(career: Career, uid: string, optionId: string, rng: Rng): string {
  const idx = career.pendingEvents.findIndex((e) => e.uid === uid);
  const ev = career.pendingEvents[idx];
  if (!ev) return '';
  const special = resolveSpecial(career, ev, optionId, rng);
  career.pendingEvents.splice(idx, 1);
  if (special !== null) return special;
  const tpl = findEvent(ev.eventId);
  const choice = tpl?.choices.find((c) => c.id === optionId);
  if (!tpl || !choice) return '';
  const vars = eventVariables(career);
  const texts: string[] = [];
  if (choice.effects) texts.push(...applyEffects(career, choice.effects, rng));
  if (choice.text) texts.unshift(fillText(choice.text, vars));
  if (choice.chance) {
    const ok = rng.chance(chanceOf(career, choice));
    const outcome = ok ? choice.chance.success : choice.chance.failure;
    texts.unshift(fillText(outcome.text, vars));
    texts.push(...applyEffects(career, outcome.effects, rng));
  }
  return texts.join(' ');
}
