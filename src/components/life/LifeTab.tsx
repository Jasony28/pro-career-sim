import { useState } from 'react';
import { BadgeDollarSign, Heart, Home, Landmark, LineChart, ReceiptText, UserRound, Wallet } from 'lucide-react';
import type { StaffDef } from '../../store/types';
import { useCareerView } from '../../hooks/useCareerView';
import { useGameStore } from '../../store/gameStore';
import { HOUSING, INVESTMENT_PRODUCTS, STAFF } from '../../data/investments';
import { getSponsor, SPONSORS } from '../../data/sponsors';
import { formatMoney, formatMoneyShort, weeklyBreakdown } from '../../engine/finance';
import { describeObjective, sponsorProgress } from '../../engine/eventEngine';
import { housingWeeklyCost, netWorth, weeklyPassiveIncome } from '../../engine/wealth';
import { retiredBreakdown } from '../../engine/afterLife';
import { Badge, Card, EmptyState, StatRow, StatTile } from '../ui/Card';
import { Button } from '../ui/Button';
import { StatBar } from '../ui/StatBar';
import { Deck } from '../ui/Deck';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { CrisesCard, FoundationCard } from './PrivateLifePanel';
import { AgendaCard, BusinessCard, CharityCard, FamilyCard, FriendsCard, GarageCard, GiftsCard, ImageCard, MomentsCard, VacationCard, WellbeingCard } from './LifePages';
import { CardStack } from '../ui/CardStack';
import { TeammatesCard } from './TeammatesCard';

const WEEKS_PER_MONTH = 52 / 12;

const KIND_LABEL: Record<string, string> = {
  realEstate: 'Immobilier',
  stocks: 'Bourse',
  startup: 'Start-up',
  brand: 'Marque',
  clubShares: 'Club',
};

/** Bonus permanent lisible d'un membre du staff privé. */
function staffBonus(s: StaffDef): string {
  const e = s.effects;
  const parts: string[] = [];
  if (e.recoveryBonus) parts.push(`+${e.recoveryBonus} énergie / sem.`);
  if (e.progressionMult) parts.push(`+${Math.round((e.progressionMult - 1) * 100)} % progression`);
  if (e.injuryRiskMult) parts.push(`−${Math.round((1 - e.injuryRiskMult) * 100)} % risque blessure`);
  if (e.declineReduction) parts.push('déclin physique atténué');
  if (parts.length === 0 && s.id === 'mental') parts.push('anti burn-out · sortie de crise accélérée');
  return parts.join(' · ');
}

function riskLabel(v: number): { label: string; tone: string } {
  if (v >= 0.4) return { label: 'Très élevé', tone: 'bg-rose-500/15 text-rose-300' };
  if (v >= 0.15) return { label: 'Élevé', tone: 'bg-amber-500/15 text-amber-300' };
  return { label: 'Faible', tone: 'bg-emerald-500/15 text-emerald-300' };
}

