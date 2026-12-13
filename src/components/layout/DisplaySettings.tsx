import { isNative } from '../../native/native';
import { Accessibility } from 'lucide-react';
import type { TextScale } from './uiStore';
import { useUiStore } from './uiStore';

const SCALES: Array<{ id: TextScale; label: string; sample: string }> = [
  { id: 'normal', label: 'Normal', sample: 'text-sm' },
  { id: 'large', label: 'Grand', sample: 'text-base' },
  { id: 'xlarge', label: 'Très grand', sample: 'text-lg' },
];

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-6 w-11 shrink-0 cursor-pointer accent-emerald-500" />
    </label>
  );
}

/** Réglages d'affichage et d'accessibilité (propres à l'appareil). */
export function DisplaySettings() {
  const prefs = useUiStore((s) => s.prefs);
  const setPrefs = useUiStore((s) => s.setPrefs);
  return (
    <section className="rounded-2xl border border-white/10 bg-slate-900/90 p-4">
      <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
        <Accessibility className="h-4 w-4" /> Affichage & accessibilité
      </h3>
      <p className="mt-3 text-sm font-semibold">Taille du texte</p>
      <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Taille du texte">
        {SCALES.map((s) => (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={prefs.textScale === s.id}
            onClick={() => setPrefs({ textScale: s.id })}
            className={`min-h-11 rounded-xl border px-2 font-semibold ${s.sample} ${prefs.textScale === s.id ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200' : 'border-white/10 bg-slate-950/60 text-slate-300 hover:text-white'}`}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div className="mt-3 divide-y divide-white/5">
        <Toggle label="Contraste élevé" hint="Textes secondaires plus clairs, bordures plus visibles." checked={prefs.highContrast} onChange={(v) => setPrefs({ highContrast: v })} />
        <Toggle label="Réduire les animations" hint="Coupe les transitions et les effets de mouvement." checked={prefs.reduceMotion} onChange={(v) => setPrefs({ reduceMotion: v })} />
        <Toggle label="Sons" hint="Sifflet, clameur des buts, fanfare des trophées." checked={prefs.sound} onChange={(v) => setPrefs({ sound: v })} />
        <Toggle label="Vibrations" hint="Buts, cartons, moments clés, révélations." checked={prefs.haptics} onChange={(v) => setPrefs({ haptics: v })} />
        {isNative && <Toggle label="Rappels" hint="Notifications : match à jouer, contrat qui expire, nouvelle version." checked={prefs.notifications} onChange={(v) => setPrefs({ notifications: v })} />}
      </div>
    </section>
  );
}
