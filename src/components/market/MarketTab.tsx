import { useState } from 'react';
import { ArrowDownRight, ArrowRightLeft, ArrowUpRight, Briefcase, Clock, FileSignature, History, Inbox, Lock, Plane, RefreshCw, Swords, TrendingUp, Users } from 'lucide-react';
import type { ContractRole } from '../../store/types';
import { useGameStore } from '../../store/gameStore';
import { useCareerView } from '../../hooks/useCareerView';
import { getClub } from '../../data/clubs';
import { getLeague } from '../../data/leagues';
import { AGENTS, getAgent } from '../../data/agents';
import { marketInterest, nowAbs, requestExtension, requestLoan, transferWindow } from '../../engine/mercato';
import { weeksBetween } from '../../engine/time';
import { clubLeagueId } from '../../engine/world';
import { formatMoney, formatMoneyShort, weeklyBreakdown } from '../../engine/finance';
import { ageCoefficient, baseGenValue, contractCoefficient } from '../../engine/transferEngine';
import { transferWarning } from '../../engine/privateLife';
import { genColorClass } from '../../engine/progression';
import { playerHierarchyScore, rivalScore, SQUAD_STATUS_LABELS, STATUS_PLAYING_TIME } from '../../engine/squad';
import { Badge, Card, EmptyState, StatRow, StatTile } from '../ui/Card';
import { Button } from '../ui/Button';
import { ClubCrest } from '../ui/ClubCrest';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { NationLabel } from '../ui/Flag';
import { StatBar } from '../ui/StatBar';
import { SubTabs } from '../ui/SubTabs';
import { NegotiationModal } from './NegotiationModal';

type Tab = 'contract' | 'offers' | 'agent' | 'rivals';

const ROLE_MINUTES: Record<ContractRole, number> = { 'Jeune / Réserve': 10, Remplaçant: 25, Rotation: 50, Titulaire: 78, 'Joueur clé': 90 };

/** Durée restante du contrat (fin en juin de l'année de fin, ~semaine 46 de la dernière saison). */
function remainingLabel(endYear: number, year: number, week: number): string {
  const weeks = Math.max(0, (endYear - 1 - year) * 52 + (46 - week));
  const months = Math.round(weeks / 4.33);
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return `${m} mois`;
  return `${y} an${y > 1 ? 's' : ''}${m > 0 ? ` ${m} mois` : ''}`;
}

