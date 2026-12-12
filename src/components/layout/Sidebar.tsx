import { LogOut, Save } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { NAV_ITEMS } from './navItems';
import { InstallPWAButton } from './InstallPWA';

/** Navigation latérale (PC / tablette large). */
export function Sidebar({ unread }: { unread: number }) {
  const tab = useGameStore((s) => s.tab);
  const setTab = useGameStore((s) => s.setTab);
  const saveNow = useGameStore((s) => s.saveNow);
  const quitToMenu = useGameStore((s) => s.quitToMenu);
  const activeSlot = useGameStore((s) => s.activeSlot);

  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-700/60 bg-slate-950/60 lg:flex">
      <div className="flex items-center gap-2 px-5 py-5">
        <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" className="h-8 w-8" />
        <div>
          <p className="text-sm font-extrabold tracking-tight">Pro Career Sim</p>
          <p className="text-[11px] text-slate-500">Emplacement {activeSlot ?? '—'}</p>
        </div>
      </div>
      <nav className="flex-1 px-3" aria-label="Navigation principale">
        <ul className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = tab === item.id;
            const Icon = item.icon;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-11 w-full select-none items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                    active ? 'bg-emerald-500/15 text-emerald-300' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="flex-1 text-left">{item.label}</span>
                  {item.id === 'home' && unread > 0 && <span className="rounded-full bg-red-500 px-2 text-xs font-bold text-white">{unread}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="space-y-1 border-t border-slate-800 p-3">
        <InstallPWAButton compact />
        <button type="button" onClick={saveNow} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm text-slate-400 hover:bg-slate-800 hover:text-slate-100">
          <Save className="h-4 w-4" /> Sauvegarder
        </button>
        <button type="button" onClick={quitToMenu} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm text-slate-400 hover:bg-slate-800 hover:text-slate-100">
          <LogOut className="h-4 w-4" /> Menu principal
        </button>
      </div>
    </aside>
  );
}
