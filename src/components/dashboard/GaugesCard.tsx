import { HeartPulse, Users } from 'lucide-react';
import { useCareerView } from '../../hooks/useCareerView';
import { reputationTier } from '../../engine/progression';
import { Card } from '../ui/Card';
import { GaugeBar } from '../ui/Gauge';

export function VitalGaugesCard() {
  const { career } = useCareerView();
  const { gauges, injury } = career.player;
  return (
    <Card title="Jauges vitales" icon={<HeartPulse className="h-4 w-4" />}>
      <div className="space-y-3">
        <GaugeBar label="Énergie" value={gauges.energy} hint={gauges.energy < 35 ? '· risque de blessure' : undefined} />
        <GaugeBar label="Forme / Rythme" value={gauges.form} />
        <GaugeBar label="Moral" value={gauges.morale} />
        <GaugeBar label="Réputation" value={gauges.reputation} hint={`· ${reputationTier(gauges.reputation).label}`} />
      </div>
      {injury ? (
        <p className="mt-3 rounded-lg bg-red-500/15 p-2 text-xs text-red-300">
          Blessé : {injury.name} ({injury.severity}) — encore {injury.weeksRemaining} semaine(s).
        </p>
      ) : (
        <p className="mt-3 text-xs text-emerald-400">Aucune blessure. Apte à jouer.</p>
      )}
    </Card>
  );
}

export function RelationsCard() {
  const { career } = useCareerView();
  const { relations } = career.player;
  return (
    <Card title="Relations" icon={<Users className="h-4 w-4" />}>
      <div className="space-y-3">
        <GaugeBar label="Coach (temps de jeu)" value={relations.coach} />
        <GaugeBar label="Vestiaire (passes reçues, capitanat)" value={relations.dressingRoom} />
        <GaugeBar label="Fans (marketing, pression)" value={relations.fans} />
        <GaugeBar label="Médias (Ballon d'Or, sponsors)" value={relations.media} />
      </div>
    </Card>
  );
}
