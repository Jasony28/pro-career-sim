import { useCareerView } from '../../hooks/useCareerView';
import { genColorClass, getPositionInfo, potentialEstimate, reputationTier } from '../../engine/progression';
import { SQUAD_STATUS_COLORS, SQUAD_STATUS_LABELS } from '../../engine/squad';
import { formatMoneyShort } from '../../engine/finance';
import { Badge } from '../ui/Card';
import { NationLabel } from '../ui/Flag';

/** Carte d'identité du joueur : GEN, poste, statut, potentiel estimé. */
export function PlayerHero() {
  const { career, club, league, gen, value } = useCareerView();
  const { player } = career;
  const [potMin, potMax] = potentialEstimate(player.potential, player.age);
  const rep = reputationTier(player.gauges.reputation);
  const pos = getPositionInfo(player.position);

  return (
    <section
      className="relative overflow-hidden rounded-2xl border border-slate-700/60 p-4 sm:p-5"
      style={{ background: `linear-gradient(135deg, ${club.colors.primary}33 0%, #1e293b 55%, #0f172a 100%)` }}
    >
      <div className="flex items-start gap-4">
        <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl border border-slate-600/60 bg-slate-900/70 sm:h-24 sm:w-24">
          <span className={`text-4xl font-black leading-none tabular-nums sm:text-5xl ${genColorClass(gen)}`}>{gen}</span>
          <span className="mt-1 text-[10px] font-semibold uppercase tracking-widest text-slate-400">GEN</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-slate-400">
            <NationLabel code={player.nationality} short />
            {player.secondNationality && (
              <>
                {' '}
                <NationLabel code={player.secondNationality} short />
              </>
            )}{' '}
            · {player.age} ans · Pied {player.preferredFoot === 'right' ? 'droit' : player.preferredFoot === 'left' ? 'gauche' : 'ambidextre'}
          </p>
          <h1 className="truncate text-xl font-extrabold tracking-tight sm:text-2xl">
            {player.firstName} <span className="uppercase">{player.lastName}</span>
          </h1>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge className="bg-slate-900/70 text-slate-100">
              {player.position} · {pos.label}
            </Badge>
            <Badge className={SQUAD_STATUS_COLORS[player.squadStatus]}>{SQUAD_STATUS_LABELS[player.squadStatus]}</Badge>
            <Badge className="bg-violet-500/15 text-violet-300">Réputation {rep.label}</Badge>
          </div>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-slate-900/60 p-2">
          <dt className="text-[10px] uppercase tracking-wide text-slate-500">Potentiel</dt>
          <dd className="text-sm font-bold text-emerald-300">
            {potMin === potMax ? potMin : `${potMin}–${potMax}`}
          </dd>
        </div>
        <div className="rounded-xl bg-slate-900/60 p-2">
          <dt className="text-[10px] uppercase tracking-wide text-slate-500">Valeur</dt>
          <dd className="text-sm font-bold">{formatMoneyShort(value)}</dd>
        </div>
        <div className="rounded-xl bg-slate-900/60 p-2">
          <dt className="text-[10px] uppercase tracking-wide text-slate-500">Ligue</dt>
          <dd className="truncate text-sm font-bold">
            {league.flag} {league.shortName}
          </dd>
        </div>
      </dl>
    </section>
  );
}
