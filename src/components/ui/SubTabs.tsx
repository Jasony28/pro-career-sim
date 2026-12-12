import type { ReactNode } from 'react';

export interface SubTab<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  badge?: number;
}

/** Sous-navigation interne : pilules horizontales défilantes (sans barre de défilement). */
export function SubTabs<T extends string>({ tabs, value, onChange, className = '' }: { tabs: Array<SubTab<T>>; value: T; onChange: (id: T) => void; className?: string }) {
  return (
    <div role="tablist" className={`no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 sm:mx-0 sm:px-0 ${className}`}>
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={`relative flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition-colors ${
              active ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' : 'border-white/10 bg-slate-900/90 text-slate-400 hover:text-slate-100'
            }`}
          >
            {t.icon}
            {t.label}
            {t.badge !== undefined && t.badge > 0 && (
              <span className="ml-0.5 min-w-5 rounded-full bg-rose-500 px-1.5 text-center text-[10px] font-bold leading-5 text-white tabular-nums">{t.badge}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
