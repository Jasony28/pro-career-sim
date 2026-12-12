import { Fragment, useState } from 'react';
import { Award, BarChart3, Crown, History, LogOut, Medal, UserRound } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { careerTotals, legendScore, legendTitle, hasMajorHonour } from '../../engine/awards';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Button } from '../ui/Button';
import { useCareerView } from '../../hooks/useCareerView';
import { findClub } from '../../data/clubs';
import { findNation } from '../../data/nations';
import { getPositionInfo, ORIGIN_PROFILES } from '../../engine/progression';
import { formatMoneyShort } from '../../engine/finance';
import { seasonLabel } from '../../engine/time';
import { Card, EmptyState, StatRow } from '../ui/Card';
import { SavePanel } from './SavePanel';

export function CareerTab() {
  const { career } = useCareerView();
  const { player, seasonStats: s, history, trophies } = career;
  const nation = findNation(player.nationality);
  const second = findNation(player.secondNationality);
  const avgRating = s.ratedMatches > 0 ? (s.ratingSum / s.ratedMatches).toFixed(2) : '—';
  const retire = useGameStore((st) => st.retire);
  const [confirmRetire, setConfirmRetire] = useState(false);
  const totals = careerTotals(career);
  const score = legendScore(career);
  const ballon = career.world.lastBallonDor ?? [];
  const KIND_ORDER = ['individual', 'national', 'europe', 'league', 'cup'] as const;
  const KIND_LABEL: Record<string, string> = { individual: 'Distinctions', national: 'Sélection', europe: 'Europe', league: 'Championnats', cup: 'Coupes' };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Fiche du joueur" icon={<UserRound className="h-4 w-4" />}>
          <StatRow label="Nom" value={`${player.firstName} ${player.lastName}`} />
          <StatRow label="Âge" value={`${player.age} ans`} />
          <StatRow label="Nationalité" value={nation ? `${nation.flag} ${nation.name}` : '—'} />
          <StatRow label="Double nationalité" value={second ? `${second.flag} ${second.name}` : 'Non'} />
          <StatRow label="Sélection choisie" value={player.nationalTeam ? findNation(player.nationalTeam)?.name : 'Choix en attente'} />
          <StatRow label="Parcours" value={ORIGIN_PROFILES[player.origin].name} />
          <StatRow label="Poste principal" value={`${player.position} — ${getPositionInfo(player.position).label}`} />
          <StatRow label="Postes secondaires" value={player.secondaryPositions.length > 0 ? player.secondaryPositions.join(', ') : 'Aucun'} />
          <StatRow label="Génération" value={career.generation === 1 ? 'Première carrière' : `Héritier n°${career.generation - 1}`} />
        </Card>

        <Card title={`Saison ${seasonLabel(career.clock.year)}`} icon={<BarChart3 className="h-4 w-4" />}>
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              ['Matchs', s.appearances],
              ['Buts', s.goals],
              ['Passes D', s.assists],
              ['Titularisations', s.starts],
              ['Minutes', s.minutes],
              ['Note moy.', avgRating],
              ['Clean sheets', s.cleanSheets],
              ['Cartons J/R', `${s.yellowCards}/${s.redCards}`],
              ['Homme du match', s.manOfTheMatch],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-xl bg-slate-900/60 p-2">
                <p className="text-[10px] uppercase text-slate-500">{label}</p>
                <p className="text-lg font-bold tabular-nums">{value}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card title="Historique saison par saison" icon={<History className="h-4 w-4" />}>
        {history.length === 0 ? (
          <EmptyState icon={<History className="h-6 w-6" />} title="Aucune saison terminée">
            Ton historique se remplira à la fin de chaque saison.
          </EmptyState>
        ) : (
          <div className="scrollbar-thin -mx-4 overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase text-slate-500">
                  <th className="px-4 py-2">Saison</th>
                  <th className="py-2">Club</th>
                  <th className="py-2 text-center">MJ</th>
                  <th className="py-2 text-center">Buts</th>
                  <th className="py-2 text-center">PD</th>
                  <th className="py-2 text-center">Note</th>
                  <th className="py-2 text-center">GEN</th>
                  <th className="py-2 text-center">Clt</th>
                  <th className="py-2 pr-4 text-right">Valeur</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <Fragment key={h.season}>
                    <tr className="border-t border-slate-700/40">
                      <td className="px-4 py-2">{seasonLabel(h.season)}</td>
                      <td className="py-2">
                        {findClub(h.clubId)?.name ?? h.clubId}
                        {h.isLoan && <span className="ml-1 text-xs text-amber-300">(prêt)</span>}
                      </td>
                      <td className="py-2 text-center">{h.stats.appearances}</td>
                      <td className="py-2 text-center">{h.stats.goals}</td>
                      <td className="py-2 text-center">{h.stats.assists}</td>
                      <td className="py-2 text-center">{h.stats.ratedMatches > 0 ? (h.stats.ratingSum / h.stats.ratedMatches).toFixed(2) : '—'}</td>
                      <td className="py-2 text-center">
                        {h.genStart} → {h.genEnd}
                      </td>
                      <td className="py-2 text-center">{h.leaguePosition ?? '—'}</td>
                      <td className="py-2 pr-4 text-right">{formatMoneyShort(h.marketValue)}</td>
                    </tr>
                    {h.awards.length > 0 && (
                      <tr>
                        <td colSpan={9} className="px-4 pb-2 text-xs text-amber-300">
                          🏅 {h.awards.join(' · ')}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Armoire à trophées" icon={<Award className="h-4 w-4" />}>
        {trophies.length === 0 ? (
          <EmptyState icon={<Award className="h-6 w-6" />} title="L'armoire est encore vide">
            Titres, coupes et distinctions individuelles apparaîtront ici.
          </EmptyState>
        ) : (
          <div className="space-y-4">
            {KIND_ORDER.filter((k) => trophies.some((t) => t.kind === k)).map((k) => (
              <div key={k}>
                <p className="mb-2 text-xs font-semibold uppercase text-slate-400">{KIND_LABEL[k]}</p>
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {trophies
                    .filter((t) => t.kind === k)
                    .map((t) => (
                      <li key={t.id} className={`rounded-xl border p-3 text-center ${t.name === "Ballon d'Or" ? 'border-yellow-300/70 bg-yellow-300/15' : 'border-amber-400/30 bg-amber-400/10'}`}>
                        {t.kind === 'individual' ? <Medal className="mx-auto h-6 w-6 text-yellow-300" /> : <Award className="mx-auto h-6 w-6 text-amber-300" />}
                        <p className="mt-1 text-sm font-semibold">{t.name}</p>
                        <p className="text-xs text-slate-400">
                          {seasonLabel(t.season)}
                          {t.clubId && findClub(t.clubId) ? ` · ${findClub(t.clubId)!.shortName}` : ''}
                        </p>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Records de carrière" icon={<Crown className="h-4 w-4" />}>
          <StatRow label="Matchs / buts / passes" value={`${totals.appearances} / ${totals.goals} / ${totals.assists}`} />
          <StatRow label="Homme du match" value={totals.manOfTheMatch} />
          <StatRow label="GEN maximale" value={totals.peakGen} />
          <StatRow label="Valeur maximale" value={formatMoneyShort(totals.peakValue)} />
          <StatRow label="Clubs" value={totals.clubs.length} />
          <StatRow label="Meilleur Ballon d'Or" value={totals.bestBallonDorRank === null ? '—' : totals.bestBallonDorRank === 1 ? 'Vainqueur' : `${totals.bestBallonDorRank}e`} />
          <StatRow label="Score de légende actuel" value={`${score} — ${legendTitle(score, hasMajorHonour(career))}`} />
          {player.age >= 32 && (
            <Button variant="danger" className="mt-3 w-full" icon={<LogOut className="h-4 w-4" />} onClick={() => setConfirmRetire(true)}>
              Prendre ma retraite
            </Button>
          )}
          {player.age < 32 && <p className="mt-2 text-xs text-slate-500">La retraite peut être prise dès 32 ans (forcée à 40 ans).</p>}
        </Card>

        <Card title="Dernier Ballon d'Or" icon={<Medal className="h-4 w-4" />}>
          {ballon.length === 0 ? (
            <p className="text-sm text-slate-400">Le classement sera dévoilé à la fin de la saison.</p>
          ) : (
            <ol className="space-y-1 text-sm">
              {ballon.map((b, i) => (
                <li key={`${b.name}-${i}`} className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 ${b.isPlayer ? 'bg-emerald-500/15 font-semibold text-emerald-200' : ''}`}>
                  <span className="truncate">
                    {i + 1}. {findNation(b.nationality)?.flag} {b.name}
                  </span>
                  <span className="shrink-0 text-xs text-slate-400">{findClub(b.clubId)?.shortName}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      {career.legacy.length > 0 && (
        <Card title="Dynastie familiale" icon={<Crown className="h-4 w-4" />}>
          <ul className="space-y-1 text-sm">
            {career.legacy.map((l) => (
              <li key={`${l.generation}-${l.name}`} className="flex justify-between gap-2">
                <span>G{l.generation} · {l.name} ({l.position}, {l.seasons} saisons)</span>
                <span className="text-slate-400">{l.title} · {l.legendScore} pts</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <SavePanel />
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
    </div>
  );
}
