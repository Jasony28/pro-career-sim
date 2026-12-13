import type { ActionId, Career, FamilyChild, LifeFocus, LifeFriend, LifeState, PendingEvent, Relative } from '../store/types';
import type { ProgressEvent } from './europe';
import { CAUSES, GIFTS, PHILANTHROPY_TIERS, getBusiness, getCar, getFocus, getVacation } from '../data/life';
import { FEMALE_FIRST_NAMES, MALE_FIRST_NAMES } from '../data/dynasty';
import { getSponsor } from '../data/sponsors';
import { addTransaction } from './finance';
import { pushMessage } from './inbox';
import { clamp, Rng } from './random';
import { generatePersonName } from './squad';
import { absoluteWeek, weeksBetween } from './time';

// ============================================================================
// Vie hors terrain (v4) : famille élargie, agenda, patrimoine, image publique,
// bien-être et entourage. S'appuie sur la vie privée (couple, enfants) existante.
// ============================================================================

const MAX_MOMENTS = 60;

function nowAbs(career: Career): number {
  return absoluteWeek(career.clock.year, career.clock.week);
}

/** Variation d'une jauge 0–100 avec rendements décroissants : plus elle est haute, plus elle est dure à monter. */
export function nudge(v: number, d: number): number {
  const eff = d > 0 ? d * Math.min(1, (100 - v) / 40) : d;
  return clamp(v + eff, 0, 100);
}

function money(n: number): string {
  return `${Math.round(n).toLocaleString('fr-FR')} €`;
}

function spend(career: Career, label: string, amount: number): void {
  if (amount === 0) return;
  career.finances = addTransaction(career.finances, { season: career.clock.year, week: career.clock.week, label, amount: -Math.round(amount), category: 'train de vie' });
}

function earn(career: Career, label: string, amount: number, category: 'divers' | 'investissement' | 'sponsor' = 'divers'): void {
  if (amount === 0) return;
  career.finances = addTransaction(career.finances, { season: career.clock.year, week: career.clock.week, label, amount: Math.round(amount), category });
}

/** Ajoute un grand moment au journal de vie. */
export function addMoment(career: Career, icon: string, text: string): void {
  const life = ensureLife(career);
  life.moments.unshift({ season: career.clock.year, week: career.clock.week, icon, text });
  if (life.moments.length > MAX_MOMENTS) life.moments.length = MAX_MOMENTS;
}

// ---------------------------------------------------------------------------
// État initial (déterministe : les anciennes sauvegardes obtiennent toujours la même famille)
// ---------------------------------------------------------------------------

export function defaultLife(career: Career): LifeState {
  const rng = new Rng((career.seed ^ 0x51f15e) >>> 0);
  const p = career.player;
  const nat = p.nationality;
  const relatives: Relative[] = [
    { id: 'father', role: 'father', firstName: rng.pick(MALE_FIRST_NAMES_OLD), sex: 'M', health: rng.int(70, 95), bond: rng.int(55, 85), alive: true },
    { id: 'mother', role: 'mother', firstName: rng.pick(FEMALE_FIRST_NAMES_OLD), sex: 'F', health: rng.int(75, 98), bond: rng.int(60, 90), alive: true },
  ];
  const siblings = rng.int(0, 2);
  for (let i = 0; i < siblings; i++) {
    const sex: 'F' | 'M' = rng.chance(0.5) ? 'F' : 'M';
    relatives.push({ id: `sib${i}`, role: 'sibling', firstName: rng.pick(sex === 'F' ? FEMALE_FIRST_NAMES : MALE_FIRST_NAMES), sex, health: 95, bond: rng.int(40, 85), alive: true });
  }
  const friends: LifeFriend[] = [];
  for (let i = 0; i < 2; i++) {
    const name = generatePersonName(nat, rng);
    friends.push({ id: `kid${i}`, firstName: name.firstName, lastName: name.lastName, origin: 'childhood', nature: rng.chance(0.35) ? 'profiteer' : 'loyal', revealed: false, bond: rng.int(60, 90), clubId: null });
  }
  return {
    wellbeing: 68,
    image: clamp(48 + (p.discipline - 60) / 4, 20, 80),
    buzz: clamp(8 + p.gauges.reputation / 4, 0, 100),
    temptation: 5,
    focus: 'balanced',
    relatives,
    friends,
    cars: [],
    businesses: [],
    charity: {},
    vacations: {},
    cooldowns: {},
    documentary: false,
    kidAtStadium: false,
    moments: [],
  };
}

const MALE_FIRST_NAMES_OLD = ['Jean', 'Patrick', 'Karim', 'Mamadou', 'Antonio', 'Thierry', 'Mohamed', 'Laurent', 'Pascal', 'Didier', 'José', 'Bruno'];
const FEMALE_FIRST_NAMES_OLD = ['Nathalie', 'Fatima', 'Isabelle', 'Aminata', 'Sandrine', 'Maria', 'Christine', 'Nadia', 'Valérie', 'Sylvie', 'Rosa', 'Karine'];

/** Lecture sans effet de bord (écrans). */
export function lifeOf(career: Career): LifeState {
  return career.life ?? defaultLife(career);
}

/** Accès moteur : crée l'état s'il manque (anciennes sauvegardes). */
export function ensureLife(career: Career): LifeState {
  if (!career.life) career.life = defaultLife(career);
  return career.life;
}

export function childAge(career: Career, c: FamilyChild): number {
  return Math.max(0, career.clock.year - c.birthYear);
}

export function childBond(c: FamilyChild): number {
  return c.bond ?? 60;
}

/** Âge approximatif d'un parent. */
export function relativeAge(career: Career, r: Relative): number {
  const base = r.role === 'sibling' ? 0 : r.role === 'father' ? 29 : 27;
  return career.player.age + base + (r.role === 'sibling' ? (r.id === 'sib0' ? 3 : -2) : 0);
}

// ---------------------------------------------------------------------------
// Libellés
// ---------------------------------------------------------------------------

export function imageStyle(life: LifeState, career: Career): { label: string; icon: string; tone: string } {
  if (life.image < 35) return { label: 'Bad boy', icon: '😈', tone: 'text-rose-300' };
  if (life.buzz >= 60 && life.image < 70) return { label: 'Star des réseaux', icon: '📱', tone: 'text-fuchsia-300' };
  if (life.image >= 70) return { label: career.privateLife.status === 'married' || career.privateLife.children.length > 0 ? 'Gendre idéal' : 'Exemplaire', icon: '😇', tone: 'text-emerald-300' };
  if (life.buzz < 25) return { label: 'Discret', icon: '🤫', tone: 'text-slate-300' };
  return { label: 'Image solide', icon: '🙂', tone: 'text-sky-300' };
}

export function wellbeingLabel(v: number): string {
  if (v >= 80) return 'Épanoui';
  if (v >= 60) return 'Serein';
  if (v >= 40) return 'Sous pression';
  if (v >= 20) return 'Fragile';
  return 'Au bord de la rupture';
}

export function philanthropyTotal(life: LifeState): number {
  return Object.values(life.charity).reduce((s, v) => s + v, 0);
}

export function philanthropyTier(life: LifeState): string {
  const total = philanthropyTotal(life);
  let label = PHILANTHROPY_TIERS[0]!.label;
  for (const t of PHILANTHROPY_TIERS) if (total >= t.min) label = t.label;
  return label;
}

