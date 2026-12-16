import { rivalBonus, rivalOf, rivalSetup, STYLE_LABEL } from './rivals';
import type { AfterCareerState, Career, CoachLiveEvent, CoachLiveMatch, CoachMatchKind, CoachPlayedMatch, HalftimeChoice, Mentality, MgmtPlayer } from '../store/types';
import { getClub } from '../data/clubs';
import { findNation } from '../data/nations';
import { NAME_POOLS } from '../data/names';
import { MENTALITIES } from '../data/afterCareer';
import { getPhilosophy, MAX_SUBS } from '../data/coach';
import { assignXI, baseStrength, cupNeedsPens, cupStage, europeDraw, knockoutOpponent, metOpponents } from './management';
import type { MatchSetup } from './management';
import { coachMatchStrength, ensureCoach, halftimeEffect, matchLambdas, myFixtureThisWeek, rotateSquad } from './coachCareer';
import { getPositionInfo } from './progression';
import { clamp, Rng } from './random';

// ============================================================================
// Entraîneur : match en direct minute par minute.
// Le match est pré-simulé période par période ; tout changement (remplacement,
// mentalité, pressing) re-simule la suite à partir de la minute affichée.
// ============================================================================

export interface WeekMatch {
  kind: CoachMatchKind;
  cupIndex?: number;
  opponentId: string | null;
  home: boolean;
  competition: string;
  round: string;
  played: boolean;
}


/** Tous les matchs de ton club cette semaine (championnat + coupes). */
export function weekMatches(ac: AfterCareerState): WeekMatch[] {
  const out: WeekMatch[] = [];
  if (!ac.club || !ac.league || ac.unemployed) return out;
  const played = ac.coach?.weekPlayed ?? [];
  const fx = myFixtureThisWeek(ac);
  if (fx) out.push({ kind: 'league', opponentId: fx.opponentId, home: fx.home, competition: ac.league.name, round: `Journée ${fx.round}`, played: played.some((p) => p.kind === 'league') });
  ac.cups.forEach((c, i) => {
    if (!c.alive || c.won || c.weeks[c.round] !== ac.week) return;
    const draw = c.draw && c.draw.week === ac.week ? c.draw : null;
    out.push({ kind: c.kind, cupIndex: i, opponentId: draw?.opponentId ?? null, home: draw?.home ?? true, competition: c.name, round: cupStage(c).label, played: played.some((p) => p.kind !== 'league' && p.cupIndex === i) });
  });
  return out;
}

/** Matchs de la semaine encore jouables en direct. */
export function pendingLiveMatches(ac: AfterCareerState): WeekMatch[] {
  return weekMatches(ac).filter((m) => !m.played);
}

/** Tirage au sort des tours de coupe de la semaine (adversaire connu à l'avance). */
export function drawCups(ac: AfterCareerState, rng: Rng): void {
  const club = ac.club;
  const league = ac.league;
  if (!club || !league || ac.unemployed) return;
  for (const c of ac.cups) {
    if (!c.alive || c.won || c.weeks[c.round] !== ac.week) continue;
    // Un tirage déjà fait reste valable, sauf s'il désigne un club déjà affronté (anciennes versions).
    const st = cupStage(c);
    const stale = !!c.draw && st.kind !== 'group' && st.kind !== 'leg2' && metOpponents(c).has(c.draw.opponentId) && !ac.coach?.live;
    if (c.draw && c.draw.week === ac.week && !stale) continue;
    if (c.format === 'groups') {
      const d = europeDraw(c, club.clubId, club.strength, league.countryCode, league.youth, rng);
      c.draw = { ...d, week: ac.week };
    } else c.draw = { opponentId: knockoutOpponent(c, league.countryCode, club.clubId, club.strength, league.youth, rng), home: rng.chance(0.5), week: ac.week };
  }
}

// ---------------------------------------------------------------------------
// État dérivé des faits de jeu
// ---------------------------------------------------------------------------

function surname(name: string): string {
  return name.split(' ').slice(-1)[0] ?? name;
}

