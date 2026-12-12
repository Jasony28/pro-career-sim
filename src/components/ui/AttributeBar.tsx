export function attributeColor(value: number): string {
  if (value >= 85) return 'bg-amber-400';
  if (value >= 75) return 'bg-emerald-500';
  if (value >= 65) return 'bg-sky-500';
  if (value >= 50) return 'bg-slate-400';
  return 'bg-rose-400';
}

export function AttributeBar({ label, value, important }: { label: string; value: number; important?: boolean }) {
  const v = Math.round(value);
  return (
    <div className="flex items-center gap-3">
      <span className={`w-24 shrink-0 truncate text-sm ${important ? 'font-semibold text-slate-100' : 'text-slate-400'}`}>
        {label}
        {important && <span className="ml-1 text-emerald-400">•</span>}
      </span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
        <div className={`h-full rounded-full ${attributeColor(v)}`} style={{ width: `${v}%` }} />
      </div>
      <span className="w-7 text-right text-sm font-bold tabular-nums">{v}</span>
    </div>
  );
}
