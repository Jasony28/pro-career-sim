// Projet Supabase utilisé pour la synchronisation entre appareils.
// La clé « anon » est publique par conception : la sécurité repose sur les règles RLS
// (chaque joueur ne lit et n'écrit que ses propres sauvegardes, cf. supabase/setup.sql).
const env = import.meta.env as Record<string, string | undefined>;

export const CLOUD_URL: string = env.VITE_SUPABASE_URL ?? '';
export const CLOUD_KEY: string = env.VITE_SUPABASE_ANON_KEY ?? '';

/** La synchro n'apparaît dans le jeu que si un projet est configuré. */
export const cloudConfigured = CLOUD_URL.startsWith('https://') && CLOUD_KEY.length > 20;