/** Multiplicateur des contrats d'image selon l'image publique (0,85 → 1,15). */
export function sponsorImageMult(career: Career): number {
  const life = career.life;
  if (!life) return 1;
  return clamp(0.85 + life.image / 333 + life.buzz / 1000, 0.8, 1.25);
}

export function carsWeeklyCost(life: LifeState): number {
  return life.cars.reduce((s, id) => s + (getCar(id)?.weeklyCost ?? 0), 0);
}

export function garageValue(life: LifeState): number {
  return life.cars.reduce((s, id) => {
    const c = getCar(id);
    return s + (c ? c.price * c.resale : 0);
  }, 0);
}

export function businessValue(life: LifeState): number {
  return life.businesses.reduce((s, b) => s + b.invested * clamp(b.health / 60, 0.1, 1.4), 0);
}

// ---------------------------------------------------------------------------
// Agenda et semaine
// ---------------------------------------------------------------------------

export function setFocus(career: Career, focus: LifeFocus): string {
  const life = ensureLife(career);
  life.focus = focus;
  const def = getFocus(focus);
  return `Agenda : priorité « ${def.name} » pour les semaines à venir.`;
}

const TRAINING_ACTIONS: ActionId[] = ['train_technique', 'train_physique', 'train_mental', 'train_position', 'train_intensive', 'train_secondary'];

/** Effets hebdomadaires de la vie hors terrain. Mutation en place. */
export function weeklyLife(career: Career, actions: ActionId[], rng: Rng): ProgressEvent[] {
  const events: ProgressEvent[] = [];
  const life = ensureLife(career);
  const p = career.player;
  const pl = career.privateLife;
  const g = p.gauges;
  const training = actions.filter((a) => TRAINING_ACTIONS.includes(a)).length;
  const family = actions.filter((a) => a === 'family_rest').length;
  const nights = actions.filter((a) => a === 'night_out').length;
  const kids = pl.children;
  const couple = pl.status !== 'single';

  // Agenda
  let wb = 0;
  switch (life.focus) {
    case 'family':
      if (couple) pl.harmony = clamp(pl.harmony + 1.5, 0, 100);
      for (const c of kids) c.bond = nudge(childBond(c), 0.8);
      for (const r of life.relatives) r.bond = nudge(r.bond, 0.4);
      wb += 0.5;
      break;
    case 'rest':
      g.energy = clamp(g.energy + 3, 0, 100);
      wb += 0.9;
      break;
    case 'friends':
      for (const f of life.friends) f.bond = clamp(f.bond + 1, 0, 100);
      g.morale = clamp(g.morale + 0.6, 0, 100);
      wb += 0.7;
      life.temptation = clamp(life.temptation + 0.8, 0, 100);
      break;
    case 'image':
      life.image = clamp(life.image + 0.35, 0, 100);
      life.buzz = clamp(life.buzz + 0.8, 0, 100);
      p.relations.media = clamp(p.relations.media + 0.3, 0, 100);
      g.energy = clamp(g.energy - 1.5, 0, 100);
      wb -= 0.3;
      break;
    case 'business':
      wb -= 0.3;
      if (couple) pl.harmony = clamp(pl.harmony - 0.4, 0, 100);
      break;
    case 'balanced':
      wb += 0.2;
      break;
  }

  // Rythme de la semaine
  if (training >= 3) {
    if (couple) pl.harmony = clamp(pl.harmony - 1, 0, 100);
    wb -= 0.8;
  }
  if (family > 0) {
    for (const c of kids) c.bond = nudge(childBond(c), 1.2);
    wb += 0.8;
  }
  if (nights > 0) {
    life.temptation = clamp(life.temptation + 5, 0, 100);
    life.buzz = clamp(life.buzz + 1, 0, 100);
    wb += 0.8;
  }

  // Dérives naturelles : sans attention, les liens retombent vers une base modeste
  for (const c of kids) c.bond = clamp(childBond(c) + (45 - childBond(c)) * 0.025, 0, 100);
  for (const f of life.friends) f.bond = clamp(f.bond + (45 - f.bond) * 0.015, 0, 100);
  if (career.lifestyle.staff.includes('mental')) wb += 0.6;
  if (couple) wb += pl.harmony >= 70 ? 0.3 : pl.harmony < 30 ? -0.6 : 0;
  if (g.morale < 35) wb -= 0.8;
  if (life.temptation >= 60) {
    wb -= 0.5;
    p.discipline = clamp(p.discipline - 0.3, 0, 100);
  }
  // Ramène vers 60 : un bonus durable de +1/semaine équilibre le bien-être autour de 77.
  wb += (60 - life.wellbeing) * 0.06;
  life.wellbeing = nudge(life.wellbeing, wb);
  life.temptation = clamp(life.temptation - 0.6, 0, 100);
  life.image = clamp(life.image + (50 + (p.discipline - 60) / 3 - life.image) * 0.015, 0, 100);
  life.buzz = clamp(life.buzz + (8 + g.reputation / 4 - life.buzz) * 0.03, 0, 100);

  // Le bien-être pèse sur le moral
  g.morale = clamp(g.morale + (life.wellbeing - 50) * 0.012, 0, 100);

  // Garage
  const carCost = carsWeeklyCost(life);
  if (carCost > 0) spend(career, 'Garage (entretien, assurances)', carCost);

  // Entreprises
  for (const b of [...life.businesses]) {
    const def = getBusiness(b.kind);
    if (!def) continue;
    // Sans suivi, une affaire tend vers 50 (peu rentable) ; suivie de près, vers ~80.
    const drift = (50 - b.health) * 0.03 + (life.focus === 'business' ? 0.9 : 0) + (g.reputation - 50) / 300 + rng.normal(0, def.volatility * 0.25);
    b.health = clamp(b.health + drift, 0, 100);
    const result = Math.round(b.invested * def.weeklyYield * ((b.health - 40) / 40));
    b.profit += result;
    if (result > 0) earn(career, `${b.name} : bénéfices`, result, 'investissement');
    else if (result < 0) spend(career, `${b.name} : pertes`, -result);
    if (b.health < 10) {
      life.businesses = life.businesses.filter((x) => x.id !== b.id);
      life.image = clamp(life.image - 4, 0, 100);
      life.wellbeing = clamp(life.wellbeing - 8, 0, 100);
      addMoment(career, '📉', `Faillite de ${b.name} (bilan ${money(b.profit - b.invested)}).`);
      events.push({ text: `💼 ${b.name} fait faillite. L'investissement est perdu.`, tone: 'bad' });
      pushMessage(career, rng, { from: 'Ton comptable', category: 'finances', subject: `Faillite : ${b.name}`, body: `Malgré tes efforts, ${b.name} dépose le bilan. Mise de départ : ${money(b.invested)}, résultat cumulé : ${money(b.profit)}. Suivre tes affaires de près (agenda « Affaires ») limite ces risques.` });
    }
  }

  // Excès de vitesse
  for (const id of life.cars) {
    const car = getCar(id);
    if (!car || car.risk <= 0) continue;
    if (rng.chance(car.risk * (1 + life.temptation / 50) * (p.discipline < 50 ? 1.6 : 1))) {
      career.pendingEvents.push(lifeEvent(rng, 'lx_speeding', 'Flashé à 190 km/h', `Ta ${car.name} a été flashée à 190 km/h sur l'autoroute. La photo circule déjà sur les réseaux.`, [
        { id: 'apologize', label: 'Présenter des excuses publiques', hint: 'Amende, image un peu touchée' },
        { id: 'lawyer', label: 'Envoyer ton avocat', hint: '40 000 € · l\'affaire peut s\'éteindre… ou enfler' },
      ]));
      break;
    }
  }

  // Coéquipier devenu ami
  const mates = career.teammates?.list ?? [];
  const close = mates.find((m) => m.relation >= 85 && !life.friends.some((f) => f.id === `tm-${m.id}`));
  if (close && life.friends.length < 6 && life.friends.filter((f) => f.origin === 'teammate').length < 3 && rng.chance(0.01)) {
    const [firstName, ...rest] = close.name.split(' ');
    life.friends.push({ id: `tm-${close.id}`, firstName: firstName ?? close.name, lastName: rest.join(' '), origin: 'teammate', nature: 'loyal', revealed: true, bond: 75, clubId: career.clubId });
    addMoment(career, '🤝', `${close.name} n'est plus seulement un coéquipier : c'est un ami.`);
    events.push({ text: `🤝 ${close.name} devient un véritable ami, au-delà du vestiaire.`, tone: 'good' });
  }
  return events;
}

