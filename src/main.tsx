import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App';
import { initInstallPrompt } from './pwa/installPrompt';
import { bootPack } from './store/packStorage';

// Pack d'édition (clubs, joueurs personnalisés) appliqué avant le premier rendu.
bootPack();

initInstallPrompt();
registerSW({ immediate: true });

const root = document.getElementById('root');
if (!root) throw new Error('Élément #root introuvable');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
