import { useEffect, useMemo, useRef, useState } from 'react';
import { FastForward, Pause, Play, SkipForward, Target, Zap } from 'lucide-react';
import type { Settings } from '../../store/types';
import type { KeyMoment, LiveMatch, LogEntry } from '../../engine/matchEngine';
import { finalizeMatch, minutesPlayed } from '../../engine/matchEngine';
import { composurePenalty } from '../../engine/conditions';
import { useGameStore } from '../../store/gameStore';
import { findClub, getClub } from '../../data/clubs';
import { getPitchState, getWeather } from '../../data/conditions';
import { getSetPieceDef } from '../../data/setPieces';
import { getPositionInfo } from '../../engine/progression';
import { ClubCrest } from '../ui/ClubCrest';
import { Button } from '../ui/Button';
import { TacticalPitch } from './TacticalPitch';

const SPEED_MS: Record<Exclude<Settings['matchSpeed'], 'instant'>, number> = { x1: 450, x2: 170 };

const LOG_STYLE: Record<LogEntry['type'], string> = {
  goal_for: 'bg-emerald-500/15 text-emerald-200 font-semibold',
  goal_against: 'bg-red-500/15 text-red-200 font-semibold',
  chance_for: 'text-emerald-300/80',
  chance_against: 'text-red-300/80',
  card: 'text-amber-300',
  info: 'text-slate-300',
  key: 'text-sky-300 font-semibold',
  sub: 'text-violet-300',
  whistle: 'text-slate-100 font-semibold',
};

function probColor(p: number): string {
  if (p >= 0.65) return 'bg-emerald-500';
  if (p >= 0.45) return 'bg-amber-400';
  return 'bg-red-500';
}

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
    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-700 text-lg" aria-label={short}>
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
      tone: match.conditions.hostility >= 60 ? 'bg-red-500/15 text-red-200' : 'bg-slate-800 text-slate-200',
    },
  ];
  if (w.fatigueMult > 1.1) chips.push({ key: 'f', text: `🥵 Fatigue +${Math.round((w.fatigueMult - 1) * 100)} %`, title: 'La fatigue augmente pendant et après le match', tone: 'bg-orange-500/15 text-orange-200' });
  if (loss > 0) chips.push({ key: 's', text: `🧠 Sang-froid −${loss}`, title: 'Effet de l\'hostilité du public adverse', tone: 'bg-red-500/10 text-red-200' });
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
            Pression : <b className={scene.pressure >= 66 ? 'text-red-300' : scene.pressure >= 33 ? 'text-amber-300' : 'text-emerald-300'}>{scene.pressure}/100</b>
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
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">1. Zone visée</p>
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
              className={`rounded-xl border p-2.5 text-left text-sm transition-colors ${zone === z.id ? 'border-amber-300 bg-amber-500/15' : 'border-slate-600 bg-slate-900 hover:border-amber-300/60'}`}
            >
              <span className="flex justify-between gap-2 font-semibold">
                {z.label}
                <span className="text-xs tabular-nums text-slate-400">jusqu'à {Math.round(bestForZone(z.id) * 100)} %</span>
              </span>
              <span className="mt-0.5 block text-xs text-slate-400">{z.description}</span>
              {z.risk && <span className="mt-0.5 block text-[11px] text-red-300">⚠ {z.risk}</span>}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">2. Effet</p>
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
                className={`rounded-xl border p-2.5 text-left text-sm transition-colors disabled:opacity-40 ${effect === e.id ? 'border-amber-300 bg-amber-500/15' : 'border-slate-600 bg-slate-900 hover:border-amber-300/60'}`}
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

