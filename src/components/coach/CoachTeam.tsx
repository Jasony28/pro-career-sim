import { useState } from 'react';
import type { ReactNode } from 'react';
import { Activity, Brain, ClipboardList, Crown, Dumbbell, Search, Shield, Sparkles, UserX, Users, Video, Wand2 } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, CoachProfile, Mentality, MgmtClub, MgmtPlayer, Position, StaffRole, TeamTalk, TrainingFocus, TrainingIntensity } from '../../store/types';
import { getClub } from '../../data/clubs';
import { FORMATIONS, MENTALITIES, TEAM_TALKS } from '../../data/afterCareer';
import { PHILOSOPHIES, STAFF_MAX, STAFF_ROLES, TRAINING_FOCUS, TRAINING_INTENSITY, getPhilosophy } from '../../data/coach';
import { cohesionBonus, ensureCoach, potentialEstimate, setCaptain, setPhilosophy, setTraining, hireStaff, staffCost, staffLevel } from '../../engine/coachCareer';
import { assignXI, autoSelect, BENCH_SIZE, fitnessPenalty, matchdayBench, playerValue } from '../../engine/management';
import { getPositionInfo } from '../../engine/progression';
import { formatMoneyShort } from '../../engine/finance';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { ActionPill } from '../ui/ActionPill';
import { BottomSheet } from '../ui/BottomSheet';
import { Badge, Card, EmptyState } from '../ui/Card';
import { Button } from '../ui/Button';
import { Column, Columns, Deck, Page } from '../ui/Deck';
import { StatBar } from '../ui/StatBar';
import { CoachPitch } from './CoachPitch';
import { AcademyCard } from './CoachAcademy';
import { DressingRoomCard, PlayerTalkSheet } from './CoachDressing';
import { InfirmaryCard } from './CoachClub';
import { RenewalSheet } from './CoachContracts';
import { mood, STATUS_LABEL, statusOf, traitOf, TRAIT_INFO } from '../../engine/dressingRoom';
import type { PitchToken } from './CoachPitch';
import { fitnessHex, surname } from './coachUi';

function useAct() {
  return useGameStore((s) => s.afterCareerAct);
}

/** Note d'un joueur à un poste (même règle que le moteur). */
export function slotFit(p: MgmtPlayer, slot: Position): number {
  const base = p.gen - fitnessPenalty(p);
  if (p.position === slot) return base;
  if (getPositionInfo(p.position).group === getPositionInfo(slot).group) return base - 4;
  return base - 12;
}

/** Nom court sur le terrain : initiale ajoutée si deux joueurs portent le même nom. */
function shortName(p: MgmtPlayer, squad: MgmtPlayer[]): string {
  const sn = surname(p.name);
  const twins = squad.filter((x) => x.id !== p.id && surname(x.name) === sn).length;
  return twins > 0 ? `${p.name.charAt(0)}. ${sn}` : sn;
}

function setClub(act: ReturnType<typeof useAct>, fn: (c: MgmtClub, k: CoachProfile) => string | void) {
  act((c) => {
    const k = ensureCoach(c);
    if (c.afterCareer?.club && k) return fn(c.afterCareer.club, k) ?? '';
    return '';
  });
}

// ---------------------------------------------------------------------------
// Composition
// ---------------------------------------------------------------------------