/** Reconstruit l'état du match (score, joueurs sur le terrain…) à partir des faits de jeu. */
export function rebuildLive(live: CoachLiveMatch): void {
  const onPitch = [...(live.startXI ?? [])];
  const sentOff: string[] = [];
  const injured: Record<string, number> = {};
  const subs: Array<{ minute: number; outId: string; inId: string }> = [];
  let my = 0;
  let opp = 0;
  let oppReds = 0;
  const scorers: string[] = [];
  const shots: [number, number] = [0, 0];
  for (const e of live.events) {
    if (e.kind === 'pen') continue;
    const side = e.side === 'me' ? 0 : 1;
    if (e.kind === 'goal' || e.kind === 'chance' || e.kind === 'save') shots[side]++;
    if (e.kind === 'goal') {
      if (e.side === 'me') {
        my++;
        if (e.playerId) scorers.push(e.playerId);
      } else opp++;
    } else if (e.kind === 'red') {
      if (e.side === 'me' && e.playerId) {
        sentOff.push(e.playerId);
        const i = onPitch.indexOf(e.playerId);
        if (i >= 0) onPitch.splice(i, 1);
      } else if (e.side === 'opp') oppReds++;
    } else if (e.kind === 'injury' && e.side === 'me' && e.playerId) {
      injured[e.playerId] = injured[e.playerId] ?? 2;
    } else if (e.kind === 'sub' && e.playerId && e.outId) {
      const i = onPitch.indexOf(e.outId);
      if (i >= 0) onPitch[i] = e.playerId;
      subs.push({ minute: e.minute, outId: e.outId, inId: e.playerId });
    }
  }
  live.onPitch = onPitch;
  live.sentOff = sentOff;
  live.injured = injured;
  live.subs = subs;
  live.oppReds = oppReds;
  live.myGoals = my;
  live.oppGoals = opp;
  live.scorerIds = scorers;
  live.shots = shots;
}

function liveSetup(ac: AfterCareerState, live: CoachLiveMatch): MatchSetup | undefined {
  const club = ac.club;
  if (!club) return undefined;
  const philo = getPhilosophy(ac.coach?.philosophy);
  return { mentality: live.mentality ?? club.mentality, formation: club.formation, pressing: live.pressing ?? club.pressing, forMult: philo?.forMult, againstMult: philo?.againstMult };
}

/** Force actuelle de ton équipe (onze sur le terrain, blessés, expulsions, sang neuf). */
function currentStrength(career: Career, ac: AfterCareerState, live: CoachLiveMatch, minute: number): number {
  const club = ac.club;
  if (!club) return live.myStrength;
  const field = new Set([...(live.onPitch ?? []), ...(live.sentOff ?? [])]);
  for (const p of club.squad) p.starter = field.has(p.id);
  let s = coachMatchStrength(career, ac, live.oppStrength);
  const injuredOnPitch = Object.keys(live.injured ?? {}).filter((id) => live.onPitch?.includes(id)).length;
  s -= injuredOnPitch * 1.6;
  s -= (live.sentOff?.length ?? 0) * 4.5;
  const fresh = (live.subs ?? []).filter((x) => x.minute >= 55 && x.minute <= minute).length;
  s += Math.min(1.2, fresh * 0.35);
  return s;
}

const ASSIST_W: Record<string, number> = { ATT: 3, MIL: 4, DEF: 1, GK: 0.1 };
const SCORER_W: Record<string, number> = { ATT: 5, MIL: 2, DEF: 0.6, GK: 0 };
const CHANCE_LINES = ['frappe de peu à côté', 'tête sur la barre', 'occasion manquée face au gardien', 'tir contré in extremis', 'reprise au-dessus', 'frappe sur le poteau'];
const SAVE_LINES = ['parade du gardien adverse', 'le gardien adverse s\'interpose', 'arrêt réflexe en face'];
const OPP_CHANCE_LINES = ['frappe à côté', 'tête au-dessus', 'tir dévié en corner', 'occasion gâchée'];
const OPP_SAVE_LINES = ['parade décisive de ton gardien', 'sauvetage sur la ligne', 'ton gardien s\'interpose'];

