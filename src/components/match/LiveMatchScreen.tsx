import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, FastForward, Pause, Play, SkipForward, Star, Target, Zap } from 'lucide-react';
import type { KeyMoment, LiveMatch, LogEntry } from '../../engine/matchEngine';
import { fatigueModifier, finalizeMatch, minutesPlayed } from '../../engine/matchEngine';
import { composurePenalty } from '../../engine/conditions';
import { useGameStore } from '../../store/gameStore';
import { haptic, keepAwake } from '../../native/native';
import { playSound } from '../../native/sound';
import { findClub, getClub } from '../../data/clubs';
import { getPitchState, getWeather } from '../../data/conditions';
import { getSetPieceDef } from '../../data/setPieces';
import { getPositionInfo } from '../../engine/progression';
import { ClubCrest } from '../ui/ClubCrest';
import { Button } from '../ui/Button';
import { ActionPill } from '../ui/ActionPill';
import { formatMoney } from '../../engine/finance';
import { TacticalPitch } from './TacticalPitch';
import { Deck } from '../ui/Deck';


const LOG_STYLE: Record<LogEntry['type'], string> = {
  goal_for: 'bg-emerald-500/15 text-emerald-200 font-semibold',
  goal_against: 'bg-rose-500/15 text-rose-200 font-semibold',
  chance_for: 'text-emerald-300/80',
  chance_against: 'text-rose-300/80',
  card: 'text-amber-300',
  info: 'text-slate-300',
  key: 'text-sky-300 font-semibold',
  sub: 'text-violet-300',
  whistle: 'text-slate-100 font-semibold',
};


