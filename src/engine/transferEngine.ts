import type { ClubDef, Contract, SeasonClock } from '../store/types';
import { getLeague } from '../data/leagues';
import { clamp } from './random';

// ---------------------------------------------------------------------------
// Valeur marchande
// Valeur = BaseGEN(GEN) × CoefÂge × CoefContrat × CoefLigue × (1 + Réputation / 200)
// Repères : GEN 70 à 20 ans ≈ 3 M€ ; GEN 85 à 24 ans en D1 majeure ≈ 75 M€ ; GEN 92 à 26 ans ≈ 160 M€.
// ---------------------------------------------------------------------------

/** Points d'ancrage (GEN → valeur de base en euros), interpolés linéairement. */
const BASE_GEN_TABLE: Array<[number, number]> = [
  [30, 10_000],
  [40, 50_000],
  [50, 150_000],
  [55, 350_000],
  [60, 700_000],
  [65, 1_300_000],
  [70, 2_200_000],
  [75, 6_500_000],
  [80, 18_000_000],
  [85, 48_000_000],
  [88, 70_000_000],
  [90, 85_000_000],
  [92, 100_000_000],
  [95, 135_000_000],
  [99, 185_000_000],
];

export function baseGenValue(gen: number): number {
  const first = BASE_GEN_TABLE[0];
  const last = BASE_GEN_TABLE[BASE_GEN_TABLE.length - 1];
  if (!first || !last) return 0;
  if (gen <= first[0]) return first[1];
  if (gen >= last[0]) return last[1];
  for (let i = 0; i < BASE_GEN_TABLE.length - 1; i++) {
    const a = BASE_GEN_TABLE[i];
    const b = BASE_GEN_TABLE[i + 1];
    if (a && b && gen >= a[0] && gen <= b[0]) {
      const t = (gen - a[0]) / (b[0] - a[0]);
      return a[1] + (b[1] - a[1]) * t;
    }
  }
  return last[1];
}

export function ageCoefficient(age: number): number {
  if (age <= 17) return 1.4;
  if (age <= 19) return 1.35;
  const table: Record<number, number> = {
    20: 1.3, 21: 1.28, 22: 1.25, 23: 1.22, 24: 1.2, 25: 1.15, 26: 1.1, 27: 1.0,
    28: 0.9, 29: 0.8, 30: 0.7, 31: 0.55, 32: 0.45, 33: 0.35, 34: 0.28,
  };
  return table[age] ?? 0.2;
}

export function contractCoefficient(yearsLeft: number): number {
  if (yearsLeft <= 0) return 0.4;
  if (yearsLeft === 1) return 0.7;
  if (yearsLeft === 2) return 0.9;
  return 1.0;
}

export function contractYearsLeft(contract: Contract, clock: SeasonClock): number {
  return Math.max(0, contract.endYear - clock.year);
}

/** Arrondi « lisible » d'un montant (milliers puis centaines de milliers). */
export function roundMoney(value: number): number {
  if (value >= 10_000_000) return Math.round(value / 500_000) * 500_000;
  if (value >= 1_000_000) return Math.round(value / 100_000) * 100_000;
  if (value >= 100_000) return Math.round(value / 10_000) * 10_000;
  return Math.round(value / 1_000) * 1_000;
}

export function marketValue(params: { gen: number; age: number; yearsLeft: number; leagueId: string; reputation: number }): number {
  const { gen, age, yearsLeft, leagueId, reputation } = params;
  const league = getLeague(leagueId);
  const value =
    baseGenValue(gen) *
    ageCoefficient(age) *
    contractCoefficient(yearsLeft) *
    league.valueCoef *
    (1 + clamp(reputation, 0, 100) / 200);
  return roundMoney(value);
}

// ---------------------------------------------------------------------------
// Salaires
// ---------------------------------------------------------------------------

/**
 * Salaire hebdomadaire brut de référence pour un joueur d'une GEN donnée dans un club.
 * Les contrats de jeunes (≤ 18 ans) sont minorés.
 */
export function referenceWeeklyWage(params: { gen: number; age: number; club: ClubDef; wageBoost?: number }): number {
  const { gen, age, club, wageBoost = 1 } = params;
  const league = getLeague(club.leagueId);
  const prestigeMult = 0.5 + club.prestige / 100;
  const youthMult = age <= 17 ? 0.55 : age <= 19 ? 0.75 : 1;
  const raw = 300 * Math.exp(0.14 * (gen - 50)) * league.wageFactor * prestigeMult * youthMult * wageBoost;
  const floor = league.tier >= 3 ? 250 : 400;
  return Math.max(floor, roundMoney(raw));
}

/** Clause libératoire indicative : multiple de la valeur marchande selon le prestige. */
export function suggestedReleaseClause(value: number, clubPrestige: number): number {
  return roundMoney(value * (clubPrestige >= 85 ? 4 : clubPrestige >= 65 ? 3 : 2.2));
}
