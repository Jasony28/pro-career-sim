import { useEffect, type ReactNode } from 'react';
import { CheckCircle2, CircleAlert, Circle, TrendingUp, X } from 'lucide-react';
import type { AttributeKey, ReportTone, WeekReport } from '../../store/types';
import { useGameStore } from '../../store/gameStore';
import { findClub } from '../../data/clubs';
import { findNation } from '../../data/nations';
import { attributeLabel } from '../../engine/progression';
import { formatMoney } from '../../engine/finance';
import { Button } from '../ui/Button';

const TONE_ICON: Record<ReportTone, ReactNode> = {
  good: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />,
  bad: <CircleAlert className="h-4 w-4 shrink-0 text-rose-400" />,
  neutral: <Circle className="h-4 w-4 shrink-0 text-slate-500" />,
};

function ReportBlock({ report, position }: { report: WeekReport; position: Parameters<typeof attributeLabel>[1] }) {
  const gains = (Object.entries(report.gains) as Array<[AttributeKey, number]>).filter(([, v]) => v >= 0.05).sort((a, b) => b[1] - a[1]);
  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Semaine {report.week}</p>
      {report.matches.length > 0 && (
        <ul className="space-y-2">
          {report.matches.map((m) => {
            const oppName = findClub(m.opponentId)?.name ?? findNation(m.opponentId)?.name ?? m.opponentId;
            const r = m.result;
            const won = r.goalsFor > r.goalsAgainst || r.penalties === 'won';
            const lost = r.goalsFor < r.goalsAgainst || r.penalties === 'lost';
            return (
              <li key={m.fixtureId} className="rounded-xl bg-slate-800 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-400">{m.label}</span>
                  <span className={`rounded px-2 py-0.5 text-xs font-bold ${won ? 'bg-emerald-500 text-slate-950' : lost ? 'bg-rose-500 text-white' : 'bg-slate-600'}`}>
                    {won ? 'V' : lost ? 'D' : 'N'}
                  </span>
                </div>
                <p className="mt-1 font-semibold">
                  {m.home ? 'vs' : '@'} {oppName} · {r.goalsFor}–{r.goalsAgainst}
                  {r.penalties && <span className="text-xs text-slate-400"> (t.a.b. {r.penalties === 'won' ? 'gagnés' : 'perdus'})</span>}
                </p>
                {r.played ? (
                  <p className="mt-1 text-xs text-slate-300">
                    {r.started ? 'Titulaire' : 'Entré en jeu'} · {r.minutes}' · Note <strong className="text-white">{r.rating?.toFixed(1)}</strong>
                    {r.goals > 0 && ` · ${r.goals} but${r.goals > 1 ? 's' : ''}`}
                    {r.assists > 0 && ` · ${r.assists} passe${r.assists > 1 ? 's' : ''} D`}
                    {r.yellow && ' · 🟨'}
                    {r.red && ' · 🟥'}
                    {r.motm && ' · ⭐ Homme du match'}
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-slate-500">{r.absence}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {report.actions.length > 0 && (
        <ul className="space-y-1.5">
          {report.actions.map((a, i) => (
            <li key={i} className="flex gap-2 text-sm">
              {TONE_ICON[a.tone]}
              <span>
                <strong className="text-slate-200">{a.label}</strong> <span className="text-slate-400">— {a.outcome}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {report.events.length > 0 && (
        <ul className="space-y-1.5">
          {report.events.map((e, i) => (
            <li key={i} className="flex gap-2 text-sm">
              {TONE_ICON[e.tone]}
              <span className={e.tone === 'good' ? 'text-emerald-200' : e.tone === 'bad' ? 'text-rose-200' : 'text-slate-300'}>{e.text}</span>
            </li>
          ))}
        </ul>
      )}
      {gains.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
          <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
          {gains.slice(0, 6).map(([k, v]) => (
            <span key={k}>
              {attributeLabel(k, position)} <span className="text-emerald-400">+{v.toFixed(2)}</span>
            </span>
          ))}
        </p>
      )}
      <p className="text-xs text-slate-500">
        Énergie {report.energyBefore} → {report.energyAfter} · Revenu net {formatMoney(report.net)}
        {report.bonuses > 0 && ` · Primes ${formatMoney(report.bonuses)}`}
      </p>
    </div>
  );
}

/** Bilan de la (ou des) semaine(s) écoulée(s). */
export function WeekReportModal() {
  const reports = useGameStore((s) => s.reports);
  const dismiss = useGameStore((s) => s.dismissReports);
  const position = useGameStore((s) => s.career?.player.position ?? 'BU');
  const open = reports.length > 0;
  // Échap / bouton retour Android : fermer le bilan.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, dismiss]);
  if (reports.length === 0) return null;
  const last = reports[reports.length - 1];
  const shown = reports.length > 4 ? reports.slice(-4) : reports;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4" onClick={dismiss}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Bilan de la semaine"
        className="pb-safe max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/10 bg-slate-900 p-4 shadow-2xl scrollbar-thin sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-bold">
            {reports.length > 1 ? `Bilan de ${reports.length} semaines` : `Bilan de la semaine ${last?.week}`}
          </h3>
          <button type="button" onClick={dismiss} aria-label="Fermer" className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
        </div>
        {reports.length > shown.length && (
          <p className="mb-3 text-xs text-slate-500">{reports.length - shown.length} semaine(s) précédente(s) sans événement majeur masquée(s).</p>
        )}
        <div className="space-y-5 divide-y divide-slate-800">
          {shown.map((r) => (
            <div key={`${r.season}-${r.week}`} className="pt-4 first:pt-0">
              <ReportBlock report={r} position={position} />
            </div>
          ))}
        </div>
        <Button block className="mt-4" onClick={dismiss}>
          Continuer
        </Button>
      </div>
    </div>
  );
}
