import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, Handshake, Minus, Plus } from 'lucide-react';
import type { OfferTerms } from '../../store/types';
import { useGameStore } from '../../store/gameStore';
import { getClub } from '../../data/clubs';
import { defaultBonuses, ROLE_ORDER } from '../../engine/mercato';
import { formatMoney } from '../../engine/finance';
import { roundMoney } from '../../engine/transferEngine';
import { ClubCrest } from '../ui/ClubCrest';
import { Button } from '../ui/Button';
import { StatBar, toneFor } from '../ui/StatBar';

interface StepperProps {
  label: string;
  display: ReactNode;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  /** Valeur de référence du club (affichée en sous-titre). */
  reference?: ReactNode;
  slider?: boolean;
}

/** Réglage tactile : boutons − / + (44px) et curseur optionnel. */
function Stepper({ label, display, value, min, max, step, onChange, reference, slider = true }: StepperProps) {
  const clampV = (v: number): number => Math.max(min, Math.min(max, v));
  return (
    <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</p>
          {reference && <p className="truncate text-[11px] text-slate-500">Club : {reference}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" aria-label={`Diminuer ${label}`} onClick={() => onChange(clampV(value - step))} disabled={value <= min} className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-30">
            <Minus className="h-4 w-4" />
          </button>
          <span className="min-w-[6.5rem] text-center text-sm font-semibold tabular-nums">{display}</span>
          <button type="button" aria-label={`Augmenter ${label}`} onClick={() => onChange(clampV(value + step))} disabled={value >= max} className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-30">
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>
      {slider && (
        <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} className="mt-2 w-full accent-emerald-500" />
      )}
    </div>
  );
}

/**
 * Table de négociation interactive : jauge de patience, réglages −/+, actions.
 * Mobile : plein écran avec boutons fixés en bas. PC : panneau intégré (remplace la liste des offres).
 */
