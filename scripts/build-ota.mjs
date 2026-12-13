// Paquet de mise à jour de l'APK (« over the air ») publié avec le site :
//   dist/ota/bundle-<id>.zip  : le jeu compilé pour l'APK (chemins relatifs, sans service worker)
//   dist/version.json          : complété avec l'adresse du paquet et son empreinte SHA-256
// À lancer après `npm run build` (le workflow de déploiement le fait).
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const SITE_URL = 'https://jasony28.github.io/pro-career-sim/';
const OUT = 'dist-native';

const versionFile = join('dist', 'version.json');
if (!existsSync(versionFile)) throw new Error('dist/version.json introuvable : lance `npm run build` avant.');
const info = JSON.parse(readFileSync(versionFile, 'utf8'));

// 1) Compilation « APK » dans un dossier séparé.
rmSync(OUT, { recursive: true, force: true });
execSync(`npx vite build --outDir ${OUT} --emptyOutDir`, {
  stdio: 'inherit',
  env: { ...process.env, VITE_NATIVE: '1', BASE_PATH: './' },
});

// 2) Archive zip (index.html à la racine).
mkdirSync(join('dist', 'ota'), { recursive: true });
const zipName = `bundle-${info.bundle}.zip`;
const zipPath = resolve('dist', 'ota', zipName);
rmSync(zipPath, { force: true });
if (process.platform === 'win32') execSync(`"${join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe")}" -a -cf "${zipPath}" -C ${OUT} .`, { stdio: 'inherit' });
else execSync(`zip -qr "${zipPath}" .`, { cwd: OUT, stdio: 'inherit' });

// 3) Empreinte et adresse dans version.json.
const checksum = createHash('sha256').update(readFileSync(zipPath)).digest('hex');
writeFileSync(versionFile, JSON.stringify({ ...info, bundleUrl: `${SITE_URL}ota/${zipName}`, checksum }));
rmSync(OUT, { recursive: true, force: true });
console.log(`Paquet APK ${info.bundle} : dist/ota/${zipName} (sha256 ${checksum.slice(0, 12)}…)`);
