import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeftRight, BarChart3, ChevronDown, Flame, History, LineChart, ListOrdered, Medal, Shield, Swords, Trophy, Users } from 'lucide-react';
import type { AfterCareerState, CoachCompKind, CoachH2H, CoachLedger, CoachMatchLog, CoachPlayerRecord, CoachProfile, CoachSeasonRecord, CoachStats, MgmtPlayer } from '../../store/types';
import { getClub } from '../../data/clubs';
import { avgRating, bestSeason, clubName, clubShort, logScore, outcomeOf, pct, pointsPerGame, ratio, tablePosition } from '../../engine/coachStats';
import { formatMoneyShort } from '../../engine/finance';
import { Badge, Card, EmptyState, StatRow, StatTile } from '../ui/Card';
import { ClubCrest } from '../ui/ClubCrest';
import { SubTabs } from '../ui/SubTabs';

// ============================================================================
// Statistiques de l'entraîneur : bilan, records, matchs, saisons, joueurs,
// adversaires et graphiques.
// ============================================================================

/** Couleurs des graphiques (palette validée sur fond sombre : daltonisme et contraste). */
const C_FOR = '#0ea5e9';
const C_AGAINST = '#d97706';
const C_LINE = '#10b981';

const COMP_LABEL: Record<CoachCompKind, string> = { league: 'Championnat', cup: 'Coupe nationale', europe: 'Coupe d\'Europe' };

export function seasonLabel(y: number): string {
  return `${String(y).slice(2)}/${String(y + 1).slice(2)}`;
}

function Crest({ id, size = 18 }: { id: string; size?: number }) {
  try {
    return <ClubCrest club={getClub(id)} size={size} />;
  } catch {
    return <span className="inline-block" style={{ width: size, height: size }} />;
  }
}

const OUTCOME: Record<'W' | 'D' | 'L', { letter: string; cls: string; label: string }> = {
  W: { letter: 'V', cls: 'bg-emerald-500 text-slate-950', label: 'Victoire' },
  D: { letter: 'N', cls: 'bg-slate-500 text-slate-950', label: 'Nul' },
  L: { letter: 'D', cls: 'bg-rose-500 text-slate-950', label: 'Défaite' },
};

function ResultChip({ m, size = 'md' }: { m: CoachMatchLog; size?: 'sm' | 'md' }) {
  const o = OUTCOME[outcomeOf(m)];
  return (
    <span
      title={`${o.label} ${logScore(m)} ${m.h ? 'contre' : 'chez'} ${clubName(m.opp)} — ${m.n}`}
      className={`inline-flex shrink-0 items-center justify-center rounded-md font-black ${o.cls} ${size === 'sm' ? 'h-5 w-5 text-[10px]' : 'h-6 w-6 text-xs'}`}
    >
      {o.letter}
    </span>
  );
}

