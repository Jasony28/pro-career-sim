import { useState } from 'react';
import { ArrowLeftRight, FileSignature, Search, Users } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, MgmtClub } from '../../store/types';
import { bidForPlayer, potentialEstimate, renewPlayer } from '../../engine/coachCareer';
import { playerValue } from '../../engine/management';
import { sellCoachPlayer } from '../../engine/coachStats';
import { getPositionInfo } from '../../engine/progression';
import { formatMoneyShort } from '../../engine/finance';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { ActionPill } from '../ui/ActionPill';
import { Badge, Card, EmptyState } from '../ui/Card';
import { Button } from '../ui/Button';
import { Column, Columns, Deck, Page } from '../ui/Deck';
import { ConfirmDialog } from '../ui/ConfirmDialog';

/** Fenêtre de transferts ouverte ? (semaines 1–4 et autour de la mi-saison) */
export function transferWindow(ac: AfterCareerState): boolean {
  const mid = Math.floor(ac.seasonWeeks / 2);
  return ac.week <= 4 || (ac.week >= mid && ac.week <= mid + 2);
}

type Group = 'all' | 'GK' | 'DEF' | 'MIL' | 'ATT';
const GROUPS: Array<{ id: Group; label: string }> = [
  { id: 'all', label: 'Tous' },
  { id: 'GK', label: 'Gardiens' },
  { id: 'DEF', label: 'Défense' },
  { id: 'MIL', label: 'Milieu' },
  { id: 'ATT', label: 'Attaque' },
];

function WindowBadge({ ac }: { ac: AfterCareerState }) {
  const open = transferWindow(ac);
  return <Badge className={open ? 'bg-emerald-500/20 text-emerald-200' : 'bg-slate-800 text-slate-400'}>{open ? 'Mercato ouvert' : 'Mercato fermé'}</Badge>;
}

