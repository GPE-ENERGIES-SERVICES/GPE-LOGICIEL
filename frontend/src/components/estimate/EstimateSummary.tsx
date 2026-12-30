"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { formatMoney, formatNumber, parseNumber } from "@/lib/estimate";
import { Icon, type IconName } from "@/components/Icon";

import { margins } from "./charges";
import { ExtraCostsDialog } from "./ExtraCostsDialog";
import { PriceLevels } from "./PriceLevels";
import { reviseMargin } from "@/services/estimateApi";
import type { Estimate, MarginTarget } from "@/types/estimate";

/** Whole euros, as in the table of a costing software: large amounts stay in their cell. */
const euros = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

function wholeEuros(value: number): string {
  // A margin of nothing is 0, never « -0 ».
  return euros.format(Math.round(value) || 0);
}

const percent = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1 });

/** A rate of nothing is 0 %, never « -0 % ». */
function rate(value: number | null): string {
  return value === null ? "—" : percent.format(Math.round(value * 1000) / 1000 || 0);
}

function share(part: number, whole: number): string {
  return rate(whole > 0 ? part / whole : null);
}

type Slice = { label: string; value: number; color: string };

/** A ring of the shares of the sale: each slice a circle stroke of its length. */
function Ring({ slices }: { slices: Slice[] }) {
  const total = slices.reduce((sum, slice) => sum + Math.max(slice.value, 0), 0);
  const radius = 15.9155; // a circumference of 100
  let offset = 25; // starts at the top
  return (
    <svg viewBox="0 0 42 42" className="estimate-ring" role="img" aria-label="Répartition du prix de vente">
      <circle cx="21" cy="21" r={radius} fill="none" stroke="var(--surface-3)" strokeWidth="7" />
      {total > 0 &&
        slices.map((slice) => {
          const length = (Math.max(slice.value, 0) / total) * 100;
          const circle = (
            <circle
              key={slice.label}
              cx="21"
              cy="21"
              r={radius}
              fill="none"
              stroke={slice.color}
              strokeWidth="7"
              strokeDasharray={`${length} ${100 - length}`}
              strokeDashoffset={offset}
            >
              <title>
                {slice.label} : {formatMoney(slice.value)} ({share(slice.value, total)})
              </title>
            </circle>
          );
          offset -= length;
          return circle;
        })}
    </svg>
  );
}

/**
 * The figures of an estimate as a costing reader checks them: the sale split
 * into supplies and labour with their margins, the hours, and the margin
 * revised by a coefficient. Every figure comes from the backend.
 */
