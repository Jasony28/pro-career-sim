import { useEffect } from 'react';
import { Coins, X, Zap } from 'lucide-react';
import type { ActionCategory, ActionDef, PlannedAction, Position } from '../../store/types';
import { ACTION_CATEGORY_LABELS, ACTIONS } from '../../data/actions';
import { useGameStore } from '../../store/gameStore';
import { getPositionInfo } from '../../engine/progression';
import { learnablePositions } from '../../engine/training';
import { demandedRole, roleMastered } from '../../engine/tactics';
import { formatMoney } from '../../engine/finance';

const CATEGORIES: ActionCategory[] = ['training', 'recovery', 'relations', 'private'];

interface ActionPickerProps {
  slot: number;
  onClose: () => void;
}

/** Feuille de sélection d'une action pour un Point d'Action. */
export function ActionPicker({ slot, onClose }: ActionPickerProps) {
  const career = useGameStore((s) => s.career);
  const setPlannedAction = useGameStore((s) => s.setPlannedAction);
  const setSecondaryTarget = useGameStore((s) => s.setSecondaryTarget);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!career) return null;
  const { player } = career;
  const injured = player.injury !== null;
  const others = career.plannedActions.filter((a, i): a is PlannedAction => a !== null && i !== slot);
  const learnable = learnablePositions(player.position, player.secondaryPositions);

  const disabledReason = (a: ActionDef): string | null => {
    if (a.requires === 'healthy' && injured) return 'Indisponible : blessé';
    if (a.requires === 'injured' && !injured) return 'Uniquement en cas de blessure';
    if (a.oncePerWeek && others.some((o) => o.id === a.id)) return 'Déjà planifiée cette semaine';
    if (a.cost > career.finances.balance) return 'Fonds insuffisants';
    if (a.id === 'train_secondary' && learnable.length === 0) return 'Aucun poste à apprendre';
    if (a.id === 'train_role') {
      const role = demandedRole(career);
      if (!role) return 'Le système du coach ne demande aucun rôle à ton poste';
      if (roleMastered(career, role)) return 'Rôle déjà maîtrisé';
    }
    if (a.id === 'mentor_session' && !career.mentee) return 'Aucune pépite encadrée (dès 30 ans)';
    if (a.id === 'uefa_course' && player.age < 33) return 'Accessible dès 33 ans';
    if (a.id === 'uefa_course' && career.diplomas.level >= 4) return 'Licence UEFA Pro déjà obtenue';
    return null;
  };

  const choose = (a: ActionDef, param: Position | null = null): void => {
    setPlannedAction(slot, { id: a.id, param });
    if (param) setSecondaryTarget(param);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Choisir l'action ${slot + 1}`}
        className="pb-safe max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl scrollbar-thin sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-bold">Point d'Action {slot + 1}</h3>
          <button type="button" onClick={onClose} aria-label="Fermer" className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-4">
          {CATEGORIES.map((cat) => (
            <section key={cat}>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{ACTION_CATEGORY_LABELS[cat]}</h4>
              <ul className="grid gap-2 sm:grid-cols-2">
                {ACTIONS.filter((a) => a.category === cat).map((a) => {
                  const reason = disabledReason(a);
                  if (a.id === 'train_secondary' && !reason) {
                    return (
                      <li key={a.id} className="rounded-xl border border-slate-700 bg-slate-800/60 p-3 sm:col-span-2">
                        <p className="text-sm font-semibold">{a.name}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{a.description}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {learnable.map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => choose(a, p)}
                              className={`min-h-10 rounded-lg px-3 text-xs font-semibold ${
                                career.secondaryTarget === p ? 'bg-emerald-500 text-slate-950' : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                              }`}
                            >
                              {p} · {getPositionInfo(p).label} {player.secondaryProgress[p] ? `(${player.secondaryProgress[p]}%)` : ''}
                            </button>
                          ))}
                        </div>
                      </li>
                    );
                  }
                  return (
                    <li key={a.id}>
                      <button
                        type="button"
                        disabled={reason !== null}
                        onClick={() => choose(a)}
                        className="flex h-full min-h-16 w-full flex-col rounded-xl border border-slate-700 bg-slate-800/60 p-3 text-left transition-colors hover:border-emerald-500/60 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <span className="flex w-full items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{a.name}</span>
                          <span className="flex shrink-0 items-center gap-2 text-[11px]">
                            {a.energy !== 0 && (
                              <span className={`inline-flex items-center gap-0.5 ${a.energy > 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                                <Zap className="h-3 w-3" />
                                {a.energy > 0 ? '+' : ''}
                                {a.energy}
                              </span>
                            )}
                            {a.cost > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-slate-400">
                                <Coins className="h-3 w-3" />
                                {formatMoney(a.cost)}
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="mt-0.5 text-xs text-slate-400">{reason ?? a.description}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          <button type="button" onClick={() => { setPlannedAction(slot, null); onClose(); }} className="min-h-11 w-full rounded-xl text-sm text-slate-400 hover:bg-slate-800">
            Laisser ce Point d'Action vide
          </button>
        </div>
      </div>
    </div>
  );
}