// ---------------------------------------------------------------------------
// Événements de vie
// ---------------------------------------------------------------------------

function lifeEvent(rng: Rng, eventId: string, title: string, body: string, options: PendingEvent['options'], context: Record<string, string> = {}): PendingEvent {
  return { uid: rng.id('ev'), eventId, title, body, from: 'Vie privée', options, context, style: 'event' };
}

/** Prochain événement de vie hors terrain (au plus un, toutes les 5 semaines minimum). */
export function maybeLifeEvent(career: Career, rng: Rng): PendingEvent | null {
  const life = ensureLife(career);
  const p = career.player;
  const pl = career.privateLife;
  const t = nowAbs(career);
  const last = career.eventLog.life_plus;
  if (last !== undefined && weeksBetween(last, t) < 5) return null;
  if (p.age < 17) return null;
  const pick = (): PendingEvent | null => {
    // Bien-être au plus bas
    if (life.wellbeing < 25 && rng.chance(0.35)) {
      return lifeEvent(rng, 'lx_low', 'Tu n\'es plus toi-même', 'Tu dors mal, tu n\'as plus goût à rien en dehors du terrain. Tes proches s\'inquiètent.', [
        { id: 'psy', label: 'Consulter un psychologue', hint: '8 000 € · bien-être ++' },
        { id: 'family', label: 'Te recentrer sur ta famille', hint: 'Agenda « Famille », bien-être +' },
        { id: 'push', label: 'Serrer les dents', hint: 'Rien ne change… pour l\'instant' },
      ]);
    }
    // Enfants : étapes
    for (let i = 0; i < pl.children.length; i++) {
      const c = pl.children[i]!;
      const age = childAge(career, c);
      const done = c.milestones ?? [];
      const ctx = { child: String(i) };
      const il = c.sex === 'F' ? 'elle' : 'il';
      if (age >= 6 && age <= 8 && !done.includes('school') && rng.chance(0.25)) {
        return lifeEvent(rng, 'lx_school', `L'école de ${c.firstName}`, `${c.firstName} entre à l'école primaire. Établissement local avec ses copains, ou école internationale qui suivra tes transferts ?`, [
          { id: 'local', label: 'École du quartier', hint: 'Racines, amis : un départ à l\'étranger sera plus dur' },
          { id: 'international', label: 'École internationale', hint: '45 000 €/an · les transferts à l\'étranger passent mieux' },
        ], ctx);
      }
      if (age >= 5 && age <= 15 && childBond(c) >= 45 && !p.injury && rng.chance(0.06)) {
        return lifeEvent(rng, 'lx_stadium', `${c.firstName} veut venir au stade`, `« Papa, je peux venir te voir jouer ce week-end ? » ${c.firstName} a déjà préparé son maillot floqué à ton nom.`, [
          { id: 'yes', label: 'Bien sûr ! Places en tribune', hint: 'Forme et moral en hausse, lien ++' },
          { id: 'no', label: 'Pas cette fois, match trop important', hint: 'Lien −' },
        ], ctx);
      }
      if (age >= 13 && age <= 16 && !done.includes('teen') && rng.chance(0.2)) {
        if (rng.chance(0.55)) {
          return lifeEvent(rng, 'lx_teen_dream', `${c.firstName} veut devenir footballeur${c.sex === 'F' ? 'se' : ''}`, `${c.firstName} brille dans son club et rêve de suivre tes traces. Les centres de formation commencent à appeler.`, [
            { id: 'support', label: `L'encourager et l'entraîner toi-même`, hint: `Lien ++ · ${il} pourra reprendre le flambeau (Mode Héritage, potentiel +)` },
            { id: 'studies', label: 'Privilégier les études', hint: 'Lien −, autre voie' },
          ], ctx);
        }
        return lifeEvent(rng, 'lx_teen_trouble', `${c.firstName} fait des siennes`, `${c.firstName} a été exclu${c.sex === 'F' ? 'e' : ''} du collège après une bagarre. La presse people s'en est emparée : « le fils de la star » fait la une.`, [
          { id: 'talk', label: 'Prendre du temps pour parler', hint: 'Agenda « Famille » quelques semaines, lien +' },
          { id: 'boarding', label: 'L\'envoyer en internat privé', hint: '60 000 € · lien −−' },
          { id: 'ignore', label: 'Laisser sa mère / son père gérer', hint: 'Harmonie −, lien −' },
        ], ctx);
      }
    }
    // Parents
    for (const r of life.relatives) {
      if (!r.alive || r.role === 'sibling') continue;
      const age = relativeAge(career, r);
      if (r.health < 15 && rng.chance(0.25)) {
        return lifeEvent(rng, 'lx_parent_loss', `Disparition de ${r.role === 'father' ? 'ton père' : 'ta mère'}`, `${r.firstName} s'est éteint${r.sex === 'F' ? 'e' : ''} cette nuit. Le club t'accorde tous les jours nécessaires. Le monde du football t'adresse ses condoléances.`, [
          { id: 'tribute', label: 'Lui dédier ton prochain but', hint: 'Les fans se rassemblent derrière toi' },
          { id: 'silence', label: 'Te retirer quelques jours dans le silence', hint: 'Bien-être protégé, coach compréhensif' },
        ], { relative: r.id });
      }
      if (age >= 55 && r.health < 55 && rng.chance(0.18)) {
        return lifeEvent(rng, 'lx_parent_ill', `${r.role === 'father' ? 'Ton père' : 'Ta mère'} hospitalisé${r.sex === 'F' ? 'e' : ''}`, `${r.firstName} a été hospitalisé${r.sex === 'F' ? 'e' : ''} d'urgence. Les médecins sont rassurants, mais ${r.sex === 'F' ? 'elle' : 'il'} te réclame. Un match important arrive.`, [
          { id: 'visit', label: 'Rentrer à son chevet', hint: 'Tu rates un entraînement clé : coach −, proximité ++' },
          { id: 'clinic', label: 'Payer la meilleure clinique et rester', hint: '80 000 € · santé ++' },
        ], { relative: r.id });
      }
    }
    // Frère / sœur
    const sib = life.relatives.find((r) => r.role === 'sibling' && r.alive);
    if (sib && career.finances.balance > 400_000 && rng.chance(0.03)) {
      const amount = Math.round(clamp(career.finances.balance * rng.float(0.02, 0.06), 30_000, 600_000) / 1000) * 1000;
      return lifeEvent(rng, 'lx_sibling_money', `${sib.firstName} a besoin d'argent`, `${sib.firstName}, ${sib.sex === 'F' ? 'ta sœur' : 'ton frère'}, te demande ${money(amount)} pour « un projet qui va tout changer ».`, [
        { id: 'give', label: 'Donner sans poser de question', hint: `−${money(amount)} · proximité ++` },
        { id: 'invest', label: 'Étudier le projet et investir', hint: `−${money(amount)} · peut rapporter… ou non` },
        { id: 'refuse', label: 'Refuser', hint: 'Proximité −−' },
      ], { relative: sib.id, amount: String(amount) });
    }
    // Père agent
    const father = life.relatives.find((r) => r.role === 'father' && r.alive);
    if (father && career.agent !== 'family' && p.age <= 24 && !career.eventLog.lx_father_agent && rng.chance(0.03)) {
      return lifeEvent(rng, 'lx_father_agent', 'Ton père veut devenir ton agent', `« Personne ne te connaît mieux que moi. » ${father.firstName} veut gérer ta carrière à la place de ton agent actuel.`, [
        { id: 'accept', label: 'Accepter : la famille d\'abord', hint: 'Agent familial (réseau limité, commission minime), proximité ++' },
        { id: 'refuse', label: 'Refuser poliment', hint: 'Proximité −' },
      ], { relative: father.id });
    }
    // Couple : envies et carrière du/de la partenaire
    if (pl.status !== 'single' && pl.partnerName && rng.chance(0.035)) {
      const wish = rng.pick(['time', 'child', 'career'] as const);
      if (wish === 'time') {
        return lifeEvent(rng, 'lx_partner_time', `${pl.partnerName} se sent seul${pl.partnerSex === 'F' ? 'e' : ''}`, `« Tu es là sans être là. » ${pl.partnerName} aimerait que tu lèves le pied quelques semaines.`, [
          { id: 'promise', label: 'Promettre plus de temps (agenda Famille)', hint: 'Harmonie ++' },
          { id: 'gift', label: 'Se faire pardonner par un cadeau', hint: '15 000 € · harmonie +' },
          { id: 'ignore', label: '« C\'est ma carrière. »', hint: 'Harmonie −−' },
        ]);
      }
      if (wish === 'child' && pl.children.length < 3 && (pl.status === 'couple' || pl.status === 'married')) {
        return lifeEvent(rng, 'lx_partner_child', 'Agrandir la famille ?', `${pl.partnerName} aimerait ${pl.children.length === 0 ? 'fonder une famille' : 'un autre enfant'}.`, [
          { id: 'yes', label: 'Oui, on se lance', hint: 'Une naissance devient probable' },
          { id: 'later', label: 'Pas maintenant', hint: 'Harmonie −' },
        ]);
      }
      if (wish === 'career' && pl.partnerJob) {
        return lifeEvent(rng, 'lx_partner_career', `Une grande opportunité pour ${pl.partnerName}`, `${pl.partnerName} (${pl.partnerJob}) reçoit une offre exceptionnelle qui l'obligerait à beaucoup voyager.`, [
          { id: 'support', label: 'L\'encourager à foncer', hint: 'Harmonie ++, un peu de solitude' },
          { id: 'decline', label: 'Lui demander de refuser', hint: 'Harmonie −−' },
        ]);
      }
    }
    // Tentations
    if (life.temptation >= 25 && career.finances.balance > 200_000 && rng.chance(0.05 + life.temptation / 800)) {
      return lifeEvent(rng, 'lx_casino', 'Soirée au casino', 'Des « amis » t\'invitent dans un casino privé. Tables high-stakes, champagne, aucune limite.', [
        { id: 'play', label: 'Jouer gros', hint: 'Gains ou pertes importants, tentation ++' },
        { id: 'small', label: 'Jouer un peu, pour le fun', hint: 'Petites sommes' },
        { id: 'decline', label: 'Décliner', hint: 'Tentation −' },
      ]);
    }
    if ((life.temptation >= 20 || career.counters.nightOuts > 4) && rng.chance(0.04 + life.temptation / 1000)) {
      return lifeEvent(rng, 'lx_party', 'La fête de la veille de match', 'Un rappeur célèbre organise une fête privée… la veille de ton match.', [
        { id: 'go', label: 'Y aller « juste une heure »', hint: 'Énergie −−, gare aux photos' },
        { id: 'decline', label: 'Rester à la maison', hint: 'Discipline +' },
      ]);
    }
    // Paparazzis
    if (life.buzz >= 30 && (career.counters.nightOuts > 2 || life.temptation > 30) && rng.chance(0.015 + life.buzz / 3000 + life.temptation / 2000)) {
      return lifeEvent(rng, 'lx_paparazzi', 'Les paparazzis frappent', 'Des photos de toi à 4 heures du matin, verre à la main, font la une d\'un tabloïd.', [
        { id: 'apologize', label: 'Présenter des excuses', hint: 'Image −, relation médias +' },
        { id: 'ignore', label: 'Ignorer et assumer', hint: 'Image −−, exposition ++' },
        { id: 'sue', label: 'Attaquer le journal', hint: '30 000 € · 50/50' },
      ]);
    }
    // Amis d'enfance
    const friend = life.friends.length > 0 ? rng.pick(life.friends) : null;
    if (friend && friend.origin === 'childhood' && career.finances.balance > 100_000 && rng.chance(0.035)) {
      if (friend.nature === 'profiteer' && friend.revealed && rng.chance(0.5)) {
        return lifeEvent(rng, 'lx_friend_leak', `${friend.firstName} a parlé à la presse`, `Un magazine publie des confidences sur ta vie privée. La source : ${friend.firstName} ${friend.lastName}, ton ami d'enfance, payé pour l'interview.`, [
          { id: 'cut', label: 'Couper les ponts', hint: 'Un ami de moins, tentation −' },
          { id: 'forgive', label: 'Pardonner', hint: 'Image −, il recommencera peut-être' },
        ], { friend: friend.id });
      }
      const amount = Math.round(rng.float(20_000, 150_000) / 1000) * 1000;
      return lifeEvent(rng, 'lx_friend_loan', `${friend.firstName} te demande un prêt`, `${friend.firstName} ${friend.lastName}, ton ami d'enfance, traverse une mauvaise passe et te demande ${money(amount)}.`, [
        { id: 'lend', label: 'Prêter l\'argent', hint: 'On verra s\'il rembourse' },
        { id: 'refuse', label: 'Refuser', hint: 'Proximité −' },
      ], { friend: friend.id, amount: String(amount) });
    }
    // Documentaire
    const lastDoc = career.eventLog.lx_documentary;
    if (!life.documentary && p.gauges.reputation >= 70 && (lastDoc === undefined || weeksBetween(lastDoc, t) > 100) && rng.chance(0.02)) {
      career.eventLog.lx_documentary = t;
      const fee = Math.round((1_500_000 + p.gauges.reputation * 40_000) / 100_000) * 100_000;
      return lifeEvent(rng, 'lx_documentary', 'Une plateforme veut ta série documentaire', `Une grande plateforme de streaming propose ${money(fee)} pour suivre ta vie pendant une saison : vestiaire, maison, famille.`, [
        { id: 'accept', label: 'Accepter, caméras partout', hint: `+${money(fee)} · exposition ++, harmonie −` },
        { id: 'family_off', label: 'Accepter sans filmer ta famille', hint: `+${money(Math.round(fee * 0.6))} · exposition +` },
        { id: 'decline', label: 'Refuser', hint: 'Ta vie reste privée' },
      ], { fee: String(fee) });
    }
    return null;
  };
  const ev = pick();
  if (ev) career.eventLog.life_plus = t;
  return ev;
}

