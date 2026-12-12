import type { ReactNode } from 'react';

interface CardProps {
  title?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Card({ title, icon, action, className = '', children }: CardProps) {
  return (
    <section className={`rounded-2xl border border-slate-700/60 bg-slate-800/70 p-4 shadow-lg shadow-black/10 ${className}`}>
      {(title || action) && (
        <header className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-300">
            {icon}
            {title}
          </h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Badge({ children, className = 'bg-slate-700 text-slate-200' }: { children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${className}`}>{children}</span>;
}

export function StatRow({ label, value, hint }: { label: ReactNode; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-700/40 py-2 last:border-b-0">
      <span className="text-sm text-slate-400">{label}</span>
      <span className="text-right text-sm font-semibold text-slate-100">
        {value}
        {hint && <span className="ml-1 text-xs font-normal text-slate-500">{hint}</span>}
      </span>
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-700 px-4 py-6 text-center">
      <div className="text-slate-500">{icon}</div>
      <p className="text-sm font-semibold text-slate-300">{title}</p>
      {children && <div className="text-xs text-slate-500">{children}</div>}
    </div>
  );
}