function InvestRow({ productId }: { productId: string }) {
  const { career } = useCareerView();
  const investIn = useGameStore((s) => s.investIn);
  const withdrawFrom = useGameStore((s) => s.withdrawFrom);
  const product = INVESTMENT_PRODUCTS.find((p) => p.id === productId);
  const held = career.assets.investments[productId] ?? 0;
  const [amount, setAmount] = useState<number>(product ? Math.max(product.minAmount, 10_000) : 10_000);
  if (!product) return null;
  const locked = career.player.gauges.reputation < product.minReputation || career.player.age < product.minAge;
  const risk = riskLabel(product.volatility);
  return (
    <li className={`rounded-xl border p-3 ${held > 0 ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-white/10 bg-slate-950/60'} ${locked ? 'opacity-60' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">{product.name}</p>
          <p className="text-xs text-slate-400">{product.description}</p>
        </div>
        <Badge className="bg-slate-800 text-slate-300">{KIND_LABEL[product.kind]}</Badge>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <StatTile label="Investi" value={held > 0 ? formatMoneyShort(held) : '—'} tone={held > 0 ? 'text-emerald-300' : 'text-slate-500'} />
        <StatTile label="Rendement" value={`${Math.round(product.expectedYield * 100)} %/an`} />
        <StatTile label="Risque" value={<span className={`rounded-full px-2 text-xs ${risk.tone}`}>{risk.label}</span>} />
      </div>
      <p className="mt-2 text-[11px] text-slate-500">
        Minimum {formatMoneyShort(product.minAmount)}
        {product.weeklyIncomeRate > 0 && ` · Loyer ${formatMoney(product.minAmount * product.weeklyIncomeRate)}/sem. par tranche minimale`}
      </p>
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
            className="min-h-11 w-36 rounded-lg border border-white/10 bg-slate-900 px-3 text-sm tabular-nums"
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

function FinanceKpis() {
  const { career } = useCareerView();
  const { finances, lifestyle, contract } = career;
  const b = career.retired ? retiredBreakdown(career) : weeklyBreakdown(contract, career.agent, lifestyle, career.assets.ownedHousing);
  const passive = weeklyPassiveIncome(career);
  const worth = netWorth(career);
  const income = (b.netSalary + passive.sponsors + passive.rent) * WEEKS_PER_MONTH;
  const expenses = (b.housingCost + b.staffCost) * WEEKS_PER_MONTH;
  const net = income - expenses;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
      <Card title="Solde liquide">
        <p className={`text-2xl font-semibold tabular-nums ${finances.balance < 0 ? 'text-rose-400' : 'text-emerald-300'}`}>{formatMoneyShort(finances.balance)}</p>
      </Card>
      <Card title="Patrimoine total">
        <p className="text-2xl font-semibold tabular-nums">{formatMoneyShort(worth)}</p>
      </Card>
      <Card title="Revenus nets / mois">
        <p className="text-2xl font-semibold tabular-nums text-sky-300">{formatMoneyShort(income)}</p>
        <p className="text-[11px] text-slate-500">{career.retired ? 'après impôts' : 'après impôts & agent'}</p>
      </Card>
      <Card title="Solde mensuel">
        <p className={`text-2xl font-semibold tabular-nums ${net >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
          {net >= 0 ? '+' : ''}
          {formatMoneyShort(net)}
        </p>
        <p className="text-[11px] text-slate-500">dépenses {formatMoneyShort(expenses)}</p>
      </Card>
    </div>
  );
}

function BudgetCard() {
  const { career, league } = useCareerView();
  const b = career.retired ? retiredBreakdown(career) : weeklyBreakdown(career.contract, career.agent, career.lifestyle, career.assets.ownedHousing);
  const passive = weeklyPassiveIncome(career);
  const m = (v: number): string => formatMoney(v * WEEKS_PER_MONTH);
  if (career.retired) {
    const net = b.netAfterLifestyle + passive.rent;
    return (
      <Card title="Budget mensuel" icon={<Landmark className="h-4 w-4" />}>
        <StatRow label="Salaire du métier (brut)" value={m(b.gross)} />
        <StatRow label={`Impôts (${Math.round(b.taxRate * 100)} %)`} value={<span className="text-rose-300">−{m(b.tax)}</span>} />
        <StatRow label="Loyers perçus" value={<span className="text-emerald-300">+{m(passive.rent)}</span>} />
        <StatRow label="Train de vie (logement + staff)" value={<span className="text-rose-300">−{m(b.housingCost + b.staffCost)}</span>} />
        <StatRow label="Solde net" value={<span className={net >= 0 ? 'text-emerald-300' : 'text-rose-400'}>{m(net)}</span>} />
        <p className="mt-2 text-[11px] text-slate-500">Commissions d'agent, bénéfices de tes affaires et revente de club s'ajoutent au fil de l'eau.</p>
      </Card>
    );
  }
  const net = b.netAfterLifestyle + passive.sponsors + passive.rent;
  return (
    <Card title="Budget mensuel" icon={<Landmark className="h-4 w-4" />}>
      <StatRow label="Salaire brut" value={m(b.gross)} />
      <StatRow label={`Impôts (${league.country}, ${Math.round(b.taxRate * 100)} %)`} value={<span className="text-rose-300">−{m(b.tax)}</span>} />
      <StatRow label={`Frais d'agent (${Math.round(b.agentRate * 100)} %)`} value={<span className="text-rose-300">−{m(b.agentFee)}</span>} />
      <StatRow label="Contrats d'image" value={<span className="text-emerald-300">+{m(passive.sponsors)}</span>} />
      <StatRow label="Loyers perçus" value={<span className="text-emerald-300">+{m(passive.rent)}</span>} />
      <StatRow label="Train de vie (logement + staff)" value={<span className="text-rose-300">−{m(b.housingCost + b.staffCost)}</span>} />
      <StatRow label="Solde net" value={<span className={net >= 0 ? 'text-emerald-300' : 'text-rose-400'}>{m(net)}</span>} />
    </Card>
  );
}

function StaffCard() {
  const { career } = useCareerView();
  const staffToggle = useGameStore((s) => s.staffToggle);
  return (
    <Card title="Staff privé" icon={<UserRound className="h-4 w-4" />}>
      <ul className="grid gap-2 sm:grid-cols-2">
        {STAFF.map((s) => {
          const hired = career.lifestyle.staff.includes(s.id);
          return (
            <li key={s.id} className={`flex flex-col rounded-xl border p-3 ${hired ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-white/10 bg-slate-950/60'}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{s.name}</p>
                <span className="text-xs tabular-nums text-slate-400">{formatMoneyShort(s.weeklyCost * WEEKS_PER_MONTH)}/mois</span>
              </div>
              <p className="mt-1 text-xs font-semibold text-emerald-300">{staffBonus(s)}</p>
              <p className="mt-1 flex-1 text-[11px] text-slate-500">{s.description}</p>
              <button
                type="button"
                role="switch"
                aria-checked={hired}
                onClick={() => staffToggle(s.id)}
                className={`mt-2 flex min-h-11 items-center justify-between rounded-xl px-3 text-sm font-semibold ${hired ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-300'}`}
              >
                {hired ? 'Actif' : 'Engager'}
                <span className={`relative h-6 w-10 rounded-full transition-colors ${hired ? 'bg-emerald-500' : 'bg-slate-600'}`}>
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${hired ? 'left-[18px]' : 'left-0.5'}`} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function HousingCard() {
  const { career } = useCareerView();
  const housingAction = useGameStore((s) => s.housingAction);
  return (
    <Card title="Logement" icon={<Home className="h-4 w-4" />}>
      <ul className="grid gap-2 sm:grid-cols-2">
        {HOUSING.map((h) => {
          const current = career.lifestyle.housing === h.id;
          const owned = career.assets.ownedHousing.includes(h.id);
          return (
            <li key={h.id} className={`flex flex-col rounded-xl border p-3 ${current ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-white/10 bg-slate-950/60'}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{h.name}</p>
                {current && <Badge className="bg-emerald-500 text-slate-950">Actuel</Badge>}
                {owned && !current && <Badge className="bg-sky-500/20 text-sky-300">Propriétaire</Badge>}
              </div>
              <p className="mt-1 text-xs font-semibold text-emerald-300">
                Moral +{h.moraleBonus} · Récupération +{h.recoveryBonus}
              </p>
              <p className="mt-1 flex-1 text-[11px] text-slate-500">{h.description}</p>
              <p className="mt-2 text-xs tabular-nums text-slate-300">
                {formatMoneyShort(housingWeeklyCost(career, h.id) * WEEKS_PER_MONTH)}/mois{owned ? ' (entretien)' : ' (loyer)'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {!current && (
                  <Button variant="secondary" onClick={() => housingAction(h.id, 'move')}>
                    {owned ? 'Emménager' : 'Louer'}
                  </Button>
                )}
                {h.purchasePrice > 0 && !owned && (
                  <Button variant="ghost" onClick={() => housingAction(h.id, 'buy')} disabled={career.finances.balance < h.purchasePrice}>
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
  );
}

function TransactionsCard() {
  const { career } = useCareerView();
  const tx = career.finances.transactions;
  return (
    <Card title="Dernières transactions" icon={<ReceiptText className="h-4 w-4" />}>
      {tx.length === 0 ? (
        <EmptyState icon={<ReceiptText className="h-6 w-6" />} title="Aucune transaction" />
      ) : (
        <ul className="scrollbar-thin max-h-96 divide-y divide-white/5 overflow-y-auto">
          {tx.map((t, i) => (
            <li key={`${t.season}-${t.week}-${i}`} className="flex items-center justify-between gap-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="truncate">{t.label}</p>
                <p className="text-xs capitalize text-slate-500">
                  {t.category} · {t.season} S{t.week}
                </p>
              </div>
              <span className={`shrink-0 font-semibold tabular-nums ${t.amount >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                {t.amount >= 0 ? '+' : ''}
                {formatMoney(t.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function InvestmentsCard() {
  return (
    <Card title="Investissements" icon={<LineChart className="h-4 w-4" />}>
      <p className="mb-3 text-xs text-slate-400">Rendements calculés en fin de saison. L'immobilier locatif verse des loyers chaque semaine. Un retrait anticipé entraîne des frais.</p>
      <ul className="space-y-2">
        {INVESTMENT_PRODUCTS.map((p) => (
          <InvestRow key={p.id} productId={p.id} />
        ))}
      </ul>
    </Card>
  );
}

function SponsorsSection() {
  const { career } = useCareerView();
  if (career.retired)
    return (
      <Card title="Contrats d'image" icon={<BadgeDollarSign className="h-4 w-4" />}>
        <p className="text-sm text-slate-400">Ta carrière de joueur est terminée : les marques ne signent plus de contrats d'image avec toi. Ton image publique reste précieuse pour tes affaires, ton métier et ta famille.</p>
      </Card>
    );
  const rep = Math.round(career.player.gauges.reputation);
  const taken = career.sponsors.map((s) => getSponsor(s.id)?.category);
  const reachable = SPONSORS.filter((s) => rep >= s.minReputation && !taken.includes(s.category) && !career.sponsors.some((a) => a.id === s.id));
  const nextTier = SPONSORS.filter((s) => rep < s.minReputation).sort((a, b) => a.minReputation - b.minReputation)[0];
  return (
    <div className="grid gap-3 lg:grid-cols-12 lg:items-start lg:gap-5">
      <div className="lg:col-span-7">
        <Card title={`Contrats actifs (${career.sponsors.length}/3)`} icon={<BadgeDollarSign className="h-4 w-4" />}>
          {career.sponsors.length === 0 ? (
            <EmptyState icon={<BadgeDollarSign className="h-6 w-6" />} title="Aucun sponsor">
              Les marques viendront à toi quand ta réputation grandira (dès 10).
            </EmptyState>
          ) : (
            <ul className="space-y-2">
              {career.sponsors.map((sp) => {
                const def = getSponsor(sp.id);
                if (!def) return null;
                const prog = sponsorProgress(career, sp.id);
                return (
                  <li key={sp.id} className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold">{def.brand}</p>
                        <p className="text-xs capitalize text-slate-500">{def.category}</p>
                      </div>
                      <span className="text-sm font-semibold tabular-nums text-emerald-300">{formatMoneyShort(def.weeklyPay * WEEKS_PER_MONTH)}/mois</span>
                    </div>
                    <div className="mt-3">
                      <StatBar
                        label={`Objectif : ${describeObjective(def.objective)}`}
                        value={prog.value}
                        max={prog.target}
                        tone={prog.achieved ? 'emerald' : 'amber'}
                        display={`${prog.value} / ${prog.target}`}
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Bonus à débloquer : <span className="font-semibold tabular-nums text-amber-300">{formatMoneyShort(def.bonus)}</span>
                      {prog.achieved && <span className="text-emerald-400"> · Objectif atteint !</span>}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
      <div className="lg:col-span-5">
        <Card title="Marques intéressées" icon={<BadgeDollarSign className="h-4 w-4" />} action={<Badge className="bg-violet-500/15 text-violet-300">Réputation {rep}</Badge>}>
          {reachable.length === 0 ? (
            <p className="text-sm text-slate-500">Aucune nouvelle marque à ta portée pour l'instant.</p>
          ) : (
            <ul className="space-y-2">
              {reachable.slice(0, 6).map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/60 p-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{s.brand}</p>
                    <p className="truncate text-[11px] capitalize text-slate-500">
                      {s.category} · {describeObjective(s.objective)}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-300">{formatMoneyShort(s.weeklyPay * WEEKS_PER_MONTH)}/mois</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-slate-500">
            Les marques te contactent d'elles-mêmes (une catégorie par contrat, 3 au maximum).
            {nextTier && ` Prochain palier : ${nextTier.brand} dès ${nextTier.minReputation} de réputation.`}
          </p>
        </Card>
      </div>
    </div>
  );
}

/** Écran Vie : finances, placements, sponsors, vie privée, vestiaire (pages à faire glisser). */
/** Onglet Vie : famille, agenda, finances, patrimoine, image, bien-être et entourage (pages à faire glisser). */
export function LifeTab() {
  const desktop = useIsDesktop();
  if (desktop) {
    return (
      <Deck
        id="life-pc2"
        pages={[
          {
            id: 'family',
            label: 'Famille',
            icon: <Heart className="h-4 w-4" />,
            content: (
              <div className="grid grid-cols-12 items-start gap-5">
                <div className="col-span-7">
                  <FamilyCard />
                </div>
                <div className="col-span-5">
                  <MomentsCard />
                </div>
              </div>
            ),
          },
          {
            id: 'agenda',
            label: 'Agenda',
            content: (
              <div className="grid grid-cols-12 items-start gap-5">
                <div className="col-span-7">
                  <AgendaCard />
                </div>
                <div className="col-span-5">
                  <GiftsCard />
                </div>
              </div>
            ),
          },
          {
            id: 'finances',
            label: 'Finances',
            icon: <Wallet className="h-4 w-4" />,
            content: (
              <div className="flex h-full min-h-0 flex-col gap-5">
                <div className="shrink-0">
                  <FinanceKpis />
                </div>
                <div className="grid min-h-0 flex-1 grid-cols-3 items-start gap-5">
                  <div className="stack-slot h-full min-h-0">
                    <BudgetCard />
                  </div>
                  <div className="stack-slot h-full min-h-0">
                    <InvestmentsCard />
                  </div>
                  <div className="stack-slot h-full min-h-0">
                    <TransactionsCard />
                  </div>
                </div>
              </div>
            ),
          },
          {
            id: 'assets',
            label: 'Patrimoine',
            icon: <Home className="h-4 w-4" />,
            content: (
              <div className="grid grid-cols-3 items-start gap-5">
                <div className="space-y-5">
                  <HousingCard />
                  <StaffCard />
                </div>
                <div className="space-y-5">
                  <GarageCard />
                  <VacationCard />
                </div>
                <BusinessCard />
              </div>
            ),
          },
          {
            id: 'image',
            label: 'Image',
            icon: <BadgeDollarSign className="h-4 w-4" />,
            content: (
              <div className="grid grid-cols-12 items-start gap-5">
                <div className="col-span-4">
                  <ImageCard />
                </div>
                <div className="col-span-8">
                  <SponsorsSection />
                </div>
              </div>
            ),
          },
          {
            id: 'wellbeing',
            label: 'Bien-être',
            content: (
              <div className="grid grid-cols-2 items-start gap-5">
                <WellbeingCard />
                <CrisesCard />
              </div>
            ),
          },
          {
            id: 'circle',
            label: 'Entourage',
            content: (
              <div className="grid grid-cols-2 items-start gap-5">
                <div className="space-y-5">
                  <FriendsCard />
                  <TeammatesCard />
                </div>
                <div className="space-y-5">
                  <CharityCard />
                  <FoundationCard />
                </div>
              </div>
            ),
          },
        ]}
      />
    );
  }
  return (
    <Deck
      id="life2"
      pages={[
        {
          id: 'family',
          label: 'Famille',
          content: (
            <CardStack labels={['Famille', 'Moments']}>
              <FamilyCard />
              <MomentsCard />
            </CardStack>
          ),
        },
        {
          id: 'agenda',
          label: 'Agenda',
          content: (
            <CardStack labels={['Agenda', 'Cadeaux']}>
              <AgendaCard />
              <GiftsCard />
            </CardStack>
          ),
        },
        {
          id: 'finances',
          label: 'Finances',
          content: (
            <div className="space-y-3">
              <FinanceKpis />
              <CardStack labels={['Budget', 'Placements', 'Transactions']}>
                <BudgetCard />
                <InvestmentsCard />
                <TransactionsCard />
              </CardStack>
            </div>
          ),
        },
        {
          id: 'assets',
          label: 'Patrimoine',
          content: (
            <CardStack labels={['Logement', 'Staff', 'Garage', 'Vacances', 'Affaires']}>
              <HousingCard />
              <StaffCard />
              <GarageCard />
              <VacationCard />
              <BusinessCard />
            </CardStack>
          ),
        },
        {
          id: 'image',
          label: 'Image',
          content: (
            <div className="space-y-3">
              <ImageCard />
              <SponsorsSection />
            </div>
          ),
        },
        {
          id: 'wellbeing',
          label: 'Bien-être',
          content: (
            <CardStack labels={['Bien-être', 'Crises']}>
              <WellbeingCard />
              <CrisesCard />
            </CardStack>
          ),
        },
        {
          id: 'circle',
          label: 'Entourage',
          content: (
            <CardStack labels={['Amis', 'Vestiaire', 'Dons', 'Académie']}>
              <FriendsCard />
              <TeammatesCard />
              <CharityCard />
              <FoundationCard />
            </CardStack>
          ),
        },
      ]}
    />
  );
}