export function EstimateSummary({
  estimate,
  editable,
  revising,
  onRevising,
  extraCosts,
  onExtraCosts,
  onCoefficients,
  onChanged,
}: {
  estimate: Estimate;
  editable: boolean;
  /** Opens the VAT and the coefficients of the estimate. */
  onCoefficients: () => void;
  /** Whether the margin revision is open, from here or from the toolbar. */
  revising: boolean;
  onRevising: (open: boolean) => void;
  /** Whether the site costs and fixed charges are open, from here or from the toolbar. */
  extraCosts: boolean;
  onExtraCosts: (open: boolean) => void;
  onChanged: (estimate: Estimate) => void;
}) {
  const setRevising = onRevising;
  const b = estimate.breakdown;
  const site = estimate.siteCostsHt;
  // Every ratio is on the detailed lines and the site costs: a price typed directly has no known cost.
  const m = margins(estimate, site, estimate.fixedCharges);
  const detailedSale = m.sale;
  const grossRate = m.grossRate;
  const netRate = m.netRate;
  const fixedCharges: number | null = m.fixedCharges;
  const netMargin: number | null = m.net;
  const hours = b.laborHours;
  // Value added per hour: what the sale leaves once the supplies are paid, for each hour worked.
  const vabh = hours > 0 ? (detailedSale - b.supplyCost - site) / hours : null;
  // Average hourly cost of the labour bought.
  const thma = hours > 0 ? b.laborCost / hours : null;
  // Hours the sale pays, supplies deducted, at that average cost: beyond them the job loses money.
  const threshold = thma ? (detailedSale - b.supplyCost - site) / thma : null;

  const rows = [
    { label: "Matériel", cost: b.supplyCost, sale: b.supplySale, family: "supply" },
    { label: "Main d'œuvre", cost: b.laborCost, sale: b.laborSale, family: "labor" },
  ];
  const slices: Slice[] = [
    { label: "Marge matériel", value: b.supplySale - b.supplyCost, color: "var(--est-supply-margin)" },
    { label: "Marge M.O.", value: b.laborSale - b.laborCost, color: "var(--est-labor-margin)" },
    { label: "M.O.", value: b.laborCost, color: "var(--est-labor)" },
    { label: "Matériel", value: b.supplyCost, color: "var(--est-supply)" },
  ];
  if (site > 0) {
    slices.push({ label: "Frais chantier", value: site, color: "var(--est-site)" });
  }
  const ratio = (value: number | null, of: number) =>
    value === null ? "—" : `${formatMoney(value)} (${share(value, of)})`;

  return (
    <aside className="estimate-summary" aria-label="Récapitulatif du chiffrage">
      <div className="estimate-summary-head">
        <Ring slices={slices} />
        <ul className="estimate-ring-legend">
          {slices.map((slice) => (
            <li key={slice.label}>
              <span className="legend-swatch" style={{ background: slice.color }} aria-hidden="true" />
              {slice.label}
              <strong>{share(Math.max(slice.value, 0), detailedSale)}</strong>
            </li>
          ))}
        </ul>
      </div>

      <table className="estimate-summary-table">
        <thead>
          <tr>
            <th />
            <th>Achat €</th>
            <th>Vente €</th>
            <th>Marge €</th>
            <th>%</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th>{row.label}</th>
              <td className={`fill-${row.family}`}>{wholeEuros(row.cost)}</td>
              <td>{wholeEuros(row.sale)}</td>
              <td className={`fill-${row.family}-margin`}>{wholeEuros(row.sale - row.cost)}</td>
              <td>{share(row.sale - row.cost, row.sale)}</td>
            </tr>
          ))}
          {site > 0 && (
            <tr title="Frais chantier, vendus sans marge et répartis sur les prix">
              <th>Frais chantier</th>
              <td className="fill-site">{wholeEuros(site)}</td>
              <td>{wholeEuros(site)}</td>
              <td>—</td>
              <td>—</td>
            </tr>
          )}
          <tr className="total">
            <th>Total</th>
            <td>{wholeEuros(m.cost)}</td>
            <td>{wholeEuros(detailedSale)}</td>
            <td>{wholeEuros(m.gross)}</td>
            <td>{rate(grossRate)}</td>
          </tr>
          {b.undetailedSale > 0 && (
            <tr className="undetailed" title="Prix saisis directement : leur coût n'est pas connu, ils ne comptent pas dans la marge">
              <th>Prix saisis</th>
              <td>—</td>
              <td>{wholeEuros(b.undetailedSale)}</td>
              <td>—</td>
              <td>—</td>
            </tr>
          )}
        </tbody>
      </table>

      <PriceLevels
        estimate={estimate}
        editable={editable}
        onChanged={onChanged}
        onMargin={() => setRevising(true)}
        onCoefficients={onCoefficients}
      />

      <dl className="estimate-indicators">
        <Indicator
          label="Charges fixes"
          help="Les charges fixes de ce chiffrage (bouton Frais chantier), sur la vente."
          value={ratio(fixedCharges, detailedSale)}
        />
        <Indicator label="Marge nette" help="Marge brute moins les charges fixes." value={ratio(netMargin, detailedSale)} />
        <Indicator
          label="V.A.B.H."
          help="Valeur ajoutée brute horaire : (vente − coût du matériel − frais chantier) ÷ nombre d'heures."
          value={vabh === null ? "—" : formatMoney(vabh)}
        />
        <Indicator
          label="T.H.M.A."
          help="Taux horaire moyen d'achat : coût de la main-d'œuvre ÷ nombre d'heures."
          value={thma === null ? "—" : formatMoney(thma)}
        />
        <Indicator
          label="Seuil"
          help="Heures que paie la vente, matériel et frais chantier déduits, au taux horaire moyen : au-delà, le chantier perd de l'argent."
          value={threshold === null ? "—" : `${formatNumber(Math.round(threshold * 100) / 100)} heures`}
        />
      </dl>

      <section className="estimate-total" aria-label="Total devis">
        <h3>Total devis</h3>
        <dl>
          <TotalRow icon="tag" label="Coût matériel HT" value={formatMoney(b.supplyCost)} />
          <TotalRow icon="clock" label="Nb heures" value={formatNumber(hours)} />
          <TotalRow icon="users" label="Coût M.O. HT" value={formatMoney(b.laborCost)} />
          {site > 0 && <TotalRow icon="archive" label="Frais chantier" value={formatMoney(site)} />}
          <TotalRow icon="calculator" label="Total HT" value={formatMoney(estimate.totalHt)} strong />
          <TotalRow icon="calculator" label="Total TTC" value={formatMoney(estimate.totalTtc)} strong />
        </dl>
      </section>

      <div className="estimate-summary-actions">
        {editable && (
          <button type="button" className="primary" onClick={() => setRevising(true)}>
            Révision marge
          </button>
        )}
        <button type="button" onClick={() => onExtraCosts(true)}>
          Frais chantier
        </button>
      </div>
      {extraCosts && (
        <ExtraCostsDialog
          estimate={estimate}
          editable={editable}
          onClose={() => onExtraCosts(false)}
          onChanged={onChanged}
        />
      )}
      {b.undetailedSale > 0 && (
        <p className="hint">
          La marge et les indicateurs ne comptent que les lignes détaillées en matériel et M.O. ; les prix saisis
          directement n&apos;ont pas de coût connu.
        </p>
      )}
      {revising && (
        <MarginDialog
          estimate={estimate}
          grossRate={grossRate}
          netRate={netRate}
          onClose={() => setRevising(false)}
          onChanged={(next) => {
            onChanged(next);
            setRevising(false);
          }}
        />
      )}
    </aside>
  );
}

