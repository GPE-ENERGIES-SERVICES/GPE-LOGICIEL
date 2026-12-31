"use client";

import { useState } from "react";

import { FormDialog } from "@/components/settings/FormDialog";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { parsePercent, percentInput } from "@/lib/estimate";
import { applyPriceLevel } from "@/services/estimateApi";
import type { Estimate, PriceStance } from "@/types/estimate";

type Level = PriceStance["level"];

export const LEVEL_LABELS: Record<Level, string> = {
  AGGRESSIVE: "Agressif",
  NORMAL: "Normal",
  CAUTIOUS: "Prudent",
  CUSTOM: "À la main",
};

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1 });

/** The level of prices of the estimate, chosen in a window among three, or set by hand. */
export function PriceLevelsDialog({
  estimate,
  levels,
  editable,
  onClose,
  onChanged,
  onMargin,
  onCoefficients,
}: {
  estimate: Estimate;
  levels: PriceStance[];
  editable: boolean;
  onClose: () => void;
  onChanged: (estimate: Estimate) => void;
  /** The other ways to set the prices by hand: a margin to reach, or each coefficient. */
  onMargin: () => void;
  onCoefficients: () => void;
}) {
  const current = levels.find((level) => level.current)?.level ?? "CUSTOM";
  const [picked, setPicked] = useState<Level>(current);
  const custom = levels.find((level) => level.level === "CUSTOM");

  const choice = (level: Level, stance?: PriceStance) => {
    // The server refuses only this one: the others are the choice of the user.
    const refused = level === "AGGRESSIVE" && stance?.belowMinimum;
    return (
      <label key={level} className="price-level">
        <input
          type="radio"
          name="level"
          value={level}
          checked={picked === level}
          disabled={!editable || refused}
          onChange={() => setPicked(level)}
        />
        <span>
          <strong>{LEVEL_LABELS[level]}</strong>
          {level === current && <span className="badge verified">Actuel</span>}
          {refused && <small>Impossible : sous votre marge minimale</small>}
        </span>
        {stance && (
          <span className="price-level-figures">
            <strong>{euros.format(stance.totalHt)} HT</strong>
            <small className={stance.belowMinimum ? "error" : undefined}>
              {stance.marginRate !== null && `marge ${percent.format(stance.marginRate)}`}
            </small>
          </span>
        )}
      </label>
    );
  };
  const choices = (
    <div className="price-levels wide" role="radiogroup" aria-label="Niveau de prix">
      {levels.filter((level) => level.level !== "CUSTOM").map((level) => choice(level.level, level))}
      {(editable || custom) && choice("CUSTOM", custom)}
    </div>
  );

  if (!editable) {
    return (
      <SettingsDialog title="Niveau de prix" onClose={onClose}>
        <div className="settings-dialog-body">
          <p className="hint">Ce chiffrage est validé : créez une nouvelle version pour changer de niveau.</p>
          {choices}
        </div>
      </SettingsDialog>
    );
  }
  return (
    <FormDialog
      title="Niveau de prix"
      saveLabel="Appliquer"
      onClose={onClose}
      onSave={async (form) => {
        if (picked !== "CUSTOM") {
          if (picked !== current) {
            onChanged(await applyPriceLevel(estimate.id, picked));
          }
          return;
        }
        const rate = parsePercent(String(form.get("rate") ?? "").replace("−", "-").replace(/^\s*\+/, ""));
        if (rate === null || Number.isNaN(rate) || rate < -0.5 || rate > 1) {
          throw new Error("Saisissez un écart entre -50 et 100 %.");
        }
        onChanged(await applyPriceLevel(estimate.id, "CUSTOM", Math.round(rate * 1000) / 1000));
      }}
    >
      {choices}
      {picked === "CUSTOM" && (
        <>
          <label className="wide">
            Écart avec le prix normal (%)
            <input
              name="rate"
              required
              autoFocus
              inputMode="text"
              placeholder="ex. -5 pour baisser de 5 %"
              defaultValue={custom ? percentInput(custom.rate) : ""}
            />
          </label>
          <p className="hint wide">
            Ou bien{" "}
            <button type="button" className="link-button" onClick={onMargin}>
              viser une marge
            </button>{" "}
            ou{" "}
            <button type="button" className="link-button" onClick={onCoefficients}>
              régler chaque coefficient
            </button>
            .
          </p>
        </>
      )}
    </FormDialog>
  );
}
