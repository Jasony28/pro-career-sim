import { useState } from 'react';
import type { ReactNode } from 'react';
import { Crown, MessageCircle, Mountain, TrendingUp, Users } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, CoachProfile, MgmtClub, MgmtPlayer, Position } from '../../store/types';
import {
  CAMPS,
  campCost,
  campPending,
  chooseCamp,
  devPlanOf,
  devPlanSlots,
  expectOf,
  mood,
  playtimeGap,
  RETRAIN,
  retrainWeeks,
  setDevPlan,
  STATUS_LABEL,
  statusOf,
  talkAvailable,
  talkCooldown,
  TALKS,
  talksLeft,
  talksPerWeek,
  talkToPlayer,
  tourIncome,
  traitOf,
  TRAIT_INFO,
} from '../../engine/dressingRoom';
import { formatMoneyShort } from '../../engine/finance';
import { ActionPill } from '../ui/ActionPill';
import { BottomSheet } from '../ui/BottomSheet';
import { Badge, Card, EmptyState, StatTile } from '../ui/Card';
import { Button } from '../ui/Button';

const MOOD_CLASS = { good: 'bg-emerald-500/15 text-emerald-200', bad: 'bg-rose-500/15 text-rose-200', neutral: 'bg-slate-800 text-slate-300' };

/** Temps de jeu récent face aux attentes du statut. */
export function PlaytimeBar({ club, p }: { club: MgmtClub; p: MgmtPlayer }) {
  const exp = expectOf(club, p);
  const val = p.playtime ?? exp;
  const short = playtimeGap(club, p) > 0.15;
  return (
    <div className="relative h-1.5 rounded-full bg-slate-800" aria-hidden>
      <div className={`absolute inset-y-0 left-0 rounded-full ${short ? 'bg-rose-400' : 'bg-emerald-400'}`} style={{ width: `${Math.round(val * 100)}%` }} />
      <div className="absolute -inset-y-0.5 w-0.5 bg-amber-300" style={{ left: `${Math.round(exp * 100)}%` }} title="Attentes du joueur" />
    </div>
  );
}

/** Fiche « vestiaire » d'un joueur : statut, caractère, entretien, plan individuel. */
export function PlayerTalkSheet({ ac, player, onClose }: { ac: AfterCareerState; player: MgmtPlayer | null; onClose: () => void }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const club = ac.club;
  const coach = ac.coach;
  const [retrain, setRetrain] = useState(false);
  if (!club || !coach) return null;
  const p = player ? club.squad.find((x) => x.id === player.id) ?? null : null;
  const left = talksLeft(ac);
  return (
    <BottomSheet open={!!p} onClose={() => { setRetrain(false); onClose(); }} title={p ? `${p.name} · ${p.position} · ${p.gen}` : ''} maxWidth="sm:max-w-lg">
      {p && <SheetBody ac={ac} club={club} coach={coach} p={p} left={left} retrain={retrain} setRetrain={setRetrain} act={act} />}
    </BottomSheet>
  );
}

