import type { EstimateItem } from "@/types/estimate";

/** What lines cost, sell and leave together: only those whose cost is known, options apart. */
export type WorkTotals = {
  cost: number;
  sale: number;
  gain: number;
  hours: number;
  /** Lines sold without a known cost: their gain is not known, nor counted. */
  unknown: number;
};

const cents = (value: number) => Math.round(value * 100) / 100;

export function workTotals(items: EstimateItem[]): WorkTotals {
  const totals: WorkTotals = { cost: 0, sale: 0, gain: 0, hours: 0, unknown: 0 };
  for (const item of items) {
    if (item.option) {
      continue;
    }
    totals.hours += (item.laborHours ?? 0) * (item.quantity ?? 0);
    if (item.gain === null || item.totalCost === null) {
      // « PM », « inclus » without a cost: nothing sold, nothing missing.
      totals.unknown += item.priceMode === "TEXT" ? 0 : 1;
      continue;
    }
    totals.cost += item.totalCost;
    totals.sale += item.amount ?? 0;
    totals.gain += item.gain;
  }
  return { ...totals, cost: cents(totals.cost), sale: cents(totals.sale), gain: cents(totals.gain), hours: cents(totals.hours) };
}

/** The lines in the order of the schedule, by chapter. */
export function byChapter(items: EstimateItem[]): { chapter: string | null; items: EstimateItem[] }[] {
  const chapters: { chapter: string | null; items: EstimateItem[] }[] = [];
  for (const item of items) {
    const last = chapters.at(-1);
    if (last && (item.chapter === last.chapter || !item.chapter)) {
      last.items.push(item);
    } else {
      chapters.push({ chapter: item.chapter, items: [item] });
    }
  }
  return chapters;
}