function oppName(opponentId: string, rng: Rng): string {
  const club = getClub(opponentId);
  const pool = NAME_POOLS[findNation(club.country)?.namePool ?? 'fr'] ?? NAME_POOLS.fr;
  return rng.pick(pool.last);
}

function players(ac: AfterCareerState, ids: string[]): MgmtPlayer[] {
  const squad = ac.club?.squad ?? [];
  return ids.map((id) => squad.find((p) => p.id === id)).filter((p): p is MgmtPlayer => !!p);
}

/** Simule les minutes [from, to] (incluses) avec l'état courant du match. */
function simulateSpan(career: Career, ac: AfterCareerState, live: CoachLiveMatch, from: number, to: number, rng: Rng): void {
  const club = ac.club;
  if (!club || from > to) return;
  const opp = getClub(live.opponentId).shortName;
  let myS = currentStrength(career, ac, live, from);
  const pressing = live.pressing ?? club.pressing;
  for (let m = from; m <= to; m++) {
    const setup = liveSetup(ac, live);
    const oppS = live.oppStrength - (live.oppReds ?? 0) * 4.5;
    let [lMe, lOpp] = matchLambdas(myS, oppS, live.home, setup, live.oppMult);
    if (live.boost && m > 45) {
      lMe *= live.boost[0];
      lOpp *= live.boost[1];
    }
    const diff = live.myGoals - live.oppGoals;
    if (m >= 70) {
      // Fin de match : l'équipe menée pousse, celle qui mène gère (sans trop reculer).
      if (diff < 0) lMe *= 1.1;
      else if (diff > 0) {
        lMe *= 0.96;
        lOpp *= 1.05;
      }
    }
    const pm = lMe / 90;
    const po = lOpp / 90;
    const xi = players(ac, live.onPitch ?? []);
    let changed = false;
    // Ton équipe
    if (rng.chance(pm)) {
      const weights = xi.map((p) => SCORER_W[getPositionInfo(p.position).group] ?? 1);
      const scorer = xi.length > 0 && weights.some((w) => w > 0) ? rng.weighted(xi, weights) : null;
      const mates = xi.filter((p) => p.id !== scorer?.id);
      const assist = mates.length > 0 && rng.chance(0.75) ? rng.weighted(mates, mates.map((p) => ASSIST_W[getPositionInfo(p.position).group] ?? 1)) : null;
      live.events.push({ minute: m, side: 'me', kind: 'goal', text: `BUT ! ${scorer?.name ?? 'Ton équipe'}${assist ? ` (passe de ${surname(assist.name)})` : ''}`, playerId: scorer?.id, assistId: assist?.id, x: rng.float(0.95, 0.99), y: rng.float(0.42, 0.58) });
      live.myGoals++;
      if (scorer) live.scorerIds.push(scorer.id);
      live.shots[0]++;
    } else if (rng.chance(pm * 2.4)) {
      const shooter = xi.length > 0 ? rng.weighted(xi, xi.map((p) => (SCORER_W[getPositionInfo(p.position).group] ?? 1) + 0.3)) : null;
      const onTarget = rng.chance(0.42);
      live.events.push({ minute: m, side: 'me', kind: onTarget ? 'save' : 'chance', text: `${shooter ? surname(shooter.name) : 'Ton équipe'} : ${rng.pick(onTarget ? SAVE_LINES : CHANCE_LINES)}`, playerId: shooter?.id, x: rng.float(0.78, 0.93), y: rng.float(0.2, 0.8) });
      live.shots[0]++;
    } else if (rng.chance(pm * 3)) {
      live.events.push({ minute: m, side: 'me', kind: 'chance', text: '', quiet: true });
      live.shots[0]++;
    }
    // Adversaire
    if (rng.chance(po)) {
      live.events.push({ minute: m, side: 'opp', kind: 'goal', text: `But de ${opp} — ${oppName(live.opponentId, rng)}`, x: rng.float(0.01, 0.05), y: rng.float(0.42, 0.58) });
      live.oppGoals++;
      live.shots[1]++;
    } else if (rng.chance(po * 2.4)) {
      const onTarget = rng.chance(0.42);
      live.events.push({ minute: m, side: 'opp', kind: onTarget ? 'save' : 'chance', text: `${opp} : ${rng.pick(onTarget ? OPP_SAVE_LINES : OPP_CHANCE_LINES)}`, x: rng.float(0.07, 0.22), y: rng.float(0.2, 0.8) });
      live.shots[1]++;
    } else if (rng.chance(po * 3)) {
      live.events.push({ minute: m, side: 'opp', kind: 'chance', text: '', quiet: true });
      live.shots[1]++;
    }
    // Cartons
    if (xi.length > 0 && rng.chance(pressing ? 0.0135 : 0.011)) {
      const p = rng.pick(xi);
      const already = live.events.some((e) => e.kind === 'yellow' && e.playerId === p.id);
      if (already) {
        live.events.push({ minute: m, side: 'me', kind: 'red', text: `Deuxième jaune : ${p.name} est expulsé !`, playerId: p.id, x: rng.float(0.3, 0.7), y: rng.float(0.2, 0.8) });
        changed = true;
      } else live.events.push({ minute: m, side: 'me', kind: 'yellow', text: `Carton jaune pour ${p.name}`, playerId: p.id, x: rng.float(0.3, 0.7), y: rng.float(0.2, 0.8) });
    }
    if (rng.chance(0.011)) live.events.push({ minute: m, side: 'opp', kind: 'yellow', text: `Carton jaune côté ${opp}`, x: rng.float(0.3, 0.7), y: rng.float(0.2, 0.8) });
    if (xi.length > 0 && rng.chance(0.0007)) {
      const p = rng.pick(xi);
      live.events.push({ minute: m, side: 'me', kind: 'red', text: `Carton rouge direct pour ${p.name} !`, playerId: p.id, x: rng.float(0.2, 0.6), y: rng.float(0.2, 0.8) });
      changed = true;
    }
    if (rng.chance(0.0009)) {
      live.events.push({ minute: m, side: 'opp', kind: 'red', text: `Carton rouge ! ${opp} réduit à ${10 - (live.oppReds ?? 0)}.`, x: rng.float(0.3, 0.7), y: rng.float(0.2, 0.8) });
      changed = true;
    }
    // Blessures
    if (xi.length > 0 && rng.chance(0.0011 * (pressing ? 1.4 : 1))) {
      const candidates = xi.filter((p) => !(live.injured ?? {})[p.id]);
      if (candidates.length > 0) {
        const p = rng.weighted(candidates, candidates.map((x) => ((x.fitness ?? 100) < 60 ? 3 : 1)));
        live.events.push({ minute: m, side: 'me', kind: 'injury', text: `${p.name} se blesse et grimace…`, playerId: p.id, x: rng.float(0.3, 0.8), y: rng.float(0.2, 0.8) });
        changed = true;
      }
    }
    if (changed) {
      rebuildLive(live);
      myS = currentStrength(career, ac, live, m);
    }
  }
}

