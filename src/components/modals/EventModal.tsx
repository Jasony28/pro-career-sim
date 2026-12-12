import { Flag, Megaphone, Newspaper, Repeat, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import type { PendingEvent } from '../../store/types';
import { useGameStore } from '../../store/gameStore';
import { Button } from '../ui/Button';

const STYLE: Record<PendingEvent['style'], { icon: ReactNode; label: string; border: string }> = {
  event: { icon: <Sparkles className="h-4 w-4" />, label: 'Événement', border: 'border-sky-500/50' },
  press: { icon: <Megaphone className="h-4 w-4" />, label: 'Conférence de presse', border: 'border-amber-400/60' },
  national: { icon: <Flag className="h-4 w-4" />, label: 'Sélection nationale', border: 'border-blue-500/60' },
  mercato: { icon: <Repeat className="h-4 w-4" />, label: 'Mercato', border: 'border-violet-500/60' },
};

/** Décision narrative bloquante : le joueur doit choisir avant de continuer. */
export function EventModal() {
  const event = useGameStore((s) => s.career?.pendingEvents[0] ?? null);
  const outcome = useGameStore((s) => s.eventOutcome);
  const blocked = useGameStore((s) => s.reports.length > 0 || s.liveMatch !== null || s.pendingWeek !== null);
  const resolve = useGameStore((s) => s.resolvePendingEvent);
  const dismiss = useGameStore((s) => s.dismissEventOutcome);

  if (blocked || (!event && !outcome)) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={outcome ? outcome.title : event?.title}
        className={`pb-safe max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border-2 bg-slate-900 p-5 shadow-2xl scrollbar-thin sm:rounded-2xl ${
          outcome ? 'border-emerald-500/50' : STYLE[event?.style ?? 'event'].border
        }`}
      >
        {outcome ? (
          <>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
              <Newspaper className="h-4 w-4" /> Conséquences
            </p>
            <h3 className="mt-1 text-xl font-bold">{outcome.title}</h3>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-200">{outcome.text}</p>
            <Button block className="mt-5" onClick={dismiss}>
              Continuer
            </Button>
          </>
        ) : event ? (
          <>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              {STYLE[event.style].icon} {STYLE[event.style].label} · {event.from}
            </p>
            <h3 className="mt-1 text-xl font-bold">{event.title}</h3>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-300">{event.body}</p>
            <div className="mt-4 space-y-2">
              {event.options.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => resolve(event.uid, o.id)}
                  className="flex min-h-14 w-full flex-col items-start rounded-xl border border-white/10 bg-slate-900/90 px-4 py-3 text-left transition-colors hover:border-emerald-400 active:scale-[0.99]"
                >
                  <span className="font-semibold">{o.label}</span>
                  {o.hint && <span className="mt-0.5 text-xs text-slate-400">{o.hint}</span>}
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
