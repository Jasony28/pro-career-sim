import { Flag } from 'lucide-react';
import { useCareerView } from '../../hooks/useCareerView';
import { findNation } from '../../data/nations';
import { nationalThreshold, selectionScore, tournamentName } from '../../engine/national';
import { Card, StatRow } from '../ui/Card';

/** Carrière internationale : sélections, buts, tournois, niveau requis. */
export function NationalPanel() {
  const { career } = useCareerView();
  const { player, national } = career;
  const code = player.nationalTeam ?? player.nationality;
  const nation = findNation(code);
  if (!nation) return null;
  const second = player.secondNationality ? findNation(player.secondNationality) : undefined;
  const score = selectionScore(career);
  const threshold = nationalThreshold(code);
  const next = tournamentName(career.clock.year, code);
  return (
    <Card title="Équipe nationale" icon={<Flag className="h-4 w-4" />}>
      <p className="text-lg font-bold">
        {nation.flag} {nation.name}
        {!player.nationalTeam && second && <span className="ml-2 text-sm font-normal text-slate-400">ou {second.flag} {second.name} (choix non tranché)</span>}
      </p>
      <div className="mt-2">
        <StatRow label="Sélections (A)" value={national.caps} />
        <StatRow label="Buts / passes décisives" value={`${national.goals} / ${national.assists}`} />
        <StatRow label="Sélections Espoirs" value={national.youthCaps} />
        <StatRow label="Ton niveau de sélection" value={`${Math.round(score)} / ${threshold} requis`} hint={score >= threshold ? '(dans la liste)' : '(hors liste)'} />
        <StatRow label="Tournoi de l'été" value={next ?? 'Aucun cette saison'} />
        {national.tournaments.length > 0 && <StatRow label="Tournois disputés" value={national.tournaments.join(', ')} />}
      </div>
      <p className="mt-2 text-xs text-slate-500">Les convocations tombent avant chaque trêve (S10, S14, S32, S36). Une ligue exotique ou peu exposée réduit tes chances.</p>
    </Card>
  );
}
