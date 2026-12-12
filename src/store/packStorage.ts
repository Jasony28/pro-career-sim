import { applyPack, validatePack } from '../engine/editor';
import type { EditorPack } from '../engine/editor';

// Stockage local du pack d'édition actif (appliqué au démarrage de l'application).
const PACK_KEY = 'pro-career-sim:pack';

export function loadStoredPack(): EditorPack | null {
  try {
    const raw = localStorage.getItem(PACK_KEY);
    return raw ? validatePack(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** Enregistre (ou supprime) le pack actif et l'applique immédiatement. */
export function storePack(pack: EditorPack | null): void {
  if (pack) localStorage.setItem(PACK_KEY, JSON.stringify(pack));
  else localStorage.removeItem(PACK_KEY);
  applyPack(pack);
}

/** Applique le pack enregistré au lancement. */
export function bootPack(): void {
  applyPack(loadStoredPack());
}
