import { useRef, useState } from 'react';
import { Download, HardDrive, LogOut, Save, Upload } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { SLOTS } from '../../store/saveManager';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { InstallPWAButton } from '../layout/InstallPWA';

/** Sauvegarde manuelle, export / import JSON et paramètres. */
export function SavePanel() {
  const activeSlot = useGameStore((s) => s.activeSlot);
  const lastSavedAt = useGameStore((s) => s.lastSavedAt);
  const slots = useGameStore((s) => s.slots);
  const settings = useGameStore((s) => s.career?.settings);
  const saveNow = useGameStore((s) => s.saveNow);
  const exportActive = useGameStore((s) => s.exportActive);
  const importIntoSlot = useGameStore((s) => s.importIntoSlot);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const quitToMenu = useGameStore((s) => s.quitToMenu);

  const fileRef = useRef<HTMLInputElement>(null);
  const [importSlot, setImportSlot] = useState<number>(SLOTS.find((s) => s !== activeSlot) ?? 1);
  const [pendingText, setPendingText] = useState<string | null>(null);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPendingText(await file.text());
  };

  const confirmImport = (): void => {
    if (pendingText) importIntoSlot(importSlot, pendingText);
    setPendingText(null);
  };

  const target = slots.find((s) => s.slot === importSlot);

  return (
    <Card title="Sauvegarde & paramètres" icon={<HardDrive className="h-4 w-4" />}>
      <p className="text-sm text-slate-400">
        Emplacement actif : <strong className="text-slate-100">{activeSlot}</strong>
        {lastSavedAt && <> · Dernière sauvegarde : {new Date(lastSavedAt).toLocaleString('fr-FR')}</>}
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Button icon={<Save className="h-4 w-4" />} onClick={saveNow}>
          Sauvegarder maintenant
        </Button>
        <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={exportActive}>
          Exporter (.json)
        </Button>
      </div>

      <div className="mt-4 rounded-xl bg-slate-900/50 p-3">
        <p className="text-sm font-semibold">Importer une carrière (.json)</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label className="text-xs text-slate-400" htmlFor="import-slot">
            Vers l'emplacement
          </label>
          <select
            id="import-slot"
            value={importSlot}
            onChange={(e) => setImportSlot(Number(e.target.value))}
            className="min-h-11 rounded-lg border border-slate-600 bg-slate-800 px-3 text-sm"
          >
            {SLOTS.filter((s) => s !== activeSlot).map((s) => (
              <option key={s} value={s}>
                Emplacement {s}
                {slots.find((x) => x.slot === s)?.empty === false ? ' (occupé)' : ' (vide)'}
              </option>
            ))}
          </select>
          <Button variant="secondary" icon={<Upload className="h-4 w-4" />} onClick={() => fileRef.current?.click()}>
            Choisir un fichier
          </Button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e)} />
        </div>
        <p className="mt-2 text-xs text-slate-500">L'import vers l'emplacement actif est désactivé pour protéger ta partie en cours.</p>
      </div>

      {settings && (
        <div className="mt-4 space-y-3">
          <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
            <span>Sauvegarde automatique (chaque semaine)</span>
            <input type="checkbox" className="h-5 w-5 accent-emerald-500" checked={settings.autoSave} onChange={(e) => updateSettings({ autoSave: e.target.checked })} />
          </label>
          <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
            <span>Confirmer avant une simulation longue</span>
            <input
              type="checkbox"
              className="h-5 w-5 accent-emerald-500"
              checked={settings.confirmSimulation}
              onChange={(e) => updateSettings({ confirmSimulation: e.target.checked })}
            />
          </label>
          <div className="flex min-h-11 items-center justify-between gap-3 text-sm">
            <span>Vitesse des matchs</span>
            <div className="flex gap-1 rounded-lg bg-slate-900 p-1">
              {(['x1', 'x2', 'instant'] as const).map((speed) => (
                <button
                  key={speed}
                  type="button"
                  onClick={() => updateSettings({ matchSpeed: speed })}
                  className={`min-h-9 rounded-md px-3 text-xs font-semibold ${settings.matchSpeed === speed ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-slate-100'}`}
                >
                  {speed === 'instant' ? 'Instantané' : speed}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-700/50 pt-4">
        <InstallPWAButton />
        <Button variant="ghost" icon={<LogOut className="h-4 w-4" />} onClick={quitToMenu}>
          Retour au menu principal
        </Button>
      </div>

      <ConfirmDialog
        open={pendingText !== null}
        title={`Importer sur l'emplacement ${importSlot} ?`}
        confirmLabel="Importer"
        danger={target?.empty === false}
        onConfirm={confirmImport}
        onCancel={() => setPendingText(null)}
      >
        {target?.empty === false ? (
          <>
            L'emplacement {importSlot} contient déjà la carrière de <strong>{target.playerName ?? 'un joueur'}</strong>. Elle sera définitivement remplacée.
          </>
        ) : (
          <>La carrière importée sera enregistrée sur l'emplacement {importSlot}.</>
        )}
      </ConfirmDialog>
    </Card>
  );
}
