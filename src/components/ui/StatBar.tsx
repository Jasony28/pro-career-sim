import type { ReactNode } from 'react';

export type StatTone = 'emerald' | 'amber' | 'rose' | 'sky' | 'violet' | 'slate';

const BAR: Record<StatTone, string> = {
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  sky: 'bg-sky-500',
  violet: 'bg-violet-500',
  slate: 'bg-slate-400',
};

const TEXT: Record<StatTone, string> = {
  emerald: 'text-emerald-400',
  amber: 'text-amber-400',
  rose: 'text-rose-400',
  sky: 'text-sky-400',
  violet: 'text-violet-400',
  slate: 'text-slate-300',
};

/** Couleur sémantique d'une jauge 0–100 (vert ≥ 65, ambre ≥ 35, rose sinon). */
export function toneFor(value: number, inverted = false): StatTone {
  const v = inverted ? 100 - value : value;
  if (v >= 65) return 'emerald';
  if (v >= 35) return 'amber';
  return 'rose';
}

export function toneText(tone: StatTone): string {
  return TEXT[tone];
}

export function toneBar(tone: StatTone): string {
  return BAR[tone];
}

interface StatBarProps {
  label: ReactNode;
  value: number;
  max?: number;
  /** Couleur imposée ; par défaut calculée à partir du pourcentage. */
  tone?: StatTone;
  /** Variation affichée à droite (ex. +3 cette saison). */
  delta?: number;
  /** Texte à droite à la place de la valeur. */
  display?: ReactNode;
  hint?: ReactNode;
  size?: 'sm' | 'md';
  icon?: ReactNode;
}

/** Barre de statistique horizontale : libellé, valeur tabulaire, barre colorée, delta éventuel. */
export function StatBar({ label, value, max = 100, tone, delta, display, hint, size = 'md', icon }: StatBarProps) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const t = tone ?? toneFor(pct);
  return (
    <div className="min-w-0 space-y-1">
      <div className={`flex items-center justify-between gap-2 ${size === 'sm' ? 'text-[11px]' : 'text-xs'}`}>
        <span className="flex min-w-0 items-center gap-1.5 truncate text-slate-400">
          {icon}
          <span className="truncate">{label}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {delta !== undefined && delta !== 0 && (
            <span className={`text-[10px] font-semibold tabular-nums ${delta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {delta > 0 ? '+' : ''}
              {delta}
            </span>
          )}
          <span className={`font-semibold tabular-nums ${TEXT[t]}`}>{display ?? Math.round(value)}</span>
          {hint && <span className="text-slate-500">{hint}</span>}
        </span>
      </div>
      <div
        className={`overflow-hidden rounded-full bg-slate-800 ${size === 'sm' ? 'h-1' : 'h-1.5'}`}
        role="meter"
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={typeof label === 'string' ? label : undefined}
      >
        <div className={`h-full rounded-full transition-all ${BAR[t]}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
