export function gaugeColor(value: number, inverted = false): string {
  const v = inverted ? 100 - value : value;
  if (v >= 65) return 'bg-emerald-500';
  if (v >= 35) return 'bg-amber-500';
  return 'bg-rose-500';
}

export function gaugeTextColor(value: number): string {
  if (value >= 65) return 'text-emerald-400';
  if (value >= 35) return 'text-amber-400';
  return 'text-rose-400';
}

/** Barre de jauge horizontale avec libellé. */
export function GaugeBar({ label, value, hint }: { label: string; value: number; hint?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <span className={`font-bold tabular-nums ${gaugeTextColor(v)}`}>
          {v}
          {hint && <span className="ml-1 font-normal text-slate-500">{hint}</span>}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-800" role="meter" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className={`h-full rounded-full transition-all ${gaugeColor(v)}`} style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}

/** Mini-jauge compacte pour la barre supérieure. */
export function MiniGauge({ label, short, value }: { label: string; short: string; value: number }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5" title={`${label} : ${v}/100`}>
      <div className="flex items-center justify-between text-[10px] leading-none">
        <span className="text-slate-400">{short}</span>
        <span className={`font-bold tabular-nums ${gaugeTextColor(v)}`}>{v}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-800" role="meter" aria-label={label} aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full ${gaugeColor(v)}`} style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}
