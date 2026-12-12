import type { Injury } from '../store/types';

export interface InjuryDef {
  name: string;
  severity: Injury['severity'];
  minWeeks: number;
  maxWeeks: number;
  /** Poids relatif de tirage. */
  weight: number;
  /** Perte de potentiel possible (grave uniquement). */
  potentialLoss: [number, number];
}

export const INJURIES: InjuryDef[] = [
  { name: 'Contracture musculaire', severity: 'légère', minWeeks: 1, maxWeeks: 1, weight: 26, potentialLoss: [0, 0] },
  { name: 'Coup au genou', severity: 'légère', minWeeks: 1, maxWeeks: 2, weight: 18, potentialLoss: [0, 0] },
  { name: 'Entorse de la cheville', severity: 'moyenne', minWeeks: 2, maxWeeks: 4, weight: 16, potentialLoss: [0, 0] },
  { name: 'Élongation des ischio-jambiers', severity: 'moyenne', minWeeks: 2, maxWeeks: 5, weight: 14, potentialLoss: [0, 0] },
  { name: 'Déchirure musculaire', severity: 'moyenne', minWeeks: 4, maxWeeks: 7, weight: 9, potentialLoss: [0, 1] },
  { name: 'Fracture du métatarse', severity: 'grave', minWeeks: 8, maxWeeks: 12, weight: 5, potentialLoss: [0, 2] },
  { name: 'Pubalgie', severity: 'grave', minWeeks: 6, maxWeeks: 12, weight: 5, potentialLoss: [1, 2] },
  { name: 'Lésion du ménisque', severity: 'grave', minWeeks: 10, maxWeeks: 16, weight: 4, potentialLoss: [1, 2] },
  { name: 'Rupture des ligaments croisés', severity: 'grave', minWeeks: 24, maxWeeks: 30, weight: 3, potentialLoss: [1, 3] },
];
