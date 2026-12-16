import { useState } from 'react';
import { ClipboardCheck, FileSignature } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, MgmtPlayer, PlayerStatus } from '../../store/types';
import { dismissReview, offerRenewal, renewalChance, renewalDemand, triesLeft } from '../../engine/contracts';
import { STATUS_LABEL, STATUS_ORDER, statusOf, traitOf, TRAIT_INFO } from '../../engine/dressingRoom';
import { wageBill } from '../../engine/transfers';
import { formatMoneyShort } from '../../engine/finance';
import { getClub } from '../../data/clubs';
import { ActionPill } from '../ui/ActionPill';
import { BottomSheet } from '../ui/BottomSheet';
import { Badge, Card, StatTile } from '../ui/Card';
import { Button } from '../ui/Button';

const WAGE_STEPS = [0.85, 0.95, 1, 1.1, 1.25];

function chanceBadge(c: number) {
  const pct = Math.round(c * 100);
  const cls = c >= 0.65 ? 'bg-emerald-500/15 text-emerald-200' : c >= 0.4 ? 'bg-amber-500/15 text-amber-200' : 'bg-rose-500/15 text-rose-200';
  return <Badge className={`whitespace-nowrap ${cls}`}>{pct} %</Badge>;
}

/** Négociation de prolongation : salaire, durée, statut. */
export function RenewalSheet({ ac, player, onClose }: { ac: AfterCareerState; player: MgmtPlayer | null; onClose: () => void }) {
  const club = ac.club;
  const p = player && club ? club.squad.find((x) => x.id === player.id) ?? null : null;
  return (
    <BottomSheet open={!!p} onClose={onClose} title={p ? `Prolongation · ${p.name}` : ''} maxWidth="sm:max-w-lg">
      {p && <RenewalBody key={p.id} ac={ac} p={p} />}
    </BottomSheet>
  );
}