function BuyCard({ ac, club, fill }: { ac: AfterCareerState; club: MgmtClub; fill?: boolean }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const [group, setGroup] = useState<Group>('all');
  const open = transferWindow(ac);
  const mid = Math.floor(ac.seasonWeeks / 2);
  const list = club.market.filter((p) => group === 'all' || getPositionInfo(p.position).group === group);
  const depth = (g: Group) => club.squad.filter((p) => getPositionInfo(p.position).group === g).length;
  return (
    <Card title="Joueurs disponibles" icon={<Search className="h-4 w-4" />} action={<WindowBadge ac={ac} />} fill={fill}>
      <p className="mb-2 text-sm">
        Budget transferts : <b className="text-emerald-300">{formatMoneyShort(club.budget)}</b>
        {!open && <span className="ml-2 text-xs text-slate-500">Fenêtres : semaines 1 à 4 et {mid} à {mid + 2}.</span>}
      </p>
      <div className="no-scrollbar -mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1">
        {GROUPS.map((g) => (
          <ActionPill key={g.id} active={group === g.id} onClick={() => setGroup(g.id)}>
            {g.label}
            {g.id !== 'all' && <span className="text-[10px] opacity-70">({depth(g.id)})</span>}
          </ActionPill>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="text-sm text-slate-400">La liste se renouvelle à chaque fenêtre de transferts.</p>
      ) : (
        <ul className="space-y-1.5">
          {list.map((p) => {
            const [lo, hi] = potentialEstimate(ac, p);
            return (
              <li key={p.id} className="rounded-xl bg-slate-950/60 px-2.5 py-2 text-sm">
                <div className="flex items-center gap-2">
                  <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.name}</p>
                    <p className="text-[11px] tabular-nums text-slate-500">
                      {p.age} ans · pot. {lo === hi ? lo : `${lo}–${hi}`} · {formatMoneyShort(p.weeklyWage)}/sem.
                    </p>
                  </div>
                  <span className="w-8 text-right text-base font-black tabular-nums">{p.gen}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {[0.8, 0.9, 1].map((f) => (
                    <Button key={f} variant={f === 1 ? 'primary' : 'secondary'} className="min-h-9 px-2 text-xs" disabled={!open || p.fee * f > club.budget} onClick={() => act((c, rng) => bidForPlayer(c, p.id, f, rng))}>
                      {f === 1 ? 'Prix' : `−${Math.round((1 - f) * 100)} %`} {formatMoneyShort(p.fee * f)}
                    </Button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-2 text-xs text-slate-500">Une offre au rabais peut être refusée (le vendeur relève alors son prix). Ton recruteur et ta compétence Recrutement améliorent tes chances.</p>
    </Card>
  );
}

function SellCard({ ac, club, fill }: { ac: AfterCareerState; club: MgmtClub; fill?: boolean }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const [confirm, setConfirm] = useState<string | null>(null);
  const open = transferWindow(ac);
  const target = confirm ? club.squad.find((p) => p.id === confirm) : null;
  return (
    <Card title={`Vendre (${club.squad.length} joueurs)`} icon={<ArrowLeftRight className="h-4 w-4" />} action={<WindowBadge ac={ac} />} fill={fill}>
      <ul className="space-y-1">
        {[...club.squad]
          .sort((a, b) => b.gen - a.gen)
          .map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-sm">
              <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.name}</p>
                <p className="text-[11px] text-slate-500">
                  {p.age} ans · contrat {p.contractYears} an(s){p.starter ? ' · titulaire' : ''}
                </p>
              </div>
              <span className="w-8 text-right font-black tabular-nums">{p.gen}</span>
              <Button variant="secondary" className="min-h-9 px-2 text-xs" disabled={!open || club.squad.length <= 16} onClick={() => setConfirm(p.id)}>
                ~{formatMoneyShort(playerValue(p.gen, p.age))}
              </Button>
            </li>
          ))}
      </ul>
      <ConfirmDialog
        open={!!target}
        title={target ? `Vendre ${target.name} ?` : ''}
        confirmLabel="Vendre"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const id = confirm;
          setConfirm(null);
          if (id) act((c, rng) => sellCoachPlayer(c, id, rng));
        }}
      >
        Le club acheteur paiera environ {target ? formatMoneyShort(playerValue(target.gen, target.age)) : ''} (± 20 %), versés sur ton budget transferts.
      </ConfirmDialog>
    </Card>
  );
}

function ContractsCard({ club, fill }: { club: MgmtClub; fill?: boolean }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const expiring = [...club.squad].filter((p) => p.contractYears <= 2).sort((a, b) => a.contractYears - b.contractYears || b.gen - a.gen);
  const wages = club.squad.reduce((s, p) => s + p.weeklyWage, 0);
  return (
    <Card title="Contrats" icon={<FileSignature className="h-4 w-4" />} fill={fill}>
      <p className="mb-2 text-sm text-slate-400">
        Masse salariale : <b className="text-slate-200">{formatMoneyShort(wages)}/sem.</b>
      </p>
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
                <Button variant="secondary" className="min-h-8 shrink-0 px-2.5 text-xs" onClick={() => act((c, rng) => renewPlayer(c, p.id, rng))}>
                  Prolonger
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-slate-500">Un joueur au moral bas ou remplaçant accepte moins volontiers. Ta compétence Management aide.</p>
    </Card>
  );
}

/** Onglet Mercato : recruter, vendre, prolonger. */
export function CoachMarket({ ac }: { ac: AfterCareerState }) {
  const desktop = useIsDesktop();
  const club = ac.club;
  if (ac.unemployed || !club) return <EmptyState icon={<ArrowLeftRight className="h-6 w-6" />} title="Sans club">Le mercato s'ouvrira avec ton prochain poste.</EmptyState>;
  if (desktop)
    return (
      <Deck
        id="coach-market-pc"
        pages={[
          {
            id: 'market',
            label: 'Mercato',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-4">
                  <BuyCard ac={ac} club={club} fill />
                </Column>
                <Column className="col-span-4">
                  <SellCard ac={ac} club={club} fill />
                </Column>
                <Column className="col-span-4">
                  <ContractsCard club={club} fill />
                </Column>
              </Columns>
            ),
          },
        ]}
      />
    );
  return (
    <Deck
      id="coach-market"
      pages={[
        { id: 'buy', label: 'Recruter', content: <Page><BuyCard ac={ac} club={club} /></Page> },
        { id: 'sell', label: 'Vendre', content: <Page><SellCard ac={ac} club={club} /></Page> },
        { id: 'contracts', label: 'Contrats', content: <Page><ContractsCard club={club} /></Page> },
      ]}
    />
  );
}
