import type { Career, PendingEvent, PrivateLife } from '../store/types';
import { FEMALE_FIRST_NAMES, MALE_FIRST_NAMES, PARTNER_JOBS } from '../data/dynasty';
import { getClub } from '../data/clubs';
import { getLeague } from '../data/leagues';
import { addTransaction } from './finance';
import { clamp, Rng } from './random';
import { generatePersonName } from './squad';
import { absoluteWeek, weeksBetween } from './time';
import { pushMessage } from './inbox';

// ============================================================================
// Vie privée (v3) : rencontres, couple, mariage, enfants. Influence le moral,
// l'énergie et les choix de carrière (départ à l'étranger, rythme de vie).
// ============================================================================

export function emptyPrivateLife(): PrivateLife {
  return { status: 'single', partnerName: null, partnerSex: null, partnerJob: null, partnerRoots: null, harmony: 60, since: null, children: [], breakups: 0 };
}

function now(career: Career): number {
  return absoluteWeek(career.clock.year, career.clock.week);
}

export function partnerWord(life: PrivateLife): string {
  if (life.status === 'married') return life.partnerSex === 'M' ? 'ton mari' : 'ta femme';
  return life.partnerSex === 'M' ? 'ton compagnon' : 'ta compagne';
}

export function relationshipLabel(life: PrivateLife): string {
  switch (life.status) {
    case 'single':
      return 'Célibataire';
    case 'dating':
      return 'Nouvelle relation';
    case 'couple':
      return 'En couple';
    case 'married':
      return 'Marié(e)';
  }
}

function lifeEvent(rng: Rng, eventId: string, title: string, body: string, options: PendingEvent['options'], context: Record<string, string> = {}): PendingEvent {
  return { uid: rng.id('ev'), eventId, title, body, from: 'Vie privée', options, context, style: 'event' };
}

/** Événement de vie privée de la semaine (au plus un). */
export function maybePrivateEvent(career: Career, rng: Rng): PendingEvent | null {
  const life = career.privateLife;
  const p = career.player;
  const t = now(career);
  const last = career.eventLog.life_event;
  if (last !== undefined && weeksBetween(last, t) < 8) return null;
  const since = life.since === null ? 0 : weeksBetween(life.since, t);
  let ev: PendingEvent | null = null;

  if (life.status === 'single' && p.age >= 19 && rng.chance(0.025 + p.gauges.reputation / 4000)) {
    const sex: 'F' | 'M' = rng.chance(0.85) ? 'F' : 'M';
    const country = rng.chance(0.7) ? getLeague(getClub(career.clubId).leagueId).countryCode : p.nationality;
    const last = generatePersonName(country, rng).lastName;
    const first = rng.pick(sex === 'F' ? FEMALE_FIRST_NAMES : MALE_FIRST_NAMES);
    const job = rng.pick(PARTNER_JOBS);
    ev = lifeEvent(
      rng,
      'life_meet',
      'Coup de foudre ?',
      `Lors d'un gala caritatif, tu rencontres ${first} ${last}, ${job}. Le courant passe immédiatement… mais ta saison est chargée.`,
      [
        { id: 'date', label: 'Proposer un dîner', hint: 'Une relation commence' },
        { id: 'focus', label: 'Rester concentré sur le foot', hint: null },
      ],
      { name: `${first} ${last}`, sex, job, roots: country },
    );
  } else if (life.status === 'dating' && since >= 20 && rng.chance(0.08)) {
    ev = lifeEvent(rng, 'life_move_in', 'S\'installer ensemble ?', `${life.partnerName} te propose d'emménager ensemble. Une vraie stabilité… mais aussi moins de liberté.`, [
      { id: 'yes', label: 'Emménager ensemble', hint: 'Moral +, sorties moins faciles' },
      { id: 'no', label: 'Pas encore', hint: 'Harmonie −' },
    ]);
  } else if (life.status === 'couple' && since >= 60 && rng.chance(0.05)) {
    ev = lifeEvent(rng, 'life_proposal', 'Demande en mariage', `Après plus d'un an de vie commune avec ${life.partnerName}, la question se pose : et si tu faisais ta demande ?`, [
      { id: 'propose', label: 'Faire ta demande', hint: 'Cérémonie : 60 000 € à 400 000 € selon ton train de vie' },
      { id: 'wait', label: 'Attendre encore', hint: 'Harmonie −' },
    ]);
  } else if ((life.status === 'couple' || life.status === 'married') && since >= 40 && life.children.length < 4 && !life.children.some((c) => career.clock.year - c.birthYear < 2) && rng.chance(life.status === 'married' ? 0.03 : 0.012)) {
    ev = lifeEvent(rng, 'life_baby', 'Une grande nouvelle', `${life.partnerName} t'annonce que vous allez être parents ! Le terme est prévu dans quelques mois.`, [
      { id: 'joy', label: 'Laisser éclater ta joie', hint: 'Moral ++, nuits plus courtes' },
    ]);
  } else if (life.status !== 'single' && life.harmony < 18 && rng.chance(0.25)) {
    ev = lifeEvent(rng, 'life_crisis', 'Le couple vacille', `${life.partnerName} te reproche ton absence et ta vie entièrement tournée vers le football.`, [
      { id: 'therapy', label: 'Consulter un thérapeute de couple', hint: '5 000 €, harmonie +' },
      { id: 'holiday', label: 'Partir en vacances (sans le club)', hint: 'Relation coach −, harmonie ++' },
      { id: 'split', label: 'Se séparer', hint: life.status === 'married' ? 'Divorce coûteux' : 'Moral −' },
    ]);
  }
  if (ev) career.eventLog.life_event = t;
  return ev;
}

