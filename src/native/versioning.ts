// Logique de version (pure, testée par scripts/features-test.ts).

export interface RemoteVersion {
  version?: string;
  bundle?: string;
  bundleUrl?: string;
  checksum?: string;
  minNative?: string;
  apkUrl?: string;
}

/** Compare deux versions « x.y.z » : > 0 si a est plus récente. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number(n) || 0);
  const pb = b.split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** Décide quoi faire de la version publiée sur le site (exportée pour les tests). */
export function planUpdate(info: RemoteVersion, current: { bundle: string; native: string; version: string }): 'none' | 'apk' | 'bundle' {
  if (!info.bundle || info.bundle === current.bundle) return 'none';
  // Jamais de retour en arrière : le site peut être en retard sur une APK fraîchement installée.
  if (info.version && compareVersions(info.version, current.version) < 0) return 'none';
  if (info.minNative && compareVersions(info.minNative, current.native) > 0) return info.apkUrl ? 'apk' : 'none';
  return info.bundleUrl ? 'bundle' : 'none';
}
