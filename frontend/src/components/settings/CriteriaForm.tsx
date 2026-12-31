"use client";

import { Fragment, useState, type FormEvent } from "react";

import { ActionError } from "@/components/ActionError";
import { DepartmentPicker } from "@/components/DepartmentPicker";
import { ConfirmDialog } from "@/components/settings/ConfirmDialog";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { ACTIVITY_LABELS, formatDateTime, MARKET_TYPE_LABELS } from "@/lib/format";
import { describeDepartments } from "@/lib/regions";
import { useLoader } from "@/lib/useLoader";
import { getFilterCriteria, previewFilterCriteria, saveFilterCriteria } from "@/services/settingsApi";
import type { CriteriaPreview, FilterCriteria } from "@/types/settings";
import type { MarketType } from "@/types/tender";

/** One value per line or separated by commas. */
function toList(text: string): string[] {
  return text
    .split(/[\n,;]/)
    .map((value) => value.trim())
    .filter(Boolean);
}

function toNumber(text: string): number | null {
  return text.trim() === "" ? null : Number(text);
}

function CriteriaFields({ criteria, onSaved, onCancel }: { criteria: FilterCriteria; onSaved: () => void; onCancel: () => void }) {
  const [departments, setDepartments] = useState(criteria.departments);
  const [marketTypes, setMarketTypes] = useState<MarketType[]>(criteria.marketTypes);
  const [activities, setActivities] = useState<string[]>(criteria.activities ?? []);
  const [minDays, setMinDays] = useState(criteria.minDaysBeforeDeadline?.toString() ?? "");
  const [cpvPrefixes, setCpvPrefixes] = useState(criteria.cpvPrefixes.join(", "));
  const [keywords, setKeywords] = useState(criteria.keywords.join("\n"));
  const [excludedKeywords, setExcludedKeywords] = useState(criteria.excludedKeywords.join("\n"));
  const [minAmount, setMinAmount] = useState(criteria.minAmount?.toString() ?? "");
  const [maxAmount, setMaxAmount] = useState(criteria.maxAmount?.toString() ?? "");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<CriteriaPreview | null>(null);

  const typed: FilterCriteria = {
    departments,
    marketTypes,
    activities,
    minDaysBeforeDeadline: toNumber(minDays),
    cpvPrefixes: toList(cpvPrefixes),
    keywords: toList(keywords),
    excludedKeywords: toList(excludedKeywords),
    minAmount: toNumber(minAmount),
    maxAmount: toNumber(maxAmount),
  };

  const toggleMarketType = (type: MarketType) =>
    setMarketTypes((current) => (current.includes(type) ? current.filter((t) => t !== type) : [...current, type]));
  const toggleActivity = (code: string) =>
    setActivities((current) => (current.includes(code) ? current.filter((c) => c !== code) : [...current, code]));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setWorking(true);
    setError(null);
    try {
      setPreview(await previewFilterCriteria(typed));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Vérification impossible.");
    } finally {
      setWorking(false);
    }
  };

  return (
    <form className="criteria" onSubmit={submit}>
      <p className="hint">
        Un appel d&apos;offres est retenu s&apos;il respecte tous les critères obligatoires et au moins un critère
        métier (code CPV ou mot-clé). Une information absente de l&apos;avis ne l&apos;écarte jamais. Un champ vide
        signifie que le critère n&apos;est pas utilisé.
      </p>
      <p className="hint">
        Les domaines et les départements choisissent aussi les marchés signés récupérés chaque matin dans « Marchés
        attribués » (tous les domaines si aucun n&apos;est coché). Les « AO à venir » suivent les mêmes critères que
        les appels d&apos;offres.
      </p>

      <fieldset>
        <legend>Critères obligatoires</legend>
        <DepartmentPicker name="departments" initial={departments} onChange={setDepartments} />
        <div className="field">
          <span>Types de marché</span>
          <div className="checkboxes">
            {(Object.keys(MARKET_TYPE_LABELS) as MarketType[]).map((type) => (
              <label key={type} className="inline">
                <input
                  type="checkbox"
                  checked={marketTypes.includes(type)}
                  onChange={() => toggleMarketType(type)}
                />
                {MARKET_TYPE_LABELS[type]}
              </label>
            ))}
          </div>
        </div>
        <div className="field">
          <span>Domaines</span>
          <div className="checkboxes">
            {Object.entries(ACTIVITY_LABELS).map(([code, label]) => (
              <label key={code} className="inline">
                <input type="checkbox" checked={activities.includes(code)} onChange={() => toggleActivity(code)} />
                {label}
              </label>
            ))}
          </div>
        </div>
        <label>
          Délai minimum avant la date limite (jours)
          <input type="number" min={0} max={365} value={minDays} onChange={(e) => setMinDays(e.target.value)} />
        </label>
        <div className="row">
          <label>
            Montant minimum (€ HT)
            <input type="number" min={0} value={minAmount} onChange={(e) => setMinAmount(e.target.value)} />
          </label>
          <label>
            Montant maximum (€ HT)
            <input type="number" min={0} value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} />
          </label>
        </div>
        <label>
          Mots-clés exclus (un par ligne)
          <textarea rows={3} value={excludedKeywords} onChange={(e) => setExcludedKeywords(e.target.value)} />
        </label>
      </fieldset>

      <fieldset>
        <legend>Critères métier (au moins un doit correspondre)</legend>
        <label>
          Débuts de codes CPV
          <input
            value={cpvPrefixes}
            onChange={(e) => setCpvPrefixes(e.target.value)}
            placeholder="4531, 45261215, 09331"
          />
        </label>
        <label>
          Mots-clés recherchés dans le titre, la description et les lots (un par ligne)
          <textarea rows={5} value={keywords} onChange={(e) => setKeywords(e.target.value)} />
        </label>
      </fieldset>

      {error && <ActionError message={error} />}
      <div className="form-actions">
        <button type="button" className="secondary" onClick={onCancel}>
          Annuler
        </button>
        <button type="submit" className="primary" disabled={working} aria-busy={working}>
          Voir l&apos;effet avant d&apos;enregistrer
        </button>
      </div>
      {preview && (
        <ConfirmDialog
          title="Ce que ça change"
          action="Enregistrer les critères"
          onConfirm={async () => {
            await saveFilterCriteria(typed);
            onSaved();
          }}
          onClose={() => setPreview(null)}
        >
          <p>
            Parmi les appels d&apos;offres ouverts, <strong>{preview.after.toLocaleString("fr-FR")}</strong> seraient
            gardés, contre {preview.kept.toLocaleString("fr-FR")} aujourd&apos;hui.
          </p>
          <ul>
            <li>{preview.added.toLocaleString("fr-FR")} arriveraient dans la liste</li>
            <li>{preview.removed.toLocaleString("fr-FR")} partiraient dans « Hors critères »</li>
          </ul>
          <p className="hint">Rien n&apos;est supprimé : tout est trié à nouveau si vous changez d&apos;avis.</p>
        </ConfirmDialog>
      )}
    </form>
  );
}

