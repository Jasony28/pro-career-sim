import { useGameStore } from '../../store/gameStore';
import { advanceAfterCareer } from '../../engine/afterCareer';
import { closeCoachLive } from '../../engine/coachMatch';
import { useUiStore } from '../layout/uiStore';

export function surname(name: string): string {
  return name.split(' ').slice(-1)[0] ?? name;
}

/** Nom court sur un terrain : initiale ajoutée si un coéquipier porte le même nom. */
export function pitchName(p: { id: string; name: string }, squad: Array<{ id: string; name: string }>): string {
  const sn = surname(p.name);
  return squad.some((x) => x.id !== p.id && surname(x.name) === sn) ? `${p.name.charAt(0)}. ${sn}` : sn;
}

/** Couleur d'une condition physique (anneaux, pastilles). */
export function fitnessHex(f: number): string {
  return f >= 80 ? '#34d399' : f >= 60 ? '#fbbf24' : '#fb7185';
}

function weekKey(): string {
  const lw = useGameStore.getState().career?.afterCareer?.coach?.lastWeek;
  return lw ? `${lw.year}-${lw.week}` : '';
}

/** Avance de N semaines puis ouvre le bilan si au moins une semaine a été jouée. */
export function useCoachAdvance(): (weeks?: number) => void {
  const advance = useGameStore((s) => s.afterCareerAdvance);
  const setReport = useUiStore((s) => s.setCoachReport);
  return (weeks = 1) => {
    const before = weekKey();
    advance(weeks);
    if (weekKey() !== before) setReport(true);
  };
}

/** Ferme l'écran du match ; s'il ne reste rien à jouer, la semaine se termine (bilan). */
export function useCloseLive(): () => void {
  const act = useGameStore((s) => s.afterCareerAct);
  const setReport = useUiStore((s) => s.setCoachReport);
  return () => {
    const before = weekKey();
    act((c, rng) => {
      if (closeCoachLive(c) && c.pendingEvents.length === 0) advanceAfterCareer(c, rng);
    });
    if (weekKey() !== before) setReport(true);
  };
}
