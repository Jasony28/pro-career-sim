import type { Career, Position, ReportTone, SocialPost, Teammate, TeammatePersonality, WeekReportMatch } from '../store/types';
import { getClub } from '../data/clubs';
import { getPositionInfo } from './progression';
import { clamp, Rng } from './random';
import { generatePersonName, leagueNationCode } from './squad';
import { absoluteWeek } from './time';
import { pushMessage } from './inbox';
import { addTransaction } from './finance';

// ============================================================================
// Monde vivant : coéquipiers nommés (relations individuelles) et fil
// presse & réseaux sociaux qui réagit aux performances.
// ============================================================================

interface WorldEvent {
  text: string;
  tone: ReportTone;
}

export const PERSONALITY_LABELS: Record<TeammatePersonality, { label: string; description: string }> = {
  leader: { label: 'Leader', description: 'Respecté du groupe : son amitié rassure tout le vestiaire.' },
  joker: { label: 'Boute-en-train', description: 'L\'ambiance du vestiaire, c\'est lui. Bon pour le moral.' },
  loner: { label: 'Solitaire', description: 'Difficile à approcher, mais fidèle une fois conquis.' },
  hothead: { label: 'Sanguin', description: 'Explosif : un allié précieux… ou un problème.' },
  mentor: { label: 'Vétéran', description: 'Il a tout vu. Ses conseils font progresser.' },
};

const MATE_POSITIONS: Position[] = ['G', 'DC', 'MDC', 'MC', 'AG', 'BU', 'DD'];
const MAX_FEED = 30;
const DINNER_COST = 300;

function nowAbs(career: Career): number {
  return absoluteWeek(career.clock.year, career.clock.week);
}

// ---------------------------------------------------------------------------
// Coéquipiers
// ---------------------------------------------------------------------------

/** Coéquipiers du club actuel (générés à l'arrivée dans un club). */
export function ensureTeammates(career: Career, rng: Rng): Teammate[] {
  if (career.teammates && career.teammates.clubId === career.clubId) return career.teammates.list;
  const club = getClub(career.clubId);
  const nation = leagueNationCode(club);
  const myGroup = getPositionInfo(career.player.position).group;
  const personalities: TeammatePersonality[] = ['leader', 'joker', 'loner', 'hothead', 'mentor'];
  const positions = MATE_POSITIONS.filter((p) => p !== career.player.position);
  const list: Teammate[] = personalities.map((personality, i) => {
    const n = generatePersonName(rng.chance(0.75) ? nation : career.player.nationality, rng);
    const position = positions[(i * 2 + rng.int(0, 1)) % positions.length] ?? 'MC';
    return {
      id: rng.id('tm'),
      name: `${n.firstName} ${n.lastName}`,
      position,
      age: personality === 'mentor' ? rng.int(31, 35) : personality === 'leader' ? rng.int(26, 31) : rng.int(19, 29),
      personality,
      relation: clamp(Math.round(career.player.relations.dressingRoom + rng.int(-15, 10) + (getPositionInfo(position).group === myGroup ? -5 : 0)), 15, 85),
    };
  });
  career.teammates = { clubId: career.clubId, list };
  return list;
}

/** Raison pour laquelle on ne peut pas inviter ce coéquipier (null = possible). */
export function dinnerLock(career: Career, mate: Teammate): string | null {
  if (career.flags[`tm_${mate.id}`] === nowAbs(career)) return 'Déjà invité cette semaine';
  if (career.finances.balance < DINNER_COST) return 'Fonds insuffisants';
  return null;
}

/** Invite un coéquipier à dîner : relation individuelle en hausse, effets selon sa personnalité. */
export function inviteTeammate(career: Career, mateId: string, rng: Rng): string {
  const mate = ensureTeammates(career, rng).find((t) => t.id === mateId);
  if (!mate) return 'Coéquipier introuvable.';
  const lock = dinnerLock(career, mate);
  if (lock) return lock;
  career.flags[`tm_${mate.id}`] = nowAbs(career);
  career.finances = addTransaction(career.finances, { season: career.clock.year, week: career.clock.week, label: `Dîner avec ${mate.name}`, amount: -DINNER_COST, category: 'divers' });
  const before = mate.relation;
  const gain = mate.personality === 'loner' ? rng.int(4, 8) : mate.personality === 'joker' ? rng.int(8, 13) : rng.int(6, 11);
  mate.relation = clamp(mate.relation + gain, 0, 100);
  const p = career.player;
  p.relations.dressingRoom = clamp(p.relations.dressingRoom + (mate.personality === 'leader' ? 2 : 1), 0, 100);
  if (mate.personality === 'joker') p.gauges.morale = clamp(p.gauges.morale + 3, 0, 100);
  if (mate.personality === 'mentor') p.attributes.composure = Math.min(99, p.attributes.composure + 0.2);
  if (before < 80 && mate.relation >= 80) {
    p.relations.dressingRoom = clamp(p.relations.dressingRoom + 4, 0, 100);
    return `${mate.name} devient un véritable ami. Le vestiaire le remarque (+4).`;
  }
  return `Soirée réussie avec ${mate.name} : relation ${Math.round(mate.relation)}/100.`;
}

