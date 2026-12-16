import type { AfterCareerState, Career, CoachProfile, DevPlan, MgmtClub, MgmtPlayer, PlayerStatus, PlayerTrait, Position, PreseasonCamp, TalkKind } from '../store/types';
import { getClub } from '../data/clubs';
import { ensureAcademy } from './academy';
import { clamp, Rng } from './random';
import { getPositionInfo } from './progression';
import { toggleListedPlayer, isListed } from './transfers';

// ============================================================================
// Vestiaire vivant : chaque joueur a un statut (et donc des attentes de temps
// de jeu) et un caractère. Les frustrés finissent par demander à partir ;
// l'entraîneur dispose d'entretiens individuels, de plans de progression et
// d'un stage de présaison pour tenir son groupe.
// ============================================================================

type Note = { text: string; tone: 'good' | 'bad' | 'neutral' };

export const STATUS_LABEL: Record<PlayerStatus, string> = { key: 'Cadre', starter: 'Titulaire', rotation: 'Rotation', backup: 'Remplaçant', youth: 'Espoir' };
export const STATUS_ORDER: PlayerStatus[] = ['key', 'starter', 'rotation', 'backup', 'youth'];
/** Part des matchs que le joueur s'attend à jouer. */
export const STATUS_EXPECT: Record<PlayerStatus, number> = { key: 0.85, starter: 0.65, rotation: 0.4, backup: 0.15, youth: 0.05 };

export const TRAIT_INFO: Record<PlayerTrait, { label: string; hint: string }> = {
  leader: { label: 'Leader', hint: 'Tire le groupe quand il va bien, le plombe quand il râle.' },
  pro: { label: 'Professionnel', hint: 'Patient, accepte la concurrence, réagit bien à l\'exigence.' },
  ambitious: { label: 'Ambitieux', hint: 'Veut jouer et progresser vite ; supporte mal le banc.' },
  volatile: { label: 'Sanguin', hint: 'Humeur changeante : vite frustré, vite relancé.' },
  calm: { label: 'Discret', hint: 'Ne fait pas de vagues, mais n\'aime pas être bousculé.' },
};

const TRAITS: Array<[PlayerTrait, number]> = [['leader', 15], ['pro', 30], ['ambitious', 20], ['volatile', 15], ['calm', 20]];

/** Caractère d'un joueur : stable, tiré de son identifiant (pas de migration de sauvegarde). */
export function traitOf(p: MgmtPlayer): PlayerTrait {
  let h = 0;
  for (let i = 0; i < p.id.length; i++) h = (h * 31 + p.id.charCodeAt(i)) >>> 0;
  let r = h % 100;
  for (const [t, w] of TRAITS) {
    if (r < w) return t;
    r -= w;
  }
  return 'pro';
}

/** Statut par défaut : selon sa place dans l'équipe type au moment où il est fixé. */
export function defaultStatus(club: MgmtClub, p: MgmtPlayer): PlayerStatus {
  const gk = getPositionInfo(p.position).group === 'GK';
  if (p.starter) {
    const rank = club.squad.filter((x) => x.starter).sort((a, b) => b.gen - a.gen).findIndex((x) => x.id === p.id);
    return rank < 4 ? 'key' : 'starter';
  }
  if (gk) return p.age <= 20 ? 'youth' : 'backup';
  const rank = club.squad.filter((x) => !x.starter && getPositionInfo(x.position).group !== 'GK').sort((a, b) => b.gen - a.gen).findIndex((x) => x.id === p.id);
  if (rank < 6 && p.gen >= club.strength - 6) return 'rotation';
  return p.age <= 20 ? 'youth' : 'backup';
}

export function statusOf(club: MgmtClub, p: MgmtPlayer): PlayerStatus {
  return p.status ?? defaultStatus(club, p);
}

/** Temps de jeu attendu (un gardien remplaçant sait qu'il jouera peu). */
export function expectOf(club: MgmtClub, p: MgmtPlayer): number {
  const st = statusOf(club, p);
  if (getPositionInfo(p.position).group === 'GK' && (st === 'backup' || st === 'youth' || st === 'rotation')) return st === 'rotation' ? 0.2 : 0.03;
  return STATUS_EXPECT[st];
}

/** Écart entre attentes et temps de jeu réel (positif = frustré). */
export function playtimeGap(club: MgmtClub, p: MgmtPlayer): number {
  const exp = expectOf(club, p);
  return exp - (p.playtime ?? exp);
}

