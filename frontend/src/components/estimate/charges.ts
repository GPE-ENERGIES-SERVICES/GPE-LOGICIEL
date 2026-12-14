import type { Estimate, ExtraCost } from "@/types/estimate";

/** The value in euros of a site cost or a fixed charge on a total. */
export function valueOn(cost: ExtraCost, total: number): number {
  return cost.mode === "AMOUNT" ? cost.amount : total * cost.amount;
}

/** The site costs in euros on the total of the items before them, to the cent. */
export function siteCostsOn(costs: ExtraCost[], baseHt: number): number {
  return Math.round(costs.reduce((sum, cost) => sum + valueOn(cost, baseHt), 0) * 100) / 100;
}

/**
 * The margin of the sheet as a costing reader reads it: on the detailed lines
 * (a price typed directly has no known cost) and the site costs, sold at cost;
 * the fixed charges of the estimate, its own, taken on that sale.
 */
export function margins(estimate: Estimate, siteCosts: number, charges: ExtraCost[]) {
  const b = estimate.breakdown;
  const cost = b.supplyCost + b.laborCost + siteCosts;
  const sale = b.supplySale + b.laborSale + siteCosts;
  const gross = sale - cost;
  const fixedCharges = charges.reduce((sum, charge) => sum + valueOn(charge, sale), 0);
  const net = gross - fixedCharges;
  const rate = (value: number) => (sale > 0 ? value / sale : null);
  return { cost, sale, gross, grossRate: rate(gross), fixedCharges, fixedRate: rate(fixedCharges), net, netRate: rate(net) };
}
