import { useMemo, useState } from 'react';
import { CardStack } from '../ui/CardStack';
import { BarChart3, GraduationCap, Handshake, Map as MapIcon, Swords } from 'lucide-react';
import { useCareerView } from '../../hooks/useCareerView';
import { useGameStore } from '../../store/gameStore';
import type { Career } from '../../store/types';
import { findClub, getClub } from '../../data/clubs';
import { getTrait } from '../../data/traits';
import { getTacticalRole, TACTICAL_ROLES } from '../../data/tactics';
import { careerCurve, leagueAverageGen, leagueName, profileFromAttributes, RADAR_AXES, syntheticProfile } from '../../engine/dataroom';
import type { CareerPoint, RadarProfile } from '../../engine/dataroom';
import { chemistryTier, coachSystem, comboBonus, demandedRole, roleMastered, roleProgress } from '../../engine/tactics';
import { EXPLOSION_GEN, MENTOR_MIN_AGE, SESSIONS_FOR_PLAYSTYLE, menteeName } from '../../engine/mentorship';
import { nemesisName } from '../../engine/nemesis';
import { computeGen, getPositionInfo } from '../../engine/progression';
import { formatMoneyShort } from '../../engine/finance';
import { transferWindow } from '../../engine/mercato';
import { Badge, Card, EmptyState, StatRow } from '../ui/Card';
import { Button } from '../ui/Button';
import { NationLabel } from '../ui/Flag';
import { HallOfFame } from './HallOfFame';

type Section = 'rival' | 'data' | 'tactics' | 'hall';

const SECTIONS: Array<{ id: Section; label: string }> = [
  { id: 'rival', label: 'Rival de génération' },
  { id: 'data', label: 'Data Room' },
  { id: 'tactics', label: 'Vestiaire & tactique' },
  { id: 'hall', label: 'Hall of Fame' },
];

