import type { ReactNode } from 'react';
import { GraduationCap, Shield } from 'lucide-react';
import type { AfterCareerState, Career, MgmtLeague, MgmtPlayer } from '../../store/types';
import { getClub } from '../../data/clubs';
import { DIPLOMAS } from '../../data/afterCareer';
import { sortedTable } from '../../engine/management';
import { Card } from '../ui/Card';
import { ClubCrest } from '../ui/ClubCrest';

// Éléments communs aux modes de l'après-carrière.

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: Array<{ id: T; label: string }> }) {
  return (
    <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-slate-900/90 p-1 scrollbar-thin">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          role="tab"
          aria-selected={value === it.id}
          onClick={() => onChange(it.id)}
          className={`min-h-11 shrink-0 rounded-lg px-3 text-sm font-semibold transition-colors ${value === it.id ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:bg-slate-700'}`}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function LeagueTable({ league, clubId }: { league: MgmtLeague; clubId: string }) {
  const rows = sortedTable(league);
  const n = rows.length;
  return (
    <div className="overflow-x-auto scrollbar-thin">
      <table className="w-full min-w-[420px] text-sm">
        <thead>
          <tr className="text-xs text-slate-500">
            <th className="py-1 text-left">#</th>
            <th className="py-1 text-left">Club</th>
            <th className="py-1 text-right">J</th>
            <th className="py-1 text-right">G-N-P</th>
            <th className="py-1 text-right">Diff.</th>
            <th className="py-1 text-right">Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.clubId} className={`border-t border-white/10 ${r.clubId === clubId ? 'bg-indigo-500/15 font-semibold' : ''}`}>
              <td className={`py-1.5 ${i < 2 && !league.youth && league.tier > 1 ? 'text-emerald-300' : i >= n - 3 && !league.youth ? 'text-rose-300' : 'text-slate-400'}`}>{i + 1}</td>
              <td className="py-1.5">{getClub(r.clubId).name}</td>
              <td className="py-1.5 text-right">{r.played}</td>
              <td className="py-1.5 text-right text-slate-400">
                {r.won}-{r.drawn}-{r.lost}
              </td>
              <td className="py-1.5 text-right">{r.gf - r.ga > 0 ? `+${r.gf - r.ga}` : r.gf - r.ga}</td>
              <td className="py-1.5 text-right font-bold">{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function nextFixture(ac: AfterCareerState): { opponentId: string; home: boolean; round: number } | null {
  const league = ac.league;
  const club = ac.club;
  if (!league || !club) return null;
  const round = ac.week - 2;
  const f = league.fixtures.find((x) => x.round === round && (x.home === club.clubId || x.away === club.clubId));
  if (!f) return null;
  return { opponentId: f.home === club.clubId ? f.away : f.home, home: f.home === club.clubId, round };
}

export function MatchCard({ ac }: { ac: AfterCareerState }) {
  const next = nextFixture(ac);
  const club = ac.club;
  const cupThisWeek = ac.cups.filter((c) => c.alive && c.weeks[c.round] === ac.week);
  return (
    <Card title="Matchs" icon={<Shield className="h-4 w-4" />}>
      {next && club ? (
        <div className="flex items-center gap-3 rounded-xl bg-slate-950/60 p-3">
          <ClubCrest club={getClub(club.clubId)} size={36} />
          <div className="min-w-0 flex-1 text-center">
            <p className="text-xs text-slate-400">Journée {next.round} · {next.home ? 'à domicile' : 'à l\'extérieur'}</p>
            <p className="truncate font-semibold">{getClub(next.opponentId).name}</p>
            <p className="text-xs text-slate-500">Force adverse {ac.league?.strengths[next.opponentId] ?? '—'}</p>
          </div>
          <ClubCrest club={getClub(next.opponentId)} size={36} />
        </div>
      ) : (
        <p className="text-sm text-slate-400">{ac.week <= 2 ? 'Préparation estivale : le championnat débute bientôt.' : 'Pas de match de championnat cette semaine.'}</p>
      )}
      {cupThisWeek.map((c) => (
        <p key={c.name} className="mt-2 rounded-lg bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
          Cette semaine : {c.name}
        </p>
      ))}
      {ac.lastMatch && (
        <div className="mt-3 text-sm">
          <p className="text-xs uppercase text-slate-500">Dernier match</p>
          <p>
            {ac.lastMatch.home ? 'vs' : '@'} {ac.lastMatch.opponent} : <b>{ac.lastMatch.score}</b>
          </p>
          {ac.lastMatch.scorers.length > 0 && <p className="text-xs text-slate-400">Buteurs : {ac.lastMatch.scorers.join(', ')}</p>}
        </div>
      )}
      {ac.cups.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs">
          {ac.cups.map((c) => (
            <li key={c.name} className="flex justify-between gap-2 border-t border-white/10 pt-1">
              <span className="text-slate-300">{c.name}</span>
              <span className={c.won ? 'text-amber-300' : c.alive ? 'text-emerald-300' : 'text-slate-500'}>{c.won ? 'Vainqueur !' : c.alive ? `En lice (tour ${c.round + 1}/${c.weeks.length})` : 'Éliminé'}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function DiplomaCard({ career, children }: { career: Career; children?: ReactNode }) {
  return (
    <Card title="Diplômes UEFA" icon={<GraduationCap className="h-4 w-4" />}>
      <ol className="space-y-1.5 text-sm">
        {DIPLOMAS.slice(1).map((d) => (
          <li key={d.level} className={`flex justify-between gap-2 rounded-lg px-3 py-1.5 ${career.diplomas.level >= d.level ? 'bg-emerald-500/10 text-emerald-200' : 'bg-slate-950/60 text-slate-400'}`}>
            <span>{d.name}</span>
            <span className="text-xs">{d.access}</span>
          </li>
        ))}
      </ol>
      {children}
    </Card>
  );
}

export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`min-h-11 rounded-lg px-3 text-sm font-semibold transition-colors ${active ? 'bg-indigo-500 text-white' : 'bg-slate-700/70 text-slate-200 hover:bg-slate-600'}`}>
      {children}
    </button>
  );
}

export function PlayerRow({ p, children }: { p: MgmtPlayer; children?: ReactNode }) {
  return (
    <li className="flex items-center gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-sm">
      <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">
          {p.name}
          {p.injuredWeeks > 0 && <span className="ml-1 text-xs text-rose-300">blessé {p.injuredWeeks} sem.</span>}
        </p>
        <p className="text-[11px] text-slate-500">
          {p.age} ans · pot. {p.potential} · moral {Math.round(p.morale)} · {p.goals} but(s)
        </p>
      </div>
      <span className="w-8 text-right text-base font-black tabular-nums">{p.gen}</span>
      {children}
    </li>
  );
}

export function Meter({ value, max = 100, tone = 'bg-indigo-400', label }: { value: number; max?: number; tone?: string; label?: ReactNode }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      {label && <div className="mb-1 flex justify-between text-xs text-slate-400">{label}</div>}
      <div className="h-2 overflow-hidden rounded-full bg-slate-800">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function fitnessTone(f: number): string {
  return f >= 80 ? 'bg-emerald-400' : f >= 60 ? 'bg-amber-400' : 'bg-rose-400';
}

export function FormStrip({ results }: { results: Array<'W' | 'D' | 'L'> }) {
  if (results.length === 0) return <span className="text-xs text-slate-500">—</span>;
  return (
    <span className="inline-flex gap-1">
      {results.map((r, i) => (
        <span key={i} className={`grid h-6 w-6 place-items-center rounded-md text-[11px] font-black ${r === 'W' ? 'bg-emerald-500/25 text-emerald-200' : r === 'D' ? 'bg-slate-600/40 text-slate-200' : 'bg-rose-500/25 text-rose-200'}`}>
          {r === 'W' ? 'V' : r === 'D' ? 'N' : 'D'}
        </span>
      ))}
    </span>
  );
}

export function Overlay({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center">
      <div role="dialog" aria-modal="true" className="pb-safe max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl">
        {children}
      </div>
    </div>
  );
}
