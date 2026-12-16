import { useState } from 'react';
import { ArrowLeftRight, ArrowRight, FileSignature, Handshake, Inbox, MoreHorizontal, Newspaper, Plane, Search, Users, Wallet } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, MgmtClub, MgmtMarketPlayer, MgmtPlayer, TransferNews } from '../../store/types';
import { potentialEstimate } from '../../engine/coachCareer';
import { playerValue } from '../../engine/management';
import {
  acceptCounter,
  canLoanOut,
  cancelNegotiation,
  contractChance,
  type ContractRole,
  isListed,
  loanOutPlayer,
  offerContract,
  offerFee,
  quickSaleFee,
  quickSell,
  releaseCost,
  releasePlayer,
  respondBid,
  ROLE_LABEL,
  SQUAD_MAX,
  SQUAD_MIN,
  startNegotiation,
  toggleListedPlayer,
  wageBill,
  windowInfo,
} from '../../engine/transfers';
import { getClub } from '../../data/clubs';
import { getPositionInfo } from '../../engine/progression';
import { formatMoneyShort } from '../../engine/finance';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { ActionPill } from '../ui/ActionPill';
import { Badge, Card, EmptyState, StatTile } from '../ui/Card';
import { Button } from '../ui/Button';
import { BottomSheet } from '../ui/BottomSheet';
import { ClubCrest } from '../ui/ClubCrest';
import { Column, Columns, Deck, Page } from '../ui/Deck';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { GRADE_CLASS, ScoutingCard } from './CoachScouting';
import { RenewalSheet } from './CoachContracts';

/** Fenêtre de transferts ouverte ? (semaines 1–4 et autour de la mi-saison) */
export function transferWindow(ac: AfterCareerState): boolean {
  return windowInfo(ac).open;
}

type Group = 'all' | 'GK' | 'DEF' | 'MIL' | 'ATT';
const GROUPS: Array<{ id: Group; label: string }> = [
  { id: 'all', label: 'Tous' },
  { id: 'GK', label: 'Gardiens' },
  { id: 'DEF', label: 'Défense' },
  { id: 'MIL', label: 'Milieu' },
  { id: 'ATT', label: 'Attaque' },
];

type Source = 'all' | 'club' | 'free' | 'loan';
const SOURCES: Array<{ id: Source; label: string }> = [
  { id: 'all', label: 'Toutes origines' },
  { id: 'club', label: 'Sous contrat' },
  { id: 'free', label: 'Libres' },
  { id: 'loan', label: 'Prêts' },
];

function sourceOf(p: MgmtMarketPlayer): Source {
  return p.clubId === null || p.clubId === undefined ? 'free' : p.loan ? 'loan' : 'club';
}

function safeClub(id: string | null | undefined) {
  if (!id) return null;
  try {
    return getClub(id);
  } catch {
    return null;
  }
}

function Crest({ id, size = 22 }: { id: string | null | undefined; size?: number }) {
  const c = safeClub(id);
  if (!c)
    return (
      <span className="inline-flex shrink-0 items-center justify-center rounded-md bg-slate-800 text-[9px] font-bold text-slate-400" style={{ width: size, height: size }}>
        —
      </span>
    );
  return <ClubCrest club={c} size={size} />;
}

function WindowBadge({ ac }: { ac: AfterCareerState }) {
  const w = windowInfo(ac);
  if (w.deadline) return <Badge className="animate-pulse bg-rose-500/20 text-rose-200">Dernier jour</Badge>;
  return <Badge className={w.open ? 'bg-emerald-500/20 text-emerald-200' : 'bg-slate-800 text-slate-400'}>{w.open ? `Ouvert · fin S${w.closes}` : 'Fermé'}</Badge>;
}

// ---------------------------------------------------------------------------
// En-tête : budget, masse salariale, effectif
// ---------------------------------------------------------------------------

