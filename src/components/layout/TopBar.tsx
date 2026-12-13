import { Battery, Settings, Smile, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { useCareerView } from '../../hooks/useCareerView';
import { formatMoneyShort } from '../../engine/finance';
import { clockToDate, formatLongDate, seasonLabel, seasonPhaseLabel } from '../../engine/time';
import { weekInfo } from '../../engine/calendar';
import { StatBar, toneFor, toneText } from '../ui/StatBar';
import { useUiStore } from './uiStore';

function MiniIndicator({ icon, value, tone, label }: { icon: ReactNode; value: ReactNode; tone: string; label: string }) {
  return (
    <span className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-white/10 bg-slate-900/90 px-1.5 py-1 text-xs min-[400px]:px-2" title={label} aria-label={`${label} : ${String(value)}`}>
      <span className="text-slate-500">{icon}</span>
      <span className={`font-semibold tabular-nums ${tone}`}>{value}</span>
    </span>
  );
}

/** Barre supérieure persistante : compacte sur mobile, détaillée sur PC. */
export function TopBar() {
  const { career, club } = useCareerView();
  const setSettingsOpen = useUiStore((s) => s.setSettingsOpen);
  const { player, clock, finances } = career;
  const { energy, morale, form } = player.gauges;
  const info = weekInfo(clock.week);
  const phase = info.tags.find((t) => t !== 'Pré-saison') ?? seasonPhaseLabel(clock.week);
  const balanceTone = finances.balance < 0 ? 'text-rose-400' : 'text-emerald-400';

  return (
    <header className="pt-safe relative z-30 shrink-0 border-b border-white/10 bg-slate-950/95 backdrop-blur">
      {/* Mobile / tablette */}
      <div className="flex h-14 items-center gap-2 px-3 lg:hidden">
        <span className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white/10" style={{ background: `linear-gradient(135deg, ${club.colors.primary} 50%, ${club.colors.secondary} 50%)` }} aria-label={club.name} />
        <span className="flex min-w-0 flex-col leading-tight tabular-nums">
          <span className="truncate text-xs font-semibold text-slate-200">Sem. {clock.week}</span>
          <span className="truncate text-[10px] text-slate-500">{seasonLabel(clock.year)}</span>
        </span>
        <div className="ml-auto flex items-center gap-1">
          <MiniIndicator icon={<Battery className="h-3.5 w-3.5" />} value={`${Math.round(energy)}%`} tone={toneText(toneFor(energy))} label="Énergie" />
          <MiniIndicator icon={<Smile className="h-3.5 w-3.5" />} value={`${Math.round(morale)}%`} tone={toneText(toneFor(morale))} label="Moral" />
          <MiniIndicator icon={<Wallet className="h-3.5 w-3.5" />} value={formatMoneyShort(finances.balance)} tone={balanceTone} label="Solde" />
        </div>
        <button type="button" onClick={() => setSettingsOpen(true)} aria-label="Paramètres et sauvegarde" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-900 hover:text-white">
          <Settings className="h-5 w-5" />
        </button>
      </div>

      {/* PC */}
      <div className="mx-auto hidden h-14 max-w-7xl items-center gap-6 px-6 lg:flex">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold capitalize">{formatLongDate(clockToDate(clock))}</p>
          <p className="truncate text-[11px] text-slate-500">
            Saison {seasonLabel(clock.year)} · Semaine {clock.week} · <span className="text-sky-400">{phase}</span>
          </p>
        </div>
        <div className="ml-auto grid w-[480px] grid-cols-3 gap-4">
          <StatBar label="Énergie" value={energy} size="sm" />
          <StatBar label="Forme" value={form} size="sm" />
          <StatBar label="Moral" value={morale} size="sm" />
        </div>
        <div className="text-right">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Solde</p>
          <p className={`text-sm font-semibold tabular-nums ${balanceTone}`}>{formatMoneyShort(finances.balance)}</p>
        </div>
      </div>
    </header>
  );
}
