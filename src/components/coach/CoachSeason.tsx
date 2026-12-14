import { BarChart3, CalendarDays, Medal, Shield, Trophy } from 'lucide-react';
import type { AfterCareerState, MgmtClub, MgmtKnockout, MgmtLeague, MgmtPlayer } from '../../store/types';
import { getClub } from '../../data/clubs';
import { cupStage, sortedGroup, sortedTable } from '../../engine/management';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { Badge, Card, EmptyState } from '../ui/Card';
import { ClubCrest } from '../ui/ClubCrest';
import { Column, Columns, Deck, Page } from '../ui/Deck';
import { MySeasonCard } from './CoachStats';
import { CoachesCard } from './CoachRivals';

function StandingsCard({ league, clubId, fill }: { league: MgmtLeague; clubId: string; fill?: boolean }) {
  const rows = sortedTable(league);
  const n = rows.length;
  const promo = !league.youth && league.tier > 1;
  return (
    <Card title={league.name} icon={<Trophy className="h-4 w-4" />} fill={fill}>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-[11px] uppercase tracking-wider text-slate-500">
            <th className="py-1 text-left">#</th>
            <th className="py-1 text-left">Club</th>
            <th className="py-1 text-right">J</th>
            <th className="hidden py-1 text-right sm:table-cell">G-N-P</th>
            <th className="py-1 text-right">Diff.</th>
            <th className="py-1 text-right">Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const zone = promo && i < 2 ? 'border-l-emerald-400' : !league.youth && league.tier === 1 && i < 4 ? 'border-l-sky-400' : !league.youth && i >= n - 3 ? 'border-l-rose-400' : 'border-l-transparent';
            return (
              <tr key={r.clubId} className={`border-t border-white/5 ${r.clubId === clubId ? 'bg-emerald-500/15 font-semibold' : ''}`}>
                <td className={`border-l-2 py-1.5 pl-1.5 tabular-nums text-slate-400 ${zone}`}>{i + 1}</td>
                <td className="py-1.5">
                  <span className="flex items-center gap-2">
                    <ClubCrest club={getClub(r.clubId)} size={18} />
                    <span className="truncate">
                      <span className="sm:hidden">{getClub(r.clubId).shortName}</span>
                      <span className="hidden sm:inline">{getClub(r.clubId).name}</span>
                    </span>
                  </span>
                </td>
                <td className="py-1.5 text-right tabular-nums">{r.played}</td>
                <td className="hidden py-1.5 text-right tabular-nums text-slate-400 sm:table-cell">
                  {r.won}-{r.drawn}-{r.lost}
                </td>
                <td className="py-1.5 text-right tabular-nums">{r.gf - r.ga > 0 ? `+${r.gf - r.ga}` : r.gf - r.ga}</td>
                <td className="py-1.5 text-right font-bold tabular-nums">{r.points}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
        {promo && (
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-400" /> Montée
          </span>
        )}
        {!league.youth && league.tier === 1 && (
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-sky-400" /> Europe
          </span>
        )}
        {!league.youth && (
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-400" /> Relégation
          </span>
        )}
      </p>
    </Card>
  );
}

function FixturesCard({ ac, league, club, fill }: { ac: AfterCareerState; league: MgmtLeague; club: MgmtClub; fill?: boolean }) {
  const mine = league.fixtures.filter((f) => f.home === club.clubId || f.away === club.clubId).sort((a, b) => a.round - b.round);
  const current = ac.week - 2;
  return (
    <Card title="Calendrier & résultats" icon={<CalendarDays className="h-4 w-4" />} fill={fill}>
      <ul className="space-y-1">
        {mine.map((f) => {
          const home = f.home === club.clubId;
          const oppId = home ? f.away : f.home;
          const played = f.hg !== null && f.ag !== null;
          const my = played ? (home ? f.hg : f.ag) ?? 0 : 0;
          const op = played ? (home ? f.ag : f.hg) ?? 0 : 0;
          const res = !played ? null : my > op ? 'V' : my < op ? 'D' : 'N';
          return (
            <li key={f.round} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${f.round === current ? 'border border-emerald-500/40 bg-emerald-500/10' : 'bg-slate-950/60'}`}>
              <span className="w-8 shrink-0 text-xs tabular-nums text-slate-500">J{f.round}</span>
              <span className="w-5 shrink-0 text-center text-[10px] font-semibold text-slate-500">{home ? 'D' : 'E'}</span>
              <ClubCrest club={getClub(oppId)} size={18} />
              <span className="min-w-0 flex-1 truncate">{getClub(oppId).name}</span>
              {played ? (
                <>
                  <span className="tabular-nums">
                    {my}–{op}
                  </span>
                  <span className={`grid h-6 w-6 place-items-center rounded-md text-[11px] font-black ${res === 'V' ? 'bg-emerald-500 text-slate-950' : res === 'D' ? 'bg-rose-500 text-white' : 'bg-slate-600 text-white'}`}>{res}</span>
                </>
              ) : (
                <span className="text-xs text-slate-500">sem. {f.round + 2}</span>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function GroupTable({ cup, myClubId }: { cup: MgmtKnockout; myClubId: string }) {
  const g = cup.group;
  if (!g) return null;
  const rows = sortedGroup(g);
  return (
    <table className="mt-2 w-full text-sm tabular-nums">
      <thead>
        <tr className="text-[10px] uppercase tracking-wider text-slate-500">
          <th className="w-5 text-left font-semibold">#</th>
          <th className="text-left font-semibold">Groupe</th>
          <th className="w-7 text-right font-semibold">J</th>
          <th className="w-10 text-right font-semibold">Diff</th>
          <th className="w-8 text-right font-semibold">Pts</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const c = getClub(r.clubId);
          const mine = r.clubId === myClubId;
          return (
            <tr key={r.clubId} className={`${mine ? 'text-emerald-200' : 'text-slate-300'} ${i === 1 ? 'border-b border-dashed border-white/15' : ''}`}>
              <td className={`py-1 text-xs ${i < 2 ? 'text-emerald-400' : 'text-slate-500'}`}>{i + 1}</td>
              <td className="py-1">
                <span className="flex min-w-0 items-center gap-1.5">
                  <ClubCrest club={c} size={18} />
                  <span className={`truncate ${mine ? 'font-semibold' : ''}`}>{c.shortName}</span>
                </span>
              </td>
              <td className="py-1 text-right text-slate-400">{r.p}</td>
              <td className="py-1 text-right text-slate-400">{r.gf - r.ga > 0 ? '+' : ''}{r.gf - r.ga}</td>
              <td className="py-1 text-right font-bold">{r.pts}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function CupCard({ cup, week, myClubId }: { cup: MgmtKnockout; week: number; myClubId: string }) {
  const nextWeek = cup.weeks[cup.round];
  const stage = cup.alive && !cup.won ? cupStage(cup) : null;
  const inGroups = cup.format === 'groups' && cup.round < 6;
  return (
    <Card title={cup.name} icon={cup.kind === 'europe' ? <Medal className="h-4 w-4" /> : <Shield className="h-4 w-4" />} accent={cup.won ? 'amber' : undefined} action={<Badge className={cup.won ? 'bg-amber-500/20 text-amber-200' : cup.alive ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-400'}>{cup.won ? 'Vainqueur !' : cup.alive ? 'En lice' : 'Éliminé'}</Badge>}>
      <ol className="flex gap-1">
        {cup.weeks.map((w, i) => (
          <li key={w} className={`h-1.5 flex-1 rounded-full ${i < cup.round || cup.won ? 'bg-emerald-500' : i === cup.round && cup.alive ? 'bg-amber-400' : 'bg-slate-800'} ${cup.format === 'groups' && i === 6 ? 'ml-1.5' : ''}`} title={`${cupStage(cup, i).label} · semaine ${w}`} />
        ))}
      </ol>
      {cup.format === 'groups' && (cup.round <= 6 || !cup.alive) && <GroupTable cup={cup} myClubId={myClubId} />}
      {stage && nextWeek !== undefined && (
        <p className="mt-2 text-xs text-slate-400">
          <b className="text-slate-200">{stage.label}</b> · semaine {nextWeek}
          {nextWeek === week ? ' (cette semaine)' : ''}
          {cup.draw && cup.draw.week === nextWeek ? ` · contre ${getClub(cup.draw.opponentId).name} (${cup.draw.home ? 'domicile' : 'extérieur'})` : ''}
          {stage.kind === 'leg2' && cup.firstLeg ? ` · aller ${cup.firstLeg.mine}–${cup.firstLeg.theirs}` : ''}
          {inGroups ? ' · les 2 premiers se qualifient' : ''}
        </p>
      )}
      {cup.results.length > 0 ? (
        <ul className="mt-2 space-y-1 text-sm">
          {[...cup.results].reverse().map((r, i) => (
            <li key={i} className="text-slate-300">
              {r}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-slate-400">Pas encore entré en lice.</p>
      )}
    </Card>
  );
}

function Leaders({ title, list, value }: { title: string; list: MgmtPlayer[]; value: (p: MgmtPlayer) => string }) {
  return (
    <div>
      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">{title}</p>
      {list.length === 0 ? (
        <p className="text-xs text-slate-500">—</p>
      ) : (
        <ol className="space-y-0.5">
          {list.map((p, i) => (
            <li key={p.id} className="flex items-center gap-2 text-sm">
              <span className="w-4 text-xs tabular-nums text-slate-500">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              <span className="font-semibold tabular-nums">{value(p)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function StatsCard({ club, league }: { club: MgmtClub; league: MgmtLeague }) {
  const top = (fn: (p: MgmtPlayer) => number) => [...club.squad].filter((p) => fn(p) > 0).sort((a, b) => fn(b) - fn(a)).slice(0, 5);
  const rows = sortedTable(league);
  const bestAttack = [...rows].sort((a, b) => b.gf - a.gf)[0];
  const bestDefense = [...rows].filter((r) => r.played > 0).sort((a, b) => a.ga - b.ga)[0];
  return (
    <Card title="Statistiques" icon={<BarChart3 className="h-4 w-4" />}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Leaders title="Buteurs" list={top((p) => p.goals)} value={(p) => String(p.goals)} />
        <Leaders title="Passeurs" list={top((p) => p.assists ?? 0)} value={(p) => String(p.assists ?? 0)} />
        <Leaders title="Meilleure forme" list={top((p) => (p.apps > 0 ? p.form ?? 0 : 0))} value={(p) => (p.form ?? 6.5).toFixed(1)} />
        <Leaders title="Matchs joués" list={top((p) => p.apps)} value={(p) => String(p.apps)} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 border-t border-white/10 pt-3 text-xs text-slate-400">
        {bestAttack && (
          <span>
            Meilleure attaque : <b className="text-slate-200">{getClub(bestAttack.clubId).shortName}</b> ({bestAttack.gf})
          </span>
        )}
        {bestDefense && (
          <span>
            Meilleure défense : <b className="text-slate-200">{getClub(bestDefense.clubId).shortName}</b> ({bestDefense.ga})
          </span>
        )}
      </div>
    </Card>
  );
}

/** Onglet Saison : classement, calendrier, coupes et statistiques. */
export function CoachSeason({ ac }: { ac: AfterCareerState }) {
  const desktop = useIsDesktop();
  const club = ac.club;
  const league = ac.league;
  if (ac.unemployed || !club || !league) return <EmptyState icon={<Trophy className="h-6 w-6" />} title="Sans club">Le classement apparaîtra dès ta signature.</EmptyState>;
  const cups = ac.cups.length === 0 ? <p className="text-sm text-slate-400">Aucune coupe cette saison.</p> : ac.cups.map((c) => <CupCard key={c.name} cup={c} week={ac.week} myClubId={ac.club?.clubId ?? ''} />);
  if (desktop)
    return (
      <Deck
        id="coach-season-pc"
        pages={[
          {
            id: 'table',
            label: 'Classement & calendrier',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-7">
                  <StandingsCard league={league} clubId={club.clubId} fill />
                </Column>
                <Column className="col-span-5">
                  <FixturesCard ac={ac} league={league} club={club} fill />
                </Column>
              </Columns>
            ),
          },
          {
            id: 'coaches',
            label: 'Entraîneurs',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-7">
                  <CoachesCard ac={ac} fill />
                </Column>
                <Column className="col-span-5">
                  <StandingsCard league={league} clubId={club.clubId} fill />
                </Column>
              </Columns>
            ),
          },
          {
            id: 'cups',
            label: 'Ma saison & coupes',
            content: (
              <Columns className="grid-cols-12">
                <Column className="col-span-5">
                  {ac.coach && <MySeasonCard ac={ac} coach={ac.coach} fill />}
                </Column>
                <Column className="col-span-4">{cups}</Column>
                <Column className="col-span-3">
                  <StatsCard club={club} league={league} />
                </Column>
              </Columns>
            ),
          },
        ]}
      />
    );
  return (
    <Deck
      id="coach-season"
      pages={[
        { id: 'table', label: 'Classement', content: <Page><StandingsCard league={league} clubId={club.clubId} /></Page> },
        { id: 'mine', label: 'Ma saison', content: <Page>{ac.coach && <MySeasonCard ac={ac} coach={ac.coach} />}</Page> },
        { id: 'fixtures', label: 'Calendrier', content: <Page><FixturesCard ac={ac} league={league} club={club} /></Page> },
        { id: 'coaches', label: 'Entraîneurs', content: <Page><CoachesCard ac={ac} /></Page> },
        { id: 'cups', label: 'Coupes', content: <Page>{cups}</Page> },
        { id: 'stats', label: 'Stats', content: <Page><StatsCard club={club} league={league} /></Page> },
      ]}
    />
  );
}
