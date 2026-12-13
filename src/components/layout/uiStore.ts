import { create } from 'zustand';

export type TextScale = 'normal' | 'large' | 'xlarge';

/** Préférences d'affichage (globales à l'appareil, hors sauvegarde de carrière). */
export interface DisplayPrefs {
  textScale: TextScale;
  highContrast: boolean;
  reduceMotion: boolean;
}

const PREFS_KEY = 'pro-career-sim:display';
const DEFAULT_PREFS: DisplayPrefs = { textScale: 'normal', highContrast: false, reduceMotion: false };

function loadPrefs(): DisplayPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<DisplayPrefs>) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

/** Applique les préférences sur <html> (taille de police racine et classes globales). */
export function applyDisplayPrefs(p: DisplayPrefs): void {
  const root = document.documentElement;
  root.style.fontSize = p.textScale === 'xlarge' ? '125%' : p.textScale === 'large' ? '112.5%' : '';
  root.classList.toggle('hc', p.highContrast);
  root.classList.toggle('reduce-motion', p.reduceMotion);
}

/** État d'interface éphémère : tiroir des paramètres, mise à jour disponible, préférences d'affichage. */
interface UiState {
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  /** Applique la nouvelle version de l'appli (null si aucune mise à jour en attente). */
  updateReady: (() => void) | null;
  setUpdateReady: (fn: (() => void) | null) => void;
  prefs: DisplayPrefs;
  setPrefs: (patch: Partial<DisplayPrefs>) => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  settingsOpen: false,
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  updateReady: null,
  setUpdateReady: (updateReady) => set({ updateReady }),
  prefs: loadPrefs(),
  setPrefs: (patch) => {
    const prefs = { ...get().prefs, ...patch };
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* stockage indisponible : préférence non persistée */
    }
    applyDisplayPrefs(prefs);
    set({ prefs });
  },
}));