function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = Number.parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6), 16);
  return Number.isNaN(n) ? [0, 0, 0] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function colorDistance(a: string, b: string): number {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

function TeamBadge({ clubId, flag, short }: { clubId: string | null; flag: string | null; short: string }) {
  const club = clubId ? findClub(clubId) : undefined;
  if (club) return <ClubCrest club={club} size={40} />;
  return (
    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-800 text-lg" aria-label={short}>
      {flag ?? short.slice(0, 3)}
    </span>
  );
}

/** Bandeau des conditions : météo, pelouse, hostilité. */
function ConditionsBar({ match }: { match: LiveMatch }) {
  const career = useGameStore((s) => s.pendingWeek?.career ?? null);
  const w = getWeather(match.conditions.weather);
  const p = getPitchState(match.conditions.pitch);
  const loss = career ? composurePenalty(career, match.conditions.hostility) : 0;
  const chips: Array<{ key: string; text: string; title: string; tone: string }> = [
    { key: 'w', text: `${w.icon} ${w.label} · ${match.conditions.temperature} °C`, title: w.description, tone: w.id === 'clear' || w.id === 'cloudy' ? 'bg-slate-800 text-slate-200' : 'bg-sky-500/15 text-sky-200' },
    { key: 'p', text: `Pelouse : ${p.label}`, title: p.description, tone: p.id === 'perfect' ? 'bg-slate-800 text-slate-200' : 'bg-amber-500/15 text-amber-200' },
    {
      key: 'h',
      text: match.conditions.hostility > 0 ? `📣 ${match.conditions.crowdLabel} (${match.conditions.hostility})` : `🏟️ ${match.conditions.crowdLabel}`,
      title: loss > 0 ? `Sang-froid −${loss} pendant ce match` : 'Aucun impact sur ton sang-froid',
      tone: match.conditions.hostility >= 60 ? 'bg-rose-500/15 text-rose-200' : 'bg-slate-800 text-slate-200',
    },
  ];
  if (w.fatigueMult > 1.1) chips.push({ key: 'f', text: `🥵 Fatigue +${Math.round((w.fatigueMult - 1) * 100)} %`, title: 'La fatigue augmente pendant et après le match', tone: 'bg-orange-500/15 text-orange-200' });
  if (loss > 0) chips.push({ key: 's', text: `🧠 Sang-froid −${loss}`, title: 'Effet de l\'hostilité du public adverse', tone: 'bg-rose-500/10 text-rose-200' });
  return (
    <ul className="mt-3 flex flex-wrap justify-center gap-1.5 text-[11px]" aria-label="Conditions du match">
      {chips.map((c) => (
        <li key={c.key} title={c.title} className={`rounded-full px-2.5 py-1 font-medium ${c.tone}`}>
          {c.text}
        </li>
      ))}
    </ul>
  );
}

/** Légende du terrain tactique. */
function PitchLegend({ match }: { match: LiveMatch }) {
  const scene = match.pending?.scene ?? null;
  const takers = (['penalty', 'freeKick', 'corner'] as const).filter((k) => match.takers[k]);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
      {scene ? (
        <>
          <span>
            Pression : <b className={scene.pressure >= 66 ? 'text-rose-300' : scene.pressure >= 33 ? 'text-amber-300' : 'text-emerald-300'}>{scene.pressure}/100</b>
          </span>
          {scene.heroXg > 0 && (
            <span>
              xG depuis ta position : <b className="text-slate-200">{Math.round(scene.heroXg * 100)} %</b>
            </span>
          )}
          {scene.shotZones.length > 0 && <span>Halo = zones de tir (vert : xG élevé)</span>}
          {scene.passLanes.length > 0 && <span>Pointillés = lignes de passe (% = risque d'interception)</span>}
        </>
      ) : (
        <span>Le bloc avance avec la possession et le momentum. Pastille dorée : toi.</span>
      )}
      {takers.length > 0 && <span className="text-amber-200">🎯 Tireur n°1 : {takers.map((k) => getSetPieceDef(k).short).join(', ')}</span>}
    </div>
  );
}

/** Choix en deux temps d'un coup de pied arrêté : zone puis effet. */
function SetPiecePanel({ moment, onHighlight, onChoose }: { moment: KeyMoment; onHighlight: (id: string | null) => void; onChoose: (id: string) => void }) {
  const picker = moment.picker;
  const [zone, setZone] = useState<string | null>(null);
  const [effect, setEffect] = useState<string | null>(null);
  if (!picker) return null;
  const selected = zone && effect ? moment.options.find((o) => o.id === `${zone}:${effect}`) : undefined;
  const bestForZone = (zoneId: string): number => Math.max(...moment.options.filter((o) => o.id.startsWith(`${zoneId}:`)).map((o) => o.prob));
  const probFor = (effectId: string): number | null => (zone ? (moment.options.find((o) => o.id === `${zone}:${effectId}`)?.prob ?? null) : null);
  return (
    <div className="mt-3 space-y-3">
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">1. Zone visée</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {picker.zones.map((z) => (
            <button
              key={z.id}
              type="button"
              aria-pressed={zone === z.id}
              onClick={() => {
                setZone(z.id);
                onHighlight(z.id);
              }}
              onMouseEnter={() => onHighlight(z.id)}
              onFocus={() => onHighlight(z.id)}
              className={`rounded-xl border p-2.5 text-left text-sm transition-colors ${zone === z.id ? 'border-amber-300 bg-amber-500/15' : 'border-white/10 bg-slate-900 hover:border-amber-300/60'}`}
            >
              <span className="flex justify-between gap-2 font-semibold">
                {z.label}
                <span className="text-xs tabular-nums text-slate-400">jusqu'à {Math.round(bestForZone(z.id) * 100)} %</span>
              </span>
              <span className="mt-0.5 block text-xs text-slate-400">{z.description}</span>
              {z.risk && <span className="mt-0.5 block text-[11px] text-rose-300">⚠ {z.risk}</span>}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">2. Effet</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {picker.effects.map((e) => {
            const prob = probFor(e.id);
            return (
              <button
                key={e.id}
                type="button"
                disabled={!zone}
                aria-pressed={effect === e.id}
                onClick={() => setEffect(e.id)}
                className={`rounded-xl border p-2.5 text-left text-sm transition-colors disabled:opacity-40 ${effect === e.id ? 'border-amber-300 bg-amber-500/15' : 'border-white/10 bg-slate-900 hover:border-amber-300/60'}`}
              >
                <span className="flex justify-between gap-2 font-semibold">
                  {e.label}
                  {prob !== null && <span className="text-xs tabular-nums">{Math.round(prob * 100)} %</span>}
                </span>
                <span className="mt-0.5 block text-xs text-slate-400">{e.description}</span>
              </button>
            );
          })}
        </div>
      </div>
      <Button block disabled={!selected} onClick={() => selected && onChoose(selected.id)}>
        {selected ? `Tirer : ${selected.label} (${Math.round(selected.prob * 100)} %)` : 'Choisis une zone puis un effet'}
      </Button>
    </div>
  );
}

