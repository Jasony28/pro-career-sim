import { derbyName } from './clubLife';
import type { AfterCareerState, Career, CoachMatchKind, PressTone } from '../store/types';
import { getClub } from '../data/clubs';
import { cupStage, rankOf } from './management';
import { weekMatches } from './coachMatch';
import { peekRival } from './rivals';
import { clamp, Rng } from './random';

// ============================================================================
// Conférences de presse : avant chaque gros match, tu choisis ton discours.
// L'effet joue sur ce match précis, et le résultat te donne raison… ou tort.
// ============================================================================

type Note = { text: string; tone: 'good' | 'bad' | 'neutral' };

export interface BigMatch {
  kind: CoachMatchKind;
  cupIndex?: number;
  opponentId: string;
  home: boolean;
  competition: string;
  round: string;
  /** Pourquoi c'est un gros match. */
  reason: string;
}

export const PRESS_TONES: Array<{ id: PressTone; label: string; quote: string; hint: string }> = [
  { id: 'confident', label: 'Confiant', quote: '« Nous allons gagner ce match. »', hint: 'Groupe galvanisé. Victoire : réputation et supporters. Défaite : le président s\'agace.' },
  { id: 'humble', label: 'Humble', quote: '« Le favori, c\'est eux. »', hint: 'Pression retirée, moral en hausse. Un exploit ravit le président.' },
  { id: 'mind', label: 'Provocateur', quote: 'Piquer l\'entraîneur adverse', hint: 'Pari : déstabilise l\'adversaire… ou le pique au vif. Gros enjeu pour ta réputation.' },
  { id: 'neutral', label: 'Langue de bois', quote: '« On prend les matchs les uns après les autres. »', hint: 'Aucun risque, aucun effet.' },
];

/** Le gros match de la semaine, s'il y en a un. */
export function bigMatchThisWeek(ac: AfterCareerState): BigMatch | null {
  const club = ac.club;
  const league = ac.league;
  if (!club || !league || ac.unemployed || ac.mode !== 'coach') return null;
  const found: Array<BigMatch & { w: number }> = [];
  for (const m of weekMatches(ac)) {
    if (m.played || !m.opponentId) continue;
    const base = { kind: m.kind, cupIndex: m.cupIndex, opponentId: m.opponentId, home: m.home, competition: m.competition, round: m.round };
    const derby = derbyName(ac, m.opponentId);
    if (derby && !league.youth) {
      found.push({ ...base, w: 3.5, reason: `Derby : ${derby}` });
      continue;
    }
    if (m.kind === 'league') {
      if (league.youth) continue;
      const mine = rankOf(league, club.clubId);
      const theirs = rankOf(league, m.opponentId);
      const round = ac.week - 2;
      if (round < 4) continue;
      if (mine <= 3 && theirs <= 3) found.push({ ...base, w: 3, reason: `Choc au sommet : ${mine}e contre ${theirs}e` });
      else if (theirs === 1) found.push({ ...base, w: 2, reason: 'Face au leader' });
      else if (Math.abs(mine - theirs) === 1 && mine <= 6) found.push({ ...base, w: 1, reason: `Duel direct au classement (${mine}e contre ${theirs}e)` });
    } else {
      const cup = ac.cups[m.cupIndex ?? -1];
      if (!cup) continue;
      const st = cupStage(cup);
      if (st.kind === 'group') {
        if (st.md && st.md >= 5) found.push({ ...base, w: 2, reason: 'Match décisif de la phase de groupes' });
        continue;
      }
      const tier = st.tier ?? 0;
      const decisive = cup.format === 'groups' ? true : st.label === 'Quarts' || st.label === 'Demi-finale' || st.label === 'Finale';
      if (decisive) found.push({ ...base, w: (m.kind === 'europe' ? 4 : 3) + tier, reason: st.label === 'Finale' ? 'Finale !' : `${m.competition} : ${st.label.toLowerCase()}` });
    }
  }
  found.sort((a, b) => b.w - a.w);
  const best = found[0];
  if (!best) return null;
  const { w: _w, ...rest } = best;
  return rest;
}

