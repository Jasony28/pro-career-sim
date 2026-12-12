import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';

const STYLES = {
  success: 'border-emerald-500/40 bg-emerald-950/90 text-emerald-100',
  error: 'border-rose-500/40 bg-rose-950/90 text-rose-100',
  info: 'border-white/10 bg-slate-800/95 text-slate-100',
} as const;

export function ToastHost() {
  const toast = useGameStore((s) => s.toast);
  const dismiss = useGameStore((s) => s.dismissToast);
  if (!toast) return null;
  const Icon = toast.kind === 'success' ? CheckCircle2 : toast.kind === 'error' ? XCircle : Info;
  return (
    <div className="pointer-events-none pt-safe fixed inset-x-0 top-16 z-[70] flex justify-center px-4 lg:bottom-6 lg:top-auto">
      <div
        key={toast.id}
        role="status"
        className={`animate-toast-in pointer-events-auto flex max-w-md items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur ${STYLES[toast.kind]}`}
      >
        <Icon className="mt-0.5 h-4 w-4 shrink-0" />
        <span className="flex-1">{toast.message}</span>
        <button type="button" onClick={dismiss} aria-label="Fermer" className="-m-1 rounded p-1 opacity-70 hover:opacity-100">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
