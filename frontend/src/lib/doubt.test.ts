import assert from "node:assert/strict";
import { test } from "node:test";

import type { ExtractedField } from "@/types/analysis";

import { doubt } from "./doubt.ts";

const field = (id: number, key: string, value: string, more: Partial<ExtractedField> = {}): ExtractedField => ({
  id,
  key,
  value,
  quote: null,
  documentId: id,
  documentName: null,
  pageNumber: 1,
  state: "CONTRADICTORY",
  decision: null,
  correctedValue: null,
  decidedBy: null,
  decidedAt: null,
  ...more,
});

test("a contradictory value names the other ones, not itself nor a rejected one", () => {
  const fields = [
    field(1, "tech_power", "162,84 kWc"),
    field(2, "tech_power", "179,4 kWc"),
    field(3, "tech_power", "12 kWc", { decision: "REJECTED" }),
    field(4, "duration", "6 mois"),
  ];
  const found = doubt(fields[0], { fields, noticeDeadline: null });
  assert.deepEqual(found?.others.map((other) => other.id), [2]);
});

test("a deadline alone is compared with the notice", () => {
  const deadline = field(1, "deadline", "2026-08-07T12:00");
  const found = doubt(deadline, { fields: [deadline], noticeDeadline: "2026-08-10T12:00" });
  assert.equal(found?.notice, "2026-08-10T12:00");
});

test("nothing to explain once decided, verified, or when the text says it itself", () => {
  const analysis = { fields: [], noticeDeadline: null };
  assert.equal(doubt(field(1, "tech_power", "1", { decision: "VALIDATED" }), analysis), null);
  assert.equal(doubt(field(1, "tech_power", "1", { state: "VERIFIED" }), analysis), null);
  assert.equal(doubt(field(1, "tech_inconsistencies", "A ou B ?"), analysis), null);
});
