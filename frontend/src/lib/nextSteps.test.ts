import assert from "node:assert/strict";
import { test } from "node:test";

import { formatDaysLeft } from "./format.ts";
import { nextSteps } from "./nextSteps.ts";

const start = {
  loading: false, missingPieces: 0, dce: "todo", summary: "todo", financial: "todo", technical: "todo",
  estimate: "todo", memoir: "todo", administrative: "todo", response: "todo",
} as const;

test("the next step follows the order of the work", () => {
  assert.equal(nextSteps(start, "NEW")[0].label, "Déposer le DCE");
  assert.equal(nextSteps({ ...start, dce: "done", summary: "done" }, "TO_STUDY")[0].label, "Décider si on répond");
  assert.deepEqual(
    nextSteps({ ...start, dce: "done", summary: "done", technical: "done", estimate: "done", memoir: "done", response: "current", missingPieces: 3 }, "RESPONDING"),
    [{ label: "Préparer le dossier (3 pièces à fournir)", tab: "reponse" }],
  );
  assert.deepEqual(nextSteps(start, "DISMISSED"), []);
});

test("the days left are those of the calendar", () => {
  const now = new Date(2026, 11, 29, 16, 0);
  assert.equal(formatDaysLeft(new Date(2026, 11, 29, 18, 0).toISOString(), now), "Aujourd'hui");
  assert.equal(formatDaysLeft(new Date(2026, 11, 30, 12, 0).toISOString(), now), "Demain");
  assert.equal(formatDaysLeft(new Date(2027, 0, 1, 9, 0).toISOString(), now), "3 jours restants");
});
