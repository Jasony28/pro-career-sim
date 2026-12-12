import type { Position } from '../../store/types';
import { GROUP_LABELS, POSITIONS } from '../../engine/progression';

/** Sélecteur de poste sur un terrain stylisé (attaque en haut). */
export function PositionPicker({ value, onChange }: { value: Position; onChange: (p: Position) => void }) {
  const selected = POSITIONS.find((p) => p.code === value);
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,320px)_1fr]">
      <div className="relative mx-auto aspect-[3/4] w-full max-w-xs overflow-hidden rounded-2xl border border-emerald-900 bg-gradient-to-b from-emerald-700 to-emerald-800">
        <svg viewBox="0 0 300 400" className="absolute inset-0 h-full w-full" aria-hidden>
          <g fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2">
            <rect x="10" y="10" width="280" height="380" />
            <line x1="10" y1="200" x2="290" y2="200" />
            <circle cx="150" cy="200" r="40" />
            <rect x="80" y="10" width="140" height="60" />
            <rect x="80" y="330" width="140" height="60" />
            <rect x="120" y="10" width="60" height="22" />
            <rect x="120" y="368" width="60" height="22" />
          </g>
        </svg>
        {POSITIONS.map((p) => {
          const active = p.code === value;
          return (
            <button
              key={p.code}
              type="button"
              onClick={() => onChange(p.code)}
              aria-pressed={active}
              aria-label={p.label}
              className={`absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 select-none items-center justify-center rounded-full text-xs font-bold shadow-lg transition-transform ${
                active ? 'scale-110 bg-amber-400 text-slate-900 ring-4 ring-amber-400/40' : 'bg-slate-900/80 text-white hover:bg-slate-900'
              }`}
              style={{ left: `${p.pitch.x}%`, top: `${p.pitch.y}%` }}
            >
              {p.code}
            </button>
          );
        })}
      </div>
      <div className="space-y-3">
        {selected && (
          <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3">
            <p className="text-xs uppercase text-amber-300">{GROUP_LABELS[selected.group]}</p>
            <p className="text-lg font-bold">
              {selected.code} — {selected.label}
            </p>
            <p className="mt-1 text-sm text-slate-300">
              {selected.group === 'GK'
                ? 'Gameplay dédié : arrêts réflexes, sorties aériennes, jeu au pied et duels sur penalty.'
                : selected.group === 'ATT'
                  ? 'Face-à-face, frappes et dribbles : tes moments clés décident des matchs.'
                  : selected.group === 'MIL'
                    ? 'Passes laser, conservation et frappes lointaines : tu dictes le tempo.'
                    : 'Tacles, duels et relances : la dernière barrière avant le but.'}
            </p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {POSITIONS.map((p) => (
            <button
              key={p.code}
              type="button"
              onClick={() => onChange(p.code)}
              className={`min-h-11 rounded-lg px-3 text-sm ${p.code === value ? 'bg-amber-400 font-semibold text-slate-900' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
            >
              {p.code} · {p.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500">Tu pourras apprendre un poste secondaire grâce à l'entraînement ciblé.</p>
      </div>
    </div>
  );
}
