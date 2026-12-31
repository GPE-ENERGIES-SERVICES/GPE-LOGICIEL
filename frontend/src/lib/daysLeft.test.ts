import assert from "node:assert/strict";
import { test } from "node:test";

import { formatDaysLeft } from "./format.ts";

test("the days left are those of the calendar", () => {
  const now = new Date(2026, 11, 29, 16, 0);
  assert.equal(formatDaysLeft(new Date(2026, 11, 29, 18, 0).toISOString(), now), "Aujourd'hui");
  assert.equal(formatDaysLeft(new Date(2026, 11, 30, 12, 0).toISOString(), now), "Demain");
  assert.equal(formatDaysLeft(new Date(2027, 0, 1, 9, 0).toISOString(), now), "3 jours restants");
});
