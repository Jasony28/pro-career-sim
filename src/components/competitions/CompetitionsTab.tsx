import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Flag, ListOrdered, Shield, Star, Trophy } from 'lucide-react';
import type { Fixture, LeagueDef } from '../../store/types';
import { useCareerView } from '../../hooks/useCareerView';
import { findClub } from '../../data/clubs';
import { getLeaguesByCountry, LEAGUE_COUNTRIES, LEAGUES } from '../../data/leagues';
import { formatMoneyShort } from '../../engine/finance';
import { CUP_ROUNDS, INTERNATIONAL_BREAKS, SUMMER_WINDOW, WINTER_WINDOW } from '../../engine/calendar';
import { EUROPE_KNOCKOUT, EUROPE_NAMES, europeZones, peekEuropeTable, LEAGUE_PHASE } from '../../engine/europe';
import { opponentInfo } from '../../engine/teams';
import { clockToDate } from '../../engine/time';
import { Badge, Card, EmptyState, StatRow, StatTile } from '../ui/Card';
import { ActionPill } from '../ui/ActionPill';
import { BottomSheet } from '../ui/BottomSheet';
import { ClubCrest } from '../ui/ClubCrest';
import { OpponentMark } from '../ui/OpponentMark';
import { Deck } from '../ui/Deck';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { FixturesList } from './FixturesList';
import { StandingsTable, ZoneLegend } from './StandingsTable';
import { NationalPanel } from './NationalPanel';

const STYLE_LABELS = { possession: 'Possession', counter: 'Contre-attaque', pressing: 'Pressing haut', lowblock: 'Bloc bas' } as const;

interface Leader {
  key: string;
  name: string;
  clubId: string;
  goals: number;
  assists: number;
  rating: number;
  me: boolean;
}

/** Meilleurs joueurs d'une ligue (joueurs clés de chaque club, stars mondiales et le joueur s'il y évolue). */
function useLeaders(leagueId: string): Leader[] {
  const { career } = useCareerView();
  return useMemo(() => {
    const list: Leader[] = career.world.stars
      .filter((s) => career.world.membership[s.clubId] === leagueId)
      .map((s) => ({ key: s.id, name: `${s.firstName.charAt(0)}. ${s.lastName}`, clubId: s.clubId, goals: s.goals, assists: s.assists, rating: s.matches > 0 ? s.ratingSum / s.matches : 0, me: false }));
    const squad = career.world.squadScorers?.year === career.clock.year ? career.world.squadScorers.players : [];
    for (const p of squad) {
      if (career.world.membership[p.clubId] !== leagueId) continue;
      // Les notes ne sont classées qu'à partir de 3 matchs joués
      list.push({ key: p.id, name: p.name, clubId: p.clubId, goals: p.goals, assists: p.assists, rating: p.matches >= 3 ? p.ratingSum / p.matches : 0, me: false });
    }
    if (career.world.membership[career.clubId] === leagueId) {
      const st = career.seasonStats;
      list.push({
        key: 'me',
        name: `${career.player.firstName.charAt(0)}. ${career.player.lastName}`,
        clubId: career.clubId,
        goals: st.goals,
        assists: st.assists,
        rating: st.ratedMatches > 0 ? st.ratingSum / st.ratedMatches : 0,
        me: true,
      });
    }
    return list;
  }, [career, leagueId]);
}

