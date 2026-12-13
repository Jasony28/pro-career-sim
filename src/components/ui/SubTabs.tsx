import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';

export interface SubTab<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  badge?: number;
}

/** Sous-navigation interne : pilules horizontales défilantes (sans barre de défilement). */
export function SubTabs<T extends string>({ tabs, value, onChange, className = '', size = 'md' }: { tabs: Array<SubTab<T>>; value: T; onChange: (id: T) => void; className?: string; size?: 'sm' | 'md' }) {
  const listRef = useRef<HTMLDivElement>(null);
  // Garde l'onglet actif visible en ne faisant défiler QUE la barre d'onglets
  // (scrollIntoView décalait tout l'écran sur le côté).
  useEffect(() => {
    const list = listRef.current;
    const el = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!list || !el) return;
    const left = el.offsetLeft;
    const right = left + el.offsetWidth;
    if (left < list.scrollLeft) list.scrollTo({ left: Math.max(0, left - 12), behavior: 'smooth' });
    else if (right > list.scrollLeft + list.clientWidth) list.scrollTo({ left: right - list.clientWidth + 12, behavior: 'smooth' });
  }, [value]);
  return (
    <div ref={listRef} role="tablist" className={`no-scrollbar relative -mx-3 flex gap-2 overflow-x-auto px-3 sm:mx-0 sm:px-0 ${className}`}>
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}

            className={`relative flex shrink-0 items-center gap-1.5 rounded-full border font-semibold transition-colors ${size === 'sm' ? 'min-h-9 px-3 text-xs lg:min-h-10 lg:px-4 lg:text-sm' : 'min-h-11 px-4 text-sm'} ${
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