function LineupBoard({ club, coach }: { club: MgmtClub; coach: CoachProfile }) {
  const act = useAct();
  const [sel, setSel] = useState<number | null>(null);
  const xi = assignXI(club.squad, club.formation, true);
  const colors = getClub(club.clubId).colors;
  const tokens: PitchToken[] = xi.map((x, i) => {
    const p = x.player;
    if (!p) return { id: `empty${i}`, label: x.slot, name: 'Libre', dim: true };
    return { id: p.id, label: String(p.gen), name: shortName(p, club.squad), ring: fitnessHex(p.fitness ?? 100), mark: coach.captainId === p.id ? '©' : undefined, warn: p.position !== x.slot };
  });
  const slot = sel !== null ? xi[sel] : null;
  const [benchSel, setBenchSel] = useState<string | null>(null);
  const bench = matchdayBench(club.squad, xi.map((x) => x.player?.id));
  const benchP = benchSel ? club.squad.find((p) => p.id === benchSel) : undefined;
  const reserves = club.squad.filter((p) => p.injuredWeeks === 0 && !p.starter && !bench.includes(p)).sort((a, b) => b.gen - a.gen);
  const benchGroup = benchP ? getPositionInfo(benchP.position).group : null;
  const startersFor = benchP
    ? xi
        .map((x) => x.player)
        .filter((p): p is MgmtPlayer => !!p)
        .sort((a, b) => Number(getPositionInfo(b.position).group === benchGroup) - Number(getPositionInfo(a.position).group === benchGroup) || Number(b.position === benchP.position) - Number(a.position === benchP.position) || (a.fitness ?? 100) - (b.fitness ?? 100))
    : [];
  // Fige le banc actuel puis échange un remplaçant avec un réserviste.
  const benchSwap = (outId: string, inId: string) => {
    const ids = bench.map((p) => p.id);
    setClub(act, (c) => {
      for (const p of c.squad) p.bench = ids.includes(p.id);
      const out = c.squad.find((p) => p.id === outId);
      const inn = c.squad.find((p) => p.id === inId);
      if (!out || !inn) return;
      out.bench = false;
      inn.bench = true;
      return `${inn.name} prend place sur le banc.`;
    });
    setBenchSel(null);
  };
  // Le remplaçant entre dans le onze, le titulaire passe sur le banc.
  const benchToXI = (outId: string, inId: string) => {
    setClub(act, (c) => {
      const out = c.squad.find((p) => p.id === outId);
      const inn = c.squad.find((p) => p.id === inId);
      if (!out || !inn) return;
      out.starter = false;
      out.bench = true;
      inn.starter = true;
      inn.bench = false;
      return `${inn.name} entre dans le onze, ${out.name} sur le banc.`;
    });
    setBenchSel(null);
  };
  const candidates = slot
    ? club.squad
        .filter((p) => p.injuredWeeks === 0 && p.id !== slot.player?.id)
        .map((p) => ({ p, r: slotFit(p, slot.slot) }))
        .sort((a, b) => b.r - a.r)
    : [];
  const avg = Math.round(xi.reduce((s, x) => s + x.rating, 0) / 11);
  const swap = (inId: string) => {
    const outId = slot?.player?.id;
    setClub(act, (c) => {
      const inn = c.squad.find((p) => p.id === inId);
      if (!inn) return;
      if (inn.starter && outId) {
        // Échange entre deux titulaires : on garde les deux, l'algorithme réattribue les postes.
        return;
      }
      if (outId) {
        const out = c.squad.find((p) => p.id === outId);
        if (out) out.starter = false;
      }
      inn.starter = true;
      return `${inn.name} entre dans le onze.`;
    });
    setSel(null);
  };
  return (
    <Card
      title={`Onze de départ · ${club.formation}`}
      icon={<Users className="h-4 w-4" />}
      action={
        <span className="flex items-center gap-2">
          <Badge className="whitespace-nowrap bg-slate-800 text-slate-300">Moy. {avg}</Badge>
          <Button variant="secondary" className="min-h-9 px-3 text-xs" icon={<Wand2 className="h-3.5 w-3.5" />} onClick={() => setClub(act, (c) => (autoSelect(c.squad, c.formation), 'Meilleur onze sélectionné.'))}>
            Auto
          </Button>
        </span>
      }
    >
      <div className="no-scrollbar -mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1">
        {FORMATIONS.map((f) => (
          <ActionPill
            key={f.id}
            active={club.formation === f.id}
            onClick={() =>
              setClub(act, (c, k) => {
                if (c.formation === f.id) return;
                c.formation = f.id;
                autoSelect(c.squad, f.id);
                k.cohesion = Math.max(0, k.cohesion - 3);
                return `Nouveau système : ${f.name} (cohésion −3).`;
              })
            }
          >
            {f.name}
          </ActionPill>
        ))}
      </div>
      <div className="mx-auto max-w-[16.5rem] min-[400px]:max-w-[17.5rem] sm:max-w-[22rem]">
        <CoachPitch vertical formation={club.formation} tokens={tokens} myColor={colors.primary} selected={sel} onSelect={(i) => setSel(i)} />
      </div>
      <div className="mt-3">
        <div className="mb-1.5 flex items-baseline justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Banc de touche</p>
          <p className="text-[11px] tabular-nums text-slate-500">
            {bench.length}/{BENCH_SIZE}
          </p>
        </div>
        <ul className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {bench.map((p) => (
            <li key={p.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setBenchSel(p.id)}
                className={`flex w-[4.6rem] flex-col items-center gap-0.5 rounded-xl border px-1 py-1.5 ${benchSel === p.id ? 'border-emerald-400 bg-emerald-500/10' : 'border-white/10 bg-slate-950/60 hover:border-white/25'}`}
                aria-label={`${p.name}, ${p.position}, ${p.gen}`}
              >
                <span className="text-[10px] font-bold text-slate-400">{p.position}</span>
                <span className="relative flex h-8 w-8 items-center justify-center rounded-full text-sm font-black tabular-nums" style={{ background: colors.primary, color: '#fff', boxShadow: `0 0 0 2px ${fitnessHex(p.fitness ?? 100)}` }}>
                  {p.gen}
                </span>
                <span className="w-full truncate text-center text-[11px] font-medium">{shortName(p, club.squad)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Touche un joueur pour le remplacer, ou un remplaçant pour le faire entrer ou changer le banc. Anneau : condition physique · contour jaune : hors de son poste · © capitaine.
        {coach.autoRotate ? ' Rotation automatique activée : ton adjoint peut faire tourner avant le match.' : ''}
      </p>
      <BottomSheet open={!!slot} onClose={() => setSel(null)} title={slot ? `Poste ${slot.slot}${slot.player ? ` · ${slot.player.name}` : ''}` : ''} maxWidth="sm:max-w-lg">
        {slot && (
          <ul className="space-y-1.5">
            {candidates.map(({ p, r }) => (
              <li key={p.id}>
                <button type="button" disabled={p.starter} onClick={() => swap(p.id)} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3 text-left text-sm hover:border-emerald-400 disabled:opacity-40">
                  <span className={`w-9 shrink-0 text-xs font-bold ${p.position === slot.slot ? 'text-emerald-300' : getPositionInfo(p.position).group === getPositionInfo(slot.slot).group ? 'text-sky-300' : 'text-slate-500'}`}>{p.position}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {p.name}
                    {p.starter && <span className="ml-1 text-xs text-slate-500">(titulaire)</span>}
                  </span>
                  <span className="text-xs tabular-nums" style={{ color: fitnessHex(p.fitness ?? 100) }}>
                    {Math.round(p.fitness ?? 100)} %
                  </span>
                  <span className="w-12 text-right text-xs tabular-nums text-slate-400">note {r}</span>
                  <span className="w-7 text-right font-black tabular-nums">{p.gen}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </BottomSheet>
      <BottomSheet open={!!benchP} onClose={() => setBenchSel(null)} title={benchP ? `${benchP.name} · ${benchP.position} · ${benchP.gen}` : ''} maxWidth="sm:max-w-lg">
        {benchP && (
          <div className="space-y-3">
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">Titulariser à la place de</p>
              <ul className="space-y-1.5">
                {startersFor.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => benchToXI(p.id, benchP.id)} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3 text-left text-sm hover:border-emerald-400">
                      <span className={`w-9 shrink-0 text-xs font-bold ${getPositionInfo(p.position).group === benchGroup ? 'text-emerald-300' : 'text-slate-500'}`}>{p.position}</span>
                      <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                      <span className="text-xs tabular-nums" style={{ color: fitnessHex(p.fitness ?? 100) }}>
                        {Math.round(p.fitness ?? 100)} %
                      </span>
                      <span className="w-7 text-right font-black tabular-nums">{p.gen}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {reserves.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">Laisser sa place sur le banc à</p>
                <ul className="space-y-1.5">
                  {reserves.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => benchSwap(benchP.id, p.id)} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3 text-left text-sm hover:border-sky-400">
                        <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
                        <span className="min-w-0 flex-1 truncate font-medium">
                          {p.name} <span className="text-xs text-slate-500">{p.age} ans</span>
                        </span>
                        <span className="text-xs tabular-nums" style={{ color: fitnessHex(p.fitness ?? 100) }}>
                          {Math.round(p.fitness ?? 100)} %
                        </span>
                        <span className="w-7 text-right font-black tabular-nums">{p.gen}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </BottomSheet>
    </Card>
  );
}

function BenchCard({ club, fill }: { club: MgmtClub; fill?: boolean }) {
  const xiIds = assignXI(club.squad, club.formation, true).map((x) => x.player?.id);
  const onBench = new Set(matchdayBench(club.squad, xiIds).map((p) => p.id));
  const bench = club.squad.filter((p) => !xiIds.includes(p.id) && !onBench.has(p.id) && p.injuredWeeks === 0).sort((a, b) => b.gen - a.gen);
  const injured = club.squad.filter((p) => p.injuredWeeks > 0);
  return (
    <Card title={`Hors du groupe (${bench.length})`} icon={<Users className="h-4 w-4" />} fill={fill}>
      <p className="mb-2 text-xs text-slate-500">Ni titulaires ni sur le banc : ils s'entraînent mais ne jouent pas. Change ton banc depuis la composition.</p>
      <ul className="space-y-1">
        {bench.map((p) => (
          <li key={p.id} className="flex items-center gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-sm">
            <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
            <span className="min-w-0 flex-1 truncate">
              {p.name} <span className="text-xs text-slate-500">{p.age} ans</span>
            </span>
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: fitnessHex(p.fitness ?? 100) }} />
            <span className="w-7 text-right font-black tabular-nums">{p.gen}</span>
          </li>
        ))}
      </ul>
      {injured.length > 0 && (
        <>
          <p className="mt-3 flex items-center gap-1.5 text-xs uppercase tracking-wider text-rose-300">
            <UserX className="h-3.5 w-3.5" /> Infirmerie
          </p>
          <ul className="mt-1 space-y-1">
            {injured.map((p) => (
              <li key={p.id} className="flex items-center gap-2 text-sm text-slate-400">
                <span className="w-9 shrink-0 text-xs font-bold">{p.position}</span>
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                <span className="text-xs text-rose-300">{p.injuredWeeks} sem.</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Tactique
// ---------------------------------------------------------------------------

function PhilosophyCard({ coach }: { coach: CoachProfile }) {
  const act = useAct();
  const [changing, setChanging] = useState(false);
  const philo = getPhilosophy(coach.philosophy);
  return (
    <Card title="Philosophie de jeu" icon={<Brain className="h-4 w-4" />} action={<Button variant="ghost" className="min-h-9 px-2 text-xs" onClick={() => setChanging((v) => !v)}>{changing ? 'Fermer' : 'Changer'}</Button>}>
      {philo ? (
        <>
          <p className="text-lg font-bold">{philo.label}</p>
          <p className="text-sm italic text-emerald-200">« {philo.tagline} »</p>
          <p className="mt-1 text-sm text-slate-300">{philo.description}</p>
        </>
      ) : (
        <p className="text-sm text-slate-400">Aucune philosophie choisie.</p>
      )}
      {changing && (
        <ul className="mt-3 space-y-2">
          <li className="text-xs text-amber-200">Changer de philosophie déstabilise le groupe (cohésion −15).</li>
          {PHILOSOPHIES.filter((p) => p.id !== coach.philosophy).map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
              <span className="min-w-0">
                <b>{p.label}</b> <span className="text-xs text-slate-400">{p.tagline}</span>
              </span>
              <Button variant="secondary" className="min-h-9 px-2.5 text-xs" onClick={() => (act((c) => setPhilosophy(c, p.id)), setChanging(false))}>
                Adopter
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function GamePlanCard({ club, coach }: { club: MgmtClub; coach: CoachProfile }) {
  const act = useAct();
  return (
    <Card title="Plan de match" icon={<ClipboardList className="h-4 w-4" />}>
      <p className="mb-1 text-xs uppercase tracking-wider text-slate-500">Mentalité</p>
      <div className="mb-1 flex flex-wrap gap-1.5">
        {(Object.keys(MENTALITIES) as Mentality[]).map((m) => (
          <ActionPill key={m} active={club.mentality === m} onClick={() => setClub(act, (c) => void (c.mentality = m))}>
            {MENTALITIES[m].label}
          </ActionPill>
        ))}
      </div>
      <p className="mb-3 text-xs text-slate-500">{MENTALITIES[club.mentality].description}</p>
      <p className="mb-1 text-xs uppercase tracking-wider text-slate-500">Causerie d'avant-match</p>
      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(TEAM_TALKS) as TeamTalk[]).map((t) => (
          <ActionPill key={t} tone="violet" active={club.talk === t} onClick={() => setClub(act, (c) => void (c.talk = t))}>
            {TEAM_TALKS[t].label}
          </ActionPill>
        ))}
      </div>
      <p className="mt-1 text-xs text-slate-500">{TEAM_TALKS[club.talk].description}</p>
      <div className="mt-3 space-y-2">
        <Toggle checked={club.pressing} onChange={(v) => setClub(act, (c) => void (c.pressing = v))} label="Pressing haut" hint="Plus d'occasions, plus de fatigue et de blessures" />
        <Toggle checked={coach.autoRotate} onChange={(v) => setClub(act, (_c, k) => void (k.autoRotate = v))} label="Rotation automatique" hint="Ton adjoint aligne les joueurs les plus frais" />
      </div>
      <p className="mt-2 text-xs text-slate-500">Tu pourras changer mentalité et pressing en plein match, depuis le banc.</p>
    </Card>
  );
}

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} aria-pressed={checked} className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-3 text-left ${checked ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-white/10 bg-slate-950/60'}`}>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="block text-[11px] text-slate-500">{hint}</span>
      </span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-emerald-500' : 'bg-slate-700'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Entraînement
// ---------------------------------------------------------------------------

function TrainingCard({ coach }: { coach: CoachProfile }) {
  const act = useAct();
  return (
    <Card title="Programme de la semaine" icon={<Dumbbell className="h-4 w-4" />}>
      <p className="mb-1 text-xs uppercase tracking-wider text-slate-500">Thème</p>
      <div className="mb-1 flex flex-wrap gap-1.5">
        {(Object.keys(TRAINING_FOCUS) as TrainingFocus[]).map((f) => (
          <ActionPill key={f} active={coach.training.focus === f} onClick={() => act((c) => setTraining(c, f, null))}>
            {TRAINING_FOCUS[f].label}
          </ActionPill>
        ))}
      </div>
      <p className="mb-3 text-xs text-slate-500">{TRAINING_FOCUS[coach.training.focus].description}</p>
      <p className="mb-1 text-xs uppercase tracking-wider text-slate-500">Intensité</p>
      <div className="mb-1 flex flex-wrap gap-1.5">
        {(Object.keys(TRAINING_INTENSITY) as TrainingIntensity[]).map((i) => (
          <ActionPill key={i} tone="amber" active={coach.training.intensity === i} onClick={() => act((c) => setTraining(c, null, i))}>
            {TRAINING_INTENSITY[i].label}
          </ActionPill>
        ))}
      </div>
      <p className="text-xs text-slate-500">{TRAINING_INTENSITY[coach.training.intensity].description}</p>
      {coach.report.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-white/10 pt-2 text-sm text-slate-300">
          {coach.report.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function GroupCard({ club, coach, fill }: { club: MgmtClub; coach: CoachProfile; fill?: boolean }) {
  const tired = [...club.squad].sort((a, b) => (a.fitness ?? 100) - (b.fitness ?? 100)).slice(0, 10);
  const avgFit = Math.round(club.squad.reduce((s, p) => s + (p.fitness ?? 100), 0) / Math.max(1, club.squad.length));
  const avgMorale = Math.round(club.squad.reduce((s, p) => s + p.morale, 0) / Math.max(1, club.squad.length));
  const bonus = cohesionBonus(coach);
  return (
    <Card title="État du groupe" icon={<Activity className="h-4 w-4" />} fill={fill}>
      <div className="grid grid-cols-3 gap-3">
        <StatBar label="Cohésion" value={coach.cohesion} size="sm" />
        <StatBar label="Condition" value={avgFit} size="sm" display={`${avgFit} %`} />
        <StatBar label="Moral" value={avgMorale} size="sm" />
      </div>
      <p className="mt-1 text-[11px] text-slate-500">
        Cohésion : {bonus >= 0 ? '+' : ''}
        {bonus.toFixed(1)} de force en match.
      </p>
      <p className="mt-3 text-xs uppercase tracking-wider text-slate-500">Les plus fatigués</p>
      <ul className="mt-1 space-y-1.5">
        {tired.map((p) => (
          <li key={p.id} className="flex items-center gap-2 text-sm">
            <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
            <span className="min-w-0 flex-1 truncate">{p.name}</span>
            <span className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-800">
              <span className="block h-full rounded-full" style={{ width: `${p.fitness ?? 100}%`, background: fitnessHex(p.fitness ?? 100) }} />
            </span>
            <span className="w-10 text-right text-xs tabular-nums">{Math.round(p.fitness ?? 100)} %</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-500">Sous 75 %, un joueur perd des points de note en match ; sous 55 %, son risque de blessure grimpe.</p>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Effectif
// ---------------------------------------------------------------------------

const GROUP_ORDER: Record<string, number> = { GK: 0, DEF: 1, MIL: 2, ATT: 3 };
const GROUP_LABEL: Record<string, string> = { GK: 'Gardiens', DEF: 'Défenseurs', MIL: 'Milieux', ATT: 'Attaquants' };

function SquadList({ ac, club, coach, fill }: { ac: AfterCareerState; club: MgmtClub; coach: CoachProfile; fill?: boolean }) {
  const act = useAct();
  const [open, setOpen] = useState<string | null>(null);
  const [talk, setTalk] = useState<MgmtPlayer | null>(null);
  const [renew, setRenew] = useState<MgmtPlayer | null>(null);
  const sorted = [...club.squad].sort((a, b) => (GROUP_ORDER[getPositionInfo(a.position).group] ?? 0) - (GROUP_ORDER[getPositionInfo(b.position).group] ?? 0) || b.gen - a.gen);
  let lastGroup = '';
  return (
    <Card title={`Effectif (${club.squad.length})`} icon={<Users className="h-4 w-4" />} fill={fill}>
      <ul className="space-y-1">
        {sorted.map((p) => {
          const g = getPositionInfo(p.position).group;
          const header = g !== lastGroup ? GROUP_LABEL[g] : null;
          lastGroup = g;
          const isOpen = open === p.id;
          const [lo, hi] = potentialEstimate(ac, p);
          return (
            <li key={p.id}>
              {header && <p className="mb-1 mt-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500 first:mt-0">{header}</p>}
              <div className="rounded-lg bg-slate-950/60 text-sm">
                <button type="button" className="flex min-h-11 w-full items-center gap-2 px-2.5 py-1.5 text-left" onClick={() => setOpen(isOpen ? null : p.id)} aria-expanded={isOpen}>
                  <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {p.name}
                      {coach.captainId === p.id && <Crown className="ml-1 inline h-3.5 w-3.5 text-amber-300" />}
                      {p.homegrown && <Sparkles className="ml-1 inline h-3 w-3 text-sky-300" />}
                      {p.injuredWeeks > 0 && <span className="ml-1 text-xs text-rose-300">blessé {p.injuredWeeks} sem.</span>}
                      {p.leaving && <span className="ml-1 text-xs text-amber-300">part en fin de saison</span>}
                      {p.wantsOut && <span className="ml-1 text-xs text-rose-300">veut partir</span>}
                    </p>
                    <p className="text-[11px] tabular-nums text-slate-500">
                      {p.age} ans · moral {Math.round(p.morale)} · forme {(p.form ?? 6.5).toFixed(1)} · {p.apps} m · {p.goals} b · {p.assists ?? 0} pd
                    </p>
                  </div>
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: fitnessHex(p.fitness ?? 100) }} />
                  <span className={`w-8 text-right text-base font-black tabular-nums ${p.starter ? 'text-emerald-300' : ''}`}>{p.gen}</span>
                </button>
                {isOpen && (
                  <div className="border-t border-white/10 px-2.5 pb-2.5 pt-2">
                    <div className="grid grid-cols-2 gap-x-4 text-xs text-slate-400 sm:grid-cols-3">
                      <span>
                        Potentiel : <b className="text-slate-200">{lo === hi ? lo : `${lo}–${hi}`}</b>
                      </span>
                      <span>
                        Condition : <b className="text-slate-200">{Math.round(p.fitness ?? 100)} %</b>
                        {fitnessPenalty(p) > 0 ? ` (−${fitnessPenalty(p)})` : ''}
                      </span>
                      <span>
                        Contrat : <b className="text-slate-200">{p.contractYears} an(s)</b>
                      </span>
                      <span>
                        Salaire : <b className="text-slate-200">{formatMoneyShort(p.weeklyWage)}/sem.</b>
                      </span>
                      <span>
                        Valeur : <b className="text-slate-200">{formatMoneyShort(playerValue(p.gen, p.age))}</b>
                      </span>
                      <span>
                        Titulaire : <b className="text-slate-200">{p.starter ? 'oui' : 'non'}</b>
                      </span>
                      <span>
                        Statut : <b className="text-slate-200">{STATUS_LABEL[statusOf(club, p)]}</b>
                      </span>
                      <span>
                        Caractère : <b className="text-slate-200">{TRAIT_INFO[traitOf(p)].label}</b>
                      </span>
                      <span>
                        Humeur : <b className={mood(club, p).tone === 'bad' ? 'text-rose-300' : mood(club, p).tone === 'good' ? 'text-emerald-300' : 'text-slate-200'}>{mood(club, p).label}</b>
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button
                        variant={p.starter ? 'primary' : 'secondary'}
                        className="min-h-9 px-2.5 text-xs"
                        disabled={p.injuredWeeks > 0}
                        onClick={() =>
                          setClub(act, (c) => {
                            const x = c.squad.find((y) => y.id === p.id);
                            if (!x) return;
                            if (!x.starter && c.squad.filter((y) => y.starter).length >= 11) return 'Déjà 11 titulaires : retire d\'abord un joueur.';
                            x.starter = !x.starter;
                          })
                        }
                      >
                        {p.starter ? 'Titulaire ✓' : 'Mettre titulaire'}
                      </Button>
                      <Button variant="secondary" className="min-h-9 px-2.5 text-xs" onClick={() => setTalk(p)}>
                        Entretien & plan
                      </Button>
                      {coach.captainId !== p.id && (
                        <Button variant="secondary" className="min-h-9 px-2.5 text-xs" icon={<Crown className="h-3.5 w-3.5" />} onClick={() => act((c) => setCaptain(c, p.id))}>
                          Capitaine
                        </Button>
                      )}
                      {p.contractYears <= 2 && (
                        <Button variant="secondary" className="min-h-9 px-2.5 text-xs" onClick={() => setRenew(p)}>
                          Prolonger…
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-slate-500">
        Touche un joueur pour les détails. <Sparkles className="inline h-3 w-3 text-sky-300" /> formé au club.
      </p>
      <PlayerTalkSheet ac={ac} player={talk} onClose={() => setTalk(null)} />
      <RenewalSheet ac={ac} player={renew} onClose={() => setRenew(null)} />
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------

const STAFF_ICONS: Record<StaffRole, ReactNode> = {
  assistant: <ClipboardList className="h-4 w-4" />,
  fitness: <Dumbbell className="h-4 w-4" />,
  youth: <Sparkles className="h-4 w-4" />,
  scout: <Search className="h-4 w-4" />,
  analyst: <Video className="h-4 w-4" />,
};

function StaffCard({ ac, club }: { ac: AfterCareerState; club: MgmtClub }) {
  const act = useAct();
  return (
    <Card title="Staff technique" icon={<Shield className="h-4 w-4" />} action={<Badge>Budget {formatMoneyShort(club.budget)}</Badge>}>
      <p className="mb-3 text-sm text-slate-400">Ton staff te suit de club en club. Les recrutements sont payés sur le budget transferts du club.</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {STAFF_ROLES.map((s) => {
          const lvl = staffLevel(ac, s.role);
          const cost = staffCost(ac, s.role);
          return (
            <li key={s.role} className="rounded-xl bg-slate-950/60 p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold">
                  {STAFF_ICONS[s.role]}
                  {s.label}
                </span>
                <span className="text-amber-300">
                  {'★'.repeat(lvl)}
                  <span className="text-slate-600">{'★'.repeat(STAFF_MAX - lvl)}</span>
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">{s.description}</p>
              <p className="mt-0.5 text-xs text-emerald-200">Par niveau : {s.perLevel}</p>
              <Button className="mt-2 min-h-9 px-3 text-xs" variant="secondary" disabled={lvl >= STAFF_MAX || club.budget < cost} onClick={() => act((c) => hireStaff(c, s.role))}>
                {lvl >= STAFF_MAX ? 'Niveau maximum' : `${lvl === 0 ? 'Recruter' : 'Améliorer'} · ${formatMoneyShort(cost)}`}
              </Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Onglet Équipe : composition sur le terrain, tactique, entraînement, effectif et staff. */
export function CoachTeam({ ac }: { ac: AfterCareerState }) {
  const desktop = useIsDesktop();
  const club = ac.club;
  const coach = ac.coach;
  if (ac.unemployed || !club || !coach) return <EmptyState icon={<Users className="h-6 w-6" />} title="Sans club">Signe dans un club pour diriger un groupe.</EmptyState>;
  if (desktop)
    return (
      <Deck
        id="coach-team-pc"
        pages={[
          {
            id: 'lineup',
            label: 'Composition & tactique',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-5">
                  <LineupBoard club={club} coach={coach} />
                </Column>
                <Column className="col-span-4">
                  <GamePlanCard club={club} coach={coach} />
                  <PhilosophyCard coach={coach} />
                </Column>
                <Column className="col-span-3">
                  <BenchCard club={club} fill />
                </Column>
              </Columns>
            ),
          },
          {
            id: 'training',
            label: 'Entraînement',
            content: (
              <Columns className="grid-cols-2">
                <Column>
                  <TrainingCard coach={coach} />
                </Column>
                <Column>
                  <GroupCard club={club} coach={coach} />
                  <InfirmaryCard ac={ac} club={club} />
                </Column>
              </Columns>
            ),
          },
          {
            id: 'dressing',
            label: 'Vestiaire',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-7">
                  <DressingRoomCard ac={ac} club={club} coach={coach} fill />
                </Column>
                <Column className="col-span-5">
                  <GroupCard club={club} coach={coach} fill />
                </Column>
              </Columns>
            ),
          },
          { id: 'squad', label: 'Effectif', content: <SquadList ac={ac} club={club} coach={coach} /> },
          {
            id: 'academy',
            label: 'Formation',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-8">
                  <AcademyCard ac={ac} club={club} fill />
                </Column>
                <Column className="col-span-4">
                  <BenchCard club={club} fill />
                </Column>
              </Columns>
            ),
          },
          { id: 'staff', label: 'Staff', content: <StaffCard ac={ac} club={club} /> },
        ]}
      />
    );
  return (
    <Deck
      id="coach-team"
      pages={[
        { id: 'lineup', label: 'Composition', content: <Page><LineupBoard club={club} coach={coach} /></Page> },
        { id: 'bench', label: 'Groupe', content: <Page><BenchCard club={club} /><InfirmaryCard ac={ac} club={club} /></Page> },
        { id: 'dressing', label: 'Vestiaire', content: <Page><DressingRoomCard ac={ac} club={club} coach={coach} /></Page> },
        { id: 'tactics', label: 'Tactique', content: <Page><GamePlanCard club={club} coach={coach} /><PhilosophyCard coach={coach} /></Page> },
        { id: 'training', label: 'Entraînement', content: <Page><TrainingCard coach={coach} /><GroupCard club={club} coach={coach} /></Page> },
        { id: 'squad', label: 'Effectif', content: <Page><SquadList ac={ac} club={club} coach={coach} /></Page> },
        { id: 'academy', label: 'Formation', content: <Page><AcademyCard ac={ac} club={club} /></Page> },
        { id: 'staff', label: 'Staff', content: <Page><StaffCard ac={ac} club={club} /></Page> },
      ]}
    />
  );
}
