import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarDays, Globe, ListOrdered, Trophy } from 'lucide-react';
import type { ClubDef } from '../../store/types';
import { useCareerView } from '../../hooks/useCareerView';
import { findClub, getClub, getDerbyRivals } from '../../data/clubs';
import { getLeague, getLeaguesByCountry, LEAGUE_COUNTRIES, LEAGUES } from '../../data/leagues';
import { formatMoneyShort } from '../../engine/finance';
import { CUP_ROUNDS, INTERNATIONAL_BREAKS, SUMMER_WINDOW, WINTER_WINDOW } from '../../engine/calendar';
import { leagueClubIds } from '../../engine/world';
import { Badge, Card, StatRow } from '../ui/Card';
import { ClubCrest } from '../ui/ClubCrest';
import { FixturesList } from './FixturesList';
import { StandingsTable } from './StandingsTable';
import { EuropePanel } from './EuropePanel';
import { NationalPanel } from './NationalPanel';

const STYLE_SHORT = { possession: 'Possession', counter: 'Contre', pressing: 'Pressing', lowblock: 'Bloc bas' } as const;
type Segment = 'calendar' | 'standings' | 'leagues';

function LeagueSelector({ leagueId, onChange }: { leagueId: string; onChange: (id: string) => void }) {
  const league = getLeague(leagueId);
  return (
    <div>
      <div className="scrollbar-thin -mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
        {LEAGUE_COUNTRIES.map((country) => {
          const leagues = getLeaguesByCountry(country);
          const first = leagues[0];
          if (!first) return null;
          const active = leagues.some((l) => l.id === leagueId);
          return (
            <button
              key={country}
              type="button"
              onClick={() => onChange(first.id)}
              className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-medium ${
                active ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-900/60 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <span aria-hidden>{first.flag}</span> {country}
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex flex-wrap gap-2">
        {getLeaguesByCountry(league.country).map((l) => (
          <button
            key={l.id}
            type="button"
            onClick={() => onChange(l.id)}
            className={`min-h-10 rounded-lg px-3 text-sm ${l.id === leagueId ? 'bg-slate-100 font-semibold text-slate-900' : 'bg-slate-700/60 text-slate-300 hover:bg-slate-700'}`}
          >
            {l.name}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CompetitionsTab() {
  const { career, club: myClub, league: myLeague } = useCareerView();
  const [segment, setSegment] = useState<Segment>('calendar');
  const [leagueId, setLeagueId] = useState(myLeague.id);
  const league = LEAGUES.find((l) => l.id === leagueId) ?? myLeague;
  const clubs: ClubDef[] = useMemo(
    () => leagueClubIds(career, league.id).map((id) => getClub(id)).sort((a, b) => b.prestige - a.prestige),
    [career, league.id],
  );
  const derbies = getDerbyRivals(myClub.id);
  const rows = career.world.standings[league.id] ?? [];
  const lastChampion = findClub(career.world.lastChampions[league.id]);

  const segments: Array<{ id: Segment; label: string; icon: ReactNode }> = [
    { id: 'calendar', label: 'Calendrier', icon: <CalendarDays className="h-4 w-4" /> },
    { id: 'standings', label: 'Classements', icon: <ListOrdered className="h-4 w-4" /> },
    { id: 'leagues', label: 'Ligues & clubs', icon: <Globe className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-800 p-1">
        {segments.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSegment(s.id)}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold sm:text-sm ${
              segment === s.id ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {s.icon}
            {s.label}
          </button>
        ))}
      </div>

      {segment === 'calendar' && (
        <>
          <Card title={`Saison de ${myClub.name}`} icon={<CalendarDays className="h-4 w-4" />}>
            <FixturesList fixtures={career.season.fixtures} currentWeek={career.clock.week} clubId={myClub.id} />
          </Card>
          <EuropePanel />
          <NationalPanel />
          <Card title="Repères de la saison">
            <StatRow label="Pré-saison & matchs amicaux" value="S1 → S5" />
            <StatRow label="Mercato d'été" value={`S${SUMMER_WINDOW[0]} → S${SUMMER_WINDOW[1]}`} />
            <StatRow label="Trêves internationales" value={INTERNATIONAL_BREAKS.map((w) => `S${w}`).join(' · ')} />
            <StatRow label="Mercato d'hiver" value={`S${WINTER_WINDOW[0]} → S${WINTER_WINDOW[1]}`} />
            <StatRow label={career.season.cupName} value={`${CUP_ROUNDS.length} tours · finale S${CUP_ROUNDS[CUP_ROUNDS.length - 1]?.week ?? 43}`} hint={career.season.cupAlive ? '(qualifié)' : '(éliminé)'} />
            <StatRow label="Vacances" value="S45 → S46" />
          </Card>
        </>
      )}

      {segment === 'standings' && (
        <>
          <Card>
            <LeagueSelector leagueId={league.id} onChange={setLeagueId} />
          </Card>
          <Card title={`${league.flag} ${league.name}`} icon={<Trophy className="h-4 w-4" />}>
            <StandingsTable rows={rows} league={league} highlight={myClub.id} />
            <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-400">
              {league.europeanSpots.ucl > 0 && <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-blue-500" /> Ligue des Champions</span>}
              {league.europeanSpots.uel > 0 && <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-orange-400" /> Ligue Europa</span>}
              {league.promotesTo && <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Montée</span>}
              {league.relegatesTo && <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-red-500" /> Relégation</span>}
            </div>
            {lastChampion && <p className="mt-2 text-xs text-slate-500">Champion en titre : {lastChampion.name}</p>}
          </Card>
        </>
      )}

      {segment === 'leagues' && (
        <>
          <Card>
            <LeagueSelector leagueId={league.id} onChange={setLeagueId} />
          </Card>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card title={`${league.flag} ${league.name}`} icon={<Trophy className="h-4 w-4" />} className="lg:col-span-1">
              <p className="mb-2 text-xs text-slate-400">{league.description}</p>
              <StatRow label="Division" value={`Niveau ${league.tier}`} />
              <StatRow label="Clubs" value={clubs.length} />
              <StatRow label="Fiscalité" value={`${Math.round(league.taxRate * 100)} %`} />
              <StatRow
                label="Montées"
                value={
                  league.promotesTo ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <ArrowUp className="h-3 w-3" /> {league.promotionSpots}
                    </span>
                  ) : (
                    '—'
                  )
                }
              />
              <StatRow
                label="Relégations"
                value={
                  league.relegatesTo ? (
                    <span className="inline-flex items-center gap-1 text-red-400">
                      <ArrowDown className="h-3 w-3" /> {league.relegationSpots}
                    </span>
                  ) : league.promotesTo || league.tier > 1 ? (
                    'Aucune'
                  ) : (
                    'Ligue fermée'
                  )
                }
              />
              <StatRow
                label="Places européennes"
                value={league.europeanSpots.ucl + league.europeanSpots.uel > 0 ? `${league.europeanSpots.ucl} LdC · ${league.europeanSpots.uel} LE` : 'Aucune'}
              />
              {league.exotic && (
                <p className="mt-2 rounded-lg bg-amber-500/10 p-2 text-xs text-amber-300">
                  Ligue exotique : salaires très élevés, mais exposition réduite pour la sélection et le Ballon d'Or.
                </p>
              )}
            </Card>

            <Card title="Clubs (par prestige)" className="lg:col-span-2">
              <div className="scrollbar-thin -mx-4 overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead>
                    <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-2">#</th>
                      <th className="py-2">Club</th>
                      <th className="py-2 text-center">Prestige</th>
                      <th className="py-2 text-center">GEN</th>
                      <th className="py-2 text-center">Install.</th>
                      <th className="py-2">Style</th>
                      <th className="py-2 pr-4 text-right">Budget</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clubs.map((c, i) => {
                      const mine = c.id === myClub.id;
                      const isDerby = derbies.some((d) => d.clubId === c.id);
                      return (
                        <tr key={c.id} className={`border-t border-slate-700/40 ${mine ? 'bg-emerald-500/10' : ''}`}>
                          <td className="px-4 py-2 text-slate-500">{i + 1}</td>
                          <td className="py-2">
                            <span className="flex items-center gap-2">
                              <ClubCrest club={c} size={24} />
                              <span className={mine ? 'font-bold text-emerald-200' : ''}>{c.name}</span>
                              {mine && <Badge className="bg-emerald-500 text-slate-950">Toi</Badge>}
                              {isDerby && <Badge className="bg-red-500/20 text-red-300">Rival</Badge>}
                            </span>
                          </td>
                          <td className="py-2 text-center tabular-nums">{c.prestige}</td>
                          <td className="py-2 text-center font-semibold tabular-nums">{c.avgGen}</td>
                          <td className="py-2 text-center text-amber-300">{'★'.repeat(c.facilities)}</td>
                          <td className="py-2 text-slate-400">{STYLE_SHORT[c.style]}</td>
                          <td className="py-2 pr-4 text-right tabular-nums text-slate-300">{formatMoneyShort(c.budget)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          {derbies.length > 0 && (
            <Card title="Rivalités de ton club">
              <ul className="space-y-1 text-sm">
                {derbies.map((d) => (
                  <li key={d.clubId} className="flex items-center justify-between rounded-lg bg-slate-900/50 px-3 py-2">
                    <span>{d.name}</span>
                    <span className="text-xs text-slate-400">vs {findClub(d.clubId)?.name}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
