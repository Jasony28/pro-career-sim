import { useGameStore } from '../../store/gameStore';
import { CeremonyModal } from './CeremonyModal';

/** Affiche la cérémonie de fin de saison dès que le bilan de semaine est fermé. */
export function PendingCeremony() {
  const pending = useGameStore((s) => s.career?.pendingCeremony ?? null);
  const ceremonies = useGameStore((s) => s.career?.ceremonies);
  const busy = useGameStore((s) => s.reports.length > 0 || s.liveMatch !== null || (s.career?.pendingEvents.length ?? 0) > 0);
  const close = useGameStore((s) => s.closeCeremony);
  if (pending === null || busy) return null;
  const ceremony = ceremonies?.find((c) => c.season === pending);
  if (!ceremony) return null;
  return <CeremonyModal ceremony={ceremony} onClose={close} />;
}
