import { CloudSun, Crosshair } from 'lucide-react';
import { useCareerView } from '../../hooks/useCareerView';
import { useGameStore } from '../../store/gameStore';
import { SET_PIECE_KINDS, getSetPieceDef } from '../../data/setPieces';
import { getPitchState, getWeather } from '../../data/conditions';
import { composurePenalty, matchConditions } from '../../engine/conditions';
import { previewSetPieceAttempt } from '../../engine/setPieces';
import { opponentInfo } from '../../engine/teams';
import { Card, Badge } from '../ui/Card';
import { Button } from '../ui/Button';

/** Hiérarchie des tireurs : penaltys, coups francs directs, corners. */
export function SetPiecesCard() {
  const { career } = useCareerView();
  const claim = useGameStore((s) => s.claimSetPiece);
  const sp = career.setPieces;
  const busy = useGameStore((s) => !!s.pendingWeek || !!s.liveMatch);

  return (
    <Card title="Tireurs n°1" icon={<Crosshair className="h-4 w-4" />} action={<Badge>Relation avec {sp.starName.split(' ').slice(-1)[0]} : {Math.round(sp.starRelation)}</Badge>}>
      <p className="mb-3 text-xs text-slate-400">
        Négocie avec le coach ou défie <b className="text-slate-200">{sp.starName}</b>, la star du vestiaire, pour tirer les coups de pied arrêtés : en match, tu choisiras la zone et l'effet sur le terrain 2D.
      </p>
      <ul className="space-y-3">
        {SET_PIECE_KINDS.map((kind) => {
          const def = getSetPieceDef(kind);
          const mine = sp.roles[kind];
          const stats = sp.stats[kind];
          const preview = previewSetPieceAttempt(career, kind);
          return (
            <li key={kind} className="rounded-xl border border-slate-700/60 bg-slate-900/50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{def.label}</span>
                <span className={`text-xs font-semibold ${mine ? 'text-amber-300' : 'text-slate-400'}`}>{mine ? '🎯 Toi' : sp.starName}</span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                En carrière : {stats.scored}/{stats.attempts} {kind === 'corner' ? 'passe(s) décisive(s)' : 'but(s)'}
              </p>
              {!mine && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button variant="secondary" className="min-h-9 px-3 text-xs" disabled={!preview.canAct || busy} onClick={() => claim(kind, 'negotiate')}>
                    Négocier avec le coach ({Math.round(preview.negotiateChance * 100)} %)
                  </Button>
                  <Button variant="ghost" className="min-h-9 px-3 text-xs" disabled={!preview.canAct || busy} onClick={() => claim(kind, 'challenge')}>
                    Défier la star ({Math.round(preview.challengeChance * 100)} %)
                  </Button>
                </div>
              )}
              {!mine && preview.reason && <p className="mt-1.5 text-[11px] text-slate-500">{preview.reason}</p>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Conditions annoncées pour le prochain match (météo, pelouse, ambiance). */
export function NextMatchConditionsCard() {
  const { career } = useCareerView();
  const next = career.season.fixtures
    .filter((f) => !f.result && f.week >= career.clock.week)
    .sort((a, b) => a.week - b.week || a.slot - b.slot)[0];
  if (!next) {
    return (
      <Card title="Prochain match" icon={<CloudSun className="h-4 w-4" />}>
        <p className="text-sm text-slate-400">Aucun match programmé.</p>
      </Card>
    );
  }
  const c = matchConditions(career, next);
  const w = getWeather(c.weather);
  const p = getPitchState(c.pitch);
  const opp = opponentInfo(next);
  const loss = composurePenalty(career, c.hostility);
  return (
    <Card title="Prochain match" icon={<CloudSun className="h-4 w-4" />}>
      <p className="font-semibold">
        {next.home ? 'vs' : '@'} {opp.name}
        <span className="ml-2 text-xs font-normal text-slate-400">
          Semaine {next.week} · {next.competition}
        </span>
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-slate-900/60 p-2">
          <dt className="text-slate-400">Météo annoncée</dt>
          <dd className="mt-0.5 font-semibold">
            {w.icon} {w.label}, {c.temperature} °C
          </dd>
        </div>
        <div className="rounded-lg bg-slate-900/60 p-2">
          <dt className="text-slate-400">Pelouse</dt>
          <dd className="mt-0.5 font-semibold">{p.label}</dd>
        </div>
        <div className="rounded-lg bg-slate-900/60 p-2">
          <dt className="text-slate-400">Ambiance</dt>
          <dd className="mt-0.5 font-semibold">{c.crowdLabel}</dd>
        </div>
        <div className="rounded-lg bg-slate-900/60 p-2">
          <dt className="text-slate-400">Sang-froid</dt>
          <dd className={`mt-0.5 font-semibold ${loss > 0 ? 'text-red-300' : 'text-emerald-300'}`}>{loss > 0 ? `−${loss} (hostilité ${c.hostility})` : 'Aucun impact'}</dd>
        </div>
      </dl>
      <p className="mt-2 text-xs text-slate-400">{w.description}</p>
    </Card>
  );
}
