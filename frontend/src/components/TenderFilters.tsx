"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { ACTIVITY_LABELS, FOLLOW_UP_LABELS, formatDate, MARKET_TYPE_LABELS, PROCEDURE_LABELS } from "@/lib/format";
import { REGIONS } from "@/lib/regions";
import { available, type Feature } from "@/services/http";

import { DepartmentMap, describeDepartments } from "./DepartmentMap";
import { Fold } from "./Fold";

/** URL parameters set by the filters, passed as is to GET /api/tenders. */
export type FilterKey =
  | "activity"
  | "marketType"
  | "department"
  | "city"
  | "maxDistanceKm"
  | "procedure"
  | "status"
  | "maxDaysLeft"
  | "deadlineFrom"
  | "deadlineTo"
  | "publishedWithinDays"
  | "minAmount"
  | "maxAmount"
  | "hasLots"
  | "year"
  | "result"
  | "buyer"
  | "winner";

/** Filters of the open consultations. */
export const OPEN_FILTERS: FilterKey[] = [
  "activity",
  "marketType",
  "department",
  "city",
  "maxDistanceKm",
  "procedure",
  "status",
  "maxDaysLeft",
  "deadlineFrom",
  "deadlineTo",
  "publishedWithinDays",
  "minAmount",
  "maxAmount",
  "hasLots",
  "buyer",
];

/** Filters of the awarded contracts; the year is the one of the award. */
export const AWARD_FILTERS: FilterKey[] = [
  "year",
  "activity",
  "marketType",
  "department",
  "city",
  "buyer",
  "winner",
  "minAmount",
  "maxAmount",
];

/** Filters of the past consultations. */
export const PAST_FILTERS: FilterKey[] = [
  "year",
  "result",
  "activity",
  "marketType",
  "procedure",
  "department",
  "city",
  "buyer",
  "minAmount",
  "maxAmount",
];

/**
 * The former region filter: the map now picks regions as departments. A link still
 * carrying it (an old bookmark) shows as its departments and is replaced on the next search.
 */
const LEGACY_REGION = "region";

const DISTANCE_OPTIONS = { "25": "Moins de 25 km", "50": "Moins de 50 km", "100": "Moins de 100 km", "200": "Moins de 200 km" };
const DEADLINE_OPTIONS = { "3": "Dans moins de 3 jours", "7": "Dans moins de 7 jours", "30": "Dans moins de 30 jours" };
const PUBLICATION_OPTIONS = { "1": "Aujourd'hui", "7": "7 derniers jours", "30": "30 derniers jours" };
const LOT_OPTIONS = { true: "Allotis", false: "Sans lots" };
const RESULT_OPTIONS = {
  AWARDED: "Attribuées",
  UNSUCCESSFUL: "Sans suite",
  CANCELLED: "Annulées",
  UNKNOWN: "Résultat non connu",
};
const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Object.fromEntries(
  [0, 1, 2, 3].map((back) => [String(CURRENT_YEAR - back), String(CURRENT_YEAR - back)]),
);

type FieldDef = {
  label: string;
  /** A choice among these options; without them, a typed value. */
  options?: Record<string, string>;
  emptyLabel?: string;
  placeholder?: string;
  amount?: boolean;
  date?: boolean;
};

const FIELDS: Record<Exclude<FilterKey, "department">, FieldDef> = {
  activity: { label: "Type de travaux", options: ACTIVITY_LABELS, emptyLabel: "Tous" },
  marketType: { label: "Type de marché", options: MARKET_TYPE_LABELS, emptyLabel: "Tous" },
  city: { label: "Ville ou code postal", placeholder: "ex. Marseille, 13008" },
  maxDistanceKm: { label: "Distance du siège", options: DISTANCE_OPTIONS, emptyLabel: "Toutes" },
  procedure: { label: "Procédure", options: PROCEDURE_LABELS, emptyLabel: "Toutes" },
  status: { label: "Statut", options: FOLLOW_UP_LABELS, emptyLabel: "Tous" },
  maxDaysLeft: { label: "Date limite", options: DEADLINE_OPTIONS, emptyLabel: "Toutes" },
  deadlineFrom: { label: "À partir du", date: true },
  deadlineTo: { label: "Jusqu'au", date: true },
  publishedWithinDays: { label: "Publication", options: PUBLICATION_OPTIONS, emptyLabel: "Toutes" },
  minAmount: { label: "Montant min. (€ HT)", amount: true },
  maxAmount: { label: "Montant max. (€ HT)", amount: true },
  hasLots: { label: "Lots", options: LOT_OPTIONS, emptyLabel: "Indifférent" },
  year: { label: "Année", options: YEAR_OPTIONS, emptyLabel: "Toutes" },
  result: { label: "Résultat", options: RESULT_OPTIONS, emptyLabel: "Tous" },
  buyer: { label: "Acheteur", placeholder: "ex. Département" },
  winner: { label: "Attributaire", placeholder: "ex. Sudelec" },
};

