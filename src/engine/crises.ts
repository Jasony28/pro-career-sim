import type { ActiveCrisis, Career, CrisisId, CrisisState, PendingEvent } from '../store/types';
import { CRISES, DOPING_SUPPLEMENTS, TOXIC_PEOPLE } from '../data/dynasty';
import { addTransaction } from './finance';
import { clamp, Rng } from './random';
import { absoluteWeek, weeksBetween } from './time';

// ============================================================================
// Crises majeures (v3) : contrôle antidopage, redressement fiscal, burn-out,
// entourage toxique. Chaque crise est une décision, puis un état actif.
// ============================================================================

const CRISIS_COOLDOWN = 30;

export function emptyCrises(): CrisisState {
  return { active: [], history: [] };
}

function now(career: Career): number {
  return absoluteWeek(career.clock.year, career.clock.week);
}

export function hasCrisis(career: Career, id: CrisisId): boolean {
  return career.crises.active.some((c) => c.id === id);
}

function crisisEvent(rng: Rng, id: CrisisId, body: string, options: PendingEvent['options'], context: Record<string, string> = {}): PendingEvent {
  return { uid: rng.id('ev'), eventId: `crisis_${id}`, title: `${CRISES[id].icon} ${CRISES[id].title}`, body, from: 'Alerte', options, context, style: 'event' };
}

/** Déclenche éventuellement une crise (au plus une à la fois, délai entre deux crises). */
export function maybeCrisis(career: Career, rng: Rng): PendingEvent | null {
  const p = career.player;
  if (career.player.age < 18 || career.crises.active.length > 0) return null;
  const t = now(career);
  const last = career.eventLog.crisis;
  if (last !== undefined && weeksBetween(last, t) < CRISIS_COOLDOWN) return null;
  const balance = career.finances.balance;
  const fame = p.gauges.reputation;
  const chances: Array<[CrisisId, number]> = [
    ['doping', 0.0022 + (p.discipline < 50 ? 0.002 : 0) + (career.lifestyle.staff.includes('chef') ? -0.001 : 0)],
    ['tax_audit', balance > 3_000_000 ? 0.001 + (career.agent === 'family' || career.agent === 'local' ? 0.0015 : 0) : 0],
    ['burnout', (fame > 55 && p.gauges.morale < 50 && !career.lifestyle.staff.includes('mental') ? 0.015 : fame > 60 && !career.lifestyle.staff.includes('mental') ? 0.0012 : 0) + ((career.life?.wellbeing ?? 60) < 30 ? 0.008 : 0)],
    // Les tentations (fêtes, casino, amis profiteurs) ouvrent la porte à l'entourage toxique.
    ['toxic_entourage', (balance > 1_000_000 && career.counters.nightOuts > 8 ? 0.003 : balance > 1_000_000 ? 0.0008 : 0) + (balance > 500_000 ? (career.life?.temptation ?? 0) / 12_000 : 0)],
  ];
  for (const [id, chance] of chances) {
    if (chance <= 0 || !rng.chance(chance)) continue;
    career.eventLog.crisis = t;
    switch (id) {
      case 'doping': {
        const product = rng.pick(DOPING_SUPPLEMENTS);
        return crisisEvent(rng, 'doping', `Ton contrôle antidopage de la semaine dernière est positif. En cause : ${product}. Tu risques une lourde suspension et ta réputation est en jeu.`, [
          { id: 'appeal', label: 'Prendre un avocat spécialisé et faire appel', hint: '80 000 € · 60 % de chances d\'être blanchi' },
          { id: 'accept', label: 'Reconnaître l\'erreur et accepter la sanction', hint: 'Suspension réduite, image préservée' },
          { id: 'deny', label: 'Nier en bloc dans les médias', hint: 'Risqué : si la contre-expertise confirme, c\'est le scandale' },
        ], { product });
      }
      case 'tax_audit': {
        const amount = Math.round((balance * rng.float(0.08, 0.2)) / 1000) * 1000;
        return crisisEvent(rng, 'tax_audit', `L'administration fiscale te réclame ${amount.toLocaleString('fr-FR')} € au titre de tes droits à l'image et de montages jugés abusifs.`, [
          { id: 'pay', label: 'Payer et tourner la page', hint: `−${amount.toLocaleString('fr-FR')} €` },
          { id: 'settle', label: 'Négocier une transaction', hint: '≈ 60 % du montant, procédure de 10 semaines' },
          { id: 'fight', label: 'Contester devant les tribunaux', hint: '50 000 € d\'avocats · 50/50 : tout ou rien (+ pénalités)' },
        ], { amount: String(amount) });
      }
      case 'burnout':
        return crisisEvent(rng, 'burnout', 'Critiques incessantes, réseaux sociaux, sollicitations : tu dors mal, tu n\'as plus envie d\'aller à l\'entraînement. Le staff médical parle de burn-out.', [
          { id: 'mental', label: 'Engager un préparateur mental', hint: '1 800 €/semaine · sortie de crise rapide' },
          { id: 'break', label: 'Faire une pause de deux semaines', hint: 'Énergie ++, coach mécontent' },
          { id: 'push', label: 'Serrer les dents', hint: 'La crise dure plus longtemps' },
        ]);
      case 'toxic_entourage': {
        const who = rng.pick(TOXIC_PEOPLE);
        return crisisEvent(rng, 'toxic_entourage', `${who.charAt(0).toUpperCase()}${who.slice(1)} vit à tes crochets : dépenses à ton nom, soirées, promesses faites en ton nom à des « partenaires »…`, [
          { id: 'cut', label: 'Couper les ponts', hint: 'Moral −, problème réglé' },
          { id: 'keep', label: 'Laisser faire, c\'est la famille', hint: 'Dépenses et indiscipline chaque semaine' },
          { id: 'manager', label: 'Engager un gestionnaire de patrimoine', hint: '40 000 € · protège tes finances' },
        ], { who });
      }
    }
  }
  return null;
}