export function NegotiationModal({ offerId, onClose }: { offerId: string; onClose: () => void }) {
  const offer = useGameStore((s) => s.career?.offers.find((o) => o.id === offerId) ?? null);
  const negotiateOffer = useGameStore((s) => s.negotiateOffer);
  const acceptOffer = useGameStore((s) => s.acceptOffer);
  const rejectOffer = useGameStore((s) => s.rejectOffer);
  const [ask, setAsk] = useState<OfferTerms | null>(offer ? { ...offer.terms } : null);
  const [message, setMessage] = useState<string>('');

  useEffect(() => {
    if (offer && offer.status === 'open') setAsk({ ...offer.terms });
  }, [offer?.rounds]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!offer || !ask) return null;
  const club = getClub(offer.clubId);
  const closed = offer.status !== 'open';
  const isLoan = offer.kind === 'loan';
  const base = offer.terms;
  const set = <K extends keyof OfferTerms>(key: K, value: OfferTerms[K]): void => setAsk({ ...ask, [key]: value });
  const roleIdx = ROLE_ORDER.indexOf(ask.role);
  const clauseBase = offer.fee || base.weeklyWage * 300;
  const wageStep = Math.max(50, roundMoney(base.weeklyWage * 0.02));
  const bonusStep = Math.max(500, roundMoney(base.signingBonus * 0.05));
  const baseBonuses = base.bonuses ?? defaultBonuses(base.weeklyWage);
  const askBonuses = ask.bonuses ?? baseBonuses;
  const setPerf = (key: 'goal' | 'assist' | 'cleanSheet', v: number): void => set('bonuses', { ...askBonuses, [key]: v });
  const perfSteppers: Array<{ key: 'goal' | 'assist' | 'cleanSheet'; label: string }> = [
    { key: 'goal', label: 'Prime par but' },
    { key: 'assist', label: 'Prime par passe D' },
    { key: 'cleanSheet', label: 'Prime clean sheet' },
  ];

  return (
    <section
      role="dialog"
      aria-label={`Négociation avec ${club.name}`}
      className="pt-safe fixed inset-0 z-50 flex flex-col bg-slate-950 lg:static lg:z-auto lg:rounded-2xl lg:border lg:border-white/10 lg:bg-slate-900/90 lg:pt-0"
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-white/10 p-3 lg:p-4">
        <button type="button" onClick={onClose} aria-label="Retour aux offres" className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 hover:text-white">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <ClubCrest club={club} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-wider text-slate-400">Négociation · {offer.kind === 'extension' ? 'Prolongation' : isLoan ? 'Prêt' : 'Transfert'}</p>
          <h3 className="truncate text-lg font-semibold">{club.name}</h3>
        </div>
      </header>

      <div className="scrollbar-thin min-h-0 flex-1 space-y-3 overflow-y-auto p-3 lg:p-4">
        <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
          <StatBar label="Patience du club" value={offer.patience} tone={toneFor(offer.patience)} display={`${Math.round(offer.patience)} %`} />
          <p className="mt-1 text-[11px] text-slate-500">Chaque demande excessive entame la patience. À zéro, le club quitte la table.</p>
        </div>

        <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {offer.fee > 0 && (
            <div className="rounded-xl bg-slate-950/60 p-2.5">
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Indemnité</p>
              <p className="font-semibold tabular-nums">{formatMoney(offer.fee)}</p>
            </div>
          )}
          <div className="rounded-xl bg-slate-950/60 p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">Salaire club</p>
            <p className="font-semibold tabular-nums">{formatMoney(base.weeklyWage)}/sem.</p>
          </div>
          <div className="rounded-xl bg-slate-950/60 p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">Durée</p>
            <p className="font-semibold tabular-nums">
              {base.years} an{base.years > 1 ? 's' : ''}
            </p>
          </div>
          <div className="rounded-xl bg-slate-950/60 p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">Rôle promis</p>
            <p className="truncate font-semibold">{base.role}</p>
          </div>
        </div>

        {!closed && !isLoan && (
          <>
            <p className="pt-1 text-xs font-semibold uppercase tracking-wider text-slate-400">Tes demandes</p>
            <Stepper
              label="Salaire / semaine"
              display={formatMoney(ask.weeklyWage)}
              reference={formatMoney(base.weeklyWage)}
              value={ask.weeklyWage}
              min={roundMoney(base.weeklyWage * 0.8)}
              max={roundMoney(base.weeklyWage * 2)}
              step={wageStep}
              onChange={(v) => set('weeklyWage', v)}
            />
            <Stepper label="Durée" display={`${ask.years} an${ask.years > 1 ? 's' : ''}`} value={ask.years} min={1} max={5} step={1} slider={false} onChange={(v) => set('years', v)} />
            <Stepper
              label="Prime à la signature"
              display={formatMoney(ask.signingBonus)}
              reference={formatMoney(base.signingBonus)}
              value={ask.signingBonus}
              min={0}
              max={roundMoney(Math.max(base.signingBonus, 10_000) * 3)}
              step={bonusStep}
              onChange={(v) => set('signingBonus', v)}
            />
            <Stepper
              label="Rôle garanti"
              display={ask.role}
              value={roleIdx}
              min={0}
              max={ROLE_ORDER.length - 1}
              step={1}
              slider={false}
              onChange={(v) => set('role', ROLE_ORDER[v] ?? ask.role)}
            />
            <p className="pt-1 text-xs font-semibold uppercase tracking-wider text-slate-400">Primes de performance</p>
            {perfSteppers.map(({ key, label }) => (
              <Stepper
                key={key}
                label={label}
                display={formatMoney(askBonuses[key])}
                reference={formatMoney(baseBonuses[key])}
                value={askBonuses[key]}
                min={roundMoney(baseBonuses[key] * 0.5)}
                max={roundMoney(baseBonuses[key] * 4)}
                step={Math.max(50, roundMoney(baseBonuses[key] * 0.1))}
                slider={false}
                onChange={(v) => setPerf(key, v)}
              />
            ))}
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
              <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Clause libératoire</span>
                <input
                  type="checkbox"
                  checked={ask.releaseClause !== null}
                  onChange={(e) => set('releaseClause', e.target.checked ? roundMoney(offer.fee > 0 ? offer.fee * 1.5 : base.weeklyWage * 400) : null)}
                  className="h-5 w-5 accent-emerald-500"
                />
              </label>
              {ask.releaseClause !== null && (
                <>
                  <Stepper
                    label="Montant"
                    display={formatMoney(ask.releaseClause)}
                    value={ask.releaseClause}
                    min={roundMoney(Math.max(1_000_000, clauseBase * 0.5))}
                    max={roundMoney(Math.max(5_000_000, clauseBase * 5))}
                    step={100_000}
                    onChange={(v) => set('releaseClause', v)}
                  />
                  <p className="mt-1 text-[11px] text-slate-500">Plus elle est basse, plus il sera facile de partir… et plus le club rechignera.</p>
                </>
              )}
            </div>
          </>
        )}

        {message && <p className="rounded-xl bg-sky-500/10 p-3 text-sm text-sky-200">{message}</p>}
        {offer.log.length > 0 && (
          <ul className="space-y-1 text-xs text-slate-400">
            {offer.log.slice(-4).map((l, i) => (
              <li key={i}>• {l}</li>
            ))}
          </ul>
        )}
        {closed && (
          <p className="rounded-xl bg-slate-800 p-3 text-sm text-slate-300">
            {offer.status === 'refused' ? 'Les discussions sont terminées.' : offer.status === 'blocked' ? 'Accord trouvé, mais ton club bloque le transfert.' : "Cette offre n'est plus active."}
          </p>
        )}
      </div>

      {!closed && (
        <footer className="pb-safe shrink-0 border-t border-white/10 p-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {!isLoan && (
              <Button variant="secondary" className="col-span-2 sm:col-span-1" icon={<Handshake className="h-4 w-4" />} onClick={() => setMessage(negotiateOffer(offer.id, ask))}>
                Soumettre l'offre
              </Button>
            )}
            <Button
              onClick={() => {
                acceptOffer(offer.id);
                onClose();
              }}
            >
              Accepter
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                rejectOffer(offer.id);
                onClose();
              }}
            >
              Rompre
            </Button>
          </div>
        </footer>
      )}
    </section>
  );
}