/** Onglet « Rival & Data » : Némésis, courbes de carrière, rôles tactiques, duo et mentorat. */
export function DataRoomTab() {
  const [section, setSection] = useState<Section>('rival');
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Sections" className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl border border-white/10 bg-slate-900/90 p-1">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            role="tab"
            type="button"
            aria-selected={section === s.id}
            onClick={() => setSection(s.id)}
            className={`min-h-11 shrink-0 rounded-lg px-3 text-xs font-semibold transition-colors ${section === s.id ? 'bg-slate-800 text-emerald-300' : 'text-slate-400 hover:text-slate-100'}`}
          >
            {s.label}
          </button>
        ))}
      </div>
      {section === 'rival' && <RivalSection />}
      {section === 'data' && <DataSection />}
      {section === 'tactics' && <TacticsSection />}
      {section === 'hall' && <HallOfFame />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Rival de génération
// ---------------------------------------------------------------------------

export function RivalSection() {
  const { career } = useCareerView();
  const n = career.nemesis;
  if (!n) {
    return (
      <Card title="Rival de génération" icon={<Swords className="h-4 w-4" />}>
        <EmptyState icon={<Swords className="h-6 w-6" />} title="Aucun rival">Ta génération n'a pas produit de prodige à ta mesure.</EmptyState>
      </Card>
    );
  }
  const myGen = computeGen(career.player.attributes, career.player.position);
  const club = findClub(n.clubId);
  const myGoals = career.history.reduce((s, h) => s + h.stats.goals, 0) + (career.retired ? 0 : career.seasonStats.goals);
  const hisGoals = n.totals.goals + n.season.goals;
  const myMatches = career.history.reduce((s, h) => s + h.stats.appearances, 0) + (career.retired ? 0 : career.seasonStats.appearances);
  const hisMatches = n.totals.matches + n.season.matches;
  const myBO = career.history.filter((h) => h.ballonDorRank === 1).length;
  const myTrophies = career.trophies.filter((t) => t.kind !== 'individual').length;
  const h = n.headToHead;
  const rows: Array<[string, number | string, number | string, boolean | null]> = [
    ['GEN', myGen, n.gen, myGen === n.gen ? null : myGen > n.gen],
    ['Buts en carrière', myGoals, hisGoals, myGoals === hisGoals ? null : myGoals > hisGoals],
    ['Matchs', myMatches, hisMatches, null],
    ['Ballons d\'Or', myBO, n.totals.ballonsDor, myBO === n.totals.ballonsDor ? null : myBO > n.totals.ballonsDor],
    ['Titres collectifs', myTrophies, n.totals.trophies, myTrophies === n.totals.trophies ? null : myTrophies > n.totals.trophies],
  ];
  return (
    <CardStack className="grid gap-4 lg:grid-cols-2">
      <Card title="Le duel d'une génération" icon={<Swords className="h-4 w-4" />} action={n.retired ? <Badge>Retraité</Badge> : <Badge className="bg-rose-500/20 text-rose-300">Actif</Badge>}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-lg font-bold">{nemesisName(n)}</p>
            <p className="text-xs text-slate-400">
              {n.age} ans · {getPositionInfo(n.position).label} · <NationLabel code={n.nationality} short /> · {club?.name ?? '—'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-3xl font-black text-rose-300">{n.gen}</p>
            <p className="text-[10px] uppercase text-slate-500">GEN</p>
          </div>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-slate-500">
              <th className="py-1 text-left font-medium" />
              <th className="py-1 text-right font-medium">Toi</th>
              <th className="py-1 text-right font-medium">Lui</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, mine, his, iWin]) => (
              <tr key={label} className="border-t border-white/10">
                <td className="py-1.5 text-slate-400">{label}</td>
                <td className={`py-1.5 text-right font-semibold ${iWin === true ? 'text-emerald-300' : ''}`}>{mine}</td>
                <td className={`py-1.5 text-right font-semibold ${iWin === false ? 'text-rose-300' : ''}`}>{his}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-slate-500">Saison en cours : {n.season.goals} buts et {n.season.assists} passes en {n.season.matches} matchs pour lui.</p>
      </Card>

      <Card title="Face-à-face" icon={<Swords className="h-4 w-4" />} action={<Badge>{h.uclMeetings} en Ligue des Champions</Badge>}>
        <div className="mb-3 grid grid-cols-3 gap-2 text-center">
          <Stat label="Victoires" value={h.wins} tone="text-emerald-300" />
          <Stat label="Nuls" value={h.draws} tone="text-slate-200" />
          <Stat label="Défaites" value={h.losses} tone="text-rose-300" />
        </div>
        <StatRow label="Buts dans les duels" value={`${h.myGoals} – ${h.hisGoals}`} hint="toi – lui" />
        {n.meetings.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">Vous ne vous êtes encore jamais affrontés. Une affiche en Ligue des Champions ou un transfert dans le même championnat changera tout.</p>
        ) : (
          <ul className="mt-3 space-y-1.5 text-sm">
            {n.meetings.slice(0, 6).map((m, i) => (
              <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5">
                <span className="min-w-0 truncate text-xs text-slate-400">
                  {m.season} · {m.competition}
                </span>
                <span className={`font-bold ${m.outcome === 'win' ? 'text-emerald-300' : m.outcome === 'loss' ? 'text-rose-300' : 'text-slate-200'}`}>{m.score}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Courses parallèles" icon={<BarChart3 className="h-4 w-4" />} className="lg:col-span-2">
        {n.history.length === 0 ? (
          <p className="text-sm text-slate-400">Le premier bilan comparatif sera dressé en fin de saison.</p>
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="text-xs text-slate-500">
                  <th className="py-1 text-left font-medium">Saison</th>
                  <th className="py-1 text-right font-medium">Ta GEN</th>
                  <th className="py-1 text-right font-medium">Sa GEN</th>
                  <th className="py-1 text-right font-medium">Tes buts</th>
                  <th className="py-1 text-right font-medium">Ses buts</th>
                  <th className="py-1 text-right font-medium">Ballon d'Or (toi / lui)</th>
                </tr>
              </thead>
              <tbody>
                {[...n.history].reverse().map((s) => (
                  <tr key={s.season} className="border-t border-white/10">
                    <td className="py-1.5 text-slate-400">{s.season}</td>
                    <td className="py-1.5 text-right">{s.myGen}</td>
                    <td className="py-1.5 text-right text-rose-200">{s.gen}</td>
                    <td className="py-1.5 text-right">{s.myGoals}</td>
                    <td className="py-1.5 text-right text-rose-200">{s.goals}</td>
                    <td className="py-1.5 text-right">
                      {s.myBallonDorRank ? `${s.myBallonDorRank}e` : '—'} / {s.ballonDorRank ? `${s.ballonDorRank}e` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Déclarations croisées" icon={<Swords className="h-4 w-4" />} className="lg:col-span-2">
        {n.quotes.length === 0 ? (
          <p className="text-sm text-slate-400">La presse n'a pas encore lancé la rivalité. Elle s'enflammera après votre premier duel ou une saison remarquée.</p>
        ) : (
          <ul className="space-y-2">
            {n.quotes.map((q, i) => (
              <li key={i} className={`flex ${q.by === 'me' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${q.by === 'me' ? 'bg-emerald-500/15 text-emerald-100' : 'bg-rose-500/10 text-rose-100'}`}>
                  <p className="text-[10px] uppercase tracking-wider opacity-60">
                    {q.by === 'me' ? 'Toi' : n.lastName} · {q.season}, semaine {q.week}
                  </p>
                  <p>{q.text}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </CardStack>
  );
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone: string }) {
  return (
    <div className="rounded-xl bg-slate-950/60 py-2">
      <p className={`text-2xl font-black ${tone}`}>{value}</p>
      <p className="text-[10px] uppercase text-slate-500">{label}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Data Room
// ---------------------------------------------------------------------------

export function DataSection() {
  const { career } = useCareerView();
  const points = useMemo(() => careerCurve(career), [career]);
  const me = profileFromAttributes(career.player.attributes);
  const leagueAvg = leagueAverageGen(career);
  const league = syntheticProfile(leagueAvg, career.player.position);
  const n = career.nemesis;
  const rival = n ? syntheticProfile(n.gen, n.position) : null;
  const peakValue = points.reduce((m, p) => Math.max(m, p.value), 0);
  const peakGen = points.reduce((m, p) => Math.max(m, p.gen), 0);
  return (
    <CardStack className="grid gap-4 lg:grid-cols-3 lg:items-start">
      <Card title="Courbe de GEN (16 → 40 ans)" icon={<BarChart3 className="h-4 w-4" />} action={<Badge>Pic {peakGen}</Badge>}>
        <LineChart points={points} metric="gen" />
        <Legend items={[{ color: '#34d399', label: 'Ta GEN' }, ...(n ? [{ color: '#f87171', label: `GEN de ${n.lastName}` }] : [])]} />
      </Card>
      <Card title="Valeur marchande" icon={<BarChart3 className="h-4 w-4" />} action={<Badge>Pic {formatMoneyShort(peakValue)}</Badge>}>
        <LineChart points={points} metric="value" />
      </Card>
      <Card title="Radar comparatif" icon={<MapIcon className="h-4 w-4" />}>
        <div className="grid items-center gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Radar series={[{ profile: league, color: '#64748b' }, ...(rival ? [{ profile: rival, color: '#f87171' }] : []), { profile: me, color: '#34d399' }]} />
          <div className="space-y-2 text-sm">
            <Legend
              items={[
                { color: '#34d399', label: 'Toi (attributs réels)' },
                ...(n ? [{ color: '#f87171', label: `${nemesisName(n)} (estimation scouting)` }] : []),
                { color: '#64748b', label: `Moyenne ${leagueName(career)} au poste (GEN ${leagueAvg})` },
              ]}
            />
            <table className="w-full text-xs">
              <tbody>
                {RADAR_AXES.map((axis, i) => (
                  <tr key={axis} className="border-t border-white/10">
                    <td className="py-1 text-slate-400">{axis}</td>
                    <td className="py-1 text-right font-semibold text-emerald-300">{me[i]}</td>
                    {rival && <td className="py-1 text-right text-rose-300">{rival[i]}</td>}
                    <td className="py-1 text-right text-slate-400">{league[i]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Card>
    </CardStack>
  );
}

function Legend({ items }: { items: Array<{ color: string; label: string }> }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
      {items.map((it) => (
        <li key={it.label} className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: it.color }} />
          {it.label}
        </li>
      ))}
    </ul>
  );
}

const CHART_W = 640;
const CHART_H = 200;
const PAD = { l: 44, r: 12, t: 10, b: 24 };

function LineChart({ points, metric }: { points: CareerPoint[]; metric: 'gen' | 'value' }) {
  const [hover, setHover] = useState<number | null>(null);
  const minAge = 16;
  const maxAge = 40;
  const values = points.flatMap((p) => (metric === 'gen' ? [p.gen, p.rivalGen ?? p.gen] : [p.value]));
  const maxV = metric === 'gen' ? 100 : Math.max(1, ...values) * 1.1;
  const minV = metric === 'gen' ? Math.max(0, Math.min(40, ...values) - 5) : 0;
  const x = (age: number) => PAD.l + ((age - minAge) / (maxAge - minAge)) * (CHART_W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - (v - minV) / (maxV - minV || 1)) * (CHART_H - PAD.t - PAD.b);
  const path = (get: (p: CareerPoint) => number | null) =>
    points
      .filter((p) => get(p) !== null)
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.age).toFixed(1)},${y(get(p) as number).toFixed(1)}`)
      .join(' ');
  const ticks = metric === 'gen' ? [50, 60, 70, 80, 90].filter((t) => t >= minV) : [0, 0.25, 0.5, 0.75, 1].map((f) => maxV * f);
  const label = (v: number) => (metric === 'gen' ? String(Math.round(v)) : formatMoneyShort(v));
  const hp = hover !== null ? points[hover] : null;
  if (points.length === 0) return <p className="text-sm text-slate-400">Pas encore de données.</p>;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} className="h-auto w-full" role="img" aria-label={metric === 'gen' ? 'Évolution de la GEN par âge' : 'Évolution de la valeur marchande par âge'}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={CHART_W - PAD.r} y1={y(t)} y2={y(t)} stroke="#334155" strokeWidth={1} strokeDasharray="3 4" />
            <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#64748b">
              {label(t)}
            </text>
          </g>
        ))}
        {[16, 20, 24, 28, 32, 36, 40].map((age) => (
          <text key={age} x={x(age)} y={CHART_H - 6} textAnchor="middle" fontSize={11} fill="#64748b">
            {age} ans
          </text>
        ))}
        {metric === 'gen' && <path d={path((p) => p.rivalGen)} fill="none" stroke="#f87171" strokeWidth={2} strokeDasharray="5 4" />}
        <path d={path((p) => (metric === 'gen' ? p.gen : p.value))} fill="none" stroke="#34d399" strokeWidth={2.5} strokeLinejoin="round" />
        {points.map((p, i) => (
          <g key={p.season}>
            <circle cx={x(p.age)} cy={y(metric === 'gen' ? p.gen : p.value)} r={hover === i ? 5 : 3.5} fill={p.current ? '#0f172a' : '#34d399'} stroke="#34d399" strokeWidth={2} />
            <rect x={x(p.age) - 10} y={PAD.t} width={20} height={CHART_H - PAD.t - PAD.b} fill="transparent" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(i)} />
          </g>
        ))}
      </svg>
      {hp && (
        <div className="pointer-events-none absolute right-2 top-2 rounded-lg border border-white/10 bg-slate-900/95 px-2.5 py-1.5 text-xs">
          <p className="font-semibold">
            {hp.season} · {hp.age} ans{hp.current ? ' (en cours)' : ''}
          </p>
          <p className="text-emerald-300">{metric === 'gen' ? `GEN ${hp.gen}` : formatMoneyShort(hp.value)}</p>
          {metric === 'gen' && hp.rivalGen !== null && <p className="text-rose-300">Rival : {hp.rivalGen}</p>}
        </div>
      )}
    </div>
  );
}

function Radar({ series }: { series: Array<{ profile: RadarProfile; color: string }> }) {
  const size = 260;
  const c = size / 2;
  const r = size / 2 - 34;
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / RADAR_AXES.length;
  const pt = (i: number, v: number) => {
    const k = Math.max(0, Math.min(1, (v - 20) / 79));
    return [c + Math.cos(angle(i)) * r * k, c + Math.sin(angle(i)) * r * k] as const;
  };
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto h-auto w-full max-w-[320px]" role="img" aria-label="Radar comparatif des profils">
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <polygon key={f} points={RADAR_AXES.map((_, i) => pt(i, 20 + 79 * f).join(',')).join(' ')} fill="none" stroke="#334155" strokeWidth={1} />
      ))}
      {RADAR_AXES.map((axis, i) => {
        const [ex, ey] = pt(i, 99);
        const lx = c + Math.cos(angle(i)) * (r + 18);
        const ly = c + Math.sin(angle(i)) * (r + 18);
        return (
          <g key={axis}>
            <line x1={c} y1={c} x2={ex} y2={ey} stroke="#334155" />
            <text x={lx} y={ly + 4} textAnchor="middle" fontSize={11} fill="#94a3b8">
              {axis}
            </text>
          </g>
        );
      })}
      {series.map((s, si) => (
        <polygon key={si} points={s.profile.map((v, i) => pt(i, v).join(',')).join(' ')} fill={s.color} fillOpacity={0.15} stroke={s.color} strokeWidth={2} />
      ))}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Vestiaire & tactique : système du coach, rôles, duo, mentorat
// ---------------------------------------------------------------------------

export function TacticsSection() {
  const { career } = useCareerView();
  return (
    <CardStack className="grid gap-4 lg:grid-cols-2" labels={["Coach", "Duo", "Mentor"]}>
      <CoachCard career={career} />
      <DuoCard career={career} />
      <MentorCard career={career} />
    </CardStack>
  );
}

function CoachCard({ career }: { career: Career }) {
  const setTab = useGameStore((s) => s.setTab);
  const askForTransfer = useGameStore((s) => s.askForTransfer);
  const system = coachSystem(career);
  const role = demandedRole(career);
  const mastered = role ? roleMastered(career, role) : true;
  const open = transferWindow(career.clock.week);
  return (
    <Card title="Système du coach" icon={<MapIcon className="h-4 w-4" />} action={<Badge>{system.formation}</Badge>} className="lg:col-span-2">
      <p className="font-semibold">
        {career.clubStaff.coach} — {system.name}
      </p>
      <p className="mb-3 text-sm text-slate-400">{system.description}</p>
      {role ? (
        <div className={`rounded-xl border p-3 ${mastered ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-amber-500/40 bg-amber-500/10'}`}>
          <p className="text-sm font-semibold">
            Rôle exigé à ton poste ({career.player.position}) : {getTacticalRole(role).name}
          </p>
          <p className="mt-0.5 text-xs text-slate-300">{getTacticalRole(role).description}</p>
          {mastered ? (
            <p className="mt-2 text-xs font-semibold text-emerald-300">Rôle maîtrisé : tu es un pilier du système.</p>
          ) : (
            <>
              <Progress value={roleProgress(career, role)} />
              <p className="mt-1 text-xs text-amber-200">Tant que le rôle n'est pas maîtrisé, tes chances de titularisation baissent nettement et ta relation avec le coach s'érode.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="secondary" className="min-h-11 px-3 text-xs" onClick={() => setTab('profile')}>
                  Planifier « Rôle tactique »
                </Button>
                <Button variant="ghost" className="min-h-11 px-3 text-xs" disabled={!open || !!career.standoff} onClick={askForTransfer}>
                  Forcer un départ{!open ? ' (mercato fermé)' : ''}
                </Button>
              </div>
            </>
          )}
        </div>
      ) : (
        <p className="rounded-xl bg-slate-950/60 p-3 text-sm text-slate-300">Ton poste naturel a toute sa place dans ce système : aucun rôle particulier exigé.</p>
      )}
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {Object.values(TACTICAL_ROLES).map((def) => (
          <li key={def.id} className="rounded-lg bg-slate-950/60 px-3 py-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-200">{def.name}</span>
              <span className="text-slate-400">{def.positions.join(', ')}</span>
            </div>
            <Progress value={roleProgress(career, def.id)} small />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function DuoCard({ career }: { career: Career }) {
  const duo = career.duo;
  const tier = chemistryTier(duo.chemistry);
  const bonus = comboBonus(duo.chemistry);
  const here = duo.clubId === career.clubId;
  return (
    <Card title="Chimie de duo" icon={<Handshake className="h-4 w-4" />} action={<Badge className="bg-sky-500/20 text-sky-200">{tier.name}</Badge>}>
      <p className="font-semibold">{duo.partnerName}</p>
      <p className="text-xs text-slate-400">
        Partenaire {duo.kind} · {getPositionInfo(duo.partnerPosition).label} · {duo.matchesTogether} matchs ensemble{here ? '' : ` (${getClub(duo.clubId).shortName})`}
      </p>
      <Progress value={duo.chemistry} color="bg-sky-400" />
      <p className="mt-2 text-xs text-slate-400">{tier.description}</p>
      <p className="mt-1 text-xs text-slate-500">
        {bonus > 0 ? `En match, l'option « ${duo.kind === 'passeur' ? 'Une-deux' : 'Couverture'} avec ${duo.partnerName.split(' ')[0]} » apparaît dans les moments clés (+${Math.round(bonus * 100)} % de réussite).` : 'Atteins 40 d\'alchimie pour débloquer une combinaison spéciale en match.'}
      </p>
    </Card>
  );
}

function MentorCard({ career }: { career: Career }) {
  const m = career.mentee;
  if (!m) {
    return (
      <Card title="Mentorat" icon={<GraduationCap className="h-4 w-4" />}>
        <EmptyState icon={<GraduationCap className="h-6 w-6" />} title="Aucune pépite encadrée">
          {career.player.age < MENTOR_MIN_AGE ? `Dès ${MENTOR_MIN_AGE} ans, le centre de formation pourra te confier une pépite de 17 ans.` : 'Le centre de formation te proposera bientôt une pépite à encadrer.'}
        </EmptyState>
      </Card>
    );
  }
  return (
    <Card title="Mentorat" icon={<GraduationCap className="h-4 w-4" />} action={m.exploded ? <Badge className="bg-amber-500/20 text-amber-200">A explosé</Badge> : <Badge>{m.sessions} séances</Badge>}>
      <p className="font-semibold">{menteeName(m)}</p>
      <p className="text-xs text-slate-400">
        {m.age} ans · {getPositionInfo(m.position).label} · {getClub(m.clubId).name}
      </p>
      <div className="mt-2 flex items-end justify-between text-sm">
        <span>
          GEN <b>{Math.floor(m.gen)}</b> <span className="text-slate-500">/ potentiel {m.potential}</span>
        </span>
        <span className="text-xs text-slate-500">Explosion à {EXPLOSION_GEN}</span>
      </div>
      <Progress value={(m.gen / EXPLOSION_GEN) * 100} color="bg-amber-400" />
      <p className="mt-2 text-xs text-slate-400">
        {m.inheritedTrait ? `PlayStyle hérité : « ${getTrait(m.inheritedTrait).name} ».` : `Encore ${Math.max(0, SESSIONS_FOR_PLAYSTYLE - m.sessions)} séance(s) pour lui transmettre un PlayStyle.`}
      </p>
    </Card>
  );
}

function Progress({ value, small, color = 'bg-emerald-400' }: { value: number; small?: boolean; color?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={`mt-2 w-full overflow-hidden rounded-full bg-slate-800 ${small ? 'h-1.5' : 'h-2.5'}`} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${color}`} style={{ width: `${v}%` }} />
    </div>
  );
}
