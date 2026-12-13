import type { SupabaseClient } from '@supabase/supabase-js';
import { create } from 'zustand';
import { SLOTS, clearSlotLocally, readRawSlot, slotSavedAt, writeRawSlot } from '../store/saveManager';
import { CLOUD_KEY, CLOUD_URL, cloudConfigured } from './config';

// ============================================================================
// Synchronisation cloud (Supabase) : un compte e-mail / mot de passe, les
// 3 emplacements de sauvegarde partagés entre tous les appareils connectés.
// Règle simple : la version la plus récente gagne. Le jeu reste 100 % jouable
// hors-ligne : l'envoi est retenté à la prochaine synchronisation.
// ============================================================================

export type CloudStatus = 'off' | 'signed-out' | 'syncing' | 'synced' | 'error';

interface CloudState {
  status: CloudStatus;
  email: string | null;
  lastSync: string | null;
  message: string | null;
}

export const useCloudStore = create<CloudState>(() => ({
  status: cloudConfigured ? 'signed-out' : 'off',
  email: null,
  lastSync: null,
  message: null,
}));

const TOMBSTONES_KEY = 'pro-career-sim:cloud-deleted';
const TABLE = 'saves';

let client: SupabaseClient | null = null;
let clientPromise: Promise<SupabaseClient | null> | null = null;

/** Client Supabase chargé à la demande (le jeu démarre sans attendre le réseau). */
export async function getClient(): Promise<SupabaseClient | null> {
  if (!cloudConfigured) return null;
  if (client) return client;
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) => {
    client = createClient(CLOUD_URL, CLOUD_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'pro-career-sim:cloud-auth' } });
    return client;
  });
  return clientPromise;
}

function setState(patch: Partial<CloudState>): void {
  useCloudStore.setState(patch);
}

function errorText(err: unknown): string {
  const msg = err instanceof Error ? err.message : typeof err === 'object' && err && 'message' in err ? String((err as { message: unknown }).message) : String(err);
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou mot de passe incorrect.';
  if (/Email not confirmed/i.test(msg)) return 'Confirme d\'abord ton adresse e-mail (lien reçu par mail).';
  if (/already registered|already been registered/i.test(msg)) return 'Un compte existe déjà avec cet e-mail : connecte-toi.';
  if (/Password should be at least/i.test(msg)) return 'Mot de passe trop court (6 caractères minimum).';
  if (/fetch|network|Failed to fetch/i.test(msg)) return 'Pas de connexion internet : la synchro reprendra plus tard.';
  return msg;
}

