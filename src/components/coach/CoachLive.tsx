import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, ChevronRight, FastForward, Pause, Play, Shield, SkipForward, Star, Users } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, CoachLiveEvent, CoachLiveMatch, HalftimeChoice, Mentality, MgmtClub, MgmtPlayer } from '../../store/types';
import { getClub } from '../../data/clubs';
import { MENTALITIES } from '../../data/afterCareer';
import { HALFTIME, MAX_SUBS } from '../../data/coach';
import { autoFinishCoachLive, coachHalftime, coachLiveChange, finalizeCoachLive, lineupAt, liveStats } from '../../engine/coachMatch';
import { assignXI, matchdayBench } from '../../engine/management';
import { getPositionInfo } from '../../engine/progression';
import { haptic, keepAwake } from '../../native/native';
import { playSound } from '../../native/sound';
import { ActionPill } from '../ui/ActionPill';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { ClubCrest } from '../ui/ClubCrest';
import { Deck } from '../ui/Deck';
import { CoachPitch } from './CoachPitch';
import type { PitchToken } from './CoachPitch';
import { fitnessHex, pitchName, surname, useCloseLive } from './coachUi';

type Speed = 'x1' | 'x2' | 'x4' | 'key';
const SPEED_MS: Record<Exclude<Speed, 'key'>, number> = { x1: 450, x2: 170, x4: 70 };