// ---------------------------------------------------------------------------
// Déroulé
// ---------------------------------------------------------------------------

/** Lance en direct le prochain match de la semaine (ou celui demandé). */
export function startCoachLive(career: Career, rng: Rng, which?: { kind: CoachMatchKind; cupIndex?: number }): string {
  const ac = career.afterCareer;
  const coach = ensureCoach(career);
  const club = ac?.club;
  const league = ac?.league;
  if (!ac || !coach || !club || !league) return '';
  if (coach.event) return 'Réponds d\'abord à l\'événement en cours.';
  if (coach.live) return '';
  drawCups(ac, rng);
  const pending = pendingLiveMatches(ac);
  const m = which ? pending.find((x) => x.kind === which.kind && (x.kind === 'league' || x.cupIndex === which.cupIndex)) : pending[0];
  if (!m || !m.opponentId) return 'Pas de match à jouer cette semaine.';
  if (coach.autoRotate) rotateSquad(club);
  const startXI = assignXI(club.squad, club.formation, true)
    .map((x) => x.player?.id)
    .filter((id): id is string => !!id);
  for (const p of club.squad) p.starter = startXI.includes(p.id);
  const oppBase = m.kind === 'league' ? (league.strengths[m.opponentId] ?? 60) : baseStrength(m.opponentId, league.youth);
  const rival = rivalOf(ac, m.opponentId);
  const rset = rivalSetup(ac, m.opponentId);
  const oppStrength = oppBase + rivalBonus(ac, m.opponentId) + rng.normal(0, 1.5);
  const myStrength = coachMatchStrength(career, ac, oppStrength);
  const cupObj = m.kind !== 'league' ? ac.cups[m.cupIndex ?? -1] : undefined;
  const fl = cupObj && cupStage(cupObj).kind === 'leg2' ? cupObj.firstLeg : null;
  const possession = clamp(Math.round(50 + (myStrength - oppStrength) * 1.2 + (coach.philosophy === 'possession' ? 7 : coach.philosophy === 'counter' || coach.philosophy === 'lowblock' ? -8 : 0)), 28, 72);
  const live: CoachLiveMatch = {
    phase: 'half',
    kind: m.kind,
    cupIndex: m.cupIndex,
    round: m.round,
    competition: m.competition,
    opponentId: m.opponentId,
    home: m.home,
    myStrength,
    oppStrength,
    oppCoach: rival.name,
    oppMult: rset ? [rset.forMult ?? 1, rset.againstMult ?? 1] : undefined,
    myGoals: 0,
    oppGoals: 0,
    scorerIds: [],
    events: [{ minute: 0, side: 'me', kind: 'info', text: `Coup d'envoi ! ${club.formation} · ${MENTALITIES[club.mentality].label.toLowerCase()}${club.pressing ? ' · pressing haut' : ''}. En face, ${rival.name} (${STYLE_LABEL[rival.style].toLowerCase()}).${fl ? ` Match aller : ${fl.mine}–${fl.theirs}.` : ''}`, x: 0.5, y: 0.5 }],
    firstLeg: fl ? [fl.mine, fl.theirs] : undefined,
    possession,
    shots: [0, 0],
    halftime: null,
    motm: null,
    mentality: club.mentality,
    pressing: club.pressing,
    startXI,
    onPitch: [...startXI],
    subs: [],
    sentOff: [],
    oppReds: 0,
    injured: {},
    clock: 0,
    ratings: {},
    pens: null,
  };
  coach.live = live;
  simulateSpan(career, ac, live, 1, 45, rng);
  live.events.push({ minute: 45, side: 'me', kind: 'info', text: `Mi-temps : ${live.myGoals}–${live.oppGoals}.`, x: 0.5, y: 0.5 });
  return '';
}