/** Attribut principal testé par une option de moment clé (badge FIN / PAS / DRI…). */
const OPTION_ATTR: Record<string, string> = {
  finesse: 'FIN', power: 'FIN', curl: 'FIN', cut: 'DRI', volley: 'FIN', cutin: 'FIN', shot25: 'FIN', shot: 'FIN',
  pass: 'PAS', layoff: 'PAS', knockdown: 'PAS', cross: 'PAS', laser: 'VIS', keep: 'PAS', switch: 'VIS', clear: 'PAS', short: 'PAS', long: 'PAS', combo: 'PAS',
  dribble: 'DRI', carry: 'DRI', go_down: 'DRI', cutback: 'PAS', shoulder: 'DEF',
  foul: 'DEF', delay: 'DEF', tackle: 'DEF', slide: 'DEF', contain: 'DEF', anticipate: 'DEF',
  header: 'PHY', hold: 'MEN', safe: 'PHY', punch: 'PHY',
  rush: 'GK', stay: 'GK', catch: 'GK', line: 'GK', dive: 'GK', parry: 'GK', left: 'GK', center: 'GK', right: 'GK',
};

function probBadge(p: number): string {
  if (p >= 0.65) return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40';
  if (p >= 0.45) return 'bg-amber-500/15 text-amber-300 border-amber-500/40';
  return 'bg-rose-500/15 text-rose-300 border-rose-500/40';
}

function ratingTone(r: number): string {
  if (r >= 7) return 'bg-emerald-500 text-slate-950';
  if (r >= 6) return 'bg-amber-500 text-slate-950';
  return 'bg-rose-500 text-white';
}

/** Note en direct estimée (même base que la note finale, hors aléa). */
function liveRating(match: LiveMatch): number {
  const won = match.goalsFor > match.goalsAgainst;
  const lost = match.goalsFor < match.goalsAgainst;
  return Math.max(3, Math.min(10, 6.2 + match.ratingDelta + (won ? 0.3 : lost ? -0.3 : 0)));
}

