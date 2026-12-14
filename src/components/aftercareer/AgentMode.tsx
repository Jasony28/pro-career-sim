import { useState } from 'react';
import { Award, Banknote, Briefcase, Building2, ClipboardList, HeartHandshake, Search, Sparkles, Star, Target, Users } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, AgencyLedger, AgencyPro, AgencyState, AgentSkill, AgentStaffRole, Career } from '../../store/types';
import { getClub } from '../../data/clubs';
import { SCOUT_REGIONS } from '../../data/afterCareer';
import { AGENT_SKILL_MAX, AGENT_SKILLS, AGENT_STAFF, AGENT_STAFF_MAX, OFFICES, PRIORITIES, getOffice } from '../../data/agent';
import {
  ROLE_LABEL,
  actionsPerWeek,
  agencyWeeklyCost,
  agentObjectiveProgress,
  agentWindowOpen,
  answerAgentEvent,
  answerOffer,
  careForClient,
  clientRole,
  clientValue,
  hireAgentStaff,
  loanClient,
  maxClients,
  missionCost,
  observeProspect,
  offerAppeal,
  offerCommission,
  portfolioValue,
  potentialRange,
  releaseClient,
  renegotiate,
  scoutRegion,
  shopClient,
  signChance,
  signProspect,
  spendAgentSkill,
  staffHireCost,
  upgradeOffice,
} from '../../engine/agency';
import { formatMoneyShort } from '../../engine/finance';
import { Badge, Card, EmptyState, StatRow } from '../ui/Card';
import { Button } from '../ui/Button';
import { ClubCrest } from '../ui/ClubCrest';
import { Meter, Overlay, Tabs } from './shared';

// ============================================================================
// Mode Agent 2.0
// ============================================================================

type AgentTab = 'office' | 'clients' | 'offers' | 'scouting' | 'agency' | 'finance' | 'career';

function useAct() {
  return useGameStore((s) => s.afterCareerAct);
}

