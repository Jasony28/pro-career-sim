import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Building2, CheckCircle2, Circle, CircleAlert, Crown, Flag, Megaphone, Sparkles, Trophy, Users, X } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import type { AfterCareerState, Career, CoachEvent, CoachWeekSummary } from '../../store/types';
import { getClub } from '../../data/clubs';
import { PHILOSOPHIES } from '../../data/coach';
import { answerCoachEvent, setPhilosophy } from '../../engine/coachCareer';
import { Button } from '../ui/Button';
import { ClubCrest } from '../ui/ClubCrest';
import { useUiStore } from '../layout/uiStore';

/** Le bouton « semaine suivante » est-il bloqué par une décision d'entraîneur ? */
export function coachBlocked(ac: AfterCareerState): boolean {
  const coach = ac.coach;
  return ac.mode === 'coach' && !!coach && !ac.unemployed && (!!coach.event || !!coach.live || coach.philosophy === null);
}

const EVENT_STYLE: Record<string, { icon: ReactNode; label: string; border: string }> = {
  press: { icon: <Megaphone className="h-4 w-4" />, label: 'Conférence de presse', border: 'border-amber-400/60' },
  rival: { icon: <Megaphone className="h-4 w-4" />, label: 'Médias', border: 'border-amber-400/60' },
  national: { icon: <Flag className="h-4 w-4" />, label: 'Fédération', border: 'border-blue-500/60' },
  captain: { icon: <Crown className="h-4 w-4" />, label: 'Vestiaire', border: 'border-amber-400/60' },
  academy: { icon: <Sparkles className="h-4 w-4" />, label: 'Centre de formation', border: 'border-sky-500/50' },
  board: { icon: <Building2 className="h-4 w-4" />, label: 'Direction', border: 'border-violet-500/60' },
  offer: { icon: <Trophy className="h-4 w-4" />, label: 'Mercato', border: 'border-violet-500/60' },
};

function Modal({ border, label, children }: { border: string; label: string; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4">
      <div role="dialog" aria-modal="true" aria-label={label} className={`pb-safe animate-sheet-up max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border-2 bg-slate-900 p-5 shadow-2xl scrollbar-thin sm:rounded-2xl ${border}`}>
        {children}
      </div>
    </div>
  );
}

