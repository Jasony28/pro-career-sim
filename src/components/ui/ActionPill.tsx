import type { ButtonHTMLAttributes, ReactNode } from 'react';

type PillTone = 'emerald' | 'sky' | 'amber' | 'rose' | 'violet' | 'neutral';

const ACTIVE: Record<PillTone, string> = {
  emerald: 'border-emerald-500/50 bg-emerald-500 text-slate-950',
  sky: 'border-sky-500/50 bg-sky-500 text-slate-950',
  amber: 'border-amber-500/50 bg-amber-500 text-slate-950',
  rose: 'border-rose-500/50 bg-rose-500 text-white',
  violet: 'border-violet-500/50 bg-violet-500 text-white',
  neutral: 'border-white/20 bg-slate-100 text-slate-900',
};

interface ActionPillProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  tone?: PillTone;
  icon?: ReactNode;
}

/** Bouton pilule compact (contrôles de vitesse, filtres, bascules). Cible tactile ≥ 44px. */
export function ActionPill({ active, tone = 'emerald', icon, className = '', children, type = 'button', ...rest }: ActionPillProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={`inline-flex min-h-11 shrink-0 select-none items-center whitespace-nowrap justify-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        active ? ACTIVE[tone] : 'border-white/10 bg-slate-900/90 text-slate-300 hover:border-white/20 hover:text-white'
      } ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}
