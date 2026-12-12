import { Star } from 'lucide-react';
import { useCareerView } from '../../hooks/useCareerView';
import { findClub } from '../../data/clubs';
import { Card } from '../ui/Card';
import { FixturesList } from './FixturesList';

/** Campagne européenne du club et qualifiés de son championnat. */
export function EuropePanel() {
  const { career, club } = useCareerView();
  const { europe } = career.world;
  const inUcl = europe.ucl.includes(club.id);
  const inUel = europe.uel.includes(club.id);
  const euroFixtures = career.season.fixtures.filter((f) => f.kind === 'europe');
  if (!inUcl && !inUel && euroFixtures.length === 0) return null;
  return (
    <Card title={inUcl ? 'Ligue des Champions' : 'Ligue Europa'} icon={<Star className="h-4 w-4 text-amber-300" />}>
      <p className="mb-2 text-sm text-slate-300">
        {club.name} dispute la {inUcl ? 'Ligue des Champions' : 'Ligue Europa'} cette saison.
      </p>
      {euroFixtures.length > 0 ? (
        <FixturesList fixtures={euroFixtures} currentWeek={career.clock.week} clubId={club.id} />
      ) : (
        <p className="text-xs text-slate-500">
          Autres qualifiés : {(inUcl ? europe.ucl : europe.uel).filter((id) => id !== club.id).slice(0, 6).map((id) => findClub(id)?.shortName).join(', ')}…
        </p>
      )}
    </Card>
  );
}