/** Évolution hebdomadaire des relations et petits événements de vestiaire. */
export function weeklyTeammates(career: Career, rng: Rng): WorldEvent[] {
  const list = ensureTeammates(career, rng);
  const out: WorldEvent[] = [];
  const room = career.player.relations.dressingRoom;
  for (const t of list) t.relation = clamp(t.relation + (room - t.relation) * 0.02 + rng.float(-0.6, 0.6), 0, 100);
  if (!rng.chance(0.08)) return out;
  const mate = rng.pick(list);
  const p = career.player;
  if (mate.personality === 'hothead' && mate.relation < 40) {
    mate.relation = clamp(mate.relation - 6, 0, 100);
    p.relations.dressingRoom = clamp(p.relations.dressingRoom - 2, 0, 100);
    out.push({ text: `Accrochage à l'entraînement avec ${mate.name}. L'ambiance se tend.`, tone: 'bad' });
  } else if (mate.personality === 'leader' && mate.relation >= 70) {
    p.gauges.morale = clamp(p.gauges.morale + 3, 0, 100);
    out.push({ text: `${mate.name}, leader du vestiaire, prend ta défense devant le groupe.`, tone: 'good' });
  } else if (mate.personality === 'mentor' && mate.relation >= 65) {
    p.attributes.vision = Math.min(99, p.attributes.vision + 0.25);
    out.push({ text: `${mate.name} te glisse quelques conseils de vieux briscard (vision +0,25).`, tone: 'good' });
  } else if (mate.personality === 'joker' && mate.relation >= 55) {
    p.gauges.morale = clamp(p.gauges.morale + 2, 0, 100);
    out.push({ text: `${mate.name} met l'ambiance dans le bus : le groupe est soudé.`, tone: 'neutral' });
  } else if (mate.relation < 25) {
    pushMessage(career, rng, { category: 'club', from: mate.name, subject: 'Pas de quoi rire', body: 'On ne se parle presque plus. Il faudrait peut-être crever l\'abcès.' });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Presse & réseaux sociaux
// ---------------------------------------------------------------------------

const MEDIA = ['L\'Équipe du Soir', 'Foot Hebdo', 'Le Vestiaire', 'But Mag', 'Planète Foot', 'Tribune Ouest'];
const PUNDITS = ['Daniel Rivaud', 'Sandra Lemoine', 'Marco Benedetti', 'Karim Haddad'];
const FAN_HANDLES = ['ultra_', 'virage_', 'kop_', 'tribune_', 'supp_', 'fan2'];

function handleFor(rng: Rng, club: string): string {
  return `@${rng.pick(FAN_HANDLES)}${club.toLowerCase().replace(/[^a-z]/g, '').slice(0, 6)}${rng.int(7, 99)}`;
}

function post(career: Career, rng: Rng, kind: SocialPost['kind'], author: string, handle: string, text: string, sentiment: SocialPost['sentiment']): SocialPost {
  const rep = career.player.gauges.reputation;
  return {
    id: rng.id('sp'),
    season: career.clock.year,
    week: career.clock.week,
    kind,
    author,
    handle,
    text,
    sentiment,
    likes: Math.round((50 + rep * rep * 3) * rng.float(0.5, 1.8) * (sentiment !== 0 ? 1.4 : 1)),
  };
}

/** Réactions à un match du joueur : presse, consultants, supporters, coéquipiers. */
function reactionsTo(career: Career, m: WeekReportMatch, rng: Rng): SocialPost[] {
  const r = m.result;
  if (!r.played || r.rating === null) return [];
  const name = `${career.player.firstName.charAt(0)}. ${career.player.lastName}`;
  const club = getClub(career.clubId);
  const won = r.goalsFor > r.goalsAgainst || r.penalties === 'won';
  const lost = r.goalsFor < r.goalsAgainst || r.penalties === 'lost';
  const great = r.rating >= 7.8 || r.goals >= 2;
  const bad = r.rating < 5.8 || r.red;
  const posts: SocialPost[] = [];
  const media = rng.pick(MEDIA);
  if (great) {
    posts.push(post(career, rng, 'press', media, `@${media.toLowerCase().replace(/[^a-z]/g, '')}`, r.goals >= 2 ? `${name} intenable : ${r.goals} buts et une note de ${r.rating.toFixed(1)}. La star, c'est lui.` : `Masterclass de ${name} (${r.rating.toFixed(1)}). ${won ? 'Il porte ' + club.shortName + ' vers la victoire.' : 'Il méritait mieux.'}`, 1));
    posts.push(post(career, rng, 'fan', 'Supporter', handleFor(rng, club.shortName), rng.pick([`${career.player.lastName.toUpperCase()} 🔥🔥🔥 on n'a pas mérité ce joueur`, `Ballon d'Or. Je ne discute pas. #${club.shortName}`, `Il marche sur l'eau ce soir 😍`]), 1));
  } else if (bad) {
    posts.push(post(career, rng, 'press', media, `@${media.toLowerCase().replace(/[^a-z]/g, '')}`, r.red ? `Carton rouge pour ${name} : son équipe a payé son manque de sang-froid.` : `Soirée à oublier pour ${name} (${r.rating.toFixed(1)}). Son niveau interroge.`, -1));
    posts.push(post(career, rng, 'fan', 'Supporter', handleFor(rng, club.shortName), rng.pick([`Il faut le mettre sur le banc. Point.`, `${career.player.lastName} fantomatique… on attend autre chose 😤`, `Qu'il se réveille, on joue le maintien de notre fierté là`]), -1));
  } else if (rng.chance(0.45)) {
    posts.push(post(career, rng, 'fan', 'Supporter', handleFor(rng, club.shortName), won ? `Victoire ! ${career.player.lastName} solide, rien à dire 💪` : lost ? `Défaite frustrante. ${career.player.lastName} a fait le job, pas les autres.` : `Match moyen, ${career.player.lastName} dans la moyenne.`, 0));
  }
  if ((great || r.motm) && rng.chance(0.6)) {
    const pundit = rng.pick(PUNDITS);
    posts.push(post(career, rng, 'pundit', pundit, `@${pundit.split(' ')[1]?.toLowerCase() ?? 'consultant'}`, `J'ai rarement vu un joueur de cet âge (${career.player.age} ans) avec une telle maîtrise. ${name} a un avenir énorme.`, 1));
  }
  const mates = career.teammates?.clubId === career.clubId ? career.teammates.list : [];
  const friend = mates.filter((t) => t.relation >= 70).sort((a, b) => b.relation - a.relation)[0];
  if (friend && (great || r.goals > 0) && rng.chance(0.5)) {
    posts.push(post(career, rng, 'teammate', friend.name, `@${friend.name.split(' ').pop()?.toLowerCase() ?? 'mate'}`, `Fier de toi frérot 💯 ${won ? 'On continue !' : ''}`, 1));
  }
  return posts;
}

/** Ajoute les réactions de la semaine au fil et applique leur effet sur fans et médias. */
export function socialReactions(career: Career, matches: WeekReportMatch[], rng: Rng): WorldEvent[] {
  const fresh: SocialPost[] = [];
  for (const m of matches) fresh.push(...reactionsTo(career, m, rng));
  if (fresh.length === 0) return [];
  career.socialFeed = [...fresh.reverse(), ...(career.socialFeed ?? [])].slice(0, MAX_FEED);
  const p = career.player;
  let fans = 0;
  let media = 0;
  for (const s of fresh) {
    if (s.kind === 'fan') fans += s.sentiment * 1.2;
    if (s.kind === 'press' || s.kind === 'pundit') media += s.sentiment;
  }
  p.relations.fans = clamp(p.relations.fans + fans, 0, 100);
  p.relations.media = clamp(p.relations.media + media, 0, 100);
  const viral = fresh.find((s) => s.likes > 50_000 && s.sentiment !== 0);
  if (!viral) return [];
  return [{ text: viral.sentiment > 0 ? `Ta performance fait le buzz : ${Math.round(viral.likes / 1000)} k mentions « j'aime ».` : `Polémique sur les réseaux après ton match (${Math.round(viral.likes / 1000)} k réactions).`, tone: viral.sentiment > 0 ? 'good' : 'bad' }];
}