function friendById(life: LifeState, id: string | undefined): LifeFriend | undefined {
  return life.friends.find((f) => f.id === id);
}

function relativeById(life: LifeState, id: string | undefined): Relative | undefined {
  return life.relatives.find((r) => r.id === id);
}

function mark(c: FamilyChild, key: string): void {
  c.milestones = [...(c.milestones ?? []), key];
}

/** Perte d'un sponsor « familial » après un scandale si l'image est basse. */
function sponsorBacklash(career: Career, rng: Rng): string {
  const life = ensureLife(career);
  if (life.image >= 35) return '';
  const family = career.sponsors.filter((s) => ['banque', 'montres', 'télécom', 'automobile'].includes(getSponsor(s.id)?.category ?? ''));
  if (family.length === 0 || !rng.chance(0.5)) return '';
  const lost = rng.pick(family);
  career.sponsors = career.sponsors.filter((s) => s.id !== lost.id);
  const brand = getSponsor(lost.id)?.brand ?? 'Un sponsor';
  addMoment(career, '💔', `${brand} rompt son contrat après un scandale.`);
  return ` ${brand} rompt ton contrat d'image : « nos valeurs ne sont plus alignées ».`;
}

/** Résolution des événements « lx_* ». Renvoie null si l'événement n'en relève pas. */
export function resolveLifeEvent(career: Career, eventId: string, optionId: string, context: Record<string, string>, rng: Rng): string | null {
  if (!eventId.startsWith('lx_')) return null;
  const life = ensureLife(career);
  const p = career.player;
  const g = p.gauges;
  const pl = career.privateLife;
  const child = context.child !== undefined ? pl.children[Number(context.child)] : undefined;
  const rel = relativeById(life, context.relative);
  const friend = friendById(life, context.friend);
  const amount = Number(context.amount ?? 0);
  const up = nudge;
  switch (eventId) {
    case 'lx_low':
      if (optionId === 'psy') {
        spend(career, 'Psychologue', 8_000);
        life.wellbeing = up(life.wellbeing, 25);
        life.temptation = up(life.temptation, -10);
        return 'Mettre des mots sur ce que tu vis change tout. Tu respires à nouveau.';
      }
      if (optionId === 'family') {
        life.focus = 'family';
        life.wellbeing = up(life.wellbeing, 10);
        return 'Tu te recentres sur les tiens. L\'agenda passe en priorité « Famille ».';
      }
      life.wellbeing = up(life.wellbeing, -5);
      return 'Tu serres les dents. Mais le malaise reste là.';
    case 'lx_school':
      if (!child) return '';
      mark(child, 'school');
      if (optionId === 'international') {
        child.school = 'international';
        spend(career, `École internationale de ${child.firstName}`, 45_000);
        addMoment(career, '🎒', `${child.firstName} entre à l'école internationale.`);
        return `${child.firstName} rejoint l'école internationale : un futur transfert à l'étranger passera mieux.`;
      }
      child.school = 'local';
      child.bond = up(childBond(child), 4);
      addMoment(career, '🎒', `${child.firstName} fait sa rentrée à l'école du quartier.`);
      return `${child.firstName} fait sa rentrée avec ses copains du quartier.`;
    case 'lx_stadium':
      if (!child) return '';
      if (optionId === 'yes') {
        child.bond = up(childBond(child), 8);
        g.form = up(g.form, 6);
        g.morale = up(g.morale, 4);
        addMoment(career, '🏟️', `${child.firstName} est venu${child.sex === 'F' ? 'e' : ''} te voir jouer au stade.`);
        return `${child.firstName} sera en tribune ce week-end. Tu as hâte de lui faire un signe après un but.`;
      }
      child.bond = up(childBond(child), -6);
      return `${child.firstName} est déçu${child.sex === 'F' ? 'e' : ''}… mais comprend.`;
    case 'lx_teen_dream':
      if (!child) return '';
      mark(child, 'teen');
      if (optionId === 'support') {
        child.dream = 'football';
        child.bond = up(childBond(child), 12);
        addMoment(career, '⚽', `${child.firstName} rêve de devenir pro : tu l'entraînes toi-même.`);
        return `${child.firstName} rayonne. Un jour, ${child.sex === 'F' ? 'elle' : 'il'} reprendra peut-être le flambeau.`;
      }
      child.dream = 'other';
      child.bond = up(childBond(child), -8);
      return `${child.firstName} range ses crampons. Les études d'abord.`;
    case 'lx_teen_trouble':
      if (!child) return '';
      mark(child, 'teen');
      if (optionId === 'talk') {
        life.focus = 'family';
        child.bond = up(childBond(child), 8);
        return 'Tu prends le temps. Les choses se calment à la maison (agenda « Famille »).';
      }
      if (optionId === 'boarding') {
        spend(career, `Internat de ${child.firstName}`, 60_000);
        child.bond = up(childBond(child), -15);
        return `${child.firstName} part en internat. Le calme revient, la distance aussi.`;
      }
      pl.harmony = up(pl.harmony, -8);
      child.bond = up(childBond(child), -10);
      life.image = up(life.image, -2);
      return 'Tu laisses filer. À la maison, on te le reproche.';
    case 'lx_parent_ill':
      if (!rel) return '';
      if (optionId === 'visit') {
        rel.bond = up(rel.bond, 15);
        rel.health = up(rel.health, 8);
        p.relations.coach = up(p.relations.coach, -5);
        g.energy = up(g.energy, -5);
        life.wellbeing = up(life.wellbeing, 4);
        return `Tu restes au chevet de ${rel.firstName}. Le coach grince des dents, mais tu as fait le bon choix.`;
      }
      spend(career, 'Clinique privée', 80_000);
      rel.health = up(rel.health, 20);
      rel.bond = up(rel.bond, -4);
      return `${rel.firstName} est entre les meilleures mains. Tu l'appelles chaque soir.`;
    case 'lx_parent_loss':
      if (!rel) return '';
      rel.alive = false;
      g.morale = up(g.morale, -18);
      life.wellbeing = up(life.wellbeing, optionId === 'silence' ? -10 : -18);
      if (optionId === 'tribute') p.relations.fans = up(p.relations.fans, 5);
      else p.relations.coach = up(p.relations.coach, 2);
      addMoment(career, '🕊️', `Disparition de ${rel.firstName}, ${rel.role === 'father' ? 'ton père' : 'ta mère'}.`);
      return optionId === 'tribute' ? 'Tout le stade t\'attend pour ce but. Tu le joueras pour ' + rel.firstName + '.' : 'Tu prends le temps du deuil, entouré des tiens.';
    case 'lx_sibling_money':
      if (!rel) return '';
      if (optionId === 'refuse') {
        rel.bond = up(rel.bond, -20);
        return `${rel.firstName} raccroche, vexé${rel.sex === 'F' ? 'e' : ''}. Les repas de famille seront tendus.`;
      }
      spend(career, `Aide à ${rel.firstName}`, amount);
      rel.bond = up(rel.bond, 15);
      if (optionId === 'invest') {
        if (rng.chance(0.4)) {
          const back = Math.round(amount * rng.float(1.5, 3));
          earn(career, `Projet de ${rel.firstName}`, back, 'investissement');
          addMoment(career, '🚀', `Le projet de ${rel.firstName} décolle (+${money(back)}).`);
          return `Bonne pioche ! Le projet de ${rel.firstName} décolle et te rapporte ${money(back)}.`;
        }
        return `Le projet de ${rel.firstName} ne décolle pas. L'argent est perdu, mais pas l'affection.`;
      }
      return `${rel.firstName} te remercie les larmes aux yeux.`;
    case 'lx_father_agent':
      if (!rel) return '';
      career.eventLog.lx_father_agent = nowAbs(career);
      if (optionId === 'accept') {
        career.agent = 'family';
        career.lastAgentChange = nowAbs(career);
        rel.bond = up(rel.bond, 20);
        addMoment(career, '👨‍💼', `${rel.firstName}, ton père, devient ton agent.`);
        return `${rel.firstName} devient ton agent. Moins de réseau, mais une confiance totale.`;
      }
      rel.bond = up(rel.bond, -10);
      return `${rel.firstName} comprend… à moitié.`;
    case 'lx_partner_time':
      if (optionId === 'promise') {
        life.focus = 'family';
        pl.harmony = up(pl.harmony, 12);
        return 'Promis : la famille passe en priorité (agenda « Famille »).';
      }
      if (optionId === 'gift') {
        spend(career, 'Cadeau', 15_000);
        pl.harmony = up(pl.harmony, 6);
        return 'Le cadeau fait plaisir… mais ne remplace pas ta présence.';
      }
      pl.harmony = up(pl.harmony, -14);
      return 'Le ton monte. Le silence s\'installe à la maison.';
    case 'lx_partner_child':
      if (optionId === 'yes') {
        pl.harmony = up(pl.harmony, 10);
        delete career.eventLog.life_event;
        career.flags.babyWish = 1;
        return 'Vous vous lancez dans l\'aventure. Une grande nouvelle pourrait bientôt arriver.';
      }
      pl.harmony = up(pl.harmony, -8);
      return 'Vous en reparlerez plus tard.';
    case 'lx_partner_career':
      if (optionId === 'support') {
        pl.harmony = up(pl.harmony, 14);
        life.wellbeing = up(life.wellbeing, -3);
        addMoment(career, '✈️', `${pl.partnerName} accepte une grande opportunité professionnelle.`);
        return `${pl.partnerName} accepte. Vous vous verrez moins, mais vous êtes fiers l'un de l'autre.`;
      }
      pl.harmony = up(pl.harmony, -16);
      return `${pl.partnerName} refuse… et t'en voudra longtemps.`;
    case 'lx_casino':
      if (optionId === 'decline') {
        life.temptation = up(life.temptation, -8);
        return 'Tu rentres te coucher. Sage décision.';
      }
      if (optionId === 'small') {
        const r = Math.round(rng.float(-15_000, 10_000) / 100) * 100;
        if (r >= 0) earn(career, 'Casino', r);
        else spend(career, 'Casino', -r);
        life.temptation = up(life.temptation, 4);
        return r >= 0 ? `Petite soirée gagnante (+${money(r)}).` : `Tu laisses ${money(-r)} sur le tapis.`;
      }
      {
        const stake = clamp(career.finances.balance * 0.06, 50_000, 800_000);
        const r = Math.round((rng.chance(0.38) ? rng.float(0.4, 1.5) : -rng.float(0.5, 1)) * stake);
        if (r >= 0) earn(career, 'Casino', r);
        else spend(career, 'Casino', -r);
        life.temptation = up(life.temptation, 15);
        life.buzz = up(life.buzz, 3);
        if (r < 0 && rng.chance(0.3)) life.image = up(life.image, -5);
        return r >= 0 ? `Nuit folle : tu repars avec ${money(r)}. L'envie de revenir est forte…` : `Nuit noire : ${money(-r)} envolés. Tu as la tête qui tourne.`;
      }
    case 'lx_party':
      if (optionId === 'decline') {
        p.discipline = up(p.discipline, 2);
        life.temptation = up(life.temptation, -4);
        return 'Au lit à 22 heures. Le coach n\'en saura rien, mais tes jambes, si.';
      }
      g.energy = up(g.energy, -20);
      life.temptation = up(life.temptation, 10);
      life.buzz = up(life.buzz, 2);
      g.morale = up(g.morale, 5);
      career.counters.nightOuts++;
      if (rng.chance(0.4)) {
        life.image = up(life.image, -6);
        p.relations.coach = up(p.relations.coach, -5);
        return 'L\'heure s\'est transformée en nuit blanche… et les photos sont sorties. Le coach est furieux.' + sponsorBacklash(career, rng);
      }
      return 'Une belle soirée, rentré à 3 heures. Personne n\'a rien vu… cette fois.';
    case 'lx_paparazzi':
      if (optionId === 'apologize') {
        life.image = up(life.image, -3);
        p.relations.media = up(p.relations.media, 3);
        return 'Tes excuses sont bien accueillies. L\'affaire retombe.';
      }
      if (optionId === 'sue') {
        spend(career, 'Avocats (presse)', 30_000);
        if (rng.chance(0.5)) {
          life.image = up(life.image, 3);
          earn(career, 'Dommages et intérêts', 60_000);
          return 'Le tribunal te donne raison : le journal publie un démenti et te verse 60 000 €.';
        }
        life.image = up(life.image, -7);
        return 'Débouté. L\'affaire fait encore plus de bruit.' + sponsorBacklash(career, rng);
      }
      life.image = up(life.image, -9);
      life.buzz = up(life.buzz, 7);
      return 'Tu assumes. Les réseaux adorent, les familles beaucoup moins.' + sponsorBacklash(career, rng);
    case 'lx_speeding':
      if (optionId === 'apologize') {
        spend(career, 'Amende et stage de conduite', 12_000);
        life.image = up(life.image, -3);
        return 'Excuses, amende et stage de récupération de points. L\'histoire est vite oubliée.';
      }
      spend(career, 'Avocat', 40_000);
      if (rng.chance(0.55)) return 'Vice de procédure : l\'affaire est classée.';
      life.image = up(life.image, -9);
      return 'L\'affaire enfle : « La star se croit au-dessus des lois ».' + sponsorBacklash(career, rng);
    case 'lx_friend_loan':
      if (!friend) return '';
      if (optionId === 'refuse') {
        friend.bond = up(friend.bond, -12);
        return `${friend.firstName} est déçu. La distance s'installe.`;
      }
      spend(career, `Prêt à ${friend.firstName}`, amount);
      friend.revealed = true;
      if (friend.nature === 'loyal') {
        friend.bond = up(friend.bond, 15);
        earn(career, `${friend.firstName} rembourse`, amount);
        return `${friend.firstName} te rembourse au centime près quelques semaines plus tard. Un vrai ami.`;
      }
      friend.bond = up(friend.bond, 5);
      life.temptation = up(life.temptation, 5);
      return `${friend.firstName} ne te remboursera jamais… et commence à te demander d'autres « services ».`;
    case 'lx_friend_leak':
      if (!friend) return '';
      if (optionId === 'cut') {
        life.friends = life.friends.filter((f) => f.id !== friend.id);
        life.temptation = up(life.temptation, -10);
        life.wellbeing = up(life.wellbeing, -4);
        addMoment(career, '✂️', `Tu coupes les ponts avec ${friend.firstName}, ami d'enfance.`);
        return `Tu coupes les ponts avec ${friend.firstName}. Ça fait mal, mais ton entourage est plus sain.`;
      }
      life.image = up(life.image, -4);
      return `Tu pardonnes à ${friend.firstName}. Espérons que ce soit la dernière fois.`;
    case 'lx_documentary': {
      const fee = Number(context.fee ?? 0);
      if (optionId === 'decline') return 'Ta vie privée reste privée.';
      life.documentary = true;
      const paid = optionId === 'accept' ? fee : Math.round(fee * 0.6);
      earn(career, 'Série documentaire', paid, 'sponsor');
      life.buzz = up(life.buzz, optionId === 'accept' ? 25 : 14);
      life.image = up(life.image, 5);
      if (optionId === 'accept') pl.harmony = up(pl.harmony, -10);
      addMoment(career, '🎬', `Tournage de ta série documentaire (${money(paid)}).`);
      return `Contrat signé (${money(paid)}). Les caméras te suivent toute la saison.`;
    }
  }
  return '';
}