function RenewalBody({ ac, p }: { ac: AfterCareerState; p: MgmtPlayer }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const club = ac.club!;
  const d = renewalDemand(ac, p);
  const [step, setStep] = useState(1);
  const [years, setYears] = useState(d.years);
  const [status, setStatus] = useState<PlayerStatus>(d.status);
  const wage = Math.round((d.wage * step) / 10) * 10;
  const chance = renewalChance(ac, p, wage, years, status);
  const left = triesLeft(ac, p);
  const budget = ac.mercato?.wageBudget ?? 0;
  const bill = wageBill(club) - p.weeklyWage + wage;
  const trait = traitOf(p);
  return (
    <div className="space-y-3 text-sm">
      <div className="grid grid-cols-3 gap-2">
        <StatTile label="Salaire actuel" value={formatMoneyShort(p.weeklyWage)} sub="par semaine" />
        <StatTile label="Contrat" value={`${p.contractYears} an(s)`} sub={STATUS_LABEL[statusOf(club, p)]} />
        <StatTile label="Tentatives" value={`${left}/3`} tone={left <= 1 ? 'text-rose-300' : 'text-slate-100'} sub="cette saison" />
      </div>
      <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
        <p className="text-xs uppercase tracking-wider text-slate-500">L'agent réclame</p>
        <p className="mt-1 font-semibold">
          {formatMoneyShort(d.wage)}/sem. · {d.years} an(s) · statut « {STATUS_LABEL[d.status].toLowerCase()} »
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          {TRAIT_INFO[trait].label} · moral {Math.round(p.morale)}
          {p.wantsOut ? ' · veut partir' : ''}
          {p.homegrown ? ' · attaché au club' : ''}
        </p>
      </div>
      <div>
        <p className="mb-1 text-xs uppercase tracking-wider text-slate-500">Salaire proposé : {formatMoneyShort(wage)}/sem.</p>
        <div className="flex flex-wrap gap-1.5">
          {WAGE_STEPS.map((s) => (
            <ActionPill key={s} active={step === s} onClick={() => setStep(s)}>
              {s === 1 ? 'Sa demande' : `${s > 1 ? '+' : ''}${Math.round((s - 1) * 100)} %`}
            </ActionPill>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1 text-xs uppercase tracking-wider text-slate-500">Durée</p>
        <div className="flex flex-wrap gap-1.5">
          {[1, 2, 3, 4, 5].map((y) => (
            <ActionPill key={y} tone="sky" active={years === y} onClick={() => setYears(y)}>
              {y} an{y > 1 ? 's' : ''}
            </ActionPill>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1 text-xs uppercase tracking-wider text-slate-500">Statut promis</p>
        <div className="flex flex-wrap gap-1.5">
          {STATUS_ORDER.map((st) => (
            <ActionPill key={st} tone="amber" active={status === st} onClick={() => setStatus(st)}>
              {STATUS_LABEL[st]}
            </ActionPill>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-slate-500">Un statut élevé le convainc, mais il attendra le temps de jeu qui va avec.</p>
      </div>
      <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/60 px-3 py-2">
        <span className="text-xs text-slate-400">
          Masse salariale après signature : <b className={bill > budget ? 'text-rose-300' : 'text-slate-200'}>{formatMoneyShort(bill)}</b> / {formatMoneyShort(budget)}
        </span>
        <span className="flex items-center gap-1.5 text-xs text-slate-400">Chance {chanceBadge(chance)}</span>
      </div>
      <Button className="w-full" icon={<FileSignature className="h-4 w-4" />} disabled={left <= 0 || p.contractYears > 2} onClick={() => act((c, rng) => offerRenewal(c, p.id, wage, years, status, rng))}>
        Proposer le contrat
      </Button>
      <p className="text-[11px] text-slate-500">Trois refus et il ne voudra plus prolonger cette saison. En fin de contrat, un joueur non prolongé peut partir libre.</p>
    </div>
  );
}

const GRADE_CLASS: Record<string, string> = {
  A: 'bg-emerald-500 text-slate-950',
  B: 'bg-sky-500 text-slate-950',
  C: 'bg-amber-400 text-slate-950',
  D: 'bg-orange-500 text-slate-950',
  E: 'bg-rose-500 text-white',
};

/** Bilan de la saison précédente (début de saison). */
export function SeasonReviewCard({ ac }: { ac: AfterCareerState }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const r = ac.coach?.review;
  if (!r || r.seen || ac.week > 6) return null;
  return (
    <Card title={`Bilan de la saison ${r.year}`} icon={<ClipboardCheck className="h-4 w-4" />} accent="violet">
      <div className="flex items-center gap-3">
        <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-3xl font-black ${GRADE_CLASS[r.grade]}`}>{r.grade}</span>
        <div className="min-w-0">
          <p className="font-semibold">
            {getClub(r.clubId).name} · {r.rank}e/{r.teams} en {r.league}
          </p>
          <p className="text-sm text-slate-300">{r.verdict}</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <StatTile label="Objectif" value={`top ${r.objectiveRank}`} tone={r.rank <= r.objectiveRank ? 'text-emerald-300' : 'text-rose-300'} sub={r.rank <= r.objectiveRank ? 'atteint' : 'manqué'} />
        <StatTile label="Bilan" value={`${r.w}-${r.d}-${r.l}`} sub={`${r.gf}–${r.ga} buts`} />
        <StatTile label="Réputation" value={`${r.repDelta >= 0 ? '+' : ''}${r.repDelta}`} tone={r.repDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'} sub={`${r.points} pts`} />
      </div>
      <ul className="mt-3 space-y-1 text-sm text-slate-300">
        {r.trophies.length > 0 && <li>🏆 {r.trophies.join(', ')}</li>}
        {r.best && <li>🌟 Joueur de la saison : {r.best}</li>}
        {r.scorer && <li>⚽ Meilleur buteur : {r.scorer}</li>}
        {r.young && <li>🌱 Révélation : {r.young}</li>}
        {r.departures.length > 0 && (
          <li className="text-slate-400">
            👋 Départs : {r.departures.slice(0, 6).join(', ')}
            {r.departures.length > 6 ? ` et ${r.departures.length - 6} autre(s)` : ''}
          </li>
        )}
      </ul>
      <Button variant="secondary" className="mt-3 w-full" onClick={() => act((c) => dismissReview(c))}>
        Tourner la page
      </Button>
    </Card>
  );
}
