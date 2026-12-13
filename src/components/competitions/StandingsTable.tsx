import type { LeagueDef, StandingRow } from '../../store/types';
import { findClub } from '../../data/clubs';
import { ClubCrest } from '../ui/ClubCrest';

const FORM_COLORS: Record<string, string> = { V: 'bg-emerald-500 text-slate-950', N: 'bg-slate-600 text-white', D: 'bg-rose-500 text-white' };

/** Bordure gauche de zone (LdC bleu, Europa orange, montée vert, relégation rouge). */
export function zoneClass(league: LeagueDef, i: number, n: number): string {
  if (league.europeanSpots.ucl > 0 && i < league.europeanSpots.ucl) return 'border-l-sky-500';
  if (league.europeanSpots.uel > 0 && i < league.europeanSpots.ucl + league.europeanSpots.uel) return 'border-l-orange-400';
  if (league.promotesTo && i < league.promotionSpots) return 'border-l-emerald-500';
  if (league.relegatesTo && i >= n - league.relegationSpots) return 'border-l-rose-500';
  return 'border-l-transparent';
}

export function ZoneLegend({ league }: { league: LeagueDef }) {
  return (
    <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
      {league.europeanSpots.ucl > 0 && (
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-[3px] rounded-sm bg-sky-500" /> Ligue des Champions
        </span>
      )}
      {league.europeanSpots.uel > 0 && (
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-[3px] rounded-sm bg-orange-400" /> Ligue Europa
        </span>
      )}
      {league.promotesTo && (
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-[3px] rounded-sm bg-emerald-500" /> Montée
        </span>
      )}
      {league.relegatesTo && (
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-[3px] rounded-sm bg-rose-500" /> Relégation
        </span>
      )}
    </div>
  );
}

/**
 * Classement d'un championnat. Mobile : 5 colonnes essentielles (#, Club, J, Diff, Pts), zéro scroll horizontal.
 * PC : tableau complet avec G/N/P, BP:BC et forme des 5 derniers matchs.
 */
export function StandingsTable({
  rows,
  league,
  zone,
  highlight,
  onSelect,
}: {
  rows: StandingRow[];
  league?: LeagueDef;
  /** Classe de bordure de zone personnalisée (ex. phase de ligue européenne). */
  zone?: (i: number, n: number) => string;
  highlight?: string;
  onSelect?: (clubId: string) => void;
}) {
  const n = rows.length;
  return (
    <table className="w-full table-fixed text-sm">
      <thead>
        <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500">
          <th className="w-9 py-2 pl-2">#</th>
          <th className="py-2">Club</th>
          <th className="w-9 py-2 text-center">J</th>
          <th className="hidden w-9 py-2 text-center lg:table-cell">G</th>
          <th className="hidden w-9 py-2 text-center lg:table-cell">N</th>
          <th className="hidden w-9 py-2 text-center lg:table-cell">P</th>
          <th className="hidden w-16 py-2 text-center lg:table-cell">BP:BC</th>
          <th className="w-11 py-2 text-center">Diff</th>
          <th className="w-10 py-2 text-center">Pts</th>
          <th className="hidden w-32 py-2 pr-3 lg:table-cell">Forme</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const club = findClub(r.clubId);
          if (!club) return null;
          const mine = r.clubId === highlight;
          const diff = r.goalsFor - r.goalsAgainst;
          return (
            <tr
              key={r.clubId}
              onClick={onSelect ? () => onSelect(r.clubId) : undefined}
              className={`border-l-[3px] border-t border-t-white/5 ${zone ? zone(i, n) : league ? zoneClass(league, i, n) : 'border-l-transparent'} ${mine ? 'bg-emerald-500/15' : onSelect ? 'cursor-pointer hover:bg-white/5' : ''}`}
            >
              <td className="py-2.5 pl-2 text-slate-500 tabular-nums">{i + 1}</td>
              <td className="w-full max-w-0 py-2.5">
                <span className="flex min-w-0 items-center gap-2">
                  <ClubCrest club={club} size={20} />
                  <span className={`truncate ${mine ? 'font-semibold text-emerald-200' : ''}`}>
                    {club.name}
                  </span>
                </span>
              </td>
              <td className="py-2.5 text-center tabular-nums text-slate-400">{r.played}</td>
              <td className="hidden py-2.5 text-center tabular-nums lg:table-cell">{r.won}</td>
              <td className="hidden py-2.5 text-center tabular-nums lg:table-cell">{r.drawn}</td>
              <td className="hidden py-2.5 text-center tabular-nums lg:table-cell">{r.lost}</td>
              <td className="hidden py-2.5 text-center tabular-nums text-slate-400 lg:table-cell">
                {r.goalsFor}:{r.goalsAgainst}
              </td>
              <td className={`py-2.5 text-center tabular-nums ${diff > 0 ? 'text-emerald-400' : diff < 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                {diff > 0 ? '+' : ''}
                {diff}
              </td>
              <td className="py-2.5 text-center font-semibold tabular-nums">{r.points}</td>
              <td className="hidden py-2.5 pr-3 lg:table-cell">
                <span className="flex gap-0.5">
                  {r.form.split('').slice(-5).map((c, k) => (
                    <span key={k} className={`flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold ${FORM_COLORS[c] ?? 'bg-slate-800'}`}>
                      {c}
                    </span>
                  ))}
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