// ---------------------------------------------------------------------------
// Achats et actions (onglet Vie)
// ---------------------------------------------------------------------------

export function buyCar(career: Career, id: string): string {
  const life = ensureLife(career);
  const car = getCar(id);
  if (!car) return 'Voiture inconnue.';
  if (life.cars.includes(id)) return 'Elle est déjà dans ton garage.';
  if (career.player.gauges.reputation < car.minReputation) return `Concession réservée aux stars (réputation ${car.minReputation}).`;
  if (career.finances.balance < car.price) return 'Solde insuffisant.';
  spend(career, `Achat : ${car.name}`, car.price);
  life.cars.push(id);
  life.buzz = clamp(life.buzz + car.buzz, 0, 100);
  if (car.price >= 600_000) addMoment(career, car.icon, `Tu t'offres une ${car.name}.`);
  return `${car.icon} ${car.name} livrée ! Entretien : ${money(car.weeklyCost)}/semaine.`;
}

export function sellCar(career: Career, id: string): string {
  const life = ensureLife(career);
  const car = getCar(id);
  if (!car || !life.cars.includes(id)) return 'Cette voiture n\'est pas à toi.';
  const price = Math.round(car.price * car.resale);
  life.cars = life.cars.filter((c) => c !== id);
  earn(career, `Revente : ${car.name}`, price);
  return `${car.name} revendue ${money(price)}.`;
}

