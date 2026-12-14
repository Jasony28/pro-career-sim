import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Activity,
  Award,
  Brain,
  Briefcase,
  Building2,
  ClipboardList,
  Crown,
  Dumbbell,
  FastForward,
  Flag,
  GraduationCap,
  Megaphone,
  Play,
  Search,
  Sparkles,
  Target,
  Trophy,
  Users,
  Video,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, Career, CoachProfile, CoachSkill, HalftimeChoice, Mentality, MgmtClub, StaffRole, TeamTalk, TrainingFocus, TrainingIntensity } from '../../store/types';
import { getClub } from '../../data/clubs';
import { getLeague } from '../../data/leagues';
import { getNation } from '../../data/nations';
import { FORMATIONS, MENTALITIES, TEAM_TALKS, UEFA_SEASON_COST } from '../../data/afterCareer';
import { HALFTIME, PHILOSOPHIES, SKILL_MAX, SKILLS, STAFF_MAX, STAFF_ROLES, TRAINING_FOCUS, TRAINING_INTENSITY, getPhilosophy } from '../../data/coach';
import { acceptNewJob, advanceAfterCareer, coachWage, coachWeeklyWage, nextDiploma, studyYear, takeCoachJob } from '../../engine/afterCareer';
import {
  answerCoachEvent,
  bidForPlayer,
  cohesionBonus,
  ensureCoach,
  finishCoachLiveMatch,
  hireStaff,
  myFixtureThisWeek,
  objectiveProgress,
  opponentReport,
  potentialEstimate,
  renewPlayer,
  setCaptain,
  setPhilosophy,
  setTraining,
  spendSkillPoint,
  staffCost,
  staffLevel,
  startCoachLiveMatch,
  winRate,
} from '../../engine/coachCareer';
import { assignXI, autoSelect, fitnessPenalty, playerValue, rankOf, sellPlayer } from '../../engine/management';
import { formatMoneyShort } from '../../engine/finance';
import { Badge, Card, EmptyState, StatRow } from '../ui/Card';
import { Button } from '../ui/Button';
import { ClubCrest } from '../ui/ClubCrest';
import { Chip, DiplomaCard, LeagueTable, Tabs } from './shared';

// ============================================================================
// Mode Entraîneur 2.0
// ============================================================================

type CoachTab = 'office' | 'tactics' | 'training' | 'squad' | 'market' | 'staff' | 'table' | 'career';

function useAct() {
  return useGameStore((s) => s.afterCareerAct);
}

