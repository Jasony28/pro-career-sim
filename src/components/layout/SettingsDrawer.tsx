import { BottomSheet } from '../ui/BottomSheet';
import { SavePanel } from '../career/SavePanel';
import { useUiStore } from './uiStore';
import { DisplaySettings } from './DisplaySettings';
import { AboutVersion } from './AboutVersion';

/** Tiroir latéral : sauvegarde, export / import JSON, paramètres, retour au menu. */
export function SettingsDrawer() {
  const open = useUiStore((s) => s.settingsOpen);
  const setOpen = useUiStore((s) => s.setSettingsOpen);
  return (
    <BottomSheet open={open} onClose={() => setOpen(false)} variant="side" title="Paramètres & sauvegarde">
      <div className="space-y-4">
        <DisplaySettings />
        <SavePanel />
        <AboutVersion />
      </div>
    </BottomSheet>
  );
}
