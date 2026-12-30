"use client";

import { useState } from "react";

import { FormDialog } from "@/components/settings/FormDialog";
import { parsePercent, percentInput } from "@/lib/estimate";
import { useLoader } from "@/lib/useLoader";
import { applyPriceLevel, getPriceLevels } from "@/services/estimateApi";
import type { Estimate, PriceStance } from "@/types/estimate";

const LABELS: Record<PriceStance["level"], string> = { AGGRESSIVE: "Agressif", NORMAL: "Normal", CAUTIOUS: "Prudent", CUSTOM: "À la main" };

const euros = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const signed = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1, signDisplay: "always" });
const percent = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1 });

/** The estimate at three levels of prices, side by side, and the choice of one, or of another by hand. */
export function PriceLevels({
  estimate,
  editable,
  onChanged,
  onMargin,
  onCoefficients,
}: {
  estimate: Estimate;
  editable: boolean;
  /** The other ways to set the prices by hand: a margin to reach, or each coefficient. */
  onMargin: () => void;
  onCoefficients: () => void;
  onChanged: (estimate: Estimate) => void;
}) {
  const levels = useLoader(() => getPriceLevels(estimate.id), `${estimate.id}#${estimate.updatedAt}`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [byHand, setByHand] = useState(false);

  const apply = async (level: PriceStance["level"]) => {
    setBusy(true);
    setError(null);
    try {
      onChanged(await applyPriceLevel(estimate.id, level));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Changement impossible.");
    } finally {
      setBusy(false);
    }
  };

  // Without a line whose cost is known, the three levels would be the same.
  if (levels.error || !levels.data?.some((level) => level.marginRate !== null)) {
    return null;
  }
  const custom = levels.data.find((level) => level.level === "CUSTOM");
  const openInstead = (open: () => void) => {
    setByHand(false);
    open();
  };
  return (
    <section aria-label="Niveau de prix">
      <table className="estimate-summary-table price-levels">
        <thead>
          <tr>
            <th>Niveau de prix</th>
            <th>Total HT €</th>
            <th>Marge</th>
            <th aria-label="Choix" />
          </tr>
        </thead>
        <tbody>
          {levels.data.map((level) => (
            <tr key={level.level}>
              <th>
                {LABELS[level.level]}
                {level.level === "CUSTOM" && level.rate !== null && (
                  <span className="muted"> {signed.format(level.rate)}</span>
                )}
              </th>
              <td>{euros.format(level.totalHt)}</td>
              <td
                className={level.belowMinimum ? "error" : undefined}
                title={level.belowMinimum ? "Sous la marge minimale des paramètres du chiffrage" : undefined}
              >
                {level.marginRate === null ? "—" : percent.format(level.marginRate)}
              </td>
              <td>
                {level.level === "CUSTOM" && editable ? (
                  <button type="button" className="secondary" onClick={() => setByHand(true)}>
                    Modifier
                  </button>
                ) : level.current ? (
                  <span className="badge verified">Actuel</span>
                ) : (
                  editable && (
                    <button type="button" className="secondary" disabled={busy || level.belowMinimum} onClick={() => apply(level.level)}>
                      Choisir
                    </button>
                  )
                )}
              </td>
            </tr>
          ))}
          {!custom && editable && (
            <tr>
              <th colSpan={3}>{LABELS.CUSTOM}</th>
              <td>
                <button type="button" className="secondary" onClick={() => setByHand(true)}>
                  Régler
                </button>
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {error && <p className="error">{error}</p>}
      {byHand && (
        <FormDialog
          title="Régler les prix à la main"
          onClose={() => setByHand(false)}
          onSave={async (form) => {
            const rate = parsePercent(String(form.get("rate") ?? "").replace("−", "-").replace(/^\s*\+/, ""));
            if (rate === null || Number.isNaN(rate) || rate < -0.5 || rate > 1) {
              throw new Error("Saisissez un écart entre -50 et 100 %.");
            }
            onChanged(await applyPriceLevel(estimate.id, "CUSTOM", Math.round(rate * 1000) / 1000));
          }}
        >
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
            <button type="button" className="link-button" onClick={() => openInstead(onMargin)}>
              viser une marge
            </button>{" "}
            ou{" "}
            <button type="button" className="link-button" onClick={() => openInstead(onCoefficients)}>
              régler chaque coefficient
            </button>
            .
          </p>
        </FormDialog>
      )}
    </section>
  );
}
