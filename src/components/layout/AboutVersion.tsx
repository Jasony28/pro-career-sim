import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { isNative } from '../../native/native';
import type { UpdateStatus } from '../../native/updater';

const MESSAGES: Record<UpdateStatus, string> = {
  'up-to-date': 'Ton jeu est à jour ✅',
  ready: 'Mise à jour téléchargée : elle s\'installe au retour au menu principal.',
  apk: 'Une nouvelle version de l\'application est disponible : utilise le bouton « Télécharger ».',
  offline: 'Pas de connexion : vérification impossible pour l\'instant.',
  error: 'La vérification a échoué. Réessaie plus tard.',
};

/** Version installée du jeu et, dans l'APK, vérification manuelle des mises à jour. */
export function AboutVersion() {
  const [nativeVersion, setNativeVersion] = useState<string | null>(null);
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isNative) return;
    void import('@capacitor/app').then(({ App }) => App.getInfo()).then((i) => setNativeVersion(i.version)).catch(() => {});
  }, []);

  const check = (): void => {
    setBusy(true);
    setStatus(null);
    void import('../../native/updater')
      .then((u) => u.checkForUpdates())
      .then(setStatus)
      .finally(() => setBusy(false));
  };

  const build = __BUNDLE_ID__.split('-').slice(1).join('-');
  return (
    <section className="rounded-2xl border border-white/10 bg-slate-900/70 p-4" aria-label="Version du jeu">
      <h3 className="text-sm font-semibold">Version</h3>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-slate-400">Jeu</dt>
        <dd className="font-semibold tabular-nums">
          {__APP_VERSION__} <span className="font-normal text-slate-500">({build})</span>
        </dd>
        {isNative && (
          <>
            <dt className="text-slate-400">Application</dt>
            <dd className="tabular-nums">{nativeVersion ?? '…'}</dd>
          </>
        )}
      </dl>
      {isNative ? (
        <>
          <button
            type="button"
            onClick={check}
            disabled={busy}
            className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 text-sm font-semibold hover:bg-slate-700 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
            {busy ? 'Vérification…' : 'Vérifier les mises à jour'}
          </button>
          {status && <p className={`mt-2 text-xs ${status === 'up-to-date' ? 'text-emerald-300' : status === 'ready' ? 'text-sky-300' : 'text-amber-300'}`}>{MESSAGES[status]}</p>}
        </>
      ) : (
        <p className="mt-2 text-xs text-slate-500">Sur le site, la dernière version est proposée automatiquement (bandeau « Recharger »).</p>
      )}
    </section>
  );
}
