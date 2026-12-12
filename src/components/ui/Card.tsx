import type { ReactNode } from 'react';

interface CardProps {
  title?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
  /** Variante d'accent (bordure colorée) : met en avant une carte prioritaire. */
  accent?: 'emerald' | 'sky' | 'amber' | 'rose' | 'violet';
  children: ReactNode;
}

const ACCENTS: Record<NonNullable<CardProps['accent']>, string> = {
  emerald: 'border-emerald-500/30',
  sky: 'border-sky-500/30',
  amber: 'border-amber-500/30',
  rose: 'border-rose-500/30',
  violet: 'border-violet-500/30',
};

/** Carte / panneau standard (charte v3 : slate-900/90, bordure white/10, rounded-2xl). */
export function Card({ title, icon, action, className = '', accent, children }: CardProps) {
  return (
    <section className={`min-w-0 rounded-2xl border bg-slate-900/90 p-4 ${accent ? ACCENTS[accent] : 'border-white/10'} ${className}`}>
      {(title || action) && (
        <header className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex min-w-0 items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {icon}
            <span className="truncate">{title}</span>
          </h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Badge({ children, className = 'bg-slate-800 text-slate-200' }: { children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${className}`}>{children}</span>;
}

export function StatRow({ label, value, hint }: { label: ReactNode; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/5 py-2 last:border-b-0">
      <span className="text-sm text-slate-400">{label}</span>
      <span className="text-right text-sm font-semibold tabular-nums text-slate-100">
        {value}
        {hint && <span className="ml-1 text-xs font-normal text-slate-500">{hint}</span>}
      </span>
    </div>
  );
}

/** Petite tuile chiffrée (KPI). */
export function StatTile({ label, value, tone = 'text-slate-100', sub }: { label: ReactNode; value: ReactNode; tone?: string; sub?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/5 bg-slate-950/60 p-2.5">
      <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`mt-0.5 truncate text-lg font-semibold tabular-nums ${tone}`}>{value}</p>
      {sub && <p className="truncate text-[11px] text-slate-500">{sub}</p>}
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-white/10 px-4 py-6 text-center">
      <div className="text-slate-500">{icon}</div>
      <p className="text-sm font-semibold text-slate-300">{title}</p>
      {children && <div className="text-xs text-slate-500">{children}</div>}
    </div>
  );
}
