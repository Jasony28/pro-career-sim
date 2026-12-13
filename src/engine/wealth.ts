import { businessValue, garageValue, sponsorImageMult } from './life';
import type { Career, HousingId, StaffId } from '../store/types';
import { getHousing, getStaff, INVESTMENT_PRODUCTS } from '../data/investments';
import { getSponsor } from '../data/sponsors';
import { addTransaction } from './finance';
import { clamp, Rng } from './random';
import type { ProgressEvent } from './europe';

// ============================================================================
// Patrimoine : logement (location / achat), staff privé, placements, revenus passifs.
// ============================================================================

export const MAINTENANCE_RATE = 0.15;
const WITHDRAW_FEES: Record<string, number> = { realEstate: 0.06, stocks: 0.01, startup: 0.25, brand: 0.15, clubShares: 0.1 };

export function getProduct(id: string) {
  return INVESTMENT_PRODUCTS.find((p) => p.id === id);
}

/** Coût hebdomadaire du logement (loyer, ou entretien s'il est acheté). */
export function housingWeeklyCost(career: Career, id: HousingId = career.lifestyle.housing): number {
  const h = getHousing(id);
  return career.assets.ownedHousing.includes(id) ? Math.round(h.weeklyCost * MAINTENANCE_RATE) : h.weeklyCost;
}

/** Revenus passifs hebdomadaires : sponsors + immobilier locatif. */
export function weeklyPassiveIncome(career: Career): { sponsors: number; rent: number } {
  // L'image publique module la valeur des contrats d'image (0,8 → 1,25).
  const sponsors = Math.round(career.sponsors.reduce((s, sp) => s + (getSponsor(sp.id)?.weeklyPay ?? 0), 0) * sponsorImageMult(career));
  let rent = 0;
  for (const [id, amount] of Object.entries(career.assets.investments)) {
    const product = getProduct(id);
    if (product) rent += amount * product.weeklyIncomeRate;
  }
  return { sponsors, rent: Math.round(rent) };
}

/** Valeur totale du patrimoine (liquidités + placements + biens). */
export function netWorth(career: Career): number {
  const invested = Object.values(career.assets.investments).reduce((s, v) => s + v, 0);
  const housing = career.assets.ownedHousing.reduce((s, id) => s + getHousing(id).purchasePrice, 0);
  const life = career.life;
  const lifestyleAssets = life ? garageValue(life) + businessValue(life) : 0;
  return career.finances.balance + invested + housing + lifestyleAssets;
}

function tx(career: Career, label: string, amount: number, category: 'train de vie' | 'investissement' | 'sponsor' | 'divers'): void {
  career.finances = addTransaction(career.finances, { season: career.clock.year, week: career.clock.week, label, amount: Math.round(amount), category });
}

/** Emménager dans un logement (location ou bien déjà possédé). */
export function moveHousing(career: Career, id: HousingId): string {
  if (career.lifestyle.housing === id) return 'Tu vis déjà ici.';
  career.lifestyle.housing = id;
  const h = getHousing(id);
  return `Tu emménages : ${h.name}. Coût hebdomadaire : ${housingWeeklyCost(career, id).toLocaleString('fr-FR')} €.`;
}

/** Acheter un logement (plus de loyer, seulement l'entretien). */
export function buyHousing(career: Career, id: HousingId): { ok: boolean; message: string } {
  const h = getHousing(id);
  if (h.purchasePrice <= 0) return { ok: false, message: 'Ce logement ne peut pas être acheté.' };
  if (career.assets.ownedHousing.includes(id)) return { ok: false, message: 'Tu es déjà propriétaire de ce bien.' };
  if (career.finances.balance < h.purchasePrice) return { ok: false, message: `Fonds insuffisants (${h.purchasePrice.toLocaleString('fr-FR')} € requis).` };
  tx(career, `Achat : ${h.name}`, -h.purchasePrice, 'investissement');
  career.assets.ownedHousing.push(id);
  career.lifestyle.housing = id;
  return { ok: true, message: `Félicitations, tu es propriétaire : ${h.name} !` };
}

