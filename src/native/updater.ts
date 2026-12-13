import { useUiStore } from '../components/layout/uiStore';
import { useGameStore } from '../store/gameStore';
import type { BackContext } from './native';
import { planUpdate, type RemoteVersion } from './versioning';

// ============================================================================
// Mises à jour de l'APK sans réinstallation (plugin Capgo, auto-hébergé) :
//  - le site publie version.json + un paquet zip du jeu (scripts/build-ota.mjs) ;
//  - l'APK le télécharge en arrière-plan, vérifie son empreinte SHA-256,
//    puis l'applique quand le joueur est au menu (jamais en plein match) ;
//  - si la nouvelle version démarre mal, le plugin revient tout seul à l'ancienne ;
//  - si le jeu a besoin d'un APK plus récent (nouveau plugin natif), on propose
//    plutôt de télécharger le nouvel APK.
// ============================================================================

const VERSION_URL = 'https://jasony28.github.io/pro-career-sim/version.json';
const APPLIED_KEY = 'pro-career-sim:ota-applied';

// Attention : on renvoie le plugin dans un objet. Un plugin Capacitor renvoyé directement par une
// fonction async est pris pour une promesse (appel de .then() sur le plugin → erreur sur Android).
async function updater(): Promise<{ api: typeof import('@capgo/capacitor-updater').CapacitorUpdater }> {
  return { api: (await import('@capgo/capacitor-updater')).CapacitorUpdater };
}

/** À appeler au démarrage : sans cette confirmation, le plugin annule la dernière mise à jour. */
export async function confirmBundleReady(): Promise<void> {
  try {
    await (await updater()).api.notifyAppReady();
  } catch {
    /* plugin absent (ancien APK) */
  }
}

/** Applique un paquet téléchargé dès que le joueur est au menu. */
function applyWhenAtMenu(ctx: BackContext, id: string, version: string): void {
  const apply = (): void => {
    localStorage.setItem(APPLIED_KEY, version);
    ctx.toast(`Mise à jour ${version} installée : redémarrage du jeu…`);
    window.setTimeout(() => void updater().then(({ api }) => api.set({ id })), 1200);
  };
  if (ctx.screen() === 'menu') {
    apply();
    return;
  }
  const unsub = useGameStore.subscribe((s) => {
    if (s.screen === 'menu') {
      unsub();
      apply();
    }
  });
}

export type UpdateStatus = 'up-to-date' | 'ready' | 'apk' | 'offline' | 'error';

let savedCtx: BackContext | null = null;
let pendingBundle: string | null = null;

/** Vérifie le site et télécharge la nouvelle version du jeu si besoin. */
export async function checkForUpdates(ctx: BackContext | null = savedCtx): Promise<UpdateStatus> {
  if (!ctx) return 'error';
  savedCtx = ctx;
  // Message après une mise à jour appliquée.
  const applied = localStorage.getItem(APPLIED_KEY);
  if (applied) {
    localStorage.removeItem(APPLIED_KEY);
    ctx.toast(`Jeu mis à jour (version ${applied}) ✅`);
  }
  let info: RemoteVersion;
  try {
    const res = await fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return 'offline';
    info = (await res.json()) as RemoteVersion;
  } catch {
    return 'offline';
  }
  try {
    const { App } = await import('@capacitor/app');
    const native = (await App.getInfo()).version;
    const plan = planUpdate(info, { bundle: __BUNDLE_ID__, native, version: __APP_VERSION__ });
    if (plan === 'apk' && info.apkUrl) {
      useUiStore.getState().setApkUpdate({ version: info.version ?? info.minNative ?? '', url: info.apkUrl });
      return 'apk';
    }
    if (plan !== 'bundle' || !info.bundle || !info.bundleUrl) return 'up-to-date';
    if (pendingBundle === info.bundle) return 'ready';
    const { api: u } = await updater();
    // Déjà téléchargé lors d'un lancement précédent ?
    const { bundles } = await u.list();
    let bundle = bundles.find((b) => b.version === info.bundle && b.status !== 'error');
    bundle ??= await u.download({ url: info.bundleUrl, version: info.bundle, checksum: info.checksum });
    pendingBundle = info.bundle;
    applyWhenAtMenu(ctx, bundle.id, info.version ?? info.bundle);
    return 'ready';
  } catch {
    // Téléchargement interrompu : on réessaiera au prochain lancement.
    return 'error';
  }
}
