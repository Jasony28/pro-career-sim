import { create } from 'zustand';

export type TextScale = 'normal' | 'large' | 'xlarge';

/** Préférences d'affichage (globales à l'appareil, hors sauvegarde de carrière). */
export interface DisplayPrefs {
  textScale: TextScale;
  highContrast: boolean;
  reduceMotion: boolean;
  /** Vibrations (but, carton, victoire…). */
  haptics: boolean;
  /** Sons d'ambiance (sifflet, foule, cérémonie). */
  sound: boolean;
  /** Rappels (notifications locales, version APK). */
  notifications: boolean;
}

const PREFS_KEY = 'pro-career-sim:display';
const DEFAULT_PREFS: DisplayPrefs = { textScale: 'normal', highContrast: false, reduceMotion: false, haptics: true, sound: true, notifications: true };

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
  /** APK : nouvelle version publiée (lien de téléchargement). */
  apkUpdate: { version: string; url: string } | null;
  setApkUpdate: (u: { version: string; url: string } | null) => void;
  /** Entraîneur : fenêtre « Bilan de la semaine » ouverte. */
  coachReport: boolean;
  setCoachReport: (open: boolean) => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  settingsOpen: false,
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  updateReady: null,
  setUpdateReady: (updateReady) => set({ updateReady }),
  apkUpdate: null,
  setApkUpdate: (apkUpdate) => set({ apkUpdate }),
  coachReport: false,
  setCoachReport: (coachReport) => set({ coachReport }),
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
