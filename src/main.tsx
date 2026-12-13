import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App';
import { initInstallPrompt } from './pwa/installPrompt';
import { bootPack } from './store/packStorage';
import { applyDisplayPrefs, useUiStore } from './components/layout/uiStore';
import { initCloud, onCloudSlotsChanged } from './cloud/cloudSync';
import { useGameStore } from './store/gameStore';

// Pack d'édition (clubs, joueurs personnalisés) appliqué avant le premier rendu.
bootPack();

initInstallPrompt();
applyDisplayPrefs(useUiStore.getState().prefs);

// Version APK (Capacitor) : le jeu est embarqué, pas de service worker ni de mise à jour web.
if (import.meta.env.VITE_NATIVE !== '1') {
  // Mise à jour : la nouvelle version est proposée via un bandeau, puis vérifiée chaque heure.
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      useUiStore.getState().setUpdateReady(() => {
        void updateSW(true);
      });
    },
    onRegisteredSW(_url, registration) {
      if (registration) window.setInterval(() => void registration.update(), 60 * 60 * 1000);
    },
  });
}

// Synchronisation cloud : reprise de la session et mise à jour des emplacements du menu.
onCloudSlotsChanged(() => useGameStore.getState().refreshSlots());
void initCloud();

const root = document.getElementById('root');
if (!root) throw new Error('Élément #root introuvable');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Safari iOS ignore « user-scalable=no » : on bloque aussi le pincement (gesture*) et le zoom à deux doigts.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener(
  'touchmove',
  (e) => {
    if (e.touches.length > 1) e.preventDefault();
  },
  { passive: false },
);
