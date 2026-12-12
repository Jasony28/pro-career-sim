import { Award, Briefcase, ClipboardList, Crown, Home, Sparkles, Trophy } from 'lucide-react';
import type { AfterCareerMode } from '../../store/types';
import { getDiploma } from '../../data/afterCareer';
import { beginAfterCareer, cheapestClubPrice } from '../../engine/afterCareer';
import { useGameStore } from '../../store/gameStore';
import { findClub } from '../../data/clubs';
import { findNation } from '../../data/nations';
import { careerTotals, heritageBonus, legendScore, legendTitle, hasMajorHonour } from '../../engine/awards';
import { formatMoneyShort } from '../../engine/finance';
import { netWorth } from '../../engine/wealth';
import { seasonLabel } from '../../engine/time';
import { Button } from '../ui/Button';

/** Écran « Bilan de Légende » affiché quand le joueur a pris sa retraite. */
export function LegendScreen() {
  const career = useGameStore((s) => s.career);
  const startHeritage = useGameStore((s) => s.startHeritage);
  const quitToMenu = useGameStore((s) => s.quitToMenu);
  const act = useGameStore((s) => s.afterCareerAct);
  if (!career) return null;
  const cheapest = cheapestClubPrice();
  const modes: Array<{ id: AfterCareerMode; title: string; icon: typeof Crown; text: string; disabled: string | null }> = [
    {
      id: 'coach',
      title: 'Entraîneur',
      icon: ClipboardList,
      text: `Des U19 jusqu'à la Ligue des Champions : compositions, tactiques, causeries et mercato. Diplôme : ${getDiploma(career.diplomas.level).name}.`,
      disabled: null,
    },
    {
      id: 'owner',
      title: 'Président',
      icon: Crown,
      text: 'Rachète un club, agrandis le stade, embauche l\'entraîneur et gère le budget.',
      disabled: career.finances.balance < cheapest ? `Patrimoine insuffisant (club le moins cher : ${formatMoneyShort(cheapest)})` : null,
    },
    {
      id: 'agent',
      title: 'Agent de joueurs',
      icon: Briefcase,
      text: 'Déniche des pépites de 16 ans, négocie leurs transferts et touche tes commissions.',
      disabled: null,
    },
  ];
  const totals = careerTotals(career);
  const score = legendScore(career);
  const title = legendTitle(score, hasMajorHonour(career));
  const bonus = heritageBonus(score);
  const nation = findNation(career.player.nationalTeam ?? career.player.nationality);
  const byKind = (k: string) => career.trophies.filter((t) => t.kind === k);
  const best = [...career.history].sort((a, b) => b.stats.goals + b.stats.assists - (a.stats.goals + a.stats.assists))[0];

  return (
    <div className="pt-safe pb-safe min-h-screen bg-gradient-to-b from-amber-950/40 via-slate-950 to-slate-950">
      <div className="mx-auto max-w-3xl px-4 py-8">
        <p className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-amber-300">
          <Sparkles className="h-4 w-4" /> Bilan de Légende
        </p>
        <h1 className="mt-3 text-center text-3xl font-black sm:text-4xl">
          {career.player.firstName} {career.player.lastName}
        </h1>
        <p className="mt-1 text-center text-slate-400">
          {nation?.flag} {career.player.position} · retraite à {career.player.age} ans · {totals.seasons} saisons
        </p>

        <div className="mx-auto mt-6 max-w-sm rounded-3xl border-2 border-amber-400/60 bg-amber-400/10 p-6 text-center shadow-2xl shadow-amber-500/10">
          <Crown className="mx-auto h-10 w-10 text-amber-300" />
          <p className="mt-2 text-2xl font-black text-amber-200">{title}</p>
          <p className="mt-1 text-5xl font-black tabular-nums">{score}</p>
          <p className="text-xs uppercase tracking-wider text-slate-400">points de légende</p>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ['Matchs', totals.appearances],
            ['Buts', totals.goals],
            ['Passes D', totals.assists],
            ['GEN max', totals.peakGen],
            ['Sélections', career.national.caps],
            ['Buts en sélection', career.national.goals],
            ['Ballons d\'Or', totals.ballonsDor],
            ['Valeur max', formatMoneyShort(totals.peakValue)],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-xl bg-slate-900/90 p-3 text-center">
              <p className="text-[10px] uppercase text-slate-500">{label}</p>
              <p className="text-xl font-bold tabular-nums">{value}</p>
            </div>
          ))}
        </div>

        <section className="mt-6 rounded-2xl bg-slate-900/90 p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase text-slate-300">
            <Trophy className="h-4 w-4" /> Palmarès ({career.trophies.length})
          </h2>
          {career.trophies.length === 0 ? (
            <p className="mt-2 text-sm text-slate-400">Aucun trophée, mais une carrière de footballeur professionnel, c'est déjà un rêve accompli.</p>
          ) : (
            <div className="mt-3 space-y-2 text-sm">
              {(
                [
                  ['individual', 'Distinctions individuelles'],
                  ['national', 'Sélection'],
                  ['europe', 'Europe'],
                  ['league', 'Championnats'],
                  ['cup', 'Coupes'],
                ] as const
              ).map(([k, label]) =>
                byKind(k).length > 0 ? (
                  <p key={k}>
                    <span className="text-slate-400">{label} : </span>
                    {byKind(k).map((t) => `${t.name} (${seasonLabel(t.season)})`).join(' · ')}
                  </p>
                ) : null,
              )}
            </div>
          )}
        </section>

        <section className="mt-4 rounded-2xl bg-slate-900/90 p-4 text-sm">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase text-slate-300">
            <Award className="h-4 w-4" /> Parcours
          </h2>
          <p className="mt-2">Clubs : {totals.clubs.map((id) => findClub(id)?.shortName ?? id).join(' → ')}</p>
          {best && (
            <p className="mt-1">
              Meilleure saison : {seasonLabel(best.season)} avec {findClub(best.clubId)?.shortName} — {best.stats.goals} buts, {best.stats.assists} passes.
            </p>
          )}
          {totals.bestBallonDorRank !== null && <p className="mt-1">Meilleur classement au Ballon d'Or : {totals.bestBallonDorRank === 1 ? 'vainqueur' : `${totals.bestBallonDorRank}e`}.</p>}
          <p className="mt-1">Patrimoine final : {formatMoneyShort(netWorth(career))}.</p>
          {career.tributes.map((t, i) => (
            <p key={i} className="mt-1 text-amber-200">
              {t.kind === 'retired_number' ? '👕' : t.kind === 'stand' ? '🏟️' : '🗿'} {t.label}
            </p>
          ))}
          {career.records.broken.length > 0 && <p className="mt-1">Records battus : {career.records.broken.map((r) => r.label).join(' · ')}.</p>}
          {career.privateLife.children.length > 0 && <p className="mt-1">Enfants : {career.privateLife.children.map((c) => c.firstName).join(', ')} — l'aîné·e peut reprendre le flambeau.</p>}
        </section>

        {career.legacy.length > 1 && (
          <section className="mt-4 rounded-2xl bg-slate-900/90 p-4 text-sm">
            <h2 className="text-sm font-semibold uppercase text-slate-300">La dynastie</h2>
            <ul className="mt-2 space-y-1">
              {career.legacy.map((l) => (
                <li key={`${l.generation}-${l.name}`} className="flex justify-between gap-2">
                  <span>
                    G{l.generation} · {l.name} ({l.position})
                  </span>
                  <span className="text-slate-400">
                    {l.title} · {l.legendScore} pts
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-6 rounded-2xl border border-indigo-500/40 bg-indigo-500/10 p-4 text-sm">
          <p className="font-semibold text-indigo-200">Après-carrière jouable</p>
          <p className="mt-1 text-slate-300">Le football ne s'arrête pas avec les crampons : choisis ta reconversion.</p>
          {career.afterCareer && career.afterCareer.history.length > 0 && (
            <p className="mt-1 text-xs text-slate-400">
              Déjà {career.afterCareer.history.length} saison(s) de reconversion · {career.afterCareer.trophies.length} trophée(s).
            </p>
          )}
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {modes.map((m) => (
              <button
                key={m.id}
                type="button"
                disabled={!!m.disabled}
                onClick={() => act((c, rng) => beginAfterCareer(c, m.id, rng))}
                className="flex flex-col items-start gap-1 rounded-xl border border-white/10 bg-slate-950/60 p-3 text-left transition-colors hover:border-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <m.icon className="h-5 w-5 text-indigo-300" />
                <span className="font-semibold">{m.title}</span>
                <span className="text-xs text-slate-400">{m.disabled ?? m.text}</span>
              </button>
            ))}
          </div>
        </section>

        <div className="mt-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm">
          <p className="font-semibold text-emerald-200">Mode Héritage</p>
          <p className="mt-1 text-slate-300">
            Lance la carrière de ton enfant : même nom, potentiel +{bonus.potential}, réputation +{bonus.reputation}, et {Math.round(bonus.savingsShare * 100)} % de ton patrimoine en héritage. La sauvegarde actuelle sera remplacée par la nouvelle génération.
          </p>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <Button onClick={startHeritage} icon={<Sparkles className="h-4 w-4" />}>
            Lancer l'héritier
          </Button>
          <Button variant="secondary" onClick={quitToMenu} icon={<Home className="h-4 w-4" />}>
            Menu principal
          </Button>
        </div>
      </div>
    </div>
  );
}
