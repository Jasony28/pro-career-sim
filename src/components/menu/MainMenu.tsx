import { useRef, useState } from 'react';
import { Braces, AlertTriangle, Download, Play, Plus, Trash2, Upload } from 'lucide-react';
import type { SlotSummary } from '../../store/types';
import { useGameStore } from '../../store/gameStore';
import { lastUsedSlot } from '../../store/saveManager';
import { findClub } from '../../data/clubs';
import { genColorClass } from '../../engine/progression';
import { Button } from '../ui/Button';
import { ClubCrest } from '../ui/ClubCrest';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { InstallPWAButton, OfflineBadge } from '../layout/InstallPWA';
import { CloudAccount } from './CloudAccount';
import { LeagueMenu } from './LeagueMenu';

function SlotCard({ summary, onDelete, onImport }: { summary: SlotSummary; onDelete: () => void; onImport: () => void }) {
  const loadCareer = useGameStore((s) => s.loadCareer);
  const startCreation = useGameStore((s) => s.startCreation);
  const exportSlot = useGameStore((s) => s.exportSlot);
  const club = findClub(summary.clubId);

  if (summary.empty) {
    return (
      <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-white/10 bg-slate-800/40 p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Emplacement {summary.slot}</p>
        <p className="text-sm text-slate-400">Emplacement libre</p>
        <div className="mt-auto flex gap-2">
          <Button block icon={<Plus className="h-4 w-4" />} onClick={() => startCreation(summary.slot)}>
            Nouvelle carrière
          </Button>
          <Button variant="secondary" aria-label="Importer une sauvegarde" icon={<Upload className="h-4 w-4" />} onClick={onImport} />
        </div>
      </div>
    );
  }

  if (summary.corrupted) {
    return (
      <div className="flex flex-col gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/5 p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Emplacement {summary.slot}</p>
        <p className="flex items-center gap-2 text-sm text-rose-300">
          <AlertTriangle className="h-4 w-4" /> Sauvegarde illisible ou corrompue.
        </p>
        <div className="mt-auto flex gap-2">
          <Button variant="danger" block icon={<Trash2 className="h-4 w-4" />} onClick={onDelete}>
            Effacer
          </Button>
          <Button variant="secondary" aria-label="Importer une sauvegarde" icon={<Upload className="h-4 w-4" />} onClick={onImport} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-slate-900/90 p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Emplacement {summary.slot}</p>
        <p className="text-[11px] text-slate-500">{summary.sizeKb} Ko</p>
      </div>
      <div className="flex items-center gap-3">
        {club && <ClubCrest club={club} size={40} />}
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{summary.playerName}</p>
          <p className="truncate text-xs text-slate-400">
            {summary.position} · {summary.age} ans · {club?.name}
          </p>
        </div>
        <span className={`text-2xl font-black ${genColorClass(summary.gen ?? 0)}`}>{summary.gen}</span>
      </div>
      <p className="text-xs text-slate-500">
        Saison {summary.seasonLabel} · Semaine {summary.week}
        {summary.savedAt && <> · {new Date(summary.savedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</>}
      </p>
      <div className="mt-auto flex gap-2">
        <Button block icon={<Play className="h-4 w-4" />} onClick={() => loadCareer(summary.slot)}>
          Continuer
        </Button>
        <Button variant="secondary" aria-label="Exporter" icon={<Download className="h-4 w-4" />} onClick={() => exportSlot(summary.slot)} />
        <Button variant="danger" aria-label="Supprimer" icon={<Trash2 className="h-4 w-4" />} onClick={onDelete} />
      </div>
    </div>
  );
}

export function MainMenu() {
  const openEditor = useGameStore((s) => s.openEditor);
  const loadCareer = useGameStore((s) => s.loadCareer);
  const slots = useGameStore((s) => s.slots);
  const deleteCareer = useGameStore((s) => s.deleteCareer);
  const importIntoSlot = useGameStore((s) => s.importIntoSlot);
  const [toDelete, setToDelete] = useState<SlotSummary | null>(null);
  const [importSlot, setImportSlot] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const askImport = (slot: number): void => {
    setImportSlot(slot);
    fileRef.current?.click();
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || importSlot === null) return;
    importIntoSlot(importSlot, await file.text());
    setImportSlot(null);
  };

  const last = lastUsedSlot();
  const resume = slots.find((x) => x.slot === last && !x.empty && !x.corrupted) ?? slots.find((x) => !x.empty && !x.corrupted);
  const resumeClub = findClub(resume?.clubId);

  return (
    <div className="pt-safe pb-safe pl-safe pr-safe relative min-h-screen overflow-hidden bg-[#020617]">
      {/* Décor : nuit de match, projecteurs et pelouse */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-10%,#0b3a5a_0%,#020617_60%)]" />
        <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-amber-200/20 blur-3xl" style={{ animation: 'menu-glow 6s ease-in-out infinite' }} />
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-amber-200/20 blur-3xl" style={{ animation: 'menu-glow 6s ease-in-out 3s infinite' }} />
        <div className="absolute inset-x-[-20%] top-[520px] h-[600px] rounded-t-[50%] bg-[repeating-linear-gradient(90deg,#052e16_0_6%,#064e3b_6%_12%)] opacity-50" />
        <div className="absolute inset-x-0 top-[480px] h-[700px] bg-gradient-to-b from-transparent via-[#020617]/70 to-[#020617]" />
      </div>

      <div className="relative mx-auto flex max-w-5xl flex-col px-4 pb-12 pt-10 sm:pt-16">
        <header className="flex flex-col items-center text-center">
          <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" className="h-20 w-20 drop-shadow-[0_0_28px_rgba(251,191,36,0.45)] sm:h-24 sm:w-24" />
          <h1 className="intro-gold mt-4 text-[13vw] font-black leading-none tracking-tight sm:text-6xl" style={{ animation: 'intro-shine 2.2s ease-out both' }}>
            Destin de Légende
          </h1>
          <p className="mt-3 text-xs font-semibold uppercase tracking-[0.35em] text-amber-100/70">De 16 à 40 ans, écris ta légende</p>
          <div className="mt-3">
            <OfflineBadge />
          </div>
        </header>

        {resume && (
          <button
            type="button"
            onClick={() => loadCareer(resume.slot)}
            className="group mx-auto mt-8 flex w-full max-w-md items-center gap-3 rounded-3xl border border-amber-300/40 bg-gradient-to-r from-amber-400 to-amber-300 p-3 pr-5 text-left text-slate-950 shadow-[0_12px_40px_-8px_rgba(251,191,36,0.55)] transition-transform active:scale-[0.98]"
          >
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-slate-950/90">
              {resumeClub ? <ClubCrest club={resumeClub} size={40} /> : <Play className="h-6 w-6 text-amber-300" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-black leading-tight">Continuer</span>
              <span className="block truncate text-xs font-medium text-slate-800">
                {resume.playerName} · {resumeClub?.shortName ?? ''} · Saison {resume.seasonLabel}, sem. {resume.week}
              </span>
            </span>
            <span className="text-2xl font-black tabular-nums">{resume.gen}</span>
            <Play className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-0.5" />
          </button>
        )}

        <h2 className="mb-3 mt-10 text-xs font-semibold uppercase tracking-widest text-slate-400">Tes carrières</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {slots.map((s) => (
            <SlotCard key={s.slot} summary={s} onDelete={() => setToDelete(s)} onImport={() => askImport(s.slot)} />
          ))}
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e)} />

        <h2 className="mb-3 mt-10 text-xs font-semibold uppercase tracking-widest text-slate-400">En ligne</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <LeagueMenu />
          <CloudAccount />
        </div>

        <footer className="mt-10 flex flex-col items-center gap-3 border-t border-white/5 pt-6">
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="ghost" icon={<Braces className="h-4 w-4" />} onClick={() => openEditor(true)}>
              Éditeur de données
            </Button>
            <InstallPWAButton />
          </div>
          <p className="text-center text-[11px] text-slate-600">Jouable hors-ligne · Sauvegarde locale et cloud · Version {__APP_VERSION__}</p>
        </footer>
      </div>

      <ConfirmDialog
        open={toDelete !== null}
        title={`Supprimer l'emplacement ${toDelete?.slot ?? ''} ?`}
        confirmLabel="Supprimer définitivement"
        danger
        onConfirm={() => {
          if (toDelete) deleteCareer(toDelete.slot);
          setToDelete(null);
        }}
        onCancel={() => setToDelete(null)}
      >
        {toDelete?.playerName ? (
          <>
            La carrière de <strong>{toDelete.playerName}</strong> sera effacée de cet appareil. Cette action est irréversible (pense à l'exporter avant).
          </>
        ) : (
          <>Les données de cet emplacement seront effacées.</>
        )}
      </ConfirmDialog>
    </div>
  );
}