export function bookVacation(career: Career, id: string): string {
  const life = ensureLife(career);
  const v = getVacation(id);
  if (!v) return 'Destination inconnue.';
  const year = String(career.clock.year);
  const previous = life.vacations[year] ? getVacation(life.vacations[year]!) : undefined;
  if (previous) earn(career, `Annulation : ${previous.name}`, Math.round(previous.cost * 0.5));
  if (career.finances.balance < v.cost) return 'Solde insuffisant.';
  spend(career, `Vacances : ${v.name}`, v.cost);
  life.vacations[year] = id;
  return `${v.icon} ${v.name} réservé pour cet été.${previous ? ' (Ancienne réservation annulée, moitié remboursée.)' : ''}`;
}

export function startBusiness(career: Career, kind: string, rng: Rng): string {
  const life = ensureLife(career);
  const def = getBusiness(kind);
  if (!def) return 'Projet inconnu.';
  if (life.businesses.some((b) => b.kind === kind)) return 'Tu possèdes déjà ce type d\'affaire.';
  if (career.player.gauges.reputation < def.minReputation) return `Les investisseurs attendent une réputation de ${def.minReputation}.`;
  if (career.finances.balance < def.cost) return 'Solde insuffisant.';
  spend(career, `Lancement : ${def.name}`, def.cost);
  const name = `${def.name} ${career.player.lastName}`;
  life.businesses.push({ id: rng.id('biz'), kind, name, invested: def.cost, health: 55, profit: 0, openedYear: career.clock.year });
  life.image = clamp(life.image + def.image, 0, 100);
  life.buzz = clamp(life.buzz + def.buzz, 0, 100);
  addMoment(career, def.icon, `Lancement de « ${name} ».`);
  return `${def.icon} « ${name} » ouvre ses portes ! Suis-la de près (agenda « Affaires ») pour la faire prospérer.`;
}