function periodEnd(live: CoachLiveMatch): number {
  return live.phase === 'half' ? 45 : 90;
}

export type LiveChange = { type: 'sub'; outId: string; inId: string } | { type: 'mentality'; value: Mentality } | { type: 'pressing'; value: boolean };

/** Applique un changement à la minute affichée et re-simule la suite de la période. */
export function coachLiveChange(career: Career, change: LiveChange, minute: number, rng: Rng): string {
  const ac = career.afterCareer;
  const coach = ac?.coach;
  const live = coach?.live;
  const club = ac?.club;
  if (!ac || !coach || !live || !club || live.phase === 'full') return '';
  const end = periodEnd(live);
  const at = clamp(Math.round(minute), live.phase === 'half' ? 0 : 45, end);
  // On oublie ce qui n'a pas encore été vu (hors annonce de la mi-temps).
  live.events = live.events.filter((e) => e.minute <= at && !(e.kind === 'info' && e.minute === end && at < end));
  rebuildLive(live);
  let msg = '';
  if (change.type === 'sub') {
    if ((live.subs?.length ?? 0) >= MAX_SUBS) return 'Tu as déjà effectué tous tes changements.';
    const out = club.squad.find((p) => p.id === change.outId);
    const inn = club.squad.find((p) => p.id === change.inId);
    if (!out || !inn || !live.onPitch?.includes(out.id)) return 'Ce joueur n\'est pas sur le terrain.';
    if (live.onPitch.includes(inn.id) || live.sentOff?.includes(inn.id) || live.subs?.some((s) => s.outId === inn.id) || inn.injuredWeeks > 0) return 'Ce joueur ne peut pas entrer.';
    const insert = live.events.findIndex((e) => e.minute > at || (e.minute === at && e.kind === 'info' && at === end));
    const ev: CoachLiveEvent = { minute: at, side: 'me', kind: 'sub', text: `🔁 ${inn.name} remplace ${out.name}`, playerId: inn.id, outId: out.id, x: 0.5, y: 0 };
    if (insert >= 0) live.events.splice(insert, 0, ev);
    else live.events.push(ev);
    rebuildLive(live);
    msg = '';
  } else if (change.type === 'mentality') {
    if ((live.mentality ?? club.mentality) === change.value) return '';
    live.mentality = change.value;
    live.events.push({ minute: at, side: 'me', kind: 'info', text: `Consigne : mentalité ${MENTALITIES[change.value].label.toLowerCase()}.` });
  } else {
    live.pressing = change.value;
    live.events.push({ minute: at, side: 'me', kind: 'info', text: change.value ? 'Consigne : on presse haut !' : 'Consigne : on recule d\'un cran.' });
  }
  live.clock = at;
  if (at < end) {
    simulateSpan(career, ac, live, at + 1, end, rng);
    if (live.phase === 'half') live.events.push({ minute: 45, side: 'me', kind: 'info', text: `Mi-temps : ${live.myGoals}–${live.oppGoals}.`, x: 0.5, y: 0.5 });
  }
  return msg;
}

