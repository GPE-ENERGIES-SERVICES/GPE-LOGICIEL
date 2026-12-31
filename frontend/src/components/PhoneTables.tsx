"use client";

import { useEffect } from "react";

import { rowCard } from "@/lib/tableCards";
import { usePhone } from "@/lib/usePhone";

/** Sheets to calculate in, and the tables of a document being written: these stay tables. */
const KEPT = ".estimate-grid, .estimate-summary-table, .extra-costs-table, .price-totals, [contenteditable] table, .memoir-body table";

function toCards() {
  for (const table of document.querySelectorAll("table")) {
    if (!table.tHead || table.matches(KEPT)) {
      continue;
    }
    table.dataset.cards = "";
    const headers = [...(table.tHead.rows[0]?.cells ?? [])].flatMap((th) => [
      (th.textContent ?? "").trim(),
      ...Array<string>(th.colSpan - 1).fill(""),
    ]);
    for (const row of [...table.tBodies, ...(table.tFoot ? [table.tFoot] : [])].flatMap((part) => [...part.rows])) {
      const cells = [...row.cells];
      const cards = rowCard(
        headers,
        cells.map((cell) => ({
          text: (cell.textContent ?? "").trim(),
          span: cell.colSpan,
          controls: cell.querySelector("button, input, select, textarea, img, svg") !== null,
        })),
      );
      cells.forEach((cell, index) => {
        const card = cards[index];
        cell.dataset.label = card.label;
        cell.toggleAttribute("data-title", card.title);
        cell.toggleAttribute("data-wide", card.wide);
        cell.toggleAttribute("data-empty", card.empty);
      });
    }
  }
}

/**
 * On a phone, every table of the application reads as cards, one per row: the
 * cells get the name of their column here, globals.css draws them.
 */
export function PhoneTables() {
  const phone = usePhone();
  useEffect(() => {
    if (!phone) {
      return;
    }
    // A timer, not an animation frame: these wait while the window is behind another.
    let timer = setTimeout(toCards);
    const observer = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(toCards);
    });
    observer.observe(document.body, { childList: true, characterData: true, subtree: true });
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      document.querySelectorAll<HTMLTableElement>("table[data-cards]").forEach((table) => delete table.dataset.cards);
    };
  }, [phone]);
  return null;
}
