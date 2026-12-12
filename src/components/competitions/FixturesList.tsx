import type { Fixture } from '../../store/types';
import { findClub } from '../../data/clubs';
import { OpponentMark } from '../ui/OpponentMark';
import { opponentInfo } from '../../engine/teams';
import { matchConditions } from '../../engine/conditions';
import { getWeather } from '../../data/conditions';
import { useGameStore } from '../../store/gameStore';

/** Prévisions météo affichées pour les matchs des deux prochaines semaines. */
const FORECAST_WEEKS = 2;

/** Liste des rencontres du club (résultats et matchs à venir). */
export function FixturesList({ fixtures, currentWeek, clubId }: { fixtures: Fixture[]; currentWeek: number; clubId: string }) {
  const me = findClub(clubId);
  const career = useGameStore((s) => s.career);
  return (
    <ul className="divide-y divide-slate-700/40">
      {fixtures.map((f) => {
        const opp = opponentInfo(f);
        if (!me) return null;
        const r = f.result;
        const won = r ? r.goalsFor > r.goalsAgainst || r.penalties === 'won' : false;
        const lost = r ? r.goalsFor < r.goalsAgainst || r.penalties === 'lost' : false;
        const isCurrent = f.week === currentWeek && !r;
        const weatherId = r ? r.weather : career && f.week - currentWeek <= FORECAST_WEEKS && f.week >= currentWeek ? matchConditions(career, f).weather : undefined;
        const weather = weatherId ? getWeather(weatherId) : null;
        return (
          <li key={f.id} className={`flex items-center gap-3 py-2 ${isCurrent ? 'rounded-lg bg-emerald-500/10 px-2' : ''}`}>
            <span className="w-10 shrink-0 text-xs text-slate-500">S{f.week}</span>
            <span className="w-5 shrink-0 text-center text-sm" title={weather ? `${weather.label}${r ? '' : ' (prévision)'}` : undefined} aria-label={weather ? weather.label : undefined}>
              {weather?.icon ?? ''}
            </span>
            <OpponentMark fixture={f} size={24} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm">
                <span className="text-slate-500">{f.home ? 'vs' : '@'}</span> {opp.name}
                {f.derby && <span className="ml-1 text-[10px] font-bold text-red-300">DERBY</span>}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {f.competition} · {f.round}
              </p>
            </div>
            {r ? (
              <div className="text-right">
                <span className={`rounded px-2 py-0.5 text-xs font-bold tabular-nums ${won ? 'bg-emerald-500 text-slate-950' : lost ? 'bg-red-500 text-white' : 'bg-slate-600'}`}>
                  {r.goalsFor}–{r.goalsAgainst}
                  {r.penalties ? ' tab' : ''}
                </span>
                <p className="mt-0.5 text-[11px] text-slate-400">{r.played && r.rating !== null ? `Note ${r.rating.toFixed(1)}${r.goals ? ` · ${r.goals}⚽` : ''}` : '—'}</p>
              </div>
            ) : (
              <span className="text-xs text-slate-500">{isCurrent ? 'Cette semaine' : 'À venir'}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
