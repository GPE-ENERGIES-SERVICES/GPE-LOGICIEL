import assert from "node:assert/strict";
import { test } from "node:test";

import { describeDepartments, REGIONS } from "./regions.ts";

test("departments never show as a long list of numbers", () => {
  const all = Object.values(REGIONS).flat();
  assert.equal(describeDepartments(["13", "83"]), "13, 83");
  assert.equal(describeDepartments([...REGIONS["Bretagne"], "13"]), "Bretagne, 13");
  assert.equal(describeDepartments(["01", "03", "04", "05", "13", "30", "34"]), "7 départements");
  assert.equal(describeDepartments(all), "France entière");
});