function PhilosophyPicker() {
  const act = useGameStore((s) => s.afterCareerAct);
  return (
    <Modal border="border-emerald-500/50" label="Choisis ta philosophie de jeu">
      <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">Ta signature</p>
      <h3 className="mt-1 text-xl font-bold">Quelle sera ta philosophie de jeu ?</h3>
      <p className="mt-2 text-sm text-slate-400">Elle influence tes matchs, ton entraînement et tes objectifs. Tu pourras en changer plus tard, au prix de la cohésion du groupe.</p>
      <ul className="mt-4 space-y-2">
        {PHILOSOPHIES.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => act((c) => setPhilosophy(c, p.id))} className="flex min-h-14 w-full flex-col items-start rounded-xl border border-white/10 bg-slate-900/90 px-4 py-3 text-left transition-colors hover:border-emerald-400 active:scale-[0.99]">
              <span className="font-semibold">{p.label}</span>
              <span className="text-xs italic text-emerald-200">« {p.tagline} »</span>
              <span className="mt-0.5 text-xs text-slate-400">{p.description}</span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

function EventDialog({ event }: { event: CoachEvent }) {
  const act = useGameStore((s) => s.afterCareerAct);
  const style = EVENT_STYLE[event.kind] ?? { icon: <Users className="h-4 w-4" />, label: 'Vestiaire & coulisses', border: 'border-sky-500/50' };
  const club = event.clubId ? getClub(event.clubId) : null;
  return (
    <Modal border={style.border} label={event.title}>
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
        {style.icon} {style.label}
      </p>
      <div className="mt-1 flex items-start gap-3">
        <h3 className="min-w-0 flex-1 text-xl font-bold">{event.title}</h3>
        {club && <ClubCrest club={club} size={36} />}
      </div>
      <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-300">{event.text}</p>
      <div className="mt-4 space-y-2">
        {event.options.map((o) => (
          <button key={o.id} type="button" onClick={() => act((c, rng) => answerCoachEvent(c, o.id, rng))} className="flex min-h-14 w-full flex-col items-start rounded-xl border border-white/10 bg-slate-900/90 px-4 py-3 text-left transition-colors hover:border-emerald-400 active:scale-[0.99]">
            <span className="font-semibold">{o.label}</span>
            <span className="text-xs text-slate-400">{o.hint}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

const TONE_ICON = {
  good: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />,
  bad: <CircleAlert className="h-4 w-4 shrink-0 text-rose-400" />,
  neutral: <Circle className="h-4 w-4 shrink-0 text-slate-500" />,
};

function WeekReport({ summary, onClose }: { summary: CoachWeekSummary; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  // Les lignes de match sont déjà affichées en cartes.
  const notes = summary.notes.filter((n) => !/^J\d+ :/.test(n.text) && !summary.matches.some((m) => n.text.startsWith(m.competition)));
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Bilan de la semaine" onClick={(e) => e.stopPropagation()} className="pb-safe animate-sheet-up flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-3xl border border-white/10 bg-slate-900 shadow-2xl sm:rounded-3xl">
        <header className="flex shrink-0 items-center justify-between gap-2 px-4 pb-2 pt-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{summary.seasonEnd ? `Fin de saison ${summary.year}` : `Semaine ${summary.week}`}</p>
            <h3 className="text-base font-semibold">{summary.seasonEnd ? 'Bilan de la saison' : 'Bilan de la semaine'}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="scrollbar-thin min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-4">
          {summary.matches.length > 0 && (
            <ul className="space-y-2">
              {summary.matches.map((m, i) => {
                const won = m.myGoals > m.oppGoals || m.pens?.startsWith('gagnés');
                const lost = m.myGoals < m.oppGoals || m.pens?.startsWith('perdus');
                return (
                  <li key={i} className="rounded-xl bg-slate-800 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-slate-400">
                        {m.competition}
                        {m.live ? ' · joué en direct' : ''}
                      </span>
                      <span className={`rounded px-2 py-0.5 text-xs font-bold ${won ? 'bg-emerald-500 text-slate-950' : lost ? 'bg-rose-500 text-white' : 'bg-slate-600'}`}>{won ? 'V' : lost ? 'D' : 'N'}</span>
                    </div>
                    <p className="mt-1 flex items-center gap-2 font-semibold">
                      <ClubCrest club={getClub(m.opponentId)} size={22} />
                      <span className="min-w-0 truncate">
                        {m.home ? 'vs' : '@'} {getClub(m.opponentId).name} · {m.myGoals}–{m.oppGoals}
                      </span>
                      {m.pens && <span className="shrink-0 text-xs font-normal text-slate-400">(t.a.b. {m.pens})</span>}
                    </p>
                    {m.scorers.length > 0 && <p className="mt-1 text-xs text-slate-300">⚽ {m.scorers.join(', ')}</p>}
                  </li>
                );
              })}
            </ul>
          )}
          {notes.length > 0 ? (
            <ul className="space-y-1.5">
              {notes.slice(0, 40).map((n, i) => (
                <li key={i} className="flex gap-2 text-sm">
                  {TONE_ICON[n.tone]}
                  <span className={n.tone === 'good' ? 'text-emerald-200' : n.tone === 'bad' ? 'text-rose-200' : 'text-slate-300'}>{n.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            summary.matches.length === 0 && <p className="text-sm text-slate-400">Semaine calme : le groupe a travaillé à l'entraînement.</p>
          )}
        </div>
        <footer className="shrink-0 border-t border-white/10 p-3">
          <Button block onClick={onClose}>
            Continuer
          </Button>
        </footer>
      </div>
    </div>
  );
}

/** Fenêtres de l'entraîneur : philosophie, décisions du vestiaire, bilan de la semaine. */
export function CoachDialogs({ career, ac }: { career: Career; ac: AfterCareerState }) {
  const reportOpen = useUiStore((s) => s.coachReport);
  const setReport = useUiStore((s) => s.setCoachReport);
  const coach = ac.coach;
  if (!coach || coach.live) return null;
  if (reportOpen && coach.lastWeek) return <WeekReport summary={coach.lastWeek} onClose={() => setReport(false)} />;
  if (career.pendingEvents.length > 0) return null;
  if (!ac.club || ac.unemployed) return null;
  if (coach.philosophy === null) return <PhilosophyPicker />;
  if (coach.event) return <EventDialog event={coach.event} />;
  return null;
}
