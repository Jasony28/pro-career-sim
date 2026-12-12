import { useMemo } from 'react';
import { deriveCareerView, useGameStore, type CareerView } from '../store/gameStore';

/** Vue dérivée de la carrière active. À n'utiliser que sous l'écran de jeu (carrière chargée). */
export function useCareerView(): CareerView {
  const career = useGameStore((s) => s.career);
  const view = useMemo(() => (career ? deriveCareerView(career) : null), [career]);
  if (!view) throw new Error('Aucune carrière chargée');
  return view;
}
