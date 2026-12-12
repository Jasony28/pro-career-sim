import { useGameStore } from '../../store/gameStore';
import { NAV_ITEMS } from './navItems';

/** Barre de navigation fixe en bas d'écran (mobile). */
export function BottomNav({ unread }: { unread: number }) {
  const tab = useGameStore((s) => s.tab);
  const setTab = useGameStore((s) => s.setTab);
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-700/60 bg-slate-900/95 backdrop-blur lg:hidden" aria-label="Navigation principale">
      <ul className="mx-auto grid max-w-2xl grid-cols-7">
        {NAV_ITEMS.map((item) => {
          const active = tab === item.id;
          const Icon = item.icon;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-14 w-full select-none flex-col items-center justify-center gap-0.5 text-[9.5px] font-medium transition-colors ${
                  active ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {active && <span className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-emerald-400" />}
                <Icon className="h-5 w-5" />
                <span className="truncate">{item.short}</span>
                {item.id === 'home' && unread > 0 && (
                  <span className="absolute right-1/2 top-1.5 translate-x-4 rounded-full bg-red-500 px-1.5 text-[9px] font-bold leading-4 text-white">{unread}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