function MercatoSummary({ ac, club }: { ac: AfterCareerState; club: MgmtClub }) {
  const m = ac.mercato;
  const w = windowInfo(ac);
  const bill = wageBill(club);
  const cap = m?.wageBudget || bill;
  const ratio = cap > 0 ? Math.min(1, bill / cap) : 1;
  const bids = m?.bids.length ?? 0;
  return (
    <Card title={w.open ? w.label : 'Mercato fermé'} icon={<Wallet className="h-4 w-4" />} action={<WindowBadge ac={ac} />}>
      {!w.open && <p className="mb-2 text-xs text-slate-400">{w.label}. Tu peux déjà lister des joueurs.</p>}
      <div className="grid grid-cols-3 gap-2">
        <StatTile label="Budget" value={formatMoneyShort(club.budget)} tone="text-emerald-300" />
        <StatTile label="Effectif" value={`${club.squad.length}/${SQUAD_MAX}`} sub={`min. ${SQUAD_MIN}`} />
        <StatTile label="Offres" value={bids} tone={bids > 0 ? 'text-amber-300' : 'text-slate-100'} />
      </div>
      <div className="mt-2.5">
        <div className="mb-1 flex items-baseline justify-between text-xs">
          <span className="text-slate-400">Masse salariale</span>
          <span className="tabular-nums">
            <b className={ratio >= 0.97 ? 'text-rose-300' : 'text-slate-100'}>{formatMoneyShort(bill)}</b>
            <span className="text-slate-500"> / {formatMoneyShort(cap)} par sem.</span>
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-800" role="meter" aria-valuemin={0} aria-valuemax={cap} aria-valuenow={bill} aria-label="Masse salariale">
          <div className={`h-full rounded-full ${ratio >= 0.97 ? 'bg-rose-400' : ratio >= 0.85 ? 'bg-amber-400' : 'bg-emerald-400'}`} style={{ width: `${Math.round(ratio * 100)}%` }} />
        </div>
        <p className="mt-1 text-[11px] text-slate-500">Marge : {formatMoneyShort(Math.max(0, cap - bill))}/sem. Le président relève le plafond si tu atteins tes objectifs.</p>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Recrutement
// ---------------------------------------------------------------------------

function PriceTag({ p }: { p: MgmtMarketPlayer }) {
  const s = sourceOf(p);
  if (s === 'free') return <Badge className="bg-sky-500/15 text-sky-200">Libre</Badge>;
  if (s === 'loan') return <Badge className="bg-violet-500/15 text-violet-200">Prêt · {formatMoneyShort(p.fee)}</Badge>;
  return <span className="text-sm font-bold tabular-nums text-emerald-300">{formatMoneyShort(p.fee)}</span>;
}

function BuyCard({ ac, club, fill }: { ac: AfterCareerState; club: MgmtClub; fill?: boolean }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const [group, setGroup] = useState<Group>('all');
  const [source, setSource] = useState<Source>('all');
  const w = windowInfo(ac);
  const m = ac.mercato;
  const list = club.market.filter((p) => (group === 'all' || getPositionInfo(p.position).group === group) && (source === 'all' || sourceOf(p) === source));
  const depth = (g: Group) => club.squad.filter((p) => getPositionInfo(p.position).group === g).length;
  return (
    <Card title={`Cibles du recrutement (${club.market.length})`} icon={<Search className="h-4 w-4" />} fill={fill}>
      <div className="no-scrollbar -mx-1 mb-1.5 flex gap-1.5 overflow-x-auto px-1">
        {GROUPS.map((g) => (
          <ActionPill key={g.id} active={group === g.id} onClick={() => setGroup(g.id)}>
            {g.label}
            {g.id !== 'all' && <span className="text-[10px] opacity-70">({depth(g.id)})</span>}
          </ActionPill>
        ))}
      </div>
      <div className="no-scrollbar -mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1">
        {SOURCES.map((s) => (
          <ActionPill key={s.id} active={source === s.id} onClick={() => setSource(s.id)}>
            {s.label}
          </ActionPill>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="text-sm text-slate-400">Aucun joueur ne correspond. La liste se renouvelle à chaque ouverture du mercato.</p>
      ) : (
        <ul className="space-y-1.5">
          {list.map((p) => {
            const [lo, hi] = potentialEstimate(ac, p);
            const broken = !!m?.brokenOff.includes(p.id);
            const from = safeClub(p.clubId);
            const nego = (
              <Button
                variant={broken ? 'ghost' : 'primary'}
                className="min-h-9 shrink-0 px-3 text-xs"
                icon={<Handshake className="h-3.5 w-3.5" />}
                disabled={!w.open || broken || club.squad.length >= SQUAD_MAX}
                onClick={() => act((c, rng) => startNegotiation(c, p.id, rng))}
              >
                {broken ? 'Rompu' : 'Négocier'}
              </Button>
            );
            return (
              <li key={p.id} className="rounded-xl bg-slate-950/60 px-2.5 py-2 text-sm">
                <div className="flex items-center gap-2">
                  <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate font-medium">
                      {p.report && <Badge className={GRADE_CLASS[p.report.grade]}>{p.report.grade}</Badge>}
                      <span className="truncate">{p.name}</span>
                    </p>
                    <p className="flex items-center gap-1 truncate text-[11px] tabular-nums text-slate-500">
                      {from && <Crest id={p.clubId} size={14} />}
                      <span className="truncate">
                        {from ? from.shortName : 'Sans club'} · {p.age} ans · pot. {lo === hi ? lo : `${lo}–${hi}`}
                      </span>
                    </p>
                    {p.report && <p className="truncate text-[11px] italic text-slate-400">« {p.report.note} »</p>}
                  </div>
                  <div className="hidden w-24 shrink-0 text-right sm:block">
                    <PriceTag p={p} />
                  </div>
                  <span className="w-8 text-right text-base font-black tabular-nums">{p.gen}</span>
                  <div className="hidden sm:block">{nego}</div>
                </div>
                <div className="mt-1.5 flex items-center gap-2 pl-11 sm:hidden">
                  <div className="min-w-0 flex-1">
                    <PriceTag p={p} />
                  </div>
                  {nego}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-2 text-xs text-slate-500">Deux étapes : l'indemnité avec son club, puis le contrat avec le joueur. Les libres demandent une prime à la signature ; les prêtés repartent en fin de saison.</p>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Négociation
// ---------------------------------------------------------------------------

const TONE: Record<'good' | 'bad' | 'neutral', string> = {
  good: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100',
  bad: 'border-rose-500/30 bg-rose-500/10 text-rose-100',
  neutral: 'border-white/10 bg-slate-950/60 text-slate-200',
};

function Patience({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center gap-1" aria-label={`Patience : ${n} sur 3`} title="Patience de ton interlocuteur">
      {[0, 1, 2].map((i) => (
        <span key={i} className={`h-2 w-2 rounded-full ${i < n ? 'bg-amber-300' : 'bg-slate-700'}`} />
      ))}
    </span>
  );
}

function NegotiationSheet({ ac, club }: { ac: AfterCareerState; club: MgmtClub }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const neg = ac.mercato?.negotiation ?? null;
  const p = neg ? club.market.find((x) => x.id === neg.playerId) : undefined;
  const [wageF, setWageF] = useState(1);
  const [years, setYears] = useState(3);
  const [role, setRole] = useState<ContractRole>('rotation');
  if (!neg || !p) return null;
  const from = safeClub(p.clubId);
  const close = () => act((c) => cancelNegotiation(c));
  const wage = Math.round((neg.wageAsk * wageF * (p.loan ? 0.5 : 1)) / 10) * 10;
  const chance = contractChance(ac, p, wageF, role);
  const bill = wageBill(club);
  const cap = ac.mercato?.wageBudget || bill;
  const overCap = bill + wage > cap;
  const bonus = p.clubId ? 0 : wage * 4;
  const chanceTone = chance >= 0.65 ? 'text-emerald-300' : chance >= 0.4 ? 'text-amber-300' : 'text-rose-300';
  return (
    <BottomSheet
      open
      onClose={close}
      title={`Négociation : ${p.name}`}
      maxWidth="sm:max-w-lg"
      footer={
        <Button variant="ghost" block onClick={close}>
          Abandonner les discussions
        </Button>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center gap-3 rounded-xl bg-slate-950/60 p-2.5">
          <Crest id={p.clubId} size={36} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{p.name}</p>
            <p className="text-xs text-slate-400">
              {p.position} · {p.age} ans · {from ? from.name : 'Libre'}
              {p.loan ? ' · prêt' : ''}
            </p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-black tabular-nums">{p.gen}</p>
            <p className="text-[10px] uppercase tracking-wider text-slate-500">GEN</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className={neg.stage === 'fee' ? 'text-emerald-300' : 'text-slate-500'}>
            1. Indemnité{neg.stage !== 'fee' ? ` ✓${neg.fee > 0 ? ` ${formatMoneyShort(neg.fee)}` : ''}` : ''}
          </span>
          <ArrowRight className="h-3 w-3 text-slate-600" />
          <span className={neg.stage === 'contract' ? 'text-emerald-300' : 'text-slate-500'}>2. Contrat</span>
          <span className="ml-auto">
            <Patience n={neg.patience} />
          </span>
        </div>
        <p className={`rounded-xl border px-3 py-2 text-sm ${TONE[neg.tone]}`} role="status">
          {neg.message}
        </p>
        {neg.stage === 'fee' ? (
          <div className="space-y-2">
            <p className="text-xs text-slate-400">
              Prix demandé : <b className="text-slate-100">{formatMoneyShort(neg.asking)}</b> · ton budget {formatMoneyShort(club.budget)}
            </p>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {[0.75, 0.85, 0.95, 1].map((f) => (
                <Button key={f} variant={f === 1 ? 'primary' : 'secondary'} className="min-h-12 px-2 text-xs" disabled={neg.asking * f > club.budget} onClick={() => act((c, rng) => offerFee(c, f, rng))}>
                  <span className="flex flex-col items-center leading-tight">
                    <span className="text-[10px] font-medium opacity-80">{f === 1 ? 'Prix demandé' : `Offre −${Math.round((1 - f) * 100)} %`}</span>
                    <span className="tabular-nums">{formatMoneyShort(neg.asking * f)}</span>
                  </span>
                </Button>
              ))}
            </div>
            {neg.counter !== null && (
              <Button block disabled={neg.counter > club.budget} onClick={() => act((c) => acceptCounter(c))}>
                Accepter la contre-proposition · {formatMoneyShort(neg.counter)}
              </Button>
            )}
            <p className="text-[11px] text-slate-500">Chaque refus entame la patience du vendeur. À zéro, il rompt et relève son prix.</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div>
              <p className="mb-1 text-xs text-slate-400">
                Salaire réclamé : <b className="text-slate-100">{formatMoneyShort(neg.wageAsk * (p.loan ? 0.5 : 1))}/sem.</b>
                {p.loan && <span className="text-slate-500"> (son club paie l'autre moitié)</span>}
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {[0.9, 1, 1.15, 1.3].map((f) => (
                  <ActionPill key={f} active={wageF === f} onClick={() => setWageF(f)}>
                    {f === 1 ? 'Demandé' : f < 1 ? '−10 %' : `+${Math.round((f - 1) * 100)} %`}
                  </ActionPill>
                ))}
              </div>
            </div>
            {!p.loan && (
              <div>
                <p className="mb-1 text-xs text-slate-400">Durée</p>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((y) => (
                    <ActionPill key={y} active={years === y} onClick={() => setYears(y)}>
                      {y} an{y > 1 ? 's' : ''}
                    </ActionPill>
                  ))}
                </div>
              </div>
            )}
            <div>
              <p className="mb-1 text-xs text-slate-400">Rôle promis</p>
              <div className="grid grid-cols-3 gap-1.5">
                {(['starter', 'rotation', 'prospect'] as const).map((r) => (
                  <ActionPill key={r} active={role === r} onClick={() => setRole(r)}>
                    {ROLE_LABEL[r]}
                  </ActionPill>
                ))}
              </div>
              {role === 'starter' && <p className="mt-1 text-[11px] text-amber-300">Promesse : il devra jouer les prochains matchs, sinon son moral chutera.</p>}
            </div>
            <div className="rounded-xl bg-slate-950/60 p-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-400">Salaire proposé</span>
                <b className="tabular-nums">{formatMoneyShort(wage)}/sem.</b>
              </div>
              {bonus > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Prime à la signature</span>
                  <b className="tabular-nums">{formatMoneyShort(bonus)}</b>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-400">Masse après signature</span>
                <b className={`tabular-nums ${overCap ? 'text-rose-300' : ''}`}>
                  {formatMoneyShort(bill + wage)} / {formatMoneyShort(cap)}
                </b>
              </div>
              <div className="mt-2">
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-slate-400">Chances qu'il accepte</span>
                  <b className={chanceTone}>{Math.round(chance * 100)} %</b>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div className={`h-full ${chance >= 0.65 ? 'bg-emerald-400' : chance >= 0.4 ? 'bg-amber-400' : 'bg-rose-400'}`} style={{ width: `${Math.round(chance * 100)}%` }} />
                </div>
              </div>
            </div>
            <Button block icon={<FileSignature className="h-4 w-4" />} disabled={overCap} onClick={() => act((c, rng) => offerContract(c, wageF, years, role, rng))}>
              {overCap ? 'Masse salariale dépassée' : 'Proposer le contrat'}
            </Button>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

// ---------------------------------------------------------------------------
// Offres reçues
// ---------------------------------------------------------------------------

function BidsCard({ ac, club, fill }: { ac: AfterCareerState; club: MgmtClub; fill?: boolean }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const bids = ac.mercato?.bids ?? [];
  return (
    <Card title={`Offres reçues${bids.length ? ` (${bids.length})` : ''}`} icon={<Inbox className="h-4 w-4" />} accent={bids.length > 0 ? 'amber' : undefined} fill={fill}>
      {bids.length === 0 ? (
        <EmptyState icon={<Inbox className="h-6 w-6" />} title="Aucune offre">
          {windowInfo(ac).open ? 'Les clubs se manifestent au fil des semaines. Liste un joueur pour attirer des acheteurs.' : 'Les offres arrivent pendant les fenêtres de transferts.'}
        </EmptyState>
      ) : (
        <ul className="space-y-1.5">
          {bids.map((b) => {
            const p = club.squad.find((x) => x.id === b.playerId);
            if (!p) return null;
            const buyer = safeClub(b.clubId);
            const value = playerValue(p.gen, p.age);
            const diff = Math.round((b.fee / Math.max(1, value) - 1) * 100);
            return (
              <li key={b.id} className="rounded-xl bg-slate-950/60 px-2.5 py-2 text-sm">
                <div className="flex items-center gap-2">
                  <Crest id={b.clubId} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {buyer?.name ?? '?'} <span className="text-slate-500">pour</span> {p.name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {p.position} · GEN {p.gen} · {p.age} ans · expire S{b.until}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-black tabular-nums text-emerald-300">{formatMoneyShort(b.fee)}</p>
                    <p className={`text-[10px] tabular-nums ${diff >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {diff >= 0 ? '+' : ''}
                      {diff} % valeur
                    </p>
                  </div>
                </div>
                {(b.wantsMove || isListed(ac, p.id)) && <p className="mt-1 pl-9 text-[11px] text-amber-300">{b.wantsMove ? `${p.name} rêve de ce club : un refus le blessera.` : 'Joueur placé sur la liste des transferts.'}</p>}
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  <Button className="min-h-9 px-2 text-xs" disabled={club.squad.length <= SQUAD_MIN} onClick={() => act((c, rng) => respondBid(c, b.id, 'accept', rng))}>
                    Accepter
                  </Button>
                  <Button variant="secondary" className="min-h-9 px-2 text-xs" disabled={b.countered} onClick={() => act((c, rng) => respondBid(c, b.id, 'counter', rng))}>
                    {b.countered ? 'Relancé' : '+20 %'}
                  </Button>
                  <Button variant="danger" className="min-h-9 px-2 text-xs" onClick={() => act((c, rng) => respondBid(c, b.id, 'refuse', rng))}>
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

// ---------------------------------------------------------------------------
// Mon effectif : liste, vente express, prêt, résiliation
// ---------------------------------------------------------------------------

type PlayerAction = { kind: 'sell' | 'release'; id: string };

function SquadCard({ ac, club, fill }: { ac: AfterCareerState; club: MgmtClub; fill?: boolean }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const [menu, setMenu] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<PlayerAction | null>(null);
  const w = windowInfo(ac);
  const youth = !!ac.league?.youth;
  const sel = menu ? club.squad.find((p) => p.id === menu) : undefined;
  const target = confirm ? club.squad.find((p) => p.id === confirm.id) : undefined;
  return (
    <Card title={`Mon effectif (${club.squad.length})`} icon={<ArrowLeftRight className="h-4 w-4" />} fill={fill}>
      <ul className="space-y-1">
        {[...club.squad]
          .sort((a, b) => b.gen - a.gen)
          .map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-sm">
              <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate font-medium">
                  <span className="truncate">{p.name}</span>
                  {isListed(ac, p.id) && <Badge className="bg-amber-500/15 text-amber-200">Listé</Badge>}
                  {p.loanFrom && <Badge className="bg-violet-500/15 text-violet-200">Prêté</Badge>}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {p.age} ans · ~{formatMoneyShort(playerValue(p.gen, p.age) * (youth ? 0.15 : 1))} · {p.loanFrom ? `prêt de ${safeClub(p.loanFrom)?.shortName ?? '?'}` : `contrat ${p.contractYears} an(s)`}
                </p>
              </div>
              <span className="w-8 text-right font-black tabular-nums">{p.gen}</span>
              <Button variant="secondary" className="min-h-9 shrink-0 px-2.5 text-xs" icon={<MoreHorizontal className="h-4 w-4" />} aria-label={`Gérer ${p.name}`} disabled={!!p.loanFrom} onClick={() => setMenu(p.id)}>
                <span className="hidden sm:inline">Gérer</span>
              </Button>
            </li>
          ))}
      </ul>
      <BottomSheet open={!!sel} onClose={() => setMenu(null)} title={sel?.name} maxWidth="sm:max-w-md">
        {sel && (
          <div className="space-y-2">
            <p className="text-xs text-slate-400">
              {sel.position} · GEN {sel.gen} · {sel.age} ans · {formatMoneyShort(sel.weeklyWage)}/sem. · moral {Math.round(sel.morale)}
            </p>
            <Button
              block
              variant="secondary"
              onClick={() => {
                setMenu(null);
                act((c) => toggleListedPlayer(c, sel.id));
              }}
            >
              {isListed(ac, sel.id) ? 'Retirer de la liste des transferts' : 'Placer sur la liste des transferts'}
            </Button>
            <Button
              block
              variant="secondary"
              icon={<Plane className="h-4 w-4" />}
              disabled={!canLoanOut(ac, sel)}
              onClick={() => {
                setMenu(null);
                act((c, rng) => loanOutPlayer(c, sel.id, rng));
              }}
            >
              Prêter jusqu'à la fin de saison
            </Button>
            {!canLoanOut(ac, sel) && <p className="text-[11px] text-slate-500">Prêt possible pendant le mercato, pour les 23 ans et moins, si l'effectif garde 19 joueurs.</p>}
            <Button
              block
              variant="secondary"
              disabled={!w.open || club.squad.length <= SQUAD_MIN}
              onClick={() => {
                setMenu(null);
                setConfirm({ kind: 'sell', id: sel.id });
              }}
            >
              Vente express · {formatMoneyShort(quickSaleFee(sel, youth))}
            </Button>
            <Button
              block
              variant="danger"
              disabled={club.squad.length <= SQUAD_MIN}
              onClick={() => {
                setMenu(null);
                setConfirm({ kind: 'release', id: sel.id });
              }}
            >
              Résilier le contrat · {formatMoneyShort(releaseCost(ac, sel))}
            </Button>
          </div>
        )}
      </BottomSheet>
      <ConfirmDialog
        open={!!target}
        title={target ? (confirm?.kind === 'sell' ? `Vendre ${target.name} tout de suite ?` : `Résilier le contrat de ${target.name} ?`) : ''}
        confirmLabel={confirm?.kind === 'sell' ? 'Vendre' : 'Résilier'}
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const a = confirm;
          setConfirm(null);
          if (a?.kind === 'sell') act((c) => quickSell(c, a.id));
          else if (a) act((c) => releasePlayer(c, a.id));
        }}
      >
        {target && confirm?.kind === 'sell' && <>Vente immédiate à prix bradé : {formatMoneyShort(quickSaleFee(target, youth))} (environ 72 % de sa valeur). Lister le joueur rapporte souvent plus, mais prend du temps.</>}
        {target && confirm?.kind === 'release' && <>Tu verses {formatMoneyShort(releaseCost(ac, target))} d'indemnité et libères {formatMoneyShort(target.weeklyWage)}/sem. de masse salariale.</>}
      </ConfirmDialog>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Contrats et prêts
// ---------------------------------------------------------------------------

function ContractsCard({ ac, club, fill }: { ac: AfterCareerState; club: MgmtClub; fill?: boolean }) {
  const [sel, setSel] = useState<MgmtPlayer | null>(null);
  const expiring = [...club.squad].filter((p) => p.contractYears <= 2 && !p.loanFrom).sort((a, b) => a.contractYears - b.contractYears || b.gen - a.gen);
  return (
    <Card title="Contrats à prolonger" icon={<FileSignature className="h-4 w-4" />} fill={fill}>
      {expiring.length === 0 ? (
        <EmptyState icon={<Users className="h-6 w-6" />} title="Aucun contrat à renouveler" />
      ) : (
        <ul className="space-y-1">
          {expiring.map((p) => (
            <li key={p.id} className="rounded-lg bg-slate-950/60 px-2.5 py-2 text-sm">
              <div className="flex items-center gap-2">
                <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
                <p className="min-w-0 flex-1 truncate font-medium">{p.name}</p>
                <span className="shrink-0 font-black tabular-nums">{p.gen}</span>
              </div>
              <div className="mt-1 flex items-center gap-2 pl-11">
                <p className={`min-w-0 flex-1 text-[11px] leading-snug ${p.contractYears <= 1 ? 'text-rose-300' : 'text-slate-500'}`}>
                  {p.contractYears} an(s) · moral {Math.round(p.morale)} · {formatMoneyShort(p.weeklyWage)}/sem.
                  {p.leaving && <span className="block text-amber-300">Part en fin de saison</span>}
                </p>
                <Button variant="secondary" className="min-h-8 shrink-0 px-2.5 text-xs" disabled={p.contractYears > 2} onClick={() => setSel(p)}>
                  Négocier
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-slate-500">Négocie salaire, durée et statut avec son agent. Un joueur heureux, formé au club ou bien payé signe plus volontiers ; sans accord, il peut partir libre en fin de contrat.</p>
      <RenewalSheet ac={ac} player={sel} onClose={() => setSel(null)} />
    </Card>
  );
}

function LoansCard({ ac, club, fill }: { ac: AfterCareerState; club: MgmtClub; fill?: boolean }) {
  const out = ac.mercato?.loansOut ?? [];
  const inn = club.squad.filter((p) => p.loanFrom);
  return (
    <Card title="Prêts" icon={<Plane className="h-4 w-4" />} fill={fill}>
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Prêtés ailleurs ({out.length})</p>
      {out.length === 0 ? (
        <p className="mb-2 text-sm text-slate-400">Aucun. Prête un jeune pour qu'il joue : il reviendra plus fort s'il trouve du temps de jeu.</p>
      ) : (
        <ul className="mb-2 space-y-1">
          {out.map((l) => {
            const fit = l.level >= l.player.gen - 3 && l.level <= l.player.gen + 6;
            return (
              <li key={l.player.id} className="flex items-center gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-sm">
                <Crest id={l.clubId} size={22} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{l.player.name}</p>
                  <p className="truncate text-[11px] text-slate-500">
                    {l.player.position} · {l.player.age} ans · {safeClub(l.clubId)?.shortName}
                  </p>
                </div>
                <Badge className={fit ? 'bg-emerald-500/15 text-emerald-200' : 'bg-slate-800 text-slate-400'}>{fit ? 'Joue' : 'Peu utilisé'}</Badge>
                <span className="w-7 text-right font-black tabular-nums">{l.player.gen}</span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Prêtés chez toi ({inn.length})</p>
      {inn.length === 0 ? (
        <p className="text-sm text-slate-400">Aucun. Un prêt renforce l'effectif pour une saison à moindre coût.</p>
      ) : (
        <ul className="space-y-1">
          {inn.map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-sm">
              <Crest id={p.loanFrom} size={22} />
              <p className="min-w-0 flex-1 truncate font-medium">{p.name}</p>
              <span className="text-[11px] text-slate-500">{p.position}</span>
              <span className="w-7 text-right font-black tabular-nums">{p.gen}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Actualité
// ---------------------------------------------------------------------------

const KIND_LABEL: Record<TransferNews['kind'], string> = { transfer: '', loan: 'Prêt', free: 'Libre', return: 'Retour' };

function NewsCard({ ac, fill }: { ac: AfterCareerState; fill?: boolean }) {
  const [mine, setMine] = useState(false);
  const all = [...(ac.mercato?.news ?? [])].reverse();
  const list = mine ? all.filter((n) => n.mine) : all;
  return (
    <Card
      title="Actualité du mercato"
      icon={<Newspaper className="h-4 w-4" />}
      fill={fill}
      action={
        <div className="flex gap-1">
          <ActionPill active={!mine} onClick={() => setMine(false)}>
            Tous
          </ActionPill>
          <ActionPill active={mine} onClick={() => setMine(true)}>
            Les miens
          </ActionPill>
        </div>
      }
    >
      {list.length === 0 ? (
        <EmptyState icon={<Newspaper className="h-6 w-6" />} title="Rien pour l'instant">
          Les mouvements des clubs apparaissent ici pendant les fenêtres.
        </EmptyState>
      ) : (
        <ul className="space-y-1">
          {list.slice(0, 60).map((n, i) => (
            <li key={`${n.y}-${n.w}-${n.name}-${i}`} className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm ${n.mine ? 'bg-emerald-500/10' : 'bg-slate-950/60'}`}>
              <span className="w-14 shrink-0 text-[10px] tabular-nums text-slate-500">
                {n.y} · S{n.w}
              </span>
              <Crest id={n.from} size={18} />
              <ArrowRight className="h-3 w-3 shrink-0 text-slate-600" />
              <Crest id={n.to} size={18} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {n.name}{' '}
                  <span className="text-[11px] font-normal text-slate-500">
                    {n.pos} · {n.gen}
                  </span>
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {safeClub(n.from)?.shortName ?? 'Libre'} → {safeClub(n.to)?.shortName ?? (n.kind === 'free' ? 'Libéré' : 'Étranger')}
                </p>
              </div>
              <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-300">{n.kind === 'transfer' ? (n.fee > 0 ? formatMoneyShort(n.fee) : '—') : KIND_LABEL[n.kind]}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Onglet Mercato : recruter, négocier, répondre aux offres, prêter, prolonger. */
export function CoachMarket({ ac }: { ac: AfterCareerState }) {
  const desktop = useIsDesktop();
  const club = ac.club;
  if (ac.unemployed || !club) return <EmptyState icon={<ArrowLeftRight className="h-6 w-6" />} title="Sans club">Le mercato s'ouvrira avec ton prochain poste.</EmptyState>;
  const bids = ac.mercato?.bids.length ?? 0;
  const sheet = <NegotiationSheet key={ac.mercato?.negotiation?.playerId ?? 'none'} ac={ac} club={club} />;
  if (desktop)
    return (
      <>
        <Deck
          id="coach-market-pc"
          pages={[
            {
              id: 'market',
              label: 'Recrutement',
              badge: bids || undefined,
              content: (
                <Columns className="grid-cols-12">
                  <Column className="col-span-7">
                    <BuyCard ac={ac} club={club} fill />
                  </Column>
                  <Column className="col-span-5">
                    <MercatoSummary ac={ac} club={club} />
                    <BidsCard ac={ac} club={club} fill />
                  </Column>
                </Columns>
              ),
            },
            {
              id: 'scouting',
              label: 'Cellule de recrutement',
              content: (
                <Columns className="grid-cols-12">
                  <Column className="col-span-5">
                    <ScoutingCard ac={ac} club={club} fill />
                  </Column>
                  <Column className="col-span-7">
                    <BuyCard ac={ac} club={club} fill />
                  </Column>
                </Columns>
              ),
            },
            {
              id: 'squad',
              label: 'Effectif & contrats',
              content: (
                <Columns className="grid-cols-12">
                  <Column className="col-span-5">
                    <SquadCard ac={ac} club={club} fill />
                  </Column>
                  <Column className="col-span-4">
                    <ContractsCard ac={ac} club={club} fill />
                  </Column>
                  <Column className="col-span-3">
                    <LoansCard ac={ac} club={club} fill />
                  </Column>
                </Columns>
              ),
            },
            {
              id: 'news',
              label: 'Actualité',
              content: (
                <Columns className="grid-cols-12">
                  <Column className="col-span-7">
                    <NewsCard ac={ac} fill />
                  </Column>
                  <Column className="col-span-5">
                    <MercatoSummary ac={ac} club={club} />
                  </Column>
                </Columns>
              ),
            },
          ]}
        />
        {sheet}
      </>
    );
  return (
    <>
      <Deck
        id="coach-market"
        pages={[
          {
            id: 'buy',
            label: 'Recruter',
            content: (
              <Page>
                <MercatoSummary ac={ac} club={club} />
                <BuyCard ac={ac} club={club} />
              </Page>
            ),
          },
          {
            id: 'scout',
            label: 'Recruteurs',
            content: (
              <Page>
                <ScoutingCard ac={ac} club={club} />
              </Page>
            ),
          },
          {
            id: 'bids',
            label: 'Offres',
            badge: bids || undefined,
            content: (
              <Page>
                <BidsCard ac={ac} club={club} />
              </Page>
            ),
          },
          {
            id: 'squad',
            label: 'Effectif',
            content: (
              <Page>
                <SquadCard ac={ac} club={club} />
              </Page>
            ),
          },
          {
            id: 'contracts',
            label: 'Contrats & prêts',
            content: (
              <Page>
                <LoansCard ac={ac} club={club} />
                <ContractsCard ac={ac} club={club} />
              </Page>
            ),
          },
          {
            id: 'news',
            label: 'Actualité',
            content: (
              <Page>
                <NewsCard ac={ac} />
              </Page>
            ),
          },
        ]}
      />
      {sheet}
    </>
  );
}
