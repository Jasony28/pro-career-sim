import type { Career, InboxMessage } from '../store/types';
import { Rng } from './random';

export const MAX_INBOX_IN_MEMORY = 60;

/** Ajoute un message en tête de la boîte de réception (taille bornée). */
export function pushMessage(career: Career, rng: Rng, msg: Omit<InboxMessage, 'id' | 'season' | 'week' | 'read'>): void {
  career.inbox.unshift({ id: rng.id('msg'), season: career.clock.year, week: career.clock.week, read: false, ...msg });
  if (career.inbox.length > MAX_INBOX_IN_MEMORY) career.inbox.length = MAX_INBOX_IN_MEMORY;
}