export function mood(club: MgmtClub, p: MgmtPlayer): { label: string; tone: 'good' | 'bad' | 'neutral' } {
  if (p.wantsOut) return { label: 'Veut partir', tone: 'bad' };
  const gap = playtimeGap(club, p);
  if (p.morale < 40 || (p.unrest ?? 0) >= 4) return { label: 'Frustré', tone: 'bad' };
  if (gap > 0.2) return { label: 'Veut plus de temps de jeu', tone: 'bad' };
  if (p.morale >= 75) return { label: 'Épanoui', tone: 'good' };
  return { label: 'Concentré', tone: 'neutral' };
}

function absWeek(ac: AfterCareerState): number {
  return ac.year * 100 + ac.week;
}

/** Après un match : temps de jeu récent (moyenne glissante). */
export function recordPlaytime(club: MgmtClub, playedIds: Set<string>, subIds: Set<string>): void {
  for (const p of club.squad) {
    if (p.injuredWeeks > 0 && !playedIds.has(p.id)) continue;
    const v = playedIds.has(p.id) ? 1 : subIds.has(p.id) ? 0.4 : 0;
    const prev = p.playtime ?? expectOf(club, p);
    p.playtime = Math.round((prev * 0.8 + v * 0.2) * 1000) / 1000;
  }
}

// ---------------------------------------------------------------------------
// Semaine du vestiaire
// ---------------------------------------------------------------------------

export function weeklyDressingRoom(career: Career, rng: Rng): Note[] {
  const ac = career.afterCareer;
  const club = ac?.club;
  const coach = ac?.coach;
  if (!ac || !club || !coach || ac.mode !== 'coach') return [];
  const notes: Note[] = [];
  const mot = coach.skills.motivation;
  let coh = 0;
  // Les statuts se figent : écarter un titulaire installé crée de la frustration.
  for (const p of club.squad) p.status ??= defaultStatus(club, p);
  for (const p of club.squad) {
    if (p.loanFrom && p.injuredWeeks > 0) continue;
    const trait = traitOf(p);
    let gap = playtimeGap(club, p);
    // Un ambitieux devenu meilleur que son rôle réclame plus.
    if (trait === 'ambitious' && !p.starter && p.status !== 'key' && p.status !== 'starter' && p.gen >= club.strength + 1) gap = Math.max(gap, 0.25);
    const tolerance = trait === 'pro' || trait === 'calm' ? 0.28 : trait === 'ambitious' ? 0.14 : 0.2;
    if (p.injuredWeeks === 0 && gap > tolerance) {
      p.morale = clamp(p.morale - gap * (trait === 'volatile' ? 6 : 4) * (1 - mot * 0.06), 10, 100);
      p.unrest = (p.unrest ?? 0) + 1;
    } else {
      p.unrest = Math.max(0, (p.unrest ?? 0) - (gap < 0 ? 2 : 1));
      if (gap < -0.25) p.morale = clamp(p.morale + 0.6, 10, 100);
    }
    // Demande de départ
    const limit = trait === 'volatile' ? 4 : trait === 'ambitious' ? 5 : trait === 'pro' ? 9 : 7;
    if (!p.wantsOut && !p.loanFrom && !p.leaving && (p.unrest ?? 0) >= limit && p.morale < 42 && !coach.promises.some((pr) => pr.playerId === p.id)) {
      p.wantsOut = true;
      coh -= 1.5;
      notes.push({ text: `📣 ${p.name} demande à partir : il ne supporte plus son temps de jeu (${STATUS_LABEL[statusOf(club, p)].toLowerCase()}).`, tone: 'bad' });
    }
    // Un joueur heureux et utilisé retire sa demande.
    if (p.wantsOut && (p.unrest ?? 0) === 0 && gap <= 0.05 && p.morale >= 55) {
      p.wantsOut = false;
      notes.push({ text: `${p.name} retire sa demande de départ : il a retrouvé sa place.`, tone: 'good' });
    }
    if (p.wantsOut) {
      p.morale = Math.min(p.morale, 60);
      coh -= 0.06;
    }
    if (trait === 'leader' && p.age >= 26) coh += p.morale >= 65 ? 0.12 : p.morale < 45 ? -0.3 : 0;
  }
  coach.cohesion = clamp(coach.cohesion + coh, 0, 100);
  notes.push(...weeklyDevPlans(coach, club, rng));
  return notes.slice(0, 3);
}

