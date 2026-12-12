import type { AgentTier, Contract, Finances, HousingId, Lifestyle, Transaction } from '../store/types';
import { getAgent } from '../data/agents';
import { getClub } from '../data/clubs';
import { getHousing, getStaff } from '../data/investments';
import { getLeague } from '../data/leagues';

/** Nombre maximal de transactions conservées dans la sauvegarde. */
export const MAX_TRANSACTIONS = 40;

export interface WeeklyBreakdown {
  gross: number;
  tax: number;
  taxRate: number;
  agentFee: number;
  agentRate: number;
  netSalary: number;
  housingCost: number;
  staffCost: number;
  /** Solde hebdomadaire après train de vie. */
  netAfterLifestyle: number;
}

export function weeklyBreakdown(contract: Contract, agent: AgentTier, lifestyle: Lifestyle, ownedHousing: HousingId[] = []): WeeklyBreakdown {
  const club = getClub(contract.clubId);
  const league = getLeague(club.leagueId);
  const agentDef = getAgent(agent);
  const gross = contract.weeklyWage;
  const tax = Math.round(gross * league.taxRate);
  const agentFee = Math.round(gross * agentDef.commission);
  const netSalary = gross - tax - agentFee;
  const rent = getHousing(lifestyle.housing).weeklyCost;
  const housingCost = ownedHousing.includes(lifestyle.housing) ? Math.round(rent * 0.15) : rent;
  const staffCost = lifestyle.staff.reduce((s, id) => s + getStaff(id).weeklyCost, 0);
  return {
    gross,
    tax,
    taxRate: league.taxRate,
    agentFee,
    agentRate: agentDef.commission,
    netSalary,
    housingCost,
    staffCost,
    netAfterLifestyle: netSalary - housingCost - staffCost,
  };
}

/** Ajoute une transaction (en conservant uniquement les plus récentes). */
export function addTransaction(finances: Finances, tx: Transaction): Finances {
  return {
    balance: finances.balance + tx.amount,
    totalEarned: finances.totalEarned + Math.max(0, tx.amount),
    transactions: [tx, ...finances.transactions].slice(0, MAX_TRANSACTIONS),
  };
}

const EUR = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

/** 1 250 000 € */
export function formatMoney(value: number): string {
  return EUR.format(Math.round(value));
}

/** Format compact : 1,3 M€ / 850 k€ / 900 € */
export function formatMoneyShort(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} Md€`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M€`;
  if (abs >= 10_000) return `${sign}${Math.round(abs / 1_000).toLocaleString('fr-FR')} k€`;
  return `${sign}${Math.round(abs).toLocaleString('fr-FR')} €`;
}
