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

async function updater(): Promise<typeof import('@capgo/capacitor-updater').CapacitorUpdater> {
  return (await import('@capgo/capacitor-updater')).CapacitorUpdater;
}

/** À appeler au démarrage : sans cette confirmation, le plugin annule la dernière mise à jour. */
export async function confirmBundleReady(): Promise<void> {
  try {
    await (await updater()).notifyAppReady();
  } catch {
    /* plugin absent (ancien APK) */
  }
}

/** Applique un paquet téléchargé dès que le joueur est au menu. */
function applyWhenAtMenu(ctx: BackContext, id: string, version: string): void {
  const apply = (): void => {
    localStorage.setItem(APPLIED_KEY, version);
    ctx.toast(`Mise à jour ${version} installée : redémarrage du jeu…`);
    window.setTimeout(() => void updater().then((u) => u.set({ id })), 1200);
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

/** Vérifie le site et télécharge la nouvelle version du jeu si besoin. */
export async function checkForUpdates(ctx: BackContext): Promise<void> {
  // Message après une mise à jour appliquée.
  const applied = localStorage.getItem(APPLIED_KEY);
  if (applied) {
    localStorage.removeItem(APPLIED_KEY);
    ctx.toast(`Jeu mis à jour (version ${applied}) ✅`);
  }
  try {
    const res = await fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const info = (await res.json()) as RemoteVersion;
    const { App } = await import('@capacitor/app');
    const native = (await App.getInfo()).version;
    const plan = planUpdate(info, { bundle: __BUNDLE_ID__, native });
    if (plan === 'apk' && info.apkUrl) {
      useUiStore.getState().setApkUpdate({ version: info.version ?? info.minNative ?? '', url: info.apkUrl });
      return;
    }
    if (plan !== 'bundle' || !info.bundle || !info.bundleUrl) return;
    const u = await updater();
    // Déjà téléchargé lors d'un lancement précédent ?
    const { bundles } = await u.list();
    let bundle = bundles.find((b) => b.version === info.bundle && b.status !== 'error');
    bundle ??= await u.download({ url: info.bundleUrl, version: info.bundle, checksum: info.checksum });
    applyWhenAtMenu(ctx, bundle.id, info.version ?? info.bundle);
  } catch {
    /* hors-ligne ou téléchargement interrompu : on réessaiera au prochain lancement */
  }
}