function SheetBody({ ac, club, coach, p, left, retrain, setRetrain, act }: { ac: AfterCareerState; club: MgmtClub; coach: CoachProfile; p: MgmtPlayer; left: number; retrain: boolean; setRetrain: (v: boolean) => void; act: ReturnType<typeof useGameStore.getState>['afterCareerAct'] }) {
  const st = statusOf(club, p);
  const trait = traitOf(p);
  const m = mood(club, p);
  const cd = talkCooldown(ac, p);
  const plan = devPlanOf(coach, p.id);
  const slots = devPlanSlots(coach);
  const used = (coach.devPlans ?? []).length;
  const promised = coach.promises.some((pr) => pr.playerId === p.id);
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge className="bg-sky-500/15 text-sky-200">{STATUS_LABEL[st]}</Badge>
        <Badge>{TRAIT_INFO[trait].label}</Badge>
        <Badge className={MOOD_CLASS[m.tone]}>{m.label}</Badge>
        {promised && <Badge className="bg-amber-500/15 text-amber-200">Promesse en cours</Badge>}
      </div>
      <p className="text-xs text-slate-400">{TRAIT_INFO[trait].hint}</p>
      <div>
        <div className="mb-1 flex justify-between text-xs text-slate-400">
          <span>Temps de jeu récent</span>
          <span className="tabular-nums">
            {Math.round((p.playtime ?? expectOf(club, p)) * 100)} % · attend {Math.round(expectOf(club, p) * 100)} %
          </span>
        </div>
        <PlaytimeBar club={club} p={p} />
        <p className="mt-1 text-[11px] text-slate-500">Moral {Math.round(p.morale)} · forme {(p.form ?? 6.5).toFixed(1)} · {p.apps} matchs cette saison</p>
      </div>

      <div>
        <p className="mb-1 flex items-center justify-between text-xs uppercase tracking-wider text-slate-500">
          <span>Entretien individuel</span>
          <span className="normal-case tracking-normal">{left}/{talksPerWeek(coach)} cette semaine</span>
        </p>
        {cd > 0 && <p className="mb-1 text-xs text-amber-300">Vous vous êtes parlé récemment : encore {cd} semaine(s).</p>}
        <ul className="space-y-1.5">
          {TALKS.filter((t) => talkAvailable(ac, p, t.id)).map((t) => (
            <li key={t.id}>
              <button
                type="button"
                disabled={left <= 0 || cd > 0}
                onClick={() => act((c, rng) => talkToPlayer(c, p.id, t.id, rng))}
                className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-left enabled:hover:border-sky-400/60 disabled:opacity-40"
              >
                <span className="block font-semibold">{t.label}</span>
                <span className="block text-[11px] text-slate-500">{t.hint}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <p className="mb-1 flex items-center justify-between text-xs uppercase tracking-wider text-slate-500">
          <span>Plan individuel</span>
          <span className="normal-case tracking-normal">
            {used}/{slots} suivis
          </span>
        </p>
        {plan ? (
          <div className="rounded-xl bg-slate-950/60 p-2.5">
            <p className="font-medium">{plan.kind === 'progress' ? 'Plan de progression' : `Reconversion au poste ${plan.target}`}</p>
            <p className="text-[11px] text-slate-500">
              {plan.kind === 'progress' ? `Vers le prochain point : ${Math.round((p.devXp ?? 0) * 100)} %` : `Semaine ${plan.weeks}/${retrainWeeks(coach)}`} · un peu de fatigue chaque semaine
            </p>
            <Button variant="ghost" className="mt-1 min-h-9 px-2 text-xs" onClick={() => act((c) => setDevPlan(c, p.id, null))}>
              Arrêter le plan
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            <ActionPill disabled={used >= slots || p.gen >= p.potential || p.age > 29} onClick={() => act((c) => setDevPlan(c, p.id, 'progress'))} icon={<TrendingUp className="h-3.5 w-3.5" />}>
              Progression
            </ActionPill>
            {(RETRAIN[p.position]?.length ?? 0) > 0 && (
              <ActionPill tone="sky" active={retrain} disabled={used >= slots} onClick={() => setRetrain(!retrain)}>
                Reconversion…
              </ActionPill>
            )}
          </div>
        )}
        {retrain && !plan && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {(RETRAIN[p.position] ?? []).map((pos: Position) => (
              <ActionPill key={pos} tone="sky" onClick={() => { setRetrain(false); act((c) => setDevPlan(c, p.id, 'position', pos)); }}>
                → {pos}
              </ActionPill>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Carte « Vestiaire » : humeurs, demandes de départ, leaders, plans individuels. */
export function DressingRoomCard({ ac, club, coach, fill }: { ac: AfterCareerState; club: MgmtClub; coach: CoachProfile; fill?: boolean }) {
  const [sel, setSel] = useState<MgmtPlayer | null>(null);
  const out = club.squad.filter((p) => p.wantsOut);
  const watch = [...club.squad]
    .filter((p) => !p.loanFrom)
    .map((p) => ({ p, score: (p.wantsOut ? 100 : 0) + (p.unrest ?? 0) * 6 + Math.max(0, playtimeGap(club, p)) * 60 + Math.max(0, 55 - p.morale) }))
    .filter((x) => x.score > 8)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((x) => x.p);
  const leaders = club.squad.filter((p) => traitOf(p) === 'leader' && p.age >= 26);
  const plans = (coach.devPlans ?? []).map((d) => ({ d, p: club.squad.find((x) => x.id === d.playerId) })).filter((x): x is { d: typeof x.d; p: MgmtPlayer } => !!x.p);
  const row = (p: MgmtPlayer, extra?: ReactNode) => {
    const m = mood(club, p);
    return (
      <li key={p.id}>
        <button type="button" onClick={() => setSel(p)} className="flex min-h-11 w-full items-center gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-left text-sm hover:bg-slate-900">
          <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">
              {p.name}
              {coach.captainId === p.id && <Crown className="ml-1 inline h-3.5 w-3.5 text-amber-300" />}
            </p>
            {extra ?? (
              <div className="mt-1 flex items-center gap-2">
                <div className="flex-1">
                  <PlaytimeBar club={club} p={p} />
                </div>
                <span className="text-[10px] text-slate-500">{STATUS_LABEL[statusOf(club, p)]}</span>
              </div>
            )}
          </div>
          <Badge className={MOOD_CLASS[m.tone]}>{m.label}</Badge>
        </button>
      </li>
    );
  };
  return (
    <Card title="Vestiaire" icon={<MessageCircle className="h-4 w-4" />} fill={fill}>
      <div className="mb-3 grid grid-cols-3 gap-2">
        <StatTile label="Entretiens" value={`${talksLeft(ac)}/${talksPerWeek(coach)}`} sub="cette semaine" />
        <StatTile label="Départs" value={out.length} tone={out.length > 0 ? 'text-rose-300' : 'text-slate-100'} sub="demandes" />
        <StatTile label="Plans" value={`${plans.length}/${devPlanSlots(coach)}`} sub="individuels" />
      </div>
      <p className="mb-1 text-xs uppercase tracking-wider text-slate-500">À surveiller</p>
      {watch.length === 0 ? (
        <EmptyState icon={<Users className="h-6 w-6" />} title="Vestiaire serein">Personne ne se plaint de son temps de jeu.</EmptyState>
      ) : (
        <ul className="space-y-1.5">{watch.map((p) => row(p))}</ul>
      )}
      {plans.length > 0 && (
        <>
          <p className="mb-1 mt-3 text-xs uppercase tracking-wider text-slate-500">Plans individuels</p>
          <ul className="space-y-1.5">
            {plans.map(({ d, p }) =>
              row(
                p,
                <p className="text-[11px] text-slate-500">
                  {d.kind === 'progress' ? `Progression · ${Math.round((p.devXp ?? 0) * 100)} % vers +1` : `Reconversion ${p.position} → ${d.target} · sem. ${d.weeks}/${retrainWeeks(coach)}`}
                </p>,
              ),
            )}
          </ul>
        </>
      )}
      {leaders.length > 0 && (
        <p className="mt-3 text-xs text-slate-400">
          <span className="font-semibold text-slate-300">Leaders : </span>
          {leaders.map((l) => `${l.name} (${Math.round(l.morale)})`).join(' · ')}
          <span className="block text-[11px] text-slate-500">Heureux, ils soudent le groupe ; frustrés, ils le divisent.</span>
        </p>
      )}
      <p className="mt-2 text-[11px] text-slate-500">Touche un joueur pour un entretien ou un plan individuel. Le trait jaune indique le temps de jeu qu'il attend.</p>
      <PlayerTalkSheet ac={ac} player={sel} onClose={() => setSel(null)} />
    </Card>
  );
}

/** Stage de présaison (trois premières semaines). */
export function CampCard({ ac }: { ac: AfterCareerState }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const club = ac.club;
  if (!club || !campPending(ac)) return null;
  const detail: Record<string, string> = { altitude: `Coût ${formatMoneyShort(campCost(club))}`, tour: `Recette ≈ ${formatMoneyShort(tourIncome(club))}` };
  return (
    <Card title="Stage de présaison" icon={<Mountain className="h-4 w-4" />} accent="emerald">
      <p className="mb-2 text-sm text-slate-300">Où prépares-tu la saison ? À décider avant la 4e semaine.</p>
      <ul className="space-y-1.5">
        {CAMPS.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              disabled={c.id === 'altitude' && club.budget < campCost(club)}
              onClick={() => act((k, rng) => chooseCamp(k, c.id, rng))}
              className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-left enabled:hover:border-emerald-400/60 disabled:opacity-40"
            >
              <span className="flex items-center justify-between gap-2 font-semibold">
                {c.label}
                {detail[c.id] && <span className="text-xs font-normal text-slate-400">{detail[c.id]}</span>}
              </span>
              <span className="block text-[11px] text-slate-500">{c.hint}</span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