/** Résolution des décisions de vie privée. Renvoie null si l'événement ne relève pas de ce module. */
export function resolvePrivateEvent(career: Career, eventId: string, optionId: string, context: Record<string, string>, rng: Rng): string | null {
  const life = career.privateLife;
  const p = career.player;
  const t = now(career);
  switch (eventId) {
    case 'life_meet':
      if (optionId !== 'date') return 'Tu restes concentré. Le football d\'abord.';
      life.status = 'dating';
      life.partnerName = context.name ?? 'Une inconnue';
      life.partnerSex = context.sex === 'M' ? 'M' : 'F';
      life.partnerJob = context.job ?? null;
      life.partnerRoots = context.roots ?? p.nationality;
      life.harmony = 70;
      life.since = t;
      p.gauges.morale = clamp(p.gauges.morale + 8, 0, 100);
      return `Le dîner est parfait. Tu entames une relation avec ${life.partnerName}.`;
    case 'life_move_in':
      if (optionId === 'yes') {
        life.status = 'couple';
        life.since = t;
        life.harmony = clamp(life.harmony + 10, 0, 100);
        p.gauges.morale = clamp(p.gauges.morale + 5, 0, 100);
        p.discipline = clamp(p.discipline + 3, 0, 100);
        return `Vous emménagez ensemble. ${life.partnerName} t'apporte un équilibre précieux.`;
      }
      life.harmony = clamp(life.harmony - 12, 0, 100);
      return `${life.partnerName} est déçu·e, mais respecte ton choix.`;
    case 'life_proposal': {
      if (optionId !== 'propose') {
        life.harmony = clamp(life.harmony - 10, 0, 100);
        return 'Tu repousses la question. Un froid s\'installe.';
      }
      const cost = Math.round(clamp(career.finances.balance * 0.05, 60_000, 400_000));
      career.finances = addTransaction(career.finances, { season: career.clock.year, week: career.clock.week, label: 'Mariage', amount: -cost, category: 'train de vie' });
      life.status = 'married';
      life.since = t;
      life.harmony = clamp(life.harmony + 20, 0, 100);
      p.gauges.morale = clamp(p.gauges.morale + 12, 0, 100);
      p.relations.fans = clamp(p.relations.fans + 2, 0, 100);
      p.relations.media = clamp(p.relations.media + 3, 0, 100);
      return `${life.partnerName} a dit oui ! Le mariage fait la une des magazines (${cost.toLocaleString('fr-FR')} €).`;
    }
    case 'life_baby': {
      const sex: 'F' | 'M' = rng.chance(0.5) ? 'F' : 'M';
      const firstName = rng.pick(sex === 'F' ? FEMALE_FIRST_NAMES : MALE_FIRST_NAMES);
      life.children.push({ firstName, sex, birthYear: career.clock.year });
      life.harmony = clamp(life.harmony + 15, 0, 100);
      p.gauges.morale = clamp(p.gauges.morale + 15, 0, 100);
      p.gauges.energy = clamp(p.gauges.energy - 10, 0, 100);
      pushMessage(career, rng, { from: 'Famille', category: 'club', subject: `Bienvenue ${firstName} !`, body: `${firstName} est né${sex === 'F' ? 'e' : ''}. Le club et les supporters t'envoient leurs félicitations. Un jour, peut-être, ${sex === 'F' ? 'elle' : 'il'} reprendra le flambeau (Mode Héritage).` });
      return `Naissance de ${firstName} ! Les nuits vont être courtes, mais le bonheur est immense.`;
    }
    case 'life_crisis':
      if (optionId === 'therapy') {
        career.finances = addTransaction(career.finances, { season: career.clock.year, week: career.clock.week, label: 'Thérapie de couple', amount: -5_000, category: 'train de vie' });
        life.harmony = clamp(life.harmony + 25, 0, 100);
        return 'Les séances vous aident à vous retrouver.';
      }
      if (optionId === 'holiday') {
        life.harmony = clamp(life.harmony + 35, 0, 100);
        p.relations.coach = clamp(p.relations.coach - 8, 0, 100);
        p.gauges.energy = clamp(p.gauges.energy + 15, 0, 100);
        return 'Une escapade improvisée sauve votre couple… le coach, lui, n\'a pas apprécié.';
      }
      return breakUp(career);
  }
  return null;
}