/** La conférence de cette semaine a-t-elle déjà eu lieu ? */
export function pressDone(ac: AfterCareerState): boolean {
  const p = ac.coach?.press;
  return !!p && p.year === ac.year && p.week === ac.week;
}

export function holdPress(career: Career, tone: PressTone, rng: Rng): string {
  const ac = career.afterCareer;
  const coach = ac?.coach;
  const club = ac?.club;
  if (!ac || !coach || !club || pressDone(ac)) return '';
  const big = bigMatchThisWeek(ac);
  if (!big) return 'Pas de gros match cette semaine.';
  const rival = peekRival(ac, big.opponentId);
  const opp = getClub(big.opponentId).name;
  const mot = coach.skills.motivation;
  let oppMod = 0;
  let landed: boolean | undefined;
  let text = '';
  switch (tone) {
    case 'confident':
      oppMod = -0.8 - mot * 0.1;
      for (const p of club.squad) if (p.starter) p.morale = clamp(p.morale + 3, 10, 100);
      text = `« Nous allons battre ${opp}. » Le vestiaire est galvanisé, la presse attend le résultat.`;
      break;
    case 'humble':
      oppMod = -0.3;
      for (const p of club.squad) p.morale = clamp(p.morale + 2, 10, 100);
      text = `Tu fais de ${opp} le grand favori. Tes joueurs abordent le match libérés.`;
      break;
    case 'mind': {
      landed = rng.chance(clamp(0.45 + mot * 0.05 - (rival.rating - 5) * 0.05, 0.2, 0.8));
      oppMod = landed ? -1.6 : 0.9;
      text = landed ? `Ta pique fait mouche : ${rival.name} perd son calme en conférence de presse.` : `${rival.name} répond avec humour… et ses joueurs arrivent remontés comme jamais.`;
      break;
    }
    default:
      text = 'Langue de bois : rien à signaler.';
  }
  coach.press = { year: ac.year, week: ac.week, kind: big.kind, opponentId: big.opponentId, tone, oppMod, landed, text };
  return text;
}

/** Le match a parlé : la presse te donne raison… ou tort. */
export function resolvePress(ac: AfterCareerState, opponentId: string, gf: number, ga: number, wonTie = false): Note[] {
  const coach = ac.coach;
  const club = ac.club;
  const p = coach?.press;
  if (!coach || !club || !p || p.year !== ac.year || p.week !== ac.week || p.opponentId !== opponentId) return [];
  const win = gf > ga || wonTie;
  const loss = gf < ga && !wonTie;
  const notes: Note[] = [];
  const rep = (d: number) => (coach.reputation = clamp(coach.reputation + d, 0, 100));
  const board = (d: number) => (club.boardConfidence = clamp(club.boardConfidence + d, 0, 100));
  const fans = (d: number) => (club.fanMood = clamp(club.fanMood + d, 0, 100));
  if (p.tone === 'confident') {
    if (win) {
      rep(1);
      fans(4);
      notes.push({ text: '🎙️ Promesse tenue : la presse salue ton aplomb.', tone: 'good' });
    } else if (loss) {
      board(-4);
      fans(-4);
      notes.push({ text: '🎙️ « Nous allons gagner »… La presse ressort ta déclaration.', tone: 'bad' });
    }
  } else if (p.tone === 'humble') {
    if (win) {
      board(3);
      notes.push({ text: '🎙️ L\'outsider a frappé : ton humilité paie.', tone: 'good' });
    }
  } else if (p.tone === 'mind') {
    if (win) {
      rep(2);
      fans(5);
      notes.push({ text: '🎙️ Guerre psychologique gagnée : on ne parle que de toi.', tone: 'good' });
    } else if (loss) {
      rep(-2);
      coach.cohesion = clamp(coach.cohesion - 3, 0, 100);
      notes.push({ text: '🎙️ Ta provocation se retourne contre toi : les médias s\'en donnent à cœur joie.', tone: 'bad' });
    }
  }
  coach.press = { ...p, week: -1 };
  return notes;
}
