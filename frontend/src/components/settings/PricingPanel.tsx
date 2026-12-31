"use client";

import { useState, type FormEvent } from "react";

import { ActionError } from "@/components/ActionError";
import {
  COMPONENT_TYPE_LABELS,
  COMPONENT_TYPES,
  formatMoney,
  numberInput,
  parseNumber,
  parsePercent,
  percentInput,
} from "@/lib/estimate";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { useLoader } from "@/lib/useLoader";
import { createRate, deleteRate, getPricingSettings, getRates, updatePricingSettings, updateRate } from "@/services/estimateApi";
import { getCostReferences } from "@/services/priceLibraryApi";
import type { ComponentType, FeeRates, PricingRate, RateInput } from "@/types/estimate";

const FEES: { key: keyof FeeRates; label: string }[] = [
  { key: "agencyFeeRate", label: "Frais d'agence" },
  { key: "overheadRate", label: "Frais généraux" },
  { key: "serviceFeeRate", label: "Frais de service" },
];

/**
 * The settings of GPE for its estimates: VAT rate and coefficients given to a
 * new estimate, and the rates picked in an estimate (hour of a profile,
 * kilometre, day of rental). An estimate copies them: a change here changes
 * no estimate already made.
 */
export function PricingPanel() {
  const settings = useLoader(() => getPricingSettings(), "pricing-settings");
  const rates = useLoader(() => getRates(), "pricing-rates");
  const usual = useLoader(() => getCostReferences(), "cost-references");
  // The rate being changed, a new one, or the values given to a new estimate.
  const [editing, setEditing] = useState<number | "new" | "values" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const vatRate = parsePercent(String(form.get("vat") ?? ""));
    const coefficients: Partial<Record<ComponentType, number>> = {};
    for (const type of COMPONENT_TYPES) {
      const value = parseNumber(String(form.get(type) ?? ""));
      if (value === null || Number.isNaN(value) || value <= 0) {
        setError(`Coefficient « ${COMPONENT_TYPE_LABELS[type]} » invalide.`);
        return;
      }
      coefficients[type] = value;
    }
    if (vatRate === null || Number.isNaN(vatRate)) {
      setError("Taux de TVA invalide.");
      return;
    }
    const fees = {} as FeeRates;
    for (const fee of FEES) {
      const value = parsePercent(String(form.get(fee.key) ?? ""));
      if (value === null || Number.isNaN(value) || value < 0 || value >= 1) {
        setError(`Taux « ${fee.label} » invalide.`);
        return;
      }
      fees[fee.key] = value;
    }
    const priceIndexRate = parsePercent(String(form.get("priceIndexRate") ?? ""));
    if (priceIndexRate === null || Number.isNaN(priceIndexRate) || priceIndexRate <= -1 || priceIndexRate >= 1) {
      setError("Taux d'actualisation des prix invalide.");
      return;
    }
    // Typed as a discount: « 10 » lowers the prices by 10 %.
    const [discount, cautiousRate, minMarginRate] = ["discount", "cautiousRate", "minMarginRate"].map((name) =>
      parsePercent(String(form.get(name) ?? "")),
    );
    if ([discount, cautiousRate, minMarginRate].some((rate) => rate === null || Number.isNaN(rate) || rate < 0 || rate >= 1)) {
      setError("Niveaux de prix et marge minimale : des pourcentages entre 0 et 100.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updatePricingSettings({
        vatRate,
        coefficients,
        ...fees,
        priceIndexRate,
        aggressiveRate: -discount!,
        cautiousRate: cautiousRate!,
        minMarginRate: minMarginRate!,
      });
      setMessage("Paramètres enregistrés : ils s'appliquent aux prochains chiffrages.");
      setEditing(null);
      settings.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  };

  const edited = editing === "new" ? undefined : rates.data?.find((rate) => rate.id === editing);

  const edit = (rate: number | "new" | "values" | null) => {
    setError(null);
    setEditing(rate);
  };

  const saveRate = async (rate: RateInput, id?: number) => {
    setError(null);
    try {
      await (id === undefined ? createRate(rate) : updateRate(id, rate));
      setEditing(null);
      rates.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    }
  };

  return (
    <>
      <section className="card">
        <div className="card-head">
          <h2>Valeurs d&apos;un nouveau chiffrage</h2>
          <button type="button" onClick={() => edit("values")} disabled={!settings.data}>
            Modifier
          </button>
        </div>
        {message && <p className="banner success">{message}</p>}
        {settings.data && COMPONENT_TYPES.every((type) => settings.data?.coefficients[type] === 1) && (
          <p className="banner warning">
            Tous les coefficients sont à 1 : les chiffrages vendent au prix coûtant, sans marge.
          </p>
        )}
        {settings.data && (
          <div className="company-groups">
            <div>
              <h3>Coefficients</h3>
              <dl className="facts rows">
                {COMPONENT_TYPES.map((type) => (
                  <div key={type}>
                    <dt>{COMPONENT_TYPE_LABELS[type]}</dt>
                    <dd>{numberInput(settings.data?.coefficients[type])}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div>
              <h3>Niveaux de prix</h3>
              <dl className="facts rows">
                <div>
                  <dt>Agressif</dt>
                  <dd>− {percentInput(-settings.data.aggressiveRate)} %</dd>
                </div>
                <div>
                  <dt>Prudent</dt>
                  <dd>+ {percentInput(settings.data.cautiousRate)} %</dd>
                </div>
                <div>
                  <dt>Marge minimale</dt>
                  <dd>{percentInput(settings.data.minMarginRate)} %</dd>
                </div>
              </dl>
            </div>
            <div>
              <h3>TVA et frais</h3>
              <dl className="facts rows">
                <div>
                  <dt>TVA</dt>
                  <dd>{percentInput(settings.data.vatRate)} %</dd>
                </div>
                {FEES.map((fee) => (
                  <div key={fee.key}>
                    <dt>{fee.label}</dt>
                    <dd>{percentInput(settings.data?.[fee.key])} %</dd>
                  </div>
                ))}
                <div>
                  <dt>Hausse des prix par an</dt>
                  <dd>{percentInput(settings.data.priceIndexRate)} %</dd>
                </div>
              </dl>
            </div>
          </div>
        )}
      </section>

      {settings.data && editing === "values" && (
        <SettingsDialog title="Valeurs d'un nouveau chiffrage" onClose={() => edit(null)} wide>
          <div className="settings-dialog-body">
            {error && <ActionError message={error} />}
            <form onSubmit={saveSettings}>
              <h3>Coefficients</h3>
              <div className="number-grid">
                {COMPONENT_TYPES.map((type) => (
                  <label key={type}>
                    {COMPONENT_TYPE_LABELS[type]}
                    <input name={type} required inputMode="decimal" defaultValue={numberInput(settings.data?.coefficients[type])} />
                  </label>
                ))}
              </div>
              {usual.data?.supplyCoefficient && (
                <p className="hint">
                  Dans vos {usual.data.quotes} devis Esabora, le plus souvent : matériel {numberInput(usual.data.supplyCoefficient)},
                  main-d&apos;œuvre {numberInput(usual.data.laborCoefficient)}, heure à {formatMoney(usual.data.hourlyCost)}.
                </p>
              )}
              <h3>Niveaux de prix</h3>
              <div className="number-grid">
                <label>
                  Agressif : baisse (%)
                  <input name="discount" required inputMode="decimal" defaultValue={percentInput(-settings.data.aggressiveRate)} />
                </label>
                <label>
                  Prudent : hausse (%)
                  <input name="cautiousRate" required inputMode="decimal" defaultValue={percentInput(settings.data.cautiousRate)} />
                </label>
                <label title="En dessous, le niveau agressif est refusé">
                  Marge minimale (%)
                  <input name="minMarginRate" required inputMode="decimal" defaultValue={percentInput(settings.data.minMarginRate)} />
                </label>
              </div>
              <h3>TVA et frais</h3>
              <div className="number-grid">
                <label>
                  TVA (%)
                  <input name="vat" required inputMode="decimal" defaultValue={percentInput(settings.data.vatRate)} />
                </label>
                {FEES.map((fee) => (
                  <label key={fee.key}>
                    {fee.label} (%)
                    <input name={fee.key} required inputMode="decimal" defaultValue={percentInput(settings.data?.[fee.key])} />
                  </label>
                ))}
                <label title="Un prix de 2020 repris en 2026 à 3 % par an est multiplié par 1,03⁶">
                  Hausse des prix par an (%)
                  <input name="priceIndexRate" required inputMode="decimal" defaultValue={percentInput(settings.data.priceIndexRate)} />
                </label>
              </div>
              <p className="hint">
                Prix de vente = coût × coefficient. Les frais ne changent aucun prix : ils donnent la marge nette de
                l&apos;export Excel. Les chiffrages déjà faits gardent leurs valeurs.
              </p>
              <div className="form-actions">
                <button type="submit" className="primary" disabled={saving}>
                  {saving ? "Enregistrement…" : "Enregistrer"}
                </button>
                <button type="button" className="secondary" onClick={() => edit(null)} disabled={saving}>
                  Annuler
                </button>
              </div>
            </form>
          </div>
        </SettingsDialog>
      )}

      <section className="card">
        <div className="card-head">
          <h2>Coûts horaires, déplacements et location</h2>
          <button type="button" onClick={() => edit("new")}>
            Ajouter un taux
          </button>
        </div>
      {rates.data && rates.data.length === 0 && <p className="muted">Aucun taux.</p>}
      {rates.data && rates.data.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Libellé</th>
              <th>Type</th>
              <th className="number">Coût</th>
              <th>Actif</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rates.data.map((rate) => (
                <tr key={rate.id} className={rate.active ? undefined : "row-muted"}>
                  <td>{rate.code}</td>
                  <td>{rate.label}</td>
                  <td>{COMPONENT_TYPE_LABELS[rate.type]}</td>
                  <td className="number">
                    {formatMoney(rate.cost)} / {rate.unit}
                  </td>
                  <td>{rate.active ? "Oui" : "Non"}</td>
                  <td className="row-actions">
                    <button type="button" className="secondary" onClick={() => edit(rate.id)}>
                      Modifier
                    </button>
                  </td>
                </tr>
            ))}
          </tbody>
        </table>
      )}
      {(editing === "new" || edited) && (
        <SettingsDialog title={edited ? `Modifier le taux ${edited.code}` : "Ajouter un taux"} onClose={() => edit(null)} wide>
          <div className="settings-dialog-body">
            {error && <ActionError message={error} />}
            <RateForm
              rate={edited}
              onCancel={() => edit(null)}
              onSubmit={(input) => saveRate(input, edited?.id)}
              onDelete={
                edited &&
                (async () => {
                  if (window.confirm(`Supprimer le taux ${edited.code} ? Les chiffrages gardent le coût copié.`)) {
                    try {
                      await deleteRate(edited.id);
                      edit(null);
                      rates.reload();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Suppression impossible.");
                    }
                  }
                })
              }
            />
          </div>
        </SettingsDialog>
      )}
      </section>
      {((error && editing === null) || settings.error || rates.error) && (
        <ActionError message={error ?? settings.error ?? rates.error} />
      )}
    </>
  );
}

