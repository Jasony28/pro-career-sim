import { useState } from 'react';
import { Mic, Briefcase, Building2, CalendarClock, CalendarDays, ChevronRight, ClipboardList, Dumbbell, FastForward, GraduationCap, Play, SkipForward, Swords, Target, Trophy, Video } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, Career, CoachProfile, MgmtClub, MgmtLeague } from '../../store/types';
import { getClub } from '../../data/clubs';
import { getLeague } from '../../data/leagues';
import { TRAINING_FOCUS, TRAINING_INTENSITY } from '../../data/coach';
import { UEFA_SEASON_COST } from '../../data/afterCareer';
import { acceptNewJob, acceptPoachOffer, coachWage, coachWeeklyWage, declinePoachOffer, nextDiploma, studyYear, takeCoachJob } from '../../engine/afterCareer';
import { objectiveProgress, opponentReport } from '../../engine/coachCareer';
import { pendingLiveMatches, startCoachLive, weekMatches } from '../../engine/coachMatch';
import type { WeekMatch } from '../../engine/coachMatch';
import { rankOf, sortedTable } from '../../engine/management';
import { formatMoneyShort } from '../../engine/finance';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { Inbox } from '../layout/Inbox';
import { Badge, Card, EmptyState, StatRow } from '../ui/Card';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { ClubCrest } from '../ui/ClubCrest';
import { Column, Columns, Deck, Page } from '../ui/Deck';
import { StatBar } from '../ui/StatBar';
import { DiplomaCard, FormStrip } from '../aftercareer/shared';
import { coachNav } from './CoachScreen';
import { useCoachAdvance } from './coachUi';
import { RivalLine } from './CoachRivals';
import { coachBlocked } from './CoachDialogs';
import { CampCard } from './CoachDressing';
import { SeasonReviewCard } from './CoachContracts';
import { DirectionCard } from './CoachClub';
import { derbyName } from '../../engine/clubLife';
import { bigMatchThisWeek, holdPress, PRESS_TONES, pressDone } from '../../engine/press';
import { peekRival } from '../../engine/rivals';

function competitionTone(kind: WeekMatch['kind'], name: string): string {
  if (kind === 'europe') return name.includes('Champions') ? 'bg-sky-500/15 text-sky-300' : 'bg-orange-500/15 text-orange-300';
  if (kind === 'cup') return 'bg-amber-500/15 text-amber-300';
  return 'bg-emerald-500/15 text-emerald-300';
}

