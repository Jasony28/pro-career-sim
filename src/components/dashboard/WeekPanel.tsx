import { useState } from 'react';
import { CalendarClock, FastForward, Plus, Play, Swords } from 'lucide-react';
import { useCareerView } from '../../hooks/useCareerView';
import { useGameStore } from '../../store/gameStore';
import { getAction } from '../../data/actions';
import { myTeamName, opponentInfo } from '../../engine/teams';
import { OpponentMark } from '../ui/OpponentMark';
import { fixturesOfWeek, nextFixture, weekInfo } from '../../engine/calendar';
import { energyRiskFactor } from '../../engine/weekEngine';
import { Badge } from '../ui/Card';
import { Button } from '../ui/Button';
import { ClubCrest } from '../ui/ClubCrest';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ActionPicker } from './ActionPicker';

/** Panneau de la semaine : événements, matchs, 3 Points d'Action et boutons d'avancement. */
export function WeekPanel() {
  const { career, club } = useCareerView();
  const nextWeek = useGameStore((s) => s.nextWeek);
  const simulateUntilEvent = useGameStore((s) => s.simulateUntilEvent);
  const [pickerSlot, setPickerSlot] = useState<number | null>(null);
  const [confirmSim, setConfirmSim] = useState(false);
  const { clock, player, season } = career;
  const info = weekInfo(clock.week);
  const fixtures = fixturesOfWeek(season, clock.week);
  const upcoming = fixtures.length === 0 ? nextFixture(season, clock.week) : undefined;
  const risk = energyRiskFactor(player.gauges.energy);

  const startSimulation = (): void => {
    if (career.settings.confirmSimulation) setConfirmSim(true);
    else simulateUntilEvent();
  };

  return (
    <section className="rounded-2xl border border-emerald-500/30 bg-slate-800/80 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-300">
          <CalendarClock className="h-4 w-4" /> Semaine {clock.week}
        </h2>
        <div className="flex flex-wrap gap-1">
          {info.tags.map((t) => (
            <Badge key={t} className="bg-sky-500/15 text-sky-300">
              {t}
            </Badge>
          ))}
        </div>
      </header>

      <div className="mt-3 space-y-2">
        {fixtures.length === 0 ? (
          <p className="rounded-xl bg-slate-900/50 p-3 text-sm text-slate-400">
            Pas de match cette semaine.
            {upcoming && (
              <>
                {' '}Prochain : {opponentInfo(upcoming).name} (S{upcoming.week}, {upcoming.competition}).
              </>
            )}
          </p>
        ) : (
          fixtures.map((f) => {
            const opp = opponentInfo(f);
            const me = myTeamName(career, f);
            return (
              <div key={f.id} className={`flex items-center gap-3 rounded-xl p-3 ${f.derby ? 'border border-red-500/40 bg-red-500/10' : 'bg-slate-900/50'}`}>
                <Swords className="h-4 w-4 shrink-0 text-slate-400" />
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  {f.kind === 'national' ? <span aria-hidden>{me.flag}</span> : <ClubCrest club={club} size={26} />}
                  <span className="truncate text-sm font-semibold">
                    {me.shortName} – {opp.shortName}
                  </span>
                  <OpponentMark fixture={f} size={26} />
                </div>
                <div className="text-right text-[11px] text-slate-400">
                  <p>{f.competition}</p>
                  <p>
                    {f.round}
                    {f.derby && <span className="ml-1 font-bold text-red-300">DERBY</span>}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="mt-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Tes 3 Points d'Action</p>
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => {
            const planned = career.plannedActions[i] ?? null;
            const def = planned ? getAction(planned.id) : null;
            return (
              <button
                key={i}
                type="button"
                onClick={() => setPickerSlot(i)}
                className={`flex min-h-16 flex-col items-center justify-center rounded-xl border p-2 text-center text-xs transition-colors ${
                  def ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100' : 'border-dashed border-slate-600 text-slate-400 hover:border-slate-400'
                }`}
              >
                {def ? (
                  <>
                    <span className="font-semibold leading-tight">{def.name}</span>
                    {planned?.param && <span className="text-[10px] text-emerald-300">Poste {planned.param}</span>}
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>PA {i + 1}</span>
                  </>
                )}
              </button>
            );
          })}
        </div>
        {risk > 1 && !player.injury && (
          <p className={`mt-2 text-xs ${risk >= 3 ? 'text-red-400' : 'text-amber-400'}`}>
            Énergie basse : risque de blessure ×{risk.toFixed(1)}. Pense à récupérer.
          </p>
        )}
        {player.injury && <p className="mt-2 text-xs text-red-400">Blessé ({player.injury.weeksRemaining} sem.) : privilégie la rééducation.</p>}
        {player.suspension > 0 && <p className="mt-2 text-xs text-amber-400">Suspendu pour {player.suspension} match(s) officiel(s).</p>}
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Button icon={<Play className="h-4 w-4" />} onClick={nextWeek}>
          Semaine suivante
        </Button>
        <Button variant="secondary" icon={<FastForward className="h-4 w-4" />} onClick={startSimulation}>
          Simuler jusqu'au prochain événement
        </Button>
      </div>

      {pickerSlot !== null && <ActionPicker slot={pickerSlot} onClose={() => setPickerSlot(null)} />}
      <ConfirmDialog
        open={confirmSim}
        title="Simulation accélérée"
        confirmLabel="Simuler"
        onConfirm={() => {
          setConfirmSim(false);
          simulateUntilEvent();
        }}
        onCancel={() => setConfirmSim(false)}
      >
        Les semaines défilent (12 au maximum) avec tes actions planifiées, jusqu'au prochain match important, une blessure, un changement de statut ou la fin de
        saison. Les matchs sont résolus automatiquement.
      </ConfirmDialog>
    </section>
  );
}
