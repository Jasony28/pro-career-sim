import { useState } from 'react';
import { BadgeDollarSign, Home, Landmark, LineChart, ReceiptText, UserRound, Wallet } from 'lucide-react';
import { useCareerView } from '../../hooks/useCareerView';
import { useGameStore } from '../../store/gameStore';
import { HOUSING, INVESTMENT_PRODUCTS, STAFF } from '../../data/investments';
import { getSponsor } from '../../data/sponsors';
import { formatMoney, formatMoneyShort, weeklyBreakdown } from '../../engine/finance';
import { describeObjective, sponsorProgress } from '../../engine/eventEngine';
import { housingWeeklyCost, netWorth, weeklyPassiveIncome } from '../../engine/wealth';
import { Badge, Card, EmptyState, StatRow } from '../ui/Card';
import { CrisesCard, FoundationCard, PrivateLifeCard } from './PrivateLifePanel';
import { Button } from '../ui/Button';

const KIND_LABEL: Record<string, string> = {
  realEstate: 'Immobilier',
  stocks: 'Bourse',
  startup: 'Start-up',
  brand: 'Marque',
  clubShares: 'Club',
};

function InvestRow({ productId }: { productId: string }) {
  const { career } = useCareerView();
  const investIn = useGameStore((s) => s.investIn);
  const withdrawFrom = useGameStore((s) => s.withdrawFrom);
  const product = INVESTMENT_PRODUCTS.find((p) => p.id === productId);
  const held = career.assets.investments[productId] ?? 0;
  const [amount, setAmount] = useState<number>(product ? Math.max(product.minAmount, 10_000) : 10_000);
  if (!product) return null;
  const locked = career.player.gauges.reputation < product.minReputation || career.player.age < product.minAge;
  return (
    <li className="rounded-xl border border-slate-700/60 bg-slate-900/50 p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{product.name}</p>
          <p className="text-xs text-slate-400">{product.description}</p>
        </div>
        <Badge className="bg-slate-700 text-slate-200">{KIND_LABEL[product.kind]}</Badge>
      </div>
      <p className="mt-2 text-xs text-slate-400">
        Rendement moyen {Math.round(product.expectedYield * 100)} %/an · Risque {product.volatility >= 0.4 ? 'très élevé' : product.volatility >= 0.15 ? 'élevé' : 'faible'} · Minimum {formatMoneyShort(product.minAmount)}
        {product.weeklyIncomeRate > 0 && ` · Loyer ${formatMoney(product.minAmount * product.weeklyIncomeRate)}/sem. par tranche minimale`}
      </p>
      {held > 0 && <p className="mt-1 text-sm text-emerald-300">Investi : {formatMoney(held)}</p>}
      {locked ? (
        <p className="mt-2 text-xs text-amber-300">
          Accessible dès {product.minAge} ans et une réputation de {product.minReputation}.
        </p>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            type="number"
            min={0}
            step={10_000}
            value={amount}
            onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))}
            aria-label={`Montant à investir dans ${product.name}`}
            className="min-h-11 w-36 rounded-lg border border-slate-700 bg-slate-800 px-3 text-sm tabular-nums"
          />
          <Button variant="secondary" onClick={() => investIn(product.id, amount)} disabled={amount <= 0 || amount > career.finances.balance}>
            Investir
          </Button>
          {held > 0 && (
            <Button variant="ghost" onClick={() => withdrawFrom(product.id)}>
              Retirer
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

export function LifeTab() {
  const { career, league } = useCareerView();
  const housingAction = useGameStore((s) => s.housingAction);
  const staffToggle = useGameStore((s) => s.staffToggle);
  const { finances, lifestyle, contract } = career;
  const b = weeklyBreakdown(contract, career.agent, lifestyle, career.assets.ownedHousing);
  const passive = weeklyPassiveIncome(career);
  const worth = netWorth(career);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <PrivateLifeCard />
        <CrisesCard />
      </div>
      <FoundationCard />
      <Card title="Patrimoine" icon={<Wallet className="h-4 w-4" />}>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <p className="text-xs uppercase text-slate-500">Liquidités</p>
            <p className={`text-2xl font-black tabular-nums ${finances.balance < 0 ? 'text-red-400' : 'text-emerald-300'}`}>{formatMoney(finances.balance)}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-slate-500">Patrimoine net</p>
            <p className="text-2xl font-black tabular-nums">{formatMoneyShort(worth)}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-slate-500">Revenus cumulés</p>
            <p className="text-2xl font-black tabular-nums text-slate-300">{formatMoneyShort(finances.totalEarned)}</p>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Budget hebdomadaire" icon={<Landmark className="h-4 w-4" />}>
          <StatRow label="Salaire brut" value={formatMoney(b.gross)} />
          <StatRow label={`Impôts (${league.country}, ${Math.round(b.taxRate * 100)} %)`} value={<span className="text-red-300">−{formatMoney(b.tax)}</span>} />
          <StatRow label={`Commission d'agent (${Math.round(b.agentRate * 100)} %)`} value={<span className="text-red-300">−{formatMoney(b.agentFee)}</span>} />
          <StatRow label="Salaire net" value={formatMoney(b.netSalary)} />
          <StatRow label="Contrats d'image" value={<span className="text-emerald-300">+{formatMoney(passive.sponsors)}</span>} />
          <StatRow label="Loyers perçus" value={<span className="text-emerald-300">+{formatMoney(passive.rent)}</span>} />
          <StatRow label="Logement" value={<span className="text-red-300">−{formatMoney(b.housingCost)}</span>} />
          <StatRow label="Staff privé" value={<span className="text-red-300">−{formatMoney(b.staffCost)}</span>} />
          <StatRow
            label="Épargne nette / semaine"
            value={
              <span className={b.netAfterLifestyle + passive.sponsors + passive.rent >= 0 ? 'text-emerald-300' : 'text-red-400'}>
                {formatMoney(b.netAfterLifestyle + passive.sponsors + passive.rent)}
              </span>
            }
          />
        </Card>

        <Card title="Contrats d'image" icon={<BadgeDollarSign className="h-4 w-4" />}>
          {career.sponsors.length === 0 ? (
            <p className="text-sm text-slate-400">Aucun sponsor. Les marques viendront à toi quand ta réputation grandira (dès 10).</p>
          ) : (
            <ul className="space-y-2">
              {career.sponsors.map((sp) => {
                const def = getSponsor(sp.id);
                if (!def) return null;
                const prog = sponsorProgress(career, sp.id);
                const pct = Math.min(100, (prog.value / prog.target) * 100);
                return (
                  <li key={sp.id} className="rounded-xl bg-slate-900/50 p-3">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold">{def.brand}</p>
                      <span className="text-xs text-slate-400">{formatMoney(def.weeklyPay)}/sem.</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      Objectif : {describeObjective(def.objective)} · bonus {formatMoneyShort(def.bonus)}
                    </p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-700">
                      <div className={`h-full ${prog.achieved ? 'bg-emerald-500' : 'bg-amber-400'}`} style={{ width: `${pct}%` }} />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {prog.value} / {prog.target}
                      {prog.achieved && ' · Objectif atteint !'}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Logement" icon={<Home className="h-4 w-4" />}>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {HOUSING.map((h) => {
            const current = lifestyle.housing === h.id;
            const owned = career.assets.ownedHousing.includes(h.id);
            return (
              <li key={h.id} className={`flex flex-col rounded-xl border p-3 ${current ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-slate-700/60 bg-slate-900/50'}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">{h.name}</p>
                  {current && <Badge className="bg-emerald-500 text-slate-950">Actuel</Badge>}
                  {owned && !current && <Badge className="bg-sky-500/20 text-sky-300">Propriétaire</Badge>}
                </div>
                <p className="mt-1 flex-1 text-xs text-slate-400">{h.description}</p>
                <p className="mt-2 text-xs text-slate-300">
                  {formatMoney(housingWeeklyCost(career, h.id))}/sem.{owned ? ' (entretien)' : ' (loyer)'} · Moral +{h.moraleBonus} · Récup. +{h.recoveryBonus}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {!current && (
                    <Button variant="secondary" onClick={() => housingAction(h.id, 'move')}>
                      {owned ? 'Emménager' : 'Louer'}
                    </Button>
                  )}
                  {h.purchasePrice > 0 && !owned && (
                    <Button variant="ghost" onClick={() => housingAction(h.id, 'buy')} disabled={finances.balance < h.purchasePrice}>
                      Acheter {formatMoneyShort(h.purchasePrice)}
                    </Button>
                  )}
                  {owned && (
                    <Button variant="ghost" onClick={() => housingAction(h.id, 'sell')}>
                      Revendre
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card title="Staff privé" icon={<UserRound className="h-4 w-4" />}>
        <ul className="grid gap-2 sm:grid-cols-3">
          {STAFF.map((s) => {
            const hired = lifestyle.staff.includes(s.id);
            return (
              <li key={s.id} className={`flex flex-col rounded-xl border p-3 ${hired ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-slate-700/60 bg-slate-900/50'}`}>
                <p className="font-semibold">{s.name}</p>
                <p className="mt-1 flex-1 text-xs text-slate-400">{s.description}</p>
                <p className="mt-2 text-xs text-slate-300">{formatMoney(s.weeklyCost)} / semaine</p>
                <Button variant={hired ? 'ghost' : 'secondary'} className="mt-2" onClick={() => staffToggle(s.id)}>
                  {hired ? 'Se séparer' : 'Engager'}
                </Button>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card title="Placements" icon={<LineChart className="h-4 w-4" />}>
        <p className="mb-3 text-xs text-slate-400">Les rendements sont calculés en fin de saison. L'immobilier locatif verse des loyers chaque semaine. Un retrait anticipé entraîne des frais.</p>
        <ul className="grid gap-2 lg:grid-cols-2">
          {INVESTMENT_PRODUCTS.map((p) => (
            <InvestRow key={p.id} productId={p.id} />
          ))}
        </ul>
      </Card>

      <Card title="Dernières transactions" icon={<ReceiptText className="h-4 w-4" />}>
        {finances.transactions.length === 0 ? (
          <EmptyState icon={<ReceiptText className="h-6 w-6" />} title="Aucune transaction" />
        ) : (
          <ul className="divide-y divide-slate-700/50">
            {finances.transactions.map((t, i) => (
              <li key={`${t.season}-${t.week}-${i}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="truncate">{t.label}</p>
                  <p className="text-xs capitalize text-slate-500">
                    {t.category} · {t.season} S{t.week}
                  </p>
                </div>
                <span className={`font-semibold tabular-nums ${t.amount >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                  {t.amount >= 0 ? '+' : ''}
                  {formatMoney(t.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
