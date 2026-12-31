import assert from "node:assert/strict";
import { test } from "node:test";

import type { EstimateItem } from "@/types/estimate";

import { byChapter, workTotals } from "./estimateWork.ts";

const line = (values: Partial<EstimateItem>) =>
  ({ chapter: null, option: false, priceMode: "COMPOSED", quantity: 1, laborHours: null, totalCost: null, gain: null, amount: null, ...values }) as EstimateItem;

test("adds up what is known, options apart", () => {
  const totals = workTotals([
    line({ quantity: 42, laborHours: 0.25, totalCost: 606.9, amount: 883.68, gain: 276.78 }),
    line({ totalCost: 100, amount: 80, gain: -20 }),
    line({ option: true, laborHours: 5, totalCost: 10, amount: 20, gain: 10 }),
    line({ priceMode: "FIXED", amount: 1850 }),
    line({ priceMode: "TEXT", amount: 0 }),
  ]);
  assert.deepEqual(totals, { cost: 706.9, sale: 963.68, gain: 256.78, hours: 10.5, unknown: 1 });
});

test("a line without chapter stays in the one above", () => {
  const chapters = byChapter([line({ chapter: "A" }), line({}), line({ chapter: "B" })]);
  assert.deepEqual(chapters.map((chapter) => [chapter.chapter, chapter.items.length]), [["A", 2], ["B", 1]]);
});