function activate(career: Career, id: CrisisId, weeks: number, detail = ''): void {
  career.crises.active.push({ id, since: now(career), weeksLeft: weeks, detail });
}

function close(career: Career, id: CrisisId, outcome: string): void {
  career.crises.active = career.crises.active.filter((c) => c.id !== id);
  career.crises.history.unshift({ id, season: career.clock.year, outcome });
  career.crises.history = career.crises.history.slice(0, 20);
}

function pay(career: Career, amount: number, label: string): void {
  career.finances = addTransaction(career.finances, { season: career.clock.year, week: career.clock.week, label, amount: -Math.round(amount), category: 'divers' });
}

/** Résolution des décisions de crise. Renvoie null si l'événement n'en relève pas. */
export function resolveCrisisEvent(career: Career, eventId: string, optionId: string, context: Record<string, string>, rng: Rng): string | null {
  const p = career.player;
  const rep = (d: number) => (p.gauges.reputation = clamp(p.gauges.reputation + d, 0, 100));
  switch (eventId) {
    case 'crisis_doping': {
      if (optionId === 'appeal') {
        pay(career, 80_000, 'Avocat — affaire de dopage');
        if (rng.chance(0.6)) {
          close(career, 'doping', 'Blanchi en appel');
          return 'Le tribunal reconnaît la contamination involontaire : tu es blanchi !';
        }
        p.suspension += 10;
        rep(-6);
        close(career, 'doping', 'Appel rejeté : 10 matchs de suspension');
        return 'Appel rejeté : 10 matchs de suspension.';
      }
      if (optionId === 'accept') {
        p.suspension += 6;
        rep(-2);
        p.relations.media = clamp(p.relations.media + 3, 0, 100);
        close(career, 'doping', 'Sanction acceptée : 6 matchs');
        return 'Ta franchise est saluée. Suspension de 6 matchs.';
      }
      if (rng.chance(0.3)) {
        close(career, 'doping', 'Contre-expertise négative');
        p.relations.fans = clamp(p.relations.fans + 4, 0, 100);
        return 'Coup de théâtre : la contre-expertise est négative. Tu sors renforcé.';
      }
      p.suspension += 16;
      rep(-12);
      p.relations.media = clamp(p.relations.media - 15, 0, 100);
      p.relations.coach = clamp(p.relations.coach - 10, 0, 100);
      close(career, 'doping', 'Scandale : 16 matchs de suspension');
      return 'La contre-expertise confirme. Scandale international : 16 matchs de suspension et image ternie.';
    }
    case 'crisis_tax_audit': {
      const amount = Number(context.amount ?? 0);
      if (optionId === 'pay') {
        pay(career, amount, 'Redressement fiscal');
        close(career, 'tax_audit', 'Redressement payé');
        return 'Tu règles la note. L\'affaire est close.';
      }
      if (optionId === 'settle') {
        activate(career, 'tax_audit', 10, String(Math.round(amount * 0.6)));
        return 'Ton avocat fiscaliste ouvre les négociations. Verdict dans 10 semaines.';
      }
      pay(career, 50_000, 'Avocats — contentieux fiscal');
      if (rng.chance(0.5)) {
        close(career, 'tax_audit', 'Procès gagné');
        return 'Victoire au tribunal : le redressement est annulé !';
      }
      pay(career, amount * 1.4, 'Redressement fiscal + pénalités');
      rep(-5);
      close(career, 'tax_audit', 'Procès perdu : pénalités');
      return 'Procès perdu : redressement majoré de 40 % de pénalités, et ton image en prend un coup.';
    }
    case 'crisis_burnout': {
      if (optionId === 'mental') {
        if (!career.lifestyle.staff.includes('mental')) career.lifestyle.staff.push('mental');
        activate(career, 'burnout', 4);
        return 'Ton préparateur mental t\'aide à couper avec les réseaux sociaux. Sortie de crise en vue.';
      }
      if (optionId === 'break') {
        p.gauges.energy = 100;
        p.relations.coach = clamp(p.relations.coach - 8, 0, 100);
        activate(career, 'burnout', 6);
        return 'Tu t\'accordes une pause. Le coach grince des dents.';
      }
      activate(career, 'burnout', 14);
      return 'Tu continues comme si de rien n\'était… mais quelque chose s\'est cassé.';
    }
    case 'crisis_toxic_entourage': {
      const who = context.who ?? 'un proche';
      if (optionId === 'cut') {
        p.gauges.morale = clamp(p.gauges.morale - 10, 0, 100);
        close(career, 'toxic_entourage', `Rupture avec ${who}`);
        return `Tu coupes les ponts avec ${who}. Douloureux, mais nécessaire.`;
      }
      if (optionId === 'manager') {
        pay(career, 40_000, 'Gestionnaire de patrimoine');
        activate(career, 'toxic_entourage', 3, who);
        return 'Un professionnel reprend la main sur tes comptes : les dérives s\'arrêtent bientôt.';
      }
      activate(career, 'toxic_entourage', 20, who);
      return `Tu laisses faire ${who}. Pour l'instant.`;
    }
  }
  return null;
}