// ---------------------------------------------------------------------------
// Entretiens individuels
// ---------------------------------------------------------------------------

export function talksPerWeek(coach: CoachProfile): number {
  return 2 + (coach.skills.motivation >= 3 ? 1 : 0) + ((coach.staff.assistant ?? 0) >= 2 ? 1 : 0);
}

export function talksLeft(ac: AfterCareerState): number {
  const coach = ac.coach;
  if (!coach) return 0;
  const t = coach.talks;
  const used = t && t.year === ac.year && t.week === ac.week ? t.used : 0;
  return Math.max(0, talksPerWeek(coach) - used);
}

export const TALK_COOLDOWN = 3;

export function talkCooldown(ac: AfterCareerState, p: MgmtPlayer): number {
  if (p.lastTalk === undefined) return 0;
  return Math.max(0, TALK_COOLDOWN - (absWeek(ac) - p.lastTalk));
}

export const TALKS: Array<{ id: TalkKind; label: string; hint: string }> = [
  { id: 'praise', label: 'Encourager', hint: 'Remonte le moral, surtout après de bons matchs ou un passage à vide.' },
  { id: 'demand', label: 'Exiger plus', hint: 'Les pros et ambitieux en sortent grandis ; les fragiles le vivent mal.' },
  { id: 'reassure', label: 'Promettre du temps de jeu', hint: '4 semaines pour tenir parole (titulaire au moins un match sur deux).' },
  { id: 'promote', label: 'Lui donner un statut supérieur', hint: 'Il sera ravi… et attendra davantage de matchs.' },
  { id: 'demote', label: 'Revoir son statut à la baisse', hint: 'Attentes réduites, mais coup dur pour son moral.' },
  { id: 'release', label: 'Accepter son départ', hint: 'Il est placé sur la liste des transferts ; le vestiaire s\'apaise.' },
];

export function talkAvailable(ac: AfterCareerState, p: MgmtPlayer, kind: TalkKind): boolean {
  const club = ac.club;
  const coach = ac.coach;
  if (!club || !coach) return false;
  const st = statusOf(club, p);
  if (kind === 'promote') return st !== 'key' && !p.loanFrom;
  if (kind === 'demote') return st !== 'youth' && st !== 'backup';
  if (kind === 'reassure') return !coach.promises.some((pr) => pr.playerId === p.id) && st !== 'key';
  if (kind === 'release') return !!p.wantsOut && !isListed(ac, p.id);
  return true;
}