function ContractCard() {
  const { career, club, value, gen } = useCareerView();
  const { contract, player } = career;
  const askForTransfer = useGameStore((s) => s.askForTransfer);
  const perform = useGameStore((s) => s.perform);
  const [confirmTransfer, setConfirmTransfer] = useState(false);
  const b = weeklyBreakdown(contract, career.agent, career.lifestyle, career.assets.ownedHousing);
  const lastValue = career.history.at(-1)?.marketValue;
  const trendUp = lastValue !== undefined ? value >= lastValue : gen >= career.seasonGenStart;
  const realRole = SQUAD_STATUS_LABELS[player.squadStatus];
  const openWindow = transferWindow(career.clock.week);
  const clash = player.squadStatus === 'starter' || player.squadStatus === 'star' || player.relations.coach >= 60;

  return (
    <Card title="Contrat actuel" icon={<FileSignature className="h-4 w-4" />} accent="emerald" action={<Badge className={contract.isLoan ? 'bg-amber-500/15 text-amber-300' : 'bg-slate-800 text-slate-300'}>{contract.isLoan ? 'Prêt' : 'Pro'}</Badge>}>
      <div className="mb-3 flex items-center gap-3">
        <ClubCrest club={club} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{club.name}</p>
          <p className="text-xs text-slate-400">
            Jusqu'en juin {contract.endYear} · <span className="tabular-nums text-slate-200">{remainingLabel(contract.endYear, career.clock.year, career.clock.week)}</span>
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <StatTile label="Brut / sem." value={formatMoney(contract.weeklyWage)} />
        <StatTile label="Net / sem." value={formatMoney(b.netSalary)} tone="text-emerald-300" />
        <StatTile
          label="Valeur marchande"
          value={
            <span className="inline-flex items-center gap-1">
              {formatMoneyShort(value)}
              {trendUp ? <ArrowUpRight className="h-4 w-4 text-emerald-400" /> : <ArrowDownRight className="h-4 w-4 text-rose-400" />}
            </span>
          }
        />
        <StatTile label="Clause libératoire" value={contract.releaseClause ? formatMoneyShort(contract.releaseClause) : 'Aucune'} />
      </div>
      <div className="mt-3">
        <StatRow label="Rôle promis" value={contract.promisedRole} />
        <StatRow label="Rôle réel" value={<span className={realRole === contract.promisedRole ? 'text-emerald-300' : 'text-amber-300'}>{realRole}</span>} />
        <StatRow label="Primes but / passe D / clean sheet" value={`${formatMoneyShort(contract.bonuses.goal)} / ${formatMoneyShort(contract.bonuses.assist)} / ${formatMoneyShort(contract.bonuses.cleanSheet)}`} />
      </div>

      {career.standoff && (
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-rose-500/10 p-2.5 text-sm text-rose-300">
          <Swords className="h-4 w-4 shrink-0" /> Bras de fer en cours depuis {weeksBetween(career.standoff.since, nowAbs(career))} semaine(s).
        </p>
      )}

      <div className="mt-3 grid gap-2">
        <Button variant="secondary" icon={<RefreshCw className="h-4 w-4" />} onClick={() => perform((c, rng) => requestExtension(c, rng))} disabled={contract.isLoan}>
          Demander une prolongation
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" icon={<Plane className="h-4 w-4" />} onClick={() => perform((c, rng) => requestLoan(c, rng))} disabled={!openWindow || contract.isLoan}>
            Demander un prêt
          </Button>
          <Button variant="danger" icon={<Swords className="h-4 w-4" />} onClick={() => setConfirmTransfer(true)} disabled={!openWindow || contract.isLoan || !!career.standoff}>
            Transfert
          </Button>
        </div>
        {!openWindow && <p className="text-[11px] text-slate-500">Prêt et transfert : fenêtres d'été (S1 → S8) et d'hiver (S24 → S28).</p>}
      </div>

      <ConfirmDialog
        open={confirmTransfer}
        title="Demander un transfert ?"
        confirmLabel="Demander à partir"
        danger
        onConfirm={() => {
          setConfirmTransfer(false);
          askForTransfer();
        }}
        onCancel={() => setConfirmTransfer(false)}
      >
        {clash ? '⚠ Risque de clash : ' : ''}Ta relation avec le coach et les fans va baisser et un bras de fer s'ouvre avec {club.name} jusqu'à la fin du mercato.
      </ConfirmDialog>
    </Card>
  );
}

function ValuationCard() {
  const { career, league, gen, yearsLeft } = useCareerView();
  const { player } = career;
  return (
    <Card title="Calcul de la valeur" icon={<TrendingUp className="h-4 w-4" />}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 lg:grid-cols-2 xl:grid-cols-5">
        {[
          ['Base GEN ' + gen, formatMoneyShort(baseGenValue(gen))],
          ['Âge ' + player.age, `×${ageCoefficient(player.age).toFixed(2)}`],
          [`Contrat ${yearsLeft} an${yearsLeft > 1 ? 's' : ''}`, `×${contractCoefficient(yearsLeft).toFixed(2)}`],
          [league.shortName, `×${league.valueCoef.toFixed(2)}`],
          [`Réputation ${Math.round(player.gauges.reputation)}`, `×${(1 + player.gauges.reputation / 200).toFixed(2)}`],
        ].map(([label, val]) => (
          <StatTile key={label} label={label} value={val} />
        ))}
      </div>
    </Card>
  );
}

