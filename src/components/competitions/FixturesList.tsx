import type { Fixture } from '../../store/types';
import { findClub } from '../../data/clubs';
import { OpponentMark } from '../ui/OpponentMark';
import { opponentInfo } from '../../engine/teams';

/** Liste des rencontres du club (résultats et matchs à venir). */
export function FixturesList({ fixtures, currentWeek, clubId }: { fixtures: Fixture[]; currentWeek: number; clubId: string }) {
  const me = findClub(clubId);
  return (
    <ul className="divide-y divide-slate-700/40">
      {fixtures.map((f) => {
        const opp = opponentInfo(f);
        if (!me) return null;
        const r = f.result;
        const won = r ? r.goalsFor > r.goalsAgainst || r.penalties === 'won' : false;
        const lost = r ? r.goalsFor < r.goalsAgainst || r.penalties === 'lost' : false;
        const isCurrent = f.week === currentWeek && !r;
        return (
          <li key={f.id} className={`flex items-center gap-3 py-2 ${isCurrent ? 'rounded-lg bg-emerald-500/10 px-2' : ''}`}>
            <span className="w-10 shrink-0 text-xs text-slate-500">S{f.week}</span>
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
