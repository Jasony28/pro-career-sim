import { useState } from 'react';
import { Award, Brain, Crown, Flag, GraduationCap, History, LogOut, Trophy } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, Career, CoachProfile, CoachSkill } from '../../store/types';
import { getClub } from '../../data/clubs';
import { getNation } from '../../data/nations';
import { UEFA_SEASON_COST } from '../../data/afterCareer';
import { SKILL_MAX, SKILLS } from '../../data/coach';
import { leaveMode, nextDiploma } from '../../engine/afterCareer';
import { ensureCoach, spendSkillPoint, winRate } from '../../engine/coachCareer';
import { formatMoneyShort } from '../../engine/finance';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { Badge, Card, StatTile } from '../ui/Card';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Column, Columns, Deck, Page } from '../ui/Deck';
import { GenBadge } from '../ui/GenBadge';
import { StatBar } from '../ui/StatBar';
import { DiplomaCard } from '../aftercareer/shared';
import { JobOffersCard } from './CoachHome';
import { DifficultyCard } from './CoachRivals';
import { HonoursCard } from './CoachScouting';
import { GoalsChartCard, MatchLogCard, OpponentsCard, OverviewCard, PlayersCard, RecordsCard, SeasonsCard, SplitsCard, TransfersCard } from './CoachStats';

function IdentityCard({ career, ac, coach }: { career: Career; ac: AfterCareerState; coach: CoachProfile }) {
  const s = coach.stats;
  const club = ac.club && !ac.unemployed ? getClub(ac.club.clubId) : null;
  return (
    <section className="relative rounded-2xl border border-white/10 bg-slate-900/90 p-4" style={club ? { backgroundImage: `linear-gradient(135deg, ${club.colors.primary}2e 0%, transparent 60%)` } : undefined}>
      <div className="flex items-center gap-4">
        <GenBadge gen={coach.reputation} size={64} label="RÉP" />
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">Entraîneur</p>
          <p className="truncate text-xl font-black">
            {career.player.firstName} {career.player.lastName}
          </p>
          <p className="text-sm text-slate-400">
            {career.player.age} ans · {club ? `${club.name}${ac.league?.youth ? ' U19' : ''}` : 'sans club'} · {ac.seasonsManaged} saison(s)
          </p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <StatTile label="Matchs" value={s.matches} />
        <StatTile label="Victoires" value={`${winRate(s)} %`} tone="text-emerald-300" />
        <StatTile label="Trophées" value={ac.trophies.length} tone="text-amber-300" />
      </div>
      <p className="mt-2 text-xs tabular-nums text-slate-400">
        {s.wins}V {s.draws}N {s.losses}D · {s.goalsFor} buts marqués, {s.goalsAgainst} encaissés
      </p>
      <div className="mt-3">
        <StatBar label="Réputation" value={coach.reputation} tone="amber" />
      </div>
    </section>
  );
}