/** Causerie de la mi-temps puis 2e période. */
export function coachHalftime(career: Career, choice: HalftimeChoice, rng: Rng): string {
  const ac = career.afterCareer;
  const coach = ac?.coach;
  const live = coach?.live;
  const club = ac?.club;
  if (!ac || !coach || !live || !club || live.phase !== 'half') return '';
  const avgMorale = club.squad.reduce((s, p) => s + p.morale, 0) / Math.max(1, club.squad.length);
  const eff = halftimeEffect(choice, live, coach.skills.motivation, avgMorale);
  live.halftime = choice;
  live.boost = [eff.me, eff.opp];
  live.phase = 'second';
  live.clock = 45;
  live.events.push({ minute: 46, side: 'me', kind: 'info', text: eff.text, x: 0.5, y: 0.5 });
  simulateSpan(career, ac, live, 46, 90, rng);
  return '';
}

/** Coup de sifflet final : tirs au but éventuels, notes, homme du match. */
export function finalizeCoachLive(career: Career, rng: Rng): string {
  const ac = career.afterCareer;
  const coach = ac?.coach;
  const live = coach?.live;
  const club = ac?.club;
  if (!ac || !coach || !live || !club || live.phase !== 'second') return '';
  live.events.push({ minute: 90, side: 'me', kind: 'info', text: `Coup de sifflet final : ${live.myGoals}–${live.oppGoals}.`, x: 0.5, y: 0.5 });
  const myS = currentStrength(career, ac, live, 90);
  // Tirs au but (coupes)
  if (live.kind && live.kind !== 'league' && cupNeedsPens(ac.cups[live.cupIndex ?? -1], live.myGoals, live.oppGoals)) {
    const takers = players(ac, live.onPitch ?? []).sort((a, b) => (SCORER_W[getPositionInfo(b.position).group] ?? 0) - (SCORER_W[getPositionInfo(a.position).group] ?? 0) || b.gen - a.gen);
    const pMe = clamp(0.76 + (myS - live.oppStrength) / 120, 0.6, 0.88);
    const pOpp = clamp(0.76 - (myS - live.oppStrength) / 120, 0.6, 0.88);
    let me = 0;
    let opp = 0;
    const opName = getClub(live.opponentId).shortName;
    for (let k = 0; k < 20; k++) {
      const taker = takers[k % Math.max(1, takers.length)];
      const okMe = rng.chance(pMe);
      if (okMe) me++;
      live.events.push({ minute: 120, side: 'me', kind: 'pen', scored: okMe, text: `${okMe ? '✅' : '❌'} ${taker ? surname(taker.name) : 'Ton tireur'} ${okMe ? 'transforme' : 'manque'} son tir au but`, playerId: taker?.id });
      const okOpp = rng.chance(pOpp);
      if (okOpp) opp++;
      live.events.push({ minute: 120, side: 'opp', kind: 'pen', scored: okOpp, text: `${okOpp ? '✅' : '❌'} ${opName} ${okOpp ? 'marque' : 'manque'}` });
      const shot = k + 1;
      if (shot >= 5 && me !== opp) break;
      if (shot < 5 && (me > opp + (5 - shot) || opp > me + (5 - shot))) break;
    }
    live.pens = { me, opp, won: me > opp };
    live.events.push({ minute: 120, side: 'me', kind: 'info', text: me > opp ? `Qualifié aux tirs au but (${me}–${opp}) !` : `Éliminé aux tirs au but (${me}–${opp}).` });
  }
  // Notes
  const played = new Set<string>([...(live.startXI ?? []), ...(live.subs ?? []).map((s) => s.inId)]);
  const won = live.myGoals > live.oppGoals || !!live.pens?.won;
  const lost = live.myGoals < live.oppGoals || (live.pens ? !live.pens.won : false);
  const ratings: Record<string, number> = {};
  for (const id of played) {
    const p = club.squad.find((x) => x.id === id);
    if (!p) continue;
    const group = getPositionInfo(p.position).group;
    const goals = live.events.filter((e) => e.kind === 'goal' && e.side === 'me' && e.playerId === id).length;
    const assists = live.events.filter((e) => e.kind === 'goal' && e.side === 'me' && e.assistId === id).length;
    const yellow = live.events.some((e) => e.kind === 'yellow' && e.playerId === id);
    const red = live.sentOff?.includes(id);
    const sub = live.subs?.find((s) => s.inId === id);
    const subOff = live.subs?.find((s) => s.outId === id);
    const minutes = (subOff?.minute ?? 90) - (sub?.minute ?? 0);
    const share = clamp(minutes / 90, 0.15, 1);
    const defensive = group === 'DEF' || group === 'GK';
    const saves = group === 'GK' ? live.events.filter((e) => e.kind === 'save' && e.side === 'opp').length : 0;
    let r = 6.2 + (won ? 0.5 : lost ? -0.5 : 0) * share + goals * 1.0 + assists * 0.6 + (defensive ? (live.oppGoals === 0 ? 0.7 : -0.28 * live.oppGoals) * share : 0) + saves * 0.25;
    r += ((p.form ?? 6.5) - 6.5) * 0.25 + rng.normal(0, 0.38);
    if (yellow) r -= 0.3;
    if (red) r -= 1.6;
    if (minutes < 20) r = 6 + (r - 6) * 0.5;
    ratings[id] = Math.round(clamp(r, 3.5, 10) * 10) / 10;
  }
  live.ratings = ratings;
  const best = Object.entries(ratings).sort((a, b) => b[1] - a[1])[0];
  live.motm = best ? (club.squad.find((p) => p.id === best[0])?.name ?? null) : null;
  // Restaure la composition d'avant-match.
  const start = new Set(live.startXI ?? []);
  for (const p of club.squad) p.starter = start.has(p.id);
  live.phase = 'full';
  live.clock = 90;
  // Résultat transmis à la simulation de la semaine.
  const injuries: Record<string, number> = {};
  for (const id of Object.keys(live.injured ?? {})) injuries[id] = rng.int(1, 5);
  const played2: CoachPlayedMatch = {
    kind: live.kind ?? 'league',
    cupIndex: live.cupIndex,
    opponentId: live.opponentId,
    home: live.home,
    myGoals: live.myGoals,
    oppGoals: live.oppGoals,
    pensWon: live.pens ? live.pens.won : undefined,
    pensScore: live.pens ? `${live.pens.me}–${live.pens.opp}` : undefined,
    scorerIds: live.events.filter((e) => e.kind === 'goal' && e.side === 'me').map((e) => e.playerId ?? ''),
    assistIds: live.events.filter((e) => e.kind === 'goal' && e.side === 'me' && e.assistId).map((e) => e.assistId as string),
    playedIds: [...played],
    ratings,
    injuries,
  };
  coach.weekPlayed = [...(coach.weekPlayed ?? []).filter((x) => !(x.kind === played2.kind && x.cupIndex === played2.cupIndex)), played2];
  return '';
}