function tombstones(): Record<string, string> {
  try {
    const raw = localStorage.getItem(TOMBSTONES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function setTombstone(slot: number, at: string | null): void {
  const t = tombstones();
  if (at) t[slot] = at;
  else delete t[slot];
  localStorage.setItem(TOMBSTONES_KEY, JSON.stringify(t));
}

const time = (iso: string | null | undefined): number => (iso ? Date.parse(iso) || 0 : 0);

/** Callback appelé quand des emplacements locaux ont changé (rafraîchit le menu). */
let onSlotsChanged: () => void = () => {};
export function onCloudSlotsChanged(fn: () => void): void {
  onSlotsChanged = fn;
}

export async function userId(): Promise<string | null> {
  const sb = await getClient();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.user.id ?? null;
}

let syncing: Promise<void> | null = null;

/** Synchronise les 3 emplacements dans les deux sens (le plus récent gagne). */
export function syncNow(): Promise<void> {
  syncing ??= doSync().finally(() => {
    syncing = null;
  });
  return syncing;
}

async function doSync(): Promise<void> {
  const sb = await getClient();
  const uid = await userId();
  if (!sb || !uid) return;
  setState({ status: 'syncing', message: null });
  try {
    const { data: rows, error } = await sb.from(TABLE).select('slot, saved_at, deleted').eq('user_id', uid);
    if (error) throw error;
    const cloud = new Map((rows ?? []).map((r: { slot: number; saved_at: string; deleted: boolean }) => [r.slot, r]));
    const tombs = tombstones();
    let changed = false;
    for (const slot of SLOTS) {
      const remote = cloud.get(slot);
      const localAt = slotSavedAt(slot);
      const localTomb = localAt ? null : (tombs[slot] ?? null);
      const localTime = time(localAt ?? localTomb);
      const remoteTime = time(remote?.saved_at);
      if (localTime > remoteTime) {
        // Version locale plus récente : envoi (ou suppression).
        if (localAt) {
          const raw = readRawSlot(slot);
          if (raw) {
            const { error: upErr } = await sb.from(TABLE).upsert({ user_id: uid, slot, data: raw, saved_at: localAt, deleted: false });
            if (upErr) throw upErr;
          }
        } else if (localTomb && remote) {
          const { error: delErr } = await sb.from(TABLE).upsert({ user_id: uid, slot, data: null, saved_at: localTomb, deleted: true });
          if (delErr) throw delErr;
        }
        if (localTomb) setTombstone(slot, null);
      } else if (remoteTime > localTime && remote) {
        // Version du cloud plus récente : téléchargement (ou suppression locale).
        if (remote.deleted) {
          if (localAt) {
            clearSlotLocally(slot);
            changed = true;
          }
        } else {
          const { data: full, error: getErr } = await sb.from(TABLE).select('data').eq('user_id', uid).eq('slot', slot).single();
          if (getErr) throw getErr;
          if (typeof full?.data === 'string') {
            writeRawSlot(slot, full.data);
            changed = true;
          }
        }
        if (localTomb) setTombstone(slot, null);
      } else if (localTomb) {
        setTombstone(slot, null);
      }
    }
    if (changed) onSlotsChanged();
    setState({ status: 'synced', lastSync: new Date().toISOString(), message: null });
  } catch (err) {
    setState({ status: 'error', message: errorText(err) });
  }
}

// --- Envoi automatique après chaque sauvegarde --------------------------------

const pendingUploads = new Set<number>();
let uploadTimer: ReturnType<typeof setTimeout> | null = null;

async function flushUploads(): Promise<void> {
  if (uploadTimer) clearTimeout(uploadTimer);
  uploadTimer = null;
  if (pendingUploads.size === 0) return;
  const sb = await getClient();
  const uid = await userId();
  if (!sb || !uid) return;
  const slots = [...pendingUploads];
  pendingUploads.clear();
  try {
    setState({ status: 'syncing' });
    for (const slot of slots) {
      const raw = readRawSlot(slot);
      const at = slotSavedAt(slot);
      if (!raw || !at) continue;
      const { error } = await sb.from(TABLE).upsert({ user_id: uid, slot, data: raw, saved_at: at, deleted: false });
      if (error) throw error;
    }
    setState({ status: 'synced', lastSync: new Date().toISOString(), message: null });
  } catch (err) {
    for (const s of slots) pendingUploads.add(s);
    setState({ status: 'error', message: errorText(err) });
  }
}

/** À appeler après chaque écriture locale d'un emplacement. */
export function queueUpload(slot: number): void {
  if (!cloudConfigured || useCloudStore.getState().email === null) return;
  pendingUploads.add(slot);
  if (uploadTimer) clearTimeout(uploadTimer);
  uploadTimer = setTimeout(() => void flushUploads(), 4000);
}

/** À appeler quand un emplacement est supprimé localement. */
export function queueDelete(slot: number): void {
  if (!cloudConfigured) return;
  pendingUploads.delete(slot);
  setTombstone(slot, new Date().toISOString());
  if (useCloudStore.getState().email !== null) void syncNow();
}

// --- Compte -----------------------------------------------------------------

export async function signIn(email: string, password: string): Promise<boolean> {
  const sb = await getClient();
  if (!sb) return false;
  setState({ status: 'syncing', message: null });
  const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
  if (error || !data.session) {
    setState({ status: 'signed-out', message: errorText(error ?? 'Connexion impossible.') });
    return false;
  }
  setState({ email: data.session.user.email ?? email });
  await syncNow();
  return true;
}

export async function signUp(email: string, password: string): Promise<boolean> {
  const sb = await getClient();
  if (!sb) return false;
  setState({ status: 'syncing', message: null });
  const { data, error } = await sb.auth.signUp({ email: email.trim(), password });
  if (error) {
    setState({ status: 'signed-out', message: errorText(error) });
    return false;
  }
  if (!data.session) {
    setState({ status: 'signed-out', message: 'Compte créé : clique sur le lien reçu par e-mail, puis connecte-toi.' });
    return false;
  }
  setState({ email: data.session.user.email ?? email });
  await syncNow();
  return true;
}

export async function signOut(): Promise<void> {
  await flushUploads();
  const sb = await getClient();
  if (sb) await sb.auth.signOut();
  setState({ status: 'signed-out', email: null, message: null });
}

/** Démarrage : reprend la session enregistrée et synchronise. */
export async function initCloud(): Promise<void> {
  if (!cloudConfigured) return;
  const sb = await getClient();
  if (!sb) return;
  const { data } = await sb.auth.getSession();
  const email = data.session?.user.email ?? null;
  setState({ email, status: email ? 'synced' : 'signed-out' });
  if (email) await syncNow();
  // Avant de quitter / passer en arrière-plan : on envoie ce qui reste.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushUploads();
  });
  window.addEventListener('online', () => {
    if (useCloudStore.getState().email) void syncNow();
  });
}