/** Séparation (ou divorce : la moitié de la trésorerie accumulée pendant le mariage, plafonnée). */
export function breakUp(career: Career): string {
  const life = career.privateLife;
  const p = career.player;
  const name = life.partnerName ?? 'ton ex';
  let text = `Tu te sépares de ${name}.`;
  if (life.status === 'married') {
    const cost = Math.round(Math.max(0, career.finances.balance) * 0.3);
    if (cost > 0) career.finances = addTransaction(career.finances, { season: career.clock.year, week: career.clock.week, label: 'Divorce', amount: -cost, category: 'divers' });
    text = `Divorce prononcé avec ${name} (${cost.toLocaleString('fr-FR')} €). Les tabloïds s'en donnent à cœur joie.`;
    p.relations.media = clamp(p.relations.media - 4, 0, 100);
  }
  life.status = 'single';
  life.partnerName = null;
  life.partnerSex = null;
  life.partnerJob = null;
  life.partnerRoots = null;
  life.since = null;
  life.harmony = 60;
  life.breakups++;
  p.gauges.morale = clamp(p.gauges.morale - 15, 0, 100);
  return text;
}

/** Hebdomadaire : érosion naturelle de l'harmonie, effets des enfants en bas âge. */
export function weeklyPrivateLife(career: Career, actions: string[]): void {
  const life = career.privateLife;
  const p = career.player;
  if (life.status === 'single') return;
  const family = actions.filter((a) => a === 'family_rest').length;
  const nights = actions.filter((a) => a === 'night_out').length;
  life.harmony = clamp(life.harmony - 0.3 + family * 4 - nights * 5 + (life.harmony < 40 ? 0.15 : 0), 0, 100);
  if (life.harmony >= 70) p.gauges.morale = clamp(p.gauges.morale + 0.5, 0, 100);
  else if (life.harmony < 30) p.gauges.morale = clamp(p.gauges.morale - 0.8, 0, 100);
  const baby = life.children.some((c) => career.clock.year - c.birthYear < 1);
  if (baby) p.gauges.energy = clamp(p.gauges.energy - 1.5, 0, 100);
}

/** Effet d'un transfert sur le couple : un départ à l'étranger peut contrarier le/la partenaire. */
export function onTransfer(career: Career, newClubId: string): string | null {
  const life = career.privateLife;
  if (life.status === 'single' || !life.partnerRoots) return null;
  const country = getLeague(getClub(newClubId).leagueId).countryCode;
  if (country === life.partnerRoots) {
    life.harmony = clamp(life.harmony + 5, 0, 100);
    return null;
  }
  const kids = life.children.length;
  const hit = 12 + kids * 6 + (life.status === 'married' ? 4 : 0);
  life.harmony = clamp(life.harmony - hit, 0, 100);
  career.player.gauges.morale = clamp(career.player.gauges.morale - 4, 0, 100);
  return `${life.partnerName} vit mal ce départ à l'étranger${kids > 0 ? ' avec les enfants' : ''} (harmonie −${hit}).`;
}

/** Message d'avertissement pour une offre à l'étranger (affiché dans le mercato). */
export function transferWarning(career: Career, clubId: string): string | null {
  const life = career.privateLife;
  if (life.status === 'single' || !life.partnerRoots) return null;
  const country = getLeague(getClub(clubId).leagueId).countryCode;
  if (country === life.partnerRoots) return null;
  return `${partnerWord(life).replace(/^./, (c) => c.toUpperCase())} ne souhaite pas quitter son pays${life.children.length > 0 ? ' avec les enfants' : ''} : ce transfert pèsera sur votre couple.`;
}