/** Ferme l'écran du match. Renvoie true s'il ne reste plus de match à jouer cette semaine. */
export function closeCoachLive(career: Career): boolean {
  const ac = career.afterCareer;
  const coach = ac?.coach;
  if (!ac || !coach) return false;
  coach.live = null;
  return pendingLiveMatches(ac).length === 0;
}

/** Simule instantanément la fin du match (depuis la minute affichée). */
export function autoFinishCoachLive(career: Career, rng: Rng): string {
  const live = career.afterCareer?.coach?.live;
  if (!live) return '';
  if (live.phase === 'half') coachHalftime(career, 'keep', rng);
  if (career.afterCareer?.coach?.live?.phase === 'second') finalizeCoachLive(career, rng);
  return '';
}

/** Joue un match complet sans interaction (tests, simulation rapide). */
export function playCoachLiveAuto(career: Career, rng: Rng, choice: HalftimeChoice = 'keep'): CoachPlayedMatch | null {
  const err = startCoachLive(career, rng);
  if (err || !career.afterCareer?.coach?.live) return null;
  coachHalftime(career, choice, rng);
  finalizeCoachLive(career, rng);
  const coach = career.afterCareer.coach;
  const res = coach.weekPlayed?.[coach.weekPlayed.length - 1] ?? null;
  closeCoachLive(career);
  return res;
}

