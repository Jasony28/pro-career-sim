import { useState } from 'react';
import { CheckCheck, ChevronDown, Mail, MailOpen, Trash2 } from 'lucide-react';
import type { InboxCategory } from '../../store/types';
import { useGameStore } from '../../store/gameStore';
import { Card, EmptyState } from '../ui/Card';

const CATEGORY_STYLES: Record<InboxCategory, string> = {
  club: 'bg-sky-500/15 text-sky-300',
  coach: 'bg-emerald-500/15 text-emerald-300',
  agent: 'bg-violet-500/15 text-violet-300',
  médias: 'bg-amber-500/15 text-amber-300',
  finances: 'bg-lime-500/15 text-lime-300',
  sélection: 'bg-blue-500/15 text-blue-300',
  système: 'bg-slate-600/50 text-slate-300',
};

/** Boîte de réception : messages du club, du coach, de l'agent, des médias… */
export function Inbox({ limit, scroll, fill }: { limit?: number; scroll?: boolean; fill?: boolean }) {
  const inbox = useGameStore((s) => s.career?.inbox ?? []);
  const markRead = useGameStore((s) => s.markMessageRead);
  const markAllRead = useGameStore((s) => s.markAllRead);
  const deleteMessage = useGameStore((s) => s.deleteMessage);
  const [openId, setOpenId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const unread = inbox.filter((m) => !m.read).length;
  const visible = limit && !showAll ? inbox.slice(0, limit) : inbox;

  const toggle = (id: string): void => {
    setOpenId((cur) => (cur === id ? null : id));
    markRead(id);
  };

  return (
    <Card
      fill={fill}
      title={`Actualités${unread > 0 ? ` (${unread})` : ''}`}
      icon={<Mail className="h-4 w-4" />}
      action={
        unread > 0 && (
          <button type="button" onClick={markAllRead} className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs text-slate-400 hover:bg-slate-700 hover:text-slate-100">
            <CheckCheck className="h-4 w-4" /> Tout lire
          </button>
        )
      }
    >
      {inbox.length === 0 ? (
        <EmptyState icon={<MailOpen className="h-6 w-6" />} title="Aucun message" />
      ) : (
        <ul className={`divide-y divide-white/5 ${scroll ? 'scrollbar-thin lg:max-h-[calc(100vh-12rem)] lg:overflow-y-auto lg:pr-1' : ''}`}>
          {visible.map((m) => {
            const open = openId === m.id;
            return (
              <li key={m.id}>
                <button type="button" onClick={() => toggle(m.id)} className="flex min-h-12 w-full items-start gap-3 py-2.5 text-left" aria-expanded={open}>
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${m.read ? 'bg-transparent' : 'bg-emerald-400'}`} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${CATEGORY_STYLES[m.category]}`}>{m.category}</span>
                      <span className="truncate text-xs text-slate-500">{m.from}</span>
                    </span>
                    <span className={`mt-0.5 block truncate text-sm ${m.read ? 'text-slate-300' : 'font-semibold text-white'}`}>{m.subject}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-slate-500">S{m.week}</span>
                  <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && (
                  <div className="mb-3 ml-5 rounded-xl bg-slate-950/60 p-3">
                    <p className="whitespace-pre-line text-sm leading-relaxed text-slate-300">{m.body}</p>
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => deleteMessage(m.id)}
                        className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Supprimer
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {limit && inbox.length > limit && (
        <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 min-h-11 w-full rounded-lg text-xs text-slate-400 hover:bg-slate-700/50">
          {showAll ? 'Réduire' : `Voir les ${inbox.length} messages`}
        </button>
      )}
    </Card>
  );
}
