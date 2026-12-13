import { useGameStore } from '../../store/gameStore';
import type { TabId } from '../../store/types';
import { NAV_ITEMS } from './navItems';
import { haptic } from '../../native/native';

/** Barre de navigation fixe en bas d'écran (mobile / tablette) : 5 onglets égaux. */
export function BottomNav({ badges }: { badges: Partial<Record<TabId, number>> }) {
  const tab = useGameStore((s) => s.tab);
  const setTab = useGameStore((s) => s.setTab);
  return (
    <nav className="pb-safe relative z-30 shrink-0 border-t border-white/10 bg-slate-950/95 backdrop-blur lg:hidden" aria-label="Navigation principale">
      <ul className="mx-auto grid h-16 max-w-2xl grid-cols-5">
        {NAV_ITEMS.map((item) => {
          const active = tab === item.id;
          const Icon = item.icon;
          const badge = badges[item.id] ?? 0;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => {
                  if (item.id !== tab) haptic('tap');
                  setTab(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-full min-h-[48px] w-full select-none flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                  active ? 'text-emerald-400' : 'text-slate-500 hover:text-slate-200'
                }`}
              >
                {active && <span className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-emerald-400" />}
                <span className="relative">
                  <Icon className="h-5 w-5" />
                  {badge > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[9px] font-bold leading-4 text-white tabular-nums">{badge > 9 ? '9+' : badge}</span>
                  )}
                </span>
                <span>{item.short}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