const STYLE_FORMATION: Record<string, string> = { possession: '4-3-3', counter: '4-4-2', pressing: '4-2-3-1', defensive: '5-4-1' };

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [parseInt(v.slice(0, 2), 16) || 0, parseInt(v.slice(2, 4), 16) || 0, parseInt(v.slice(4, 6), 16) || 0];
}
function dist(a: string, b: string): number {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

function hash(n: number): number {
  let x = (n * 2654435761) >>> 0;
  x ^= x >>> 15;
  return (x % 1000) / 1000;
}

const EVENT_STYLE: Record<CoachLiveEvent['kind'], string> = {
  goal: 'font-semibold',
  chance: 'text-slate-300',
  save: 'text-slate-300',
  yellow: 'text-amber-200',
  red: 'font-semibold text-rose-300',
  injury: 'text-rose-200',
  sub: 'text-sky-200',
  pen: 'text-slate-200',
  info: 'italic text-slate-400',
};

function icon(e: CoachLiveEvent): string {
  switch (e.kind) {
    case 'goal':
      return '⚽';
    case 'yellow':
      return '🟨';
    case 'red':
      return '🟥';
    case 'injury':
      return '🩹';
    case 'save':
      return '🧤';
    case 'chance':
      return '💨';
    default:
      return '';
  }
}

function ratingTone(r: number): string {
  if (r >= 7.5) return 'bg-emerald-500 text-slate-950';
  if (r >= 6.5) return 'bg-emerald-500/20 text-emerald-200';
  if (r >= 5.8) return 'bg-amber-500/20 text-amber-200';
  return 'bg-rose-500/20 text-rose-200';
}

/** Écran plein du match en direct de l'entraîneur (même charte que le match du joueur). */
export function CoachLive({ ac }: { ac: AfterCareerState }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const closeLive = useCloseLive();
  const live = ac.coach?.live as CoachLiveMatch;
  const club = ac.club as MgmtClub;
  const finished = live.phase === 'full';
  const target = live.phase === 'half' ? 45 : 90;
  const [clock, setClock] = useState(() => (live.phase === 'half' ? (live.clock ?? 0) : live.phase === 'second' ? Math.max(46, live.clock ?? 46) : 90));
  const [speed, setSpeed] = useState<Speed>('x1');
  const [paused, setPaused] = useState(false);
  const [sheet, setSheet] = useState<'subs' | 'tactics' | null>(null);
  const [outSel, setOutSel] = useState<string | null>(null);
  const [pensShown, setPensShown] = useState(0);
  const logRef = useRef<HTMLOListElement>(null);

  // Passage en 2e mi-temps : l'horloge repart de la 46e.
  const lastPhase = useRef(live.phase);
  useEffect(() => {
    if (lastPhase.current === 'half' && live.phase === 'second') setClock(46);
    lastPhase.current = live.phase;
  }, [live.phase]);

  useEffect(() => {
    keepAwake(true);
    if (!finished) playSound('whistle');
    return () => keepAwake(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const running = !finished && !paused && !sheet && clock < target;
  useEffect(() => {
    if (!running) return;
    if (speed === 'key') {
      const next = live.events.find((e) => e.minute > clock && e.minute <= target && (e.kind === 'goal' || e.kind === 'red' || (e.kind === 'injury' && e.side === 'me')));
      const t = window.setTimeout(() => setClock(next ? next.minute : target), 350);
      return () => window.clearTimeout(t);
    }
    const id = window.setInterval(() => setClock((c) => Math.min(target, c + 1)), SPEED_MS[speed]);
    return () => window.clearInterval(id);
  }, [running, speed, target, clock, live.events]);

  // Fin du temps réglementaire : coup de sifflet final.
  useEffect(() => {
    if (live.phase === 'second' && clock >= 90) act((c, rng) => finalizeCoachLive(c, rng));
  }, [live.phase, clock, act]);

  // Sons, vibrations et pauses automatiques sur les faits importants.
  const prevClock = useRef(clock);
  useEffect(() => {
    const from = prevClock.current;
    prevClock.current = clock;
    if (clock <= from) return;
    const fresh = live.events.filter((e) => e.minute > from && e.minute <= clock && e.kind !== 'pen');
    for (const e of fresh) {
      if (e.kind === 'goal') {
        playSound(e.side === 'me' ? 'goal' : 'concede');
        haptic(e.side === 'me' ? 'success' : 'error');
      } else if (e.kind === 'yellow' || e.kind === 'red') {
        playSound('card');
        if (e.side === 'me') haptic('warning');
      }
      if (e.side === 'me' && (e.kind === 'injury' || e.kind === 'red')) {
        setPaused(true);
        if (e.kind === 'injury' && e.playerId && lineupAt(live, clock).subs < MAX_SUBS) {
          setOutSel(e.playerId);
          setSheet('subs');
        }
      }
    }
    if (clock === 45 && live.phase === 'half') playSound('whistle');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock, live.events, live.phase]);

  useEffect(() => {
    if (!finished) return;
    playSound('final-whistle');
    setClock(90);
  }, [finished]);

  // Tirs au but : révélation progressive.
  const pens = live.events.filter((e) => e.kind === 'pen');
  useEffect(() => {
    if (!finished || pensShown >= pens.length) return;
    const t = window.setTimeout(() => setPensShown((n) => n + 1), 700);
    return () => window.clearTimeout(t);
  }, [finished, pensShown, pens.length]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: 0 });
  }, [clock]);

  const shown = finished ? 90 : clock;
  const stats = liveStats(live, shown);
  const visible = live.events.filter((e) => e.minute <= shown && !e.quiet && e.kind !== 'pen');
  const mine = getClub(club.clubId);
  const opp = getClub(live.opponentId);
  const myColor = mine.colors.primary;
  const oppColor = dist(myColor, opp.colors.primary) < 110 ? (dist(myColor, opp.colors.secondary) >= 110 ? opp.colors.secondary : '#e2e8f0') : opp.colors.primary;
  const left = live.home;
  const myScore = finished ? live.myGoals : stats.goals[0];
  const oppScore = finished ? live.oppGoals : stats.goals[1];
  const halftime = live.phase === 'half' && clock >= 45;
  const now = lineupAt(live, shown);
  const subsUsed = now.subs;
  const mentality = live.mentality ?? club.mentality;
  const pressing = live.pressing ?? club.pressing;

  // Joueurs sur le terrain à la minute affichée (les changements futurs n'existent pas : on re-simule à chaque décision).
  const onPitch = finished ? (live.onPitch ?? []) : now.onPitch;
  const squadById = useMemo(() => new Map(club.squad.map((p) => [p.id, p])), [club.squad]);
  const xi = assignXI(onPitch.map((id) => squadById.get(id)).filter((p): p is MgmtPlayer => !!p).map((p) => ({ ...p, starter: true })), club.formation, true);
  const eventAt = [...live.events].reverse().find((e) => e.minute === shown && e.x !== undefined);
  const lastBig = [...visible].reverse().find((e) => e.kind === 'goal');
  const flash = lastBig && shown - lastBig.minute <= 1 && !finished ? lastBig.side : null;
  const possession = live.possession;
  const ball = finished ? { x: 0.5, y: 0.5 } : eventAt ? { x: eventAt.x ?? 0.5, y: eventAt.y ?? 0.5 } : { x: Math.min(0.92, Math.max(0.08, 0.5 + (hash(shown * 7 + 3) - 0.5) * 0.7 + (possession - 50) / 160)), y: 0.15 + hash(shown * 13 + 1) * 0.7 };
  const yellowIds = new Set(live.events.filter((e) => e.kind === 'yellow' && e.side === 'me' && e.minute <= shown).map((e) => e.playerId));
  const tokens: PitchToken[] = xi.map((x, i) => {
    const p = x.player;
    if (!p) return { id: `empty${i}`, label: '—', dim: true };
    const injured = now.injured.includes(p.id);
    return { id: p.id, label: String(p.gen), name: pitchName(p, club.squad), ring: fitnessHex(Math.max(20, (p.fitness ?? 100) - (shown / 90) * 18)), mark: injured ? '🩹' : yellowIds.has(p.id) ? '🟨' : undefined, warn: injured };
  });
  const sentCount = now.sentOff.length;
  const oppRedsNow = live.events.filter((e) => e.kind === 'red' && e.side === 'opp' && e.minute <= shown).length;
  const oppForm = STYLE_FORMATION[opp.style] ?? '4-4-2';

  const change = (fn: (minute: number) => Parameters<typeof coachLiveChange>[1]) => act((c, rng) => coachLiveChange(c, fn(shown), shown, rng));

  const minuteLabel = finished ? 'Terminé' : halftime ? 'Mi-temps' : clock === 0 ? "Coup d'envoi" : `${clock}'`;
  const leftCrest = left ? mine : opp;
  const rightCrest = left ? opp : mine;
  const leftScore = left ? myScore : oppScore;
  const rightScore = left ? oppScore : myScore;
  const leftColor = left ? myColor : oppColor;
  const rightColor = left ? oppColor : myColor;
  const leftPoss = left ? possession : 100 - possession;

  const scoreboard = (
    <header className="pt-safe sticky top-0 z-20 border-b border-white/10 bg-slate-950/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-3 pb-2 pt-2 lg:px-6">
        <p className="truncate text-center text-[11px] uppercase tracking-wider text-slate-500">
          {live.competition}
          {live.round && live.kind !== 'league' ? ` · ${live.round}` : ''}
          {live.kind === 'league' && live.round ? ` · ${live.round}` : ''}
          {live.firstLeg ? <span className="text-amber-300"> · cumul {live.firstLeg[0] + live.myGoals}–{live.firstLeg[1] + live.oppGoals}</span> : ''}
        </p>
        <div className="mt-1 flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <ClubCrest club={leftCrest} size={34} />
            <span className="min-w-0 truncate text-sm font-semibold">
              <span className="sm:hidden">{leftCrest.shortName}</span>
              <span className="hidden sm:inline">{leftCrest.name}</span>
              <span className="hidden truncate text-[11px] font-normal text-slate-500 sm:block">{left ? 'Toi' : live.oppCoach ?? ''}</span>
            </span>
          </div>
          <div className="shrink-0 text-center">
            <p className="text-4xl font-black leading-none tabular-nums">
              {leftScore}
              <span className="mx-1.5 text-slate-600">–</span>
              {rightScore}
            </p>
            <p className={`mt-0.5 text-xs font-semibold tabular-nums ${finished || halftime ? 'text-slate-400' : 'text-emerald-400'}`}>
              {minuteLabel}
              {!finished && !halftime && clock > 0 && <span className="font-normal text-slate-500"> · {clock <= 45 ? '1re mi-temps' : '2e mi-temps'}</span>}
              {finished && live.pens && (
                <span className="ml-1 text-amber-300">
                  (t.a.b. {left ? live.pens.me : live.pens.opp}–{left ? live.pens.opp : live.pens.me})
                </span>
              )}
            </p>
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
            <span className="min-w-0 truncate text-right text-sm font-semibold">
              <span className="sm:hidden">{rightCrest.shortName}</span>
              <span className="hidden sm:inline">{rightCrest.name}</span>
              <span className="hidden truncate text-[11px] font-normal text-slate-500 sm:block">{left ? live.oppCoach ?? '' : 'Toi'}</span>
            </span>
            <ClubCrest club={rightCrest} size={34} />
          </div>
        </div>
        <div className="mt-2 flex h-1.5 overflow-hidden rounded-full" title={`Possession ${leftPoss} % – ${100 - leftPoss} %`}>
          <span style={{ width: `${leftPoss}%`, background: leftColor }} />
          <span className="flex-1" style={{ background: rightColor }} />
        </div>
        <div className="mt-1 flex justify-between text-[10px] tabular-nums text-slate-500">
          <span>{leftPoss} %</span>
          <span>
            Tirs {left ? stats.shots[0] : stats.shots[1]}–{left ? stats.shots[1] : stats.shots[0]} · cadrés {left ? stats.onTarget[0] : stats.onTarget[1]}–{left ? stats.onTarget[1] : stats.onTarget[0]}
          </span>
          <span>{100 - leftPoss} %</span>
        </div>
        {!finished && (
          <div className="no-scrollbar -mx-3 mt-2 flex gap-1.5 overflow-x-auto px-3" role="group" aria-label="Vitesse du match">
            {(['x1', 'x2', 'x4'] as const).map((sp) => (
              <ActionPill key={sp} active={speed === sp && !paused} onClick={() => (setSpeed(sp), setPaused(false))} disabled={halftime}>
                {sp}
              </ActionPill>
            ))}
            <ActionPill active={speed === 'key' && !paused} tone="sky" icon={<SkipForward className="h-3.5 w-3.5" />} onClick={() => (setSpeed('key'), setPaused(false))} disabled={halftime}>
              <span className="sm:hidden">Clés</span>
              <span className="hidden sm:inline">Temps forts</span>
            </ActionPill>
            <ActionPill active={paused} tone="amber" icon={paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />} onClick={() => setPaused((p) => !p)} disabled={halftime} aria-label={paused ? 'Reprendre' : 'Pause'}>
              <span className="hidden sm:inline">{paused ? 'Reprendre' : 'Pause'}</span>
            </ActionPill>
            <ActionPill icon={<FastForward className="h-3.5 w-3.5" />} onClick={() => act((c, rng) => autoFinishCoachLive(c, rng))} className="ml-auto" aria-label="Simuler la fin du match">
              <span className="sm:hidden">Fin</span>
              <span className="hidden sm:inline">Simuler la fin</span>
            </ActionPill>
          </div>
        )}
      </div>
    </header>
  );

  const bench = (
    <section className="flex items-center gap-2 rounded-2xl border border-white/10 bg-slate-900/90 p-2.5" aria-label="Banc de touche">
      <button type="button" onClick={() => (setOutSel(null), setSheet('subs'))} disabled={subsUsed >= MAX_SUBS} className="flex min-h-12 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3 text-left disabled:opacity-50">
        <ArrowLeftRight className="h-5 w-5 shrink-0 text-sky-400" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Changements</span>
          <span className="block text-[11px] tabular-nums text-slate-500">
            {subsUsed}/{MAX_SUBS} effectués
          </span>
        </span>
      </button>
      <button type="button" onClick={() => setSheet('tactics')} className="flex min-h-12 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3 text-left">
        <Shield className="h-5 w-5 shrink-0 text-violet-400" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Consignes</span>
          <span className="block truncate text-[11px] text-slate-500">
            {MENTALITIES[mentality].label}
            {pressing ? ' · pressing' : ''}
          </span>
        </span>
      </button>
      {sentCount > 0 && <span className="shrink-0 rounded-lg bg-rose-500/15 px-2 py-1 text-xs font-bold text-rose-300">{11 - sentCount} vs {11 - oppRedsNow}</span>}
    </section>
  );

  const pitch = (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-slate-900/90 p-2" aria-label="Terrain">
      <div className="mx-auto max-lg:max-w-[min(100%,52vh)] lg:max-w-[70vh]">
        <CoachPitch formation={club.formation} tokens={tokens} myColor={myColor} oppColor={oppColor} oppFormation={oppForm} oppCount={11 - oppRedsNow} ball={ball} flash={flash} />
      </div>
      <p className="mt-1 px-1 text-center text-[10px] text-slate-500">
        Tu attaques vers la droite · anneau : condition physique · {club.formation}
      </p>
    </section>
  );

  const commentary = (
    <section className="flex min-h-0 flex-1 flex-col rounded-2xl border border-white/10 bg-slate-900/90 p-3">
      <h4 className="mb-2 flex shrink-0 items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
        Faits marquants
        <span className="flex items-center gap-2 text-[10px] font-normal normal-case tracking-normal">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ background: myColor }} /> {mine.shortName}
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ background: oppColor }} /> {opp.shortName}
          </span>
        </span>
      </h4>
      <ol ref={logRef} className="no-scrollbar min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain text-sm" aria-live="polite">
        {[...visible].reverse().map((e, i) => (
          <li
            key={`${e.minute}-${i}-${e.kind}`}
            className={`flex gap-2 rounded-md border-l-2 px-2 py-1 ${EVENT_STYLE[e.kind]} ${e.kind === 'goal' ? (e.side === 'me' ? 'bg-emerald-500/15 text-emerald-200' : 'bg-rose-500/15 text-rose-200') : ''}`}
            style={{ borderLeftColor: e.kind === 'info' ? 'transparent' : e.side === 'me' ? myColor : oppColor }}
          >
            <span className="w-9 shrink-0 tabular-nums text-slate-500">{e.minute}'</span>
            <span>
              {icon(e) && <span className="mr-1">{icon(e)}</span>}
              {e.text}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );

  const halftimePanel = halftime && (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">Mi-temps · causerie dans le vestiaire</p>
      <p className="mt-1 text-sm text-slate-400">
        {live.myGoals > live.oppGoals ? 'Tu mènes' : live.myGoals < live.oppGoals ? 'Tu es mené' : 'Score de parité'} : {stats.goals[0]}–{stats.goals[1]} · tirs {stats.shots[0]}–{stats.shots[1]}. Fais tes changements, puis parle à ton groupe.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {(Object.keys(HALFTIME) as HalftimeChoice[]).map((h) => (
          <button
            key={h}
            type="button"
            onClick={() => act((c, rng) => coachHalftime(c, h, rng))}
            className={`flex min-h-14 flex-col items-start rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-left transition-colors hover:border-emerald-400 active:scale-[0.99] ${h === 'keep' ? 'col-span-2' : ''}`}
          >
            <span className="text-sm font-semibold">{HALFTIME[h].label}</span>
            <span className="text-[11px] text-slate-400">{HALFTIME[h].description}</span>
          </button>
        ))}
      </div>
    </div>
  );

  const post = finished && <PostMatch live={live} club={club} myColor={myColor} oppColor={oppColor} pensShown={pensShown} pens={pens} />;
  const continueBtn = finished && (
    <Button block icon={<ChevronRight className="h-4 w-4" />} onClick={closeLive} disabled={pensShown < pens.length}>
      Continuer
    </Button>
  );

  return (
    <div className="fixed inset-0 z-[60] flex h-[100dvh] flex-col overflow-hidden bg-slate-950" role="dialog" aria-modal="true" aria-label="Match en direct">
      <div className="shrink-0">{scoreboard}</div>
      {/* Mobile */}
      <div className="pb-safe flex min-h-0 flex-1 flex-col gap-2 p-2 lg:hidden">
        {finished ? (
          <>
            <Deck
              id="coach-post"
              pages={[
                { id: 'bilan', label: 'Bilan', content: post },
                { id: 'log', label: 'Faits marquants', content: <div className="flex h-full min-h-0 flex-col">{commentary}</div> },
              ]}
            />
            <div className="shrink-0">{continueBtn}</div>
          </>
        ) : (
          <>
            <div className="shrink-0">{bench}</div>
            <div className="shrink-0">{pitch}</div>
            {commentary}
          </>
        )}
      </div>
      {/* PC */}
      <div className="mx-auto hidden min-h-0 w-full max-w-7xl flex-1 grid-cols-12 gap-5 p-5 lg:grid">
        <div className="no-scrollbar col-span-7 flex min-h-0 flex-col gap-4 overflow-y-auto">
          {pitch}
          {!finished && (
            <section className={`rounded-2xl border p-4 ${halftime ? 'border-amber-400/60 bg-amber-500/5' : 'border-white/10 bg-slate-900/90'}`}>
              {halftime ? halftimePanel : <TacticsPanel mentality={mentality} pressing={pressing} onMentality={(m) => change(() => ({ type: 'mentality', value: m }))} onPressing={(v) => change(() => ({ type: 'pressing', value: v }))} />}
            </section>
          )}
        </div>
        <div className="col-span-5 flex min-h-0 flex-col gap-4">
          {finished ? (
            <>
              <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">{post}</div>
              <div className="shrink-0">{continueBtn}</div>
            </>
          ) : (
            <>
              <div className="shrink-0">{bench}</div>
              {commentary}
            </>
          )}
        </div>
      </div>

      {/* Mobile : causerie de mi-temps en tiroir */}
      {halftime && !sheet && (
        <div className="pb-safe animate-sheet-up fixed inset-x-0 bottom-0 z-30 max-h-[70vh] overflow-y-auto rounded-t-3xl border-t border-amber-400/50 bg-slate-900 p-4 shadow-2xl shadow-black/60 lg:hidden" role="region" aria-label="Mi-temps">
          <span className="mx-auto mb-2 block h-1 w-10 rounded-full bg-slate-800" aria-hidden />
          {halftimePanel}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="secondary" icon={<ArrowLeftRight className="h-4 w-4" />} onClick={() => (setOutSel(null), setSheet('subs'))} disabled={subsUsed >= MAX_SUBS}>
              Changements
            </Button>
            <Button variant="secondary" icon={<Shield className="h-4 w-4" />} onClick={() => setSheet('tactics')}>
              Consignes
            </Button>
          </div>
        </div>
      )}

      <BottomSheet open={sheet === 'tactics'} onClose={() => setSheet(null)} title="Consignes depuis le banc" maxWidth="sm:max-w-md">
        <TacticsPanel
          mentality={mentality}
          pressing={pressing}
          onMentality={(m) => {
            change(() => ({ type: 'mentality', value: m }));
            setSheet(null);
          }}
          onPressing={(v) => {
            change(() => ({ type: 'pressing', value: v }));
            setSheet(null);
          }}
        />
      </BottomSheet>
      <BottomSheet open={sheet === 'subs'} onClose={() => (setSheet(null), setOutSel(null))} title={outSel ? `Remplacer ${surname(squadById.get(outSel)?.name ?? '')}` : `Changements (${subsUsed}/${MAX_SUBS})`} maxWidth="sm:max-w-lg">
        <SubsPanel
          live={live}
          club={club}
          minute={shown}
          outSel={outSel}
          onOut={setOutSel}
          onIn={(inId) => {
            if (!outSel) return;
            const out = outSel;
            act((c, rng) => coachLiveChange(c, { type: 'sub', outId: out, inId }, shown, rng));
            setOutSel(null);
            setSheet(null);
            haptic('tap');
          }}
        />
      </BottomSheet>
    </div>
  );
}

function TacticsPanel({ mentality, pressing, onMentality, onPressing }: { mentality: Mentality; pressing: boolean; onMentality: (m: Mentality) => void; onPressing: (v: boolean) => void }) {
  return (
    <div>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">Mentalité</p>
      <div className="grid grid-cols-3 gap-2">
        {(Object.keys(MENTALITIES) as Mentality[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onMentality(m)}
            aria-pressed={mentality === m}
            className={`min-h-12 rounded-xl border px-2 text-sm font-semibold transition-colors ${mentality === m ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200' : 'border-white/10 bg-slate-950/60 text-slate-300 hover:border-white/20'}`}
          >
            {MENTALITIES[m].label}
          </button>
        ))}
      </div>
      <p className="mt-1 text-xs text-slate-500">{MENTALITIES[mentality].description}</p>
      <button
        type="button"
        onClick={() => onPressing(!pressing)}
        aria-pressed={pressing}
        className={`mt-3 flex min-h-12 w-full items-center justify-between rounded-xl border px-3 text-sm font-semibold ${pressing ? 'border-amber-500/50 bg-amber-500/10 text-amber-200' : 'border-white/10 bg-slate-950/60 text-slate-300'}`}
      >
        Pressing haut
        <span className="text-xs font-normal">{pressing ? 'Activé : plus d\'occasions, plus de fatigue' : 'Désactivé'}</span>
      </button>
    </div>
  );
}

