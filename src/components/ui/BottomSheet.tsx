import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose?: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** `side` : tiroir latéral droit (paramètres). Par défaut : feuille montante (mobile) / modale centrée (PC). */
  variant?: 'sheet' | 'side';
  /** Sans voile assombri (ex. moment clé : le score reste lisible). */
  noBackdrop?: boolean;
  label?: string;
  maxWidth?: string;
}

/** Tiroir montant depuis le bas (mobile) ou modale centrée (PC), ou tiroir latéral. */
export function BottomSheet({ open, onClose, title, children, footer, variant = 'sheet', noBackdrop, label, maxWidth = 'sm:max-w-2xl' }: BottomSheetProps) {
  useEffect(() => {
    if (!open || !onClose) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const side = variant === 'side';
  return (
    <div
      className={`fixed inset-0 z-50 flex ${side ? 'justify-end' : 'items-end justify-center sm:items-center sm:p-4'} ${noBackdrop ? 'pointer-events-none' : 'bg-black/60 backdrop-blur-sm'}`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal={!noBackdrop}
        aria-label={label ?? (typeof title === 'string' ? title : undefined)}
        onClick={(e) => e.stopPropagation()}
        className={`pointer-events-auto flex flex-col border border-white/10 bg-slate-900 shadow-2xl shadow-black/50 ${
          side
            ? 'pt-safe pb-safe animate-slide-left h-full w-full max-w-sm'
            : `pb-safe animate-sheet-up max-h-[88vh] w-full rounded-t-3xl sm:rounded-3xl ${maxWidth}`
        }`}
      >
        {!side && <span className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-slate-800 sm:hidden" aria-hidden />}
        {(title || onClose) && (
          <header className="flex shrink-0 items-center justify-between gap-2 px-4 pb-2 pt-3">
            <h3 className="min-w-0 truncate text-base font-semibold">{title}</h3>
            {onClose && (
              <button type="button" onClick={onClose} aria-label="Fermer" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            )}
          </header>
        )}
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-4 pb-4">{children}</div>
        {footer && <footer className="shrink-0 border-t border-white/10 p-3">{footer}</footer>}
      </div>
    </div>
  );
}
