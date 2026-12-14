import { Fragment, useState } from 'react';
import { Activity, Award, BarChart3, Crown, History, LogOut, MapPin, Medal, Radar, Share2, Sparkles, Swords, TrendingDown, TrendingUp, Trophy, UserRound } from 'lucide-react';
import { sharePlayerCard } from '../../native/shareCard';
import type { AttributeCategory, AttributeKey, Trophy as TrophyRecord } from '../../store/types';
import { useCareerView } from '../../hooks/useCareerView';
import { useGameStore } from '../../store/gameStore';
import { MAX_ACTIVE_TRAITS, TRAITS } from '../../data/traits';
import { findClub } from '../../data/clubs';
import { findNation } from '../../data/nations';
import {
  attributeLabel,
  attributesByCategory,
  attributeWeight,
  CATEGORY_LABELS,
  getPositionInfo,
  ORIGIN_PROFILES,
  potentialEstimate,
  reputationTier,
  trainingAgeMultiplier,
} from '../../engine/progression';
import { careerTotals, hasMajorHonour, legendScore, legendTitle } from '../../engine/awards';
import { SQUAD_STATUS_COLORS, SQUAD_STATUS_LABELS } from '../../engine/squad';
import { facilitiesMultiplier, learnablePositions, roomFactor, staffProgressionMultiplier } from '../../engine/training';
import { formatMoneyShort } from '../../engine/finance';
import { seasonLabel } from '../../engine/time';
import { Badge, Card, EmptyState, StatRow, StatTile } from '../ui/Card';
import { ClubCrest } from '../ui/ClubCrest';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Button } from '../ui/Button';
import { GenBadge } from '../ui/GenBadge';
import { NationLabel } from '../ui/Flag';
import { StatBar, type StatTone } from '../ui/StatBar';
import { HallOfFame } from '../dataroom/HallOfFame';
import { DataSection, RivalSection, TacticsSection } from '../dataroom/DataRoomTab';
import { Deck } from '../ui/Deck';
import { CeremonyArchive } from '../ceremony/CeremonyArchive';
import { useIsDesktop } from '../../hooks/useIsDesktop';

const CATEGORIES: AttributeCategory[] = ['technique', 'physique', 'mental'];

function attrTone(v: number): StatTone {
  if (v >= 80) return 'emerald';
  if (v >= 65) return 'sky';
  if (v >= 50) return 'amber';
  return 'rose';
}

function ageCurve(age: number): { label: string; tone: string; icon: React.ReactNode } {
  if (age <= 23) return { label: 'En progression', tone: 'text-emerald-400', icon: <TrendingUp className="h-3.5 w-3.5" /> };
  if (age <= 29) return { label: "Âge d'or", tone: 'text-sky-400', icon: <Crown className="h-3.5 w-3.5" /> };
  return { label: 'Déclin', tone: 'text-rose-400', icon: <TrendingDown className="h-3.5 w-3.5" /> };
}

// ---------------------------------------------------------------------------
// Profil & stats
// ---------------------------------------------------------------------------