/** The parts of the side panel, in their order; the first ones also show as « + » chips on the page. */
const SECTIONS: { title: string; keys: FilterKey[] }[] = [
  { title: "Localisation", keys: ["department", "city", "maxDistanceKm"] },
  { title: "Type de travaux", keys: ["activity"] },
  { title: "Année", keys: ["year"] },
  { title: "Date limite", keys: ["maxDaysLeft", "deadlineFrom", "deadlineTo"] },
  { title: "Montant", keys: ["minAmount", "maxAmount"] },
  { title: "Résultat", keys: ["result"] },
  { title: "Type de marché", keys: ["marketType"] },
  { title: "Procédure", keys: ["procedure"] },
  { title: "Statut", keys: ["status"] },
  { title: "Publication", keys: ["publishedWithinDays"] },
  { title: "Lots", keys: ["hasLots"] },
  { title: "Acheteur", keys: ["buyer"] },
  { title: "Attributaire", keys: ["winner"] },
];

/** How many inactive sections show as « + » chips beside « Tous les filtres ». */
const SHORTCUTS = 4;

/** Feature of the backend each filter needs, when not every backend provides it. */
const FILTER_FEATURES: Partial<Record<FilterKey, Feature>> = {
  activity: "activity",
  maxDistanceKm: "distance",
};

/** Departments asked for, from the department list or, on an old link, the region. */
function departmentsOf(params: URLSearchParams): string[] {
  const list = (params.get("department") ?? "")
    .split(",")
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean);
  const region = params.get(LEGACY_REGION);
  return [...new Set([...list, ...(region ? (REGIONS[region] ?? []) : [])])];
}

/** The value of a filter as read in a chip. */
function display(key: FilterKey, value: string): string {
  if (key === "department") {
    return describeDepartments(value.split(","));
  }
  const def = FIELDS[key];
  if (def.amount) {
    return `${Number(value).toLocaleString("fr-FR")} €`;
  }
  if (def.date) {
    return `${key === "deadlineFrom" ? "dès le" : "jusqu'au"} ${formatDate(value)}`;
  }
  return def.options
    ? value
        .split(",")
        .map((item) => def.options?.[item] ?? item)
        .join(", ")
    : value;
}