function RateForm({
  rate,
  onSubmit,
  onCancel,
  onDelete,
}: {
  rate?: PricingRate;
  onSubmit: (input: RateInput) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const cost = parseNumber(String(form.get("cost") ?? ""));
    if (cost === null || Number.isNaN(cost) || cost < 0) {
      setError("Coût invalide.");
      return;
    }
    onSubmit({
      code: String(form.get("code") ?? "").trim(),
      label: String(form.get("label") ?? "").trim(),
      type: String(form.get("type")) as ComponentType,
      unit: String(form.get("unit") ?? "").trim(),
      cost,
      active: form.get("active") === "on",
    });
  };

  return (
    <form className="estimate-form" onSubmit={submit}>
      <div className="form-grid">
        <label>
          Code
          <input name="code" required maxLength={30} pattern="[A-Za-z0-9_\-]+" defaultValue={rate?.code ?? ""} placeholder="ELEC" />
        </label>
        <label>
          Libellé
          <input name="label" required maxLength={200} defaultValue={rate?.label ?? ""} placeholder="Heure d'électricien" />
        </label>
        <label>
          Type
          <select name="type" defaultValue={rate?.type ?? "LABOR"}>
            {COMPONENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {COMPONENT_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Unité
          <input name="unit" required maxLength={20} defaultValue={rate?.unit ?? "h"} />
        </label>
        <label>
          Coût HT
          <input name="cost" required inputMode="decimal" defaultValue={numberInput(rate?.cost)} />
        </label>
      </div>
      <label className="inline">
        <input type="checkbox" name="active" defaultChecked={rate?.active ?? true} /> Actif (proposé dans les chiffrages)
      </label>
      <div className="form-actions">
        <button type="submit" className="primary">
          Enregistrer
        </button>
        <button type="button" className="secondary" onClick={onCancel}>
          Annuler
        </button>
        {onDelete && (
          <button type="button" className="secondary danger" onClick={onDelete}>
            Supprimer
          </button>
        )}
        {error && <ActionError message={error} />}
      </div>
    </form>
  );
}
