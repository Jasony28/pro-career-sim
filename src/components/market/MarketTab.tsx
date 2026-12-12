import { useState } from 'react';
import { ArrowRightLeft, Briefcase, Clock, FileSignature, Inbox, Lock, Swords, TrendingUp } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { getClub } from '../../data/clubs';
import { getLeague } from '../../data/leagues';
import { transferWindow, nowAbs, marketInterest } from '../../engine/mercato';
import { weeksBetween } from '../../engine/time';
import { clubLeagueId } from '../../engine/world';
import { ClubCrest } from '../ui/ClubCrest';
import { Button } from '../ui/Button';
import { NegotiationModal } from './NegotiationModal';
import { useCareerView } from '../../hooks/useCareerView';
import { AGENTS, getAgent } from '../../data/agents';
import { formatMoney, formatMoneyShort } from '../../engine/finance';
import { ageCoefficient, baseGenValue, contractCoefficient } from '../../engine/transferEngine';
import { transferWarning } from '../../engine/privateLife';
import { Badge, Card, StatRow } from '../ui/Card';

export function MarketTab() {
  const { career, club, league, gen, value, yearsLeft } = useCareerView();
  const { contract, player } = career;
  const agent = getAgent(career.agent);
  const switchAgent = useGameStore((s) => s.switchAgent);
  const askForTransfer = useGameStore((s) => s.askForTransfer);
  const [negotiating, setNegotiating] = useState<string | null>(null);
  const openWindow = transferWindow(career.clock.week);
  const now = nowAbs(career);
  const offers = career.offers.filter((o) => o.status === 'open' || o.status === 'blocked');
  const interest = marketInterest(career);

  return (
    <div className="space-y-4">
      <Card
        title="Mercato"
        icon={<ArrowRightLeft className="h-4 w-4" />}
        action={
          <Badge className={openWindow ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-700 text-slate-300'}>
            {openWindow === 'summer' ? 'Fenêtre d\'été ouverte' : openWindow === 'winter' ? 'Fenêtre d\'hiver ouverte' : 'Fenêtre fermée'}
          </Badge>
        }
      >
        <p className="text-sm text-slate-300">
          Intérêt du marché : <strong className={interest >= 0.8 ? 'text-emerald-300' : interest >= 0.5 ? 'text-amber-300' : 'text-slate-300'}>{interest >= 0.8 ? 'Très fort' : interest >= 0.5 ? 'Modéré' : 'Faible'}</strong>
          {' '}· Fenêtres : été S1 → S8, hiver S24 → S28.
        </p>
        {career.standoff ? (
          <p className="mt-2 flex items-center gap-2 rounded-lg bg-red-500/10 p-2 text-sm text-red-300">
            <Swords className="h-4 w-4" /> Bras de fer en cours avec {club.name} depuis {weeksBetween(career.standoff.since, now)} semaine(s).
          </p>
        ) : (
          openWindow &&
          !contract.isLoan && (
            <Button variant="danger" className="mt-3" icon={<Swords className="h-4 w-4" />} onClick={askForTransfer}>
              Demander un transfert
            </Button>
          )
        )}
      </Card>

      <Card title={`Offres reçues (${offers.length})`} icon={<Inbox className="h-4 w-4" />}>
        {offers.length === 0 ? (
          <p className="text-sm text-slate-400">
            {openWindow ? 'Aucune offre pour l\'instant. Tes performances et le réseau de ton agent feront venir les clubs.' : 'Les offres arrivent pendant les fenêtres de transferts (et les prolongations en cours de saison).'}
          </p>
        ) : (
          <ul className="space-y-2">
            {offers.map((o) => {
              const c = getClub(o.clubId);
              const lg = getLeague(clubLeagueId(career, c.id));
              const left = weeksBetween(now, o.expires);
              return (
                <li key={o.id} className="rounded-xl border border-slate-700 bg-slate-900/50 p-3">
                  <div className="flex items-center gap-3">
                    <ClubCrest club={c} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{c.name}</p>
                      <p className="truncate text-xs text-slate-400">
                        {lg.flag} {lg.name} · Prestige {c.prestige} · GEN moy. {c.avgGen}
                      </p>
                    </div>
                    <Badge className={o.kind === 'extension' ? 'bg-sky-500/15 text-sky-300' : o.kind === 'loan' ? 'bg-amber-500/15 text-amber-300' : lg.exotic ? 'bg-yellow-500/20 text-yellow-200' : 'bg-violet-500/15 text-violet-300'}>
                      {o.kind === 'extension' ? 'Prolongation' : o.kind === 'loan' ? 'Prêt' : lg.exotic ? 'Offre XXL' : 'Transfert'}
                    </Badge>
                  </div>
                  <p className="mt-2 text-xs text-slate-300">{o.pitch}</p>
                  {o.kind !== 'extension' && transferWarning(career, o.clubId) && <p className="mt-1 text-xs text-pink-300">💔 {transferWarning(career, o.clubId)}</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                    {o.fee > 0 && <span>Indemnité {formatMoneyShort(o.fee)}</span>}
                    <span>{formatMoney(o.terms.weeklyWage)}/sem.</span>
                    <span>{o.terms.years} an(s)</span>
                    <span>{o.terms.role}</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" /> {left <= 0 ? 'Expire cette semaine' : `${left} sem.`}
                    </span>
                  </div>
                  <Button block variant={o.status === 'blocked' ? 'secondary' : 'primary'} className="mt-3" onClick={() => setNegotiating(o.id)}>
                    {o.status === 'blocked' ? 'Voir le dossier' : 'Négocier'}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card title="Valeur marchande" icon={<TrendingUp className="h-4 w-4" />}>
        <p className="text-3xl font-black text-emerald-300">{formatMoney(value)}</p>
        <p className="mt-1 text-xs text-slate-400">Valeur = Base GEN × Coef. âge × Coef. contrat × Coef. ligue × (1 + Réputation / 200)</p>
        <div className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-5">
          {[
            ['Base GEN ' + gen, formatMoneyShort(baseGenValue(gen))],
            ['Âge ' + player.age, `×${ageCoefficient(player.age).toFixed(2)}`],
            [`Contrat ${yearsLeft} an${yearsLeft > 1 ? 's' : ''}`, `×${contractCoefficient(yearsLeft).toFixed(2)}`],
            [league.shortName, `×${league.valueCoef.toFixed(2)}`],
            [`Réputation ${player.gauges.reputation}`, `×${(1 + player.gauges.reputation / 200).toFixed(2)}`],
          ].map(([label, val]) => (
            <div key={label} className="rounded-xl bg-slate-900/60 p-2">
              <p className="text-[10px] uppercase text-slate-500">{label}</p>
              <p className="text-sm font-bold">{val}</p>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Contrat actuel" icon={<FileSignature className="h-4 w-4" />}>
          <StatRow label="Club" value={club.name} />
          <StatRow label="Type" value={contract.isLoan ? 'Prêt' : 'Contrat professionnel'} />
          <StatRow label="Salaire brut hebdomadaire" value={formatMoney(contract.weeklyWage)} />
          <StatRow label="Salaire brut annuel" value={formatMoney(contract.weeklyWage * 52)} />
          <StatRow label="Durée" value={`${contract.startYear} → juin ${contract.endYear}`} hint={`(${yearsLeft} an${yearsLeft > 1 ? 's' : ''} restant${yearsLeft > 1 ? 's' : ''})`} />
          <StatRow label="Prime à la signature" value={formatMoney(contract.signingBonus)} />
          <StatRow label="Rôle promis" value={contract.promisedRole} />
          <StatRow label="Prime de but" value={formatMoney(contract.bonuses.goal)} />
          <StatRow label="Prime de passe décisive" value={formatMoney(contract.bonuses.assist)} />
          <StatRow label="Prime de clean sheet" value={formatMoney(contract.bonuses.cleanSheet)} />
          <StatRow label="Clause libératoire" value={contract.releaseClause ? formatMoney(contract.releaseClause) : 'Aucune'} />
        </Card>

        <Card title="Mon agent" icon={<Briefcase className="h-4 w-4" />}>
          <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-3">
            <p className="font-bold">{agent.name}</p>
            <p className="text-xs text-violet-300">{agent.title}</p>
            <p className="mt-2 text-xs text-slate-300">{agent.description}</p>
          </div>
          <div className="mt-2">
            <StatRow label="Commission" value={`${Math.round(agent.commission * 100)} %`} />
            <StatRow label="Réseau" value={`${agent.network}/100`} />
            <StatRow label="Clubs accessibles" value={`Prestige ≤ ${agent.maxClubPrestige}`} />
            <StatRow label="Effet sur les salaires" value={`×${agent.wageBoost.toFixed(2)}`} />
          </div>
        </Card>
      </div>

      <Card title="Profils d'agents sur le marché">
        <ul className="grid gap-2 sm:grid-cols-2">
          {AGENTS.map((a) => {
            const current = a.tier === career.agent;
            const reachable = player.gauges.reputation >= a.minReputation;
            const changedThisSeason = career.lastAgentChange !== null && Math.floor(career.lastAgentChange / 100) === career.clock.year;
            return (
              <li key={a.tier} className={`rounded-xl border p-3 ${current ? 'border-violet-500/50 bg-violet-500/10' : 'border-slate-700/60 bg-slate-900/40'}`}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{a.title}</p>
                    <p className="text-xs text-slate-400">{a.name}</p>
                  </div>
                  {current ? (
                    <Badge className="bg-violet-500 text-white">Actuel</Badge>
                  ) : reachable ? (
                    <Badge className="bg-emerald-500/15 text-emerald-300">Accessible</Badge>
                  ) : (
                    <Badge className="bg-slate-700 text-slate-300">
                      <Lock className="h-3 w-3" /> Rép. {a.minReputation}
                    </Badge>
                  )}
                </div>
                <p className="mt-2 text-xs text-slate-400">
                  Commission {Math.round(a.commission * 100)} % · Réseau {a.network} · Salaires ×{a.wageBoost.toFixed(2)}
                </p>
                {!current && reachable && (
                  <Button variant="secondary" className="mt-2 w-full" disabled={changedThisSeason} onClick={() => switchAgent(a.tier)}>
                    {changedThisSeason ? 'Déjà changé cette saison' : 'Engager cet agent'}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-slate-500">Un changement par saison. Quitter un agent professionnel coûte 2 semaines de salaire ; quitter ton oncle te coûtera du moral.</p>
      </Card>

      {career.transfers.length > 0 && (
        <Card title="Historique des mouvements">
          <ul className="space-y-1 text-sm">
            {[...career.transfers].reverse().map((t, i) => (
              <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/50 px-3 py-2">
                <span className="truncate">
                  {getClub(t.fromClubId).shortName} → {getClub(t.toClubId).shortName}
                  <span className="ml-2 text-xs text-slate-500">
                    {t.kind === 'loan' ? 'Prêt' : t.kind === 'return' ? 'Retour de prêt' : t.kind === 'extension' ? 'Prolongation' : 'Transfert'} · {t.season}, S{t.week} · {t.age} ans
                  </span>
                </span>
                <span className="shrink-0 text-xs text-slate-300">{t.fee > 0 ? formatMoneyShort(t.fee) : '—'}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {negotiating && <NegotiationModal offerId={negotiating} onClose={() => setNegotiating(null)} />}
    </div>
  );
}
