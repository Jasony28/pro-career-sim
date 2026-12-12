import { Swords } from 'lucide-react';
import { useCareerView } from '../../hooks/useCareerView';
import { genColorClass } from '../../engine/progression';
import { playerHierarchyScore, rivalScore, STATUS_PLAYING_TIME, SQUAD_STATUS_LABELS } from '../../engine/squad';
import { Card } from '../ui/Card';
import { NationLabel } from '../ui/Flag';

interface Row {
  key: string;
  name: string;
  age: number;
  gen: number;
  form: number;
  nationality: string;
  me: boolean;
  score: number;
  injured: number;
}

/** Concurrence au poste : hiérarchie entre le joueur et ses rivaux directs. */
export function RivalsCard() {
  const { career, gen, club } = useCareerView();
  const { player, rivals } = career;

  const rows: Row[] = [
    {
      key: 'me',
      name: `${player.firstName} ${player.lastName}`,
      age: player.age,
      gen,
      form: player.gauges.form,
      nationality: player.nationality,
      me: true,
      score: playerHierarchyScore(gen, player.gauges.form, player.relations.coach),
      injured: player.injury?.weeksRemaining ?? 0,
    },
    ...rivals.map((r) => ({
      key: r.id,
      name: `${r.firstName} ${r.lastName}`,
      age: r.age,
      gen: r.gen,
      form: r.form,
      nationality: r.nationality,
      me: false,
      score: r.injuredWeeks > 0 ? -1 : rivalScore(r),
      injured: r.injuredWeeks,
    })),
  ].sort((a, b) => b.score - a.score);

  return (
    <Card title={`Concurrence au poste (${player.position})`} icon={<Swords className="h-4 w-4" />}>
      <ol className="space-y-2">
        {rows.map((r, i) => (
          <li
            key={r.key}
            className={`flex items-center gap-3 rounded-xl px-3 py-2 ${r.me ? 'border border-emerald-500/40 bg-emerald-500/10' : 'bg-slate-900/50'}`}
          >
            <span className="w-5 text-center text-sm font-bold text-slate-500">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className={`truncate text-sm ${r.me ? 'font-bold text-emerald-200' : 'font-semibold'}`}>
                {r.name} {r.me && <span className="text-xs font-normal text-emerald-400">(toi)</span>}
              </p>
              <p className="text-xs text-slate-500">
                <NationLabel code={r.nationality} short /> {r.age} ans · Forme {Math.round(r.form)}
                {r.injured > 0 && <span className="ml-1 text-red-400">· Blessé ({r.injured} sem.)</span>}
              </p>
            </div>
            <span className={`text-lg font-black tabular-nums ${genColorClass(r.gen)}`}>{r.gen}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-slate-400">
        Statut actuel : <strong className="text-slate-200">{SQUAD_STATUS_LABELS[player.squadStatus]}</strong> — {STATUS_PLAYING_TIME[player.squadStatus]}. GEN moyen de{' '}
        {club.shortName} : <strong className="text-slate-200">{club.avgGen}</strong>.
      </p>
    </Card>
  );
}
