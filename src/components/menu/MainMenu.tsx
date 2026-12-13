import { useRef, useState } from 'react';
import { Braces, AlertTriangle, Download, Play, Plus, Trash2, Upload } from 'lucide-react';
import type { SlotSummary } from '../../store/types';
import { useGameStore } from '../../store/gameStore';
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

  return (
    <div className="pt-safe pb-safe pl-safe pr-safe min-h-screen bg-[radial-gradient(ellipse_at_top,_#064e3b_0%,_#0f172a_55%)]">
      <div className="mx-auto flex max-w-5xl flex-col px-4 py-10 sm:py-16">
        <div className="flex flex-col items-center text-center">
          <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" className="h-20 w-20 drop-shadow-2xl" />
          <h1 className="mt-4 text-4xl font-black tracking-tight sm:text-5xl">
            Pro Career <span className="text-emerald-400">Sim</span>
          </h1>
          <p className="mt-2 max-w-md text-sm text-slate-400">
            De 16 à 40 ans, construis la carrière d'une légende du football. Chaque choix compte : sur le terrain, au mercato et en dehors.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <OfflineBadge />
          </div>
        </div>

        <h2 className="mb-3 mt-10 text-xs font-semibold uppercase tracking-widest text-slate-500">Tes carrières</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {slots.map((s) => (
            <SlotCard key={s.slot} summary={s} onDelete={() => setToDelete(s)} onImport={() => askImport(s.slot)} />
          ))}
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e)} />

        <div className="mx-auto mt-6 w-full max-w-md space-y-4">
          <CloudAccount />
          <LeagueMenu />
        </div>

        <div className="mt-8 flex flex-col items-center gap-3">
          <Button variant="secondary" icon={<Braces className="h-4 w-4" />} onClick={() => openEditor(true)}>
            Éditeur de données (clubs, joueurs, packs JSON)
          </Button>
          <InstallPWAButton />
          <p className="text-center text-xs text-slate-600">Jouable hors-ligne · Sauvegarde locale (et cloud si connecté) · Export / import .json</p>
          <p className="text-center text-[11px] tabular-nums text-slate-600">Version {__APP_VERSION__}</p>
        </div>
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