/** A ratio of the sheet, with what it means on the (i). */
function Indicator({ label, help, value }: { label: string; help: string; value: string }) {
  return (
    <div>
      <dt>
        {label}
        <span className="indicator-help" title={help} aria-label={help} role="img">
          <Icon name="info" size={14} />
        </span>
      </dt>
      <dd>{value}</dd>
    </div>
  );
}

/** A line of the total of the quote: its figure in a filled cell. */
function TotalRow({ icon, label, value, strong = false }: { icon: IconName; label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? "strong" : undefined}>
      <dt>
        <Icon name={icon} size={16} />
        {label}
      </dt>
      <dd>{value}</dd>
    </div>
  );
}

/** The margin wanted, reached by the coefficient of the supplies, of the labour, or of both. */
function MarginDialog({
  estimate,
  grossRate,
  netRate,
  onClose,
  onChanged,
}: {
  estimate: Estimate;
  grossRate: number | null;
  netRate: number | null;
  onClose: () => void;
  onChanged: (estimate: Estimate) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState<MarginTarget>("SUPPLIES");
  const [net, setNet] = useState(false);
  const [value, setValue] = useState(grossRate === null ? "" : String(Math.round(grossRate * 1000) / 10).replace(".", ","));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const margin = parseNumber(value);
    if (margin === null || Number.isNaN(margin) || margin < 0 || margin >= 100) {
      setError("Saisissez une marge entre 0 et 100 %.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      onChanged(await reviseMargin(estimate.id, target, margin / 100, net));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Révision impossible.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog ref={dialog} className="margin-dialog" onClose={onClose} aria-labelledby="margin-title">
      <form onSubmit={submit}>
        <h2 id="margin-title" className="margin-band">
          Révision marge
        </h2>
        <fieldset>
          <legend>Coefficients à ajuster</legend>
          <div className="radio-row">
          {(
            [
              ["SUPPLIES", "Coef Mat."],
              ["LABOR", "Coef M.O."],
              ["BOTH", "Coef Mat. et M.O."],
            ] as const
          ).map(([option, label]) => (
            <label key={option} className="radio">
              <input type="radio" name="target" checked={target === option} onChange={() => setTarget(option)} /> {label}
            </label>
          ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Totaux actuels</legend>
          <p>
            Total HT : <strong>{formatMoney(estimate.totalHt)}</strong>
            <br />
            Marge brute : <strong>{rate(grossRate)}</strong>
            <br />
            Marge nette : <strong>{rate(netRate)}</strong>
          </p>
        </fieldset>
        <fieldset>
          <legend>Nouvelle marge</legend>
          <div className="radio-row">
          <label className="radio">
            <input type="radio" name="kind" checked={!net} onChange={() => setNet(false)} /> Marge brute
          </label>
          <label className="radio">
            <input type="radio" name="kind" checked={net} onChange={() => setNet(true)} /> Marge nette
          </label>
          </div>
          <span className="margin-input">
            <input
              value={value}
              onChange={(event) => setValue(event.target.value)}
              inputMode="decimal"
              aria-label="Nouvelle marge en %"
              autoFocus
            />{" "}
            %
          </span>
        </fieldset>
        {grossRate === null && (
          <p className="banner warning">
            Aucune ligne n&apos;est encore détaillée (prix d&apos;achat du matériel, ou heures de M.O. avec leur taux) : il
            n&apos;y a pas de marge à réviser.
          </p>
        )}
        <p className="hint">
          Le coefficient choisi devient le même sur toutes les lignes détaillées ; les coefficients propres à une ligne
          pour cette famille sont remplacés.
        </p>
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button type="submit" className="primary" disabled={saving}>
            Valider
          </button>
          <button type="button" onClick={() => dialog.current?.close()}>
            Annuler
          </button>
        </div>
      </form>
    </dialog>
  );
}
