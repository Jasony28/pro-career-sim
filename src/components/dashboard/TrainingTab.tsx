import { Dumbbell, Sparkles, TrendingUp } from 'lucide-react';
import type { AttributeCategory } from '../../store/types';
import { useCareerView } from '../../hooks/useCareerView';
import { MAX_ACTIVE_TRAITS, TRAITS } from '../../data/traits';
import {
  attributeLabel,
  attributesByCategory,
  attributeWeight,
  CATEGORY_LABELS,
  getPositionInfo,
  keyAttributes,
  potentialEstimate,
  trainingAgeMultiplier,
} from '../../engine/progression';
import { AttributeBar } from '../ui/AttributeBar';
import { GaugeBar } from '../ui/Gauge';
import { energyRiskFactor, injuryRiskMultiplier } from '../../engine/weekEngine';
import { facilitiesMultiplier, learnablePositions, roomFactor, staffProgressionMultiplier } from '../../engine/training';
import { Activity, MapPin } from 'lucide-react';
import { Badge, Card } from '../ui/Card';

const CATEGORIES: AttributeCategory[] = ['technique', 'physique', 'mental'];

export function TrainingTab() {
  const { career, gen } = useCareerView();
  const { player } = career;
  const [potMin, potMax] = potentialEstimate(player.potential, player.age);
  const keys = keyAttributes(player.position, 4);
  const pos = getPositionInfo(player.position);

  return (
    <div className="space-y-4">
      <Card title="Profil athlétique" icon={<Dumbbell className="h-4 w-4" />}>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-slate-900/60 p-3">
            <p className="text-[10px] uppercase text-slate-500">GEN actuel</p>
            <p className="text-2xl font-black text-emerald-300">{gen}</p>
          </div>
          <div className="rounded-xl bg-slate-900/60 p-3">
            <p className="text-[10px] uppercase text-slate-500">Potentiel estimé</p>
            <p className="text-2xl font-black text-amber-300">{potMin === potMax ? potMin : `${potMin}–${potMax}`}</p>
          </div>
          <div className="rounded-xl bg-slate-900/60 p-3">
            <p className="text-[10px] uppercase text-slate-500">Marge</p>
            <p className="text-2xl font-black">+{Math.max(0, player.potential - gen)}</p>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-400">
          Poste : <strong className="text-slate-200">{pos.label}</strong>. Attributs clés :{' '}
          {keys.map((k) => attributeLabel(k, player.position)).join(', ')}. Le potentiel évolue avec le temps de jeu, les installations du club, tes notes et
          ton hygiène de vie.
        </p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Saison en cours" icon={<Activity className="h-4 w-4" />}>
          <p className="text-sm">
            GEN : <strong>{career.seasonGenStart}</strong> → <strong className="text-emerald-300">{gen}</strong>
            <span className="ml-1 text-xs text-slate-400">({gen - career.seasonGenStart >= 0 ? '+' : ''}{gen - career.seasonGenStart} cette saison)</span>
          </p>
          <div className="mt-3 space-y-3">
            <GaugeBar label="Énergie" value={player.gauges.energy} hint={`· risque blessure ×${(energyRiskFactor(player.gauges.energy) * injuryRiskMultiplier(career)).toFixed(2)}`} />
            <GaugeBar label="Forme / Rythme" value={player.gauges.form} />
          </div>
          <p className="mt-3 text-xs text-slate-400">
            Efficacité de l'entraînement : installations ×{facilitiesMultiplier(career).toFixed(2)} · staff ×{staffProgressionMultiplier(career).toFixed(2)} · marge de
            potentiel ×{roomFactor(gen, player.potential).toFixed(2)}
          </p>
        </Card>
        <Card title="Postes secondaires" icon={<MapPin className="h-4 w-4" />}>
          {player.secondaryPositions.length > 0 ? (
            <p className="mb-2 text-sm">Maîtrisés : <strong className="text-emerald-300">{player.secondaryPositions.join(', ')}</strong></p>
          ) : (
            <p className="mb-2 text-sm text-slate-400">Aucun poste secondaire maîtrisé.</p>
          )}
          <div className="space-y-2">
            {learnablePositions(player.position, player.secondaryPositions)
              .filter((p) => (player.secondaryProgress[p] ?? 0) > 0 || p === career.secondaryTarget)
              .map((p) => (
                <GaugeBar key={p} label={`${p} · ${getPositionInfo(p).label}${p === career.secondaryTarget ? ' (en cours)' : ''}`} value={player.secondaryProgress[p] ?? 0} />
              ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">Planifie « Apprendre un poste secondaire » dans tes Points d'Action pour progresser.</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {CATEGORIES.map((cat) => (
          <Card key={cat} title={CATEGORY_LABELS[cat]}>
            <div className="space-y-2.5">
              {attributesByCategory(cat).map((key) => (
                <AttributeBar
                  key={key}
                  label={attributeLabel(key, player.position)}
                  value={player.attributes[key]}
                  important={attributeWeight(player.position, key) >= 0.1}
                />
              ))}
            </div>
            <p className="mt-3 flex items-center gap-1 text-xs text-slate-500">
              <TrendingUp className="h-3 w-3" /> Multiplicateur d'âge : ×{trainingAgeMultiplier(player.age, cat).toFixed(2)}
            </p>
          </Card>
        ))}
      </div>

      <Card title={`Traits / PlayStyles (${player.traits.length}/${MAX_ACTIVE_TRAITS})`} icon={<Sparkles className="h-4 w-4" />}>
        <ul className="grid gap-2 sm:grid-cols-2">
          {TRAITS.map((t) => {
            const active = player.traits.includes(t.id);
            return (
              <li
                key={t.id}
                className={`rounded-xl border p-3 ${
                  active
                    ? t.kind === 'positive'
                      ? 'border-emerald-500/50 bg-emerald-500/10'
                      : 'border-red-500/50 bg-red-500/10'
                    : 'border-slate-700/60 bg-slate-900/40 opacity-70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{t.name}</p>
                  {active ? (
                    <Badge className={t.kind === 'positive' ? 'bg-emerald-500 text-slate-950' : 'bg-red-500 text-white'}>Actif</Badge>
                  ) : (
                    <Badge className={t.kind === 'positive' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}>
                      {t.kind === 'positive' ? 'Positif' : 'Négatif'}
                    </Badge>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-400">{t.description}</p>
                {!active && <p className="mt-1 text-[11px] text-slate-500">Condition : {t.unlockText}</p>}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
