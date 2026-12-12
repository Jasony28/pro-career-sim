import { Building2, FileSignature } from 'lucide-react';
import { useCareerView } from '../../hooks/useCareerView';
import { formatMoney } from '../../engine/finance';
import { seasonLabel, seasonPhaseLabel, clockToDate, formatLongDate, SEASON_WEEKS } from '../../engine/time';
import { Inbox } from '../layout/Inbox';
import { Card, StatRow } from '../ui/Card';
import { ClubCrest } from '../ui/ClubCrest';
import { PlayerHero } from './PlayerHero';
import { RelationsCard, VitalGaugesCard } from './GaugesCard';
import { RivalsCard } from './RivalsCard';
import { NextMatchConditionsCard, SetPiecesCard } from './SetPiecesCard';
import { ChallengeCard } from '../life/PrivateLifePanel';
import { WeekPanel } from './WeekPanel';

const STYLE_LABELS = { possession: 'Possession', counter: 'Contre-attaque', pressing: 'Pressing haut', lowblock: 'Bloc bas' } as const;

export function HomeTab() {
  const { career, club, league, yearsLeft } = useCareerView();
  const { clock, contract } = career;
  const progress = Math.round((clock.week / SEASON_WEEKS) * 100);

  return (
    <div className="space-y-4">
      <PlayerHero />

      <ChallengeCard />

      <WeekPanel />

      <section className="rounded-2xl border border-slate-700/60 bg-slate-800/70 p-4">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>
            Saison {seasonLabel(clock.year)} · <span className="text-slate-200">{seasonPhaseLabel(clock.week)}</span>
          </span>
          <span>
            Semaine {clock.week}/{SEASON_WEEKS}
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-700">
          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${progress}%` }} />
        </div>
        <p className="mt-2 text-xs capitalize text-slate-500">{formatLongDate(clockToDate(clock))}</p>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Inbox limit={5} />
        <RivalsCard />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <NextMatchConditionsCard />
        <SetPiecesCard />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Mon club" icon={<Building2 className="h-4 w-4" />}>
          <div className="mb-3 flex items-center gap-3">
            <ClubCrest club={club} size={44} />
            <div>
              <p className="font-bold">{club.name}</p>
              <p className="text-xs text-slate-400">
                {league.flag} {league.name} · Style {STYLE_LABELS[club.style]}
              </p>
            </div>
          </div>
          <StatRow label="Prestige" value={`${club.prestige}/100`} />
          <StatRow label="Installations" value={'★'.repeat(club.facilities) + '☆'.repeat(5 - club.facilities)} />
          <StatRow label="GEN moyen de l'effectif" value={club.avgGen} />
        </Card>
        <Card title="Mon contrat" icon={<FileSignature className="h-4 w-4" />}>
          <StatRow label="Salaire brut" value={`${formatMoney(contract.weeklyWage)} / sem.`} />
          <StatRow label="Rôle promis" value={contract.promisedRole} />
          <StatRow label="Fin de contrat" value={`Juin ${contract.endYear}`} hint={`(${yearsLeft} an${yearsLeft > 1 ? 's' : ''})`} />
          <StatRow label="Prime par but / passe D" value={`${formatMoney(contract.bonuses.goal)} / ${formatMoney(contract.bonuses.assist)}`} />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <VitalGaugesCard />
        <RelationsCard />
      </div>
    </div>
  );
}
