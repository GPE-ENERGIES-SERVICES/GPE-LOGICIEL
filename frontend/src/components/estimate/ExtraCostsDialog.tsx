"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { ActionError } from "@/components/ActionError";
import { Icon } from "@/components/Icon";
import { formatMoney, parseNumber } from "@/lib/estimate";
import { saveExtraCosts } from "@/services/estimateApi";
import type { Estimate, ExtraCost } from "@/types/estimate";

import { margins, siteCostsOn, valueOn } from "./charges";

const percent = new Intl.NumberFormat("fr-FR", { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 });

const MODE_LABELS: Record<ExtraCost["mode"], string> = { AMOUNT: "Montant fixe", PERCENT: "Pourcentage" };

/** A line being typed: the value as written, in euros or in %. */
type Row = { code: string; label: string; mode: ExtraCost["mode"]; value: string };

function rowOf(cost: ExtraCost): Row {
  const value = cost.mode === "PERCENT" ? Math.round(cost.amount * 100_000) / 1000 : cost.amount;
  return { code: cost.code ?? "", label: cost.label, mode: cost.mode, value: String(value).replace(".", ",") };
}

/** The line as saved, or null while it is not readable (empty label, value not a number). */
function costOf(row: Row): ExtraCost | null {
  const value = parseNumber(row.value);
  if (!row.label.trim() || value === null || Number.isNaN(value) || value < 0) {
    return null;
  }
  return {
    code: row.code.trim() || null,
    label: row.label.trim(),
    mode: row.mode,
    amount: row.mode === "PERCENT" ? value / 100 : value,
  };
}

const EMPTY_ROW: Row = { code: "", label: "", mode: "AMOUNT", value: "" };

