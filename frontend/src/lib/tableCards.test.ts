import assert from "node:assert/strict";
import { test } from "node:test";

import { rowCard } from "./tableCards.ts";

const cell = (text: string, span = 1, controls = false) => ({ text, span, controls });

test("a row is named by its first telling cell, not by its number", () => {
  const [number, name, amount] = rowCard(["N°", "Intitulé", "Montant"], [cell("9"), cell("Électricité"), cell("12 000 €")]);
  assert.equal(number.title, false);
  assert.equal(number.label, "N°");
  assert.deepEqual([name.title, name.label], [true, ""]);
  assert.deepEqual([amount.label, amount.wide], ["Montant", false]);
});

test("a cell over several columns keeps the next ones under their own header", () => {
  const cards = rowCard(["Réf.", "Désignation", "Coût", "Vente"], [cell("Total", 2), cell("10 €"), cell("15 €")]);
  assert.deepEqual(cards.map((card) => card.label), ["", "Coût", "Vente"]);
  assert.equal(cards[0].title, true);
});

test("a cell saying nothing is left out, unless it holds a button", () => {
  const cards = rowCard(["Nom", "Lot", ""], [cell("Mémoire"), cell("—"), cell("", 1, true)]);
  assert.deepEqual(cards.map((card) => card.empty), [false, true, false]);
  assert.equal(cards[2].wide, true);
});
