import type { Fixture } from '../../store/types';
import { findClub } from '../../data/clubs';
import { findNation } from '../../data/nations';
import { ClubCrest } from './ClubCrest';

/** Écusson d'un club ou drapeau d'une nation selon le type de match. */
export function OpponentMark({ fixture, size = 24 }: { fixture: Pick<Fixture, 'kind' | 'opponentId'>; size?: number }) {
  if (fixture.kind === 'national') {
    const n = findNation(fixture.opponentId);
    return (
      <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-slate-700" style={{ width: size, height: size, fontSize: size * 0.55 }} aria-label={n?.name}>
        {n?.flag ?? '🏳️'}
      </span>
    );
  }
  const club = findClub(fixture.opponentId);
  return club ? <ClubCrest club={club} size={size} /> : null;
}
