import assert from "node:assert/strict";
import { test } from "node:test";

import type { AiWork } from "@/types/aiWork";

import { isOnItsPage, workLabel, workLink } from "./aiWorks.ts";

const work = (more: Partial<AiWork>): AiWork => ({
  id: "analysis-1",
  kind: "DCE_SUMMARY",
  state: "RUNNING",
  title: "Marché",
  page: "/tenders/12#fiche",
  startedAt: "2026-12-31T08:00:00Z",
  done: null,
  total: null,
  message: null,
  resumePath: null,
  ...more,
});

test("un travail en cours ne s'affiche pas en double sur sa page", () => {
  assert.equal(isOnItsPage(work({}), { pathname: "/tenders/12", hash: "#dce" }), true);
  assert.equal(isOnItsPage(work({}), { pathname: "/tenders/123", hash: "" }), false);
  assert.equal(isOnItsPage(work({}), { pathname: "/", hash: "" }), false);
});

test("la fin est annoncée sauf dans l'onglet qui montre le résultat", () => {
  const done = work({ state: "DONE" });
  assert.equal(isOnItsPage(done, { pathname: "/tenders/12", hash: "#chiffrage" }), false);
  assert.equal(isOnItsPage(done, { pathname: "/tenders/12", hash: "#rc-ccap" }), true);
  const memoir = work({ id: "memoir-3", kind: "MEMOIR_SECTION", page: "/memoirs/3", state: "DONE", done: 4, total: 4 });
  assert.equal(isOnItsPage(memoir, { pathname: "/memoirs/3", hash: "" }), true);
  assert.equal(workLabel(memoir), "Rédaction du mémoire");
});

test("un appel que sa page ne suit plus reste affiché, même en y revenant", () => {
  const call = work({ id: "call-9", kind: "RESPONSE_PIECE", page: "/tenders/12" });
  assert.equal(isOnItsPage(call, { pathname: "/tenders/12", hash: "#reponse" }), false);
  assert.equal(workLink(call), "/tenders/12#reponse");
});