function SkillsCard({ coach }: { coach: CoachProfile }) {
  const act = useGameStore((s) => s.afterCareerAct);
  return (
    <Card title="Compétences" icon={<Brain className="h-4 w-4" />} accent={coach.skillPoints > 0 ? 'amber' : undefined} action={<Badge className={coach.skillPoints > 0 ? 'bg-amber-500/20 text-amber-200' : ''}>{coach.skillPoints} point(s)</Badge>}>
      <p className="mb-2 text-xs text-slate-400">Tu gagnes des points chaque saison (plus si tu remplis tous tes objectifs ou gagnes un trophée).</p>
      <ul className="space-y-2">
        {(Object.keys(SKILLS) as CoachSkill[]).map((k) => (
          <li key={k} className="rounded-xl bg-slate-950/60 px-3 py-2 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{SKILLS[k].label}</span>
              <span className="flex items-center gap-2">
                <span className="flex gap-1" aria-label={`Niveau ${coach.skills[k]} sur ${SKILL_MAX}`}>
                  {Array.from({ length: SKILL_MAX }, (_, i) => (
                    <span key={i} className={`h-2 w-4 rounded-full ${i < coach.skills[k] ? 'bg-emerald-400' : 'bg-slate-800'}`} />
                  ))}
                </span>
                <Button className="min-h-9 px-2.5 text-xs" disabled={coach.skillPoints <= 0 || coach.skills[k] >= SKILL_MAX} onClick={() => act((c) => spendSkillPoint(c, k))}>
                  +1
                </Button>
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {SKILLS[k].description} <span className="text-emerald-200">({SKILLS[k].perLevel})</span>
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function NationalCard({ ac, coach }: { ac: AfterCareerState; coach: CoachProfile }) {
  const act = useGameStore((s) => s.afterCareerAct);
  return (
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
          <Button variant="ghost" className="mt-2 min-h-9 px-2 text-xs" onClick={() => act((c) => { const k = ensureCoach(c); if (!k) return ''; k.national = null; return 'Tu quittes ton poste de sélectionneur.'; })}>
            Démissionner de la sélection
          </Button>
        </>
      ) : (
        <p className="text-sm text-slate-400">Les fédérations s'intéressent aux entraîneurs dont la réputation dépasse 60. Ta réputation : {coach.reputation}.</p>
      )}
    </Card>
  );
}

function StudyCard({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const next = nextDiploma(career.diplomas.level);
  return (
    <DiplomaCard career={career}>
      {next && !ac.unemployed && (
        <button
          type="button"
          onClick={() => act((c) => (c.afterCareer ? ((c.afterCareer.studying = !c.afterCareer.studying), '') : ''))}
          aria-pressed={ac.studying}
          className={`mt-3 flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 text-left text-sm ${ac.studying ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-white/10 bg-slate-950/60'}`}
        >
          <GraduationCap className="h-5 w-5 shrink-0 text-emerald-300" />
          <span>
            Suivre la {next.name} cette saison
            <span className="block text-xs text-slate-500">{formatMoneyShort(UEFA_SEASON_COST)}, validée en fin de saison {ac.studying ? '· inscrit ✓' : ''}</span>
          </span>
        </button>
      )}
    </DiplomaCard>
  );
}

function SpellsCard({ ac, coach }: { ac: AfterCareerState; coach: CoachProfile }) {
  return (
    <Card title="Parcours & palmarès" icon={<History className="h-4 w-4" />} action={<Badge>{ac.trophies.length} trophée(s)</Badge>}>
      {ac.trophies.length > 0 && (
        <ul className="mb-3 flex flex-wrap gap-1.5">
          {ac.trophies.map((t, i) => (
            <li key={i}>
              <Badge className="bg-amber-500/15 text-amber-200">
                <Trophy className="h-3 w-3" /> {t}
              </Badge>
            </li>
          ))}
        </ul>
      )}
      {coach.awards.length > 0 && (
        <ul className="mb-3 space-y-1 text-sm text-amber-200">
          {coach.awards.map((a, i) => (
            <li key={i} className="flex gap-1.5">
              <Award className="mt-0.5 h-4 w-4 shrink-0" />
              {a}
            </li>
          ))}
        </ul>
      )}
      {coach.spells.length > 0 && (
        <ul className="space-y-1 text-sm">
          {[...coach.spells].reverse().map((sp, i) => (
            <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-3 py-1.5">
              <span className="min-w-0 truncate">
                {getClub(sp.clubId).name}
                {sp.youth ? ' U19' : ''} <span className="text-xs text-slate-500">{sp.from}–{sp.to ?? '…'}</span>
              </span>
              <span className="shrink-0 text-xs tabular-nums text-slate-400">
                {sp.matches} m · {sp.matches > 0 ? Math.round((sp.wins / sp.matches) * 100) : 0} % · {sp.trophies} 🏆
              </span>
            </li>
          ))}
        </ul>
      )}
      {ac.history.length > 0 && (
        <>
          <p className="mb-1 mt-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Saisons</p>
          <ul className="space-y-1 text-sm">
            {[...ac.history].reverse().map((h, i) => (
              <li key={i} className="rounded-lg bg-slate-950/40 px-3 py-1.5">
                <p className="font-medium">
                  {h.year} · {h.label}
                </p>
                <p className="text-xs text-slate-400">{h.detail}</p>
              </li>
            ))}
          </ul>
        </>
      )}
      {coach.spells.length === 0 && ac.history.length === 0 && <p className="text-sm text-slate-400">Ta première saison est en cours.</p>}
    </Card>
  );
}

function MoreCard({ ac, onLegend }: { ac: AfterCareerState; onLegend: () => void }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const [confirm, setConfirm] = useState(false);
  return (
    <Card title="Ta légende" icon={<Crown className="h-4 w-4" />}>
      <p className="text-sm text-slate-400">Ton passé de joueur, tes trophées et ton bilan de légende restent consultables.</p>
      <Button variant="secondary" className="mt-2" icon={<Crown className="h-4 w-4" />} onClick={onLegend}>
        Mon profil de joueur
      </Button>
      <p className="mt-4 text-sm text-slate-400">Entraîneur, président ou agent : tu peux changer d'aventure à tout moment. Ton historique et tes trophées sont conservés.</p>
      <Button variant="danger" className="mt-2" onClick={() => setConfirm(true)} icon={<LogOut className="h-4 w-4" />}>
        Changer de voie
      </Button>
      <ConfirmDialog
        open={confirm}
        title="Changer de voie ?"
        confirmLabel="Tourner la page"
        danger
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          act((c) => leaveMode(c));
        }}
      >
        Tu quittes ton rôle d'entraîneur{ac.club && !ac.unemployed ? ` (${getClub(ac.club.clubId).name})` : ''} pour revenir au bilan de légende et choisir une autre aventure.
      </ConfirmDialog>
    </Card>
  );
}

/** Onglet Carrière : profil d'entraîneur, compétences, sélection, diplômes, palmarès. */
export function CoachCareerTab({ career, ac, onLegend }: { career: Career; ac: AfterCareerState; onLegend: () => void }) {
  const desktop = useIsDesktop();
  const coach = ac.coach;
  if (!coach) return null;
  const offers = ac.jobOffers.length > 0 && !ac.unemployed ? <JobOffersCard ac={ac} /> : null;
  if (desktop)
    return (
      <Deck
        id="coach-career-pc"
        pages={[
          {
            id: 'profile',
            label: 'Profil',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-4">
                  <IdentityCard career={career} ac={ac} coach={coach} />
                  <DifficultyCard ac={ac} />
                  <MoreCard ac={ac} onLegend={onLegend} />
                </Column>
                <Column className="col-span-4">
                  {offers}
                  <SkillsCard coach={coach} />
                </Column>
                <Column className="col-span-4">
                  <NationalCard ac={ac} coach={coach} />
                  <StudyCard career={career} ac={ac} />
                </Column>
              </Columns>
            ),
          },
          {
            id: 'stats',
            label: 'Statistiques',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-4">
                  <OverviewCard coach={coach} fill />
                </Column>
                <Column className="col-span-4">
                  <SplitsCard coach={coach} />
                  <TransfersCard coach={coach} />
                </Column>
                <Column className="col-span-4">
                  <MatchLogCard coach={coach} fill />
                </Column>
              </Columns>
            ),
          },
          {
            id: 'records',
            label: 'Records & saisons',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-5">
                  <RecordsCard coach={coach} fill />
                </Column>
                <Column className="col-span-7">
                  <GoalsChartCard coach={coach} />
                  <SeasonsCard coach={coach} fill />
                </Column>
              </Columns>
            ),
          },
          {
            id: 'people',
            label: 'Joueurs & adversaires',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-7">
                  <PlayersCard ac={ac} coach={coach} fill />
                </Column>
                <Column className="col-span-5">
                  <OpponentsCard coach={coach} fill />
                </Column>
              </Columns>
            ),
          },
          {
            id: 'history',
            label: 'Parcours & palmarès',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-7">
                  <SpellsCard ac={ac} coach={coach} />
                </Column>
                <Column className="col-span-5">
                  <HonoursCard coach={coach} />
                </Column>
              </Columns>
            ),
          },
        ]}
      />
    );
  return (
    <Deck
      id="coach-career"
      pages={[
        { id: 'profile', label: 'Profil', content: <Page>{offers}<IdentityCard career={career} ac={ac} coach={coach} /><DifficultyCard ac={ac} /><MoreCard ac={ac} onLegend={onLegend} /></Page> },
        { id: 'stats', label: 'Bilan', content: <Page><OverviewCard coach={coach} /><SplitsCard coach={coach} /><TransfersCard coach={coach} /></Page> },
        { id: 'records', label: 'Records', content: <Page><RecordsCard coach={coach} /></Page> },
        { id: 'matches', label: 'Matchs', content: <Page><MatchLogCard coach={coach} /></Page> },
        { id: 'seasons', label: 'Saisons', content: <Page><GoalsChartCard coach={coach} /><SeasonsCard coach={coach} /></Page> },
        { id: 'players', label: 'Joueurs', content: <Page><PlayersCard ac={ac} coach={coach} /></Page> },
        { id: 'opponents', label: 'Adversaires', content: <Page><OpponentsCard coach={coach} /></Page> },
        { id: 'skills', label: 'Compétences', badge: coach.skillPoints, content: <Page><SkillsCard coach={coach} /></Page> },
        { id: 'national', label: 'Sélection & diplômes', content: <Page><NationalCard ac={ac} coach={coach} /><StudyCard career={career} ac={ac} /></Page> },
        { id: 'history', label: 'Palmarès', content: <Page><HonoursCard coach={coach} /><SpellsCard ac={ac} coach={coach} /></Page> },
      ]}
    />
  );
}
