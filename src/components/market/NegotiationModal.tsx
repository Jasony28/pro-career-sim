import { useEffect, useState } from 'react';
import { Handshake, X } from 'lucide-react';
import type { ContractRole, OfferTerms } from '../../store/types';
import { useGameStore } from '../../store/gameStore';
import { getClub } from '../../data/clubs';
import { ROLE_ORDER } from '../../engine/mercato';
import { formatMoney } from '../../engine/finance';
import { roundMoney } from '../../engine/transferEngine';
import { ClubCrest } from '../ui/ClubCrest';
import { Button } from '../ui/Button';

function patienceColor(p: number): string {
  if (p > 60) return 'bg-emerald-500';
  if (p > 30) return 'bg-amber-400';
  return 'bg-red-500';
}

/** Table de négociation : demandes du joueur, contre-propositions du club, jauge de patience. */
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

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Négociation avec ${club.name}`}
        className="pb-safe max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl scrollbar-thin sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center gap-3">
          <ClubCrest club={club} size={44} />
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-wide text-slate-400">{offer.kind === 'extension' ? 'Prolongation' : isLoan ? 'Prêt' : 'Transfert'}</p>
            <h3 className="truncate text-lg font-bold">{club.name}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="mt-4">
          <div className="mb-1 flex justify-between text-xs text-slate-400">
            <span>Patience du club</span>
            <span className="tabular-nums">{Math.round(offer.patience)} %</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-slate-700">
            <div className={`h-full transition-all ${patienceColor(offer.patience)}`} style={{ width: `${offer.patience}%` }} />
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Chaque demande excessive entame la patience. À zéro, le club quitte la table.</p>
        </div>

        <div className="mt-4 rounded-xl bg-slate-800/70 p-3 text-sm">
          <p className="text-xs font-semibold uppercase text-slate-400">Proposition actuelle du club</p>
          {offer.fee > 0 && <p className="mt-1">Indemnité : <strong>{formatMoney(offer.fee)}</strong></p>}
          <p>Salaire : <strong>{formatMoney(base.weeklyWage)}</strong> / semaine · {base.years} an{base.years > 1 ? 's' : ''}</p>
          {!isLoan && <p>Prime à la signature : <strong>{formatMoney(base.signingBonus)}</strong></p>}
          <p>Rôle : <strong>{base.role}</strong>{base.releaseClause ? ` · Clause ${formatMoney(base.releaseClause)}` : ''}</p>
        </div>

        {!closed && !isLoan && (
          <div className="mt-4 space-y-4">
            <p className="text-xs font-semibold uppercase text-slate-400">Tes demandes</p>
            <label className="block text-sm">
              <span className="flex justify-between">
                <span>Salaire hebdomadaire</span>
                <strong className="tabular-nums">{formatMoney(ask.weeklyWage)}</strong>
              </span>
              <input
                type="range"
                min={roundMoney(base.weeklyWage * 0.8)}
                max={roundMoney(base.weeklyWage * 2)}
                step={Math.max(50, roundMoney(base.weeklyWage * 0.02))}
                value={ask.weeklyWage}
                onChange={(e) => set('weeklyWage', Number(e.target.value))}
                className="mt-2 w-full accent-emerald-500"
              />
            </label>
            <label className="block text-sm">
              <span className="flex justify-between">
                <span>Prime à la signature</span>
                <strong className="tabular-nums">{formatMoney(ask.signingBonus)}</strong>
              </span>
              <input
                type="range"
                min={0}
                max={roundMoney(Math.max(base.signingBonus, 10_000) * 3)}
                step={Math.max(500, roundMoney(base.signingBonus * 0.05))}
                value={ask.signingBonus}
                onChange={(e) => set('signingBonus', Number(e.target.value))}
                className="mt-2 w-full accent-emerald-500"
              />
            </label>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <label className="block">
                <span>Durée</span>
                <select value={ask.years} onChange={(e) => set('years', Number(e.target.value))} className="mt-1 min-h-11 w-full rounded-lg border border-slate-700 bg-slate-800 px-2">
                  {[1, 2, 3, 4, 5].map((y) => (
                    <option key={y} value={y}>
                      {y} an{y > 1 ? 's' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span>Rôle exigé</span>
                <select value={ask.role} onChange={(e) => set('role', e.target.value as ContractRole)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-700 bg-slate-800 px-2">
                  {ROLE_ORDER.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={ask.releaseClause !== null}
                onChange={(e) => set('releaseClause', e.target.checked ? roundMoney(offer.fee > 0 ? offer.fee * 1.5 : base.weeklyWage * 400) : null)}
                className="h-5 w-5 accent-emerald-500"
              />
              <span>Exiger une clause libératoire</span>
            </label>
            {ask.releaseClause !== null && (
              <label className="block text-sm">
                <span className="flex justify-between">
                  <span>Montant de la clause</span>
                  <strong className="tabular-nums">{formatMoney(ask.releaseClause)}</strong>
                </span>
                <input
                  type="range"
                  min={roundMoney(Math.max(1_000_000, (offer.fee || base.weeklyWage * 300) * 0.5))}
                  max={roundMoney(Math.max(5_000_000, (offer.fee || base.weeklyWage * 300) * 5))}
                  step={100_000}
                  value={ask.releaseClause}
                  onChange={(e) => set('releaseClause', Number(e.target.value))}
                  className="mt-2 w-full accent-emerald-500"
                />
                <span className="text-[11px] text-slate-500">Plus elle est basse, plus il sera facile de partir… et plus le club rechignera.</span>
              </label>
            )}
          </div>
        )}

        {message && <p className="mt-4 rounded-lg bg-sky-500/10 p-3 text-sm text-sky-200">{message}</p>}
        {offer.log.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs text-slate-400">
            {offer.log.slice(-4).map((l, i) => (
              <li key={i}>• {l}</li>
            ))}
          </ul>
        )}

        {closed ? (
          <p className="mt-4 rounded-lg bg-slate-800 p-3 text-sm text-slate-300">
            {offer.status === 'refused' ? 'Les discussions sont terminées.' : offer.status === 'blocked' ? 'Accord trouvé, mais ton club bloque le transfert.' : 'Cette offre n\'est plus active.'}
          </p>
        ) : (
          <div className="mt-5 grid gap-2 sm:grid-cols-3">
            {!isLoan && (
              <Button variant="secondary" icon={<Handshake className="h-4 w-4" />} onClick={() => setMessage(negotiateOffer(offer.id, ask))}>
                Proposer
              </Button>
            )}
            <Button
              onClick={() => {
                acceptOffer(offer.id);
                onClose();
              }}
            >
              Accepter l'offre
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                rejectOffer(offer.id);
                onClose();
              }}
            >
              Refuser
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