/** Prochain rendez-vous : les matchs de la semaine (championnat et coupes). */
function WeekMatchesCard({ ac, coach, club, league }: { ac: AfterCareerState; coach: CoachProfile; club: MgmtClub; league: MgmtLeague }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const matches = weekMatches(ac);
  const blocked = coachBlocked(ac);
  const mine = getClub(club.clubId);
  const firstLeague = matches.find((m) => m.kind === 'league' && !m.played && m.opponentId);
  const nextRound = ac.week - 1;
  const upcoming = matches.length === 0 ? league.fixtures.find((f) => f.round >= Math.max(1, nextRound) && (f.home === club.clubId || f.away === club.clubId) && f.hg === null) : undefined;
  return (
    <Card title={matches.length > 0 ? 'Prochain rendez-vous' : 'Cette semaine'} icon={<CalendarClock className="h-4 w-4" />} accent="emerald" action={<span className="text-xs font-semibold tabular-nums text-slate-500">Semaine {ac.week}</span>}>
      {matches.length === 0 ? (
        <div>
          <p className="text-lg font-semibold">{ac.week <= 2 ? 'Préparation estivale' : 'Semaine sans match'}</p>
          <p className="mt-1 text-sm text-slate-400">
            {ac.week <= 2 ? 'Stage, matchs amicaux et mise en place de ton projet de jeu.' : 'Profite de la semaine pour travailler à l\'entraînement.'}
            {upcoming && (
              <>
                {' '}
                Prochain match : <span className="text-slate-200">{getClub(upcoming.home === club.clubId ? upcoming.away : upcoming.home).name}</span> (J{upcoming.round}).
              </>
            )}
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {matches.map((m, i) => {
            const opp = m.opponentId ? getClub(m.opponentId) : null;
            const res = coach.weekPlayed?.find((p) => p.kind === m.kind && (m.kind === 'league' || p.cupIndex === m.cupIndex));
            const homeSide = (
              <span className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
                <ClubCrest club={mine} size={matches.length > 1 ? 30 : 38} />
                <span className="w-full truncate text-sm font-semibold">{mine.shortName}</span>
              </span>
            );
            const awaySide = (
              <span className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
                {opp ? <ClubCrest club={opp} size={matches.length > 1 ? 30 : 38} /> : <span className="grid h-9 w-9 place-items-center rounded-full bg-slate-800 text-lg">?</span>}
                <span className="w-full truncate text-sm font-semibold">{opp?.shortName ?? 'Tirage au sort'}</span>
              </span>
            );
            return (
              <li key={i} className={`rounded-xl p-2.5 ${res ? 'bg-slate-950/40' : 'bg-slate-950/60'}`}>
                <div className="mb-2 flex flex-wrap items-center justify-center gap-1.5">
                  <Badge className={competitionTone(m.kind, m.competition)}>{m.competition}</Badge>
                  <Badge className="bg-slate-800 text-slate-300">{m.round}</Badge>
                  {m.kind === 'league' && opp && <Badge className="bg-slate-800 text-slate-400">{rankOf(league, opp.id)}e</Badge>}
                  {opp && derbyName(ac, opp.id) && <Badge className="bg-rose-500/15 text-rose-200">🔥 {derbyName(ac, opp.id)}</Badge>}
                </div>
                <div className="flex items-center gap-2">
                  {m.home ? homeSide : awaySide}
                  <span className="shrink-0 text-center">
                    {res ? (
                      <span className="text-2xl font-black tabular-nums">
                        {m.home ? res.myGoals : res.oppGoals}–{m.home ? res.oppGoals : res.myGoals}
                      </span>
                    ) : (
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">vs</span>
                    )}
                  </span>
                  {m.home ? awaySide : homeSide}
                </div>
                <div className="mt-2 flex items-center justify-center gap-2 text-xs text-slate-400">
                  {m.home ? 'Domicile' : 'Extérieur'}
                  {res ? (
                    <Badge className="bg-emerald-500/15 text-emerald-300">Joué en direct{res.pensScore ? ` · t.a.b. ${res.pensScore}` : ''}</Badge>
                  ) : (
                    <Button className="min-h-9 px-3 text-xs" icon={<Play className="h-3.5 w-3.5" />} disabled={blocked} onClick={() => act((c, rng) => startCoachLive(c, rng, { kind: m.kind, cupIndex: m.cupIndex }))}>
                      Vivre ce match
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {firstLeague?.opponentId && (
        <ul className="mt-2 space-y-1 text-xs text-slate-300">
          {opponentReport(ac, firstLeague.opponentId).map((l, i) => (
            <li key={i} className="flex gap-1.5">
              <Video className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" />
              {l}
            </li>
          ))}
        </ul>
      )}
      {coach.nextMatchMod !== 0 && (
        <p className={`mt-2 text-xs ${coach.nextMatchMod > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
          Effet de la semaine (presse, piques) : {coach.nextMatchMod > 0 ? '+' : ''}
          {coach.nextMatchMod.toFixed(1)} de force
        </p>
      )}
    </Card>
  );
}

/** Mini-classement autour de ton club. */
function LeagueMiniCard({ ac, club, league }: { ac: AfterCareerState; club: MgmtClub; league: MgmtLeague }) {
  const rows = sortedTable(league);
  const me = rows.findIndex((r) => r.clubId === club.clubId);
  const n = rows.length;
  const pick = new Set<number>([0, 1, 2, me - 1, me, me + 1].filter((i) => i >= 0 && i < n));
  const ids = [...pick].sort((a, b) => a - b);
  return (
    <Card
      title={league.name}
      icon={<Trophy className="h-4 w-4" />}
      action={
        <button type="button" onClick={() => coachNav.go('season')} className="flex min-h-9 items-center gap-0.5 rounded-lg px-2 text-xs text-slate-400 hover:bg-slate-800 hover:text-white">
          Classement <ChevronRight className="h-3.5 w-3.5" />
        </button>
      }
    >
      <ul className="space-y-0.5 text-sm">
        {ids.map((i, k) => {
          const r = rows[i];
          if (!r) return null;
          const gap = k > 0 && i - (ids[k - 1] ?? i) > 1;
          return (
            <li key={r.clubId}>
              {gap && <span className="block text-center text-[10px] leading-3 text-slate-600">⋯</span>}
              <span className={`flex items-center gap-2 rounded-lg px-2 py-1 ${r.clubId === club.clubId ? 'bg-emerald-500/15 font-semibold text-emerald-100' : ''}`}>
                <span className={`w-5 text-right text-xs tabular-nums ${i < 2 && league.tier > 1 && !league.youth ? 'text-emerald-300' : i >= n - 3 && !league.youth ? 'text-rose-300' : 'text-slate-500'}`}>{i + 1}</span>
                <ClubCrest club={getClub(r.clubId)} size={18} />
                <span className="min-w-0 flex-1 truncate">{getClub(r.clubId).shortName}</span>
                <span className="w-8 text-right text-xs tabular-nums text-slate-400">{r.played}</span>
                <span className="w-9 text-right font-bold tabular-nums">{r.points}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <RivalLine ac={ac} />
    </Card>
  );
}

function ObjectivesCard({ ac, coach, club, league }: { ac: AfterCareerState; coach: CoachProfile; club: MgmtClub; league: MgmtLeague }) {
  const rank = rankOf(league, club.clubId);
  const n = league.clubIds.length;
  const done = coach.objectives.filter((o) => objectiveProgress(ac, o).done).length + (rank <= club.objectiveRank ? 1 : 0);
  return (
    <Card title="Objectifs du conseil" icon={<Target className="h-4 w-4" />} action={<span className="text-xs tabular-nums text-slate-500">{done}/{coach.objectives.length + 1}</span>}>
      <ul className="space-y-3">
        <li>
          <StatBar label={`Classement : top ${club.objectiveRank}`} value={n - rank + 1} max={n} display={`${rank}e`} tone={rank <= club.objectiveRank ? 'emerald' : rank <= club.objectiveRank + 2 ? 'amber' : 'rose'} size="sm" />
        </li>
        {coach.objectives.map((o, i) => {
          const pr = objectiveProgress(ac, o);
          const inverted = o.kind === 'conceded';
          const value = o.kind === 'unbeaten_home' ? (pr.done ? 1 : 0) : inverted ? Math.max(0, o.target - pr.value) : Math.min(o.target, pr.value);
          return (
            <li key={i}>
              <StatBar label={o.label} value={value} max={Math.max(1, o.target)} display={pr.text} tone={pr.done ? 'emerald' : 'sky'} size="sm" />
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[11px] text-slate-500">Bilan en fin de saison : réputation, points de compétence et confiance du conseil.</p>
    </Card>
  );
}

function BoardCard({ career, ac, coach, club }: { career: Career; ac: AfterCareerState; coach: CoachProfile; club: MgmtClub }) {
  const wage = coachWage(ac);
  return (
    <Card title="Conseil & club" icon={<Building2 className="h-4 w-4" />}>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <StatBar label="Confiance du conseil" value={club.boardConfidence} size="sm" />
        <StatBar label="Supporters" value={club.fanMood} size="sm" />
      </div>
      {club.boardConfidence < 25 && <p className="mt-2 text-xs font-semibold text-rose-300">Ton poste est menacé : il faut des résultats, vite.</p>}
      <div className="mt-2">
        <StatRow label="Budget transferts" value={formatMoneyShort(club.budget)} />
        <StatRow label="Ton salaire" value={`${formatMoneyShort(wage.club)}/sem.`} hint={wage.national > 0 ? `+ ${formatMoneyShort(wage.national)} sélection` : undefined} />
        <StatRow label="Contrat" value={`${coach.contractYears} saison(s)`} />
        <StatRow label="Patrimoine" value={formatMoneyShort(career.finances.balance)} />
      </div>
    </Card>
  );
}

function FormCard({ coach }: { coach: CoachProfile }) {
  const s = coach.seasonStats;
  return (
    <Card title="Forme & vestiaire" icon={<Swords className="h-4 w-4" />}>
      <div className="flex items-center justify-between gap-2">
        <FormStrip results={coach.lastResults} />
        <span className="text-xs tabular-nums text-slate-400">
          Saison : {s.wins}V {s.draws}N {s.losses}D · {s.goalsFor}–{s.goalsAgainst}
        </span>
      </div>
      <div className="mt-3">
        <StatBar label="Cohésion du groupe" value={coach.cohesion} size="sm" />
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-xs uppercase tracking-wider text-slate-500">
        <Dumbbell className="h-3.5 w-3.5" /> Rapport d'entraînement
      </p>
      {coach.report.length === 0 ? (
        <p className="mt-1 text-sm text-slate-400">Le premier rapport arrivera après une semaine de travail.</p>
      ) : (
        <ul className="mt-1 space-y-1 text-sm text-slate-300">
          {coach.report.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-slate-500">
        Programme : {TRAINING_FOCUS[coach.training.focus].label} · intensité {TRAINING_INTENSITY[coach.training.intensity].label.toLowerCase()}
      </p>
    </Card>
  );
}

function JournalCard({ ac, fill }: { ac: AfterCareerState; fill?: boolean }) {
  return (
    <Card title="Journal" icon={<ClipboardList className="h-4 w-4" />} fill={fill}>
      {ac.log.length === 0 ? (
        <p className="text-sm text-slate-400">Rien à signaler pour l'instant.</p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {ac.log.slice(0, 40).map((l, i) => (
            <li key={i} className="flex gap-2">
              <span className="w-14 shrink-0 text-xs tabular-nums text-slate-500">
                {l.year} S{l.week}
              </span>
              <span className={l.tone === 'good' ? 'text-emerald-300' : l.tone === 'bad' ? 'text-rose-300' : 'text-slate-300'}>{l.text}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function JobOffersCard({ ac }: { ac: AfterCareerState }) {
  const act = useGameStore((s) => s.afterCareerAct);
  return (
    <Card title="Offres d'emploi" icon={<Briefcase className="h-4 w-4" />} accent={ac.jobOffers.length > 0 ? 'amber' : undefined}>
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
                  {o.youth ? 'Championnat U19' : getLeague(o.leagueId).name} · prestige {getClub(o.clubId).prestige} · ≈ {formatMoneyShort(coachWeeklyWage(o.leagueId, o.youth) * (0.8 + (ac.coach?.reputation ?? 30) / 125))}/sem.
                </p>
              </div>
              <Button className="min-h-11 px-3 text-xs" onClick={() => act((c, rng) => (c.afterCareer?.club && !c.afterCareer.unemployed ? acceptNewJob(c, i, rng) : takeCoachJob(c, i, rng)))}>
                Signer
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Conférence de presse avant un gros match. */
export function PressCard({ ac }: { ac: AfterCareerState }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const big = bigMatchThisWeek(ac);
  const done = pressDone(ac);
  const press = ac.coach?.press;
  if (!big && !done) return null;
  if (done && press)
    return (
      <Card title="Conférence de presse" icon={<Mic className="h-4 w-4" />}>
        <p className="text-sm text-slate-300">{press.text}</p>
        <p className="mt-1 text-[11px] text-slate-500">Le verdict tombera après le match contre {getClub(press.opponentId).shortName}.</p>
      </Card>
    );
  if (!big) return null;
  const c = getClub(big.opponentId);
  const rival = peekRival(ac, big.opponentId);
  return (
    <Card title="Conférence de presse" icon={<Mic className="h-4 w-4" />} accent="sky">
      <div className="flex items-center gap-3">
        <ClubCrest club={c} size={34} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{big.reason}</p>
          <p className="truncate text-xs text-slate-400">
            {big.competition} · {big.round} · {big.home ? 'domicile' : 'extérieur'} · {rival.name} en face
          </p>
        </div>
      </div>
      <p className="mt-2 text-sm text-slate-300">Les micros se tendent : « Comment abordez-vous ce match ? »</p>
      <ul className="mt-2 space-y-1.5">
        {PRESS_TONES.map((t) => (
          <li key={t.id}>
            <button type="button" onClick={() => act((k, rng) => holdPress(k, t.id, rng))} className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-left hover:border-sky-400/60">
              <span className="block text-sm font-semibold">
                {t.label} <span className="font-normal italic text-slate-300">{t.quote}</span>
              </span>
              <span className="block text-[11px] text-slate-500">{t.hint}</span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Un club plus huppé du championnat veut te débaucher en cours de saison. */
export function PoachOfferCard({ ac }: { ac: AfterCareerState }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const offer = ac.poachOffer;
  const league = ac.league;
  if (!offer || !league || !ac.club) return null;
  const c = getClub(offer.clubId);
  const rank = rankOf(league, offer.clubId);
  return (
    <Card title="Un club te veut" icon={<Briefcase className="h-4 w-4" />} accent="violet">
      <div className="flex items-center gap-3">
        <ClubCrest club={c} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{c.name}</p>
          <p className="text-xs text-slate-400">
            {rank}e de {league.name} · prestige {c.prestige} · réponse avant la semaine {offer.until + 1}
          </p>
        </div>
      </div>
      <p className="mt-2 text-sm text-slate-300">
        Son président vient de limoger l'entraîneur et te propose le poste tout de suite. Tu reprendrais son effectif et son classement ; {getClub(ac.club.clubId).shortName} nommerait un successeur. Une éventuelle campagne européenne ne te suivrait pas.
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button onClick={() => act((k, rng) => acceptPoachOffer(k, rng))}>Accepter</Button>
        <Button variant="secondary" onClick={() => act((k) => declinePoachOffer(k))}>
          Rester fidèle
        </Button>
      </div>
    </Card>
  );
}

/** Bouton principal (comme « Jouer le match » du jeu de base) + simulation accélérée. */
function CoachCTA({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const advance = useCoachAdvance();
  const [sheet, setSheet] = useState(false);
  const pending = ac.unemployed ? [] : pendingLiveMatches(ac);
  const blocked = coachBlocked(ac) || career.pendingEvents.length > 0;
  const canPlay = pending.length > 0;
  return (
    <>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={blocked}
          onClick={() => (canPlay ? act((c, rng) => startCoachLive(c, rng)) : advance(1))}
          className={`flex min-h-[52px] min-w-0 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-4 text-base font-semibold shadow-lg transition-colors active:scale-[0.98] disabled:opacity-50 ${
            canPlay ? 'bg-emerald-500 text-slate-950 shadow-emerald-500/20 hover:bg-emerald-400' : 'bg-sky-500 text-slate-950 shadow-sky-500/20 hover:bg-sky-400'
          }`}
        >
          <Play className="h-5 w-5" />
          {canPlay ? 'Jouer le match' : ac.unemployed ? 'Attendre une semaine' : 'Semaine suivante'}
        </button>
        {canPlay && (
          <button
            type="button"
            onClick={() => advance(1)}
            disabled={blocked}
            title="Passer : le match est simulé directement"
            className="flex min-h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-emerald-500/30 bg-slate-900 px-3 text-xs font-semibold text-emerald-300 hover:text-white disabled:opacity-50"
          >
            <SkipForward className="h-4 w-4" />
            Passer
          </button>
        )}
        <button
          type="button"
          onClick={() => setSheet(true)}
          disabled={blocked}
          title="Simulation accélérée"
          className="flex min-h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-slate-900 px-3 text-xs font-semibold text-slate-300 hover:text-white disabled:opacity-50"
        >
          <FastForward className="h-4 w-4" />
          <span className="hidden min-[420px]:inline">Avancer</span>
        </button>
      </div>
      {blocked && <p className="mt-1 text-xs text-amber-400">Une décision t'attend avant de continuer.</p>}
      <BottomSheet open={sheet} onClose={() => setSheet(false)} title="Simulation accélérée" maxWidth="sm:max-w-md">
        <p className="text-sm text-slate-400">Les matchs sont simulés avec tes réglages. La simulation s'arrête sur chaque décision à prendre.</p>
        <div className="mt-3 space-y-2">
          <button type="button" onClick={() => (setSheet(false), advance(4))} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-white/10 bg-slate-900/90 px-4 text-left hover:border-sky-500/40">
            <CalendarDays className="h-5 w-5 shrink-0 text-sky-400" />
            <span>
              <span className="block text-sm font-semibold">Simuler 1 mois</span>
              <span className="block text-xs text-slate-500">4 semaines d'affilée, tous les matchs inclus.</span>
            </span>
          </button>
          <button type="button" onClick={() => (setSheet(false), advance(80))} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-white/10 bg-slate-900/90 px-4 text-left hover:border-violet-500/40">
            <FastForward className="h-5 w-5 shrink-0 text-violet-400" />
            <span>
              <span className="block text-sm font-semibold">Jusqu'à la fin de la saison</span>
              <span className="block text-xs text-slate-500">Bilan de fin de saison, distinctions et mercato d'été.</span>
            </span>
          </button>
        </div>
      </BottomSheet>
    </>
  );
}

function UnemployedHome({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const desktop = useIsDesktop();
  const next = nextDiploma(career.diplomas.level);
  const diploma = (
    <DiplomaCard career={career}>
      {next && (
        <Button variant="secondary" className="mt-3" disabled={career.finances.balance < UEFA_SEASON_COST} onClick={() => act((c, rng) => studyYear(c, rng))} icon={<GraduationCap className="h-4 w-4" />}>
          Année de formation : {next.name} ({formatMoneyShort(UEFA_SEASON_COST)})
        </Button>
      )}
    </DiplomaCard>
  );
  if (desktop)
    return (
      <Deck
        id="coach-home-idle-pc"
        pages={[
          {
            id: 'offers',
            label: 'Offres',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-5">
                  <JobOffersCard ac={ac} />
                  <div className="mt-auto">
                    <CoachCTA career={career} ac={ac} />
                  </div>
                </Column>
                <Column className="col-span-4">{diploma}</Column>
                <Column className="col-span-3">
                  <Inbox fill />
                </Column>
              </Columns>
            ),
          },
          { id: 'journal', label: 'Journal', content: <JournalCard ac={ac} fill /> },
        ]}
      />
    );
  return (
    <Deck
      id="coach-home-idle"
      footer={<CoachCTA career={career} ac={ac} />}
      pages={[
        { id: 'offers', label: 'Offres', content: <Page><JobOffersCard ac={ac} />{diploma}</Page> },
        { id: 'inbox', label: 'Messages', badge: career.inbox.filter((m) => !m.read).length, content: <Page><Inbox fill /></Page> },
        { id: 'journal', label: 'Journal', content: <Page><JournalCard ac={ac} fill /></Page> },
      ]}
    />
  );
}

/** Onglet Accueil de l'entraîneur : même découpage que l'accueil du joueur. */
export function CoachHome({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const desktop = useIsDesktop();
  const coach = ac.coach;
  const club = ac.club;
  const league = ac.league;
  if (ac.unemployed || !club || !league || !coach) return <UnemployedHome career={career} ac={ac} />;
  const unread = career.inbox.filter((m) => !m.read).length;
  const offers = ac.poachOffer ? <PoachOfferCard ac={ac} /> : ac.jobOffers.length > 0 ? <JobOffersCard ac={ac} /> : null;
  if (desktop)
    return (
      <Deck
        id="coach-home-pc"
        pages={[
          {
            id: 'dashboard',
            label: 'Tableau de bord',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-4">
                  <LeagueMiniCard ac={ac} club={club} league={league} />
                  <ObjectivesCard ac={ac} coach={coach} club={club} league={league} />
                </Column>
                <Column className="col-span-5">
                  {offers}
                  <SeasonReviewCard ac={ac} />
                  <CampCard ac={ac} />
                  <PressCard ac={ac} />
                  <WeekMatchesCard ac={ac} coach={coach} club={club} league={league} />
                  <div className="mt-auto">
                    <CoachCTA career={career} ac={ac} />
                  </div>
                </Column>
                <Column className="col-span-3">
                  <Inbox fill />
                </Column>
              </Columns>
            ),
          },
          {
            id: 'club',
            label: 'Club & vestiaire',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-4">
                  <BoardCard career={career} ac={ac} coach={coach} club={club} />
                  <FormCard coach={coach} />
                </Column>
                <Column className="col-span-4">
                  <DirectionCard ac={ac} club={club} />
                </Column>
                <Column className="col-span-4">
                  <JournalCard ac={ac} fill />
                </Column>
              </Columns>
            ),
          },
        ]}
      />
    );
  return (
    <Deck
      id="coach-home"
      footer={<CoachCTA career={career} ac={ac} />}
      pages={[
        {
          id: 'week',
          label: 'Semaine',
          content: (
            <Page>
              {offers}
              <SeasonReviewCard ac={ac} />
              <CampCard ac={ac} />
              <PressCard ac={ac} />
              <WeekMatchesCard ac={ac} coach={coach} club={club} league={league} />
              <LeagueMiniCard ac={ac} club={club} league={league} />
            </Page>
          ),
        },
        {
          id: 'club',
          label: 'Club',
          content: (
            <Page>
              <ObjectivesCard ac={ac} coach={coach} club={club} league={league} />
              <BoardCard career={career} ac={ac} coach={coach} club={club} />
              <DirectionCard ac={ac} club={club} />
            </Page>
          ),
        },
        { id: 'form', label: 'Vestiaire', content: <Page><FormCard coach={coach} /></Page> },
        { id: 'inbox', label: 'Messages', badge: unread, content: <Page><Inbox fill /></Page> },
        { id: 'journal', label: 'Journal', content: <Page><JournalCard ac={ac} fill /></Page> },
      ]}
    />
  );
}