function PostMatch({ match }: { match: LiveMatch }) {
  const career = useGameStore((s) => s.pendingWeek?.career ?? null);
  const close = useGameStore((s) => s.liveClose);
  const result = useMemo(() => (career ? finalizeMatch(career, match) : null), [career, match]);
  if (!result) return null;
  const s = result.stats;
  const won = result.goalsFor > result.goalsAgainst || result.penalties === 'won';
  const lost = result.goalsFor < result.goalsAgainst || result.penalties === 'lost';
  const setPieces = Object.entries(result.setPieces ?? {}) as Array<[keyof NonNullable<typeof result.setPieces>, { attempts: number; scored: number }]>;
  return (
    <div className="space-y-4 rounded-2xl border border-slate-700 bg-slate-800 p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold">Bilan du match</h3>
        <span className={`rounded-lg px-3 py-1 text-sm font-bold ${won ? 'bg-emerald-500 text-slate-950' : lost ? 'bg-red-500 text-white' : 'bg-slate-600'}`}>
          {won ? 'Victoire' : lost ? 'Défaite' : 'Match nul'}
        </span>
      </div>
      <div className="flex items-center gap-4">
        <div className={`flex h-16 w-16 flex-col items-center justify-center rounded-2xl text-2xl font-black ${(result.rating ?? 0) >= 7 ? 'bg-emerald-500 text-slate-950' : (result.rating ?? 0) >= 6 ? 'bg-amber-400 text-slate-950' : 'bg-red-500 text-white'}`}>
          {result.rating?.toFixed(1) ?? '–'}
        </div>
        <div className="text-sm">
          <p>
            {minutesPlayed(match)} minutes jouées · {result.goals} but(s) · {result.assists} passe(s) D
          </p>
          {result.motm && <p className="font-semibold text-amber-300">⭐ Homme du match</p>}
          {result.red && <p className="text-red-400">🟥 Expulsé : suspension à venir</p>}
          {result.forcedInjury && <p className="text-red-400">Sorti sur blessure</p>}
          <p className="text-xs text-slate-400">
            {getWeather(match.conditions.weather).icon} {getWeather(match.conditions.weather).label} · pelouse {getPitchState(match.conditions.pitch).label.toLowerCase()}
          </p>
        </div>
      </div>
      {s && (
        <dl className="grid grid-cols-3 gap-2 text-center text-xs sm:grid-cols-6">
          {[
            ['Tirs', `${s.shotsOnTarget}/${s.shots}`],
            ['xG', s.xg.toFixed(2)],
            ['Passes', `${s.passesCompleted}/${s.passes}`],
            ['Réussite', s.passes > 0 ? `${Math.round((s.passesCompleted / s.passes) * 100)} %` : '–'],
            ['Actions déf.', String(s.defensive)],
            ['Arrêts', String(s.saves)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-slate-900/60 p-2">
              <dt className="text-slate-400">{k}</dt>
              <dd className="mt-0.5 font-bold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {setPieces.length > 0 && (
        <p className="text-xs text-slate-300">
          🎯 Coups de pied arrêtés :{' '}
          {setPieces.map(([k, t]) => `${getSetPieceDef(k).label} ${t.scored}/${t.attempts}`).join(' · ')}
        </p>
      )}
      <Button block onClick={close}>
        Continuer
      </Button>
    </div>
  );
}

/** Écran de match en direct (plein écran). */
export function LiveMatchScreen() {
  const match = useGameStore((s) => s.liveMatch);
  const career = useGameStore((s) => s.pendingWeek?.career ?? null);
  const tick = useGameStore((s) => s.liveTick);
  const choose = useGameStore((s) => s.liveChoose);
  const skip = useGameStore((s) => s.liveSkipToPause);
  const autoFinish = useGameStore((s) => s.liveAutoFinish);
  const [speed, setSpeed] = useState<Settings['matchSpeed']>(career?.settings.matchSpeed ?? 'x1');
  const [paused, setPaused] = useState(false);
  const [highlight, setHighlight] = useState<string | null>(null);
  const logRef = useRef<HTMLOListElement>(null);

  const running = !!match && !match.finished && !match.pending && !paused;
  const pendingKey = match?.pending ? `${match.minute}-${match.pending.type}` : null;

  useEffect(() => {
    if (!running) return;
    if (speed === 'instant') {
      skip();
      return;
    }
    const id = window.setInterval(tick, SPEED_MS[speed]);
    return () => window.clearInterval(id);
  }, [running, speed, tick, skip]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: 0 });
  }, [match?.log.length]);

  useEffect(() => {
    setHighlight(null);
  }, [pendingKey]);

  if (!match || !career) return null;
  const position = getPositionInfo(career.player.position);
  const myClub = match.kind === 'national' ? null : getClub(career.clubId);
  const oppClub = findClub(match.oppClubId);
  const myColor = myClub?.colors.primary ?? '#2563eb';
  const oppPrimary = oppClub?.colors.primary ?? '#dc2626';
  const oppColor = colorDistance(myColor, oppPrimary) < 110 ? (oppClub && colorDistance(myColor, oppClub.colors.secondary) >= 110 ? oppClub.colors.secondary : '#e2e8f0') : oppPrimary;
  const left = match.home;
  const minuteLabel = match.minute > 90 ? `90+${match.minute - 90}'` : `${match.minute}'`;
  const momentumPct = 50 + match.momentum;
  const handleChoose = (id: string): void => {
    setHighlight(null);
    choose(id);
  };

  return (
    <div className="pt-safe pb-safe fixed inset-0 z-[60] overflow-y-auto bg-slate-950 scrollbar-thin" role="dialog" aria-modal="true" aria-label="Match en direct">
      <div className="mx-auto max-w-7xl space-y-3 p-3 sm:p-5">
        {/* Tableau d'affichage */}
        <header className="rounded-2xl border border-slate-800 bg-slate-900 p-3">
          <p className="text-center text-[11px] uppercase tracking-wide text-slate-400">
            {match.competition} · {match.round}
            {match.derby && <span className="ml-1 font-bold text-red-300">· DERBY</span>}
          </p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {left ? myClub ? <ClubCrest club={myClub} size={40} /> : <TeamBadge clubId={null} flag={null} short={match.myShort} /> : <TeamBadge clubId={match.oppClubId} flag={match.oppFlag} short={match.oppShort} />}
              <span className="truncate text-sm font-semibold sm:text-base">{left ? match.myName : match.oppName}</span>
            </div>
            <div className="text-center">
              <p className="text-3xl font-black tabular-nums sm:text-4xl">
                {left ? match.goalsFor : match.goalsAgainst} – {left ? match.goalsAgainst : match.goalsFor}
              </p>
              <p className={`text-sm font-bold tabular-nums ${match.finished ? 'text-slate-400' : 'text-emerald-400'}`}>{match.finished ? 'Terminé' : minuteLabel}</p>
            </div>
            <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
              <span className="truncate text-right text-sm font-semibold sm:text-base">{left ? match.oppName : match.myName}</span>
              {left ? <TeamBadge clubId={match.oppClubId} flag={match.oppFlag} short={match.oppShort} /> : myClub ? <ClubCrest club={myClub} size={40} /> : <TeamBadge clubId={null} flag={null} short={match.myShort} />}
            </div>
          </div>
          <ConditionsBar match={match} />
          <div className="mt-3 grid gap-2 text-[11px] text-slate-400 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex justify-between">
                <span>Possession {match.myShort}</span>
                <span className="tabular-nums">{Math.round(match.possession)} %</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-red-500/50">
                <div className="h-full bg-emerald-500 transition-all" style={{ width: `${match.possession}%` }} />
              </div>
            </div>
            <div>
              <div className="mb-1 flex justify-between">
                <span>Momentum</span>
                <span>{match.momentum > 8 ? 'Pour toi' : match.momentum < -8 ? 'Pour l\'adversaire' : 'Équilibré'}</span>
              </div>
              <div className="relative h-1.5 overflow-hidden rounded-full bg-slate-700">
                <div className="absolute inset-y-0 left-1/2 w-px bg-slate-400" />
                <div
                  className={`absolute inset-y-0 transition-all ${match.momentum >= 0 ? 'bg-emerald-500' : 'bg-red-500'}`}
                  style={match.momentum >= 0 ? { left: '50%', width: `${momentumPct - 50}%` } : { left: `${momentumPct}%`, width: `${50 - momentumPct}%` }}
                />
              </div>
            </div>
          </div>
        </header>

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-start">
        {/* Terrain tactique 2D */}
        <section className="min-w-0 space-y-2 lg:sticky lg:top-3 rounded-2xl border border-slate-800 bg-slate-900 p-2 sm:p-3" aria-label="Terrain tactique">
          <TacticalPitch match={match} position={career.player.position} highlight={highlight} myColor={myColor} oppColor={oppColor} />
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <PitchLegend match={match} />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-xs">
            <span className="font-semibold text-slate-200">
              {career.player.firstName} {career.player.lastName} · {position.code}
            </span>
            <span className="text-slate-400">{match.onPitch ? 'Sur le terrain' : match.participation === 'sub' && match.minute < match.enterMinute ? `Sur le banc (entrée vers ${match.enterMinute}')` : 'Sorti'}</span>
            <span className="flex min-w-36 flex-1 items-center gap-2 text-slate-400">
              <Zap className="h-3 w-3" aria-hidden />
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-700" role="meter" aria-label="Énergie" aria-valuenow={Math.round(match.energy)} aria-valuemin={0} aria-valuemax={100}>
                <span className={`block h-full ${match.energy < 35 ? 'bg-red-500' : match.energy < 60 ? 'bg-amber-400' : 'bg-emerald-500'}`} style={{ width: `${match.energy}%` }} />
              </span>
              <span className="tabular-nums">{Math.round(match.energy)} %</span>
            </span>
            <span className="text-slate-300">
              ⚽ {match.goals} · 🅰️ {match.assists}
              {match.yellow && ' · 🟨'}
              {match.red && ' · 🟥'}
            </span>
          </div>
          {match.instruction && <p className="mx-1 rounded-lg bg-violet-500/10 p-2 text-xs text-violet-200">Consigne : « {match.instruction} »</p>}
        </section>

        <div className="min-w-0 space-y-3">
        {/* Moment clé */}
        {match.pending && (
          <section className="rounded-2xl border-2 border-amber-400/70 bg-amber-500/10 p-4 shadow-lg shadow-amber-500/10">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-300">
              <Target className="h-4 w-4" /> Moment clé · {match.minute}' · {match.pending.zone}
            </p>
            <h3 className="mt-1 text-xl font-bold">{match.pending.title}</h3>
            <p className="mt-1 text-sm text-slate-300">{match.pending.context}</p>
            {match.pending.picker ? (
              <SetPiecePanel key={pendingKey ?? 'sp'} moment={match.pending} onHighlight={setHighlight} onChoose={handleChoose} />
            ) : (
              <div className="mt-3 grid gap-2 sm:grid-cols-2" onMouseLeave={() => setHighlight(null)}>
                {match.pending.options.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => handleChoose(o.id)}
                    onMouseEnter={() => setHighlight(o.id)}
                    onFocus={() => setHighlight(o.id)}
                    className="flex min-h-16 flex-col rounded-xl border border-slate-600 bg-slate-900 p-3 text-left transition-colors hover:border-amber-300 active:scale-[0.99]"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{o.label}</span>
                      <span className="text-sm font-bold tabular-nums">{Math.round(o.prob * 100)} %</span>
                    </span>
                    <span className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-700">
                      <span className={`block h-full ${probColor(o.prob)}`} style={{ width: `${o.prob * 100}%` }} />
                    </span>
                    <span className="mt-1.5 text-xs text-slate-400">{o.description}</span>
                    {o.risk && <span className="mt-0.5 text-[11px] text-red-300">⚠ {o.risk}</span>}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {match.finished && <PostMatch match={match} />}

        {!match.finished && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl bg-slate-800 p-1" role="group" aria-label="Vitesse">
              {(['x1', 'x2', 'instant'] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setSpeed(sp)}
                  className={`min-h-10 rounded-lg px-3 text-xs font-semibold ${speed === sp ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'}`}
                >
                  {sp === 'instant' ? 'Instantané' : sp}
                </button>
              ))}
            </div>
            <Button variant="secondary" icon={paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />} onClick={() => setPaused((p) => !p)} disabled={!!match.pending}>
              {paused ? 'Reprendre' : 'Pause'}
            </Button>
            <Button variant="secondary" icon={<SkipForward className="h-4 w-4" />} onClick={skip} disabled={!!match.pending}>
              Prochain temps fort
            </Button>
            <Button variant="ghost" icon={<FastForward className="h-4 w-4" />} onClick={autoFinish}>
              Simuler la fin
            </Button>
          </div>
        )}

        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-3">
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Commentaire en direct</h4>
          <ol ref={logRef} className="max-h-72 space-y-1 overflow-y-auto pr-1 text-sm scrollbar-thin" aria-live="polite">
            {match.log.map((l, i) => (
              <li key={match.log.length - i} className={`flex gap-2 rounded-md px-2 py-1 ${LOG_STYLE[l.type]}`}>
                <span className="w-9 shrink-0 tabular-nums text-slate-500">{l.minute}'</span>
                <span>{l.text}</span>
              </li>
            ))}
          </ol>
        </section>
        </div>
        </div>
      </div>
    </div>
  );
}