export function talkToPlayer(career: Career, playerId: string, kind: TalkKind, rng: Rng): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const coach = ac?.coach;
  if (!ac || !club || !coach) return '';
  const p = club.squad.find((x) => x.id === playerId);
  if (!p) return '';
  if (talksLeft(ac) <= 0) return 'Plus d\'entretien possible cette semaine.';
  if (talkCooldown(ac, p) > 0) return `${p.name} sort d'un entretien : attends encore ${talkCooldown(ac, p)} semaine(s).`;
  if (!talkAvailable(ac, p, kind)) return '';
  const t = coach.talks && coach.talks.year === ac.year && coach.talks.week === ac.week ? coach.talks : { year: ac.year, week: ac.week, used: 0 };
  t.used++;
  coach.talks = t;
  p.lastTalk = absWeek(ac);
  const trait = traitOf(p);
  const mot = coach.skills.motivation;
  const st = statusOf(club, p);
  const name = p.name;
  switch (kind) {
    case 'praise': {
      const good = (p.form ?? 6.5) >= 6.8 || p.morale < 50;
      const gain = (good ? 7 : 3) + mot * 1.5 + (trait === 'volatile' ? 3 : 0);
      p.morale = clamp(p.morale + gain, 10, 100);
      if (p.wantsOut && rng.chance(0.12 + mot * 0.04)) {
        p.wantsOut = false;
        p.unrest = 0;
        return `${name} est touché par ta confiance et retire sa demande de départ.`;
      }
      return good ? `${name} repart gonflé à bloc (+${Math.round(gain)} de moral).` : `${name} apprécie, sans plus : ses dernières sorties étaient moyennes.`;
    }
    case 'demand': {
      const receptive = (trait === 'pro' || trait === 'leader' || trait === 'ambitious') && p.morale >= 55;
      if (receptive || rng.chance(0.25 + mot * 0.06)) {
        p.form = Math.min(10, Math.round(((p.form ?? 6.5) + 0.4) * 10) / 10);
        p.devXp = (p.devXp ?? 0) + (p.age <= 27 && p.gen < p.potential ? 0.3 : 0);
        if ((p.devXp ?? 0) >= 1 && p.gen < p.potential) {
          p.devXp = 0;
          p.gen++;
          return `${name} prend le message au sérieux et passe un cap (GEN ${p.gen}) !`;
        }
        p.morale = clamp(p.morale - 1, 10, 100);
        return `${name} a compris le message : il redouble d'efforts à l'entraînement.`;
      }
      p.morale = clamp(p.morale - (trait === 'volatile' ? 12 : 7), 10, 100);
      p.unrest = (p.unrest ?? 0) + 1;
      return `${name} le prend mal et claque la porte du bureau.`;
    }
    case 'reassure': {
      coach.promises.push({ playerId: p.id, until: ac.week + 4 });
      p.morale = clamp(p.morale + 8 + mot, 10, 100);
      p.unrest = 0;
      if (p.wantsOut && rng.chance(0.35 + mot * 0.06 + (trait === 'pro' ? 0.2 : trait === 'volatile' ? -0.1 : 0))) {
        p.wantsOut = false;
        return `${name} te croit sur parole et retire sa demande de départ. À toi de le faire jouer.`;
      }
      return `${name} attend de voir : il compte jouer dans les 4 prochaines semaines.`;
    }
    case 'promote': {
      const next = STATUS_ORDER[Math.max(0, STATUS_ORDER.indexOf(st) - 1)]!;
      const target: PlayerStatus = st === 'youth' ? 'rotation' : next;
      p.status = target;
      p.morale = clamp(p.morale + 10, 10, 100);
      p.unrest = 0;
      // Les cadres jaloux grognent quand on promeut un joueur moins fort qu'eux.
      const jealous = club.squad.filter((x) => x.id !== p.id && traitOf(x) !== 'pro' && x.gen > p.gen + 3 && STATUS_ORDER.indexOf(statusOf(club, x)) >= STATUS_ORDER.indexOf(target));
      for (const j of jealous.slice(0, 3)) j.morale = clamp(j.morale - 4, 10, 100);
      if (p.wantsOut && rng.chance(0.5)) p.wantsOut = false;
      return `${name} devient « ${STATUS_LABEL[target].toLowerCase()} » : il attend désormais plus de matchs.${jealous.length > 0 ? ' Certains cadres tiquent.' : ''}`;
    }
    case 'demote': {
      const target: PlayerStatus = st === 'key' ? 'starter' : st === 'starter' ? 'rotation' : 'backup';
      p.status = target;
      p.morale = clamp(p.morale - (trait === 'calm' || trait === 'pro' ? 6 : trait === 'volatile' || trait === 'ambitious' ? 14 : 9), 10, 100);
      p.unrest = trait === 'ambitious' ? (p.unrest ?? 0) + 2 : 0;
      if (trait === 'leader') coach.cohesion = clamp(coach.cohesion - 2, 0, 100);
      return `${name} passe « ${STATUS_LABEL[target].toLowerCase()} ». ${trait === 'ambitious' || trait === 'volatile' ? 'Il encaisse très mal.' : 'Il accepte, la mine fermée.'}`;
    }
    case 'release': {
      toggleListedPlayer(career, p.id);
      p.morale = clamp(p.morale + 12, 10, 100);
      coach.cohesion = clamp(coach.cohesion + 1, 0, 100);
      return `Accord trouvé : ${name} est placé sur la liste des transferts. Il reste professionnel en attendant.`;
    }
  }
  return '';
}

// ---------------------------------------------------------------------------
// Plans de progression individuels
// ---------------------------------------------------------------------------

export const RETRAIN: Partial<Record<Position, Position[]>> = {
  DC: ['DD', 'DG', 'MDC'],
  DD: ['DC', 'AD', 'DG'],
  DG: ['DC', 'AG', 'DD'],
  MDC: ['MC', 'DC'],
  MC: ['MDC', 'MOC'],
  MOC: ['MC', 'BU', 'AG', 'AD'],
  AG: ['AD', 'MOC', 'BU', 'DG'],
  AD: ['AG', 'MOC', 'BU', 'DD'],
  BU: ['MOC', 'AG', 'AD'],
};