function Meter({ value, max = 100, tone = 'bg-indigo-400', label }: { value: number; max?: number; tone?: string; label?: ReactNode }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      {label && <div className="mb-1 flex justify-between text-xs text-slate-400">{label}</div>}
      <div className="h-2 overflow-hidden rounded-full bg-slate-800">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function fitnessTone(f: number): string {
  return f >= 80 ? 'bg-emerald-400' : f >= 60 ? 'bg-amber-400' : 'bg-rose-400';
}

function FormStrip({ results }: { results: Array<'W' | 'D' | 'L'> }) {
  if (results.length === 0) return <span className="text-xs text-slate-500">—</span>;
  return (
    <span className="inline-flex gap-1">
      {results.map((r, i) => (
        <span key={i} className={`grid h-6 w-6 place-items-center rounded-md text-[11px] font-black ${r === 'W' ? 'bg-emerald-500/25 text-emerald-200' : r === 'D' ? 'bg-slate-600/40 text-slate-200' : 'bg-rose-500/25 text-rose-200'}`}>
          {r === 'W' ? 'V' : r === 'D' ? 'N' : 'D'}
        </span>
      ))}
    </span>
  );
}

export function CoachMode({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const [tab, setTab] = useState<CoachTab>('office');
  const coach = ac.coach;
  if (ac.unemployed || !ac.club || !ac.league || !coach) {
    return (
      <>
        <JobOffers career={career} ac={ac} />
        {coach && (
          <div className="mt-4">
            <ProfileCard coach={coach} />
          </div>
        )}
      </>
    );
  }
  const club = ac.club;
  const league = ac.league;
  const philo = getPhilosophy(coach.philosophy);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <ClubCrest club={getClub(club.clubId)} size={44} />
        <div className="min-w-0">
          <p className="text-xl font-black">
            {getClub(club.clubId).name}
            {league.youth ? ' U19' : ''}
          </p>
          <p className="text-sm text-slate-400">
            {league.name} · {rankOf(league, club.clubId)}e · objectif top {club.objectiveRank} · conseil {Math.round(club.boardConfidence)}/100
          </p>
          <p className="text-xs text-indigo-300">
            {philo ? philo.label : 'Philosophie à choisir'} · réputation {coach.reputation}/100 · cohésion {Math.round(coach.cohesion)}/100
            {coach.skillPoints > 0 && <span className="ml-1 rounded bg-amber-500/20 px-1.5 text-amber-200">{coach.skillPoints} point(s) à dépenser</span>}
          </p>
        </div>
      </div>
      <Tabs<CoachTab>
        value={tab}
        onChange={setTab}
        items={[
          { id: 'office', label: 'Bureau' },
          { id: 'tactics', label: 'Tactique' },
          { id: 'training', label: 'Entraînement' },
          { id: 'squad', label: 'Effectif' },
          { id: 'market', label: 'Mercato' },
          { id: 'staff', label: 'Staff' },
          { id: 'table', label: 'Classement' },
          { id: 'career', label: coach.skillPoints > 0 ? `Carrière (${coach.skillPoints})` : 'Carrière' },
        ]}
      />
      {tab === 'office' && <OfficeTab career={career} ac={ac} coach={coach} />}
      {tab === 'tactics' && <TacticsTab club={club} coach={coach} />}
      {tab === 'training' && <TrainingTab club={club} coach={coach} />}
      {tab === 'squad' && <SquadTab ac={ac} club={club} coach={coach} />}
      {tab === 'market' && <MarketTab ac={ac} club={club} />}
      {tab === 'staff' && <StaffTab ac={ac} club={club} />}
      {tab === 'table' && (
        <Card title={league.name} icon={<Trophy className="h-4 w-4" />}>
          <LeagueTable league={league} clubId={club.clubId} />
        </Card>
      )}
      {tab === 'career' && <CareerTab career={career} ac={ac} coach={coach} />}
      <CoachOverlays career={career} ac={ac} />
    </>
  );
}

// ---------------------------------------------------------------------------
// Bureau
// ---------------------------------------------------------------------------

function OfficeTab({ career, ac, coach }: { career: Career; ac: AfterCareerState; coach: CoachProfile }) {
  const club = ac.club as MgmtClub;
  const league = ac.league;
  const fx = myFixtureThisWeek(ac);
  const act = useAct();
  const cupThisWeek = ac.cups.filter((c) => c.alive && c.weeks[c.round] === ac.week);
  const wage = coachWage(ac);
  if (!league) return null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Prochain match" icon={<Play className="h-4 w-4" />}>
        {fx ? (
          <>
            <div className="flex items-center gap-3 rounded-xl bg-slate-950/60 p-3">
              <ClubCrest club={getClub(club.clubId)} size={36} />
              <div className="min-w-0 flex-1 text-center">
                <p className="text-xs text-slate-400">
                  Journée {fx.round} · {fx.home ? 'à domicile' : 'à l\'extérieur'}
                </p>
                <p className="truncate font-semibold">{getClub(fx.opponentId).name}</p>
                <p className="text-xs text-slate-500">{rankOf(league, fx.opponentId)}e du classement</p>
              </div>
              <ClubCrest club={getClub(fx.opponentId)} size={36} />
            </div>
            <ul className="mt-2 space-y-1 text-xs text-slate-300">
              {opponentReport(ac, fx.opponentId).map((l, i) => (
                <li key={i} className="flex gap-1.5">
                  <Video className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-300" />
                  {l}
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button icon={<Play className="h-4 w-4" />} disabled={!!coach.event} onClick={() => act((c, rng) => startCoachLiveMatch(c, rng))}>
                Vivre le match
              </Button>
              <Button variant="secondary" icon={<FastForward className="h-4 w-4" />} disabled={!!coach.event} onClick={() => act((c, rng) => void advanceAfterCareer(c, rng))}>
                Simuler
              </Button>
            </div>
            {coach.nextMatchMod !== 0 && (
              <p className={`mt-2 text-xs ${coach.nextMatchMod > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                Effet de la semaine (presse, piques) : {coach.nextMatchMod > 0 ? '+' : ''}
                {coach.nextMatchMod.toFixed(1)} de force
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-slate-400">{ac.week <= 2 ? 'Préparation estivale : le championnat débute bientôt.' : 'Pas de match de championnat cette semaine.'}</p>
        )}
        {cupThisWeek.map((c) => (
          <p key={c.name} className="mt-2 rounded-lg bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
            Cette semaine : {c.name}
          </p>
        ))}
        {ac.lastMatch && (
          <div className="mt-3 border-t border-white/10 pt-2 text-sm">
            <p className="text-xs uppercase text-slate-500">Dernier match</p>
            <p>
              {ac.lastMatch.home ? 'vs' : '@'} {ac.lastMatch.opponent} : <b>{ac.lastMatch.score}</b>
            </p>
            {ac.lastMatch.scorers.length > 0 && <p className="text-xs text-slate-400">Buteurs : {ac.lastMatch.scorers.join(', ')}</p>}
          </div>
        )}
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2 text-xs text-slate-400">
          <span>Forme :</span>
          <FormStrip results={coach.lastResults} />
        </div>
      </Card>

      <Card title="Objectifs de la saison" icon={<Target className="h-4 w-4" />}>
        <ul className="space-y-2 text-sm">
          <li className="rounded-lg bg-slate-950/60 px-3 py-2">
            <div className="flex justify-between gap-2">
              <span>Classement : top {club.objectiveRank}</span>
              <span className={rankOf(league, club.clubId) <= club.objectiveRank ? 'text-emerald-300' : 'text-rose-300'}>{rankOf(league, club.clubId)}e</span>
            </div>
          </li>
          {coach.objectives.map((o, i) => {
            const pr = objectiveProgress(ac, o);
            return (
              <li key={i} className="rounded-lg bg-slate-950/60 px-3 py-2">
                <div className="flex justify-between gap-2">
                  <span className="min-w-0">{o.label}</span>
                  <span className={`shrink-0 text-xs ${pr.done ? 'text-emerald-300' : 'text-slate-400'}`}>{pr.text}</span>
                </div>
              </li>
            );
          })}
        </ul>
        {ac.cups.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs">
            {ac.cups.map((c) => (
              <li key={c.name} className="flex justify-between gap-2 border-t border-white/10 pt-1">
                <span className="text-slate-300">{c.name}</span>
                <span className={c.won ? 'text-amber-300' : c.alive ? 'text-emerald-300' : 'text-slate-500'}>{c.won ? 'Vainqueur !' : c.alive ? `En lice (tour ${c.round + 1}/${c.weeks.length})` : 'Éliminé'}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Conseil d'administration" icon={<Building2 className="h-4 w-4" />}>
        <Meter value={club.boardConfidence} tone={club.boardConfidence < 25 ? 'bg-rose-400' : club.boardConfidence < 50 ? 'bg-amber-400' : 'bg-emerald-400'} label={<><span>Confiance</span><span>{Math.round(club.boardConfidence)}/100{club.boardConfidence < 25 ? ' · poste menacé' : ''}</span></>} />
        <div className="mt-3">
          <StatRow label="Budget transferts" value={formatMoneyShort(club.budget)} />
          <StatRow label="Ton salaire" value={`${formatMoneyShort(wage.club)}/sem.`} hint={wage.national > 0 ? `+ ${formatMoneyShort(wage.national)} sélection` : undefined} />
          <StatRow label="Contrat" value={`${coach.contractYears} saison(s)`} />
          <StatRow label="Supporters" value={`${Math.round(club.fanMood)}/100`} />
        </div>
        <p className="mt-2 text-xs text-slate-500">Patrimoine personnel : {formatMoneyShort(career.finances.balance)}</p>
      </Card>

      <Card title="Rapport d'entraînement" icon={<Dumbbell className="h-4 w-4" />}>
        {coach.report.length === 0 ? (
          <p className="text-sm text-slate-400">Le premier rapport arrivera après une semaine de travail.</p>
        ) : (
          <ul className="space-y-1 text-sm text-slate-300">
            {coach.report.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-slate-500">
          Programme : {TRAINING_FOCUS[coach.training.focus].label} · intensité {TRAINING_INTENSITY[coach.training.intensity].label.toLowerCase()}
        </p>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tactique
// ---------------------------------------------------------------------------

function TacticsTab({ club, coach }: { club: MgmtClub; coach: CoachProfile }) {
  const act = useAct();
  const [changing, setChanging] = useState(false);
  const philo = getPhilosophy(coach.philosophy);
  const set = (fn: (c: MgmtClub, k: CoachProfile) => void) =>
    act((c) => {
      const k = ensureCoach(c);
      if (c.afterCareer?.club && k) fn(c.afterCareer.club, k);
    });
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Philosophie de jeu" icon={<Brain className="h-4 w-4" />} action={<Button variant="ghost" className="min-h-9 px-2 text-xs" onClick={() => setChanging((v) => !v)}>{changing ? 'Fermer' : 'Changer'}</Button>}>
        {philo ? (
          <>
            <p className="text-lg font-bold">{philo.label}</p>
            <p className="text-sm italic text-indigo-200">« {philo.tagline} »</p>
            <p className="mt-1 text-sm text-slate-300">{philo.description}</p>
          </>
        ) : (
          <p className="text-sm text-slate-400">Aucune philosophie choisie.</p>
        )}
        {changing && (
          <ul className="mt-3 space-y-2">
            <p className="text-xs text-amber-200">Changer de philosophie déstabilise le groupe (cohésion −15).</p>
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
      <Card title="Plan de match" icon={<ClipboardList className="h-4 w-4" />}>
        <p className="mb-1 text-xs uppercase text-slate-500">Système</p>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {FORMATIONS.map((f) => (
            <Chip
              key={f.id}
              active={club.formation === f.id}
              onClick={() =>
                set((c, k) => {
                  if (c.formation === f.id) return;
                  c.formation = f.id;
                  autoSelect(c.squad, f.id);
                  k.cohesion = Math.max(0, k.cohesion - 3);
                })
              }
            >
              {f.name}
            </Chip>
          ))}
        </div>
        <p className="mb-1 text-xs uppercase text-slate-500">Mentalité</p>
        <div className="mb-1 flex flex-wrap gap-1.5">
          {(Object.keys(MENTALITIES) as Mentality[]).map((m) => (
            <Chip key={m} active={club.mentality === m} onClick={() => set((c) => (c.mentality = m))}>
              {MENTALITIES[m].label}
            </Chip>
          ))}
        </div>
        <p className="mb-3 text-xs text-slate-500">{MENTALITIES[club.mentality].description}</p>
        <label className="mb-3 flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-indigo-500" checked={club.pressing} onChange={(e) => set((c) => (c.pressing = e.target.checked))} />
          Pressing haut <span className="text-xs text-slate-500">(plus d'occasions, plus de fatigue et de blessures)</span>
        </label>
        <p className="mb-1 text-xs uppercase text-slate-500">Causerie d'avant-match</p>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(TEAM_TALKS) as TeamTalk[]).map((t) => (
            <Chip key={t} active={club.talk === t} onClick={() => set((c) => (c.talk = t))}>
              {TEAM_TALKS[t].label}
            </Chip>
          ))}
        </div>
        <p className="mt-1 text-xs text-slate-500">{TEAM_TALKS[club.talk].description}</p>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-indigo-500" checked={coach.autoRotate} onChange={(e) => set((_c, k) => (k.autoRotate = e.target.checked))} />
          Rotation automatique <span className="text-xs text-slate-500">(ton adjoint aligne les joueurs les plus frais)</span>
        </label>
        <p className="mt-1 text-xs text-slate-500">Changer de système coûte un peu de cohésion (−3).</p>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Entraînement
// ---------------------------------------------------------------------------

function TrainingTab({ club, coach }: { club: MgmtClub; coach: CoachProfile }) {
  const act = useAct();
  const tired = [...club.squad].sort((a, b) => (a.fitness ?? 100) - (b.fitness ?? 100)).slice(0, 8);
  const avgFit = Math.round(club.squad.reduce((s, p) => s + (p.fitness ?? 100), 0) / Math.max(1, club.squad.length));
  const bonus = cohesionBonus(coach);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Programme de la semaine" icon={<Dumbbell className="h-4 w-4" />}>
        <p className="mb-1 text-xs uppercase text-slate-500">Thème</p>
        <div className="mb-1 flex flex-wrap gap-1.5">
          {(Object.keys(TRAINING_FOCUS) as TrainingFocus[]).map((f) => (
            <Chip key={f} active={coach.training.focus === f} onClick={() => act((c) => setTraining(c, f, null))}>
              {TRAINING_FOCUS[f].label}
            </Chip>
          ))}
        </div>
        <p className="mb-3 text-xs text-slate-500">{TRAINING_FOCUS[coach.training.focus].description}</p>
        <p className="mb-1 text-xs uppercase text-slate-500">Intensité</p>
        <div className="mb-1 flex flex-wrap gap-1.5">
          {(Object.keys(TRAINING_INTENSITY) as TrainingIntensity[]).map((i) => (
            <Chip key={i} active={coach.training.intensity === i} onClick={() => act((c) => setTraining(c, null, i))}>
              {TRAINING_INTENSITY[i].label}
            </Chip>
          ))}
        </div>
        <p className="text-xs text-slate-500">{TRAINING_INTENSITY[coach.training.intensity].description}</p>
      </Card>
      <Card title="État du groupe" icon={<Activity className="h-4 w-4" />}>
        <Meter value={coach.cohesion} label={<><span>Cohésion</span><span>{Math.round(coach.cohesion)}/100 ({bonus >= 0 ? '+' : ''}{bonus.toFixed(1)} en match)</span></>} />
        <div className="mt-3">
          <Meter value={avgFit} tone={fitnessTone(avgFit)} label={<><span>Condition moyenne</span><span>{avgFit} %</span></>} />
        </div>
        <p className="mt-3 text-xs uppercase text-slate-500">Les plus fatigués</p>
        <ul className="mt-1 space-y-1.5">
          {tired.map((p) => (
            <li key={p.id} className="flex items-center gap-2 text-sm">
              <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              <span className="w-24">
                <Meter value={p.fitness ?? 100} tone={fitnessTone(p.fitness ?? 100)} />
              </span>
              <span className="w-10 text-right text-xs tabular-nums">{Math.round(p.fitness ?? 100)} %</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">Sous 75 %, un joueur perd des points de note en match ; sous 55 %, son risque de blessure grimpe.</p>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Effectif
// ---------------------------------------------------------------------------

function SquadTab({ ac, club, coach }: { ac: AfterCareerState; club: MgmtClub; coach: CoachProfile }) {
  const act = useAct();
  const [open, setOpen] = useState<string | null>(null);
  const xi = assignXI(club.squad, club.formation, true);
  const starters = club.squad.filter((p) => p.starter).length;
  const toggle = (id: string) =>
    act((c) => {
      const p = c.afterCareer?.club?.squad.find((x) => x.id === id);
      if (!p) return;
      const count = c.afterCareer?.club?.squad.filter((x) => x.starter).length ?? 0;
      if (!p.starter && count >= 11) return 'Déjà 11 titulaires : retire d\'abord un joueur.';
      p.starter = !p.starter;
    });
  const sorted = [...club.squad].sort((a, b) => Number(b.starter) - Number(a.starter) || b.gen - a.gen);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
      <Card
        title={`Onze aligné (${club.formation})`}
        icon={<Users className="h-4 w-4" />}
        action={
          <Button variant="secondary" className="min-h-9 px-3 text-xs" onClick={() => act((c) => (c.afterCareer?.club ? (autoSelect(c.afterCareer.club.squad, c.afterCareer.club.formation), 'Meilleur onze sélectionné.') : ''))}>
            Auto
          </Button>
        }
      >
        <ul className="space-y-1 text-sm">
          {xi.map((x, i) => (
            <li key={i} className="flex items-center justify-between gap-2 border-b border-white/10 py-1 last:border-0">
              <span className="w-10 text-xs font-bold text-slate-500">{x.slot}</span>
              <span className={`min-w-0 flex-1 truncate ${x.player && x.player.position !== x.slot ? 'text-amber-200' : ''}`}>
                {x.player?.name ?? '—'}
                {x.player && coach.captainId === x.player.id && <Crown className="ml-1 inline h-3.5 w-3.5 text-amber-300" />}
              </span>
              {x.player && <span className={`h-2 w-2 rounded-full ${fitnessTone(x.player.fitness ?? 100)}`} title={`Condition ${Math.round(x.player.fitness ?? 100)} %`} />}
              <span className="w-7 text-right font-semibold tabular-nums">{x.rating || '—'}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">
          En jaune : hors de son poste naturel. Pastille : condition physique. {starters}/11 titulaires choisis{coach.autoRotate ? ' (la rotation automatique peut les changer avant le match)' : ''}.
        </p>
      </Card>
      <Card title={`Effectif (${club.squad.length})`} icon={<Users className="h-4 w-4" />}>
        <ul className="space-y-1">
          {sorted.map((p) => {
            const isOpen = open === p.id;
            const [lo, hi] = potentialEstimate(ac, p);
            return (
              <li key={p.id} className="rounded-lg bg-slate-950/60 text-sm">
                <button type="button" className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left" onClick={() => setOpen(isOpen ? null : p.id)}>
                  <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {p.name}
                      {coach.captainId === p.id && <Crown className="ml-1 inline h-3.5 w-3.5 text-amber-300" />}
                      {p.homegrown && <Sparkles className="ml-1 inline h-3 w-3 text-sky-300" />}
                      {p.injuredWeeks > 0 && <span className="ml-1 text-xs text-rose-300">blessé {p.injuredWeeks} sem.</span>}
                      {p.leaving && <span className="ml-1 text-xs text-amber-300">part en fin de saison</span>}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {p.age} ans · moral {Math.round(p.morale)} · forme {(p.form ?? 6.5).toFixed(1)} · {p.goals} but(s) · {p.assists ?? 0} passe(s)
                    </p>
                  </div>
                  <span className={`h-2 w-2 shrink-0 rounded-full ${fitnessTone(p.fitness ?? 100)}`} />
                  <span className={`w-8 text-right text-base font-black tabular-nums ${p.starter ? 'text-indigo-200' : ''}`}>{p.gen}</span>
                </button>
                {isOpen && (
                  <div className="border-t border-white/10 px-2.5 pb-2.5 pt-2">
                    <div className="grid grid-cols-2 gap-x-4 text-xs text-slate-400 sm:grid-cols-3">
                      <span>Potentiel : <b className="text-slate-200">{lo === hi ? lo : `${lo}–${hi}`}</b></span>
                      <span>Condition : <b className="text-slate-200">{Math.round(p.fitness ?? 100)} %</b>{fitnessPenalty(p) > 0 ? ` (−${fitnessPenalty(p)})` : ''}</span>
                      <span>Contrat : <b className="text-slate-200">{p.contractYears} an(s)</b></span>
                      <span>Salaire : <b className="text-slate-200">{formatMoneyShort(p.weeklyWage)}/sem.</b></span>
                      <span>Valeur : <b className="text-slate-200">{formatMoneyShort(playerValue(p.gen, p.age))}</b></span>
                      <span>Matchs : <b className="text-slate-200">{p.apps}</b></span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button variant={p.starter ? 'primary' : 'secondary'} className="min-h-9 px-2.5 text-xs" disabled={p.injuredWeeks > 0} onClick={() => toggle(p.id)}>
                        {p.starter ? 'Titulaire ✓' : 'Mettre titulaire'}
                      </Button>
                      {coach.captainId !== p.id && (
                        <Button variant="secondary" className="min-h-9 px-2.5 text-xs" icon={<Crown className="h-3.5 w-3.5" />} onClick={() => act((c) => setCaptain(c, p.id))}>
                          Capitaine
                        </Button>
                      )}
                      {p.contractYears <= 2 && (
                        <Button variant="secondary" className="min-h-9 px-2.5 text-xs" onClick={() => act((c, rng) => renewPlayer(c, p.id, rng))}>
                          Prolonger (+3 ans)
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-slate-500">Touche un joueur pour les détails. <Sparkles className="inline h-3 w-3 text-sky-300" /> = formé au club.</p>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Mercato
// ---------------------------------------------------------------------------

function MarketTab({ ac, club }: { ac: AfterCareerState; club: MgmtClub }) {
  const act = useAct();
  const mid = Math.floor(ac.seasonWeeks / 2);
  const open = ac.week <= 4 || (ac.week >= mid && ac.week <= mid + 2);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Joueurs disponibles" icon={<Search className="h-4 w-4" />} action={<Badge className={open ? 'bg-emerald-500/20 text-emerald-200' : ''}>{open ? 'Mercato ouvert' : 'Mercato fermé'}</Badge>}>
        <p className="mb-2 text-sm">
          Budget transferts : <b>{formatMoneyShort(club.budget)}</b>
        </p>
        {!open && <p className="mb-2 text-xs text-slate-500">Fenêtres : semaines 1 à 4 et semaines {mid} à {mid + 2}.</p>}
        {club.market.length === 0 ? (
          <p className="text-sm text-slate-400">La liste se renouvelle à chaque fenêtre de transferts.</p>
        ) : (
          <ul className="space-y-1.5">
            {club.market.map((p) => {
              const [lo, hi] = potentialEstimate(ac, p);
              return (
                <li key={p.id} className="rounded-lg bg-slate-950/60 px-2.5 py-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.name}</p>
                      <p className="text-[11px] text-slate-500">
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
      <Card title="Vendre" icon={<Users className="h-4 w-4" />}>
        <ul className="space-y-1">
          {[...club.squad]
            .sort((a, b) => b.gen - a.gen)
            .map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-sm">
                <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{p.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {p.age} ans · contrat {p.contractYears} an(s)
                  </p>
                </div>
                <span className="w-8 text-right font-black tabular-nums">{p.gen}</span>
                <Button variant="ghost" className="min-h-9 px-2 text-xs" disabled={!open} onClick={() => act((c, rng) => (c.afterCareer?.club ? sellPlayer(c.afterCareer.club, p.id, rng) : ''))}>
                  ~{formatMoneyShort(playerValue(p.gen, p.age))}
                </Button>
              </li>
            ))}
        </ul>
      </Card>
    </div>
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

function StaffTab({ ac, club }: { ac: AfterCareerState; club: MgmtClub }) {
  const act = useAct();
  return (
    <Card title="Staff technique" icon={<Users className="h-4 w-4" />} action={<Badge>Budget {formatMoneyShort(club.budget)}</Badge>}>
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
                <span className="text-amber-300">{'★'.repeat(lvl)}<span className="text-slate-600">{'★'.repeat(STAFF_MAX - lvl)}</span></span>
              </div>
              <p className="mt-1 text-xs text-slate-400">{s.description}</p>
              <p className="mt-0.5 text-xs text-indigo-200">Par niveau : {s.perLevel}</p>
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

// ---------------------------------------------------------------------------
// Carrière
// ---------------------------------------------------------------------------

function ProfileCard({ coach }: { coach: CoachProfile }) {
  const s = coach.stats;
  return (
    <Card title="Profil d'entraîneur" icon={<Award className="h-4 w-4" />}>
      <Meter value={coach.reputation} tone="bg-amber-400" label={<><span>Réputation</span><span>{coach.reputation}/100</span></>} />
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-slate-950/60 p-2">
          <p className="text-lg font-black">{s.matches}</p>
          <p className="text-[11px] text-slate-400">matchs</p>
        </div>
        <div className="rounded-lg bg-slate-950/60 p-2">
          <p className="text-lg font-black text-emerald-300">{winRate(s)} %</p>
          <p className="text-[11px] text-slate-400">de victoires</p>
        </div>
        <div className="rounded-lg bg-slate-950/60 p-2">
          <p className="text-lg font-black">
            {s.wins}-{s.draws}-{s.losses}
          </p>
          <p className="text-[11px] text-slate-400">V-N-D</p>
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-400">
        Buts : {s.goalsFor} marqués, {s.goalsAgainst} encaissés · cette saison {coach.seasonStats.wins}V {coach.seasonStats.draws}N {coach.seasonStats.losses}D
      </p>
      {coach.awards.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm text-amber-200">
          {coach.awards.map((a, i) => (
            <li key={i} className="flex gap-1.5">
              <Award className="mt-0.5 h-4 w-4 shrink-0" />
              {a}
            </li>
          ))}
        </ul>
      )}
      {coach.spells.length > 0 && (
        <>
          <p className="mt-3 text-xs uppercase text-slate-500">Parcours</p>
          <ul className="mt-1 space-y-1 text-sm">
            {[...coach.spells].reverse().map((sp, i) => (
              <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-3 py-1.5">
                <span className="min-w-0 truncate">
                  {getClub(sp.clubId).name}
                  {sp.youth ? ' U19' : ''} <span className="text-xs text-slate-500">{sp.from}–{sp.to ?? '…'}</span>
                </span>
                <span className="shrink-0 text-xs text-slate-400">
                  {sp.matches} m. · {sp.matches > 0 ? Math.round((sp.wins / sp.matches) * 100) : 0} % · {sp.trophies} 🏆
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function CareerTab({ career, ac, coach }: { career: Career; ac: AfterCareerState; coach: CoachProfile }) {
  const act = useAct();
  const next = nextDiploma(career.diplomas.level);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Compétences" icon={<Brain className="h-4 w-4" />} action={<Badge className={coach.skillPoints > 0 ? 'bg-amber-500/20 text-amber-200' : ''}>{coach.skillPoints} point(s)</Badge>}>
        <p className="mb-2 text-xs text-slate-400">Tu gagnes des points chaque saison (plus si tu remplis tous tes objectifs ou gagnes un trophée).</p>
        <ul className="space-y-2">
          {(Object.keys(SKILLS) as CoachSkill[]).map((k) => (
            <li key={k} className="rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{SKILLS[k].label}</span>
                <span className="flex items-center gap-2">
                  <span className="text-indigo-300">{'●'.repeat(coach.skills[k])}<span className="text-slate-700">{'●'.repeat(SKILL_MAX - coach.skills[k])}</span></span>
                  <Button className="min-h-8 px-2 text-xs" disabled={coach.skillPoints <= 0 || coach.skills[k] >= SKILL_MAX} onClick={() => act((c) => spendSkillPoint(c, k))}>
                    +1
                  </Button>
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {SKILLS[k].description} <span className="text-indigo-200">({SKILLS[k].perLevel})</span>
              </p>
            </li>
          ))}
        </ul>
      </Card>
      <ProfileCard coach={coach} />
      <Card title="Sélection nationale" icon={<Flag className="h-4 w-4" />}>
        {coach.national ? (
          <>
            <p className="text-lg font-bold">
              {getNation(coach.national.nation).flag} {getNation(coach.national.nation).name}
            </p>
            <p className="text-sm text-slate-400">
              Sélectionneur depuis {coach.national.since} · {coach.national.matches} matchs, {coach.national.wins} victoires
            </p>
            {coach.national.tournaments.length > 0 ? (
              <ul className="mt-2 space-y-1 text-sm">
                {coach.national.tournaments.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-400">Prochain grand tournoi : fin de la saison {ac.year % 2 === 0 ? ac.year : ac.year + 1}.</p>
            )}
            <Button variant="ghost" className="mt-2 min-h-9 px-2 text-xs" onClick={() => act((c) => (ensureCoach(c) ? ((ensureCoach(c) as CoachProfile).national = null, 'Tu quittes ton poste de sélectionneur.') : ''))}>
              Démissionner de la sélection
            </Button>
          </>
        ) : (
          <p className="text-sm text-slate-400">Les fédérations s'intéressent aux entraîneurs dont la réputation dépasse 60. Ta réputation : {coach.reputation}.</p>
        )}
      </Card>
      <DiplomaCard career={career}>
        {next && (
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-indigo-500" checked={ac.studying} onChange={(e) => act((c) => (c.afterCareer ? ((c.afterCareer.studying = e.target.checked), '') : ''))} />
            Suivre la {next.name} cette saison ({formatMoneyShort(UEFA_SEASON_COST)}, validée en fin de saison)
          </label>
        )}
      </DiplomaCard>
      {ac.jobOffers.length > 0 && (
        <div className="lg:col-span-2">
          <JobOffers career={career} ac={ac} />
        </div>
      )}
    </div>
  );
}

function JobOffers({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const act = useAct();
  const next = nextDiploma(career.diplomas.level);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Offres d'emploi" icon={<Briefcase className="h-4 w-4" />}>
        {ac.jobOffers.length === 0 ? (
          <EmptyState icon={<Briefcase className="h-6 w-6" />} title="Aucune offre pour l'instant">
            Patiente quelques semaines ou complète tes diplômes : les clubs reviendront vers toi.
          </EmptyState>
        ) : (
          <ul className="space-y-2">
            {ac.jobOffers.map((o, i) => (
              <li key={`${o.clubId}-${i}`} className="flex items-center gap-3 rounded-xl bg-slate-950/60 p-3">
                <ClubCrest club={getClub(o.clubId)} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {getClub(o.clubId).name}
                    {o.youth ? ' — U19' : ''}
                  </p>
                  <p className="text-xs text-slate-400">
                    {o.youth ? 'Championnat U19' : getLeague(o.leagueId).name} · prestige {getClub(o.clubId).prestige} · salaire ≈ {formatMoneyShort(coachWeeklyWage(o.leagueId, o.youth) * (0.8 + (ac.coach?.reputation ?? 30) / 125))}/sem.
                  </p>
                </div>
                <Button className="min-h-11 px-3 text-xs" onClick={() => act((c, rng) => (c.afterCareer?.club ? acceptNewJob(c, i, rng) : takeCoachJob(c, i, rng)))}>
                  Signer
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <DiplomaCard career={career}>
        {next && ac.unemployed && (
          <Button variant="secondary" className="mt-3" disabled={career.finances.balance < UEFA_SEASON_COST} onClick={() => act((c, rng) => studyYear(c, rng))} icon={<GraduationCap className="h-4 w-4" />}>
            Année de formation : {next.name} ({formatMoneyShort(UEFA_SEASON_COST)})
          </Button>
        )}
      </DiplomaCard>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fenêtres : philosophie, événements, match en direct
// ---------------------------------------------------------------------------

function Overlay({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center">
      <div role="dialog" aria-modal="true" className="pb-safe max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl">
        {children}
      </div>
    </div>
  );
}

function CoachOverlays({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const coach = ac.coach;
  if (!coach || !ac.club) return null;
  if (career.pendingEvents.length > 0 && !coach.live) return null;
  if (coach.live) return <LiveMatchOverlay ac={ac} coach={coach} />;
  if (coach.philosophy === null) return <PhilosophyPicker />;
  if (coach.event) return <EventOverlay career={career} coach={coach} />;
  return null;
}

function PhilosophyPicker() {
  const act = useAct();
  return (
    <Overlay>
      <p className="text-xs font-semibold uppercase tracking-widest text-indigo-300">Ta signature</p>
      <h3 className="text-xl font-black">Quelle sera ta philosophie de jeu ?</h3>
      <p className="mt-1 text-sm text-slate-400">Elle influence tes matchs, ton entraînement et tes objectifs. Tu pourras en changer plus tard, au prix de la cohésion du groupe.</p>
      <ul className="mt-4 space-y-2">
        {PHILOSOPHIES.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => act((c) => setPhilosophy(c, p.id))} className="w-full rounded-xl border border-white/10 bg-slate-950/60 p-3 text-left transition-colors hover:border-indigo-400/60 hover:bg-indigo-500/10">
              <p className="font-bold">{p.label}</p>
              <p className="text-xs italic text-indigo-200">« {p.tagline} »</p>
              <p className="mt-1 text-xs text-slate-400">{p.description}</p>
            </button>
          </li>
        ))}
      </ul>
    </Overlay>
  );
}

const EVENT_ICON: Record<string, ReactNode> = {
  press: <Megaphone className="h-5 w-5" />,
  rival: <Megaphone className="h-5 w-5" />,
  national: <Flag className="h-5 w-5" />,
  captain: <Crown className="h-5 w-5" />,
  academy: <Sparkles className="h-5 w-5" />,
  board: <Building2 className="h-5 w-5" />,
};

function EventOverlay({ career, coach }: { career: Career; coach: CoachProfile }) {
  const act = useAct();
  const e = coach.event;
  if (!e) return null;
  void career;
  return (
    <Overlay>
      <div className="flex items-center gap-2 text-indigo-300">
        {EVENT_ICON[e.kind] ?? <Users className="h-5 w-5" />}
        <p className="text-xs font-semibold uppercase tracking-widest">Vestiaire & coulisses</p>
      </div>
      <h3 className="mt-1 text-xl font-black">{e.title}</h3>
      <p className="mt-2 text-sm text-slate-300">{e.text}</p>
      <ul className="mt-4 space-y-2">
        {e.options.map((o) => (
          <li key={o.id}>
            <button type="button" onClick={() => act((c, rng) => answerCoachEvent(c, o.id, rng))} className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2.5 text-left transition-colors hover:border-indigo-400/60 hover:bg-indigo-500/10">
              <p className="font-semibold">{o.label}</p>
              <p className="text-xs text-slate-400">{o.hint}</p>
            </button>
          </li>
        ))}
      </ul>
    </Overlay>
  );
}

function LiveMatchOverlay({ ac, coach }: { ac: AfterCareerState; coach: CoachProfile }) {
  const act = useAct();
  const live = coach.live;
  const club = ac.club as MgmtClub;
  const reduce = typeof document !== 'undefined' && document.documentElement.classList.contains('reduce-motion');
  const startPhase = useRef(live?.phase);
  const [clock, setClock] = useState(() => (live?.phase === 'half' ? (reduce ? 45 : 0) : 90));
  const target = live?.phase === 'half' ? 45 : 90;
  // Après la mi-temps, on reprend l'animation à la 46e minute.
  useEffect(() => {
    if (live?.phase === 'full' && startPhase.current === 'half') {
      startPhase.current = 'full';
      setClock(reduce ? 90 : 46);
    }
  }, [live?.phase, reduce]);
  useEffect(() => {
    if (clock >= target) return;
    const t = window.setTimeout(() => setClock((c) => Math.min(target, c + 1)), 110);
    return () => window.clearTimeout(t);
  }, [clock, target]);
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [clock]);
  if (!live) return null;
  const shown = live.events.filter((e) => e.minute <= clock);
  const myShown = shown.filter((e) => e.kind === 'goal' && e.side === 'me').length;
  const oppShown = shown.filter((e) => e.kind === 'goal' && e.side === 'opp').length;
  const done = clock >= target;
  const mine = getClub(club.clubId);
  const opp = getClub(live.opponentId);
  const home = live.home;
  return (
    <Overlay>
      <p className="text-center text-xs font-semibold uppercase tracking-widest text-indigo-300">{live.competition}</p>
      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex w-24 flex-col items-center gap-1 text-center">
          <ClubCrest club={home ? mine : opp} size={40} />
          <span className="truncate text-xs font-semibold">{(home ? mine : opp).shortName}</span>
        </div>
        <div className="text-center">
          <p className="text-4xl font-black tabular-nums">
            {home ? myShown : oppShown} – {home ? oppShown : myShown}
          </p>
          <p className="text-sm font-semibold text-emerald-300">{clock === 0 ? 'Coup d\'envoi' : `${clock}'`}</p>
        </div>
        <div className="flex w-24 flex-col items-center gap-1 text-center">
          <ClubCrest club={home ? opp : mine} size={40} />
          <span className="truncate text-xs font-semibold">{(home ? opp : mine).shortName}</span>
        </div>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
        <div className="h-full bg-emerald-400 transition-all" style={{ width: `${(clock / 90) * 100}%` }} />
      </div>
      <ul ref={listRef} className="mt-3 max-h-64 space-y-1 overflow-y-auto pr-1 text-sm scrollbar-thin">
        {shown.map((e, i) => (
          <li key={i} className={`flex gap-2 rounded-lg px-2 py-1 ${e.kind === 'goal' ? (e.side === 'me' ? 'bg-emerald-500/15 font-semibold text-emerald-200' : 'bg-rose-500/15 font-semibold text-rose-200') : 'text-slate-300'}`}>
            <span className="w-8 shrink-0 text-right text-xs tabular-nums text-slate-500">{e.minute}'</span>
            <span>
              {e.kind === 'goal' ? '⚽ ' : e.kind === 'yellow' ? '🟨 ' : e.kind === 'save' ? '🧤 ' : ''}
              {e.text}
            </span>
          </li>
        ))}
      </ul>
      {!done && (
        <Button variant="ghost" className="mt-3 min-h-9 w-full text-xs" onClick={() => setClock(target)}>
          Passer
        </Button>
      )}
      {done && live.phase === 'half' && (
        <div className="mt-4">
          <p className="text-sm font-bold">Causerie de la mi-temps</p>
          <p className="text-xs text-slate-400">Possession {live.possession} % · tirs {live.shots[0]}–{live.shots[1]}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(Object.keys(HALFTIME) as HalftimeChoice[]).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() =>
                  act((c, rng) => {
                    const forced = finishCoachLiveMatch(c, h, rng);
                    if (forced) advanceAfterCareer(c, rng, { forced });
                  })
                }
                className={`rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-left transition-colors hover:border-indigo-400/60 hover:bg-indigo-500/10 ${h === 'keep' ? 'col-span-2' : ''}`}
              >
                <p className="text-sm font-semibold">{HALFTIME[h].label}</p>
                <p className="text-[11px] text-slate-400">{HALFTIME[h].description}</p>
              </button>
            ))}
          </div>
        </div>
      )}
      {done && live.phase === 'full' && (
        <div className="mt-4">
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-lg bg-slate-950/60 p-2">
              <p className="font-black">{live.possession} %</p>
              <p className="text-slate-400">possession</p>
            </div>
            <div className="rounded-lg bg-slate-950/60 p-2">
              <p className="font-black">
                {live.shots[0]}–{live.shots[1]}
              </p>
              <p className="text-slate-400">tirs</p>
            </div>
            <div className="rounded-lg bg-slate-950/60 p-2">
              <p className="truncate font-black">{live.motm ?? '—'}</p>
              <p className="text-slate-400">homme du match</p>
            </div>
          </div>
          <Button block className="mt-3" onClick={() => act((c) => (c.afterCareer?.coach ? ((c.afterCareer.coach.live = null), '') : ''))}>
            Retour au bureau
          </Button>
        </div>
      )}
    </Overlay>
  );
}

// Utilitaire pour l'en-tête : le bouton « semaine suivante » est-il bloqué ?
export function coachBlocked(ac: AfterCareerState): boolean {
  const coach = ac.coach;
  return ac.mode === 'coach' && !!coach && !ac.unemployed && (!!coach.event || !!coach.live || coach.philosophy === null);
}
