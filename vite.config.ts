import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

/** Version du jeu (package.json) : affichée et comparée par l'APK pour proposer les mises à jour. */
const APP_VERSION = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version;
/** Lien de téléchargement de la dernière APK (GitHub Releases). */
const APK_URL = 'https://github.com/Jasony28/pro-career-sim/releases/latest/download/ProCareerSim.apk';

// Chemin de publication : '/' en local, '/<dépôt>/' sur GitHub Pages (fourni par le workflow).
const nodeEnv = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const base = nodeEnv.BASE_PATH ?? '/';

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
  },
  plugins: [
    react(),
    {
      // version.json publié avec le site : l'APK le consulte pour savoir s'il est à jour.
      name: 'app-version-file',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: APP_VERSION, apkUrl: APK_URL }) });
      },
    },
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png', 'icons/icon.svg'],
      manifest: {
        id: base,
        name: 'Pro Career Sim',
        short_name: 'Pro Career',
        description: 'Simulation de carrière de footballeur professionnel — de 16 à 40 ans, 100% hors-ligne.',
        lang: 'fr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#020617',
        background_color: '#020617',
        categories: ['games', 'sports'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  build: {
    // Application 100 % hors-ligne : tout est pré-caché, on sépare seulement les dépendances et les données.
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        advancedChunks: {
          groups: [
            { name: 'vendor', test: /node_modules/ },
            { name: 'data', test: /src[\\/]data[\\/]/ },
          ],
        },
      },
    },
  },
});
