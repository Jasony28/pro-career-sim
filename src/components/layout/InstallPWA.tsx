import { useState } from 'react';
import { Download, Share, Smartphone, WifiOff } from 'lucide-react';
import { isIos, useInstallStore } from '../../pwa/installPrompt';

/**
 * Bouton discret « Installer l'application », visible uniquement lorsque le navigateur
 * a émis l'événement beforeinstallprompt (ou sur iOS, avec instructions manuelles).
 */
export function InstallPWAButton({ compact }: { compact?: boolean }) {
  const deferred = useInstallStore((s) => s.deferred);
  const installed = useInstallStore((s) => s.installed);
  const promptInstall = useInstallStore((s) => s.promptInstall);
  const [iosHelp, setIosHelp] = useState(false);

  if (installed) return null;
  const ios = isIos();
  if (!deferred && !ios) return null;

  const onClick = (): void => {
    if (deferred) void promptInstall();
    else setIosHelp((v) => !v);
  };

  return (
    <div>
      <button
        type="button"
        onClick={onClick}
        className={
          compact
            ? 'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm text-emerald-300 hover:bg-slate-800'
            : 'flex min-h-11 items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/20'
        }
      >
        {ios && !deferred ? <Smartphone className="h-4 w-4" /> : <Download className="h-4 w-4" />}
        Installer l'application
      </button>
      {iosHelp && (
        <p className="mt-2 rounded-lg bg-slate-800 p-3 text-xs text-slate-300">
          Sur iPhone / iPad : touche <Share className="inline h-3 w-3" /> <strong>Partager</strong> dans Safari, puis
          <strong> « Sur l'écran d'accueil »</strong>.
        </p>
      )}
    </div>
  );
}

/** Indicateur discret du mode hors-ligne. */
export function OfflineBadge() {
  const online = useInstallStore((s) => s.online);
  if (online) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
      <WifiOff className="h-3 w-3" /> Hors-ligne
    </span>
  );
}