/** Revendre un logement possédé (90 % du prix d'achat). */
export function sellHousing(career: Career, id: HousingId): { ok: boolean; message: string } {
  if (!career.assets.ownedHousing.includes(id)) return { ok: false, message: 'Tu ne possèdes pas ce bien.' };
  const h = getHousing(id);
  const price = Math.round(h.purchasePrice * 0.9);
  career.assets.ownedHousing = career.assets.ownedHousing.filter((x) => x !== id);
  tx(career, `Vente : ${h.name}`, price, 'investissement');
  if (career.lifestyle.housing === id) career.lifestyle.housing = 'studio';
  return { ok: true, message: `${h.name} vendu ${price.toLocaleString('fr-FR')} €.` };
}

export function toggleStaff(career: Career, id: StaffId): string {
  const s = getStaff(id);
  if (career.lifestyle.staff.includes(id)) {
    career.lifestyle.staff = career.lifestyle.staff.filter((x) => x !== id);
    return `${s.name} : collaboration terminée.`;
  }
  career.lifestyle.staff = [...career.lifestyle.staff, id];
  return `${s.name} engagé (${s.weeklyCost.toLocaleString('fr-FR')} €/semaine).`;
}

/** Investir dans un produit financier. */
export function invest(career: Career, productId: string, amount: number): { ok: boolean; message: string } {
  const p = getProduct(productId);
  if (!p) return { ok: false, message: 'Produit inconnu.' };
  const already = career.assets.investments[productId] ?? 0;
  if (career.player.gauges.reputation < p.minReputation) return { ok: false, message: `Réputation ${p.minReputation} requise.` };
  if (career.player.age < p.minAge) return { ok: false, message: `Âge minimum : ${p.minAge} ans.` };
  if (already === 0 && amount < p.minAmount) return { ok: false, message: `Montant minimum : ${p.minAmount.toLocaleString('fr-FR')} €.` };
  if (amount <= 0 || amount > career.finances.balance) return { ok: false, message: 'Fonds insuffisants.' };
  tx(career, `Placement : ${p.name}`, -amount, 'investissement');
  career.assets.investments[productId] = already + amount;
  return { ok: true, message: `${amount.toLocaleString('fr-FR')} € investis dans « ${p.name} ».` };
}

/** Récupérer un placement (avec frais de sortie). */
export function withdraw(career: Career, productId: string): { ok: boolean; message: string } {
  const p = getProduct(productId);
  const amount = career.assets.investments[productId] ?? 0;
  if (!p || amount <= 0) return { ok: false, message: 'Aucun placement à récupérer.' };
  const fee = WITHDRAW_FEES[p.kind] ?? 0.05;
  const net = Math.round(amount * (1 - fee));
  delete career.assets.investments[productId];
  tx(career, `Retrait : ${p.name}`, net, 'investissement');
  return { ok: true, message: `Placement soldé : ${net.toLocaleString('fr-FR')} € récupérés (frais ${Math.round(fee * 100)} %).` };
}

/** Versement hebdomadaire des revenus passifs. */
export function payPassiveIncome(career: Career): number {
  const inc = weeklyPassiveIncome(career);
  if (inc.sponsors > 0) tx(career, 'Contrats d\'image', inc.sponsors, 'sponsor');
  if (inc.rent > 0) tx(career, 'Loyers perçus', inc.rent, 'investissement');
  return inc.sponsors + inc.rent;
}

/** Rendements annuels des placements (fin de saison). */
export function yearlyInvestmentReturns(career: Career, rng: Rng): ProgressEvent[] {
  const events: ProgressEvent[] = [];
  for (const [id, amount] of Object.entries(career.assets.investments)) {
    const p = getProduct(id);
    if (!p || amount <= 0) continue;
    let mean = p.expectedYield;
    if (p.kind === 'brand') mean += (career.player.gauges.reputation - 55) / 200;
    let r = rng.normal(mean, p.volatility);
    if (p.kind === 'startup') {
      // Distribution à queue épaisse : faillite ou licorne
      const roll = rng.next();
      r = roll < 0.25 ? -0.9 : roll > 0.9 ? rng.float(1.5, 4) : rng.normal(0.05, 0.3);
    }
    r = clamp(r, -0.95, 5);
    const next = Math.max(0, Math.round(amount * (1 + r)));
    career.assets.investments[id] = next;
    const pct = Math.round(r * 100);
    events.push({ text: `${p.name} : ${pct >= 0 ? '+' : ''}${pct} % sur l'année (${next.toLocaleString('fr-FR')} €).`, tone: pct >= 0 ? 'good' : 'bad' });
    if (next < 1_000) delete career.assets.investments[id];
  }
  return events;
}