function OffersList({ onNegotiate }: { onNegotiate: (id: string) => void }) {
  const { career } = useCareerView();
  const rejectOffer = useGameStore((s) => s.rejectOffer);
  const openWindow = transferWindow(career.clock.week);
  const now = nowAbs(career);
  const offers = career.offers.filter((o) => o.status === 'open' || o.status === 'blocked');
  const interest = marketInterest(career);

  return (
    <Card
      title={`Offres reçues (${offers.length})`}
      icon={<Inbox className="h-4 w-4" />}
      action={
        <Badge className={openWindow ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-400'}>
          {openWindow === 'summer' ? "Mercato d'été" : openWindow === 'winter' ? "Mercato d'hiver" : 'Fenêtre fermée'}
        </Badge>
      }
    >
      <p className="mb-3 text-xs text-slate-400">
        Intérêt du marché :{' '}
        <strong className={interest >= 0.8 ? 'text-emerald-300' : interest >= 0.5 ? 'text-amber-300' : 'text-slate-300'}>{interest >= 0.8 ? 'Très fort' : interest >= 0.5 ? 'Modéré' : 'Faible'}</strong>
      </p>
      {offers.length === 0 ? (
        <EmptyState icon={<ArrowRightLeft className="h-6 w-6" />} title="Aucune offre">
          {openWindow ? 'Tes performances et le réseau de ton agent feront venir les clubs.' : 'Les offres arrivent pendant les fenêtres de transferts (et les prolongations en cours de saison).'}
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {offers.map((o) => {
            const c = getClub(o.clubId);
            const lg = getLeague(clubLeagueId(career, c.id));
            const left = weeksBetween(now, o.expires);
            const wageDiff = Math.round(((o.terms.weeklyWage - career.contract.weeklyWage) / Math.max(1, career.contract.weeklyWage)) * 100);
            const warning = o.kind !== 'extension' ? transferWarning(career, o.clubId) : null;
            return (
              <li key={o.id} className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                <div className="flex items-center gap-3">
                  <ClubCrest club={c} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{c.name}</p>
                    <p className="truncate text-xs text-slate-400">
                      {lg.flag} {lg.name}
                    </p>
                  </div>
                  <Badge className={o.kind === 'extension' ? 'bg-sky-500/15 text-sky-300' : o.kind === 'loan' ? 'bg-amber-500/15 text-amber-300' : lg.exotic ? 'bg-yellow-500/20 text-yellow-200' : 'bg-violet-500/15 text-violet-300'}>
                    {o.kind === 'extension' ? 'Prolongation' : o.kind === 'loan' ? 'Prêt' : lg.exotic ? 'Offre XXL' : 'Transfert'}
                  </Badge>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <StatTile
                    label="Salaire"
                    value={formatMoneyShort(o.terms.weeklyWage)}
                    sub={<span className={wageDiff >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{wageDiff >= 0 ? '+' : ''}{wageDiff} %</span>}
                  />
                  <StatTile label="Rôle" value={<span className="text-sm">{o.terms.role}</span>} sub={`~${ROLE_MINUTES[o.terms.role]} % du temps`} />
                  <StatTile label="Prestige" value={c.prestige} sub={`GEN moy. ${c.avgGen}`} tone="text-sky-300" />
                </div>
                <p className="mt-2 text-xs text-slate-400">{o.pitch}</p>
                {warning && <p className="mt-1 text-xs text-pink-300">💔 {warning}</p>}
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                  {o.fee > 0 && <span>Indemnité {formatMoneyShort(o.fee)}</span>}
                  <span>
                    {o.terms.years} an{o.terms.years > 1 ? 's' : ''}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {left <= 0 ? 'Expire cette semaine' : `${left} sem.`}
                  </span>
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button variant={o.status === 'blocked' ? 'secondary' : 'primary'} onClick={() => onNegotiate(o.id)}>
                    {o.status === 'blocked' ? 'Voir le dossier' : 'Négocier'}
                  </Button>
                  <Button variant="secondary" onClick={() => rejectOffer(o.id)} disabled={o.status === 'blocked'}>
                    Refuser
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function AgentPanel() {
  const { career } = useCareerView();
  const { player } = career;
  const agent = getAgent(career.agent);
  const switchAgent = useGameStore((s) => s.switchAgent);
  const changedThisSeason = career.lastAgentChange !== null && Math.floor(career.lastAgentChange / 100) === career.clock.year;
  return (
    <div className="space-y-3 lg:space-y-5">
      <Card title="Mon agent" icon={<Briefcase className="h-4 w-4" />} accent="violet">
        <p className="text-lg font-semibold">{agent.name}</p>
        <p className="text-xs text-violet-300">{agent.title}</p>
        <p className="mt-2 text-xs text-slate-400">{agent.description}</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <StatTile label="Commission" value={`${Math.round(agent.commission * 100)} %`} />
          <StatTile label="Réseau" value={`${agent.network}/100`} tone="text-violet-300" />
          <StatTile label="Clubs" value={`≤ ${agent.maxClubPrestige}`} sub="prestige" />
          <StatTile label="Salaires" value={`×${agent.wageBoost.toFixed(2)}`} />
        </div>
      </Card>
      <Card title="Changer d'agent">
        <ul className="grid gap-2 sm:grid-cols-2">
          {AGENTS.map((a) => {
            const current = a.tier === career.agent;
            const reachable = player.gauges.reputation >= a.minReputation;
            return (
              <li key={a.tier} className={`rounded-xl border p-3 ${current ? 'border-violet-500/50 bg-violet-500/10' : 'border-white/10 bg-slate-950/60'}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{a.title}</p>
                    <p className="truncate text-xs text-slate-400">{a.name}</p>
                  </div>
                  {current ? (
                    <Badge className="bg-violet-500 text-white">Actuel</Badge>
                  ) : reachable ? (
                    <Badge className="bg-emerald-500/15 text-emerald-300">Accessible</Badge>
                  ) : (
                    <Badge className="bg-slate-800 text-slate-400">
                      <Lock className="h-3 w-3" /> Rép. {a.minReputation}
                    </Badge>
                  )}
                </div>
                <p className="mt-2 text-xs tabular-nums text-slate-400">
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
    </div>
  );
}

/** Concurrence au poste : rivaux directs + barres comparatives face au joueur. */
function CompetitionCard() {
  const { career, gen, club } = useCareerView();
  const { player, rivals } = career;
  const myScore = playerHierarchyScore(gen, player.gauges.form, player.relations.coach);
  const sorted = [...rivals].sort((a, b) => (b.injuredWeeks > 0 ? -1 : rivalScore(b)) - (a.injuredWeeks > 0 ? -1 : rivalScore(a)));
  const rank = 1 + rivals.filter((r) => r.injuredWeeks === 0 && rivalScore(r) > myScore).length;
  return (
    <Card title={`Concurrence au poste (${player.position})`} icon={<Users className="h-4 w-4" />} action={<Badge className="bg-slate-800 text-slate-300">{rank}e dans la hiérarchie</Badge>}>
      <div className="mb-3 flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
        <span className={`text-2xl font-black tabular-nums ${genColorClass(gen)}`}>{gen}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-emerald-200">
            {player.firstName} {player.lastName} <span className="text-xs font-normal text-emerald-400">(toi)</span>
          </p>
          <p className="text-xs text-slate-400">
            {player.age} ans · {SQUAD_STATUS_LABELS[player.squadStatus]} · Forme {Math.round(player.gauges.form)}
          </p>
        </div>
      </div>
      {sorted.length === 0 ? (
        <p className="text-sm text-slate-500">Aucun rival direct à ton poste.</p>
      ) : (
        <ul className="space-y-3">
          {sorted.slice(0, 3).map((r) => (
            <li key={r.id} className="rounded-xl bg-slate-950/60 p-3">
              <div className="flex items-center gap-3">
                <span className={`text-xl font-black tabular-nums ${genColorClass(r.gen)}`}>{r.gen}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {r.firstName} {r.lastName}
                  </p>
                  <p className="text-xs text-slate-500">
                    <NationLabel code={r.nationality} short /> <span className="tabular-nums">{r.age} ans</span>
                    {r.injuredWeeks > 0 ? <span className="ml-1 text-rose-400">· Blessé ({r.injuredWeeks} sem.)</span> : <span className="ml-1">· Disponible</span>}
                  </p>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <StatBar label="GEN rival" value={r.gen} max={99} tone="slate" size="sm" />
                  <StatBar label="GEN toi" value={gen} max={99} tone={gen >= r.gen ? 'emerald' : 'rose'} size="sm" />
                </div>
                <div className="space-y-1">
                  <StatBar label="Forme rival" value={r.form} tone="slate" size="sm" />
                  <StatBar label="Forme toi" value={player.gauges.form} tone={player.gauges.form >= r.form ? 'emerald' : 'rose'} size="sm" />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-slate-500">
        {STATUS_PLAYING_TIME[player.squadStatus]}. GEN moyen de {club.shortName} : <strong className="text-slate-300">{club.avgGen}</strong>.
      </p>
    </Card>
  );
}

function TransfersHistory() {
  const { career } = useCareerView();
  if (career.transfers.length === 0) return null;
  return (
    <Card title="Historique des mouvements" icon={<History className="h-4 w-4" />}>
      <ul className="space-y-1 text-sm">
        {[...career.transfers].reverse().map((t, i) => (
          <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-3 py-2">
            <span className="min-w-0 truncate">
              {getClub(t.fromClubId).shortName} → {getClub(t.toClubId).shortName}
              <span className="ml-2 text-xs text-slate-500">
                {t.kind === 'loan' ? 'Prêt' : t.kind === 'return' ? 'Retour de prêt' : t.kind === 'extension' ? 'Prolongation' : 'Transfert'} · {t.season}, S{t.week}
              </span>
            </span>
            <span className="shrink-0 text-xs tabular-nums text-slate-300">{t.fee > 0 ? formatMoneyShort(t.fee) : '—'}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/**
 * Écran 4 — Mercato, contrat & concurrence.
 * Mobile : 4 sous-onglets. PC : contrat + concurrence à gauche (5 col.), offres / agent / négociation à droite (7 col.).
 */
export function MarketTab() {
  const { career } = useCareerView();
  const [tab, setTab] = useState<Tab>('contract');
  const [negotiating, setNegotiating] = useState<string | null>(null);
  const openOffers = career.offers.filter((o) => o.status === 'open').length;
  const right: 'offers' | 'agent' = tab === 'agent' ? 'agent' : 'offers';
  const show = (mobile: boolean, desktop: boolean): string => `${mobile ? '' : 'hidden'} ${desktop ? 'lg:block' : 'lg:hidden'}`;

  return (
    <div className="space-y-3 lg:space-y-5">
      <SubTabs
        className="lg:hidden"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'contract', label: 'Mon Contrat' },
          { id: 'offers', label: 'Offres', badge: openOffers },
          { id: 'agent', label: 'Agent' },
          { id: 'rivals', label: 'Concurrence' },
        ]}
      />
      <div className="grid gap-3 lg:grid-cols-12 lg:items-start lg:gap-5">
        <div className="space-y-3 lg:col-span-5 lg:space-y-5">
          <div className={show(tab === 'contract', true)}>
            <ContractCard />
          </div>
          <div className={show(tab === 'rivals', true)}>
            <CompetitionCard />
          </div>
          <div className={show(tab === 'contract', true)}>
            <ValuationCard />
          </div>
          <div className={show(tab === 'contract', true)}>
            <TransfersHistory />
          </div>
        </div>
        <div className="space-y-3 lg:col-span-7 lg:space-y-5">
          {negotiating ? (
            <NegotiationModal offerId={negotiating} onClose={() => setNegotiating(null)} />
          ) : (
            <>
              <SubTabs
                className="hidden lg:flex"
                value={right}
                onChange={(id) => setTab(id)}
                tabs={[
                  { id: 'offers', label: 'Offres reçues', badge: openOffers },
                  { id: 'agent', label: 'Mon Agent' },
                ]}
              />
              <div className={show(tab === 'offers', right === 'offers')}>
                <OffersList onNegotiate={setNegotiating} />
              </div>
              <div className={show(tab === 'agent', right === 'agent')}>
                <AgentPanel />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