export function sellBusiness(career: Career, id: string): string {
  const life = ensureLife(career);
  const b = life.businesses.find((x) => x.id === id);
  if (!b) return 'Affaire introuvable.';
  const price = Math.round(b.invested * clamp(b.health / 60, 0.1, 1.4));
  life.businesses = life.businesses.filter((x) => x.id !== id);
  earn(career, `Cession : ${b.name}`, price, 'investissement');
  addMoment(career, '🤝', `Tu revends « ${b.name} » (${money(price)}).`);
  return `« ${b.name} » cédée pour ${money(price)}.`;
}

export function donate(career: Career, causeId: string, amount: number): string {
  const life = ensureLife(career);
  const cause = CAUSES.find((c) => c.id === causeId);
  if (!cause || !cause.amounts.includes(amount)) return 'Don invalide.';
  if (career.finances.balance < amount) return 'Solde insuffisant.';
  const before = philanthropyTier(life);
  spend(career, `Don : ${cause.name}`, amount);
  life.charity[causeId] = (life.charity[causeId] ?? 0) + amount;
  const scale = Math.log10(amount / 10_000);
  life.image = clamp(life.image + 2 * scale, 0, 100);
  life.wellbeing = clamp(life.wellbeing + 2 * scale, 0, 100);
  const p = career.player;
  p.relations.fans = clamp(p.relations.fans + 1.5 * scale, 0, 100);
  p.relations.media = clamp(p.relations.media + scale, 0, 100);
  p.gauges.reputation = clamp(p.gauges.reputation + 0.5 * scale, 0, 100);
  const after = philanthropyTier(life);
  if (after !== before) addMoment(career, '🎗️', `Tu deviens « ${after} » (${money(philanthropyTotal(life))} donnés).`);
  else if (amount >= 1_000_000) addMoment(career, cause.icon, `Don de ${money(amount)} : ${cause.name}.`);
  return `${cause.icon} Merci ! ${money(amount)} pour « ${cause.name} ».${after !== before ? ` Tu deviens « ${after} ».` : ''}`;
}

