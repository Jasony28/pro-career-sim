import { Download, Save, Settings, Upload } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { TabId } from '../../store/types';
import { useCareerView } from '../../hooks/useCareerView';
import { getPositionInfo } from '../../engine/progression';
import { ClubCrest } from '../ui/ClubCrest';
import { GenBadge } from '../ui/GenBadge';
import { NAV_ITEMS } from './navItems';
import { useUiStore } from './uiStore';

function timeAgo(iso: string | null): string {
  if (!iso) return 'jamais';
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  return new Date(iso).toLocaleString('fr-FR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
}

/** Navigation latérale (PC / tablette large, ≥ 1024px) : identité, 5 onglets, sauvegarde. */
export function Sidebar({ badges }: { badges: Partial<Record<TabId, number>> }) {
  const { career, club, gen } = useCareerView();
  const tab = useGameStore((s) => s.tab);
  const setTab = useGameStore((s) => s.setTab);
  const saveNow = useGameStore((s) => s.saveNow);
  const exportActive = useGameStore((s) => s.exportActive);
  const lastSavedAt = useGameStore((s) => s.lastSavedAt);
  const setSettingsOpen = useUiStore((s) => s.setSettingsOpen);
  const { player } = career;

  return (
    <aside className="no-scrollbar hidden h-full w-60 overflow-y-auto shrink-0 flex-col border-r border-white/10 bg-slate-950 lg:flex">
      {/* Mini-carte identité */}
      <div className="m-3 rounded-2xl border border-white/10 bg-slate-900/90 p-3" style={{ backgroundImage: `linear-gradient(135deg, ${club.colors.primary}26, transparent 70%)` }}>
        <div className="flex items-center gap-3">
          <GenBadge gen={gen} size={46} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight">
              {player.firstName.charAt(0)}. {player.lastName}
            </p>
            <p className="truncate text-xs text-slate-400">
              {player.position} · {getPositionInfo(player.position).label}
            </p>
            <p className="text-xs tabular-nums text-slate-500">{player.age} ans</p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2 border-t border-white/5 pt-2">
          <ClubCrest club={club} size={20} />
          <span className="truncate text-xs font-medium text-slate-300">{club.name}</span>
        </div>
      </div>

      <nav className="flex-1 px-3" aria-label="Navigation principale">
        <ul className="space-y-1">
          {NAV_ITEMS.map((item, i) => {
            const active = tab === item.id;
            const Icon = item.icon;
            const badge = badges[item.id] ?? 0;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  aria-keyshortcuts={String(i + 1)}
                  className={`flex min-h-11 w-full select-none items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                    active ? 'bg-emerald-500/15 text-emerald-300' : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="flex-1 text-left">{item.label}</span>
                  {badge > 0 && <span className="rounded-full bg-rose-500 px-2 text-xs font-bold text-white tabular-nums">{badge}</span>}
                  <kbd className="rounded border border-white/10 px-1.5 text-[10px] font-medium text-slate-600">{i + 1}</kbd>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="space-y-1 border-t border-white/10 p-3">
        <button type="button" onClick={saveNow} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-xs text-slate-500 hover:bg-slate-900 hover:text-slate-200" title="Sauvegarder maintenant">
          <Save className="h-4 w-4 shrink-0" />
          <span className="min-w-0">
            <span className="block text-slate-300">Sauvegarde auto</span>
            <span className="block truncate">{timeAgo(lastSavedAt)}</span>
          </span>
        </button>
        <div className="grid grid-cols-2 gap-1">
          <button type="button" onClick={exportActive} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-xs text-slate-400 hover:bg-slate-900 hover:text-slate-100">
            <Download className="h-4 w-4" /> Export
          </button>
          <button
            type="button"
            onClick={() => {setSettingsOpen(true);
            }}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-xs text-slate-400 hover:bg-slate-900 hover:text-slate-100"
            title="Importer une sauvegarde JSON (dans les paramètres)"
          >
            <Upload className="h-4 w-4" /> Import
          </button>
        </div>
        <button type="button" onClick={() => setSettingsOpen(true)} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm text-slate-400 hover:bg-slate-900 hover:text-slate-100">
          <Settings className="h-4 w-4" /> Paramètres
        </button>
      </div>
    </aside>
  );
}