function IdentityCard() {
  const { career, club, league, gen, value } = useCareerView();
  const { player } = career;
  const [potMin, potMax] = potentialEstimate(player.potential, player.age);
  const pos = getPositionInfo(player.position);
  const curve = ageCurve(player.age);
  const rep = reputationTier(player.gauges.reputation);
  const toast = useGameStore((st) => st.showToast);
  const [sharing, setSharing] = useState(false);
  const share = (): void => {
    setSharing(true);
    void sharePlayerCard(career)
      .then((r) => {
        if (r === 'copied') toast('Texte copié : colle-le où tu veux !', 'success');
      })
      .finally(() => setSharing(false));
  };
  return (
    <section
      className="relative rounded-2xl border border-white/10 bg-slate-900/90 p-4"
      style={{ backgroundImage: `linear-gradient(135deg, ${club.colors.primary}2e 0%, transparent 60%)` }}
    >
      <button
        type="button"
        onClick={share}
        disabled={sharing}
        aria-label="Partager ma carte joueur"
        title="Partager ma carte joueur"
        className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-50"
      >
        <Share2 className="h-5 w-5" />
      </button>
      <div className="flex items-start gap-4 pr-10">
        <GenBadge gen={gen} size={72} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-semibold tracking-tight">
            {player.firstName} <span className="uppercase">{player.lastName}</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            <NationLabel code={player.nationality} short />
            {player.secondNationality && (
              <>
                {' '}
                · <NationLabel code={player.secondNationality} short />
              </>
            )}{' '}
            · <span className="tabular-nums">{player.age} ans</span>
          </p>
          {career.retired ? (
            <p className="mt-1 text-xs font-semibold text-amber-300">Retraité · {career.afterCareer?.mode === 'coach' ? 'entraîneur' : career.afterCareer?.mode === 'owner' ? 'président' : career.afterCareer?.mode === 'agent' ? 'agent' : 'légende'}</p>
          ) : (
            <p className={`mt-1 inline-flex items-center gap-1 text-xs font-semibold ${curve.tone}`}>
              {curve.icon} {curve.label}
            </p>
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <Badge className="bg-slate-950/70 text-slate-100">
          {player.position} · {pos.label}
        </Badge>
        {player.secondaryPositions.map((p) => (
          <Badge key={p} className="bg-slate-950/70 text-slate-400">
            {p}
          </Badge>
        ))}
        {!career.retired && <Badge className={SQUAD_STATUS_COLORS[player.squadStatus]}>{SQUAD_STATUS_LABELS[player.squadStatus]}</Badge>}
      </div>
      <div className="mt-3 flex items-center gap-2 text-sm">
        <ClubCrest club={club} size={22} />
        <span className="truncate font-medium">{career.retired ? `Dernier club : ${club.name}` : club.name}</span>
        <span className="truncate text-xs text-slate-500">
          {league.flag} {league.shortName}
        </span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <StatTile label="Potentiel" value={potMin === potMax ? potMin : `${potMin}–${potMax}`} tone="text-emerald-300" />
        <StatTile label="Valeur" value={formatMoneyShort(value)} />
        <StatTile label="Réputation" value={Math.round(player.gauges.reputation)} sub={rep.label} tone="text-violet-300" />
      </div>
    </section>
  );
}

function TraitsCard() {
  const { career } = useCareerView();
  const { player } = career;
  const [open, setOpen] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const active = TRAITS.filter((t) => player.traits.includes(t.id));
  const locked = TRAITS.filter((t) => !player.traits.includes(t.id));
  const openTrait = TRAITS.find((t) => t.id === open);
  return (
    <Card title={`PlayStyles / Traits (${active.length}/${MAX_ACTIVE_TRAITS})`} icon={<Sparkles className="h-4 w-4" />}>
      {active.length === 0 ? (
        <p className="text-sm text-slate-500">Aucun trait actif. Ils se débloquent par tes performances et ton comportement.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {active.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setOpen(open === t.id ? null : t.id)}
              aria-expanded={open === t.id}
              className={`min-h-11 rounded-full border px-3 text-xs font-semibold ${
                t.kind === 'positive' ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}
      {openTrait && <p className="mt-2 rounded-xl bg-slate-950/60 p-3 text-xs text-slate-300">{openTrait.description}</p>}
      <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-3 min-h-11 w-full rounded-xl text-xs text-slate-400 hover:bg-slate-800">
        {showAll ? 'Masquer les traits à débloquer' : `Voir les ${locked.length} traits à débloquer`}
      </button>
      {showAll && (
        <ul className="mt-2 space-y-1.5">
          {locked.map((t) => (
            <li key={t.id} className="rounded-xl border border-white/5 bg-slate-950/40 p-2.5">
              <p className={`text-xs font-semibold ${t.kind === 'positive' ? 'text-emerald-400/80' : 'text-rose-400/80'}`}>{t.name}</p>
              <p className="text-[11px] text-slate-400">{t.description}</p>
              <p className="text-[11px] text-slate-500">Condition : {t.unlockText}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Graphique radar SVG des 12 attributs. */
function RadarCard() {
  const { career } = useCareerView();
  const { player } = career;
  const keys = CATEGORIES.flatMap((c) => attributesByCategory(c));
  const n = keys.length;
  const cx = 110;
  const cy = 110;
  const r = 78;
  const point = (i: number, v: number): [number, number] => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    return [cx + Math.cos(a) * r * (v / 100), cy + Math.sin(a) * r * (v / 100)];
  };
  const poly = (vals: number[]): string => vals.map((v, i) => point(i, v).join(',')).join(' ');
  const start = career.seasonAttributesStart;
  return (
    <Card title="Radar des attributs" icon={<Radar className="h-4 w-4" />}>
      <svg viewBox="0 0 220 220" className="mx-auto w-full max-w-[280px]" role="img" aria-label="Radar des 12 attributs">
        {[25, 50, 75, 100].map((lvl) => (
          <polygon key={lvl} points={poly(keys.map(() => lvl))} className="fill-none stroke-white/10" strokeWidth={1} />
        ))}
        {keys.map((k, i) => {
          const [x, y] = point(i, 100);
          return <line key={k} x1={cx} y1={cy} x2={x} y2={y} className="stroke-white/5" />;
        })}
        {start && <polygon points={poly(keys.map((k) => start[k]))} className="fill-slate-500/10 stroke-slate-500" strokeWidth={1} strokeDasharray="3 3" />}
        <polygon points={poly(keys.map((k) => player.attributes[k]))} className="fill-emerald-500/25 stroke-emerald-400" strokeWidth={1.5} />
        {keys.map((k, i) => {
          const [x, y] = point(i, 122);
          return (
            <text key={k} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="fill-slate-400" fontSize={8}>
              {attributeLabel(k, player.position).slice(0, 4).toUpperCase()}
            </text>
          );
        })}
      </svg>
      {start && <p className="text-center text-[11px] text-slate-500">Pointillés : début de saison</p>}
    </Card>
  );
}

function AttributeBlock({ cat }: { cat: AttributeCategory }) {
  const { career } = useCareerView();
  const { player } = career;
  const start = career.seasonAttributesStart;
  const keys = attributesByCategory(cat);
  const avg = Math.round(keys.reduce((s, k) => s + player.attributes[k], 0) / keys.length);
  return (
    <Card title={CATEGORY_LABELS[cat]} action={<span className="text-sm font-semibold tabular-nums text-slate-300">{avg}</span>}>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-1">
        {keys.map((key: AttributeKey) => {
          const v = Math.round(player.attributes[key]);
          const delta = start ? v - Math.round(start[key]) : undefined;
          const important = attributeWeight(player.position, key) >= 0.1;
          return (
            <StatBar
              key={key}
              label={
                <span className={important ? 'font-semibold text-slate-100' : undefined}>
                  {attributeLabel(key, player.position)}
                  {important && <span className="ml-0.5 text-emerald-400">•</span>}
                </span>
              }
              value={v}
              max={99}
              tone={attrTone(v)}
              delta={delta}
            />
          );
        })}
      </div>
      <p className="mt-3 flex items-center gap-1 text-[11px] text-slate-500">
        <TrendingUp className="h-3 w-3" /> Multiplicateur d'âge ×{trainingAgeMultiplier(player.age, cat).toFixed(2)}
      </p>
    </Card>
  );
}

function SeasonStatsCard() {
  const { career, gen } = useCareerView();
  const s = career.seasonStats;
  const avg = s.ratedMatches > 0 ? (s.ratingSum / s.ratedMatches).toFixed(2) : '—';
  const genDelta = gen - career.seasonGenStart;
  return (
    <Card title={`Saison ${seasonLabel(career.clock.year)}`} icon={<BarChart3 className="h-4 w-4" />} action={<span className={`text-xs font-semibold tabular-nums ${genDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>GEN {genDelta >= 0 ? '+' : ''}{genDelta}</span>}>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        <StatTile label="Matchs" value={s.appearances} />
        <StatTile label="Buts" value={s.goals} tone="text-emerald-300" />
        <StatTile label="Passes D" value={s.assists} tone="text-sky-300" />
        <StatTile label="Note moy." value={avg} />
        <StatTile label="Minutes" value={s.minutes} />
        <StatTile label="HDM" value={s.manOfTheMatch} tone="text-amber-300" />
      </div>
    </Card>
  );
}

function DevelopmentCard() {
  const { career, gen } = useCareerView();
  const { player } = career;
  const inProgress = learnablePositions(player.position, player.secondaryPositions).filter((p) => (player.secondaryProgress[p] ?? 0) > 0 || p === career.secondaryTarget);
  return (
    <Card title="Développement" icon={<Activity className="h-4 w-4" />}>
      <p className="text-xs text-slate-400">
        Efficacité de l'entraînement : installations ×{facilitiesMultiplier(career).toFixed(2)} · staff ×{staffProgressionMultiplier(career).toFixed(2)} · marge de potentiel ×
        {roomFactor(gen, player.potential).toFixed(2)}
      </p>
      <div className="mt-3 space-y-2">
        <p className="flex items-center gap-1.5 text-xs text-slate-400">
          <MapPin className="h-3.5 w-3.5" /> Postes secondaires :{' '}
          <strong className="text-slate-200">{player.secondaryPositions.length > 0 ? player.secondaryPositions.join(', ') : 'aucun'}</strong>
        </p>
        {inProgress.map((p) => (
          <StatBar key={p} label={`${p} · ${getPositionInfo(p).label}${p === career.secondaryTarget ? ' (en cours)' : ''}`} value={player.secondaryProgress[p] ?? 0} tone="sky" size="sm" />
        ))}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Palmarès & historique
// ---------------------------------------------------------------------------

function trophyTone(t: TrophyRecord): string {
  if (t.name === "Ballon d'Or") return 'border-yellow-300/60 bg-yellow-300/10 text-yellow-200';
  if (t.kind === 'europe') return 'border-sky-500/40 bg-sky-500/10 text-sky-200';
  if (t.kind === 'national') return 'border-violet-500/40 bg-violet-500/10 text-violet-200';
  if (t.kind === 'individual') return 'border-amber-400/40 bg-amber-400/10 text-amber-200';
  return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200';
}

function TrophyCabinet() {
  const { career } = useCareerView();
  const groups = new Map<string, TrophyRecord[]>();
  for (const t of career.trophies) groups.set(t.name, [...(groups.get(t.name) ?? []), t]);
  const entries = [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
  return (
    <Card title={`Armoire à trophées (${career.trophies.length})`} icon={<Award className="h-4 w-4" />}>
      {entries.length === 0 ? (
        <EmptyState icon={<Award className="h-6 w-6" />} title="L'armoire est encore vide">
          Titres, coupes et distinctions individuelles apparaîtront ici.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {entries.map(([name, list]) => {
            const first = list[0]!;
            return (
              <li key={name} className={`relative rounded-xl border p-3 text-center ${trophyTone(first)}`}>
                <span className="absolute right-2 top-2 rounded-full bg-slate-950/70 px-2 text-xs font-bold tabular-nums">×{list.length}</span>
                {first.kind === 'individual' ? <Medal className="mx-auto h-7 w-7" /> : <Trophy className="mx-auto h-7 w-7" />}
                <p className="mt-1 text-sm font-semibold text-slate-100">{name}</p>
                <p className="truncate text-[11px] text-slate-400">{list.map((t) => seasonLabel(t.season)).join(' · ')}</p>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function HistoryTable() {
  const { career } = useCareerView();
  const { history } = career;
  return (
    <Card title="Historique saison par saison" icon={<History className="h-4 w-4" />}>
      {history.length === 0 ? (
        <EmptyState icon={<History className="h-6 w-6" />} title="Aucune saison terminée">
          Ton historique se remplira à la fin de chaque saison.
        </EmptyState>
      ) : (
        <div className="scrollbar-thin -mx-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500">
                <th className="px-4 py-2">Saison</th>
                <th className="py-2">Club</th>
                <th className="py-2 text-center">MJ</th>
                <th className="py-2 text-center">B</th>
                <th className="py-2 text-center">PD</th>
                <th className="py-2 pr-4 text-center sm:pr-0">Note</th>
                <th className="hidden py-2 text-center sm:table-cell">GEN</th>
                <th className="hidden py-2 text-center sm:table-cell">Clt</th>
                <th className="hidden py-2 pr-4 text-right sm:table-cell">Valeur</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => {
                const club = findClub(h.clubId);
                return (
                  <Fragment key={h.season}>
                    <tr className="border-t border-white/5">
                      <td className="whitespace-nowrap px-4 py-2 text-slate-400">{seasonLabel(h.season)}</td>
                      <td className="max-w-[7rem] truncate py-2 sm:max-w-none">
                        {club?.shortName ?? h.clubId}
                        {h.isLoan && <span className="ml-1 text-xs text-amber-300">(prêt)</span>}
                      </td>
                      <td className="py-2 text-center">{h.stats.appearances}</td>
                      <td className="py-2 text-center">{h.stats.goals}</td>
                      <td className="py-2 text-center">{h.stats.assists}</td>
                      <td className="py-2 pr-4 text-center font-semibold sm:pr-0">{h.stats.ratedMatches > 0 ? (h.stats.ratingSum / h.stats.ratedMatches).toFixed(2) : '—'}</td>
                      <td className="hidden py-2 text-center sm:table-cell">
                        {h.genStart} → {h.genEnd}
                      </td>
                      <td className="hidden py-2 text-center sm:table-cell">{h.leaguePosition ?? '—'}</td>
                      <td className="hidden py-2 pr-4 text-right sm:table-cell">{formatMoneyShort(h.marketValue)}</td>
                    </tr>
                    {h.awards.length > 0 && (
                      <tr>
                        <td colSpan={9} className="px-4 pb-2 text-xs text-amber-300">
                          🏅 {h.awards.join(' · ')}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function RecordsCard() {
  const { career } = useCareerView();
  const { player } = career;
  const retire = useGameStore((st) => st.retire);
  const [confirmRetire, setConfirmRetire] = useState(false);
  const totals = careerTotals(career);
  const score = legendScore(career);
  const canRetire = player.age >= 32 || player.injury?.severity === 'grave';
  return (
    <>
        <Card title="Records de carrière" icon={<Crown className="h-4 w-4" />}>
          <StatRow label="Matchs / buts / passes" value={`${totals.appearances} / ${totals.goals} / ${totals.assists}`} />
          <StatRow label="Homme du match" value={totals.manOfTheMatch} />
          <StatRow label="GEN maximale" value={totals.peakGen} />
          <StatRow label="Valeur maximale" value={formatMoneyShort(totals.peakValue)} />
          <StatRow label="Clubs" value={totals.clubs.length} />
          <StatRow label="Meilleur Ballon d'Or" value={totals.bestBallonDorRank === null ? '—' : totals.bestBallonDorRank === 1 ? 'Vainqueur' : `${totals.bestBallonDorRank}e`} />
          <StatRow label="Score de légende" value={`${score} — ${legendTitle(score, hasMajorHonour(career))}`} />
          <Button variant="danger" className="mt-3 w-full" icon={<LogOut className="h-4 w-4" />} disabled={!canRetire} onClick={() => setConfirmRetire(true)}>
            Prendre sa retraite
          </Button>
          {!canRetire && <p className="mt-2 text-xs text-slate-500">Activable dès 32 ans (forcée à 40 ans) ou en cas de blessure grave.</p>}
        </Card>
      <ConfirmDialog
        open={confirmRetire}
        title="Mettre un terme à ta carrière ?"
        confirmLabel="Prendre ma retraite"
        danger
        onConfirm={() => {
          setConfirmRetire(false);
          retire();
        }}
        onCancel={() => setConfirmRetire(false)}
      >
        Ta carrière sera définitivement terminée et le Bilan de Légende sera calculé. Tu pourras ensuite lancer la carrière de ton héritier.
      </ConfirmDialog>
    </>
  );
}

function BallonCard() {
  const { career } = useCareerView();
  const ballon = career.world.lastBallonDor ?? [];
  return (
        <Card title="Dernier Ballon d'Or" icon={<Medal className="h-4 w-4" />}>
          {ballon.length === 0 ? (
            <p className="text-sm text-slate-400">Le classement sera dévoilé à la fin de la saison.</p>
          ) : (
            <ol className="space-y-1 text-sm">
              {ballon.map((b, i) => (
                <li key={`${b.name}-${i}`} className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 ${b.isPlayer ? 'bg-emerald-500/15 font-semibold text-emerald-200' : ''}`}>
                  <span className="truncate">
                    <span className="tabular-nums text-slate-500">{i + 1}.</span> {findNation(b.nationality)?.flag} {b.name}
                  </span>
                  <span className="shrink-0 text-xs text-slate-400">{findClub(b.clubId)?.shortName}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
  );
}

function CivilCard() {
  const { career } = useCareerView();
  const { player } = career;
  const nation = findNation(player.nationality);
  return (
        <Card title="Fiche civile" icon={<UserRound className="h-4 w-4" />}>
          <StatRow label="Nationalité" value={nation ? `${nation.flag} ${nation.name}` : '—'} />
          <StatRow label="Sélection" value={player.nationalTeam ? findNation(player.nationalTeam)?.name : 'Choix en attente'} />
          <StatRow label="Parcours" value={ORIGIN_PROFILES[player.origin].name} />
          <StatRow label="Pied fort" value={player.preferredFoot === 'right' ? 'Droit' : player.preferredFoot === 'left' ? 'Gauche' : 'Ambidextre'} />
          <StatRow label="Génération" value={career.generation === 1 ? 'Première carrière' : `Héritier n°${career.generation - 1}`} />
        </Card>
  );
}

function DynastyCard() {
  const { career } = useCareerView();
  if (career.legacy.length === 0) return null;
  return (
        <Card title="Dynastie familiale" icon={<Crown className="h-4 w-4" />}>
          <ul className="space-y-1 text-sm">
            {career.legacy.map((l) => (
              <li key={`${l.generation}-${l.name}`} className="flex justify-between gap-2">
                <span>
                  G{l.generation} · {l.name} ({l.position}, {l.seasons} saisons)
                </span>
                <span className="text-slate-400">
                  {l.title} · {l.legendScore} pts
                </span>
              </li>
            ))}
          </ul>
        </Card>
  );
}

/** Analyse : courbes et comparaisons (Data Room) puis environnement tactique (coach, duo, mentor). */
function AnalysisPage() {
  return (
    <div className="space-y-5">
      <DataSection />
      <TacticsSection />
    </div>
  );
}

/** Écran Profil : identité, attributs, saison, progression, palmarès, légende, carrière, rival et analyse (pages à faire glisser). */
export function ProfileTab() {
  const desktop = useIsDesktop();
  const { career } = useCareerView();
  const dynasty = career.legacy.length > 0;
  if (desktop) {
    return (
      <Deck
        id="profile-pc"
        pages={[
          {
            id: 'profile',
            label: 'Profil',
            icon: <UserRound className="h-4 w-4" />,
            content: (
              <div className="grid grid-cols-12 items-start gap-5">
                <div className="col-span-4 space-y-5">
                  <IdentityCard />
                  <TraitsCard />
                </div>
                <div className="col-span-8 space-y-5">
                  <div className="grid grid-cols-3 gap-5">
                    {CATEGORIES.map((c) => (
                      <AttributeBlock key={c} cat={c} />
                    ))}
                  </div>
                  <SeasonStatsCard />
                </div>
              </div>
            ),
          },
          {
            id: 'dev',
            label: 'Progression',
            content: (
              <div className="grid grid-cols-2 items-start gap-5">
                <RadarCard />
                <DevelopmentCard />
              </div>
            ),
          },
          {
            id: 'trophies',
            label: 'Palmarès',
            icon: <Trophy className="h-4 w-4" />,
            content: (
              <div className="grid grid-cols-12 items-start gap-5">
                <div className="col-span-8">
                  <TrophyCabinet />
                </div>
                <div className="col-span-4 space-y-5">
                  <BallonCard />
                </div>
              </div>
            ),
          },
          {
            id: 'legend',
            label: 'Légende',
            icon: <Crown className="h-4 w-4" />,
            content: (
              <div className="grid grid-cols-12 items-start gap-5">
                <div className="col-span-4">
                  <RecordsCard />
                </div>
                <div className="col-span-8">
                  <HallOfFame />
                </div>
              </div>
            ),
          },
          {
            id: 'career',
            label: 'Carrière',
            content: (
              <div className="grid grid-cols-12 items-start gap-5">
                <div className="col-span-8">
                  <HistoryTable />
                </div>
                <div className="col-span-4 space-y-5">
                  <CivilCard />
                  {dynasty && <DynastyCard />}
                </div>
              </div>
            ),
          },
          { id: 'ceremonies', label: 'Cérémonies', content: <CeremonyArchive /> },
          { id: 'rival', label: 'Rival', icon: <Swords className="h-4 w-4" />, content: <RivalSection /> },
          { id: 'analysis', label: 'Analyse', content: <AnalysisPage /> },
        ]}
      />
    );
  }
  return (
    <Deck
      id="profile"
      pages={[
        {
          id: 'identity',
          label: 'Identité',
          content: (
            <div className="space-y-3">
              <IdentityCard />
              <TraitsCard />
            </div>
          ),
        },
        {
          id: 'attributes',
          label: 'Attributs',
          content: (
            <div className="space-y-3">
              {CATEGORIES.map((c) => (
                <AttributeBlock key={c} cat={c} />
              ))}
            </div>
          ),
        },
        { id: 'stats', label: 'Saison', content: <SeasonStatsCard /> },
        {
          id: 'dev',
          label: 'Progression',
          content: (
            <div className="space-y-3">
              <RadarCard />
              <DevelopmentCard />
            </div>
          ),
        },
        {
          id: 'trophies',
          label: 'Palmarès',
          content: (
            <div className="space-y-3">
              <TrophyCabinet />
              <BallonCard />
            </div>
          ),
        },
        {
          id: 'legend',
          label: 'Légende',
          content: (
            <div className="space-y-3">
              <RecordsCard />
              <HallOfFame />
            </div>
          ),
        },
        {
          id: 'career',
          label: 'Carrière',
          content: (
            <div className="space-y-3">
              <HistoryTable />
              <CivilCard />
              {dynasty && <DynastyCard />}
            </div>
          ),
        },
        { id: 'ceremonies', label: 'Cérémonies', content: <CeremonyArchive /> },
        { id: 'rival', label: 'Rival', content: <RivalSection /> },
        { id: 'analysis', label: 'Analyse', content: <AnalysisPage /> },
      ]}
    />
  );
}