function cooldownLeft(career: Career, key: string, weeks: number): number {
  const last = ensureLife(career).cooldowns[key];
  if (last === undefined) return 0;
  return Math.max(0, weeks - weeksBetween(last, nowAbs(career)));
}

export function giftCooldown(career: Career, id: string): number {
  return cooldownLeft(career, `gift_${id}`, id === 'parents' ? 9999 : 6);
}

export function giveGift(career: Career, id: string): string {
  const life = ensureLife(career);
  const def = GIFTS.find((x) => x.id === id);
  if (!def) return 'Cadeau inconnu.';
  if (giftCooldown(career, id) > 0) return id === 'parents' ? 'Tes parents ont déjà leur maison.' : `Encore ${giftCooldown(career, id)} semaine(s) avant un nouveau cadeau.`;
  if (career.finances.balance < def.cost) return 'Solde insuffisant.';
  const p = career.player;
  const pl = career.privateLife;
  switch (def.id) {
    case 'partner':
      if (pl.status === 'single') return 'Personne à gâter pour le moment.';
      pl.harmony = nudge(pl.harmony, 8);
      break;
    case 'kids':
      if (pl.children.length === 0) return 'Pas encore d\'enfant.';
      for (const c of pl.children) c.bond = nudge(childBond(c), 4);
      break;
    case 'parents': {
      const alive = life.relatives.filter((r) => r.role !== 'sibling' && r.alive);
      if (alive.length === 0) return 'Tes parents ne sont plus là.';
      for (const r of alive) {
        r.bond = clamp(r.bond + 20, 0, 100);
        r.health = clamp(r.health + 10, 0, 100);
      }
      life.wellbeing = clamp(life.wellbeing + 8, 0, 100);
      addMoment(career, '🏡', 'Tu offres une maison à tes parents.');
      break;
    }
    case 'teammates':
      p.relations.dressingRoom = clamp(p.relations.dressingRoom + 6, 0, 100);
      for (const m of career.teammates?.list ?? []) m.relation = clamp(m.relation + 4, 0, 100);
      break;
    case 'staff':
      p.relations.coach = clamp(p.relations.coach + 4, 0, 100);
      break;
  }
  spend(career, def.name, def.cost);
  life.cooldowns[`gift_${id}`] = nowAbs(career);
  return `${def.icon} ${def.name} : ça fait plaisir !`;
}

export function psyCooldown(career: Career): number {
  return cooldownLeft(career, 'psy', 3);
}

export function psySession(career: Career): string {
  const life = ensureLife(career);
  if (psyCooldown(career) > 0) return `Prochaine séance dans ${psyCooldown(career)} semaine(s).`;
  if (career.finances.balance < 3_000) return 'Solde insuffisant.';
  spend(career, 'Séance de psychologue', 3_000);
  life.wellbeing = nudge(life.wellbeing, 12);
  life.temptation = clamp(life.temptation - 8, 0, 100);
  life.cooldowns.psy = nowAbs(career);
  return 'Une heure pour parler de toi, pas du foot. Bien-être en hausse.';
}

export function interviewCooldown(career: Career): number {
  return cooldownLeft(career, 'interview', 8);
}

export function giveInterview(career: Career, rng: Rng): string {
  const life = ensureLife(career);
  if (interviewCooldown(career) > 0) return `Les magazines attendront encore ${interviewCooldown(career)} semaine(s).`;
  const p = career.player;
  const fee = Math.round((5_000 + p.gauges.reputation * p.gauges.reputation * 25) / 1000) * 1000;
  earn(career, 'Interview exclusive', fee, 'sponsor');
  life.buzz = clamp(life.buzz + 5, 0, 100);
  life.cooldowns.interview = nowAbs(career);
  if (rng.chance(0.25 + (100 - p.relations.media) / 400)) {
    life.image = clamp(life.image - 5, 0, 100);
    p.relations.coach = clamp(p.relations.coach - 3, 0, 100);
    return `Interview payée ${money(fee)}… mais une phrase sortie de son contexte fait polémique.`;
  }
  life.image = clamp(life.image + 3, 0, 100);
  return `Grande interview (${money(fee)}) : tu parles de ta famille et de tes rêves. Très bien accueillie.`;
}

// ---------------------------------------------------------------------------
// Fin de saison : vacances, parents qui vieillissent, entreprises
// ---------------------------------------------------------------------------

export function yearlyLife(career: Career, rng: Rng): ProgressEvent[] {
  const events: ProgressEvent[] = [];
  const life = ensureLife(career);
  const p = career.player;
  const g = p.gauges;
  const year = String(career.clock.year);
  const v = life.vacations[year] ? getVacation(life.vacations[year]!) : undefined;
  if (v) {
    g.energy = clamp(g.energy + v.energy, 0, 100);
    g.form = clamp(g.form + v.form, 0, 100);
    life.wellbeing = nudge(life.wellbeing, v.wellbeing);
    life.image = clamp(life.image + v.image, 0, 100);
    life.buzz = clamp(life.buzz + v.buzz, 0, 100);
    if (career.privateLife.status !== 'single') career.privateLife.harmony = clamp(career.privateLife.harmony + v.harmony, 0, 100);
    for (const c of career.privateLife.children) c.bond = nudge(childBond(c), v.harmony / 2);
    let text = `${v.icon} Vacances : ${v.name}.`;
    if (v.injuryRisk > 0 && rng.chance(v.injuryRisk) && !p.injury) {
      p.injury = { name: 'Entorse de vacances', weeksRemaining: rng.int(2, 4), severity: 'légère' };
      text += ' Une mauvaise chute te vaut une entorse : reprise retardée.';
    }
    addMoment(career, v.icon, `Été ${year} : ${v.name}.`);
    events.push({ text, tone: 'good' });
  } else {
    life.wellbeing = clamp(life.wellbeing + 4, 0, 100);
  }
  // Les parents vieillissent
  for (const r of life.relatives) {
    if (!r.alive || r.role === 'sibling') continue;
    const age = relativeAge(career, r);
    const loss = age >= 75 ? rng.int(4, 12) : age >= 62 ? rng.int(2, 7) : rng.int(0, 3);
    r.health = clamp(r.health - loss, 0, 100);
  }
  // Bilan des entreprises
  for (const b of life.businesses) {
    events.push({ text: `💼 ${b.name} : santé ${Math.round(b.health)}/100, résultat cumulé ${money(b.profit)}.`, tone: b.profit >= 0 ? 'good' : 'neutral' });
  }
  return events;
}

/** Atténuation de la peine d'un transfert à l'étranger par l'école internationale. */
export function internationalSchoolRelief(career: Career): number {
  return career.privateLife.children.filter((c) => c.school === 'international').length * 5;
}

/** Bonus d'héritage : un enfant passionné et proche reprend le flambeau avec un potentiel accru. */
export function heirFromFamily(career: Career): { firstName: string | undefined; potentialBonus: number } {
  const kids = [...career.privateLife.children].sort((a, b) => a.birthYear - b.birthYear);
  const dreamer = kids.find((c) => c.dream === 'football');
  const heir = dreamer ?? kids[0];
  if (!heir) return { firstName: undefined, potentialBonus: 0 };
  const bonus = (heir.dream === 'football' ? 2 : 0) + (childBond(heir) >= 70 ? 1 : 0);
  return { firstName: heir.firstName, potentialBonus: bonus };
}

