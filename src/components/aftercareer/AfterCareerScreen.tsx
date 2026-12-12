import { useState } from 'react';
import type { ReactNode } from 'react';
import { Briefcase, Building2, ChevronsRight, ClipboardList, Crown, GraduationCap, Home, LogOut, Search, Shield, Trophy, Users } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, Career, Mentality, MgmtClub, MgmtLeague, MgmtPlayer, TeamTalk } from '../../store/types';
import { getClub } from '../../data/clubs';
import { getLeague } from '../../data/leagues';
import { DIPLOMAS, FORMATIONS, MENTALITIES, SCOUT_REGIONS, STADIUM_EXPANSIONS, TEAM_TALKS, TICKET_PRICES, UEFA_SEASON_COST, getDiploma } from '../../data/afterCareer';
import {
  acceptNewJob,
  attendance,
  buyClub,
  clubPrice,
  coachWeeklyWage,
  hireCoach,
  injectFunds,
  investInSquad,
  leaveMode,
  nextDiploma,
  purchasableClubs,
  sellClub,
  setTicketPrice,
  startExpansion,
  strengthPointCost,
  studyYear,
  takeCoachJob,
} from '../../engine/afterCareer';
import { agentWindowOpen, answerOffer, careForClient, observeProspect, offerCommission, potentialRange, scoutRegion, signChance, signProspect } from '../../engine/agency';
import { assignXI, autoSelect, buyPlayer, playerValue, rankOf, sellPlayer, sortedTable } from '../../engine/management';
import { formatMoneyShort } from '../../engine/finance';
import { Badge, Card, EmptyState, StatRow } from '../ui/Card';
import { Button } from '../ui/Button';
import { ClubCrest } from '../ui/ClubCrest';
import { ConfirmDialog } from '../ui/ConfirmDialog';

const MODE_LABEL: Record<AfterCareerState['mode'], string> = { coach: 'Entraîneur', owner: 'Président', agent: 'Agent de joueurs' };