/** Barre empilée Victoires / Nuls / Défaites, toujours légendée (jamais la couleur seule). */
function WdlBar({ st }: { st: CoachStats }) {
  const total = Math.max(1, st.matches);
  const parts: Array<{ k: 'W' | 'D' | 'L'; v: number }> = [
    { k: 'W', v: st.wins },
    { k: 'D', v: st.draws },
    { k: 'L', v: st.losses },
  ];
  return (
    <div>
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-slate-800">
        {parts.map((p) => (p.v > 0 ? <div key={p.k} className={OUTCOME[p.k].cls.split(' ')[0]} style={{ width: `${(p.v / total) * 100}%` }} /> : null))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-slate-400">
        <span>
          <b className="text-emerald-300">{st.wins}</b> V · {pct(st.wins, st.matches)} %
        </span>
        <span>
          <b className="text-slate-200">{st.draws}</b> N · {pct(st.draws, st.matches)} %
        </span>
        <span>
          <b className="text-rose-300">{st.losses}</b> D · {pct(st.losses, st.matches)} %
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Graphiques
// ---------------------------------------------------------------------------

/** Courbe du classement journée par journée (1er en haut), avec réticule au survol. */
export function RankChart({ ranks, pts, teams, objective, height = 150 }: { ranks: number[]; pts?: number[]; teams: number; objective?: number; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  if (ranks.length < 2) return <p className="py-6 text-center text-xs text-slate-500">La courbe apparaîtra après deux journées.</p>;
  const W = 360;
  const H = height;
  const padL = 22;
  const padR = 8;
  const padT = 8;
  const padB = 18;
  const n = Math.max(ranks.length, 2);
  const x = (i: number) => padL + (i / (n - 1)) * (W - padL - padR);
  const y = (r: number) => padT + ((r - 1) / Math.max(1, teams - 1)) * (H - padT - padB);
  const d = ranks.map((r, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(r).toFixed(1)}`).join(' ');
  const ticks = Array.from(new Set([1, Math.ceil(teams / 2), teams]));
  const h = hover ?? ranks.length - 1;
  const hr = ranks[h] ?? 1;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full select-none" role="img" aria-label={`Classement après chaque journée : de ${ranks[0]}e à ${ranks[ranks.length - 1]}e`} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="rgba(148,163,184,0.15)" strokeWidth={1} />
            <text x={padL - 5} y={y(t) + 3} textAnchor="end" fontSize={9} fill="#64748b">
              {t}
            </text>
          </g>
        ))}
        {objective && objective >= 1 && objective <= teams && (
          <g>
            <line x1={padL} x2={W - padR} y1={y(objective)} y2={y(objective)} stroke="#f59e0b" strokeDasharray="4 3" strokeWidth={1} opacity={0.7} />
            <text x={padL + 3} y={y(objective) - 3} fontSize={8.5} fill="#fbbf24">
              objectif
            </text>
          </g>
        )}
        <path d={d} fill="none" stroke={C_LINE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <line x1={x(h)} x2={x(h)} y1={padT} y2={H - padB} stroke="rgba(226,232,240,0.35)" strokeWidth={1} />
        <circle cx={x(h)} cy={y(hr)} r={4.5} fill={C_LINE} stroke="#0f172a" strokeWidth={2} />
        <text x={padL} y={H - 4} fontSize={9} fill="#64748b">
          J1
        </text>
        <text x={W - padR} y={H - 4} textAnchor="end" fontSize={9} fill="#64748b">
          J{ranks.length}
        </text>
        {ranks.map((_, i) => (
          <rect key={i} x={x(i) - (W - padL - padR) / (n - 1) / 2} y={0} width={(W - padL - padR) / (n - 1)} height={H} fill="transparent" onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)} />
        ))}
      </svg>
      <div
        className="pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/10 bg-slate-950/95 px-2 py-1 text-[11px] tabular-nums text-slate-200 shadow-lg"
        style={{ left: `${Math.min(85, Math.max(15, (x(h) / W) * 100))}%` }}
      >
        J{h + 1} · <b>{hr}e</b>
        {pts?.[h] !== undefined && <span className="text-slate-400"> · {pts[h]} pts</span>}
      </div>
    </div>
  );
}

/** Buts marqués / encaissés par saison (barres groupées, légende et infobulle). */
function GoalsChart({ seasons }: { seasons: CoachSeasonRecord[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const data = seasons.slice(-12);
  if (data.length === 0) return <p className="py-6 text-center text-xs text-slate-500">Le graphique apparaîtra après ta première saison.</p>;
  const W = 360;
  const H = 150;
  const padL = 24;
  const padB = 18;
  const padT = 10;
  const max = Math.max(10, ...data.flatMap((s) => [s.st.goalsFor, s.st.goalsAgainst]));
  const step = Math.ceil(max / 3 / 10) * 10 || 10;
  const top = step * 3;
  const slot = (W - padL - 4) / data.length;
  const bw = Math.min(14, (slot - 8) / 2);
  const y = (v: number) => H - padB - (v / top) * (H - padB - padT);
  const bar = (x0: number, v: number, color: string) => {
    const y0 = y(v);
    const base = H - padB;
    const r = Math.min(4, (base - y0) / 2, bw / 2);
    if (v <= 0) return null;
    return <path d={`M${x0},${base} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + bw - r} Q${x0 + bw},${y0} ${x0 + bw},${y0 + r} V${base} Z`} fill={color} />;
  };
  const hs = hover !== null ? data[hover] : null;
  return (
    <div>
      <div className="mb-1 flex items-center gap-3 text-[11px] text-slate-400">
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: C_FOR }} /> Buts marqués
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: C_AGAINST }} /> Buts encaissés
        </span>
        <span className="ml-auto truncate tabular-nums text-slate-300">{hs ? `${seasonLabel(hs.year)} · ${hs.st.goalsFor}–${hs.st.goalsAgainst} · ${clubShort(hs.club)}` : 'Survole une saison'}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full select-none" role="img" aria-label="Buts marqués et encaissés par saison" onMouseLeave={() => setHover(null)}>
        {[0, step, step * 2, top].map((t) => (
          <g key={t}>
            <line x1={padL} x2={W} y1={y(t)} y2={y(t)} stroke="rgba(148,163,184,0.15)" />
            <text x={padL - 4} y={y(t) + 3} textAnchor="end" fontSize={9} fill="#64748b">
              {t}
            </text>
          </g>
        ))}
        {data.map((s, i) => {
          const cx = padL + 4 + slot * i + slot / 2;
          return (
            <g key={`${s.year}-${s.club}`} opacity={hover === null || hover === i ? 1 : 0.45}>
              {bar(cx - bw - 1, s.st.goalsFor, C_FOR)}
              {bar(cx + 1, s.st.goalsAgainst, C_AGAINST)}
              <text x={cx} y={H - 5} textAnchor="middle" fontSize={8.5} fill={hover === i ? '#e2e8f0' : '#64748b'}>
                {seasonLabel(s.year)}
              </text>
              <rect x={cx - slot / 2} y={0} width={slot} height={H} fill="transparent" onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cartes
// ---------------------------------------------------------------------------

function noLedger(): ReactNode {
  return <EmptyState icon={<BarChart3 className="h-6 w-6" />} title="Pas encore de statistiques">Joue ton premier match pour ouvrir ton carnet.</EmptyState>;
}

/** Bilan global : matchs, % de victoires, points par match, buts, clean sheets. */
export function OverviewCard({ coach, fill }: { coach: CoachProfile; fill?: boolean }) {
  const L = coach.ledger;
  const s = coach.stats;
  const diff = s.goalsFor - s.goalsAgainst;
  return (
    <Card title="Bilan global" icon={<BarChart3 className="h-4 w-4" />} fill={fill} action={L && L.since > 0 ? <Badge>{s.matches} matchs</Badge> : undefined}>
      <div className="grid grid-cols-3 gap-2">
        <StatTile label="Victoires" value={`${pct(s.wins, s.matches)} %`} tone="text-emerald-300" sub={`${s.wins} sur ${s.matches}`} />
        <StatTile label="Pts / match" value={pointsPerGame(s)} sub="toutes compét." />
        <StatTile label="Différence" value={`${diff > 0 ? '+' : ''}${diff}`} tone={diff >= 0 ? 'text-sky-300' : 'text-rose-300'} sub={`${s.goalsFor} – ${s.goalsAgainst}`} />
      </div>
      <div className="mt-3">
        <WdlBar st={s} />
      </div>
      {L ? (
        <div className="mt-2">
          <StatRow label="Buts marqués / match" value={ratio(s.goalsFor, s.matches)} />
          <StatRow label="Buts encaissés / match" value={ratio(s.goalsAgainst, s.matches)} />
          <StatRow label="Clean sheets" value={L.cleanSheets} hint={`${pct(L.cleanSheets, s.matches)} %`} />
          <StatRow label="Matchs sans marquer" value={L.failedToScore} hint={`${pct(L.failedToScore, s.matches)} %`} />
          <StatRow label="Tirs au but" value={`${L.shootouts[0]} gagnés · ${L.shootouts[1]} perdus`} />
          <StatRow label="Matchs vécus en direct" value={L.liveMatches} hint={`${pct(L.liveMatches, s.matches)} %`} />
          <StatRow label="Jeunes du centre lancés" value={L.debuts} />
          <StatRow label="Limogeages" value={L.sacked} />
        </div>
      ) : (
        noLedger()
      )}
    </Card>
  );
}

function SplitRow({ label, st }: { label: string; st: CoachStats }) {
  return (
    <tr className="border-b border-white/5 last:border-b-0">
      <td className="py-1.5 pr-2 text-slate-300">{label}</td>
      <td className="px-1 text-right tabular-nums">{st.matches}</td>
      <td className="px-1 text-right tabular-nums text-emerald-300">{st.wins}</td>
      <td className="px-1 text-right tabular-nums">{st.draws}</td>
      <td className="px-1 text-right tabular-nums text-rose-300">{st.losses}</td>
      <td className="px-1 text-right tabular-nums text-slate-400">
        {st.goalsFor}–{st.goalsAgainst}
      </td>
      <td className="pl-1 text-right font-semibold tabular-nums">{st.matches > 0 ? `${pct(st.wins, st.matches)} %` : '–'}</td>
    </tr>
  );
}

/** Bilan par compétition et domicile / extérieur. */
export function SplitsCard({ coach, fill }: { coach: CoachProfile; fill?: boolean }) {
  const L = coach.ledger;
  if (!L) return <Card title="Par compétition" icon={<ListOrdered className="h-4 w-4" />}>{noLedger()}</Card>;
  return (
    <Card title="Par compétition & terrain" icon={<ListOrdered className="h-4 w-4" />} fill={fill}>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-[10px] uppercase tracking-wider text-slate-500">
            <th className="pb-1 text-left font-semibold" />
            <th className="px-1 pb-1 text-right font-semibold">J</th>
            <th className="px-1 pb-1 text-right font-semibold">V</th>
            <th className="px-1 pb-1 text-right font-semibold">N</th>
            <th className="px-1 pb-1 text-right font-semibold">D</th>
            <th className="px-1 pb-1 text-right font-semibold">Buts</th>
            <th className="pl-1 pb-1 text-right font-semibold">% V</th>
          </tr>
        </thead>
        <tbody>
          {(['league', 'cup', 'europe'] as CoachCompKind[]).map((k) => (L.byComp[k].matches > 0 || k === 'league' ? <SplitRow key={k} label={COMP_LABEL[k]} st={L.byComp[k]} /> : null))}
          <tr>
            <td colSpan={7} className="pt-2" />
          </tr>
          <SplitRow label="À domicile" st={L.home} />
          <SplitRow label="À l'extérieur" st={L.away} />
        </tbody>
      </table>
      {L.since > 0 && L.home.matches + L.away.matches < coach.stats.matches && (
        <p className="mt-2 text-[11px] text-slate-500">Le détail domicile / extérieur est suivi depuis {seasonLabel(L.since)}.</p>
      )}
    </Card>
  );
}

function RecordLine({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 rounded-xl bg-slate-950/60 px-3 py-2">
      <span className="mt-0.5 text-slate-400">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
        <div className="text-sm">{children}</div>
      </div>
    </li>
  );
}

function MatchRef({ m }: { m: CoachMatchLog }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <b className="shrink-0 tabular-nums">{logScore(m)}</b>
      <span className="truncate text-slate-300">
        {m.h ? 'contre' : 'chez'} {clubName(m.opp)}
      </span>
      <span className="shrink-0 text-xs text-slate-500">{seasonLabel(m.y)}</span>
    </span>
  );
}

function StreakTile({ label, cur, best, tone }: { label: string; cur: number; best: number; tone: string }) {
  return (
    <div className="rounded-xl border border-white/5 bg-slate-950/60 p-2.5">
      <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`mt-0.5 text-lg font-semibold tabular-nums ${tone}`}>
        {best} <span className="text-xs font-normal text-slate-500">record</span>
      </p>
      <p className="text-[11px] text-slate-500">en cours : {cur}</p>
    </div>
  );
}

/** Records : séries, plus larges victoires et défaites, meilleure saison, transferts. */
export function RecordsCard({ coach, fill }: { coach: CoachProfile; fill?: boolean }) {
  const L = coach.ledger;
  if (!L) return <Card title="Records" icon={<Medal className="h-4 w-4" />}>{noLedger()}</Card>;
  const best = bestSeason(L);
  const full = L.seasons.filter((s) => !s.left && s.st.matches > 0);
  const mostPts = [...full].sort((a, b) => b.pts - a.pts)[0];
  const mostGoalsSeason = [...full].sort((a, b) => b.st.goalsFor - a.st.goalsFor)[0];
  const topScorer = Object.values(L.players).sort((a, b) => b.goals - a.goals)[0];
  const loyal = Object.values(L.players).sort((a, b) => b.apps - a.apps)[0];
  return (
    <Card title="Records" icon={<Medal className="h-4 w-4" />} fill={fill}>
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Séries</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <StreakTile label="Victoires" cur={L.cur.win} best={L.best.win} tone="text-emerald-300" />
        <StreakTile label="Invincibilité" cur={L.cur.unbeaten} best={L.best.unbeaten} tone="text-sky-300" />
        <StreakTile label="Clean sheets" cur={L.cur.clean} best={L.best.clean} tone="text-sky-300" />
        <StreakTile label="Défaites" cur={L.cur.loss} best={L.best.loss} tone="text-rose-300" />
        <StreakTile label="Sans victoire" cur={L.cur.winless} best={L.best.winless} tone="text-amber-300" />
      </div>
      <ul className="mt-3 space-y-1.5">
        {L.bestWin && (
          <RecordLine icon={<Flame className="h-4 w-4 text-emerald-400" />} label="Plus large victoire">
            <MatchRef m={L.bestWin} />
          </RecordLine>
        )}
        {L.worstLoss && (
          <RecordLine icon={<Shield className="h-4 w-4 text-rose-400" />} label="Plus lourde défaite">
            <MatchRef m={L.worstLoss} />
          </RecordLine>
        )}
        {L.mostGoals && (
          <RecordLine icon={<Swords className="h-4 w-4" />} label="Match le plus fou">
            <MatchRef m={L.mostGoals} />
          </RecordLine>
        )}
        {best && (
          <RecordLine icon={<Trophy className="h-4 w-4 text-amber-400" />} label="Meilleure saison">
            {seasonLabel(best.year)} · {clubName(best.club)} · <b>{best.rank}e</b> en {best.league}
            {best.trophies.length > 0 && <span className="text-amber-300"> · {best.trophies.length} trophée(s)</span>}
          </RecordLine>
        )}
        {mostPts && (
          <RecordLine icon={<ListOrdered className="h-4 w-4" />} label="Plus de points en une saison">
            <b>{mostPts.pts} pts</b> · {seasonLabel(mostPts.year)} · {clubShort(mostPts.club)}
          </RecordLine>
        )}
        {mostGoalsSeason && (
          <RecordLine icon={<Flame className="h-4 w-4" />} label="Attaque la plus prolifique">
            <b>{mostGoalsSeason.st.goalsFor} buts</b> en {mostGoalsSeason.st.matches} matchs · {seasonLabel(mostGoalsSeason.year)}
          </RecordLine>
        )}
        {topScorer && topScorer.goals > 0 && (
          <RecordLine icon={<Users className="h-4 w-4" />} label="Meilleur buteur sous tes ordres">
            <b>{topScorer.name}</b> · {topScorer.goals} buts en {topScorer.apps} matchs
          </RecordLine>
        )}
        {loyal && (
          <RecordLine icon={<Users className="h-4 w-4" />} label="Ton joueur le plus utilisé">
            <b>{loyal.name}</b> · {loyal.apps} matchs ({clubShort(loyal.club)})
          </RecordLine>
        )}
      </ul>
    </Card>
  );
}

/** Mercato : achats, ventes, bilan financier et records. */
export function TransfersCard({ coach }: { coach: CoachProfile }) {
  const t = coach.ledger?.transfers;
  if (!t) return null;
  const net = t.earned - t.spent;
  return (
    <Card title="Bilan mercato" icon={<ArrowLeftRight className="h-4 w-4" />}>
      <div className="grid grid-cols-3 gap-2">
        <StatTile label="Arrivées" value={t.in} sub={formatMoneyShort(t.spent)} />
        <StatTile label="Départs" value={t.out} sub={formatMoneyShort(t.earned)} />
        <StatTile label="Solde" value={`${net >= 0 ? '+' : '−'}${formatMoneyShort(Math.abs(net))}`} tone={net >= 0 ? 'text-emerald-300' : 'text-rose-300'} />
      </div>
      {(t.topBuy || t.topSale) && (
        <div className="mt-2">
          {t.topBuy && <StatRow label="Plus gros achat" value={t.topBuy.name} hint={`${formatMoneyShort(t.topBuy.fee)} · ${seasonLabel(t.topBuy.year)}`} />}
          {t.topSale && <StatRow label="Plus grosse vente" value={t.topSale.name} hint={`${formatMoneyShort(t.topSale.fee)} · ${seasonLabel(t.topSale.year)}`} />}
        </div>
      )}
    </Card>
  );
}

type CompFilter = 'all' | CoachCompKind;

/** Journal des matchs avec forme récente et filtres. */
export function MatchLogCard({ coach, fill }: { coach: CoachProfile; fill?: boolean }) {
  const L = coach.ledger;
  const [filter, setFilter] = useState<CompFilter>('all');
  const [limit, setLimit] = useState(40);
  const list = useMemo(() => (L ? [...L.log].reverse().filter((m) => filter === 'all' || m.c === filter) : []), [L, filter]);
  if (!L) return <Card title="Matchs" icon={<History className="h-4 w-4" />}>{noLedger()}</Card>;
  const last = L.log.slice(-15);
  let curYear = -1;
  return (
    <Card title="Journal des matchs" icon={<History className="h-4 w-4" />} fill={fill} action={<Badge>{L.log.length}</Badge>}>
      {last.length > 0 && (
        <div className="mb-2">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Forme ({last.length} derniers)</p>
          <div className="flex flex-wrap gap-1">
            {last.map((m, i) => (
              <ResultChip key={i} m={m} size="sm" />
            ))}
          </div>
        </div>
      )}
      <SubTabs
        size="sm"
        className="mb-2"
        value={filter}
        onChange={(v) => {
          setFilter(v);
          setLimit(40);
        }}
        tabs={[
          { id: 'all', label: 'Tous' },
          { id: 'league', label: 'Championnat' },
          { id: 'cup', label: 'Coupe' },
          ...(L.byComp.europe.matches > 0 ? [{ id: 'europe' as const, label: 'Europe' }] : []),
        ]}
      />
      {list.length === 0 ? (
        <p className="py-4 text-center text-sm text-slate-500">Aucun match.</p>
      ) : (
        <ul className="space-y-1">
          {list.slice(0, limit).map((m, i) => {
            const head = m.y !== curYear;
            curYear = m.y;
            return (
              <li key={`${m.y}-${m.w}-${m.c}-${i}`}>
                {head && <p className="mb-1 mt-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500 first:mt-0">Saison {seasonLabel(m.y)}</p>}
                <div className="flex items-center gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-sm">
                  <ResultChip m={m} />
                  <Crest id={m.opp} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {m.h ? '' : '@ '}
                      {clubName(m.opp)}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {m.n}
                      {m.oc ? ` · ${m.oc}` : ''}
                      {m.motm ? ` · ⭐ ${m.motm}` : ''}
                      {m.live ? ' · en direct' : ''}
                    </p>
                  </div>
                  <span className="shrink-0 text-right text-sm font-bold tabular-nums">{logScore(m)}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {list.length > limit && (
        <button type="button" onClick={() => setLimit((l) => l + 40)} className="mt-2 w-full rounded-xl border border-white/10 py-2 text-xs font-semibold text-slate-300 hover:text-white">
          Afficher plus ({list.length - limit})
        </button>
      )}
    </Card>
  );
}

function SeasonRow({ s, open, onToggle }: { s: CoachSeasonRecord; open: boolean; onToggle: () => void }) {
  const tone = s.rank === 1 ? 'text-amber-300' : s.rank <= s.objectiveRank ? 'text-emerald-300' : s.rank > s.teams - 3 ? 'text-rose-300' : 'text-slate-200';
  return (
    <li className="rounded-xl bg-slate-950/60">
      <button type="button" onClick={onToggle} className="flex w-full items-center gap-2.5 px-2.5 py-2 text-left" aria-expanded={open}>
        <span className="w-10 shrink-0 text-xs font-semibold tabular-nums text-slate-400">{seasonLabel(s.year)}</span>
        <Crest id={s.club} size={22} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">
            {clubName(s.club)}
            {s.youth ? ' U19' : ''}
          </p>
          <p className="truncate text-[11px] text-slate-500">
            {s.league}
            {s.left ? ` · ${s.left}` : ''}
          </p>
        </div>
        {s.trophies.length > 0 && (
          <span className="flex shrink-0 items-center gap-0.5 text-xs text-amber-300">
            <Trophy className="h-3.5 w-3.5" />
            {s.trophies.length}
          </span>
        )}
        <span className={`w-10 shrink-0 text-right text-base font-black tabular-nums ${tone}`}>{s.rank}e</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="border-t border-white/5 px-3 pb-3 pt-2">
          <div className="grid grid-cols-4 gap-1.5 text-center text-xs">
            <div>
              <p className="text-slate-500">Pts</p>
              <p className="font-bold tabular-nums">{s.pts}</p>
            </div>
            <div>
              <p className="text-slate-500">V-N-D</p>
              <p className="font-bold tabular-nums">
                {s.st.wins}-{s.st.draws}-{s.st.losses}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Buts</p>
              <p className="font-bold tabular-nums">
                {s.st.goalsFor}–{s.st.goalsAgainst}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Pts/m</p>
              <p className="font-bold tabular-nums">{pointsPerGame(s.st)}</p>
            </div>
          </div>
          <ul className="mt-2 space-y-0.5 text-xs text-slate-300">
            <li>
              Classement : {s.rank}e / {s.teams} (objectif : top {s.objectiveRank})
            </li>
            {s.objectives && (
              <li>
                Objectifs du conseil : {s.objectives[0]}/{s.objectives[1]} remplis
              </li>
            )}
            {s.scorer && (
              <li>
                Meilleur buteur : {s.scorer.name} ({s.scorer.goals})
              </li>
            )}
            {s.cups.map((c) => (
              <li key={c}>{c}</li>
            ))}
            {s.trophies.map((t) => (
              <li key={t} className="text-amber-300">
                🏆 {t}
              </li>
            ))}
            <li className="text-slate-500">Réputation en fin de saison : {s.rep}</li>
          </ul>
          {s.ranks.length >= 2 && (
            <div className="mt-2">
              <RankChart ranks={s.ranks} teams={s.teams} objective={s.objectiveRank} height={120} />
            </div>
          )}
        </div>
      )}
    </li>
  );
}

/** Saisons : tableau détaillé (déroulable) et courbe de buts. */
export function SeasonsCard({ coach, fill }: { coach: CoachProfile; fill?: boolean }) {
  const L = coach.ledger;
  const [open, setOpen] = useState<number | null>(null);
  if (!L) return <Card title="Saisons" icon={<ListOrdered className="h-4 w-4" />}>{noLedger()}</Card>;
  const list = [...L.seasons].reverse();
  return (
    <Card title="Saison par saison" icon={<ListOrdered className="h-4 w-4" />} fill={fill} action={<Badge>{L.seasons.length}</Badge>}>
      {list.length === 0 ? (
        <p className="py-4 text-center text-sm text-slate-500">Ta première saison complète apparaîtra ici.</p>
      ) : (
        <ul className="space-y-1.5">
          {list.map((s, i) => (
            <SeasonRow key={`${s.year}-${s.club}`} s={s} open={open === i} onToggle={() => setOpen(open === i ? null : i)} />
          ))}
        </ul>
      )}
    </Card>
  );
}

export function GoalsChartCard({ coach }: { coach: CoachProfile }) {
  const L = coach.ledger;
  return (
    <Card title="Buts par saison" icon={<BarChart3 className="h-4 w-4" />}>
      <GoalsChart seasons={L?.seasons.filter((s) => s.st.matches > 0) ?? []} />
    </Card>
  );
}

type PlayerSort = 'apps' | 'goals' | 'assists' | 'rating' | 'motm';

/** Joueurs entraînés : apparitions, buts, passes, note moyenne, hommes du match. */
export function PlayersCard({ ac, coach, fill }: { ac: AfterCareerState; coach: CoachProfile; fill?: boolean }) {
  const L = coach.ledger;
  const [sort, setSort] = useState<PlayerSort>('apps');
  const [scope, setScope] = useState<'all' | 'club'>('all');
  if (!L) return <Card title="Joueurs" icon={<Users className="h-4 w-4" />}>{noLedger()}</Card>;
  const currentClub = ac.club && !ac.unemployed ? ac.club.clubId : null;
  const inSquad = new Set(ac.club?.squad.map((p) => `${ac.club?.clubId}:${p.id}`) ?? []);
  const entries = Object.entries(L.players).filter(([, r]) => scope === 'all' || r.club === currentClub);
  const key = (r: CoachPlayerRecord): number => (sort === 'apps' ? r.apps : sort === 'goals' ? r.goals : sort === 'assists' ? r.assists : sort === 'motm' ? r.motm : r.rN >= 5 ? avgRating(r) : 0);
  const sorted = entries.sort(([, a], [, b]) => key(b) - key(a) || b.apps - a.apps).slice(0, 40);
  return (
    <Card title="Joueurs sous tes ordres" icon={<Users className="h-4 w-4" />} fill={fill} action={<Badge>{Object.keys(L.players).length}</Badge>}>
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <SubTabs
          size="sm"
          value={sort}
          onChange={setSort}
          tabs={[
            { id: 'apps', label: 'Matchs' },
            { id: 'goals', label: 'Buts' },
            { id: 'assists', label: 'Passes' },
            { id: 'rating', label: 'Note' },
            { id: 'motm', label: 'HdM' },
          ]}
        />
        {currentClub && (
          <SubTabs
            size="sm"
            value={scope}
            onChange={setScope}
            tabs={[
              { id: 'all', label: 'Tous' },
              { id: 'club', label: clubShort(currentClub) },
            ]}
          />
        )}
      </div>
      {sorted.length === 0 ? (
        <p className="py-4 text-center text-sm text-slate-500">Aucun joueur pour l'instant.</p>
      ) : (
        <ul className="space-y-1">
          <li className="grid grid-cols-[minmax(0,1fr)_repeat(5,1.8rem)] sm:grid-cols-[1.25rem_minmax(0,1fr)_repeat(5,2.1rem)] items-center gap-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <span className="hidden sm:block">#</span>
            <span>Joueur</span>
            <span className="text-right">M</span>
            <span className="text-right">B</span>
            <span className="text-right">PD</span>
            <span className="text-right">Note</span>
            <span className="text-right">HdM</span>
          </li>
          {sorted.map(([k, r], i) => (
            <li key={k} className={`grid grid-cols-[minmax(0,1fr)_repeat(5,1.8rem)] sm:grid-cols-[1.25rem_minmax(0,1fr)_repeat(5,2.1rem)] items-center gap-1 rounded-lg px-2 py-1.5 text-sm ${inSquad.has(k) ? 'bg-emerald-500/10' : 'bg-slate-950/60'}`}>
              <span className="hidden text-xs tabular-nums text-slate-500 sm:block">{i + 1}</span>
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="hidden sm:inline-flex">
                  <Crest id={r.club} size={16} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {r.name}
                    {r.homegrown && <span className="ml-1 text-[10px] text-emerald-300">formé</span>}
                  </span>
                  <span className="block truncate text-[10px] text-slate-500">
                    {r.pos} · {r.from === r.to ? seasonLabel(r.from) : `${seasonLabel(r.from)} → ${seasonLabel(r.to)}`}
                  </span>
                </span>
              </span>
              <span className={`text-right tabular-nums ${sort === 'apps' ? 'font-bold' : ''}`}>{r.apps}</span>
              <span className={`text-right tabular-nums ${sort === 'goals' ? 'font-bold' : ''}`}>{r.goals}</span>
              <span className={`text-right tabular-nums ${sort === 'assists' ? 'font-bold' : ''}`}>{r.assists}</span>
              <span className={`text-right tabular-nums ${sort === 'rating' ? 'font-bold' : ''}`}>{r.rN > 0 ? avgRating(r).toFixed(1).replace('.', ',') : '–'}</span>
              <span className={`text-right tabular-nums ${sort === 'motm' ? 'font-bold' : ''}`}>{r.motm}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px] text-slate-500">Note moyenne classée à partir de 5 matchs. En vert : joueurs encore dans ton effectif.</p>
    </Card>
  );
}

/** Face-à-face : bilan contre chaque adversaire, bête noire et victime préférée. */
export function OpponentsCard({ coach, fill }: { coach: CoachProfile; fill?: boolean }) {
  const L = coach.ledger;
  const [sort, setSort] = useState<'p' | 'w' | 'l'>('p');
  const [mode, setMode] = useState<'clubs' | 'coaches'>('clubs');
  if (!L) return <Card title="Adversaires" icon={<Swords className="h-4 w-4" />}>{noLedger()}</Card>;
  type Row = { key: string; label: string; short: string; crest: string; h: CoachH2H };
  const rows: Row[] =
    mode === 'clubs'
      ? Object.entries(L.h2h).map(([id, h]) => ({ key: id, label: clubName(id), short: clubShort(id), crest: id, h }))
      : Object.entries(L.duels ?? {}).map(([name, h]) => ({ key: name, label: name, short: name, crest: h.club, h }));
  const eligible = rows.filter((r) => r.h.p >= 3);
  const nemesis = [...eligible].sort((a, b) => b.h.l / b.h.p - a.h.l / a.h.p || b.h.l - a.h.l)[0];
  const victim = [...eligible].sort((a, b) => b.h.w / b.h.p - a.h.w / a.h.p || b.h.w - a.h.w)[0];
  const sorted = rows.sort((a, b) => (sort === 'p' ? b.h.p - a.h.p : sort === 'w' ? b.h.w - a.h.w : b.h.l - a.h.l) || b.h.p - a.h.p);
  const Highlight = ({ r, good }: { r: Row; good: boolean }) => (
    <div className={`rounded-xl border p-2.5 ${good ? 'border-emerald-500/20 bg-emerald-500/5' : 'border-rose-500/20 bg-rose-500/5'}`}>
      <p className={`text-[10px] font-semibold uppercase tracking-wider ${good ? 'text-emerald-300' : 'text-rose-300'}`}>{good ? 'Victime préférée' : 'Bête noire'}</p>
      <p className="mt-1 flex min-w-0 items-center gap-1.5 text-sm font-semibold">
        <Crest id={r.crest} /> <span className="truncate">{r.short}</span>
      </p>
      <p className="text-[11px] text-slate-400">
        {good ? `${r.h.w} V` : `${r.h.l} D`} en {r.h.p} matchs
      </p>
    </div>
  );
  return (
    <Card title="Face-à-face" icon={<Swords className="h-4 w-4" />} fill={fill} action={<Badge>{rows.length} {mode === 'clubs' ? 'clubs' : 'coachs'}</Badge>}>
      <SubTabs
        size="sm"
        className="mb-2"
        value={mode}
        onChange={setMode}
        tabs={[
          { id: 'clubs', label: 'Clubs' },
          { id: 'coaches', label: 'Entraîneurs' },
        ]}
      />
      {(nemesis || victim) && (
        <div className="mb-2 grid grid-cols-2 gap-2">
          {victim && victim.h.w > 0 && <Highlight r={victim} good />}
          {nemesis && nemesis.h.l > 0 && <Highlight r={nemesis} good={false} />}
        </div>
      )}
      <SubTabs
        size="sm"
        className="mb-2"
        value={sort}
        onChange={setSort}
        tabs={[
          { id: 'p', label: 'Plus affrontés' },
          { id: 'w', label: 'Victoires' },
          { id: 'l', label: 'Défaites' },
        ]}
      />
      {sorted.length === 0 ? (
        <p className="py-4 text-center text-sm text-slate-500">{mode === 'clubs' ? 'Aucun adversaire affronté.' : 'Les duels d\'entraîneurs sont suivis à partir de maintenant.'}</p>
      ) : (
        <ul className="space-y-1">
          {sorted.slice(0, 40).map((r) => (
            <li key={r.key} className="flex items-center gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-sm">
              <Crest id={r.crest} />
              <span className="min-w-0 flex-1 truncate">
                {r.label}
                {mode === 'coaches' && <span className="ml-1 text-[11px] text-slate-500">{clubShort(r.crest)}</span>}
              </span>
              <span className="shrink-0 text-xs tabular-nums text-slate-400">{r.h.p} m</span>
              <span className="w-[4.5rem] shrink-0 text-right text-xs tabular-nums">
                <span className="text-emerald-300">{r.h.w}</span>-{r.h.d}-<span className="text-rose-300">{r.h.l}</span>
              </span>
              <span className="w-12 shrink-0 text-right text-xs tabular-nums text-slate-400">
                {r.h.gf}–{r.h.ga}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Saison en cours : courbe du classement, bilan et leaders de l'effectif. */
export function MySeasonCard({ ac, coach, fill }: { ac: AfterCareerState; coach: CoachProfile; fill?: boolean }) {
  const L: CoachLedger | undefined = coach.ledger;
  const club = ac.club;
  if (!club || !ac.league || ac.unemployed) return null;
  const s = coach.seasonStats;
  const pos = s.matches > 0 ? tablePosition(ac) : null;
  const prev = L?.seasons[L.seasons.length - 1];
  const trail = L && L.trail.year === ac.year ? L.trail : { ranks: [], pts: [] };
  const games = L ? L.log.filter((m) => m.y === ac.year && m.club === club.clubId) : [];
  const home = games.filter((m) => m.h);
  const away = games.filter((m) => !m.h);
  const pts = (ms: CoachMatchLog[]) => ms.reduce((a, m) => a + (m.gf > m.ga ? 3 : m.gf === m.ga ? 1 : 0), 0);
  const clean = games.filter((m) => m.ga === 0).length;
  const squad = club.squad;
  const lead = (f: (p: MgmtPlayer) => number) => [...squad].sort((a, b) => f(b) - f(a))[0];
  const scorer = lead((p) => p.goals);
  const passer = lead((p) => p.assists ?? 0);
  const form = lead((p) => (p.apps >= 3 ? (p.form ?? 0) : 0));
  return (
    <Card title={`Ma saison ${seasonLabel(ac.year)}`} icon={<LineChart className="h-4 w-4" />} fill={fill} action={pos ? <Badge className="bg-emerald-500/15 text-emerald-200">{pos.rank}e / {pos.teams}</Badge> : undefined}>
      {trail.ranks.length < 2 && prev && prev.ranks.length >= 2 ? (
        <div>
          <p className="mb-1 text-[11px] text-slate-500">
            Saison précédente ({seasonLabel(prev.year)}, {clubShort(prev.club)}) : {prev.rank}e, {prev.pts} pts
          </p>
          <RankChart ranks={prev.ranks} teams={prev.teams} objective={prev.objectiveRank} />
        </div>
      ) : (
        <RankChart ranks={trail.ranks} pts={trail.pts} teams={ac.league.clubIds.length} objective={club.objectiveRank} />
      )}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <StatTile label="Bilan" value={`${s.wins}-${s.draws}-${s.losses}`} sub={`${s.matches} matchs`} />
        <StatTile label="Pts / match" value={pointsPerGame(s)} sub={`${pct(s.wins, s.matches)} % de V`} />
        <StatTile label="Buts" value={`${s.goalsFor}–${s.goalsAgainst}`} sub={`${clean} clean sheet(s)`} />
      </div>
      <div className="mt-2">
        {pos && pos.gapAbove !== null && <StatRow label="Écart avec la place du dessus" value={`${pos.gapAbove} pt(s)`} />}
        {pos && pos.gapBelow !== null && <StatRow label="Avance sur le suivant" value={`${pos.gapBelow} pt(s)`} />}
        {home.length > 0 && <StatRow label="À domicile" value={`${pts(home)} pts`} hint={`${home.length} matchs`} />}
        {away.length > 0 && <StatRow label="À l'extérieur" value={`${pts(away)} pts`} hint={`${away.length} matchs`} />}
        {scorer && scorer.goals > 0 && <StatRow label="Meilleur buteur" value={scorer.name} hint={`${scorer.goals} buts`} />}
        {passer && (passer.assists ?? 0) > 0 && <StatRow label="Meilleur passeur" value={passer.name} hint={`${passer.assists} PD`} />}
        {form && form.apps >= 3 && <StatRow label="Le plus en forme" value={form.name} hint={`${(form.form ?? 0).toFixed(1).replace('.', ',')}`} />}
      </div>
    </Card>
  );
}
