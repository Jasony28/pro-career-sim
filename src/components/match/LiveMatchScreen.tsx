import { useEffect, useMemo, useRef, useState } from 'react';
import { FastForward, Pause, Play, SkipForward, Target, Zap } from 'lucide-react';
import type { Settings } from '../../store/types';
import type { LiveMatch, LogEntry } from '../../engine/matchEngine';
import { finalizeMatch, minutesPlayed } from '../../engine/matchEngine';
import { useGameStore } from '../../store/gameStore';
import { findClub, getClub } from '../../data/clubs';
import { getPositionInfo } from '../../engine/progression';
import { ClubCrest } from '../ui/ClubCrest';
import { Button } from '../ui/Button';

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

function TeamBadge({ clubId, flag, short }: { clubId: string | null; flag: string | null; short: string }) {
  const club = clubId ? findClub(clubId) : undefined;
  if (club) return <ClubCrest club={club} size={40} />;
  return (
    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-700 text-lg" aria-label={short}>
      {flag ?? short.slice(0, 3)}
    </span>
  );
}

/** Mini-terrain : position du joueur, zone du moment clé et momentum. */
function MiniPitch({ match, position }: { match: LiveMatch; position: ReturnType<typeof getPositionInfo> }) {
  const zoneY = match.pending
    ? ['Surface adverse', 'Entrée de surface (25 m)'].includes(match.pending.zone)
      ? 14
      : ['Ta surface', 'Ta cage', 'Relance, propre camp'].includes(match.pending.zone)
        ? 86
        : 45
    : null;
  return (
    <svg viewBox="0 0 100 140" className="h-44 w-auto rounded-lg sm:h-56" aria-label="Terrain">
      <rect x="0" y="0" width="100" height="140" fill="#14532d" />
      {Array.from({ length: 7 }).map((_, i) => (
        <rect key={i} x="0" y={i * 20} width="100" height="10" fill="#166534" />
      ))}
      <g stroke="#bbf7d0" strokeOpacity="0.6" strokeWidth="0.8" fill="none">
        <rect x="3" y="3" width="94" height="134" />
        <line x1="3" y1="70" x2="97" y2="70" />
        <circle cx="50" cy="70" r="11" />
        <rect x="24" y="3" width="52" height="20" />
        <rect x="24" y="117" width="52" height="20" />
      </g>
      {zoneY !== null && <ellipse cx="50" cy={zoneY + 4} rx="32" ry="12" fill="#facc15" fillOpacity="0.25" className="animate-pulse" />}
      {match.onPitch && (
        <g>
          <circle cx={position.pitch.x} cy={10 + position.pitch.y * 1.25} r="4.5" fill="#22c55e" stroke="#f8fafc" strokeWidth="1.2" />
          <text x={position.pitch.x} y={10 + position.pitch.y * 1.25 + 1.5} textAnchor="middle" fontSize="4.5" fontWeight="700" fill="#0f172a">
            {position.code}
          </text>
        </g>
      )}
    </svg>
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
  const logRef = useRef<HTMLOListElement>(null);

  const running = !!match && !match.finished && !match.pending && !paused;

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

  if (!match || !career) return null;
  const position = getPositionInfo(career.player.position);
  const myClub = match.kind === 'national' ? null : getClub(career.clubId);
  const left = match.home;
  const minuteLabel = match.minute > 90 ? `90+${match.minute - 90}'` : `${match.minute}'`;
  const momentumPct = 50 + match.momentum;

  return (
    <div className="pt-safe pb-safe fixed inset-0 z-[60] overflow-y-auto bg-slate-950 scrollbar-thin" role="dialog" aria-modal="true" aria-label="Match en direct">
      <div className="mx-auto max-w-4xl space-y-3 p-3 sm:p-5">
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

        <div className="grid gap-3 md:grid-cols-[auto_1fr]">
          {/* Terrain & joueur */}
          <section className="flex gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-3 md:flex-col">
            <MiniPitch match={match} position={position} />
            <div className="min-w-0 flex-1 space-y-2 text-xs">
              <p className="font-semibold text-slate-200">
                {career.player.firstName} {career.player.lastName} · {position.code}
              </p>
              <p className="text-slate-400">{match.onPitch ? 'Sur le terrain' : match.participation === 'sub' && match.minute < match.enterMinute ? `Sur le banc (entrée vers ${match.enterMinute}')` : 'Sorti'}</p>
              <div>
                <div className="mb-1 flex items-center justify-between text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Zap className="h-3 w-3" /> Énergie
                  </span>
                  <span className="tabular-nums">{Math.round(match.energy)} %</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-700">
                  <div className={`h-full ${match.energy < 35 ? 'bg-red-500' : match.energy < 60 ? 'bg-amber-400' : 'bg-emerald-500'}`} style={{ width: `${match.energy}%` }} />
                </div>
              </div>
              <p className="text-slate-300">
                ⚽ {match.goals} · 🅰️ {match.assists}
                {match.yellow && ' · 🟨'}
                {match.red && ' · 🟥'}
              </p>
              {match.instruction && <p className="rounded-lg bg-violet-500/10 p-2 text-violet-200">Consigne : « {match.instruction} »</p>}
            </div>
          </section>

          {/* Moment clé / commentaire */}
          <section className="space-y-3">
            {match.pending && (
              <div className="rounded-2xl border-2 border-amber-400/70 bg-amber-500/10 p-4 shadow-lg shadow-amber-500/10">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-300">
                  <Target className="h-4 w-4" /> Moment clé · {match.minute}' · {match.pending.zone}
                </p>
                <h3 className="mt-1 text-xl font-bold">{match.pending.title}</h3>
                <p className="mt-1 text-sm text-slate-300">{match.pending.context}</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {match.pending.options.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => choose(o.id)}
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
              </div>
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

            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-3">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Commentaire en direct</h4>
              <ol ref={logRef} className="max-h-72 space-y-1 overflow-y-auto pr-1 text-sm scrollbar-thin" aria-live="polite">
                {match.log.map((l, i) => (
                  <li key={match.log.length - i} className={`flex gap-2 rounded-md px-2 py-1 ${LOG_STYLE[l.type]}`}>
                    <span className="w-9 shrink-0 tabular-nums text-slate-500">{l.minute}'</span>
                    <span>{l.text}</span>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