/** Effets hebdomadaires des crises actives. Renvoie les messages du rapport. */
export function weeklyCrises(career: Career, rng: Rng): Array<{ text: string; tone: 'good' | 'bad' | 'neutral' }> {
  const out: Array<{ text: string; tone: 'good' | 'bad' | 'neutral' }> = [];
  const p = career.player;
  for (const c of [...career.crises.active]) {
    c.weeksLeft--;
    switch (c.id) {
      case 'burnout':
        p.gauges.form = clamp(p.gauges.form - 2, 0, 100);
        p.gauges.morale = Math.min(p.gauges.morale, 45);
        if (career.lifestyle.staff.includes('mental')) c.weeksLeft--;
        break;
      case 'toxic_entourage':
        pay(career, clamp(career.finances.balance * 0.004, 2_000, 60_000), 'Dépenses de l\'entourage');
        p.discipline = clamp(p.discipline - 0.6, 0, 100);
        if (rng.chance(0.03)) {
          p.relations.media = clamp(p.relations.media - 6, 0, 100);
          out.push({ text: `Scandale : ${c.detail} s'est fait arrêter en se présentant comme ton « agent ».`, tone: 'bad' });
        }
        break;
      case 'tax_audit':
        break;
      case 'doping':
        break;
    }
    if (c.weeksLeft <= 0) out.push({ text: endCrisis(career, c), tone: 'good' });
  }
  return out;
}

function endCrisis(career: Career, c: ActiveCrisis): string {
  switch (c.id) {
    case 'burnout':
      career.player.gauges.morale = clamp(career.player.gauges.morale + 15, 0, 100);
      close(career, 'burnout', 'Sortie de burn-out');
      return 'Tu sors enfin de ton burn-out : le plaisir de jouer revient.';
    case 'tax_audit':
      pay(career, Number(c.detail || 0), 'Transaction fiscale');
      close(career, 'tax_audit', 'Transaction conclue');
      return `Transaction fiscale conclue : ${Number(c.detail || 0).toLocaleString('fr-FR')} € réglés.`;
    case 'toxic_entourage':
      close(career, 'toxic_entourage', 'Entourage assaini');
      return 'Ton entourage est enfin assaini.';
    case 'doping':
      close(career, 'doping', 'Clos');
      return 'L\'affaire de dopage est close.';
  }
}
