import { Crown, Landmark, Medal } from 'lucide-react';
import { CardStack } from '../ui/CardStack';
import { useCareerView } from '../../hooks/useCareerView';
import { getClub } from '../../data/clubs';
import { hallOfFameScore, recordLines } from '../../engine/legacy';
import type { RecordLine } from '../../engine/legacy';
import { Badge, Card } from '../ui/Card';

const SCOPE_LABEL: Record<RecordLine['scope'], string> = { club: 'Clubs', competition: 'Compétitions', national: 'Sélection', world: 'Records mondiaux' };

/** Hall of Fame : records (club, compétition, sélection, monde), hommages et dynastie. */
export function HallOfFame() {
  const { career } = useCareerView();
  const lines = recordLines(career);
  const brokenIds = new Set(career.records.broken.map((b) => b.id));
  const scopes: Array<RecordLine['scope']> = ['club', 'competition', 'national', 'world'];
  return (
    <CardStack className="grid gap-4 lg:grid-cols-2">
      <Card title="Hall of Fame" icon={<Crown className="h-4 w-4" />} action={<Badge className="bg-amber-500/20 text-amber-200">{hallOfFameScore(career)} pts</Badge>} className="lg:col-span-2">
        <div className="grid gap-2 sm:grid-cols-3">
          <Tile label="Records battus" value={career.records.broken.length} />
          <Tile label="Hommages" value={career.tributes.length} />
          <Tile label="Générations" value={career.legacy.length + (career.retired ? 0 : 1)} />
        </div>
        {career.records.broken.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {career.records.broken.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 rounded-lg bg-amber-500/10 px-3 py-1.5">
                <span className="min-w-0 truncate">🏛️ {r.label}</span>
                <span className="shrink-0 text-xs text-amber-200">
                  {r.value} (ancien {r.previous}) · {r.season}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {scopes.map((scope) => {
        const items = lines.filter((l) => l.scope === scope);
        if (items.length === 0) return null;
        return (
          <Card key={scope} title={SCOPE_LABEL[scope]} icon={<Medal className="h-4 w-4" />}>
            <ul className="space-y-2">
              {items.map((l) => {
                const pct = Math.min(100, (l.current / Math.max(1, l.record)) * 100);
                const done = brokenIds.has(l.id) || l.current > l.record;
                return (
                  <li key={l.id} className="text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-slate-300">{l.label}</span>
                      <span className={`shrink-0 text-xs font-semibold ${done ? 'text-amber-300' : 'text-slate-400'}`}>
                        {l.current} / {l.record}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div className={`h-full rounded-full ${done ? 'bg-amber-400' : 'bg-sky-400'}`} style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}
      <Card title="Hommages des clubs" icon={<Landmark className="h-4 w-4" />}>
        {career.tributes.length === 0 ? (
          <p className="text-sm text-slate-400">Maillot retiré, tribune à ton nom, statue : les clubs honorent leurs légendes quand elles partent (8 saisons ou 150 buts pour un maillot retiré, 10 saisons et des titres pour une tribune).</p>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {career.tributes.map((t, i) => (
              <li key={i} className="rounded-lg bg-slate-950/60 px-3 py-2">
                {t.kind === 'retired_number' ? '👕' : t.kind === 'stand' ? '🏟️' : '🗿'} {t.label} <span className="text-xs text-slate-500">({getClub(t.clubId).shortName}, {t.season})</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {career.legacy.length > 0 && (
        <Card title="La dynastie" icon={<Crown className="h-4 w-4" />}>
          <ul className="space-y-1 text-sm">
            {career.legacy.map((l) => (
              <li key={`${l.generation}-${l.name}`} className="flex justify-between gap-2">
                <span>
                  G{l.generation} · {l.name} ({l.position})
                </span>
                <span className="text-slate-400">
                  {l.title} · {l.legendScore} pts
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </CardStack>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-slate-950/60 p-3 text-center">
      <p className="text-2xl font-black">{value}</p>
      <p className="text-[10px] uppercase text-slate-500">{label}</p>
    </div>
  );
}