/** The criteria as sentences; what is not used is said so. */
function CriteriaSummary({ criteria }: { criteria: FilterCriteria }) {
  const amount = (value: number) => `${value.toLocaleString("fr-FR")} € HT`;
  const listed = (values: string[]) => (values.length > 0 ? values.join(", ") : null);
  const amounts = [
    criteria.minAmount !== null && `au moins ${amount(criteria.minAmount)}`,
    criteria.maxAmount !== null && `au plus ${amount(criteria.maxAmount)}`,
  ].filter(Boolean);
  const rows: [string, string | null, string][] = [
    ["Départements", describeDepartments(criteria.departments) || null, "Toute la France"],
    ["Types de marché", listed(criteria.marketTypes.map((type) => MARKET_TYPE_LABELS[type])), "Tous"],
    ["Domaines", listed((criteria.activities ?? []).map((code) => ACTIVITY_LABELS[code] ?? code)), "Tous"],
    [
      "Délai avant la date limite",
      criteria.minDaysBeforeDeadline === null ? null : `${criteria.minDaysBeforeDeadline} jours au moins`,
      "Aucun minimum",
    ],
    ["Montant", listed(amounts as string[]), "Tous"],
    ["Codes CPV", listed(criteria.cpvPrefixes), "Aucun"],
    ["Mots-clés recherchés", listed(criteria.keywords), "Aucun"],
    ["Mots-clés exclus", listed(criteria.excludedKeywords), "Aucun"],
  ];
  return (
    <dl className="settings-rows">
      {rows.map(([label, value, unused]) => (
        <Fragment key={label}>
          <dt>{label}</dt>
          <dd>{value ?? <span className="muted">{unused}</span>}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

/** The criteria in force, changed only when asked, and after seeing what it would change. */
export function CriteriaForm() {
  const { data, error, reload } = useLoader(() => getFilterCriteria(), "criteria");
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  if (error) {
    return <p className="error">{error}</p>;
  }
  if (!data) {
    return <p className="muted">Chargement…</p>;
  }
  return (
    <>
      <CriteriaSummary criteria={data} />
      {editing && (
        <SettingsDialog title="Modifier les critères" onClose={() => setEditing(false)} wide>
          <div className="settings-dialog-body">
            <CriteriaFields
              criteria={data}
              onCancel={() => setEditing(false)}
              onSaved={() => {
                setEditing(false);
                setSaved(true);
                reload();
              }}
            />
          </div>
        </SettingsDialog>
      )}
      <div className="form-actions">
        <button
          type="button"
          onClick={() => {
            setSaved(false);
            setEditing(true);
          }}
        >
          Modifier les critères
        </button>
        {saved && <span className="settings-saved">Critères enregistrés, les appels d&apos;offres sont triés à nouveau</span>}
        {!saved && data.updatedAt && (
          <span className="muted">
            Changés le {formatDateTime(data.updatedAt)}
            {data.updatedBy ? ` par ${data.updatedBy}` : ""}
          </span>
        )}
      </div>
    </>
  );
}
