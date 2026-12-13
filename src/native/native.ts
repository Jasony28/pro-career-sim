import { Capacitor } from '@capacitor/core';
import { useUiStore } from '../components/layout/uiStore';

// ============================================================================
// Pont natif (APK Android via Capacitor). Chaque fonction est sans effet — ou
// utilise l'équivalent web — quand le jeu tourne dans un navigateur.
// Les plugins sont chargés à la demande : la version web n'en paie pas le coût.
// ============================================================================

export const isNative = Capacitor.isNativePlatform();

export type HapticKind = 'tap' | 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error';

/** Vibration courte (but, carton, victoire…), si l'option est activée. */
export function haptic(kind: HapticKind = 'light'): void {
  if (!useUiStore.getState().prefs.haptics) return;
  if (!isNative) {
    // Navigateur Android : vibration simple.
    const ms = kind === 'heavy' || kind === 'error' ? 60 : kind === 'success' ? 40 : 15;
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(ms);
    return;
  }
  void import('@capacitor/haptics').then(({ Haptics, ImpactStyle, NotificationType }) => {
    if (kind === 'success') return Haptics.notification({ type: NotificationType.Success });
    if (kind === 'warning') return Haptics.notification({ type: NotificationType.Warning });
    if (kind === 'error') return Haptics.notification({ type: NotificationType.Error });
    if (kind === 'tap') return Haptics.selectionChanged();
    const style = kind === 'heavy' ? ImpactStyle.Heavy : kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light;
    return Haptics.impact({ style });
  });
}

/** Garde l'écran allumé (match en direct, cérémonie). */
export function keepAwake(on: boolean): void {
  if (!isNative) return;
  void import('@capacitor-community/keep-awake').then(({ KeepAwake }) => (on ? KeepAwake.keepAwake() : KeepAwake.allowSleep())).catch(() => {});
}

/** Partage un texte (et éventuellement une image PNG en data URL). */
export async function shareContent(opts: { title: string; text: string; image?: string; fileName?: string }): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (isNative) {
      const { Share } = await import('@capacitor/share');
      let files: string[] | undefined;
      if (opts.image) {
        const { Filesystem, Directory } = await import('@capacitor/filesystem');
        const res = await Filesystem.writeFile({ path: opts.fileName ?? 'pro-career-sim.png', data: opts.image.split(',')[1] ?? '', directory: Directory.Cache });
        files = [res.uri];
      }
      await Share.share({ title: opts.title, text: opts.text, files, dialogTitle: opts.title });
      return 'shared';
    }
    if (opts.image && navigator.canShare) {
      const blob = await (await fetch(opts.image)).blob();
      const file = new File([blob], opts.fileName ?? 'pro-career-sim.png', { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ title: opts.title, text: opts.text, files: [file] });
        return 'shared';
      }
    }
    if (navigator.share) {
      await navigator.share({ title: opts.title, text: opts.text });
      return 'shared';
    }
    await navigator.clipboard.writeText(opts.text);
    return 'copied';
  } catch (err) {
    // Partage annulé par le joueur : pas une erreur.
    if (err instanceof Error && /cancel|abort/i.test(err.message + err.name)) return 'failed';
    try {
      await navigator.clipboard.writeText(opts.text);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
}

// ---------------------------------------------------------------------------
// Bouton retour Android
// ---------------------------------------------------------------------------

export interface BackContext {
  /** Écran courant ('menu' | 'creation' | 'game' | 'editor'). */
  screen: () => string;
  /** Onglet courant en partie. */
  tab: () => string;
  goHome: () => void;
  goMenu: () => void;
  toast: (msg: string) => void;
}

let lastBackAt = 0;

function handleBack(ctx: BackContext, exit: () => void): void {
  // 1) Une fenêtre est ouverte : on simule « Échap » (toutes les modales l'écoutent).
  if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return;
  }
  const screen = ctx.screen();
  // 2) Partie en cours hors de l'accueil : retour à l'accueil.
  if (screen === 'game' && ctx.tab() !== 'home') {
    ctx.goHome();
    return;
  }
  // 3) Création ou éditeur : retour au menu.
  if (screen === 'creation' || screen === 'editor') {
    ctx.goMenu();
    return;
  }
  // 4) Sinon : double appui pour quitter.
  const now = Date.now();
  if (now - lastBackAt < 2000) {
    exit();
    return;
  }
  lastBackAt = now;
  ctx.toast('Appuie encore sur retour pour quitter');
}

/** Compare deux versions « x.y.z » : > 0 si a est plus récente. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number(n) || 0);
  const pb = b.split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

const VERSION_URL = 'https://jasony28.github.io/pro-career-sim/version.json';

/** APK : regarde sur le site si une version plus récente a été publiée. */
export async function checkApkUpdate(): Promise<void> {
  if (!isNative) return;
  try {
    const res = await fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const info = (await res.json()) as { version?: string; apkUrl?: string };
    if (info.version && info.apkUrl && compareVersions(info.version, __APP_VERSION__) > 0) {
      useUiStore.getState().setApkUpdate({ version: info.version, url: info.apkUrl });
    }
  } catch {
    /* hors-ligne : on réessaiera au prochain lancement */
  }
}

/** Initialisation native : barre d'état, écran de démarrage, bouton retour. */
export async function initNative(ctx: BackContext): Promise<void> {
  if (!isNative) return;
  document.documentElement.classList.add('native');
  const [{ App }, { StatusBar, Style }, { SplashScreen }] = await Promise.all([import('@capacitor/app'), import('@capacitor/status-bar'), import('@capacitor/splash-screen')]);
  try {
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: '#020617' });
    await StatusBar.setOverlaysWebView({ overlay: false });
  } catch {
    /* barre d'état non pilotable sur cet appareil */
  }
  void App.addListener('backButton', () => handleBack(ctx, () => void App.exitApp()));
  // Retour au premier plan : relance la synchro et replanifie les rappels.
  void App.addListener('appStateChange', ({ isActive }) => {
    window.dispatchEvent(new CustomEvent(isActive ? 'app-resume' : 'app-pause'));
  });
  await SplashScreen.hide({ fadeOutDuration: 250 });
  void checkApkUpdate();
}
