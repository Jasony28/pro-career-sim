import { Flame, Gauge, ShieldAlert, UserRound } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, CoachDifficulty } from '../../store/types';
import { getClub } from '../../data/clubs';
import { getNation } from '../../data/nations';
import { sortedTable } from '../../engine/management';
import { closestRival, DIFFICULTIES, onTheHotSeat, peekRival, setDifficulty, STYLE_LABEL, freeCoaches } from '../../engine/rivals';
import { Badge, Card } from '../ui/Card';
import { ClubCrest } from '../ui/ClubCrest';

/** Note d'un entraîneur sur 10, en pastilles (toujours accompagnée du chiffre). */
function RatingDots({ value }: { value: number }) {
  return (
    <span className="flex items-center gap-1" aria-label={`Note ${value} sur 10`}>
      <span className="flex gap-0.5">
        {Array.from({ length: 5 }, (_, i) => {
          const fill = Math.max(0, Math.min(1, value / 2 - i));
          return (
            <span key={i} className="relative h-1.5 w-2.5 overflow-hidden rounded-full bg-slate-700">
              <span className="absolute inset-y-0 left-0 bg-sky-400" style={{ width: `${fill * 100}%` }} />
            </span>
          );
        })}
      </span>
      <span className="text-[11px] tabular-nums text-slate-400">{value}</span>
    </span>
  );
}

function FormTag({ form }: { form: number }) {
  if (form >= 0.8) return <Badge className="bg-emerald-500/15 text-emerald-200">↗ en forme</Badge>;
  if (form <= -0.8) return <Badge className="bg-rose-500/15 text-rose-200">↘ en crise</Badge>;
  return null;
}

/** Les entraîneurs du championnat : qui ils sont, comment ils jouent, qui est sur la sellette. */
export function CoachesCard({ ac, fill }: { ac: AfterCareerState; fill?: boolean }) {
  const league = ac.league;
  const club = ac.club;
  if (!league || !club) return null;
  const table = sortedTable(league);
  const duels = ac.coach?.ledger?.duels ?? {};
  return (
    <Card title="Entraîneurs du championnat" icon={<UserRound className="h-4 w-4" />} fill={fill} action={<Badge>{league.clubIds.length}</Badge>}>
      <ul className="space-y-1">
        {table.map((row, i) => {
          const mine = row.clubId === club.clubId;
          const c = getClub(row.clubId);
          if (mine)
            return (
              <li key={row.clubId} className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-2.5 py-2 text-sm">
                <span className="w-5 text-right text-xs tabular-nums text-slate-500">{i + 1}</span>
                <ClubCrest club={c} size={22} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-emerald-100">Toi</p>
                  <p className="truncate text-[11px] text-slate-400">{c.name}</p>
                </div>
              </li>
            );
          const r = peekRival(ac, row.clubId);
          const hot = onTheHotSeat(ac, row.clubId);
          const d = duels[r.name];
          let flag = '';
          try {
            flag = getNation(r.nation).flag;
          } catch {
            flag = '';
          }
          return (
            <li key={row.clubId} className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm ${hot ? 'bg-rose-500/5 ring-1 ring-rose-500/20' : 'bg-slate-950/60'}`}>
              <span className="w-5 text-right text-xs tabular-nums text-slate-500">{i + 1}</span>
              <ClubCrest club={c} size={22} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate font-medium">
                  <span className="truncate">
                    {flag} {r.name}
                  </span>
                  {hot && <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-300" aria-label="Sur la sellette" />}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {c.shortName} · {r.age} ans · {STYLE_LABEL[r.style]} · depuis {r.since}
                  {r.clubs?.length ? ` · ex-${r.clubs.map((id) => getClub(id).shortName).join(', ')}` : ''}
                  {d ? ` · toi ${d.w}-${d.d}-${d.l}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <RatingDots value={r.rating} />
                <FormTag form={league.form?.[row.clubId] ?? 0} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 flex items-center gap-1 text-[11px] text-slate-500">
        <ShieldAlert className="h-3 w-3 text-rose-300" /> sur la sellette : club loin de son rang attendu et en mauvaise passe. Les présidents n'hésitent pas à changer d'entraîneur.
      </p>
      {freeCoaches(ac).length > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Sans club ({freeCoaches(ac).length})</p>
          <ul className="space-y-1">
            {freeCoaches(ac)
              .slice(0, 6)
              .map((r) => (
                <li key={r.name} className="flex items-center gap-2 rounded-lg bg-slate-950/40 px-2.5 py-1.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-300">{r.name}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {r.age} ans · {STYLE_LABEL[r.style]}
                      {r.clubs?.length ? ` · ex-${r.clubs.map((id) => getClub(id).shortName).join(', ')}` : ''}
                    </p>
                  </div>
                  <RatingDots value={r.rating} />
                </li>
              ))}
          </ul>
          <p className="mt-1 text-[11px] text-slate-500">Les entraîneurs limogés attendent un nouveau banc : ils peuvent rebondir chez un rival.</p>
        </div>
      )}
    </Card>
  );
}

/** Ligne « à surveiller » : le club et l'entraîneur juste devant (ou derrière si tu es en tête). */
export function RivalLine({ ac }: { ac: AfterCareerState }) {
  const r = closestRival(ac);
  const league = ac.league;
  const club = ac.club;
  if (!r || !league || !club) return null;
  const me = league.table.find((x) => x.clubId === club.clubId);
  const them = league.table.find((x) => x.clubId === r.clubId);
  if (!me || !them || me.played === 0) return null;
  const gap = them.points - me.points;
  return (
    <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-xs text-slate-300">
      <Flame className="h-3.5 w-3.5 shrink-0 text-amber-300" />
      <span className="min-w-0 truncate">
        {gap > 0 ? 'À rattraper' : gap < 0 ? 'Ton poursuivant' : 'À égalité'} : <b>{r.coach.name}</b> ({getClub(r.clubId).shortName}){gap !== 0 ? `, ${Math.abs(gap)} pt(s)` : ''}
      </span>
    </p>
  );
}

/** Choix du niveau de difficulté. */
export function DifficultyCard({ ac }: { ac: AfterCareerState }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const cur = ac.coach?.difficulty ?? 'normal';
  return (
    <Card title="Difficulté" icon={<Gauge className="h-4 w-4" />}>
      <div className="grid grid-cols-3 gap-1.5">
        {(Object.keys(DIFFICULTIES) as CoachDifficulty[]).map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={cur === d}
            onClick={() => act((c) => (c.afterCareer ? setDifficulty(c.afterCareer, d) : ''))}
            className={`min-h-10 rounded-xl border text-sm font-semibold transition-colors ${cur === d ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-100' : 'border-white/10 bg-slate-950/60 text-slate-300 hover:text-white'}`}
          >
            {DIFFICULTIES[d].label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-400">{DIFFICULTIES[cur].hint}</p>
    </Card>
  );
}