/** Statistiques affichables du match (jusqu'à la minute donnée). */
export function liveStats(live: CoachLiveMatch, minute: number): { goals: [number, number]; shots: [number, number]; onTarget: [number, number]; cards: [number, number]; reds: [number, number] } {
  const goals: [number, number] = [0, 0];
  const shots: [number, number] = [0, 0];
  const onTarget: [number, number] = [0, 0];
  const cards: [number, number] = [0, 0];
  const reds: [number, number] = [0, 0];
  for (const e of live.events) {
    if (e.minute > minute || e.kind === 'pen') continue;
    const i = e.side === 'me' ? 0 : 1;
    if (e.kind === 'goal') {
      goals[i]++;
      shots[i]++;
      onTarget[i]++;
    } else if (e.kind === 'save') {
      shots[i]++;
      onTarget[i]++;
    } else if (e.kind === 'chance') shots[i]++;
    else if (e.kind === 'yellow') cards[i]++;
    else if (e.kind === 'red') reds[i]++;
  }
  return { goals, shots, onTarget, cards, reds };
}

/** Joueurs sur le terrain, exclus et blessés à une minute donnée (affichage). */
export function lineupAt(live: CoachLiveMatch, minute: number): { onPitch: string[]; sentOff: string[]; injured: string[]; subs: number } {
  const copy: CoachLiveMatch = { ...live, events: live.events.filter((e) => e.minute <= minute && e.kind !== 'pen') };
  rebuildLive(copy);
  return { onPitch: copy.onPitch ?? [], sentOff: copy.sentOff ?? [], injured: Object.keys(copy.injured ?? {}), subs: copy.subs?.length ?? 0 };
}
