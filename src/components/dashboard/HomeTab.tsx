import { useState } from 'react';
import type { ReactNode } from 'react';
import { CalendarClock, CalendarDays, ChevronRight, Dumbbell, FastForward, HeartPulse, Play, SkipForward, Sparkles, Swords, Target, Users, Wallet } from 'lucide-react';
import type { ActionCategory } from '../../store/types';
import { useCareerView } from '../../hooks/useCareerView';
import { useGameStore } from '../../store/gameStore';
import { ACTION_POINTS_PER_WEEK, getAction } from '../../data/actions';
import { myTeamName, opponentInfo } from '../../engine/teams';
import { fixturesOfWeek, nextFixture, weekInfo } from '../../engine/calendar';
import { energyRiskFactor } from '../../engine/weekEngine';
import { generateObjectives, objectiveProgress } from '../../engine/objectives';
import { SQUAD_STATUS_LABELS, SQUAD_STATUS_ORDER } from '../../engine/squad';
import { Inbox } from '../layout/Inbox';
import { SocialFeed } from '../layout/SocialFeed';
import { Badge, Card } from '../ui/Card';
import { ClubCrest } from '../ui/ClubCrest';
import { BottomSheet } from '../ui/BottomSheet';
import { OpponentMark } from '../ui/OpponentMark';
import { StatBar } from '../ui/StatBar';
import { ActionPicker } from './ActionPicker';
import { NextMatchConditionsCard, SetPiecesCard } from './SetPiecesCard';
import { ChallengeCard } from '../life/PrivateLifePanel';
import { Column, Columns, Deck, Page } from '../ui/Deck';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { LeagueCard, LeagueWaitSheet } from './LeagueCard';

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
        <ul className="space-y-2">
          {fixtures.map((f) => {
            const opp = opponentInfo(f);
            const me = myTeamName(career, f);
            if (fixtures.length > 1) {
              // Semaine à plusieurs matchs : une ligne compacte par match.
              return (
                <li key={f.id} className={`flex items-center gap-2 rounded-xl px-2.5 py-2 ${f.derby ? 'border border-rose-500/40 bg-rose-500/10' : 'bg-slate-950/60'}`}>
                  <Badge className={`shrink-0 ${competitionTone(f.kind, f.competition)}`}>{f.competition}</Badge>
                  <OpponentMark fixture={f} size={24} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {f.home ? 'vs' : '@'} {opp.shortName}
                  </span>
                  <span className="shrink-0 text-[11px] text-slate-500">{f.round}</span>
                </li>
              );
            }
            const home = (
              <span className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
                {f.kind === 'national' ? <span className="text-3xl" aria-hidden>{me.flag}</span> : <ClubCrest club={club} size={38} />}
                <span className="w-full truncate text-sm font-semibold">{me.shortName}</span>
              </span>
            );
            const away = (
              <span className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
                <OpponentMark fixture={f} size={38} />
                <span className="w-full truncate text-sm font-semibold">{opp.shortName}</span>
              </span>
            );
            return (
              <li key={f.id} className={`rounded-xl p-2.5 ${f.derby ? 'border border-rose-500/40 bg-rose-500/10' : 'bg-slate-950/60'}`}>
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
                <div className="mt-2 flex items-center justify-center gap-2 text-xs text-slate-400">
                  {f.home ? 'Domicile' : 'Extérieur'} · Statut prévu <Badge className={status.tone}>{status.label}</Badge>
                </div>
              </li>
            );
          })}
          {fixtures.length > 1 && (
            <li className="flex items-center justify-center gap-2 pt-0.5 text-xs text-slate-400">
              Statut prévu <Badge className={status.tone}>{status.label}</Badge>
            </li>
          )}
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
            <span key={i} className={`h-2.5 w-2.5 rounded-full ${p ? 'bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400/70' : 'bg-slate-800'}`} />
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
            className="flex min-h-12 items-center gap-2.5 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-1.5 text-left transition-colors hover:border-emerald-500/50 active:scale-[0.98]"
          >
            <span className={b.tone}>{b.icon}</span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{b.label}</span>
              <span className="block truncate text-[11px] tabular-nums text-slate-500">{b.hint}</span>
            </span>
          </button>
        ))}
      </div>

      <ol className="mt-2 space-y-1.5">
        {planned.map((p, i) => {
          const def = p ? getAction(p.id) : null;
          return (
            <li key={i}>
              <button
                type="button"
                onClick={() => setPicker({ slot: i })}
                className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm ${def ? 'bg-emerald-500/10 text-emerald-100' : 'border border-dashed border-white/10 text-slate-500 hover:text-slate-300'}`}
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
function ObjectivesCard() {
  const { career } = useCareerView();
  const list = career.objectives?.year === career.clock.year ? career.objectives.list : generateObjectives(career);
  const done = list.filter((o) => o.achieved).length;
  return (
    <Card title="Objectifs du coach" icon={<Target className="h-4 w-4" />} action={<span className="text-xs tabular-nums text-slate-500">{done}/{list.length}</span>}>
      <ul className="space-y-3">
        {list.map((o) => {
          const value = objectiveProgress(career, o);
          const rating = o.kind === 'rating';
          return (
            <li key={o.kind}>
              <StatBar
                label={o.label}
                value={Math.min(o.target, value)}
                max={o.target}
                display={rating ? (value > 0 ? value.toFixed(2) : '—') : `${value} / ${o.target}`}
                tone={o.achieved ? 'emerald' : 'sky'}
                size="sm"
              />
              <p className="mt-0.5 text-[11px] text-slate-500">
                {o.achieved ? 'Atteint · ' : ''}Prime : {o.rewardWeeks} sem. de salaire
              </p>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[11px] text-slate-500">Bilan en fin de saison : prime et confiance du coach si réussi, place remise en question sinon.</p>
    </Card>
  );
}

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
  const simulateWeeks = useGameStore((s) => s.simulateWeeks);
  const [confirmSim, setConfirmSim] = useState(false);
  const fixtures = fixturesOfWeek(career.season, career.clock.week);
  const canPlay = fixtures.length > 0 && !career.player.injury && career.player.suspension === 0;
  const blocked = career.pendingEvents.length > 0;
  const inLeague = !!career.league;

  const startSimulation = (): void => setConfirmSim(true);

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
      {canPlay ? (
        <>
          Jouer<span className="hidden min-[420px]:inline lg:inline"> le match</span>
        </>
      ) : (
        <>
          <span className="hidden min-[420px]:inline lg:inline">Semaine suivante</span>
          <span className="min-[420px]:hidden lg:hidden">Suivant</span>
        </>
      )}
    </button>
  );
  const skip = canPlay ? (
    <button
      type="button"
      onClick={() => simulateWeeks(1)}
      disabled={blocked}
      title="Passer le match : il est simulé directement, sans le jouer en direct"
      aria-label="Passer le match"
      className="flex min-h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-emerald-500/30 bg-slate-900 px-3 text-xs font-semibold text-emerald-300 hover:text-white disabled:opacity-50"
    >
      <SkipForward className="h-4 w-4" />
      <span>Passer</span>
    </button>
  ) : null;
  const secondary = inLeague ? null : (
    <button
      type="button"
      onClick={startSimulation}
      disabled={blocked}
      title="Simulation accélérée : jusqu'au prochain match important, ou 1 mois complet"
      aria-label="Simulation accélérée"
      className="flex min-h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-slate-900 px-3 text-xs font-semibold text-slate-300 hover:text-white disabled:opacity-50"
    >
      <FastForward className="h-4 w-4" />
      <span className={floating ? 'hidden min-[380px]:inline' : ''}>Avancer</span>
    </button>
  );

  return (
    <>
      {floating ? (
        <div className="pointer-events-none fixed inset-x-0 z-20 px-3 lg:hidden" style={{ bottom: 'calc(64px + env(safe-area-inset-bottom) + 10px)' }}>
          <div className="pointer-events-auto mx-auto flex max-w-2xl gap-2 rounded-3xl bg-slate-950/80 p-1.5 backdrop-blur">
            {primary}
            {skip}
            {secondary}
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          {primary}
          {skip}
          {secondary}
        </div>
      )}
      {blocked && !floating && <p className="text-xs text-amber-400">Un événement attend ta réponse avant de continuer.</p>}
      {inLeague && <LeagueWaitSheet />}
      <BottomSheet open={confirmSim} onClose={() => setConfirmSim(false)} title="Simulation accélérée" maxWidth="sm:max-w-md">
        <p className="text-sm text-slate-400">Tes actions planifiées sont répétées chaque semaine et les matchs sont résolus automatiquement.</p>
        <div className="mt-3 space-y-2">
          <button
            type="button"
            onClick={() => {
              setConfirmSim(false);
              simulateUntilEvent();
            }}
            className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-white/10 bg-slate-900/90 px-4 text-left hover:border-sky-500/40"
          >
            <FastForward className="h-5 w-5 shrink-0 text-sky-400" />
            <span>
              <span className="block text-sm font-semibold">Jusqu'au prochain match important</span>
              <span className="block text-xs text-slate-500">S'arrête sur un événement, une blessure ou un changement de statut (12 semaines max).</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirmSim(false);
              simulateWeeks(4);
            }}
            className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-white/10 bg-slate-900/90 px-4 text-left hover:border-violet-500/40"
          >
            <CalendarDays className="h-5 w-5 shrink-0 text-violet-400" />
            <span>
              <span className="block text-sm font-semibold">Simuler 1 mois</span>
              <span className="block text-xs text-slate-500">4 semaines d'affilée, tous les matchs inclus. S'arrête seulement sur un choix à faire ou une blessure.</span>
            </span>
          </button>
        </div>
      </BottomSheet>
    </>
  );
}

/**
 * Écran 1 — Accueil & semaine.
 * Mobile : empilement (match → PA → relations → actualités) + CTA flottant.
 * PC : Bento 12 colonnes (4 / 5 / 3).
 */
export function HomeTab() {
  const desktop = useIsDesktop();
  const { unread } = useCareerView();
  if (desktop) {
    return (
      <Deck
        id="home-pc"
        pages={[
          {
            id: 'dashboard',
            label: 'Tableau de bord',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-4">
                  <LeagueCard />
                  <StatusRelationsCard />
                  <ObjectivesCard />
                  <ChallengeCard />
                </Column>
                <Column className="col-span-5">
                  <NextAppointmentCard />
                  <WeeklyActionsCard />
                  <div className="mt-auto">
                    <AdvanceCTA />
                  </div>
                </Column>
                <Column className="col-span-3">
                  <Inbox fill />
                </Column>
              </Columns>
            ),
          },
          {
            id: 'match',
            label: 'Match & presse',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-4">
                  <RecentFormCard />
                  <NextMatchConditionsCard />
                </Column>
                <Column className="col-span-5">
                  <SetPiecesCard />
                </Column>
                <Column className="col-span-3">
                  <SocialFeed fill />
                </Column>
              </Columns>
            ),
          },
        ]}
      />
    );
  }
  return (
    <Deck
      id="home"
      footer={<AdvanceCTA />}
      pages={[
        {
          id: 'week',
          label: 'Semaine',
          content: (
            <Page>
              <NextAppointmentCard />
              <LeagueCard />
              <WeeklyActionsCard />
            </Page>
          ),
        },
        {
          id: 'club',
          label: 'Club',
          content: (
            <Page>
              <StatusRelationsCard />
              <ObjectivesCard />
              <ChallengeCard />
            </Page>
          ),
        },
        {
          id: 'inbox',
          label: 'Messages',
          badge: unread,
          content: (
            <Page>
              <Inbox fill />
            </Page>
          ),
        },
        {
          id: 'press',
          label: 'Presse',
          content: (
            <Page>
              <SocialFeed fill />
            </Page>
          ),
        },
        {
          id: 'form',
          label: 'Forme',
          content: (
            <Page>
              <RecentFormCard />
              <NextMatchConditionsCard />
            </Page>
          ),
        },
        {
          id: 'setpieces',
          label: 'Tireurs',
          content: <SetPiecesCard />,
        },
      ]}
    />
  );
}