/** Écran principal de l'après-carrière. */
export function AfterCareerScreen() {
  const career = useGameStore((s) => s.career);
  const advance = useGameStore((s) => s.afterCareerAdvance);
  const act = useGameStore((s) => s.afterCareerAct);
  const quitToMenu = useGameStore((s) => s.quitToMenu);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const ac = career?.afterCareer;
  if (!career || !ac) return null;
  const name = `${career.player.firstName} ${career.player.lastName}`;
  const idle = (ac.mode === 'owner' && !ac.club) || (ac.mode === 'coach' && ac.unemployed);

  return (
    <div className="pt-safe pb-safe min-h-screen bg-gradient-to-b from-indigo-950/40 via-slate-950 to-slate-950">
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-indigo-300">Après-carrière · {MODE_LABEL[ac.mode]}</p>
            <p className="truncate text-lg font-bold">{name}</p>
            <p className="text-xs text-slate-400">
              Saison {ac.year} · semaine {Math.min(ac.week, ac.seasonWeeks)}/{ac.seasonWeeks} · patrimoine {formatMoneyShort(career.finances.balance)} · {getDiploma(career.diplomas.level).name}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => advance(1)} icon={<ChevronsRight className="h-4 w-4" />} disabled={ac.mode === 'coach' && ac.unemployed && ac.jobOffers.length > 0}>
              {idle ? 'Attendre une semaine' : 'Semaine suivante'}
            </Button>
            <Button variant="secondary" onClick={() => advance(80)} disabled={ac.mode === 'coach' && ac.unemployed && ac.jobOffers.length > 0}>
              Jusqu'à la fin de saison
            </Button>
            <Button variant="ghost" onClick={() => setConfirmLeave(true)} icon={<LogOut className="h-4 w-4" />}>
              Changer de voie
            </Button>
            <Button variant="ghost" onClick={quitToMenu} icon={<Home className="h-4 w-4" />}>
              Menu
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-5">
        {ac.mode === 'coach' && <CoachMode career={career} ac={ac} />}
        {ac.mode === 'owner' && <OwnerMode career={career} ac={ac} />}
        {ac.mode === 'agent' && <AgentMode career={career} ac={ac} />}
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <JournalCard ac={ac} />
          <HistoryCard ac={ac} />
        </div>
      </main>
      <ConfirmDialog
        open={confirmLeave}
        title="Changer de voie ?"
        confirmLabel="Tourner la page"
        danger
        onCancel={() => setConfirmLeave(false)}
        onConfirm={() => {
          setConfirmLeave(false);
          act((c) => leaveMode(c));
        }}
      >
        Tu quittes ton rôle actuel ({MODE_LABEL[ac.mode].toLowerCase()}) pour revenir au bilan de légende et choisir une autre aventure. Ton historique et tes trophées sont conservés.
        {ac.mode === 'owner' && ac.club ? ' Tu dois d\'abord revendre ton club.' : ''}
      </ConfirmDialog>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Éléments communs
// ---------------------------------------------------------------------------

function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: Array<{ id: T; label: string }> }) {
  return (
    <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-slate-900/90 p-1 scrollbar-thin">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          role="tab"
          aria-selected={value === it.id}
          onClick={() => onChange(it.id)}
          className={`min-h-11 shrink-0 rounded-lg px-3 text-sm font-semibold transition-colors ${value === it.id ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:bg-slate-700'}`}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

function JournalCard({ ac }: { ac: AfterCareerState }) {
  return (
    <Card title="Journal" icon={<ClipboardList className="h-4 w-4" />}>
      {ac.log.length === 0 ? (
        <p className="text-sm text-slate-400">Rien à signaler pour l'instant.</p>
      ) : (
        <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1 text-sm scrollbar-thin">
          {ac.log.slice(0, 30).map((l, i) => (
            <li key={i} className="flex gap-2">
              <span className="shrink-0 text-xs text-slate-500">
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

function HistoryCard({ ac }: { ac: AfterCareerState }) {
  return (
    <Card title="Palmarès & parcours" icon={<Trophy className="h-4 w-4" />} action={<Badge>{ac.trophies.length} trophée(s)</Badge>}>
      {ac.trophies.length > 0 && <p className="mb-2 text-sm text-amber-200">{ac.trophies.join(' · ')}</p>}
      {ac.history.length === 0 ? (
        <p className="text-sm text-slate-400">Ta première saison est en cours.</p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {[...ac.history].reverse().map((h, i) => (
            <li key={i} className="rounded-lg bg-slate-950/60 px-3 py-2">
              <p className="font-semibold">
                {h.year} · {h.label}
              </p>
              <p className="text-xs text-slate-400">{h.detail}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function LeagueTable({ league, clubId }: { league: MgmtLeague; clubId: string }) {
  const rows = sortedTable(league);
  const n = rows.length;
  return (
    <div className="overflow-x-auto scrollbar-thin">
      <table className="w-full min-w-[420px] text-sm">
        <thead>
          <tr className="text-xs text-slate-500">
            <th className="py-1 text-left">#</th>
            <th className="py-1 text-left">Club</th>
            <th className="py-1 text-right">J</th>
            <th className="py-1 text-right">G-N-P</th>
            <th className="py-1 text-right">Diff.</th>
            <th className="py-1 text-right">Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.clubId} className={`border-t border-white/10 ${r.clubId === clubId ? 'bg-indigo-500/15 font-semibold' : ''}`}>
              <td className={`py-1.5 ${i < 2 && !league.youth && league.tier > 1 ? 'text-emerald-300' : i >= n - 3 && !league.youth ? 'text-rose-300' : 'text-slate-400'}`}>{i + 1}</td>
              <td className="py-1.5">{getClub(r.clubId).name}</td>
              <td className="py-1.5 text-right">{r.played}</td>
              <td className="py-1.5 text-right text-slate-400">
                {r.won}-{r.drawn}-{r.lost}
              </td>
              <td className="py-1.5 text-right">{r.gf - r.ga > 0 ? `+${r.gf - r.ga}` : r.gf - r.ga}</td>
              <td className="py-1.5 text-right font-bold">{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function nextFixture(ac: AfterCareerState): { opponentId: string; home: boolean; round: number } | null {
  const league = ac.league;
  const club = ac.club;
  if (!league || !club) return null;
  const round = ac.week - 2;
  const f = league.fixtures.find((x) => x.round === round && (x.home === club.clubId || x.away === club.clubId));
  if (!f) return null;
  return { opponentId: f.home === club.clubId ? f.away : f.home, home: f.home === club.clubId, round };
}

function MatchCard({ ac }: { ac: AfterCareerState }) {
  const next = nextFixture(ac);
  const club = ac.club;
  const cupThisWeek = ac.cups.filter((c) => c.alive && c.weeks[c.round] === ac.week);
  return (
    <Card title="Matchs" icon={<Shield className="h-4 w-4" />}>
      {next && club ? (
        <div className="flex items-center gap-3 rounded-xl bg-slate-950/60 p-3">
          <ClubCrest club={getClub(club.clubId)} size={36} />
          <div className="min-w-0 flex-1 text-center">
            <p className="text-xs text-slate-400">Journée {next.round} · {next.home ? 'à domicile' : 'à l\'extérieur'}</p>
            <p className="truncate font-semibold">{getClub(next.opponentId).name}</p>
            <p className="text-xs text-slate-500">Force adverse {ac.league?.strengths[next.opponentId] ?? '—'}</p>
          </div>
          <ClubCrest club={getClub(next.opponentId)} size={36} />
        </div>
      ) : (
        <p className="text-sm text-slate-400">{ac.week <= 2 ? 'Préparation estivale : le championnat débute bientôt.' : 'Pas de match de championnat cette semaine.'}</p>
      )}
      {cupThisWeek.map((c) => (
        <p key={c.name} className="mt-2 rounded-lg bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
          Cette semaine : {c.name}
        </p>
      ))}
      {ac.lastMatch && (
        <div className="mt-3 text-sm">
          <p className="text-xs uppercase text-slate-500">Dernier match</p>
          <p>
            {ac.lastMatch.home ? 'vs' : '@'} {ac.lastMatch.opponent} : <b>{ac.lastMatch.score}</b>
          </p>
          {ac.lastMatch.scorers.length > 0 && <p className="text-xs text-slate-400">Buteurs : {ac.lastMatch.scorers.join(', ')}</p>}
        </div>
      )}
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
  );
}

// ---------------------------------------------------------------------------
// Mode Entraîneur
// ---------------------------------------------------------------------------

type CoachTab = 'match' | 'squad' | 'market' | 'table' | 'club';

function CoachMode({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const [tab, setTab] = useState<CoachTab>('match');
  if (ac.unemployed || !ac.club || !ac.league) return <JobOffers career={career} ac={ac} />;
  const club = ac.club;
  const league = ac.league;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <ClubCrest club={getClub(club.clubId)} size={44} />
        <div>
          <p className="text-xl font-black">
            {getClub(club.clubId).name}
            {league.youth ? ' U19' : ''}
          </p>
          <p className="text-sm text-slate-400">
            {league.name} · {rankOf(league, club.clubId)}e · objectif top {club.objectiveRank} · confiance du conseil {Math.round(club.boardConfidence)}/100
          </p>
        </div>
      </div>
      <Tabs<CoachTab>
        value={tab}
        onChange={setTab}
        items={[
          { id: 'match', label: 'Match & tactique' },
          { id: 'squad', label: 'Composition' },
          { id: 'market', label: 'Mercato' },
          { id: 'table', label: 'Classement' },
          { id: 'club', label: 'Club & carrière' },
        ]}
      />
      {tab === 'match' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <MatchCard ac={ac} />
          <TacticsCard club={club} />
        </div>
      )}
      {tab === 'squad' && <LineupCard club={club} />}
      {tab === 'market' && <MarketCard club={club} ac={ac} />}
      {tab === 'table' && (
        <Card title={league.name} icon={<Trophy className="h-4 w-4" />}>
          <LeagueTable league={league} clubId={club.clubId} />
        </Card>
      )}
      {tab === 'club' && <CoachClubCard career={career} ac={ac} />}
    </>
  );
}

function JobOffers({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const act = useGameStore((s) => s.afterCareerAct);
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
                    {o.youth ? 'Championnat U19' : getLeague(o.leagueId).name} · salaire {formatMoneyShort(coachWeeklyWage(o.leagueId, o.youth))}/sem.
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
        {next && (
          <Button variant="secondary" className="mt-3" disabled={career.finances.balance < UEFA_SEASON_COST} onClick={() => act((c, rng) => studyYear(c, rng))} icon={<GraduationCap className="h-4 w-4" />}>
            Année de formation : {next.name} ({formatMoneyShort(UEFA_SEASON_COST)})
          </Button>
        )}
      </DiplomaCard>
    </div>
  );
}

function DiplomaCard({ career, children }: { career: Career; children?: ReactNode }) {
  return (
    <Card title="Diplômes UEFA" icon={<GraduationCap className="h-4 w-4" />}>
      <ol className="space-y-1.5 text-sm">
        {DIPLOMAS.slice(1).map((d) => (
          <li key={d.level} className={`flex justify-between gap-2 rounded-lg px-3 py-1.5 ${career.diplomas.level >= d.level ? 'bg-emerald-500/10 text-emerald-200' : 'bg-slate-950/60 text-slate-400'}`}>
            <span>{d.name}</span>
            <span className="text-xs">{d.access}</span>
          </li>
        ))}
      </ol>
      {children}
    </Card>
  );
}

function TacticsCard({ club }: { club: MgmtClub }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const set = (fn: (c: MgmtClub) => void) =>
    act((c) => {
      if (c.afterCareer?.club) fn(c.afterCareer.club);
    });
  return (
    <Card title="Tactique & causerie" icon={<ClipboardList className="h-4 w-4" />}>
      <p className="mb-1 text-xs uppercase text-slate-500">Système</p>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {FORMATIONS.map((f) => (
          <Chip key={f.id} active={club.formation === f.id} onClick={() => set((c) => ((c.formation = f.id), autoSelect(c.squad, f.id)))}>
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
        Pressing haut <span className="text-xs text-slate-500">(plus d'occasions, plus de blessures)</span>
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
    </Card>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`min-h-11 rounded-lg px-3 text-sm font-semibold transition-colors ${active ? 'bg-indigo-500 text-white' : 'bg-slate-700/70 text-slate-200 hover:bg-slate-600'}`}>
      {children}
    </button>
  );
}

function LineupCard({ club }: { club: MgmtClub }) {
  const act = useGameStore((s) => s.afterCareerAct);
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
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <Card title={`Onze aligné (${club.formation})`} icon={<Users className="h-4 w-4" />} action={<Button variant="secondary" className="min-h-11 px-3 text-xs" onClick={() => act((c) => (c.afterCareer?.club ? (autoSelect(c.afterCareer.club.squad, c.afterCareer.club.formation), 'Meilleur onze sélectionné.') : ''))}>Auto</Button>}>
        <ul className="space-y-1 text-sm">
          {xi.map((x, i) => (
            <li key={i} className="flex items-center justify-between gap-2 border-b border-white/10 py-1 last:border-0">
              <span className="w-10 text-xs font-bold text-slate-500">{x.slot}</span>
              <span className={`min-w-0 flex-1 truncate ${x.player && x.player.position !== x.slot ? 'text-amber-200' : ''}`}>{x.player?.name ?? '—'}</span>
              <span className="font-semibold tabular-nums">{x.rating || '—'}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">En jaune : joueur hors de son poste naturel (malus). {starters}/11 titulaires choisis.</p>
      </Card>
      <Card title={`Effectif (${club.squad.length})`} icon={<Users className="h-4 w-4" />}>
        <ul className="max-h-[560px] space-y-1 overflow-y-auto pr-1 scrollbar-thin">
          {sorted.map((p) => (
            <PlayerRow key={p.id} p={p}>
              <Button variant={p.starter ? 'primary' : 'ghost'} className="min-h-11 px-2.5 text-xs" disabled={p.injuredWeeks > 0} onClick={() => toggle(p.id)}>
                {p.starter ? 'Titulaire' : 'Remplaçant'}
              </Button>
            </PlayerRow>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function PlayerRow({ p, children }: { p: MgmtPlayer; children?: ReactNode }) {
  return (
    <li className="flex items-center gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-sm">
      <span className="w-9 shrink-0 text-xs font-bold text-slate-400">{p.position}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">
          {p.name}
          {p.injuredWeeks > 0 && <span className="ml-1 text-xs text-rose-300">blessé {p.injuredWeeks} sem.</span>}
        </p>
        <p className="text-[11px] text-slate-500">
          {p.age} ans · pot. {p.potential} · moral {Math.round(p.morale)} · {p.goals} but(s)
        </p>
      </div>
      <span className="w-8 text-right text-base font-black tabular-nums">{p.gen}</span>
      {children}
    </li>
  );
}

function MarketCard({ club, ac }: { club: MgmtClub; ac: AfterCareerState }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const mid = Math.floor(ac.seasonWeeks / 2);
  const open = ac.week <= 4 || (ac.week >= mid && ac.week <= mid + 2);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Joueurs disponibles" icon={<Search className="h-4 w-4" />} action={<Badge className={open ? 'bg-emerald-500/20 text-emerald-200' : ''}>{open ? 'Mercato ouvert' : 'Mercato fermé'}</Badge>}>
        <p className="mb-2 text-sm">
          Budget transferts : <b>{formatMoneyShort(club.budget)}</b>
        </p>
        {club.market.length === 0 ? (
          <p className="text-sm text-slate-400">La liste se renouvelle à chaque fenêtre de transferts.</p>
        ) : (
          <ul className="space-y-1">
            {club.market.map((p) => (
              <PlayerRow key={p.id} p={p}>
                <Button className="min-h-11 px-2.5 text-xs" disabled={!open || p.fee > club.budget} onClick={() => act((c) => (c.afterCareer?.club ? buyPlayer(c.afterCareer.club, p.id) : ''))}>
                  {formatMoneyShort(p.fee)}
                </Button>
              </PlayerRow>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Vendre" icon={<Users className="h-4 w-4" />}>
        <ul className="max-h-[560px] space-y-1 overflow-y-auto pr-1 scrollbar-thin">
          {[...club.squad]
            .sort((a, b) => b.gen - a.gen)
            .map((p) => (
              <PlayerRow key={p.id} p={p}>
                <Button variant="ghost" className="min-h-11 px-2.5 text-xs" disabled={!open} onClick={() => act((c, rng) => (c.afterCareer?.club ? sellPlayer(c.afterCareer.club, p.id, rng) : ''))}>
                  ~{formatMoneyShort(playerValue(p.gen, p.age))}
                </Button>
              </PlayerRow>
            ))}
        </ul>
      </Card>
    </div>
  );
}

function CoachClubCard({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const club = ac.club;
  const next = nextDiploma(career.diplomas.level);
  if (!club || !ac.league) return null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Conseil d'administration" icon={<Building2 className="h-4 w-4" />}>
        <StatRow label="Objectif" value={`Top ${club.objectiveRank}`} />
        <StatRow label="Classement actuel" value={`${rankOf(ac.league, club.clubId)}e`} />
        <StatRow label="Confiance" value={`${Math.round(club.boardConfidence)}/100`} hint={club.boardConfidence < 25 ? 'poste menacé' : undefined} />
        <StatRow label="Salaire" value={`${formatMoneyShort(coachWeeklyWage(ac.league.leagueId, ac.league.youth))}/sem.`} />
        <StatRow label="Saisons sur un banc" value={ac.seasonsManaged} />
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

// ---------------------------------------------------------------------------
// Mode Président
// ---------------------------------------------------------------------------

type OwnerTab = 'dashboard' | 'stadium' | 'sport' | 'table';

function OwnerMode({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const [tab, setTab] = useState<OwnerTab>('dashboard');
  const act = useGameStore((s) => s.afterCareerAct);
  if (!ac.club || !ac.league) {
    const clubs = purchasableClubs(career);
    return (
      <Card title="Racheter un club" icon={<Crown className="h-4 w-4" />}>
        <p className="mb-3 text-sm text-slate-400">Ton patrimoine : {formatMoneyShort(career.finances.balance)}. Voici les clubs les plus prestigieux à ta portée.</p>
        {clubs.length === 0 ? (
          <EmptyState icon={<Crown className="h-6 w-6" />} title="Aucun club à ta portée">
            Il te faut davantage de patrimoine : essaie d'abord le métier d'agent ou d'entraîneur.
          </EmptyState>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {clubs.map((id) => (
              <li key={id} className="flex items-center gap-3 rounded-xl bg-slate-950/60 p-3">
                <ClubCrest club={getClub(id)} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{getClub(id).name}</p>
                  <p className="text-xs text-slate-400">
                    {getLeague(getClub(id).leagueId).name} · prestige {getClub(id).prestige}
                  </p>
                </div>
                <Button className="min-h-11 px-3 text-xs" onClick={() => act((c, rng) => buyClub(c, id, rng))}>
                  {formatMoneyShort(clubPrice(id))}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    );
  }
  const club = ac.club;
  const league = ac.league;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <ClubCrest club={getClub(club.clubId)} size={44} />
        <div>
          <p className="text-xl font-black">{getClub(club.clubId).name}</p>
          <p className="text-sm text-slate-400">
            Président · {league.name} · {rankOf(league, club.clubId)}e · force {club.strength}
          </p>
        </div>
      </div>
      <Tabs<OwnerTab>
        value={tab}
        onChange={setTab}
        items={[
          { id: 'dashboard', label: 'Tableau de bord' },
          { id: 'stadium', label: 'Stade & billetterie' },
          { id: 'sport', label: 'Entraîneur & recrutement' },
          { id: 'table', label: 'Classement' },
        ]}
      />
      {tab === 'dashboard' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Finances du club" icon={<Building2 className="h-4 w-4" />}>
            <StatRow label="Trésorerie" value={formatMoneyShort(club.balance)} />
            <StatRow label="Prix d'achat" value={formatMoneyShort(club.purchasePrice)} />
            <StatRow label="Humeur des supporters" value={`${Math.round(club.fanMood)}/100`} />
            <StatRow label="Affluence attendue" value={`${attendance(club).toLocaleString('fr-FR')} / ${club.stadiumCapacity.toLocaleString('fr-FR')}`} />
            <div className="mt-3 flex flex-wrap gap-2">
              {[1_000_000, 5_000_000].map((amount) => (
                <Button key={amount} variant="secondary" className="min-h-11 px-3 text-xs" disabled={career.finances.balance < amount} onClick={() => act((c) => injectFunds(c, amount))}>
                  Injecter {formatMoneyShort(amount)}
                </Button>
              ))}
              <Button variant="danger" className="min-h-11 px-3 text-xs" onClick={() => act((c) => sellClub(c))}>
                Revendre le club
              </Button>
            </div>
          </Card>
          <MatchCard ac={ac} />
        </div>
      )}
      {tab === 'stadium' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Billetterie" icon={<Users className="h-4 w-4" />}>
            <p className="mb-2 text-sm text-slate-400">Un billet cher remplit les caisses mais vide les tribunes et agace les supporters.</p>
            <div className="flex flex-wrap gap-1.5">
              {TICKET_PRICES.map((p) => (
                <Chip key={p} active={club.ticketPrice === p} onClick={() => act((c) => setTicketPrice(c, p))}>
                  {p} €
                </Chip>
              ))}
            </div>
            <p className="mt-2 text-sm">
              Recette estimée par match : <b>{formatMoneyShort(attendance(club) * club.ticketPrice)}</b>
            </p>
          </Card>
          <Card title="Agrandissement du stade" icon={<Building2 className="h-4 w-4" />} action={<Badge>{club.stadiumCapacity.toLocaleString('fr-FR')} places</Badge>}>
            {club.expansion ? (
              <p className="text-sm text-amber-200">
                Travaux en cours : +{club.expansion.seats.toLocaleString('fr-FR')} places, fin dans {club.expansion.weeksLeft} semaine(s).
              </p>
            ) : (
              <ul className="space-y-2">
                {STADIUM_EXPANSIONS.map((e, i) => (
                  <li key={e.label} className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                    <span>
                      {e.label} <span className="text-xs text-slate-500">+{e.seats.toLocaleString('fr-FR')} places · {e.weeks} sem.</span>
                    </span>
                    <Button className="min-h-11 px-2.5 text-xs" disabled={club.balance < e.seats * e.costPerSeat} onClick={() => act((c) => startExpansion(c, i))}>
                      {formatMoneyShort(e.seats * e.costPerSeat)}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
      {tab === 'sport' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Entraîneur" icon={<ClipboardList className="h-4 w-4" />}>
            {club.hiredCoach && (
              <p className="mb-3 text-sm">
                En poste : <b>{club.hiredCoach.name}</b> (note {club.hiredCoach.rating}, {formatMoneyShort(club.hiredCoach.weeklyWage)}/sem.)
              </p>
            )}
            <p className="mb-1 text-xs uppercase text-slate-500">Candidats disponibles</p>
            <ul className="space-y-2">
              {club.coachCandidates.map((c, i) => (
                <li key={c.name} className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                  <span>
                    {c.name} <span className="text-xs text-slate-500">note {c.rating} · {formatMoneyShort(c.weeklyWage)}/sem.</span>
                  </span>
                  <Button variant="secondary" className="min-h-11 px-2.5 text-xs" disabled={club.hiredCoach?.name === c.name} onClick={() => act((k) => hireCoach(k, i))}>
                    Embaucher
                  </Button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-slate-500">Un entraîneur mieux noté que la force de l'effectif le fait progresser chaque saison.</p>
          </Card>
          <Card title="Budget recrutement" icon={<Users className="h-4 w-4" />}>
            <p className="text-sm">
              Force de l'effectif : <b>{club.strength}</b>. Un point supplémentaire coûte <b>{formatMoneyShort(strengthPointCost(club.strength))}</b> (mercato d'été et d'hiver).
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {[1, 2, 3].map((n) => (
                <Button key={n} className="min-h-11 px-3 text-xs" disabled={club.balance < strengthPointCost(club.strength) * n} onClick={() => act((c) => investInSquad(c, n))}>
                  +{n} ({formatMoneyShort(strengthPointCost(club.strength) * n)})
                </Button>
              ))}
            </div>
          </Card>
        </div>
      )}
      {tab === 'table' && (
        <Card title={league.name} icon={<Trophy className="h-4 w-4" />}>
          <LeagueTable league={league} clubId={club.clubId} />
        </Card>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Mode Agent
// ---------------------------------------------------------------------------

type AgentTab = 'agency' | 'clients' | 'scouting';

function AgentMode({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const [tab, setTab] = useState<AgentTab>('agency');
  const act = useGameStore((s) => s.afterCareerAct);
  const a = ac.agency;
  if (!a) return null;
  const open = agentWindowOpen(ac.week);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xl font-black">{a.name}</p>
          <p className="text-sm text-slate-400">
            Réputation {Math.round(a.reputation)}/100 · {a.clients.length} client(s) · {a.deals} transfert(s) · commissions {formatMoneyShort(a.earnings)}
          </p>
        </div>
        <Badge className="bg-indigo-500/20 text-indigo-200">Actions : {a.actionsLeft}/3 cette semaine</Badge>
      </div>
      <Tabs<AgentTab>
        value={tab}
        onChange={setTab}
        items={[
          { id: 'agency', label: `Négociations (${a.offers.length})` },
          { id: 'clients', label: 'Clients' },
          { id: 'scouting', label: 'Scouting' },
        ]}
      />
      {tab === 'agency' && (
        <Card title="Offres des clubs" icon={<Briefcase className="h-4 w-4" />} action={<Badge className={open ? 'bg-emerald-500/20 text-emerald-200' : ''}>{open ? 'Fenêtre ouverte' : 'Fenêtre fermée'}</Badge>}>
          {a.offers.length === 0 ? (
            <EmptyState icon={<Briefcase className="h-6 w-6" />} title="Aucune offre en cours">
              Les clubs se manifestent pendant les fenêtres de transferts (semaines 1–6 et 20–23) pour tes clients les plus prometteurs.
            </EmptyState>
          ) : (
            <ul className="space-y-2">
              {a.offers.map((o) => {
                const client = a.clients.find((c) => c.id === o.clientId);
                return (
                  <li key={o.id} className="rounded-xl bg-slate-950/60 p-3 text-sm">
                    <p className="font-semibold">
                      {getClub(o.clubId).name} → {client?.name ?? '—'}
                    </p>
                    <p className="text-xs text-slate-400">
                      Transfert {formatMoneyShort(o.fee)} · salaire {formatMoneyShort(o.weeklyWage)}/sem. sur {o.years} ans · ta commission ≈ <b className="text-emerald-300">{formatMoneyShort(offerCommission(o))}</b> · expire semaine {o.expiresWeek}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button className="min-h-11 px-2.5 text-xs" onClick={() => act((c, rng) => answerOffer(c, o.id, 'accept', rng))}>
                        Accepter
                      </Button>
                      <Button variant="secondary" className="min-h-11 px-2.5 text-xs" disabled={a.actionsLeft <= 0} onClick={() => act((c, rng) => answerOffer(c, o.id, 'push', rng))}>
                        Faire monter les enchères
                      </Button>
                      <Button variant="ghost" className="min-h-11 px-2.5 text-xs" onClick={() => act((c, rng) => answerOffer(c, o.id, 'reject', rng))}>
                        Refuser
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}
      {tab === 'clients' && (
        <Card title="Tes clients" icon={<Users className="h-4 w-4" />}>
          {a.clients.length === 0 ? (
            <EmptyState icon={<Users className="h-6 w-6" />} title="Aucun client">
              Pars en mission de scouting pour dénicher des pépites de 16 ans.
            </EmptyState>
          ) : (
            <ul className="space-y-1.5">
              {a.clients.map((c) => (
                <li key={c.id} className="flex items-center gap-3 rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                  <span className="w-9 text-xs font-bold text-slate-400">{c.position}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{c.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {c.age} ans · {getClub(c.clubId).name} · {formatMoneyShort(c.weeklyWage)}/sem. · contrat {c.contractYears} an(s) · satisfaction {Math.round(c.happiness)} · a rapporté {formatMoneyShort(c.earned)}
                    </p>
                  </div>
                  <span className="text-base font-black tabular-nums">{Math.floor(c.gen)}</span>
                  <Button variant="ghost" className="min-h-11 px-2.5 text-xs" disabled={a.actionsLeft <= 0} onClick={() => act((k) => careForClient(k, c.id))}>
                    Rendre visite
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      {tab === 'scouting' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Missions de scouting" icon={<Search className="h-4 w-4" />}>
            <ul className="space-y-2">
              {SCOUT_REGIONS.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                  <span>
                    {r.label} <span className="text-xs text-slate-500">talent {'★'.repeat(r.talent)}</span>
                  </span>
                  <Button className="min-h-11 px-2.5 text-xs" disabled={a.actionsLeft <= 0 || career.finances.balance < r.cost} onClick={() => act((c, rng) => scoutRegion(c, r.id, rng))}>
                    {formatMoneyShort(r.cost)}
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Pépites repérées" icon={<Search className="h-4 w-4" />}>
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
                        <span className="text-xs">
                          GEN {Math.floor(p.gen)} · pot. <b>{lo === hi ? lo : `${lo}–${hi}`}</b>
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        <Button variant="secondary" className="min-h-11 px-2.5 text-xs" disabled={a.actionsLeft <= 0 || p.scouted >= 3} onClick={() => act((c) => observeProspect(c, p.id))}>
                          Observer ({p.scouted}/3)
                        </Button>
                        <Button className="min-h-11 px-2.5 text-xs" disabled={a.actionsLeft <= 0 || career.finances.balance < p.signingBonus} onClick={() => act((c, rng) => signProspect(c, p.id, rng))}>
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
      )}
    </>
  );
}
