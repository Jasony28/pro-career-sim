import type { ReactNode } from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SubTabs } from './SubTabs';

export interface DeckPage {
  id: string;
  label: string;
  icon?: ReactNode;
  badge?: number;
  content: ReactNode;
}

/** Page mémorisée par écran (le joueur retrouve la même page en revenant sur l'onglet). */
const remembered = new Map<string, number>();

/**
 * Écran « verrouillé » : pages plein cadre qu'on fait glisser horizontalement
 * (ou via les onglets en haut). Aucune page ne fait défiler l'écran : chaque page
 * occupe exactement la hauteur disponible.
 */
export function Deck({ id, pages, footer, header }: { id: string; pages: DeckPage[]; footer?: ReactNode; header?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(() => Math.min(remembered.get(id) ?? 0, Math.max(0, pages.length - 1)));
  const safeIndex = Math.min(index, Math.max(0, pages.length - 1));

  useLayoutEffect(() => {
    const el = ref.current;
    if (el) el.scrollLeft = safeIndex * el.clientWidth;
    // Uniquement au montage : ensuite c'est le défilement qui pilote l'index.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    remembered.set(id, safeIndex);
  }, [id, safeIndex]);

  // Garde la page courante alignée si la largeur change (rotation, redimensionnement).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      el.scrollLeft = (remembered.get(id) ?? 0) * el.clientWidth;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [id]);

  const onScroll = useCallback(() => {
    const el = ref.current;
    if (!el || el.clientWidth === 0) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    setIndex((prev) => (prev === i ? prev : i));
  }, []);

  const go = (i: number): void => {
    const el = ref.current;
    if (!el) return;
    const reduce = document.documentElement.classList.contains('reduce-motion');
    el.scrollTo({ left: i * el.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
    setIndex(i);
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 lg:gap-3">
      {header}
      {pages.length > 1 && (
        <SubTabs
          size="sm"
          className="shrink-0"
          value={pages[safeIndex]?.id ?? ''}
          onChange={(pid) => go(Math.max(0, pages.findIndex((p) => p.id === pid)))}
          tabs={pages.map((p) => ({ id: p.id, label: p.label, icon: p.icon, badge: p.badge }))}
        />
      )}
      <div ref={ref} onScroll={onScroll} className="deck no-scrollbar flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain">
        {pages.map((p, i) => (
          <div
            key={p.id}
            role="tabpanel"
            aria-hidden={i !== safeIndex}
            className="deck-page no-scrollbar h-full w-full shrink-0 snap-start snap-always overflow-y-auto overscroll-contain"
          >
            {p.content}
          </div>
        ))}
      </div>
      {footer && <div className="shrink-0">{footer}</div>}
    </div>
  );
}

/** Page en colonne qui remplit la hauteur : les enfants `grow` absorbent l'espace restant. */
export function Page({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`page flex h-full min-h-0 flex-col gap-2 lg:gap-3 ${className}`}>{children}</div>;
}

/** Grille de colonnes pleine hauteur (PC). */
export function Columns({ children, className = 'lg:grid-cols-3' }: { children: ReactNode; className?: string }) {
  return <div className={`grid h-full min-h-0 gap-3 ${className}`}>{children}</div>;
}

/** Colonne pleine hauteur. */
export function Column({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`flex min-h-0 flex-col gap-3 ${className}`}>{children}</div>;
}
