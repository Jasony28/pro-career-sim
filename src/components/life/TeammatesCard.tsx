import { Users } from 'lucide-react';
import { useCareerView } from '../../hooks/useCareerView';
import { useGameStore } from '../../store/gameStore';
import { dinnerLock, ensureTeammates, inviteTeammate, PERSONALITY_LABELS } from '../../engine/socialWorld';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { StatBar } from '../ui/StatBar';

/** Vestiaire : coéquipiers nommés et relations individuelles. */
export function TeammatesCard() {
  const { career } = useCareerView();
  const perform = useGameStore((s) => s.perform);
  const list = career.teammates?.clubId === career.clubId ? career.teammates.list : [];
  return (
    <Card title="Vestiaire · tes coéquipiers" icon={<Users className="h-4 w-4" />}>
      {list.length === 0 ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-400">Tu n'as pas encore vraiment fait connaissance avec le groupe.</p>
          <Button variant="secondary" onClick={() => perform((c, rng) => { ensureTeammates(c, rng); return 'Tu fais le tour du vestiaire et tu retiens les prénoms.'; })}>
            Faire connaissance
          </Button>
        </div>
      ) : (
        <ul className="space-y-3">
          {list.map((t) => {
            const lock = dinnerLock(career, t);
            const p = PERSONALITY_LABELS[t.personality];
            return (
              <li key={t.id} className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {t.name} <span className="font-normal text-slate-500">· {t.position} · {t.age} ans</span>
                    </p>
                    <p className="text-[11px] text-slate-400">
                      <span className="font-semibold text-violet-300">{p.label}</span> — {p.description}
                    </p>
                  </div>
                  <Button variant="secondary" className="shrink-0 px-3 text-xs" disabled={!!lock} title={lock ?? 'Dîner : 300 €'} onClick={() => perform((c, rng) => inviteTeammate(c, t.id, rng))}>
                    Dîner
                  </Button>
                </div>
                <div className="mt-2">
                  <StatBar label={t.relation >= 80 ? 'Ami' : t.relation < 30 ? 'Tension' : 'Relation'} value={t.relation} size="sm" />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-[11px] text-slate-500">Un dîner coûte 300 € (une fois par semaine et par coéquipier). Les amitiés renforcent tout le vestiaire.</p>
    </Card>
  );
}
