import { useState } from 'react';
import type { ReactNode } from 'react';
import { CalendarClock, ChevronRight, Dumbbell, FastForward, HeartPulse, Play, Sparkles, Swords, Users, Wallet } from 'lucide-react';
import type { ActionCategory } from '../../store/types';
import { useCareerView } from '../../hooks/useCareerView';
import { useGameStore } from '../../store/gameStore';
import { ACTION_POINTS_PER_WEEK, getAction } from '../../data/actions';
import { myTeamName, opponentInfo } from '../../engine/teams';
import { fixturesOfWeek, nextFixture, weekInfo } from '../../engine/calendar';
import { energyRiskFactor } from '../../engine/weekEngine';
import { SQUAD_STATUS_LABELS, SQUAD_STATUS_ORDER } from '../../engine/squad';
import { Inbox } from '../layout/Inbox';
import { Badge, Card } from '../ui/Card';
import { ClubCrest } from '../ui/ClubCrest';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { OpponentMark } from '../ui/OpponentMark';
import { StatBar } from '../ui/StatBar';
import { ActionPicker } from './ActionPicker';
import { NextMatchConditionsCard, SetPiecesCard } from './SetPiecesCard';
import { ChallengeCard } from '../life/PrivateLifePanel';

/** Couleur du badge de compétition. */
function competitionTone(kind: string, competition: string): string {
  if (kind === 'europe') return competition.includes('Champions') ? 'bg-sky-500/15 text-sky-300' : 'bg-orange-500/15 text-orange-300';
  if (kind === 'national') return 'bg-violet-500/15 text-violet-300';
  if (kind === 'cup') return 'bg-amber-500/15 text-amber-300';
  if (kind === 'friendly') return 'bg-slate-800 text-slate-300';
  return 'bg-emerald-500/15 text-emerald-300';
}

/** Statut prévu du joueur pour le prochain match. */
function useExpectedStatus(): { label: string; tone: string } {
  const { career } = useCareerView();
  const { player } = career;
  if (player.injury) return { label: 'Blessé', tone: 'bg-rose-500/15 text-rose-300' };
  if (player.suspension > 0) return { label: 'Suspendu', tone: 'bg-rose-500/15 text-rose-300' };
  if (player.squadStatus === 'starter' || player.squadStatus === 'star') return { label: 'Titulaire', tone: 'bg-emerald-500/15 text-emerald-300' };
  if (player.squadStatus === 'rotation') return { label: 'Rotation', tone: 'bg-amber-500/15 text-amber-300' };
  return { label: 'Remplaçant', tone: 'bg-slate-800 text-slate-300' };
}

