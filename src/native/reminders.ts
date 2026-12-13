import type { Career } from '../store/types';
import { findClub, getClub } from '../data/clubs';
import { nextFixture } from '../engine/calendar';
import { useUiStore } from '../components/layout/uiStore';
import { isNative } from './native';

// ============================================================================
// Rappels (notifications locales, APK uniquement) : programmés quand le joueur
// quitte l'application, annulés dès qu'il revient. Aucun serveur.
// ============================================================================

const IDS = [101, 102, 103];

// Plugin renvoyé dans un objet : renvoyé tel quel par une fonction async, il serait pris pour une promesse.
async function loadPlugin(): Promise<{ api: typeof import('@capacitor/local-notifications').LocalNotifications } | null> {
  if (!isNative) return null;
  return { api: (await import('@capacitor/local-notifications')).LocalNotifications };
}

/** Demande l'autorisation (Android 13+) une seule fois, au premier lancement d'une partie. */
export async function askReminderPermission(): Promise<void> {
  const ln = (await loadPlugin())?.api;
  if (!ln || !useUiStore.getState().prefs.notifications) return;
  try {
    const { display } = await ln.checkPermissions();
    if (display === 'prompt' || display === 'prompt-with-rationale') await ln.requestPermissions();
  } catch {
    /* plugin indisponible */
  }
}

export async function cancelReminders(): Promise<void> {
  const ln = (await loadPlugin())?.api;
  if (!ln) return;
  try {
    await ln.cancel({ notifications: IDS.map((id) => ({ id })) });
  } catch {
    /* rien à annuler */
  }
}

/** Contenu des rappels selon l'état de la carrière. */
export function reminderTexts(career: Career): Array<{ title: string; body: string; hours: number }> {
  const club = getClub(career.clubId);
  const fx = nextFixture(career.season, career.clock.week);
  const opp = fx ? (findClub(fx.opponentId)?.name ?? fx.opponentId) : null;
  const out: Array<{ title: string; body: string; hours: number }> = [];
  out.push({
    title: opp ? `⚽ ${club.shortName} – ${opp}` : `⚽ ${club.name} t'attend`,
    body: opp ? `${fx?.competition ?? 'Match'} : le coach compte sur toi. Viens jouer !` : 'Une nouvelle semaine commence : entraînement, mercato, presse…',
    hours: 20,
  });
  if (career.contract.endYear - career.clock.year <= 0 && !career.contract.isLoan) {
    out.push({ title: '📝 Ton contrat expire cette saison', body: 'Prolonger ou partir ? Les clubs se renseignent sur toi.', hours: 44 });
  } else if (career.offers.some((o) => o.status === 'open')) {
    out.push({ title: '📨 Offre en attente', body: 'Un club attend ta réponse au mercato.', hours: 44 });
  }
  out.push({ title: `${career.player.firstName}, ta carrière t'attend`, body: 'Ça fait quelques jours… Le vestiaire demande de tes nouvelles !', hours: 24 * 4 });
  return out;
}

/** Programme les rappels (appelé quand l'application passe en arrière-plan). */
export async function scheduleReminders(career: Career | null): Promise<void> {
  const ln = (await loadPlugin())?.api;
  if (!ln) return;
  await cancelReminders();
  if (!career || career.retired || !useUiStore.getState().prefs.notifications) return;
  try {
    const { display } = await ln.checkPermissions();
    if (display !== 'granted') return;
    const now = Date.now();
    await ln.schedule({
      notifications: reminderTexts(career).map((r, i) => ({
        id: IDS[i] ?? 100 + i,
        title: r.title,
        body: r.body,
        schedule: { at: new Date(now + r.hours * 3600_000), allowWhileIdle: true },
        smallIcon: 'ic_stat_icon',
        iconColor: '#10b981',
      })),
    });
  } catch {
    /* programmation impossible : on ignore */
  }
}
