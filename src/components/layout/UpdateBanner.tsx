import { Download, RefreshCw, X } from 'lucide-react';
import { useState } from 'react';
import { useUiStore } from './uiStore';

/** Bandeau « Nouvelle version disponible » : la mise à jour s'applique au clic (la partie est sauvegardée). */
export function UpdateBanner() {
  const updateReady = useUiStore((s) => s.updateReady);
  const apkUpdate = useUiStore((s) => s.apkUpdate);
  const [hidden, setHidden] = useState(false);
  if (apkUpdate && !hidden) {
    return (
      <div className="pb-safe fixed inset-x-0 bottom-0 z-[80] flex justify-center p-3 lg:bottom-4" role="status" aria-live="polite">
        <div className="flex w-full max-w-md items-center gap-3 rounded-2xl border border-sky-500/40 bg-slate-900 p-3 shadow-2xl shadow-black/50">
          <Download className="h-5 w-5 shrink-0 text-sky-400" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Version {apkUpdate.version} disponible</p>
            <p className="text-xs text-slate-400">Installe-la par-dessus : ta partie est conservée.</p>
          </div>
          <button type="button" onClick={() => window.open(apkUpdate.url, '_blank')} className="min-h-11 shrink-0 rounded-xl bg-sky-500 px-4 text-sm font-semibold text-slate-950 hover:bg-sky-400">
            Télécharger
          </button>
          <button type="button" onClick={() => setHidden(true)} aria-label="Plus tard" className="flex h-11 w-9 shrink-0 items-center justify-center text-slate-500 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }
  if (!updateReady || hidden) return null;
  return (
    <div className="pb-safe fixed inset-x-0 bottom-0 z-[80] flex justify-center p-3 lg:bottom-4" role="status" aria-live="polite">
      <div className="flex w-full max-w-md items-center gap-3 rounded-2xl border border-sky-500/40 bg-slate-900 p-3 shadow-2xl shadow-black/50">
        <RefreshCw className="h-5 w-5 shrink-0 text-sky-400" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Nouvelle version disponible</p>
          <p className="text-xs text-slate-400">Ta partie est sauvegardée automatiquement.</p>
        </div>
        <button type="button" onClick={updateReady} className="min-h-11 shrink-0 rounded-xl bg-sky-500 px-4 text-sm font-semibold text-slate-950 hover:bg-sky-400">
          Recharger
        </button>
        <button type="button" onClick={() => setHidden(true)} aria-label="Plus tard" className="flex h-11 w-9 shrink-0 items-center justify-center text-slate-500 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
