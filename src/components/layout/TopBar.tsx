import { CalendarDays, Cake } from 'lucide-react';
import { useCareerView } from '../../hooks/useCareerView';
import { formatMoneyShort } from '../../engine/finance';
import { clockToDate, formatShortDate, seasonLabel } from '../../engine/time';
import { ClubCrest } from '../ui/ClubCrest';
import { MiniGauge } from '../ui/Gauge';

/** Barre supérieure persistante : âge, date, club, solde, jauges Énergie / Forme / Moral. */
export function TopBar() {
  const { career, club } = useCareerView();
  const { player, clock, finances } = career;
  const date = clockToDate(clock);

  return (
    <header className="pt-safe sticky top-0 z-30 border-b border-slate-700/60 bg-slate-900/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-3 sm:flex-1">
          <ClubCrest club={club} size={34} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold leading-tight">{club.name}</p>
            <p className="flex items-center gap-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Cake className="h-3 w-3" /> {player.age} ans
              </span>
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-3 w-3" /> S{clock.week} · {formatShortDate(date)}
              </span>
              <span className="hidden md:inline">· {seasonLabel(clock.year)}</span>
            </p>
          </div>
          <div className="text-right sm:hidden">
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Solde</p>
            <p className={`text-sm font-bold tabular-nums ${finances.balance < 0 ? 'text-red-400' : 'text-emerald-400'}`}>
              {formatMoneyShort(finances.balance)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="hidden text-right sm:block">
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Solde</p>
            <p className={`text-sm font-bold tabular-nums ${finances.balance < 0 ? 'text-red-400' : 'text-emerald-400'}`}>
              {formatMoneyShort(finances.balance)}
            </p>
          </div>
          <div className="flex flex-1 gap-3 sm:w-64 sm:flex-none">
            <MiniGauge label="Énergie" short="Énergie" value={player.gauges.energy} />
            <MiniGauge label="Forme" short="Forme" value={player.gauges.form} />
            <MiniGauge label="Moral" short="Moral" value={player.gauges.morale} />
          </div>
        </div>
      </div>
    </header>
  );
}