function Pips({ level, max }: { level: number; max: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`Niveau ${level} sur ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={`h-2 w-4 rounded-sm ${i < level ? 'bg-amber-400' : 'bg-slate-700'}`} />
      ))}
    </span>
  );
}

const happyTone = (h: number) => (h >= 65 ? 'text-emerald-300' : h >= 40 ? 'text-amber-300' : 'text-rose-300');

export function AgentMode({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const [tab, setTab] = useState<AgentTab>('office');
  const a = ac.agency;
  const pro = a?.pro;
  if (!a || !pro) return null;
  const actions = actionsPerWeek(a);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xl font-black">{a.name}</p>
          <p className="text-sm text-slate-400">
            {getOffice(pro.office).label} · {a.clients.length}/{maxClients(a)} clients · réputation {Math.round(a.reputation)}/100
          </p>
          <p className="text-xs text-indigo-300">
            Commissions totales {formatMoneyShort(a.earnings)} · {a.deals} transfert(s)
            {pro.skillPoints > 0 && <span className="ml-1 rounded bg-amber-500/20 px-1.5 text-amber-200">{pro.skillPoints} point(s) à dépenser</span>}
          </p>
        </div>
        <Badge className="bg-indigo-500/20 text-indigo-200">
          Actions : {a.actionsLeft}/{actions}
        </Badge>
      </div>
      <Tabs<AgentTab>
        value={tab}
        onChange={setTab}
        items={[
          { id: 'office', label: 'Bureau' },
          { id: 'clients', label: 'Clients' },
          { id: 'offers', label: a.offers.length > 0 ? `Offres (${a.offers.length})` : 'Offres' },
          { id: 'scouting', label: 'Détection' },
          { id: 'agency', label: 'Agence' },
          { id: 'finance', label: 'Finances' },
          { id: 'career', label: pro.skillPoints > 0 ? `Carrière (${pro.skillPoints})` : 'Carrière' },
        ]}
      />
      {tab === 'office' && <OfficeTab ac={ac} a={a} pro={pro} />}
      {tab === 'clients' && <ClientsTab ac={ac} a={a} />}
      {tab === 'offers' && <OffersTab ac={ac} a={a} />}
      {tab === 'scouting' && <ScoutingTab career={career} a={a} />}
      {tab === 'agency' && <AgencyTab career={career} a={a} pro={pro} />}
      {tab === 'finance' && <FinanceTab a={a} pro={pro} />}
      {tab === 'career' && <CareerTab pro={pro} />}
      {pro.event && career.pendingEvents.length === 0 && <AgentEventOverlay pro={pro} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// Bureau
// ---------------------------------------------------------------------------

function OfficeTab({ ac, a, pro }: { ac: AfterCareerState; a: AgencyState; pro: AgencyPro }) {
  const open = agentWindowOpen(ac.week);
  const avgHappy = a.clients.length > 0 ? Math.round(a.clients.reduce((s, c) => s + c.happiness, 0) / a.clients.length) : 0;
  const top = [...a.clients].sort((x, y) => y.gen - x.gen).slice(0, 5);
  const earnings = pro.ledger.transfers + pro.ledger.renewals + pro.ledger.endorsements;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <Card title="Cette semaine" icon={<ClipboardList className="h-4 w-4" />} action={<Badge className={open ? 'bg-emerald-500/20 text-emerald-200' : ''}>{open ? 'Mercato ouvert' : 'Mercato fermé'}</Badge>}>
          <ul className="space-y-1 text-sm text-slate-300">
            {(pro.report.length > 0 ? pro.report : ['Ton agence ouvre ses portes : pars à la recherche de pépites dans l\'onglet Détection.']).map((l, i) => (
              <li key={i}>{l}</li>
            ))}
            {a.offers.length > 0 && <li className="text-emerald-300">{a.offers.length} offre(s) attendent ta réponse (onglet Offres).</li>}
          </ul>
        </Card>
        <Card title="Tes meilleurs clients" icon={<Star className="h-4 w-4" />}>
          {top.length === 0 ? (
            <p className="text-sm text-slate-400">Aucun client pour l'instant.</p>
          ) : (
            <ul className="space-y-1.5">
              {top.map((c) => (
                <li key={c.id} className="flex items-center gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-sm">
                  <ClubCrest club={getClub(c.clubId)} size={22} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{c.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {ROLE_LABEL[clientRole(c)]} · {c.apps ?? 0} match(s) · {c.goals ?? 0} but(s) · note {(c.rating ?? 6.5).toFixed(1)}
                    </p>
                  </div>
                  <span className="w-8 text-right text-base font-black tabular-nums">{Math.floor(c.gen)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <div className="space-y-4">
        <Card title="Objectifs de la saison" icon={<Target className="h-4 w-4" />}>
          <ul className="space-y-1.5">
            {pro.objectives.map((o) => {
              const pr = agentObjectiveProgress(a, o);
              return (
                <li key={o.kind} className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm ${pr.done ? 'bg-emerald-500/10 text-emerald-100' : 'bg-slate-950/60'}`}>
                  <span>{o.label}</span>
                  <span className={`shrink-0 text-xs font-semibold ${pr.done ? 'text-emerald-300' : 'text-slate-400'}`}>{pr.text}</span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-slate-500">Chaque saison : 1 point de compétence, +1 si au moins 2 objectifs sont remplis, +1 avec une distinction.</p>
        </Card>
        <Card title="Santé de l'agence" icon={<HeartHandshake className="h-4 w-4" />}>
          <div className="space-y-3">
            <Meter value={a.reputation} tone="bg-violet-400" label={<><span>Réputation</span><span>{Math.round(a.reputation)}/100</span></>} />
            <Meter value={avgHappy} tone={avgHappy >= 65 ? 'bg-emerald-400' : avgHappy >= 40 ? 'bg-amber-400' : 'bg-rose-400'} label={<><span>Satisfaction moyenne</span><span>{avgHappy}/100</span></>} />
          </div>
          <div className="mt-3 border-t border-white/10 pt-2">
            <StatRow label="Commissions de la saison" value={formatMoneyShort(earnings)} />
            <StatRow label="Valeur du portefeuille" value={formatMoneyShort(portfolioValue(a))} />
            <StatRow label="Frais hebdomadaires" value={`−${formatMoneyShort(agencyWeeklyCost(a))}`} />
          </div>
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------------

function ClientsTab({ ac, a }: { ac: AfterCareerState; a: AgencyState }) {
  const act = useAct();
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const window = agentWindowOpen(ac.week);
  if (a.clients.length === 0) {
    return (
      <Card title="Tes clients" icon={<Users className="h-4 w-4" />}>
        <EmptyState icon={<Users className="h-6 w-6" />} title="Aucun client">
          Pars en mission de détection pour dénicher des pépites de 16 ans.
        </EmptyState>
      </Card>
    );
  }
  const sorted = [...a.clients].sort((x, y) => y.gen - x.gen);
  return (
    <Card title={`Tes clients (${a.clients.length}/${maxClients(a)})`} icon={<Users className="h-4 w-4" />}>
      <ul className="space-y-1.5">
        {sorted.map((c) => {
          const isOpen = open === c.id;
          const role = clientRole(c);
          return (
            <li key={c.id} className="rounded-lg bg-slate-950/60 text-sm">
              <button type="button" className="flex w-full items-center gap-2 px-2.5 py-2 text-left" onClick={() => setOpen(isOpen ? null : c.id)}>
                <ClubCrest club={getClub(c.clubId)} size={24} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {c.name} <span className="text-xs text-slate-500">{c.position} · {c.age} ans</span>
                    {(c.injuredWeeks ?? 0) > 0 && <span className="ml-1 text-xs text-rose-300">blessé {c.injuredWeeks} sem.</span>}
                    {c.loanFrom && <span className="ml-1 text-xs text-sky-300">prêté</span>}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {getClub(c.clubId).shortName} · {ROLE_LABEL[role]} · satisfaction <span className={happyTone(c.happiness)}>{Math.round(c.happiness)}</span>
                  </p>
                </div>
                <span className="w-8 text-right text-base font-black tabular-nums">{Math.floor(c.gen)}</span>
              </button>
              {isOpen && (
                <div className="border-t border-white/10 px-2.5 pb-2.5 pt-2">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs text-slate-400 sm:grid-cols-3">
                    <span>Potentiel : <b className="text-slate-200">{c.potential}</b></span>
                    <span>Valeur : <b className="text-slate-200">{formatMoneyShort(clientValue(c))}</b></span>
                    <span>Salaire : <b className="text-slate-200">{formatMoneyShort(c.weeklyWage)}/sem.</b></span>
                    <span>Contrat : <b className="text-slate-200">{c.contractYears} an(s)</b></span>
                    <span>Saison : <b className="text-slate-200">{c.apps ?? 0} m · {c.goals ?? 0} b · {c.assists ?? 0} p</b></span>
                    <span>Note : <b className="text-slate-200">{(c.rating ?? 6.5).toFixed(1)}</b></span>
                    <span>Sélections : <b className="text-slate-200">{c.caps ?? 0}</b></span>
                    <span>A rapporté : <b className="text-emerald-300">{formatMoneyShort(c.earned)}</b></span>
                    <span>Priorité : <b className="text-slate-200">{PRIORITIES[c.priority ?? 'money'].label}</b></span>
                  </div>
                  {(c.endorsements?.length ?? 0) > 0 && (
                    <p className="mt-1 text-xs text-slate-400">Sponsors : {c.endorsements?.map((s) => `${s.brand} (${formatMoneyShort(s.weekly)}/sem.)`).join(', ')}</p>
                  )}
                  {(c.awards?.length ?? 0) > 0 && <p className="mt-1 text-xs text-amber-200">🏆 {c.awards?.join(' · ')}</p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button variant="secondary" className="min-h-9 px-2.5 text-xs" disabled={a.actionsLeft <= 0} onClick={() => act((k) => careForClient(k, c.id))}>
                      Rendre visite
                    </Button>
                    <Button variant="secondary" className="min-h-9 px-2.5 text-xs" disabled={a.actionsLeft <= 0 || !window || !!c.loanFrom} onClick={() => act((k, rng) => shopClient(k, c.id, rng))}>
                      Proposer aux clubs
                    </Button>
                    <Button variant="secondary" className="min-h-9 px-2.5 text-xs" disabled={a.actionsLeft <= 0 || c.renegotiated === ac.year || !!c.loanFrom} onClick={() => act((k, rng) => renegotiate(k, c.id, rng))}>
                      Renégocier
                    </Button>
                    {c.age <= 23 && !c.loanFrom && (role === 'bench' || role === 'rotation' || role === 'academy') && (
                      <Button variant="secondary" className="min-h-9 px-2.5 text-xs" disabled={a.actionsLeft <= 0 || !window} onClick={() => act((k, rng) => loanClient(k, c.id, rng))}>
                        Prêter
                      </Button>
                    )}
                    {confirm === c.id ? (
                      <Button variant="danger" className="min-h-9 px-2.5 text-xs" onClick={() => act((k) => releaseClient(k, c.id))}>
                        Confirmer la rupture
                      </Button>
                    ) : (
                      <Button variant="ghost" className="min-h-9 px-2.5 text-xs" onClick={() => setConfirm(c.id)}>
                        Rompre
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-slate-500">Les clubs recrutent pendant les fenêtres (semaines 1–6 et 20–23). Un joueur qui ne joue pas progresse moins vite : pense au prêt.</p>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Offres
// ---------------------------------------------------------------------------

function OffersTab({ ac, a }: { ac: AfterCareerState; a: AgencyState }) {
  const act = useAct();
  const open = agentWindowOpen(ac.week);
  return (
    <Card title="Offres des clubs" icon={<Briefcase className="h-4 w-4" />} action={<Badge className={open ? 'bg-emerald-500/20 text-emerald-200' : ''}>{open ? 'Fenêtre ouverte' : 'Fenêtre fermée'}</Badge>}>
      {a.offers.length === 0 ? (
        <EmptyState icon={<Briefcase className="h-6 w-6" />} title="Aucune offre en cours">
          Les clubs se manifestent pendant les fenêtres de transferts (semaines 1–6 et 20–23). Tu peux aussi proposer tes clients depuis l'onglet Clients.
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {a.offers.map((o) => {
            const client = a.clients.find((c) => c.id === o.clientId);
            const appeal = client ? offerAppeal(client, o) : null;
            return (
              <li key={o.id} className="rounded-xl bg-slate-950/60 p-3 text-sm">
                <div className="flex items-center gap-2">
                  <ClubCrest club={getClub(o.clubId)} size={28} />
                  <p className="min-w-0 flex-1 font-semibold">
                    {getClub(o.clubId).name} → {client?.name ?? '—'}
                  </p>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Transfert {formatMoneyShort(o.fee)} · salaire {formatMoneyShort(o.weeklyWage)}/sem. sur {o.years} ans · ta commission ≈ <b className="text-emerald-300">{formatMoneyShort(offerCommission(o, a))}</b> · expire semaine {o.expiresWeek}
                </p>
                {appeal && <p className={`mt-1 text-xs ${appeal.delta > 0 ? 'text-emerald-300' : 'text-amber-300'}`}>Avis du joueur : {appeal.text}</p>}
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button className="min-h-10 px-2.5 text-xs" onClick={() => act((c, rng) => answerOffer(c, o.id, 'accept', rng))}>
                    Accepter
                  </Button>
                  <Button variant="secondary" className="min-h-10 px-2.5 text-xs" disabled={a.actionsLeft <= 0} onClick={() => act((c, rng) => answerOffer(c, o.id, 'push', rng))}>
                    Faire monter les enchères
                  </Button>
                  <Button variant="ghost" className="min-h-10 px-2.5 text-xs" onClick={() => act((c, rng) => answerOffer(c, o.id, 'reject', rng))}>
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
// Détection
// ---------------------------------------------------------------------------

function ScoutingTab({ career, a }: { career: Career; a: AgencyState }) {
  const act = useAct();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Missions de détection" icon={<Search className="h-4 w-4" />}>
        <ul className="space-y-2">
          {SCOUT_REGIONS.map((r) => {
            const cost = missionCost(a, r.cost);
            return (
              <li key={r.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                <span>
                  {r.label} <span className="text-xs text-slate-500">talent {'★'.repeat(r.talent)}</span>
                </span>
                <Button className="min-h-10 px-2.5 text-xs" disabled={a.actionsLeft <= 0 || career.finances.balance < cost} onClick={() => act((c, rng) => scoutRegion(c, r.id, rng))}>
                  {formatMoneyShort(cost)}
                </Button>
              </li>
            );
          })}
        </ul>
      </Card>
      <Card title="Pépites repérées" icon={<Sparkles className="h-4 w-4" />}>
        {a.prospects.length === 0 ? (
          <p className="text-sm text-slate-400">Aucune pépite repérée pour l'instant.</p>
        ) : (
          <ul className="space-y-1.5">
            {a.prospects.map((p) => {
              const [lo, hi] = potentialRange(p);
              return (
                <li key={p.id} className="rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate font-medium">
                      {p.name} <span className="text-xs text-slate-500">{p.position} · {p.age} ans · {getClub(p.clubId).shortName}</span>
                    </span>
                    <span className="shrink-0 text-xs">
                      GEN {Math.floor(p.gen)} · pot. <b>{lo === hi ? lo : `${lo}–${hi}`}</b>
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    <Button variant="secondary" className="min-h-10 px-2.5 text-xs" disabled={a.actionsLeft <= 0 || p.scouted >= 3} onClick={() => act((c) => observeProspect(c, p.id))}>
                      Observer ({p.scouted}/3)
                    </Button>
                    <Button className="min-h-10 px-2.5 text-xs" disabled={a.actionsLeft <= 0 || career.finances.balance < p.signingBonus} onClick={() => act((c, rng) => signProspect(c, p.id, rng))}>
                      Signer ({formatMoneyShort(p.signingBonus)} · {Math.round(signChance(a, p) * 100)} %)
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Agence : bureaux & staff
// ---------------------------------------------------------------------------

function AgencyTab({ career, a, pro }: { career: Career; a: AgencyState; pro: AgencyPro }) {
  const act = useAct();
  const next = OFFICES[pro.office];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Bureaux" icon={<Building2 className="h-4 w-4" />}>
        <p className="font-semibold">{getOffice(pro.office).label}</p>
        <p className="text-xs text-slate-400">
          {maxClients(a)} clients max · {actionsPerWeek(a)} actions/semaine · loyer {formatMoneyShort(getOffice(pro.office).weekly)}/sem.
        </p>
        {next ? (
          <div className="mt-3 rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
            <p>
              Prochaine étape : <b>{next.label}</b>
            </p>
            <p className="text-xs text-slate-400">
              {next.maxClients} clients · {next.actions} actions/sem. · loyer {formatMoneyShort(next.weekly)}/sem.
            </p>
            <Button className="mt-2 min-h-10 px-3 text-xs" disabled={career.finances.balance < next.cost} onClick={() => act((c) => upgradeOffice(c))}>
              Emménager ({formatMoneyShort(next.cost)})
            </Button>
          </div>
        ) : (
          <p className="mt-2 text-sm text-emerald-300">Tu as atteint le sommet : un siège international.</p>
        )}
      </Card>
      <Card title="Ton staff" icon={<Users className="h-4 w-4" />}>
        <ul className="space-y-2">
          {(Object.keys(AGENT_STAFF) as AgentStaffRole[]).map((r) => {
            const lvl = pro.staff[r] ?? 0;
            const cost = staffHireCost(a, r);
            return (
              <li key={r} className="rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{AGENT_STAFF[r].label}</span>
                  <Pips level={lvl} max={AGENT_STAFF_MAX} />
                </div>
                <p className="text-xs text-slate-400">{AGENT_STAFF[r].description}</p>
                {lvl < AGENT_STAFF_MAX && (
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">Salaire {formatMoneyShort(AGENT_STAFF[r].weekly * (lvl + 1))}/sem.</span>
                    <Button variant="secondary" className="min-h-9 shrink-0 px-2.5 text-xs" disabled={career.finances.balance < cost} onClick={() => act((c) => hireAgentStaff(c, r))}>
                      Niveau {lvl + 1} · {formatMoneyShort(cost)}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Finances
// ---------------------------------------------------------------------------

function LedgerRows({ l }: { l: AgencyLedger }) {
  const net = l.transfers + l.renewals + l.endorsements + l.costs;
  return (
    <>
      <StatRow label="Commissions de transferts" value={<span className="text-emerald-300">+{formatMoneyShort(l.transfers)}</span>} />
      <StatRow label="Commissions de prolongations" value={<span className="text-emerald-300">+{formatMoneyShort(l.renewals)}</span>} />
      <StatRow label="Commissions de sponsoring" value={<span className="text-emerald-300">+{formatMoneyShort(l.endorsements)}</span>} />
      <StatRow label="Frais (bureaux, staff, missions, primes)" value={<span className="text-rose-300">−{formatMoneyShort(Math.abs(l.costs))}</span>} />
      <div className="mt-1 border-t border-white/10 pt-1">
        <StatRow label="Résultat" value={<b className={net >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{net >= 0 ? '+' : '−'}{formatMoneyShort(Math.abs(net))}</b>} />
      </div>
    </>
  );
}

function FinanceTab({ a, pro }: { a: AgencyState; pro: AgencyPro }) {
  const endorse = a.clients.reduce((s, c) => s + (c.endorsements ?? []).reduce((x, e) => x + e.weekly, 0), 0);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Saison en cours" icon={<Banknote className="h-4 w-4" />}>
        <LedgerRows l={pro.ledger} />
      </Card>
      <Card title="Chaque semaine" icon={<Banknote className="h-4 w-4" />}>
        <StatRow label="Sponsoring de tes clients (ta part 20 %)" value={`+${formatMoneyShort(Math.round(endorse * 0.2))}`} />
        <StatRow label="Bureaux et staff" value={`−${formatMoneyShort(agencyWeeklyCost(a))}`} />
        {pro.lastLedger && (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-slate-400">Saison précédente</summary>
            <div className="mt-2">
              <LedgerRows l={pro.lastLedger} />
            </div>
          </details>
        )}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Carrière d'agent
// ---------------------------------------------------------------------------

function CareerTab({ pro }: { pro: AgencyPro }) {
  const act = useAct();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Compétences" icon={<Sparkles className="h-4 w-4" />} action={<Badge>{pro.skillPoints} point(s)</Badge>}>
        <ul className="space-y-2">
          {(Object.keys(AGENT_SKILLS) as AgentSkill[]).map((k) => (
            <li key={k} className="rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{AGENT_SKILLS[k].label}</span>
                <Pips level={pro.skills[k]} max={AGENT_SKILL_MAX} />
              </div>
              <p className="text-xs text-slate-400">{AGENT_SKILLS[k].description}</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">{AGENT_SKILLS[k].perLevel}</span>
                <Button variant="secondary" className="min-h-9 shrink-0 px-2.5 text-xs" disabled={pro.skillPoints <= 0 || pro.skills[k] >= AGENT_SKILL_MAX} onClick={() => act((c) => spendAgentSkill(c, k))}>
                  +1
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <div className="space-y-4">
        <Card title="Distinctions" icon={<Award className="h-4 w-4" />}>
          {pro.awards.length === 0 ? (
            <p className="text-sm text-slate-400">Aucune distinction pour l'instant. Golden Boy, Ballon d'Or, agent de l'année… à toi de jouer.</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5">
              {pro.awards.map((x, i) => (
                <li key={i}>
                  <Badge className="bg-amber-500/15 text-amber-200">{x}</Badge>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-slate-500">Rival principal : {pro.rival}.</p>
        </Card>
        <Card title="Saisons passées" icon={<ClipboardList className="h-4 w-4" />}>
          {pro.history.length === 0 ? (
            <p className="text-sm text-slate-400">Première saison en cours.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {pro.history.map((h) => (
                <li key={h.year} className="flex justify-between gap-2 border-b border-white/10 py-1 last:border-0">
                  <span>{h.year}</span>
                  <span className="text-xs text-slate-400">
                    {h.deals} transfert(s) · {h.clients} clients · rép. {h.reputation}
                  </span>
                  <b>{formatMoneyShort(h.earnings)}</b>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Décisions
// ---------------------------------------------------------------------------

function AgentEventOverlay({ pro }: { pro: AgencyPro }) {
  const act = useAct();
  const e = pro.event;
  if (!e) return null;
  return (
    <Overlay>
      <div className="flex items-center gap-2 text-indigo-300">
        <Briefcase className="h-5 w-5" />
        <p className="text-xs font-semibold uppercase tracking-widest">Ton agence</p>
      </div>
      <h3 className="mt-1 text-xl font-black">{e.title}</h3>
      <p className="mt-2 text-sm text-slate-300">{e.text}</p>
      <ul className="mt-4 space-y-2">
        {e.options.map((opt) => (
          <li key={opt.id}>
            <button type="button" onClick={() => act((c, rng) => answerAgentEvent(c, opt.id, rng))} className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2.5 text-left transition-colors hover:border-indigo-400/60 hover:bg-indigo-500/10">
              <p className="font-semibold">{opt.label}</p>
              <p className="text-xs text-slate-400">{opt.hint}</p>
            </button>
          </li>
        ))}
      </ul>
    </Overlay>
  );
}