/** 1. Carte « Prochain rendez-vous » : affiche du match ou événement de la semaine. */
function NextAppointmentCard() {
  const { career, club } = useCareerView();
  const { clock, season } = career;
  const info = weekInfo(clock.week);
  const fixtures = fixturesOfWeek(season, clock.week);
  const status = useExpectedStatus();
  const upcoming = fixtures.length === 0 ? nextFixture(season, clock.week) : undefined;

  return (
    <Card title={fixtures.length > 0 ? 'Prochain rendez-vous' : 'Cette semaine'} icon={<CalendarClock className="h-4 w-4" />} accent="emerald" action={<span className="text-xs font-semibold tabular-nums text-slate-500">Semaine {clock.week}</span>}>
      {fixtures.length === 0 ? (
        <div>
          <p className="text-lg font-semibold">{info.tags[0] ?? 'Semaine sans match'}</p>
          {info.tags.length > 1 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {info.tags.slice(1).map((t) => (
                <Badge key={t} className="bg-sky-500/15 text-sky-300">
                  {t}
                </Badge>
              ))}
            </div>
          )}
          <p className="mt-2 text-sm text-slate-400">
            Pas de match cette semaine : profite de tes Points d'Action pour progresser ou récupérer.
            {upcoming && (
              <>
                {' '}
                Prochain match : <span className="text-slate-200">{opponentInfo(upcoming).name}</span> (S{upcoming.week}, {upcoming.competition}).
              </>
            )}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {fixtures.map((f) => {
            const opp = opponentInfo(f);
            const me = myTeamName(career, f);
            const home = (
              <span className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center">
                {f.kind === 'national' ? <span className="text-3xl" aria-hidden>{me.flag}</span> : <ClubCrest club={club} size={44} />}
                <span className="w-full truncate text-sm font-semibold">{me.shortName}</span>
              </span>
            );
            const away = (
              <span className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center">
                <OpponentMark fixture={f} size={44} />
                <span className="w-full truncate text-sm font-semibold">{opp.shortName}</span>
              </span>
            );
            return (
              <li key={f.id} className={`rounded-xl p-3 ${f.derby ? 'border border-rose-500/40 bg-rose-500/10' : 'bg-slate-950/60'}`}>
                <div className="mb-2 flex flex-wrap items-center justify-center gap-1.5">
                  <Badge className={competitionTone(f.kind, f.competition)}>{f.competition}</Badge>
                  <Badge className="bg-slate-800 text-slate-300">{f.round}</Badge>
                  {f.derby && <Badge className="bg-rose-500/20 text-rose-300">Derby</Badge>}
                </div>
                <div className="flex items-center gap-2">
                  {f.home ? home : away}
                  <span className="shrink-0 text-xs font-semibold uppercase tracking-wider text-slate-500">vs</span>
                  {f.home ? away : home}
                </div>
                <div className="mt-3 flex items-center justify-center gap-2 text-xs text-slate-400">
                  {f.home ? 'Domicile' : 'Extérieur'} · Statut prévu <Badge className={status.tone}>{status.label}</Badge>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

const ACTION_BUTTONS: Array<{ category: ActionCategory; label: string; hint: string; icon: ReactNode; tone: string }> = [
  { category: 'training', label: "S'entraîner", hint: '−6 à −26% énergie', icon: <Dumbbell className="h-5 w-5" />, tone: 'text-emerald-400' },
  { category: 'recovery', label: 'Récupérer', hint: '+ énergie · risque ↓', icon: <HeartPulse className="h-5 w-5" />, tone: 'text-sky-400' },
  { category: 'relations', label: 'Relations', hint: 'Coach · vestiaire · fans', icon: <Users className="h-5 w-5" />, tone: 'text-violet-400' },
  { category: 'private', label: 'Hors-terrain', hint: 'Famille · sorties', icon: <Wallet className="h-5 w-5" />, tone: 'text-amber-400' },
];

/** 2. Panneau des 3 Points d'Action hebdomadaires. */
function WeeklyActionsCard() {
  const { career } = useCareerView();
  const { player } = career;
  const [picker, setPicker] = useState<{ slot: number; category?: ActionCategory } | null>(null);
  const planned = Array.from({ length: ACTION_POINTS_PER_WEEK }, (_, i) => career.plannedActions[i] ?? null);
  const used = planned.filter(Boolean).length;
  const nextFree = planned.findIndex((p) => p === null);
  const risk = energyRiskFactor(player.gauges.energy);

  const openCategory = (category: ActionCategory): void => {
    setPicker({ slot: nextFree === -1 ? ACTION_POINTS_PER_WEEK - 1 : nextFree, category });
  };

  return (
    <Card
      title="Actions hebdomadaires"
      icon={<Sparkles className="h-4 w-4" />}
      action={
        <span className="flex items-center gap-1.5" aria-label={`${used} Points d'Action planifiés sur ${ACTION_POINTS_PER_WEEK}`}>
          {planned.map((p, i) => (
            <span key={i} className={`h-2.5 w-2.5 rounded-full ${p ? 'bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400/70' : 'bg-slate-700'}`} />
          ))}
          <span className="ml-1 text-xs font-semibold tabular-nums text-slate-300">
            {used} / {ACTION_POINTS_PER_WEEK} PA
          </span>
        </span>
      }
    >
      <div className="grid grid-cols-2 gap-2">
        {ACTION_BUTTONS.map((b) => (
          <button
            key={b.category}
            type="button"
            onClick={() => openCategory(b.category)}
            className="flex min-h-[64px] items-center gap-3 rounded-xl border border-white/10 bg-slate-950/60 p-3 text-left transition-colors hover:border-emerald-500/50 active:scale-[0.98]"
          >
            <span className={b.tone}>{b.icon}</span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{b.label}</span>
              <span className="block truncate text-[11px] tabular-nums text-slate-500">{b.hint}</span>
            </span>
          </button>
        ))}
      </div>

      <ol className="mt-3 space-y-1.5">
        {planned.map((p, i) => {
          const def = p ? getAction(p.id) : null;
          return (
            <li key={i}>
              <button
                type="button"
                onClick={() => setPicker({ slot: i })}
                className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm ${def ? 'bg-emerald-500/10 text-emerald-100' : 'border border-dashed border-white/10 text-slate-500 hover:text-slate-300'}`}
              >
                <span className="w-9 shrink-0 text-xs font-semibold tabular-nums text-slate-500">PA {i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{def ? `${def.name}${p?.param ? ` · ${p.param}` : ''}` : 'Libre — choisis une action'}</span>
                {def && def.energy !== 0 && (
                  <span className={`text-xs font-semibold tabular-nums ${def.energy > 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {def.energy > 0 ? '+' : ''}
                    {def.energy}%
                  </span>
                )}
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-600" />
              </button>
            </li>
          );
        })}
      </ol>

      {risk > 1 && !player.injury && (
        <p className={`mt-2 text-xs ${risk >= 3 ? 'text-rose-400' : 'text-amber-400'}`}>Énergie basse : risque de blessure ×{risk.toFixed(1)}. Pense à récupérer.</p>
      )}
      {player.injury && <p className="mt-2 text-xs text-rose-400">Blessé ({player.injury.weeksRemaining} sem.) : privilégie la rééducation.</p>}
      {player.suspension > 0 && <p className="mt-2 text-xs text-amber-400">Suspendu pour {player.suspension} match(s) officiel(s).</p>}

      {picker && <ActionPicker slot={picker.slot} category={picker.category} onClose={() => setPicker(null)} />}
    </Card>
  );
}

/** 3. Statut dans le club + relations. */
function StatusRelationsCard() {
  const { career } = useCareerView();
  const { player } = career;
  const idx = SQUAD_STATUS_ORDER.indexOf(player.squadStatus);
  return (
    <Card title="Statut & relations" icon={<Users className="h-4 w-4" />}>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="text-slate-400">Statut au club</span>
        <span className="font-semibold text-emerald-300">{SQUAD_STATUS_LABELS[player.squadStatus]}</span>
      </div>
      <div className="flex gap-1" aria-label={`Statut : ${SQUAD_STATUS_LABELS[player.squadStatus]}`}>
        {SQUAD_STATUS_ORDER.map((s, i) => (
          <span key={s} className={`h-1.5 flex-1 rounded-full ${i <= idx ? 'bg-emerald-500' : 'bg-slate-800'}`} title={SQUAD_STATUS_LABELS[s]} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-slate-600">
        <span>Réserve</span>
        <span>Titulaire</span>
        <span>Capitaine</span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
        <StatBar label="Coach" value={player.relations.coach} size="sm" />
        <StatBar label="Vestiaire" value={player.relations.dressingRoom} size="sm" />
        <StatBar label="Fans" value={player.relations.fans} size="sm" />
        <StatBar label="Médias" value={player.relations.media} size="sm" />
      </div>
    </Card>
  );
}

/** Forme : 5 derniers matchs (résultat + note). */
function RecentFormCard() {
  const { career } = useCareerView();
  const played = career.season.fixtures.filter((f) => f.result).slice(-5);
  return (
    <Card title="Forme · 5 derniers matchs" icon={<Swords className="h-4 w-4" />}>
      {played.length === 0 ? (
        <p className="text-sm text-slate-500">Aucun match joué cette saison.</p>
      ) : (
        <ul className="grid grid-cols-5 gap-1.5">
          {played.map((f) => {
            const r = f.result!;
            const won = r.goalsFor > r.goalsAgainst || r.penalties === 'won';
            const lost = r.goalsFor < r.goalsAgainst || r.penalties === 'lost';
            const rating = r.played && r.rating !== null ? r.rating : null;
            return (
              <li key={f.id} className="flex flex-col items-center gap-1 rounded-lg bg-slate-950/60 py-2" title={`${opponentInfo(f).name} ${r.goalsFor}–${r.goalsAgainst}`}>
                <span className={`flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-bold ${won ? 'bg-emerald-500 text-slate-950' : lost ? 'bg-rose-500 text-white' : 'bg-slate-600 text-white'}`}>
                  {won ? 'V' : lost ? 'D' : 'N'}
                </span>
                <span className="text-[11px] tabular-nums text-slate-400">
                  {r.goalsFor}–{r.goalsAgainst}
                </span>
                <span className={`text-xs font-semibold tabular-nums ${rating === null ? 'text-slate-600' : rating >= 7 ? 'text-emerald-400' : rating >= 6 ? 'text-amber-400' : 'text-rose-400'}`}>
                  {rating === null ? '—' : rating.toFixed(1)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** 5. Bouton CTA principal (+ secondaire). `floating` : pilule fixe au-dessus de la BottomNav. */
function AdvanceCTA({ floating }: { floating?: boolean }) {
  const { career } = useCareerView();
  const nextWeek = useGameStore((s) => s.nextWeek);
  const simulateUntilEvent = useGameStore((s) => s.simulateUntilEvent);
  const [confirmSim, setConfirmSim] = useState(false);
  const fixtures = fixturesOfWeek(career.season, career.clock.week);
  const canPlay = fixtures.length > 0 && !career.player.injury && career.player.suspension === 0;
  const blocked = career.pendingEvents.length > 0;

  const startSimulation = (): void => {
    if (career.settings.confirmSimulation) setConfirmSim(true);
    else simulateUntilEvent();
  };

  const primary = (
    <button
      type="button"
      onClick={nextWeek}
      disabled={blocked}
      className={`flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-base font-semibold shadow-lg transition-colors active:scale-[0.98] disabled:opacity-50 ${
        canPlay ? 'bg-emerald-500 text-slate-950 shadow-emerald-500/20 hover:bg-emerald-400' : 'bg-sky-500 text-slate-950 shadow-sky-500/20 hover:bg-sky-400'
      }`}
    >
      <Play className="h-5 w-5" />
      {canPlay ? 'Jouer le match' : 'Semaine suivante'}
    </button>
  );
  const secondary = (
    <button
      type="button"
      onClick={startSimulation}
      disabled={blocked}
      title="Les semaines défilent jusqu'au prochain match important ou événement (12 semaines max)"
      aria-label="Avancer jusqu'au match"
      className="flex min-h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-slate-900 px-3 text-xs font-semibold text-slate-300 hover:text-white disabled:opacity-50"
    >
      <FastForward className="h-4 w-4" />
      <span className={floating ? 'hidden min-[380px]:inline' : ''}>Avancer jusqu'au match</span>
    </button>
  );

  return (
    <>
      {floating ? (
        <div className="pointer-events-none fixed inset-x-0 z-20 px-3 lg:hidden" style={{ bottom: 'calc(64px + env(safe-area-inset-bottom) + 10px)' }}>
          <div className="pointer-events-auto mx-auto flex max-w-2xl gap-2 rounded-3xl bg-slate-950/80 p-1.5 backdrop-blur">
            {primary}
            {secondary}
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          {primary}
          {secondary}
        </div>
      )}
      {blocked && !floating && <p className="text-xs text-amber-400">Un événement attend ta réponse avant de continuer.</p>}
      <ConfirmDialog
        open={confirmSim}
        title="Simulation accélérée"
        confirmLabel="Simuler"
        onConfirm={() => {
          setConfirmSim(false);
          simulateUntilEvent();
        }}
        onCancel={() => setConfirmSim(false)}
      >
        Les semaines défilent (12 au maximum) avec tes actions planifiées, jusqu'au prochain match important, une blessure, un changement de statut ou la fin de saison. Les
        matchs sont résolus automatiquement.
      </ConfirmDialog>
    </>
  );
}

/**
 * Écran 1 — Accueil & semaine.
 * Mobile : empilement (match → PA → relations → actualités) + CTA flottant.
 * PC : Bento 12 colonnes (4 / 5 / 3).
 */
export function HomeTab() {
  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-12 lg:items-start lg:gap-5">
      {/* Colonne centre (PC) — en premier sur mobile */}
      <div className="contents lg:col-span-5 lg:col-start-5 lg:row-start-1 lg:flex lg:flex-col lg:gap-5">
        <div className="order-1 lg:order-none">
          <NextAppointmentCard />
        </div>
        <div className="order-2 lg:order-none">
          <ChallengeCard />
        </div>
        <div className="order-3 lg:order-none">
          <WeeklyActionsCard />
        </div>
        <div className="hidden lg:block">
          <AdvanceCTA />
        </div>
      </div>

      {/* Colonne gauche (PC) */}
      <div className="contents lg:col-span-4 lg:col-start-1 lg:row-start-1 lg:flex lg:flex-col lg:gap-5">
        <div className="order-4 lg:order-none">
          <StatusRelationsCard />
        </div>
        <div className="order-6 lg:order-none">
          <RecentFormCard />
        </div>
        <div className="order-7 lg:order-none">
          <NextMatchConditionsCard />
        </div>
        <div className="order-8 lg:order-none">
          <SetPiecesCard />
        </div>
      </div>

      {/* Colonne droite (PC) : boîte de réception */}
      <div className="order-5 lg:sticky lg:top-20 lg:order-none lg:col-span-3 lg:col-start-10 lg:row-start-1">
        <Inbox limit={5} scroll />
      </div>

      <AdvanceCTA floating />
    </div>
  );
}