/** The lines of one part: a table typed into, a line added at the bottom. */
function CostTable({
  title,
  rows,
  base,
  editable,
  onRows,
}: {
  title: string;
  rows: Row[];
  /** The total a percentage is taken on. */
  base: number;
  editable: boolean;
  onRows: (rows: Row[]) => void;
}) {
  const change = (index: number, patch: Partial<Row>) =>
    onRows(rows.map((row, at) => (at === index ? { ...row, ...patch } : row)));

  return (
    <table className="extra-costs-table" aria-label={title}>
      <thead>
        <tr>
          <th>Type</th>
          <th>Code</th>
          <th>Libellé</th>
          <th>Mode de calcul</th>
          <th className="number">Valeur</th>
          <th className="number">Total</th>
          <th aria-label="Actions" />
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => {
          const cost = costOf(row);
          return (
            <tr key={index}>
              <td>
                <span className="badge extra-local">Local</span>
              </td>
              <td>
                <input
                  value={row.code}
                  maxLength={30}
                  readOnly={!editable}
                  aria-label={`Code, ligne ${index + 1}`}
                  onChange={(event) => change(index, { code: event.target.value })}
                />
              </td>
              <td>
                <input
                  value={row.label}
                  maxLength={200}
                  readOnly={!editable}
                  required
                  aria-label={`Libellé, ligne ${index + 1}`}
                  placeholder="ex. Nacelle"
                  onChange={(event) => change(index, { label: event.target.value })}
                />
              </td>
              <td>
                <select
                  value={row.mode}
                  disabled={!editable}
                  aria-label={`Mode de calcul, ligne ${index + 1}`}
                  onChange={(event) => change(index, { mode: event.target.value as Row["mode"] })}
                >
                  <option value="AMOUNT">{MODE_LABELS.AMOUNT}</option>
                  <option value="PERCENT">{MODE_LABELS.PERCENT}</option>
                </select>
              </td>
              <td className="number">
                <span className="extra-value">
                  <input
                    value={row.value}
                    inputMode="decimal"
                    readOnly={!editable}
                    required
                    aria-label={`Valeur, ligne ${index + 1}`}
                    onChange={(event) => change(index, { value: event.target.value })}
                  />
                  {row.mode === "PERCENT" ? "%" : "€"}
                </span>
              </td>
              <td className="number">{cost ? formatMoney(valueOn(cost, base)) : "—"}</td>
              <td>
                {editable && (
                  <button
                    type="button"
                    className="secondary danger"
                    aria-label={`Supprimer la ligne ${index + 1}`}
                    onClick={() => onRows(rows.filter((_, at) => at !== index))}
                  >
                    <Icon name="close" size={14} />
                  </button>
                )}
              </td>
            </tr>
          );
        })}
        {rows.length === 0 && (
          <tr>
            <td colSpan={7} className="muted">
              Aucune ligne.
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

/**
 * The site costs, typed by the estimator and spread over the unit prices, and
 * the fixed charges, which only lower the net margin: the figures below change
 * as they are typed, the estimate when they are applied.
 */
export function ExtraCostsDialog({
  estimate,
  editable,
  onClose,
  onChanged,
}: {
  estimate: Estimate;
  editable: boolean;
  onClose: () => void;
  onChanged: (estimate: Estimate) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [siteRows, setSiteRows] = useState(() => estimate.siteCosts.map(rowOf));
  const [chargeRows, setChargeRows] = useState(() => estimate.fixedCharges.map(rowOf));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const siteCosts = siteRows.map(costOf).filter((cost): cost is ExtraCost => cost !== null);
  const localCharges = chargeRows.map(costOf).filter((cost): cost is ExtraCost => cost !== null);
  const siteTotal = siteCostsOn(siteCosts, estimate.baseHt);
  const m = margins(estimate, siteTotal, localCharges);
  const rate = (value: number | null) => (value === null ? "—" : percent.format(Math.round(value * 1000) / 1000 || 0));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const unreadable = [...siteRows, ...chargeRows].findIndex((row) => costOf(row) === null);
    if (unreadable >= 0) {
      setError("Chaque ligne a besoin d'un libellé et d'une valeur positive.");
      return;
    }
    if ([...siteCosts, ...localCharges].some((cost) => cost.mode === "PERCENT" && cost.amount > 1)) {
      setError("Un pourcentage ne peut pas dépasser 100 %.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      onChanged(await saveExtraCosts(estimate.id, siteCosts, localCharges));
      dialog.current?.close();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog ref={dialog} className="margin-dialog extra-costs-dialog" onClose={onClose} aria-labelledby="extra-title">
      <form onSubmit={submit}>
        <h2 id="extra-title" className="margin-band">
          Frais chantier et charges fixes
        </h2>

        <section className="extra-costs-part">
          <div className="extra-costs-head">
            <h3>Frais chantier</h3>
            {editable && (
              <button type="button" onClick={() => setSiteRows([...siteRows, EMPTY_ROW])}>
                + Ajouter un frais
              </button>
            )}
          </div>
          <p className="hint">
            Nacelle, déplacements, installation de chantier… Vendus sans marge, ils sont répartis sur les prix
            unitaires au prorata de chaque ligne : les prix envoyés dans le DPGF les comprennent.
          </p>
          <CostTable title="Frais chantier" rows={siteRows} base={estimate.baseHt} editable={editable} onRows={setSiteRows} />
          <p className="extra-costs-totals">
            Total HT hors frais : <strong>{formatMoney(estimate.baseHt)}</strong>
            <span>|</span>
            Frais chantier : <strong>{formatMoney(siteTotal)}</strong>
            <span>|</span>
            Total HT après application des frais : <strong>{formatMoney(estimate.baseHt + siteTotal)}</strong>
          </p>
        </section>

        <section className="extra-costs-part">
          <div className="extra-costs-head">
            <h3>Charges fixes</h3>
            {editable && (
              <button type="button" onClick={() => setChargeRows([...chargeRows, { ...EMPTY_ROW, mode: "PERCENT" }])}>
                + Ajouter une charge
              </button>
            )}
          </div>
          <p className="hint">
            Propres à ce chiffrage : frais généraux, frais d&apos;agence… Elles ne changent pas les prix, seulement la
            marge nette.
          </p>
          <CostTable
            title="Charges fixes"
            rows={chargeRows}
            base={m.sale}
            editable={editable}
            onRows={setChargeRows}
          />
          <p className="extra-costs-totals">
            Charges fixes : <strong>{formatMoney(m.fixedCharges)} ({rate(m.fixedRate)})</strong>
            <span>|</span>
            Marge brute : <strong>{formatMoney(m.gross)} ({rate(m.grossRate)})</strong>
            <span>|</span>
            Marge nette : <strong>{formatMoney(m.net)} ({rate(m.netRate)})</strong>
          </p>
        </section>

        {error && <ActionError message={error} />}
        <div className="form-actions">
          {editable && (
            <button type="submit" className="primary" disabled={saving}>
              {saving ? "Application…" : "Appliquer les frais chantier"}
            </button>
          )}
          <button type="button" onClick={() => dialog.current?.close()}>
            Fermer
          </button>
        </div>
      </form>
    </dialog>
  );
}