function SubsPanel({ live, club, minute, outSel, onOut, onIn }: { live: CoachLiveMatch; club: MgmtClub; minute: number; outSel: string | null; onOut: (id: string) => void; onIn: (id: string) => void }) {
  const now = lineupAt(live, minute);
  const used = new Set([...now.onPitch, ...now.sentOff, ...(live.subs ?? []).filter((s) => s.minute <= minute).map((s) => s.outId)]);
  const onPitch = now.onPitch.map((id) => club.squad.find((p) => p.id === id)).filter((p): p is MgmtPlayer => !!p);
  const outP = outSel ? club.squad.find((p) => p.id === outSel) : null;
  const group = outP ? getPositionInfo(outP.position).group : null;
  const bench = matchdayBench(club.squad, live.startXI ?? [])
    .filter((p) => !used.has(p.id))
    .sort((a, b) => Number(getPositionInfo(b.position).group === group) - Number(getPositionInfo(a.position).group === group) || Number(b.position === outP?.position) - Number(a.position === outP?.position) || b.gen - a.gen);
  const yellow = new Set(live.events.filter((e) => e.kind === 'yellow' && e.side === 'me' && e.minute <= minute).map((e) => e.playerId));
  if (now.subs >= MAX_SUBS) return <p className="text-sm text-slate-400">Tous tes changements ont été effectués.</p>;
  if (!outP)
    return (
      <>
        <p className="mb-2 text-sm text-slate-400">Qui sort ?</p>
        <ul className="space-y-1.5">
          {onPitch.map((p) => {
            const injured = now.injured.includes(p.id);
            const fit = Math.max(20, Math.round((p.fitness ?? 100) - (minute / 90) * 18));
            return (
              <li key={p.id}>
                <button type="button" onClick={() => onOut(p.id)} className={`flex min-h-12 w-full items-center gap-2 rounded-xl border px-3 text-left text-sm ${injured ? 'border-rose-500/40 bg-rose-500/10' : 'border-white/10 bg-slate-950/60 hover:border-white/20'}`}>
                  <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {p.name}
                    {injured && <span className="ml-1 text-xs text-rose-300">🩹 blessé</span>}
                    {yellow.has(p.id) && <span className="ml-1">🟨</span>}
                  </span>
                  <span className="text-xs tabular-nums" style={{ color: fitnessHex(fit) }}>
                    {fit} %
                  </span>
                  <span className="w-7 text-right font-black tabular-nums">{p.gen}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </>
    );
  return (
    <>
      <p className="mb-2 text-sm text-slate-400">
        Qui entre à la place de <b className="text-slate-200">{outP.name}</b> ({outP.position}) ?{' '}
        <button type="button" className="text-emerald-300 underline" onClick={() => onOut('')}>
          changer
        </button>
      </p>
      {bench.length === 0 ? (
        <p className="text-sm text-slate-500">Aucun remplaçant disponible.</p>
      ) : (
        <ul className="space-y-1.5">
          {bench.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onIn(p.id)} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3 text-left text-sm hover:border-emerald-400">
                <span className={`w-9 shrink-0 text-xs font-bold ${p.position === outP.position ? 'text-emerald-300' : getPositionInfo(p.position).group === group ? 'text-sky-300' : 'text-slate-500'}`}>{p.position}</span>
                <span className="min-w-0 flex-1 truncate font-medium">
                  {p.name} <span className="text-xs text-slate-500">{p.age} ans</span>
                </span>
                <span className="text-xs tabular-nums" style={{ color: fitnessHex(p.fitness ?? 100) }}>
                  {Math.round(p.fitness ?? 100)} %
                </span>
                <span className="w-7 text-right font-black tabular-nums">{p.gen}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-slate-500">Un joueur frais après l'heure de jeu apporte un regain d'énergie à l'équipe.</p>
    </>
  );
}

function StatCompare({ label, a, b, myColor, oppColor }: { label: string; a: number; b: number; myColor: string; oppColor: string }) {
  const total = Math.max(1, a + b);
  return (
    <div>
      <div className="flex justify-between text-xs tabular-nums">
        <span className="font-semibold">{a}</span>
        <span className="text-slate-400">{label}</span>
        <span className="font-semibold">{b}</span>
      </div>
      <div className="mt-1 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-slate-800">
        <span style={{ width: `${(a / total) * 100}%`, background: myColor }} />
        <span className="ml-auto" style={{ width: `${(b / total) * 100}%`, background: oppColor }} />
      </div>
    </div>
  );
}

function PostMatch({ live, club, myColor, oppColor, pensShown, pens }: { live: CoachLiveMatch; club: MgmtClub; myColor: string; oppColor: string; pensShown: number; pens: CoachLiveEvent[] }) {
  const st = liveStats(live, 90);
  const ratings = Object.entries(live.ratings ?? {})
    .map(([id, r]) => ({ p: club.squad.find((x) => x.id === id), r }))
    .filter((x): x is { p: MgmtPlayer; r: number } => !!x.p)
    .sort((a, b) => Number(!!live.subs?.some((s) => s.inId === a.p.id)) - Number(!!live.subs?.some((s) => s.inId === b.p.id)) || (live.startXI ?? []).indexOf(a.p.id) - (live.startXI ?? []).indexOf(b.p.id));
  const won = live.myGoals > live.oppGoals || !!live.pens?.won;
  const lost = live.myGoals < live.oppGoals || (live.pens ? !live.pens.won : false);
  const possession = live.possession;
  return (
    <div className="space-y-3">
      <section className={`rounded-2xl border p-3 text-center ${won ? 'border-emerald-500/40 bg-emerald-500/10' : lost ? 'border-rose-500/40 bg-rose-500/10' : 'border-white/10 bg-slate-900/90'}`}>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{won ? 'Victoire' : lost ? 'Défaite' : 'Match nul'}</p>
        <p className="text-3xl font-black tabular-nums">
          {live.myGoals}–{live.oppGoals}
        </p>
        {live.motm && (
          <p className="mt-1 flex items-center justify-center gap-1 text-sm text-amber-200">
            <Star className="h-4 w-4" /> Homme du match : {live.motm}
          </p>
        )}
      </section>
      {pens.length > 0 && (
        <section className="rounded-2xl border border-amber-400/40 bg-slate-900/90 p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-amber-300">Séance de tirs au but</p>
          <ol className="grid grid-cols-2 gap-1 text-xs">
            {pens.slice(0, pensShown).map((e, i) => (
              <li key={i} className={`truncate rounded px-2 py-1 ${e.side === 'me' ? 'bg-slate-950/60' : 'bg-slate-950/30 text-slate-400'}`}>
                {e.text}
              </li>
            ))}
          </ol>
          {pensShown >= pens.length && live.pens && <p className={`mt-2 text-center text-sm font-bold ${live.pens.won ? 'text-emerald-300' : 'text-rose-300'}`}>{live.pens.won ? `Qualifié ${live.pens.me}–${live.pens.opp} !` : `Éliminé ${live.pens.me}–${live.pens.opp}`}</p>}
        </section>
      )}
      <section className="space-y-2 rounded-2xl border border-white/10 bg-slate-900/90 p-3">
        <StatCompare label="Possession %" a={possession} b={100 - possession} myColor={myColor} oppColor={oppColor} />
        <StatCompare label="Tirs" a={st.shots[0]} b={st.shots[1]} myColor={myColor} oppColor={oppColor} />
        <StatCompare label="Tirs cadrés" a={st.onTarget[0]} b={st.onTarget[1]} myColor={myColor} oppColor={oppColor} />
        <StatCompare label="Cartons" a={st.cards[0] + st.reds[0]} b={st.cards[1] + st.reds[1]} myColor={myColor} oppColor={oppColor} />
      </section>
      <section className="rounded-2xl border border-white/10 bg-slate-900/90 p-3">
        <h4 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
          <Users className="h-4 w-4" /> Notes des joueurs
        </h4>
        <ul className="space-y-1">
          {ratings.map(({ p, r }) => {
            const goals = live.events.filter((e) => e.kind === 'goal' && e.side === 'me' && e.playerId === p.id).length;
            const assists = live.events.filter((e) => e.kind === 'goal' && e.side === 'me' && e.assistId === p.id).length;
            const sub = live.subs?.find((s) => s.inId === p.id);
            const off = live.subs?.find((s) => s.outId === p.id);
            return (
              <li key={p.id} className="flex items-center gap-2 text-sm">
                <span className="w-9 shrink-0 text-xs font-bold text-slate-500">{p.position}</span>
                <span className="min-w-0 flex-1 truncate">
                  {p.name}
                  {goals > 0 && <span className="ml-1">{'⚽'.repeat(goals)}</span>}
                  {assists > 0 && <span className="ml-1 text-xs text-sky-300">{assists} PD</span>}
                  {sub && <span className="ml-1 text-xs text-emerald-300">↑{sub.minute}'</span>}
                  {off && <span className="ml-1 text-xs text-rose-300">↓{off.minute}'</span>}
                  {live.sentOff?.includes(p.id) && <span className="ml-1">🟥</span>}
                  {live.injured?.[p.id] && <span className="ml-1">🩹</span>}
                </span>
                <span className={`w-10 rounded-md py-0.5 text-center text-xs font-black tabular-nums ${ratingTone(r)}`}>{r.toFixed(1)}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