export function devPlanSlots(coach: CoachProfile): number {
  return 2 + ((coach.staff.assistant ?? 0) >= 2 ? 1 : 0) + (coach.skills.development >= 3 ? 1 : 0);
}

export function retrainWeeks(coach: CoachProfile): number {
  return Math.max(4, 9 - Math.floor((coach.staff.assistant ?? 0) / 2) - Math.floor(coach.skills.tactics / 2));
}

export function devPlanOf(coach: CoachProfile, playerId: string): DevPlan | undefined {
  return coach.devPlans?.find((d) => d.playerId === playerId);
}

export function setDevPlan(career: Career, playerId: string, kind: DevPlan['kind'] | null, target?: Position): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const coach = ac?.coach;
  if (!ac || !club || !coach) return '';
  const p = club.squad.find((x) => x.id === playerId);
  if (!p) return '';
  coach.devPlans = (coach.devPlans ?? []).filter((d) => club.squad.some((x) => x.id === d.playerId));
  const existing = coach.devPlans.find((d) => d.playerId === playerId);
  if (!kind) {
    coach.devPlans = coach.devPlans.filter((d) => d.playerId !== playerId);
    return `Plan individuel de ${p.name} arrêté.`;
  }
  if (!existing && coach.devPlans.length >= devPlanSlots(coach)) return `Ton staff suit déjà ${devPlanSlots(coach)} joueurs (plus de place).`;
  if (kind === 'progress' && (p.gen >= p.potential || p.age > 29)) return `${p.name} a atteint son plafond : un plan de progression ne servirait à rien.`;
  if (kind === 'position' && (!target || !RETRAIN[p.position]?.includes(target))) return '';
  const plan: DevPlan = { playerId, kind, target: kind === 'position' ? target : undefined, weeks: 0 };
  coach.devPlans = [...coach.devPlans.filter((d) => d.playerId !== playerId), plan];
  return kind === 'progress' ? `${p.name} suit un plan de progression individuel.` : `${p.name} commence sa reconversion au poste ${target} (≈ ${retrainWeeks(coach)} semaines).`;
}

function weeklyDevPlans(coach: CoachProfile, club: MgmtClub, rng: Rng): Note[] {
  const notes: Note[] = [];
  const plans = coach.devPlans ?? [];
  const dev = coach.skills.development;
  const youthStaff = coach.staff.youth ?? 0;
  coach.devPlans = plans.filter((d) => {
    const p = club.squad.find((x) => x.id === d.playerId);
    if (!p) return false;
    if (p.injuredWeeks > 0) return true;
    d.weeks++;
    p.fitness = clamp((p.fitness ?? 100) - 2, 20, 100);
    if (d.kind === 'progress') {
      if (p.gen >= p.potential) {
        notes.push({ text: `${p.name} a atteint son potentiel : fin de son plan individuel.`, tone: 'neutral' });
        return false;
      }
      const room = p.potential - p.gen;
      p.devXp = (p.devXp ?? 0) + (0.07 + Math.min(room, 12) * 0.006) * (p.age <= 21 ? 1.5 + youthStaff * 0.1 : p.age <= 25 ? 1 : 0.6) * (1 + dev * 0.15) * rng.float(0.7, 1.3);
      if ((p.devXp ?? 0) >= 1) {
        p.devXp = 0;
        p.gen++;
        p.morale = clamp(p.morale + 3, 10, 100);
        notes.push({ text: `📈 Plan individuel : ${p.name} progresse (GEN ${p.gen}).`, tone: 'good' });
      }
      return true;
    }
    if (d.weeks >= retrainWeeks(coach) && d.target) {
      const from = p.position;
      p.position = d.target;
      notes.push({ text: `🔁 Reconversion réussie : ${p.name} passe de ${from} à ${d.target}.`, tone: 'good' });
      return false;
    }
    return true;
  });
  return notes;
}

// ---------------------------------------------------------------------------
// Stage de présaison
// ---------------------------------------------------------------------------

export const CAMPS: Array<{ id: PreseasonCamp; label: string; hint: string }> = [
  { id: 'home', label: 'Au centre d\'entraînement', hint: 'Gratuit. Cohésion +3.' },
  { id: 'altitude', label: 'Stage en altitude', hint: 'Payant. Condition au maximum, cohésion +6, moral +3.' },
  { id: 'tour', label: 'Tournée internationale', hint: 'Rapporte de l\'argent au club. Fatigue, cohésion +2.' },
  { id: 'youth', label: 'Stage avec les jeunes', hint: 'Gratuit. Jeunes motivés, centre de formation en progrès, cohésion +2.' },
];

