import type { ReactElement, ReactNode } from 'react';
import { Children, isValidElement, useState } from 'react';
import { useIsDesktop } from '../../hooks/useIsDesktop';

/**
 * Plusieurs cartes dans une même page : sur PC, affichées ensemble (grille) ;
 * sur mobile, une seule carte à la fois avec de petits onglets → la page tient dans l'écran.
 */
export function CardStack({ children, className = '', labels }: { children: ReactNode; className?: string; labels?: string[] }) {
  const desktop = useIsDesktop();
  const items = Children.toArray(children).filter(isValidElement) as ReactElement[];
  const [picked, setPicked] = useState(0);
  if (desktop || items.length <= 1) return <div className={className}>{children}</div>;
  const index = Math.min(picked, items.length - 1);
  const labelOf = (el: ReactElement, k: number): string => {
    const title = (el.props as { title?: unknown }).title;
    return labels?.[k] ?? (typeof title === 'string' ? title : `${k + 1}`);
  };
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div role="tablist" className="no-scrollbar flex shrink-0 gap-1 overflow-x-auto rounded-xl border border-white/10 bg-slate-900/90 p-1">
        {items.map((el, k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={k === index}
            onClick={() => setPicked(k)}
            className={`min-h-9 shrink-0 rounded-lg px-3 text-xs font-semibold transition-colors ${k === index ? 'bg-slate-800 text-emerald-300' : 'text-slate-400 hover:text-slate-100'}`}
          >
            {labelOf(el, k)}
          </button>
        ))}
      </div>
      <div className="stack-slot min-h-0 flex-1">{items[index]}</div>
    </div>
  );
}