/** A filter of the panel; a value set elsewhere, such as several statuses from a dashboard link, stays selectable. */
function Field({ name, value }: { name: Exclude<FilterKey, "department">; value: string }) {
  const def = FIELDS[name];
  if (!def.options) {
    const amountProps = def.amount ? { type: "number", min: 0, step: 1000 } : def.date ? { type: "date" } : {};
    return (
      <label>
        {def.label}
        <input name={name} defaultValue={value} placeholder={def.placeholder} {...amountProps} />
      </label>
    );
  }
  const known = value === "" || value in def.options;
  return (
    <label>
      {def.label}
      <select name={name} defaultValue={value}>
        <option value="">{def.emptyLabel}</option>
        {!known && <option value={value}>{display(name, value)}</option>}
        {Object.entries(def.options).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The departments of the location section, chosen on the map. */
function DepartmentPicker({ initial }: { initial: string[] }) {
  const [codes, setCodes] = useState(initial);
  const [mapOpen, setMapOpen] = useState(false);
  return (
    <div className="department-picker">
      <span className="department-picker-label">Départements et régions</span>
      <input type="hidden" name="department" value={codes.join(",")} />
      <div className="department-picker-row">
        <span className={codes.length ? undefined : "muted"}>{codes.length ? describeDepartments(codes) : "Toute la France"}</span>
        <button type="button" onClick={() => setMapOpen(true)}>
          {codes.length ? "Modifier sur la carte" : "Choisir sur la carte"}
        </button>
        {codes.length > 0 && (
          <button type="button" className="link-button" onClick={() => setCodes([])}>
            Effacer
          </button>
        )}
      </div>
      {mapOpen && <DepartmentMap initial={codes} onApply={setCodes} onClose={() => setMapOpen(false)} />}
    </div>
  );
}

type DrawerProps = {
  params: URLSearchParams;
  sections: { title: string; keys: FilterKey[] }[];
  fields: FilterKey[];
  focus: string | null;
  onApply: (changes: Record<string, string | null>) => void;
  onClose: () => void;
};

/** The side panel holding every filter, one folding section each; « Rechercher » applies them all at once. */
function FilterDrawer({ params, sections, fields, focus, onApply, onClose }: DrawerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);

  const value = (key: FilterKey) => (key === "department" ? departmentsOf(params).join(",") : (params.get(key) ?? ""));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const changes: Record<string, string | null> = { page: null, [LEGACY_REGION]: null };
    for (const key of fields) {
      changes[key] = String(form.get(key) ?? "").trim() || null;
    }
    onApply(changes);
    dialog.current?.close();
  };

  const clear = () => {
    onApply(Object.fromEntries([...fields, LEGACY_REGION, "page"].map((key) => [key, null])));
    dialog.current?.close();
  };

  return (
    <dialog
      ref={dialog}
      className="filter-drawer"
      // React passes up the close of the map opened inside: only the panel's own one closes it.
      onClose={(event) => event.target === event.currentTarget && onClose()}
      aria-label="Filtres"
      // A click on the dimmed page, outside the panel, closes it.
      onClick={(event) => event.target === dialog.current && dialog.current.close()}
    >
      <form onSubmit={submit}>
        <header className="filter-drawer-head">
          <h2>Filtres</h2>
          <button type="button" className="link-button" onClick={clear}>
            Effacer les filtres
          </button>
          <button type="button" className="secondary" onClick={() => dialog.current?.close()} aria-label="Fermer">
            ×
          </button>
        </header>

        <div className="filter-drawer-body">
          {sections.map((section) => {
            const keys = section.keys.filter((key) => fields.includes(key));
            const summary = keys
              .map((key) => value(key) && display(key, value(key)))
              .filter(Boolean)
              .join(" · ");
            return (
              <Fold
                key={section.title}
                title={section.title}
                count={summary || undefined}
                open={focus === section.title || (focus === null && Boolean(summary))}
                className="drawer-section"
              >
                {keys.map((key) =>
                  key === "department" ? (
                    <DepartmentPicker key={key} initial={departmentsOf(params)} />
                  ) : (
                    <Field key={key} name={key} value={value(key)} />
                  ),
                )}
              </Fold>
            );
          })}
          {fields.includes("minAmount") && <p className="hint">Un montant non indiqué ne masque pas une ligne.</p>}
        </div>

        <footer className="filter-drawer-foot">
          <button type="submit" className="primary">
            Rechercher
          </button>
        </footer>
      </form>
    </dialog>
  );
}

type Props = {
  params: URLSearchParams;
  onApply: (changes: Record<string, string | null>) => void;
  fields: FilterKey[];
};

/**
 * The filters of a list of tenders: a row of chips on the page, one per active filter
 * (a click on × removes it), and a side panel with all of them.
 */
export function TenderFilters({ params, onApply, fields: wanted }: Props) {
  const [drawer, setDrawer] = useState<{ focus: string | null } | null>(null);
  const fields = wanted.filter((key) => {
    const feature = FILTER_FEATURES[key];
    return !feature || available(feature);
  });
  const sections = SECTIONS.filter((section) => section.keys.some((key) => fields.includes(key)));

  const active = (section: (typeof SECTIONS)[number]) =>
    section.keys
      .filter((key) => fields.includes(key))
      .map((key) => {
        const value = key === "department" ? departmentsOf(params).join(",") : params.get(key);
        return value ? display(key, value) : "";
      })
      .filter(Boolean)
      .join(" · ");

  const activeSections = sections.filter((section) => active(section));
  const shortcuts = sections.filter((section) => !active(section)).slice(0, SHORTCUTS);

  const remove = (section: (typeof SECTIONS)[number]) =>
    onApply({
      page: null,
      ...Object.fromEntries(section.keys.map((key) => [key, null])),
      ...(section.keys.includes("department") ? { [LEGACY_REGION]: null } : {}),
    });

  return (
    <div className="filter-chips">
      <button type="button" className="filter-chip" onClick={() => setDrawer({ focus: null })}>
        Tous les filtres
        {activeSections.length > 0 && <span className="count">{activeSections.length}</span>}
      </button>
      {activeSections.map((section) => (
        <span key={section.title} className="filter-chip active">
          <button type="button" className="filter-chip-open" onClick={() => setDrawer({ focus: section.title })}>
            {section.title} : {active(section)}
          </button>
          <button type="button" className="filter-chip-remove" onClick={() => remove(section)} aria-label={`Retirer le filtre ${section.title}`}>
            ×
          </button>
        </span>
      ))}
      {shortcuts.map((section) => (
        <button key={section.title} type="button" className="filter-chip" onClick={() => setDrawer({ focus: section.title })}>
          + {section.title}
        </button>
      ))}
      {drawer && (
        <FilterDrawer
          params={params}
          sections={sections}
          fields={fields}
          focus={drawer.focus}
          onApply={onApply}
          onClose={() => setDrawer(null)}
        />
      )}
    </div>
  );
}
