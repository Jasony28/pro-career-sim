import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string; nativeVersion: string };
/** Version du jeu (package.json). */
const APP_VERSION = pkg.version;
/** Version de la partie native (APK) dont ce code a besoin : à augmenter quand on ajoute un plugin. */
const NATIVE_VERSION = pkg.nativeVersion;
/** Identifiant unique du contenu (version + commit) : l'APK se met à jour dès qu'il change. */
const COMMIT = ((): string => {
  const sha = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.GITHUB_SHA;
  if (sha) return sha.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'local';
  }
})();
const BUNDLE_ID = `${APP_VERSION}-${COMMIT}`;
/** Lien de téléchargement de la dernière APK (GitHub Releases). */
const APK_URL = 'https://github.com/Jasony28/pro-career-sim/releases/latest/download/ProCareerSim.apk';

// Chemin de publication : '/' en local, '/<dépôt>/' sur GitHub Pages (fourni par le workflow).
const nodeEnv = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const base = nodeEnv.BASE_PATH ?? '/';

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __BUNDLE_ID__: JSON.stringify(BUNDLE_ID),
  },
  plugins: [
    react(),
    {
      // version.json publié avec le site : l'APK le consulte pour savoir s'il est à jour.
      name: 'app-version-file',
      generateBundle() {
        // bundleUrl et checksum sont ajoutés par scripts/build-ota.mjs (paquet de mise à jour de l'APK).
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: APP_VERSION, bundle: BUNDLE_ID, minNative: NATIVE_VERSION, apkUrl: APK_URL }) });
      },
    },
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png', 'icons/icon.svg'],
      manifest: {
        id: base,
        name: 'Destin de Légende',
        short_name: 'Destin de Légende',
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
            // Socle chargé au démarrage ; Supabase et les modules natifs restent à part (importés à la demande).
            { name: 'vendor', test: /node_modules[\\/](react|react-dom|scheduler|zustand|lucide-react)[\\/]/ },
            { name: 'data', test: /src[\\/]data[\\/]/ },
          ],
        },
      },
    },
  },
});
