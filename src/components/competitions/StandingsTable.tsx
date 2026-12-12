import type { StandingRow } from '../../store/types';
import type { LeagueDef } from '../../store/types';
import { findClub } from '../../data/clubs';
import { ClubCrest } from '../ui/ClubCrest';

const FORM_COLORS: Record<string, string> = { V: 'bg-emerald-500', N: 'bg-slate-500', D: 'bg-red-500' };

/** Classement d'un championnat avec zones (Europe, montée, relégation). */
export function StandingsTable({ rows, league, highlight }: { rows: StandingRow[]; league: LeagueDef; highlight?: string }) {
  const n = rows.length;
  const zone = (i: number): string => {
    if (league.europeanSpots.ucl > 0 && i < league.europeanSpots.ucl) return 'border-l-blue-500';
    if (league.europeanSpots.uel > 0 && i < league.europeanSpots.ucl + league.europeanSpots.uel) return 'border-l-orange-400';
    if (league.promotesTo && i < league.promotionSpots) return 'border-l-emerald-500';
    if (league.relegatesTo && i >= n - league.relegationSpots) return 'border-l-red-500';
    return 'border-l-transparent';
  };
  return (
    <div className="scrollbar-thin -mx-4 overflow-x-auto">
      <table className="w-full min-w-[480px] text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase text-slate-500">
            <th className="px-4 py-2">#</th>
            <th className="py-2">Club</th>
            <th className="py-2 text-center">J</th>
            <th className="py-2 text-center">G</th>
            <th className="py-2 text-center">N</th>
            <th className="py-2 text-center">P</th>
            <th className="py-2 text-center">Diff</th>
            <th className="py-2 text-center">Pts</th>
            <th className="py-2 pr-4">Forme</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const club = findClub(r.clubId);
            if (!club) return null;
            const mine = r.clubId === highlight;
            return (
              <tr key={r.clubId} className={`border-l-4 border-t border-t-slate-700/40 ${zone(i)} ${mine ? 'bg-emerald-500/10' : ''}`}>
                <td className="px-4 py-1.5 text-slate-500">{i + 1}</td>
                <td className="py-1.5">
                  <span className="flex items-center gap-2">
                    <ClubCrest club={club} size={20} />
                    <span className={`truncate ${mine ? 'font-bold text-emerald-200' : ''}`}>{club.name}</span>
                  </span>
                </td>
                <td className="py-1.5 text-center tabular-nums">{r.played}</td>
                <td className="py-1.5 text-center tabular-nums">{r.won}</td>
                <td className="py-1.5 text-center tabular-nums">{r.drawn}</td>
                <td className="py-1.5 text-center tabular-nums">{r.lost}</td>
                <td className="py-1.5 text-center tabular-nums">{r.goalsFor - r.goalsAgainst > 0 ? '+' : ''}{r.goalsFor - r.goalsAgainst}</td>
                <td className="py-1.5 text-center font-bold tabular-nums">{r.points}</td>
                <td className="py-1.5 pr-4">
                  <span className="flex gap-0.5">
                    {r.form.split('').map((c, k) => (
                      <span key={k} className={`h-2.5 w-2.5 rounded-sm ${FORM_COLORS[c] ?? 'bg-slate-700'}`} title={c} />
                    ))}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