export function campCost(club: MgmtClub): number {
  return Math.round(Math.max(150_000, club.strength * club.strength * 60) / 10_000) * 10_000;
}

export function tourIncome(club: MgmtClub): number {
  const prestige = getClub(club.clubId).prestige;
  return Math.round(Math.max(200_000, prestige * prestige * 400) / 10_000) * 10_000;
}

/** Le stage se choisit dans les trois premières semaines de la saison. */
export function campPending(ac: AfterCareerState): boolean {
  const coach = ac.coach;
  return !!ac.club && !!coach && !ac.unemployed && ac.mode === 'coach' && ac.week <= 3 && coach.camp?.year !== ac.year;
}

export function chooseCamp(career: Career, id: PreseasonCamp, rng: Rng): string {
  const ac = career.afterCareer;
  const club = ac?.club;
  const coach = ac?.coach;
  if (!ac || !club || !coach || !campPending(ac)) return '';
  const sq = club.squad;
  switch (id) {
    case 'home':
      coach.cohesion = clamp(coach.cohesion + 3, 0, 100);
      break;
    case 'altitude': {
      const cost = campCost(club);
      if (club.budget < cost) return `Budget insuffisant pour le stage (${cost.toLocaleString('fr-FR')} €).`;
      club.budget -= cost;
      coach.cohesion = clamp(coach.cohesion + 6, 0, 100);
      for (const p of sq) {
        p.fitness = 100;
        p.morale = clamp(p.morale + 3, 10, 100);
      }
      break;
    }
    case 'tour': {
      const income = tourIncome(club);
      club.budget += income;
      coach.cohesion = clamp(coach.cohesion + 2, 0, 100);
      for (const p of sq) p.fitness = clamp((p.fitness ?? 100) - 12, 20, 100);
      coach.camp = { year: ac.year, id };
      return `Tournée bouclée : ${income.toLocaleString('fr-FR')} € pour le club, mais des organismes fatigués.`;
    }
    case 'youth': {
      coach.cohesion = clamp(coach.cohesion + 2, 0, 100);
      for (const p of sq) if (p.age <= 21) p.morale = clamp(p.morale + 8, 10, 100);
      const a = ensureAcademy(ac, rng);
      for (const y of a?.prospects ?? []) if (y.gen < y.potential) y.xp += rng.float(0.6, 1.4);
      break;
    }
  }
  coach.camp = { year: ac.year, id };
  return `${CAMPS.find((c) => c.id === id)?.label} : le groupe a bien travaillé.`;
}

/** Nouvelle saison : les compteurs repartent, les statuts de joueurs encore sous contrat restent. */
export function endSeasonDressingRoom(club: MgmtClub): void {
  for (const p of club.squad) {
    p.playtime = undefined;
    p.unrest = p.wantsOut ? 3 : 0;
    // Un remplaçant devenu titulaire indiscutable prend du galon.
    if (p.status && p.status !== 'key' && defaultStatus(club, p) === 'key') p.status = 'starter';
  }
}

/** Garde-fou : aucune référence vers un joueur parti, jamais plus de 11 titulaires. */
export function sanitizeCoach(ac: AfterCareerState): void {
  const club = ac.club;
  const coach = ac.coach;
  if (!club || !coach) return;
  const ids = new Set(club.squad.map((p) => p.id));
  if (coach.captainId && !ids.has(coach.captainId)) coach.captainId = null;
  coach.promises = coach.promises.filter((pr) => ids.has(pr.playerId));
  if (coach.devPlans) coach.devPlans = coach.devPlans.filter((d) => ids.has(d.playerId));
  const m = ac.mercato;
  if (m) {
    if (m.listed) m.listed = m.listed.filter((id) => ids.has(id));
    m.bids = m.bids.filter((b) => ids.has(b.playerId));
  }
  if (club.market.some((p) => ids.has(p.id))) club.market = club.market.filter((p) => !ids.has(p.id));
  const starters = club.squad.filter((p) => p.starter);
  if (starters.length > 11) for (const p of [...starters].sort((a, b) => a.gen - b.gen).slice(0, starters.length - 11)) p.starter = false;
}