/** Panneau du moment clé : en-tête minute + contexte, description courte, 3–4 choix. */
function KeyMomentPanel({ match, pendingKey, onHighlight, onChoose }: { match: LiveMatch; pendingKey: string | null; onHighlight: (id: string | null) => void; onChoose: (id: string) => void }) {
  const moment = match.pending;
  if (!moment) return null;
  return (
    <div>
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
        <Target className="h-4 w-4" /> <span className="tabular-nums">{match.minute}'</span> • {moment.title} — {moment.zone}
      </p>
      <p className="mt-1 line-clamp-2 text-sm text-slate-300">{moment.context}</p>
      {moment.picker ? (
        <SetPiecePanel key={pendingKey ?? 'sp'} moment={moment} onHighlight={onHighlight} onChoose={onChoose} />
      ) : (
        <div className="mt-3 grid gap-2 lg:grid-cols-2" onMouseLeave={() => onHighlight(null)}>
          {moment.options.map((o) => {
            const attr = OPTION_ATTR[o.id];
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => onChoose(o.id)}
                onMouseEnter={() => onHighlight(o.id)}
                onFocus={() => onHighlight(o.id)}
                className="flex min-h-[50px] flex-col gap-1 rounded-xl border border-white/10 bg-slate-950 p-3 text-left transition-colors hover:border-amber-300/70 active:scale-[0.99]"
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="font-semibold">{o.label}</span>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-bold tabular-nums ${probBadge(o.prob)}`}>{Math.round(o.prob * 100)}%</span>
                </span>
                <span className="flex flex-wrap items-center gap-1.5">
                  {attr && <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-slate-300">{attr}</span>}
                  {o.risk && (
                    <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">{/carton|expuls/i.test(o.risk) ? 'Risque carton' : 'Risque'}</span>
                  )}
                  <span className="min-w-0 flex-1 line-clamp-2 text-xs text-slate-500">{o.risk ?? o.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Écran bilan post-match. */
/** Résumé d'après-match : rejoue en boucle les actions décisives sur le terrain 2D. */
function HighlightsReel({ match, position, myColor, oppColor }: { match: LiveMatch; position: Parameters<typeof TacticalPitch>[0]['position']; myColor: string; oppColor: string }) {
  const list = match.highlights ?? [];
  const [index, setIndex] = useState(0);
  const [cycle, setCycle] = useState(0);
  useEffect(() => {
    if (list.length === 0) return;
    const t = window.setTimeout(() => {
      setIndex((i) => (i + 1) % list.length);
      setCycle((c) => c + 1);
    }, 4200);
    return () => window.clearTimeout(t);
  }, [index, list.length]);
  if (list.length === 0) return null;
  const current = list[index % list.length]!;
  const view: LiveMatch = { ...match, pending: null, replay: { ...current, id: 100_000 + cycle } };
  const label = current.outcome === 'goal_for' ? 'But' : current.outcome === 'goal_against' ? 'But encaissé' : 'Action réussie';
  return (
    <section className="rounded-2xl border border-white/10 bg-slate-900/90 p-3" aria-label="Résumé des actions décisives">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Résumé · actions décisives</h3>
        <span className="text-xs tabular-nums text-slate-500">
          {label} · {(index % list.length) + 1}/{list.length}
        </span>
      </div>
      <div className="max-lg:[&_canvas]:max-h-[40vh] max-lg:[&_svg]:max-h-[40vh] lg:[&_canvas]:max-h-[30vh] lg:[&_svg]:max-h-[30vh]">
        <TacticalPitch match={view} position={position} highlight={null} myColor={myColor} oppColor={oppColor} />
      </div>
      {list.length > 1 && (
        <div className="mt-2 flex justify-center gap-1.5">
          {list.map((h, i) => (
            <button
              key={h.id}
              type="button"
              aria-label={`Revoir l'action ${i + 1}`}
              onClick={() => {
                setIndex(i);
                setCycle((c) => c + 1);
              }}
              className="flex h-11 w-8 items-center justify-center"
            >
              <span className={`h-2 w-2 rounded-full ${i === index % list.length ? (h.outcome === 'goal_against' ? 'bg-rose-400' : 'bg-emerald-400') : 'bg-slate-600'}`} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function PostMatch({ match }: { match: LiveMatch }) {
  const career = useGameStore((s) => s.pendingWeek?.career ?? null);
  const close = useGameStore((s) => s.liveClose);
  const result = useMemo(() => (career ? finalizeMatch(career, match) : null), [career, match]);
  if (!result || !career) return null;
  const s = result.stats;
  const won = result.goalsFor > result.goalsAgainst || result.penalties === 'won';
  const lost = result.goalsFor < result.goalsAgainst || result.penalties === 'lost';
  const group = getPositionInfo(career.player.position).group;
  const cleanSheet = result.goalsAgainst === 0 && result.minutes >= 60 && (group === 'DEF' || group === 'GK');
  const b = career.contract.bonuses;
  const primes = result.goals * b.goal + result.assists * b.assist + (cleanSheet ? b.cleanSheet : 0);
  const impacts = [
    { label: 'Coach', v: Math.round(match.relationDelta.coach) },
    { label: 'Vestiaire', v: Math.round(match.relationDelta.dressingRoom) },
    { label: 'Fans', v: Math.round(match.relationDelta.fans) },
  ].filter((i) => i.v !== 0);
  const setPieces = Object.entries(result.setPieces ?? {}) as Array<[keyof NonNullable<typeof result.setPieces>, { attempts: number; scored: number }]>;
  const rating = result.rating ?? 0;
  return (
    <section className="rounded-2xl border border-white/10 bg-slate-900/90 p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Bilan du match</h3>
        <span className={`rounded-lg px-3 py-1 text-sm font-semibold ${won ? 'bg-emerald-500 text-slate-950' : lost ? 'bg-rose-500 text-white' : 'bg-slate-800'}`}>{won ? 'Victoire' : lost ? 'Défaite' : 'Match nul'}</span>
      </div>
      <div className="mt-4 flex items-center gap-4">
        <div className={`flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-3xl ${result.rating === null ? 'bg-slate-800' : ratingTone(rating)}`}>
          <span className="text-4xl font-black tabular-nums">{result.rating?.toFixed(1) ?? '–'}</span>
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-70">Note</span>
        </div>
        <div className="min-w-0 space-y-1 text-sm">
          {result.motm && (
            <p className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Star className="h-3.5 w-3.5" /> Homme du match
            </p>
          )}
          <p className="tabular-nums text-slate-300">
            {minutesPlayed(match)}' jouées · {result.goals} but{result.goals > 1 ? 's' : ''} · {result.assists} passe{result.assists > 1 ? 's' : ''} D
          </p>
          {result.red && <p className="text-rose-400">🟥 Expulsé : suspension à venir</p>}
          {result.forcedInjury && <p className="text-rose-400">Sorti sur blessure</p>}
          <p className="text-xs text-slate-500">
            {getWeather(match.conditions.weather).icon} {getWeather(match.conditions.weather).label} · pelouse {getPitchState(match.conditions.pitch).label.toLowerCase()}
          </p>
        </div>
      </div>
      {s && (
        <table className="mt-4 w-full text-sm">
          <tbody>
            {[
              ['Tirs (cadrés)', `${s.shotsOnTarget} / ${s.shots}`],
              ['xG', s.xg.toFixed(2)],
              ['Passes réussies', `${s.passesCompleted} / ${s.passes}${s.passes > 0 ? ` (${Math.round((s.passesCompleted / s.passes) * 100)} %)` : ''}`],
              ['Actions défensives', String(s.defensive)],
              ['Arrêts', String(s.saves)],
            ].map(([k, v]) => (
              <tr key={k} className="border-t border-white/5">
                <td className="py-1.5 text-slate-400">{k}</td>
                <td className="py-1.5 text-right font-semibold tabular-nums">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold tabular-nums text-emerald-300">Primes +{formatMoney(primes)}</span>
        {impacts.map((i) => (
          <span key={i.label} className={`inline-flex items-center gap-0.5 rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${i.v > 0 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>
            {i.v > 0 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
            {i.label} {i.v > 0 ? '+' : ''}
            {i.v}
          </span>
        ))}
      </div>
      {setPieces.length > 0 && (
        <p className="mt-2 text-xs text-slate-400">
          🎯 Coups de pied arrêtés : {setPieces.map(([k, t]) => `${getSetPieceDef(k).label} ${t.scored}/${t.attempts}`).join(' · ')}
        </p>
      )}
      <Button block className="mt-4" onClick={close}>
        Retour au vestiaire
      </Button>
    </section>
  );
}

type LiveSpeed = 'x1' | 'x2' | 'x4' | 'key';
const LIVE_SPEED_MS: Record<Exclude<LiveSpeed, 'key'>, number> = { x1: 450, x2: 170, x4: 70 };

/** Écran de match en direct (mode immersif plein écran). */
export function LiveMatchScreen() {
  const match = useGameStore((s) => s.liveMatch);
  const career = useGameStore((s) => s.pendingWeek?.career ?? null);
  const tick = useGameStore((s) => s.liveTick);
  const choose = useGameStore((s) => s.liveChoose);
  const skip = useGameStore((s) => s.liveSkipToPause);
  const requestSub = useGameStore((s) => s.liveRequestSub);
  const autoFinish = useGameStore((s) => s.liveAutoFinish);
  const initial = career?.settings.matchSpeed;
  const [speed, setSpeed] = useState<LiveSpeed>(initial === 'instant' ? 'key' : (initial ?? 'x1'));
  const [paused, setPaused] = useState(false);
  const [highlight, setHighlight] = useState<string | null>(null);
  const logRef = useRef<HTMLOListElement>(null);

  const running = !!match && !match.finished && !match.pending && !paused;
  const pendingKey = match?.pending ? `${match.minute}-${match.pending.type}` : null;

  // Ambiance : écran allumé, coup d'envoi, buts, cartons, coup de sifflet final.
  const prev = useRef<{ gf: number; ga: number; yellow: boolean; red: boolean; finished: boolean; myGoals: number } | null>(null);
  useEffect(() => {
    keepAwake(true);
    playSound('whistle');
    return () => keepAwake(false);
  }, []);
  useEffect(() => {
    if (!match) return;
    const now = { gf: match.goalsFor, ga: match.goalsAgainst, yellow: match.yellow, red: match.red, finished: match.finished, myGoals: match.goals };
    const p = prev.current;
    prev.current = now;
    if (!p) return;
    if (now.gf > p.gf) {
      playSound('goal');
      haptic(now.myGoals > p.myGoals ? 'success' : 'heavy');
    } else if (now.ga > p.ga) {
      playSound('concede');
      haptic('error');
    }
    if ((now.red && !p.red) || (now.yellow && !p.yellow)) {
      playSound('card');
      haptic('warning');
    }
    if (now.finished && !p.finished) {
      playSound('final-whistle');
      haptic(now.gf > now.ga ? 'success' : 'medium');
    }
  }, [match]);
  // Moment clé : petite vibration pour attirer l'attention.
  useEffect(() => {
    if (pendingKey) haptic('medium');
  }, [pendingKey]);

  useEffect(() => {
    if (!running) return;
    if (speed === 'key') {
      skip();
      return;
    }
    const id = window.setInterval(tick, LIVE_SPEED_MS[speed]);
    return () => window.clearInterval(id);
  }, [running, speed, tick, skip]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: 0 });
  }, [match?.log.length]);

  useEffect(() => {
    setHighlight(null);
  }, [pendingKey]);

  if (!match || !career) return null;
  const myClub = match.kind === 'national' ? null : getClub(career.clubId);
  const oppClub = findClub(match.oppClubId);
  const myColor = myClub?.colors.primary ?? '#2563eb';
  const oppPrimary = oppClub?.colors.primary ?? '#dc2626';
  const oppColor = colorDistance(myColor, oppPrimary) < 110 ? (oppClub && colorDistance(myColor, oppClub.colors.secondary) >= 110 ? oppClub.colors.secondary : '#e2e8f0') : oppPrimary;
  const left = match.home;
  const minuteLabel = match.minute > 90 ? `90+${match.minute - 90}'` : `${match.minute}'`;
  const periodLabel = match.finished ? 'Terminé' : match.minute <= 45 ? '1re mi-temps' : match.minute <= 90 ? '2e mi-temps' : 'Temps additionnel';
  const handleChoose = (id: string): void => {
    setHighlight(null);
    choose(id);
  };
  const rating = liveRating(match);
  const cards = (match.yellow ? 1 : 0) + (match.red ? 1 : 0);
  const fatigue = fatigueModifier(match.energy);
  const canAskSub = match.onPitch && !match.finished && !match.pending && match.energy < 50;
  const leftColor = left ? myColor : oppColor;
  const rightColor = left ? oppColor : myColor;
  const leftPossession = left ? match.possession : 100 - match.possession;
  const highlights = match.log.filter((l) => l.type !== 'info');

  const scoreboard = (
    <header className="pt-safe sticky top-0 z-20 border-b border-white/10 bg-slate-950/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-3 pb-2 pt-2 lg:px-6">
        <p className="truncate text-center text-[11px] uppercase tracking-wider text-slate-500">
          {match.competition} · {match.round}
          {match.derby && <span className="ml-1 font-bold text-rose-300">· Derby</span>}
        </p>
        <div className="mt-1 flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {left ? myClub ? <ClubCrest club={myClub} size={34} /> : <TeamBadge clubId={null} flag={null} short={match.myShort} /> : <TeamBadge clubId={match.oppClubId} flag={match.oppFlag} short={match.oppShort} />}
            <span className="truncate text-sm font-semibold">
              <span className="sm:hidden">{left ? match.myShort : match.oppShort}</span>
              <span className="hidden sm:inline">{left ? match.myName : match.oppName}</span>
            </span>
          </div>
          <div className="shrink-0 text-center">
            <p className="text-4xl font-black leading-none tabular-nums">
              {left ? match.goalsFor : match.goalsAgainst}
              <span className="mx-1.5 text-slate-600">–</span>
              {left ? match.goalsAgainst : match.goalsFor}
            </p>
            <p className={`mt-0.5 text-xs font-semibold tabular-nums ${match.finished ? 'text-slate-400' : 'text-emerald-400'}`}>
              {match.finished ? 'Terminé' : minuteLabel}{!match.finished && <span className="font-normal text-slate-500"> · {periodLabel}</span>}
            </p>
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
            <span className="truncate text-right text-sm font-semibold">
              <span className="sm:hidden">{left ? match.oppShort : match.myShort}</span>
              <span className="hidden sm:inline">{left ? match.oppName : match.myName}</span>
            </span>
            {left ? <TeamBadge clubId={match.oppClubId} flag={match.oppFlag} short={match.oppShort} /> : myClub ? <ClubCrest club={myClub} size={34} /> : <TeamBadge clubId={null} flag={null} short={match.myShort} />}
          </div>
        </div>
        {/* Possession bicolore + momentum */}
        <div className="mt-2 flex h-1.5 overflow-hidden rounded-full" title={`Possession ${Math.round(leftPossession)} % – ${Math.round(100 - leftPossession)} %`}>
          <span className="transition-all" style={{ width: `${leftPossession}%`, background: leftColor }} />
          <span className="flex-1 transition-all" style={{ background: rightColor }} />
        </div>
        <div className="mt-1 flex justify-between text-[10px] tabular-nums text-slate-500">
          <span>{Math.round(leftPossession)} %</span>
          <span>Momentum : {match.momentum > 8 ? 'pour toi' : match.momentum < -8 ? "pour l'adversaire" : 'équilibré'}</span>
          <span>{Math.round(100 - leftPossession)} %</span>
        </div>
        {!match.finished && (
          <div className="no-scrollbar -mx-3 mt-2 flex gap-1.5 overflow-x-auto px-3" role="group" aria-label="Vitesse du match">
            {(['x1', 'x2', 'x4'] as const).map((sp) => (
              <ActionPill key={sp} active={speed === sp && !paused} onClick={() => { setSpeed(sp); setPaused(false); }}>
                {sp}
              </ActionPill>
            ))}
            <ActionPill active={speed === 'key' && !paused} tone="sky" icon={<SkipForward className="h-3.5 w-3.5" />} onClick={() => { setSpeed('key'); setPaused(false); }} aria-label="Moments clés uniquement">
              <span className="sm:hidden">Clés</span><span className="hidden sm:inline">Moments clés</span>
            </ActionPill>
            <ActionPill active={paused} tone="amber" icon={paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />} onClick={() => setPaused((p) => !p)} disabled={!!match.pending} aria-label={paused ? 'Reprendre' : 'Pause'}>
              <span className="hidden sm:inline">{paused ? 'Reprendre' : 'Pause'}</span>
            </ActionPill>
            <ActionPill icon={<FastForward className="h-3.5 w-3.5" />} onClick={autoFinish} className="ml-auto" aria-label="Simuler la fin du match">
              <span className="sm:hidden">Fin</span><span className="hidden sm:inline">Simuler la fin</span>
            </ActionPill>
          </div>
        )}
      </div>
    </header>
  );

  const perfBand = (
    <section className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-900/90 p-3" aria-label="Performance en direct">
      <span className={`flex h-11 w-12 shrink-0 items-center justify-center rounded-xl text-lg font-black tabular-nums ${match.onPitch || minutesPlayed(match) > 0 ? ratingTone(rating) : 'bg-slate-800 text-slate-400'}`} title="Note en direct (estimation)">
        {match.onPitch || minutesPlayed(match) > 0 ? rating.toFixed(1) : '–'}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="truncate font-semibold text-slate-200">
            {career.player.lastName} · {career.player.position}
            <span className="ml-1 font-normal text-slate-500">
              {match.onPitch ? 'sur le terrain' : match.participation === 'sub' && match.minute < match.enterMinute ? `banc (entrée ~${match.enterMinute}')` : 'sorti'}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1 tabular-nums text-slate-400">
            <Zap className="h-3 w-3" />
            {Math.round(match.energy)}%
          </span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800" role="meter" aria-label="Énergie" aria-valuenow={Math.round(match.energy)} aria-valuemin={0} aria-valuemax={100}>
          <div className={`h-full rounded-full transition-all ${match.energy < 15 ? 'bg-rose-500' : match.energy < 35 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${match.energy}%` }} />
        </div>
        <p className="mt-1 text-xs tabular-nums text-slate-400">
          {match.goals} But{match.goals > 1 ? 's' : ''} • {match.assists} Passe{match.assists > 1 ? 's' : ''} D • {cards} Carton{cards > 1 ? 's' : ''}
          {match.yellow && ' 🟨'}
          {match.red && ' 🟥'}
        </p>
        {match.onPitch && fatigue < 0 && (
          <p className={`mt-0.5 text-[11px] font-semibold ${fatigue <= -0.1 ? 'text-rose-300' : 'text-amber-300'}`}>Fatigue : {Math.round(fatigue * 100)} % de réussite sur tes actions</p>
        )}
      </div>
      {canAskSub && (
        <button
          type="button"
          onClick={requestSub}
          className="flex min-h-11 shrink-0 flex-col items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/10 px-2.5 text-[11px] font-semibold leading-tight text-amber-200 hover:bg-amber-500/20"
        >
          Demander
          <span>à sortir</span>
        </button>
      )}
    </section>
  );

  const pitch = (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-slate-900/90 p-2" aria-label="Terrain tactique">
      <div className="max-lg:[&_svg]:max-h-[28vh] max-lg:[&_canvas]:max-h-[28vh] lg:[&_svg]:max-h-[44vh] lg:[&_canvas]:max-h-[44vh]">
        <TacticalPitch match={match} position={career.player.position} highlight={highlight} myColor={myColor} oppColor={oppColor} />
      </div>
      <div className="mt-1 hidden px-1 lg:block">
        <PitchLegend match={match} />
        <ConditionsBar match={match} />
      </div>
      {match.instruction && <p className="mx-1 mt-2 rounded-lg bg-violet-500/10 p-2 text-xs text-violet-200">Consigne : « {match.instruction} »</p>}
    </section>
  );

  const statsCard = (
    <section className="rounded-2xl border border-white/10 bg-slate-900/90 p-3">
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Stats du match</h4>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-slate-950/60 p-2">
          <p className="text-[10px] uppercase tracking-wider text-slate-500">Tes tirs</p>
          <p className="text-sm font-semibold tabular-nums">
            {match.stats.shotsOnTarget}/{match.stats.shots}
          </p>
        </div>
        <div className="rounded-lg bg-slate-950/60 p-2">
          <p className="text-[10px] uppercase tracking-wider text-slate-500">Ton xG</p>
          <p className="text-sm font-semibold tabular-nums">{match.stats.xg.toFixed(2)}</p>
        </div>
        <div className="rounded-lg bg-slate-950/60 p-2">
          <p className="text-[10px] uppercase tracking-wider text-slate-500">Possession</p>
          <p className="text-sm font-semibold tabular-nums">{Math.round(match.possession)} %</p>
        </div>
      </div>
    </section>
  );

  const commentary = (
    <section className="flex min-h-0 flex-1 flex-col rounded-2xl border border-white/10 bg-slate-900/90 p-3">
      <h4 className="mb-2 flex shrink-0 items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
        Faits marquants
        <span className="flex items-center gap-2 text-[10px] font-normal normal-case tracking-normal">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: myColor }} /> {match.myShort}</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: oppColor }} /> {match.oppShort}</span>
        </span>
      </h4>
      <ol ref={logRef} className="no-scrollbar min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain text-sm" aria-live="polite">
        {highlights.length === 0 && <li className="px-2 py-1 text-slate-500">Coup d'envoi imminent…</li>}
        {highlights.map((l, i) => {
          const side = l.type.endsWith('_for') ? myColor : l.type.endsWith('_against') ? oppColor : null;
          return (
            <li key={highlights.length - i} className={`flex gap-2 rounded-md border-l-2 px-2 py-1 ${LOG_STYLE[l.type]}`} style={{ borderLeftColor: side ?? 'transparent' }}>
              <span className="w-9 shrink-0 tabular-nums text-slate-500">{l.minute}'</span>
              <span>{l.text}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );

  return (
    <div className="fixed inset-0 z-[60] flex h-[100dvh] flex-col overflow-hidden bg-slate-950" role="dialog" aria-modal="true" aria-label="Match en direct">
      <div className="shrink-0">{scoreboard}</div>
      {/* Mobile : un seul écran (perf → terrain → faits marquants) ; après le match, pages à faire glisser. */}
      <div className="pb-safe flex min-h-0 flex-1 flex-col gap-2 p-2 lg:hidden">
        {match.finished ? (
          <Deck
            id="post-match"
            pages={[
              { id: 'bilan', label: 'Bilan', content: <PostMatch match={match} /> },
              ...((match.highlights?.length ?? 0) > 0
                ? [{ id: 'reel', label: 'Actions décisives', content: <HighlightsReel match={match} position={career.player.position} myColor={myColor} oppColor={oppColor} /> }]
                : []),
              { id: 'log', label: 'Faits marquants', content: <div className="flex h-full min-h-0 flex-col">{commentary}</div> },
            ]}
          />
        ) : (
          <>
            <div className="shrink-0">{perfBand}</div>
            <div className="shrink-0">{pitch}</div>
            {commentary}
          </>
        )}
      </div>
      <div className="mx-auto hidden min-h-0 w-full max-w-7xl flex-1 grid-cols-12 gap-5 p-5 lg:grid">
        <div className="no-scrollbar col-span-7 flex min-h-0 flex-col gap-4 overflow-y-auto">
          {match.finished && (match.highlights?.length ?? 0) > 0 ? (
            <HighlightsReel match={match} position={career.player.position} myColor={myColor} oppColor={oppColor} />
          ) : (
            pitch
          )}
          {match.finished ? null : (
            <section className={`hidden min-h-[13rem] rounded-2xl border p-4 lg:block ${match.pending ? 'border-amber-400/60 bg-amber-500/5' : 'border-white/10 bg-slate-900/90'}`} aria-label="Moment clé">
              {match.pending ? (
                <KeyMomentPanel match={match} pendingKey={pendingKey} onHighlight={setHighlight} onChoose={handleChoose} />
              ) : (
                <div className="flex h-full min-h-[11rem] flex-col items-center justify-center text-center text-sm text-slate-500">
                  <Target className="mb-2 h-6 w-6 text-slate-700" />
                  Le prochain moment clé apparaîtra ici.
                </div>
              )}
            </section>
          )}
        </div>
        <div className="col-span-5 flex min-h-0 flex-col gap-4">
          {match.finished ? (
            <div className="shrink-0">
              <PostMatch match={match} />
            </div>
          ) : (
            <>
              <div className="shrink-0">{perfBand}</div>
              <div className="shrink-0">{statsCard}</div>
            </>
          )}
          {commentary}
        </div>
      </div>

      {/* Mobile : tiroir du moment clé (le score et l'énergie restent visibles au-dessus). */}
      {match.pending && !match.finished && (
        <div className="pb-safe animate-sheet-up fixed inset-x-0 bottom-0 z-30 max-h-[62vh] overflow-y-auto rounded-t-3xl border-t border-amber-400/50 bg-slate-900 p-4 shadow-2xl shadow-black/60 lg:hidden" role="region" aria-label="Moment clé">
          <span className="mx-auto mb-2 block h-1 w-10 rounded-full bg-slate-800" aria-hidden />
          <KeyMomentPanel match={match} pendingKey={pendingKey} onHighlight={setHighlight} onChoose={handleChoose} />
        </div>
      )}
    </div>
  );
}
