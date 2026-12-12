import { genColorClass } from '../../engine/progression';

/** Note GEN dans un badge hexagonal. */
export function GenBadge({ gen, size = 48, label = 'GEN' }: { gen: number; size?: number; label?: string }) {
  return (
    <div className="relative shrink-0" style={{ width: size, height: size * 1.1 }} title={`${label} ${gen}`}>
      <svg viewBox="0 0 100 110" className="absolute inset-0 h-full w-full" aria-hidden>
        <polygon points="50,3 96,29 96,81 50,107 4,81 4,29" className="fill-slate-950 stroke-emerald-500/60" strokeWidth="4" />
      </svg>
      <div className="relative flex h-full flex-col items-center justify-center">
        <span className={`font-black leading-none tabular-nums ${genColorClass(gen)}`} style={{ fontSize: size * 0.4 }}>
          {gen}
        </span>
        <span className="font-semibold uppercase tracking-widest text-slate-500" style={{ fontSize: Math.max(8, size * 0.15) }}>
          {label}
        </span>
      </div>
    </div>
  );
}