function LeaderList({ leaders, metric, label }: { leaders: Leader[]; metric: 'goals' | 'assists' | 'rating'; label: string }) {
  const sorted = [...leaders].sort((a, b) => b[metric] - a[metric]);
  const top = sorted.slice(0, 5);
  const meIdx = sorted.findIndex((l) => l.me);
  const fmt = (v: number): string => (metric === 'rating' ? (v > 0 ? v.toFixed(2) : '—') : String(v));
  const row = (l: Leader, rank: number) => {
    const club = findClub(l.clubId);
    return (
      <li key={l.key} className={`flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm ${l.me ? 'bg-emerald-500/15 font-semibold text-emerald-200' : ''}`}>
        <span className="w-5 text-xs tabular-nums text-slate-500">{rank}</span>
        {club && <ClubCrest club={club} size={18} />}
        <span className="min-w-0 flex-1 truncate">{l.name}</span>
        <span className="font-semibold tabular-nums">{fmt(l[metric])}</span>
      </li>
    );
  };
  return (
    <div>
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      {top.length === 0 ? (
        <p className="text-xs text-slate-500">Aucune donnée.</p>
      ) : (
        <ol className="space-y-0.5">
          {top.map((l, i) => row(l, i + 1))}
          {meIdx >= 5 && (
            <>
              <li className="px-2 text-xs text-slate-600">…</li>
              {row(sorted[meIdx]!, meIdx + 1)}
            </>
          )}
        </ol>
      )}
    </div>
  );
}

function LeagueSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <label className="flex items-center gap-2">
      <span className="sr-only">Championnat consulté</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 w-full max-w-xs rounded-xl border border-white/10 bg-slate-900 px-3 text-sm text-slate-200 sm:w-auto"
      >
        {LEAGUE_COUNTRIES.map((country) => (
          <optgroup key={country} label={country}>
            {getLeaguesByCountry(country).map((l) => (
              <option key={l.id} value={l.id}>
                {l.flag} {l.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

/** Fiche rapide d'un club (tap sur une ligne du classement). */
function ClubSheet({ clubId, onClose }: { clubId: string | null; onClose: () => void }) {
  const { career } = useCareerView();
  const club = clubId ? findClub(clubId) : undefined;
  const star = clubId ? [...career.world.stars].filter((s) => s.clubId === clubId).sort((a, b) => b.gen - a.gen)[0] : undefined;
  return (
    <BottomSheet open={!!club} onClose={onClose} title={club?.name} maxWidth="sm:max-w-md">
      {club && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <ClubCrest club={club} size={52} />
            <div>
              <p className="text-sm text-slate-400">{STYLE_LABELS[club.style]}</p>
              <p className="text-amber-300">{'★'.repeat(club.facilities)}</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <StatTile label="Budget" value={formatMoneyShort(club.budget)} />
            <StatTile label="Prestige" value={club.prestige} tone="text-sky-300" />
            <StatTile label="GEN moy." value={club.avgGen} />
          </div>
          <div className="rounded-xl bg-slate-950/60 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Star de l'équipe</p>
            {star ? (
              <p className="mt-1 text-sm">
                <span className="font-semibold">
                  {star.firstName} {star.lastName}
                </span>{' '}
                <span className="text-slate-400">
                  · {star.position} · GEN <span className="tabular-nums">{star.gen}</span> · {star.goals} buts
                </span>
              </p>
            ) : (
              <p className="mt-1 text-sm text-slate-500">Aucune star référencée.</p>
            )}
          </div>
        </div>
      )}
    </BottomSheet>
  );
}

function UpcomingCard() {
  const { career } = useCareerView();
  const next = career.season.fixtures.filter((f) => !f.result && f.week >= career.clock.week).slice(0, 4);
  return (
    <Card title="Prochains matchs" icon={<CalendarDays className="h-4 w-4" />}>
      {next.length === 0 ? (
        <p className="text-sm text-slate-500">Plus aucun match cette saison.</p>
      ) : (
        <ul className="space-y-1.5">
          {next.map((f) => (
            <li key={f.id} className="flex min-h-11 items-center gap-2 rounded-lg bg-slate-950/60 px-2.5">
              <span className="w-8 text-xs tabular-nums text-slate-500">S{f.week}</span>
              <OpponentMark fixture={f} size={22} />
              <span className="min-w-0 flex-1 truncate text-sm">
                <span className="text-slate-500">{f.home ? 'vs' : '@'}</span> {opponentInfo(f).shortName}
              </span>
              <span className="truncate text-[11px] text-slate-500">{f.competition}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function LeagueSection() {
  const { career, club: myClub, league: myLeague } = useCareerView();
  const [leagueId, setLeagueId] = useState(myLeague.id);
  const [view, setView] = useState<'table' | 'stats'>('table');
  const [sheet, setSheet] = useState<string | null>(null);
  const league: LeagueDef = LEAGUES.find((l) => l.id === leagueId) ?? myLeague;
  const rows = career.world.standings[league.id] ?? [];
  const leaders = useLeaders(league.id);
  const lastChampion = findClub(career.world.lastChampions[league.id]);

  const leadersCard = (
    <Card title="Classements individuels" icon={<Star className="h-4 w-4" />}>
      <div className="space-y-4">
        <LeaderList leaders={leaders} metric="goals" label="Top buteurs" />
        <LeaderList leaders={leaders} metric="assists" label="Top passeurs" />
        <LeaderList leaders={leaders} metric="rating" label="Meilleures notes" />
      </div>
    </Card>
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 lg:grid lg:grid-cols-12 lg:gap-5">
      <div className="flex min-h-0 flex-1 flex-col gap-3 lg:col-span-8">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <LeagueSelect value={league.id} onChange={setLeagueId} />
          <div className="flex gap-1 lg:hidden">
            <ActionPill active={view === 'table'} onClick={() => setView('table')} icon={<ListOrdered className="h-3.5 w-3.5" />}>
              Classement
            </ActionPill>
            <ActionPill active={view === 'stats'} onClick={() => setView('stats')} icon={<Star className="h-3.5 w-3.5" />}>
              Buteurs
            </ActionPill>
          </div>
        </div>
        <div className={view === 'table' ? 'flex min-h-0 flex-1 flex-col' : 'hidden lg:flex lg:min-h-0 lg:flex-1 lg:flex-col'}>
          <Card fill title={`${league.flag} ${league.name}`} icon={<Trophy className="h-4 w-4" />} action={<span className="text-[11px] text-slate-500">Niveau {league.tier}</span>}>
            {rows.length === 0 ? (
              <EmptyState icon={<Trophy className="h-6 w-6" />} title="Classement indisponible" />
            ) : (
              <div className="-mx-4">
                <StandingsTable rows={rows} league={league} highlight={myClub.id} onSelect={setSheet} />
              </div>
            )}
            <ZoneLegend league={league} />
            {lastChampion && <p className="mt-2 text-xs text-slate-500">Champion en titre : {lastChampion.name}</p>}
            {league.exotic && <p className="mt-2 rounded-lg bg-amber-500/10 p-2 text-xs text-amber-300">Ligue exotique : salaires très élevés, exposition réduite.</p>}
          </Card>
        </div>
        <div className={view === 'stats' ? 'no-scrollbar min-h-0 flex-1 overflow-y-auto lg:hidden' : 'hidden'}>{leadersCard}</div>
      </div>
      <div className="no-scrollbar hidden min-h-0 space-y-5 overflow-y-auto lg:col-span-4 lg:block">
        {leadersCard}
        <UpcomingCard />
      </div>
      <ClubSheet clubId={sheet} onClose={() => setSheet(null)} />
    </div>
  );
}

/** Chemin du club tour par tour (coupe / phase finale européenne). Mobile : un tour à la fois. */
function RoundPath({ rounds, fixtures }: { rounds: Array<{ week: number; round: string }>; fixtures: Fixture[] }) {
  const { career } = useCareerView();
  const currentIdx = Math.max(
    0,
    rounds.findIndex((r) => fixtures.some((f) => f.round === r.round && !f.result)),
  );
  const lastReached = rounds.reduce((acc, r, i) => (fixtures.some((f) => f.round === r.round) ? i : acc), 0);
  const [idx, setIdx] = useState(fixtures.some((f) => !f.result) ? currentIdx : lastReached);

  const roundCard = (r: { week: number; round: string }, i: number) => {
    const f = fixtures.find((x) => x.round === r.round);
    const res = f?.result;
    const won = res ? res.goalsFor > res.goalsAgainst || res.penalties === 'won' : false;
    const reached = !!f;
    return (
      <div key={r.round} className={`rounded-xl border p-3 ${reached ? (res ? (won ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-rose-500/40 bg-rose-500/10') : 'border-sky-500/40 bg-sky-500/10') : 'border-white/5 bg-slate-950/40 opacity-60'}`}>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{r.round}</p>
        <p className="text-[11px] tabular-nums text-slate-500">Semaine {r.week}</p>
        {f ? (
          <div className="mt-2 flex items-center gap-2">
            <OpponentMark fixture={f} size={26} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{opponentInfo(f).shortName}</span>
            {res ? (
              <span className={`rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${won ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500 text-white'}`}>
                {res.goalsFor}–{res.goalsAgainst}
                {res.penalties ? ' tab' : ''}
              </span>
            ) : (
              <Badge className="bg-sky-500/20 text-sky-300">{f.week === career.clock.week ? 'Cette semaine' : 'À venir'}</Badge>
            )}
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-500">{i <= lastReached ? '—' : 'Non atteint'}</p>
        )}
      </div>
    );
  };

  const cur = rounds[idx];
  return (
    <>
      <div className="lg:hidden">
        <div className="mb-2 flex items-center justify-between">
          <button type="button" aria-label="Tour précédent" disabled={idx === 0} onClick={() => setIdx(idx - 1)} className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 disabled:opacity-30">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <span className="text-xs tabular-nums text-slate-400">
            Tour {idx + 1} / {rounds.length}
          </span>
          <button type="button" aria-label="Tour suivant" disabled={idx >= rounds.length - 1} onClick={() => setIdx(idx + 1)} className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 disabled:opacity-30">
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
        {cur && roundCard(cur, idx)}
      </div>
      <div className="hidden gap-3 lg:grid" style={{ gridTemplateColumns: `repeat(${rounds.length}, minmax(0, 1fr))` }}>
        {rounds.map((r, i) => roundCard(r, i))}
      </div>
    </>
  );
}

function CupSection() {
  const { career } = useCareerView();
  const cupFixtures = career.season.fixtures.filter((f) => f.kind === 'cup');
  return (
    <Card title={career.season.cupName} icon={<Shield className="h-4 w-4" />} action={<Badge className={career.season.cupAlive ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}>{career.season.cupAlive ? 'En course' : 'Éliminé'}</Badge>}>
      <RoundPath rounds={CUP_ROUNDS} fixtures={cupFixtures} />
    </Card>
  );
}

function europeZoneClass(i: number, n: number): string {
  const z = europeZones(n);
  return i < z.direct ? 'border-l-sky-500' : i < z.playoff ? 'border-l-amber-400' : 'border-l-rose-500/70';
}

function EuropeTableCard({ comp }: { comp: 'ucl' | 'uel' }) {
  const { career, club } = useCareerView();
  const table = useMemo(() => peekEuropeTable(career, comp), [career, comp]);
  const [expanded, setExpanded] = useState(false);
  const rows = expanded ? table.rows : table.rows.slice(0, 12);
  const myIdx = table.rows.findIndex((r) => r.clubId === club.id);
  const extra = !expanded && myIdx >= 12 ? table.rows.slice(myIdx, myIdx + 1) : [];
  return (
    <Card title={`${EUROPE_NAMES[comp]} · classement`} icon={<ListOrdered className="h-4 w-4" />} action={<span className="text-xs tabular-nums text-slate-500">J{table.round} / 6</span>}>
      <StandingsTable rows={[...rows, ...extra]} zone={(i) => europeZoneClass(extra.length && i === rows.length ? myIdx : i, table.rows.length)} highlight={club.id} />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
          <span className="flex items-center gap-1"><span className="h-2.5 w-[3px] rounded-sm bg-sky-500" /> 1–8 qualifiés</span>
          <span className="flex items-center gap-1"><span className="h-2.5 w-[3px] rounded-sm bg-amber-400" /> 9–24 barrages</span>
          <span className="flex items-center gap-1"><span className="h-2.5 w-[3px] rounded-sm bg-rose-500" /> 25–36 éliminés</span>
        </div>
        <ActionPill onClick={() => setExpanded((e) => !e)}>{expanded ? 'Réduire' : `Voir les ${table.rows.length} clubs`}</ActionPill>
      </div>
    </Card>
  );
}

function EuropeSection({ part }: { part: 'summary' | 'table' | 'knockout' }) {
  const { career, club } = useCareerView();
  const comp = career.season.europe;
  const euro = career.season.fixtures.filter((f) => f.kind === 'europe');
  if (!comp) {
    if (part === 'table') return <EuropeTableCard comp="ucl" />;
    return (
      <Card title="Coupes d'Europe" icon={<Star className="h-4 w-4" />}>
        <EmptyState icon={<Star className="h-6 w-6" />} title={`${club.shortName} n'est pas qualifié cette saison`}>
          Termine dans les places européennes de ton championnat pour y goûter.
        </EmptyState>
      </Card>
    );
  }
  if (part === 'table') return <EuropeTableCard comp={comp} />;
  if (part === 'knockout') {
    return (
      <Card title="Phase finale" icon={<Trophy className="h-4 w-4" />} action={<Badge className={career.season.europeAlive ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}>{career.season.europeAlive ? 'En course' : 'Éliminé'}</Badge>}>
        <RoundPath rounds={EUROPE_KNOCKOUT} fixtures={euro} />
      </Card>
    );
  }
  const phase = euro.filter((f) => f.round.startsWith(LEAGUE_PHASE));
  const played = phase.filter((f) => f.result);
  const pts = played.reduce((s, f) => {
    const r = f.result!;
    return s + (r.goalsFor > r.goalsAgainst ? 3 : r.goalsFor === r.goalsAgainst ? 1 : 0);
  }, 0);
  const table = peekEuropeTable(career, comp);
  const rankIdx = table.rows.findIndex((r) => r.clubId === club.id);
  const rank = rankIdx >= 0 ? rankIdx + 1 : null;
  const zones = europeZones(table.rows.length);
  const zone =
    rank === null
      ? { label: '—', tone: 'text-slate-400' }
      : rank <= zones.direct
        ? { label: `${rank}e · Top 8`, tone: 'text-sky-300' }
        : rank <= zones.playoff
          ? { label: `${rank}e · barrages`, tone: 'text-amber-300' }
          : { label: `${rank}e · éliminé`, tone: 'text-rose-300' };
  const tone = comp === 'ucl' ? 'sky' : 'amber';
  return (
    <Card title={`${EUROPE_NAMES[comp]} · Phase de ligue`} icon={<Star className="h-4 w-4" />} accent={tone}>
        <div className="grid grid-cols-3 gap-2">
          <StatTile label="Joués" value={`${played.length} / ${phase.length || 6}`} />
          <StatTile label="Points" value={pts} tone="text-sky-300" />
          <StatTile label="Classement" value={<span className={`text-sm ${zone.tone}`}>{zone.label}</span>} />
        </div>
        <div className="mt-3">
          <div className="flex h-2 overflow-hidden rounded-full">
            <span className="w-[22%] bg-sky-500" title="Top 8 : qualification directe" />
            <span className="w-[45%] bg-amber-500" title="9e–24e : barrages" />
            <span className="flex-1 bg-rose-500/60" title="25e–36e : éliminés" />
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-slate-500">
            <span>1–8 qualifiés</span>
            <span>9–24 barrages</span>
            <span>25–36 éliminés</span>
          </div>

        </div>
        {phase.length > 0 && (
          <div className="mt-3">
            <FixturesList fixtures={phase} currentWeek={career.clock.week} clubId={club.id} />
          </div>
        )}
    </Card>
  );
}

function NationalSection() {
  const { career, club } = useCareerView();
  const fixtures = career.season.fixtures.filter((f) => f.kind === 'national');
  return (
    <div className="grid gap-3 lg:grid-cols-2 lg:gap-5">
      <NationalPanel />
      <Card title="Matchs internationaux" icon={<Flag className="h-4 w-4" />}>
        {fixtures.length === 0 ? (
          <p className="text-sm text-slate-500">Aucune convocation pour l'instant cette saison.</p>
        ) : (
          <FixturesList fixtures={fixtures} currentWeek={career.clock.week} clubId={club.id} />
        )}
      </Card>
    </div>
  );
}

function CalendarSection() {
  const { career, club } = useCareerView();
  const months = useMemo(() => {
    const groups: Array<{ label: string; fixtures: Fixture[] }> = [];
    for (const f of career.season.fixtures) {
      const label = clockToDate({ year: career.clock.year, week: f.week }).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
      const last = groups.at(-1);
      if (last && last.label === label) last.fixtures.push(f);
      else groups.push({ label, fixtures: [f] });
    }
    return groups;
  }, [career.season.fixtures, career.clock.year]);
  const current = Math.max(0, months.findIndex((m) => m.fixtures.some((f) => f.week >= career.clock.week)));
  const [picked, setPicked] = useState<number | null>(null);
  const i = Math.min(picked ?? current, Math.max(0, months.length - 1));
  const month = months[i];
  return (
    <div className="grid gap-3 lg:grid-cols-12 lg:items-start lg:gap-5">
      <div className="lg:col-span-8">
        <Card
          title={month?.label ?? 'Calendrier'}
          icon={<CalendarDays className="h-4 w-4" />}
          action={
            <span className="flex gap-1">
              <button type="button" aria-label="Mois précédent" disabled={i === 0} onClick={() => setPicked(i - 1)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 disabled:opacity-30">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button type="button" aria-label="Mois suivant" disabled={i >= months.length - 1} onClick={() => setPicked(i + 1)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 disabled:opacity-30">
                <ChevronRight className="h-4 w-4" />
              </button>
            </span>
          }
        >
          {month && <FixturesList fixtures={month.fixtures} currentWeek={career.clock.week} clubId={club.id} />}
        </Card>
      </div>
      <div className="hidden lg:col-span-4 lg:block">
        <Card title="Repères de la saison">
          <StatRow label="Pré-saison" value="S1 → S5" />
          <StatRow label="Mercato d'été" value={`S${SUMMER_WINDOW[0]} → S${SUMMER_WINDOW[1]}`} />
          <StatRow label="Trêves internationales" value={INTERNATIONAL_BREAKS.map((w) => `S${w}`).join(' · ')} />
          <StatRow label="Mercato d'hiver" value={`S${WINTER_WINDOW[0]} → S${WINTER_WINDOW[1]}`} />
          <StatRow label={career.season.cupName} value={`Finale S${CUP_ROUNDS[CUP_ROUNDS.length - 1]?.week ?? 43}`} />
          <StatRow label="Vacances" value="S45 → S46" />
        </Card>
      </div>
    </div>
  );
}

/** Écran 3 — Compétitions, classements & calendrier. */
export function CompetitionsTab() {
  const { career } = useCareerView();
  const desktop = useIsDesktop();
  const europeName = career.season.europe === 'uel' ? 'Europa' : 'Europe';
  return (
    <Deck
      id="season"
      pages={[
        { id: 'league', label: 'Championnat', content: <LeagueSection /> },
        { id: 'calendar', label: 'Calendrier', content: <CalendarSection /> },
        { id: 'cup', label: 'Coupe', content: <CupSection /> },
        {
          id: 'europe',
          label: europeName,
          content: (
            <div className="grid gap-3 lg:grid-cols-2 lg:items-start lg:gap-5">
              <EuropeSection part="summary" />
              <div className="hidden lg:block">
                <EuropeSection part="knockout" />
              </div>
            </div>
          ),
        },
        { id: 'europe-table', label: 'Classement Europe', content: <EuropeSection part="table" /> },
        { id: 'europe-ko', label: 'Phase finale', content: <EuropeSection part="knockout" /> },
        { id: 'national', label: 'Sélection', content: <NationalSection /> },
      ].filter((p) => !(p.id === 'europe-ko' && desktop))}
    />
  );
}
