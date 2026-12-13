import { useState } from 'react';
import { Play, Trophy } from 'lucide-react';
import type { Ceremony } from '../../store/types';
import { useCareerView } from '../../hooks/useCareerView';
import { findClub } from '../../data/clubs';
import { seasonLabel } from '../../engine/time';
import { Card, EmptyState } from '../ui/Card';
import { CeremonyModal } from './CeremonyModal';

/** Archive des cérémonies annuelles : on peut revoir chaque soirée. */
export function CeremonyArchive() {
  const { career } = useCareerView();
  const [open, setOpen] = useState<Ceremony | null>(null);
  const list = [...(career.ceremonies ?? [])].reverse();
  return (
    <Card title="Cérémonies des trophées" icon={<Trophy className="h-4 w-4" />}>
      {list.length === 0 ? (
        <EmptyState icon={<Trophy className="h-6 w-6" />} title="Aucune cérémonie pour l'instant">
          La première soirée des trophées aura lieu à la fin de la saison.
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {list.map((c) => {
            const winner = c.ballonDor[0];
            const mine = c.awards.filter((a) => a.winner.isPlayer).length + (winner?.isPlayer ? 1 : 0) + (c.teamOfYear.some((e) => e.isPlayer) ? 1 : 0);
            return (
              <li key={c.season}>
                <button
                  type="button"
                  onClick={() => setOpen(c)}
                  className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-left hover:border-amber-400/50"
                >
                  <span className="w-16 shrink-0 text-xs font-semibold tabular-nums text-amber-300">{seasonLabel(c.season)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      🏆 {winner ? `${winner.name}${winner.isPlayer ? ' (toi)' : ''}` : '—'}
                    </span>
                    <span className="block truncate text-[11px] text-slate-400">
                      {winner ? findClub(winner.clubId)?.shortName : ''} · Toi : {c.myRank !== null ? `${c.myRank}e` : 'non classé'}
                      {mine > 0 ? ` · ${mine} prix` : ''}
                    </span>
                  </span>
                  <Play className="h-4 w-4 shrink-0 text-slate-500" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {open && <CeremonyModal ceremony={open} onClose={() => setOpen(null)} />}
    </Card>
  );
}
