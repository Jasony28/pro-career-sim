import { create } from 'zustand';

/** Événement non standard exposé par Chromium avant l'installation d'une PWA. */
interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

interface InstallState {
  deferred: BeforeInstallPromptEvent | null;
  installed: boolean;
  online: boolean;
  promptInstall: () => Promise<boolean>;
}

function isStandalone(): boolean {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}

export function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

export const useInstallStore = create<InstallState>()((set, get) => ({
  deferred: null,
  installed: typeof window !== 'undefined' ? isStandalone() : false,
  online: typeof navigator !== 'undefined' ? navigator.onLine : true,
  promptInstall: async () => {
    const evt = get().deferred;
    if (!evt) return false;
    await evt.prompt();
    const choice = await evt.userChoice;
    set({ deferred: null, installed: choice.outcome === 'accepted' });
    return choice.outcome === 'accepted';
  },
}));

let initialized = false;

/** À appeler une seule fois, au plus tôt (avant le rendu React), pour ne pas rater l'événement. */
export function initInstallPrompt(): void {
  if (initialized) return;
  initialized = true;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    useInstallStore.setState({ deferred: e as BeforeInstallPromptEvent });
  });
  window.addEventListener('appinstalled', () => {
    useInstallStore.setState({ deferred: null, installed: true });
  });
  window.addEventListener('online', () => useInstallStore.setState({ online: true }));
  window.addEventListener('offline', () => useInstallStore.setState({ online: false }));
}
