// Construit l'APK Android (Capacitor) : build web embarqué → sync → Gradle assembleDebug.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const run = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', ...opts });
const env = { ...process.env, VITE_NATIVE: '1', BASE_PATH: './' };
const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT ?? join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk');

run('npm run build', { env });
if (!existsSync('android')) run('npx cap add android', { env });
run('npx cap sync android', { env });
writeFileSync(join('android', 'local.properties'), `sdk.dir=${sdk.replace(/\\/g, '/')}\n`);
// Version Android = version du jeu (package.json) : x.y.z → versionCode x*10000 + y*100 + z.
// Version de l'APK = version de la partie native (nativeVersion) : le contenu du jeu se met à jour sans réinstaller.
const version = JSON.parse(readFileSync('package.json', 'utf8')).nativeVersion;
const [maj = 0, min = 0, pat = 0] = version.split('.').map(Number);
const gradleFile = join('android', 'app', 'build.gradle');
writeFileSync(
  gradleFile,
  readFileSync(gradleFile, 'utf8')
    .replace(/versionCode \d+/, `versionCode ${maj * 10000 + min * 100 + pat}`)
    .replace(/versionName "[^"]*"/, `versionName "${version}"`),
);
// Icône du jeu à la place de l'icône Capacitor par défaut.
const res = join('android', 'app', 'src', 'main', 'res');
rmSync(join(res, 'mipmap-anydpi-v26'), { recursive: true, force: true });
for (const dir of readdirSync(res).filter((d) => d.startsWith('mipmap-'))) {
  for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) copyFileSync(join('public', 'icons', 'icon-512.png'), join(res, dir, name));
}
const gradlew = process.platform === 'win32' ? `"${join(process.cwd(), 'android', 'gradlew.bat')}"` : './gradlew';
run(`${gradlew} assembleDebug --no-daemon`, { cwd: 'android', env: { ...env, ANDROID_HOME: sdk } });
mkdirSync('release', { recursive: true });
copyFileSync(join('android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'), join('release', 'ProCareerSim.apk'));
console.log(`\nAPK ${version} prêt : release/ProCareerSim.apk`);
