"use client";

import { useState, type ReactNode } from "react";

import { ActionError } from "@/components/ActionError";
import { EquipmentSection } from "@/components/EquipmentSection";
import { Fold } from "@/components/Fold";
import { usePaged } from "@/components/Pager";
import { ReadText } from "@/components/ReadText";
import { FormDialog } from "@/components/settings/FormDialog";
import { SourceMark } from "@/components/SourceMark";
import { TechnicalItems } from "@/components/estimate/TechnicalItems";
import { formatDateTime } from "@/lib/format";
import { refreshData, useLoader } from "@/lib/useLoader";
import {
  addTechnicalLine,
  deleteTechnicalLine,
  detailEquipment,
  getTechnicalChoices,
  prefillTechnicalChoices,
  QUESTION_STATUS_LABELS,
  REQUIREMENT_STATUS_LABELS,
  saveTechnicalChoices,
  updateTechnicalLine,
  validateTechnicalChoices,
  VALORISATION_LABELS,
  type ChosenEquipment,
  type LineInput,
  type LineKind,
  type TechnicalChoices,
  type TechnicalLine,
  type TechnicalSource,
  type TechnicalView,
} from "@/services/technicalApi";
import { sourceHref } from "@/lib/source";

const decimal = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 });

function shown(value: number | null | undefined): string {
  return value === null || value === undefined ? "" : String(value).replace(".", ",");
}

function textOf(form: FormData, name: string): string | null {
  return String(form.get(name) ?? "").trim() || null;
}

/** A number as typed in French (« 162,84 »), none when left empty. */
function numberOf(form: FormData, name: string): number | null {
  const text = textOf(form, name);
  if (text === null) {
    return null;
  }
  const value = Number(text.replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(value)) {
    throw new Error(`« ${text} » n'est pas un nombre.`);
  }
  return value;
}

/** Where the AI read a value nobody changed yet; « IA » alone when the page is not known. */
function Mark({ source }: { source: TechnicalSource | null | undefined }) {
  if (!source) {
    return null;
  }
  return source.fileName ? (
    // shortcut: linked without checking the piece has a PDF; a piece that has none opens an error.
    <SourceMark
      name={source.fileName}
      page={source.page}
      href={source.documentId !== null && source.page ? sourceHref(source.documentId, source.page, source.quote) : null}
    />
  ) : (
    <span className="ai-mark" title={source.quote ?? "Lu par l'IA dans le DCE, à vérifier"}>
      IA
    </span>
  );
}

/** The tab, the memoir and the estimate read the choices again. */
function refresh(tenderId: number) {
  refreshData(`technical-${tenderId}`, `equipment-${tenderId}`);
}

type ChoiceField = keyof TechnicalChoices;

const NUMBERS: ChoiceField[] = ["requestedKwc", "yieldKwhKwc", "productionMwh"];

const FIELDS: Record<ChoiceField, { label: string; placeholder?: string }> = {
  requestedKwc: { label: "Puissance demandée (kWc)" },
  yieldKwhKwc: { label: "Productible (kWh/kWc/an)" },
  productionMwh: { label: "Production annoncée (MWh/an)" },
  valorisation: { label: "Valorisation de l'énergie" },
  roof: { label: "Toiture et support", placeholder: "Bac acier, toiture terrasse, ombrière ; pose, avis technique…" },
  notes: { label: "Matériel étudié et remarques de GPE" },
  constraints: { label: "Contraintes du projet", placeholder: "Site en exploitation, emplacement imposé, coupures…" },
  siteAccess: { label: "Site et accès", placeholder: "Horaires, accès des véhicules, stockage…" },
  safety: { label: "Sécurité et levage", placeholder: "Travaux en hauteur, ligne de vie, nacelle, consignation…" },
  subcontracting: { label: "Sous-traitance", placeholder: "Lots ou tâches sous-traités, qualifications exigées…" },
  planning: { label: "Hypothèses de planning", placeholder: "Durées, période, phasage…" },
};

const INSTALLATION: ChoiceField[] = ["requestedKwc", "yieldKwhKwc", "productionMwh", "valorisation", "roof"];
const SITE: ChoiceField[] = ["siteAccess", "safety", "subcontracting", "planning"];

/** Values sent whole by the API: read again first, so that nothing saved meanwhile is lost. */
async function saveChoices(tenderId: number, changes: Partial<TechnicalChoices>) {
  const { choices } = await getTechnicalChoices(tenderId);
  await saveTechnicalChoices(tenderId, { ...choices, ...changes });
  refresh(tenderId);
}

/** Some of the choices, read as text and changed together in a window. */
function Choices({
  tenderId,
  view,
  title,
  fields,
  copied,
  empty,
}: {
  tenderId: number;
  view: TechnicalView;
  title: string;
  fields: ChoiceField[];
  /** What the AI copied from the analysis beside: not repeated here until GPE writes its own, still in the window. */
  copied?: ChoiceField;
  /** What to offer for a field with no value. */
  empty?: Partial<Record<ChoiceField, ReactNode>>;
}) {
  const [editing, setEditing] = useState(false);
  const { choices, aiSources } = view;
  const read = copied && choices[copied] !== null && !aiSources[copied] ? [copied, ...fields] : fields;
  const valueOf = (field: ChoiceField) => {
    const value = choices[field];
    if (value === null) {
      return empty?.[field] || <span className="muted">—</span>;
    }
    if (typeof value === "number") {
      return decimal.format(value);
    }
    return field === "valorisation" ? (VALORISATION_LABELS[value] ?? value) : <ReadText text={value} />;
  };
  return (
    <>
      <div className="card-head">
        <h4>{title}</h4>
        <button type="button" onClick={() => setEditing(true)}>
          Modifier
        </button>
      </div>
      {read.length === 0 && <p className="muted">Aucune pour l&apos;instant.</p>}
      {read.length > 0 && (
        <dl className="facts rows">
          {read.map((field) => (
            <div key={field}>
              <dt>{FIELDS[field].label}</dt>
              <dd>
                {valueOf(field)} <Mark source={aiSources[field]} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {editing && (
        <FormDialog
          title={title}
          wide
          onClose={() => setEditing(false)}
          onSave={(form) =>
            saveChoices(
              tenderId,
              Object.fromEntries(
                [...fields, ...(copied ? [copied] : [])].map((field) => [
                  field,
                  NUMBERS.includes(field) ? numberOf(form, field) : textOf(form, field),
                ]),
              ),
            )
          }
        >
          {[...fields, ...(copied ? [copied] : [])].map((field) => {
            const value = choices[field];
            const { label, placeholder } = FIELDS[field];
            return NUMBERS.includes(field) ? (
              <label key={field}>
                {label}
                <input name={field} inputMode="decimal" defaultValue={shown(value as number | null)} />
              </label>
            ) : field === "valorisation" ? (
              <label key={field}>
                {label}
                <select name={field} defaultValue={value ?? ""}>
                  <option value="">À choisir</option>
                  {Object.entries(VALORISATION_LABELS).map(([code, name]) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label key={field} className="wide">
                {label}
                <textarea name={field} rows={2} maxLength={8000} defaultValue={value ?? ""} placeholder={placeholder} />
              </label>
            );
          })}
        </FormDialog>
      )}
    </>
  );
}

/** The columns of figures, lined up on the right. */
const FIGURES = new Set(["Valeur", "Modules", "Inclinaison"]);

const KINDS: Record<LineKind, { text: string; add: string; columns: string[] }> = {
  REQUIREMENT: { text: "Ce que le DCE impose", add: "Ajouter une exigence", columns: ["État", "Réponse de GPE"] },
  QUESTION: { text: "Question", add: "Ajouter une question", columns: ["État", "Réponse de l'acheteur"] },
  QUANTITY: { text: "Quantité", add: "Ajouter une quantité", columns: ["Valeur"] },
  PLANE: { text: "Pan", add: "Ajouter un pan", columns: ["Modules", "Orientation", "Inclinaison"] },
};

const STATUSES: Partial<Record<LineKind, Record<string, string>>> = {
  REQUIREMENT: REQUIREMENT_STATUS_LABELS,
  QUESTION: QUESTION_STATUS_LABELS,
};

/** « Modules : garantie 15 ans » belongs to « Modules »: the same subject is written once, above its lines. */
function subjectOf(line: TechnicalLine): string | null {
  const [, subject] = /^([^:]{2,40}?)\s*:\s+\S/.exec(line.text) ?? [];
  return line.kind === "REQUIREMENT" && subject ? subject : null;
}

function inputOf(line: TechnicalLine): LineInput {
  const { text, answer, status, value, unit, moduleCount, orientation, tilt } = line;
  return { text, answer, status, value, unit, moduleCount, orientation, tilt };
}

/** A line changed, or a new one when none is given. */
function LineDialog({
  tenderId,
  kind,
  line,
  onClose,
}: {
  tenderId: number;
  kind: LineKind;
  line?: TechnicalLine;
  onClose: () => void;
}) {
  const statuses = STATUSES[kind];
  return (
    <FormDialog
      title={line ? "Modifier la ligne" : KINDS[kind].add}
      onClose={onClose}
      onSave={async (form) => {
        const input: LineInput = {
          text: textOf(form, "text") ?? "",
          answer: textOf(form, "answer"),
          status: textOf(form, "status"),
          value: numberOf(form, "value"),
          unit: textOf(form, "unit"),
          moduleCount: numberOf(form, "moduleCount"),
          orientation: textOf(form, "orientation"),
          tilt: numberOf(form, "tilt"),
        };
        await (line ? updateTechnicalLine(tenderId, line.id, input) : addTechnicalLine(tenderId, kind, input));
        refresh(tenderId);
      }}
      onDelete={
        line &&
        (async () => {
          await deleteTechnicalLine(tenderId, line.id);
          refresh(tenderId);
        })
      }
    >
      <label className="wide">
        {KINDS[kind].text}
        <textarea name="text" required rows={1} maxLength={4000} defaultValue={line?.text} />
      </label>
      {statuses && (
        <>
          <label className="wide">
            État
            <select name="status" defaultValue={line?.status ?? Object.keys(statuses)[0]}>
              {Object.entries(statuses).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="wide">
            {KINDS[kind].columns[1]}
            <textarea name="answer" rows={2} maxLength={4000} defaultValue={line?.answer ?? ""} />
          </label>
        </>
      )}
      {kind === "QUANTITY" && (
        <>
          <label className="wide">
            Valeur
            <input name="value" inputMode="decimal" defaultValue={shown(line?.value)} />
          </label>
          <label className="wide">
            Unité
            <input name="unit" maxLength={20} defaultValue={line?.unit ?? ""} placeholder="ml, u, m²…" />
          </label>
        </>
      )}
      {kind === "PLANE" && (
        <>
          <label className="wide">
            Nombre de modules
            <input name="moduleCount" inputMode="numeric" defaultValue={shown(line?.moduleCount)} />
          </label>
          <label className="wide">
            Orientation
            <input name="orientation" maxLength={60} defaultValue={line?.orientation ?? ""} />
          </label>
          <label className="wide">
            Inclinaison (°)
            <input name="tilt" inputMode="decimal" defaultValue={shown(line?.tilt)} />
          </label>
        </>
      )}
    </FormDialog>
  );
}

/** Lines read as a table; only their status is changed in place, the rest in a window. */
function Lines({
  tenderId,
  kind,
  lines,
  onError,
}: {
  tenderId: number;
  kind: LineKind;
  lines: TechnicalLine[];
  onError: (message: string | null) => void;
}) {
  const [open, setOpen] = useState<TechnicalLine | "new" | null>(null);
  const { text, add, columns } = KINDS[kind];
  const statuses = STATUSES[kind];
  // The lines of a subject together, in the order the subjects first come.
  const groups = [...Map.groupBy(lines, subjectOf)];
  // Paged once in that order: a long subject goes on at the next page under its title.
  const paged = usePaged(groups.flatMap(([, group]) => group), "Pages des lignes");
  const none = <span className="muted">—</span>;

  const setStatus = async (line: TechnicalLine, status: string) => {
    onError(null);
    try {
      await updateTechnicalLine(tenderId, line.id, { ...inputOf(line), status });
      refresh(tenderId);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Enregistrement impossible.");
    }
  };

  return (
    <div>
      {lines.length > 0 && (
        <table className="tech-lines">
          <thead>
            <tr>
              {[text, ...columns].map((column) => (
                <th key={column} className={FIGURES.has(column) ? "number" : undefined}>
                  {column}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          {[...Map.groupBy(paged.rows, subjectOf)].map(([subject, group]) => (
            <tbody key={group[0].id}>
              {subject && (
                <tr>
                  <th colSpan={columns.length + 2} scope="rowgroup" className="tech-line-subject">
                    {subject}
                  </th>
                </tr>
              )}
              {group.map((line) => (
                <tr key={line.id}>
                  <td className="tech-line-text">
                    {subject
                      ? line.text
                          .slice(line.text.indexOf(":") + 1)
                          .trim()
                          .replace(/^\p{Ll}/u, (letter) => letter.toUpperCase())
                      : line.text}{" "}
                    {line.origin === "AI" && (
                      <Mark source={line.source ?? { documentId: null, fileName: null, page: null, quote: null }} />
                    )}
                  </td>
                  {statuses && (
                    <>
                      <td>
                        <select
                          className={`status-select line-${line.status}`}
                          value={line.status ?? ""}
                          aria-label={`État : ${line.text}`}
                          onChange={(event) => setStatus(line, event.target.value)}
                        >
                          {Object.entries(statuses).map(([code, label]) => (
                            <option key={code} value={code}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="tech-line-answer">{line.answer ? <ReadText text={line.answer} /> : none}</td>
                    </>
                  )}
                  {kind === "QUANTITY" && (
                    <td className="number">{line.value === null ? none : `${decimal.format(line.value)} ${line.unit ?? ""}`}</td>
                  )}
                  {kind === "PLANE" && (
                    <>
                      <td className="number">{line.moduleCount ?? none}</td>
                      <td>{line.orientation ?? none}</td>
                      <td className="number">{line.tilt === null ? none : `${decimal.format(line.tilt)}°`}</td>
                    </>
                  )}
                  <td className="row-actions">
                    <button type="button" className="secondary" onClick={() => setOpen(line)}>
                      {statuses && !line.answer ? "Répondre" : "Modifier"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      )}
      {paged.pager}
      <button type="button" className="tech-add" onClick={() => setOpen("new")}>
        {add}
      </button>
      {open && (
        <LineDialog tenderId={tenderId} kind={kind} line={open === "new" ? undefined : open} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}

function unitOf(item: ChosenEquipment): string | null {
  return item.sheet.category === "MODULE" ? "Wc" : item.sheet.category === "INVERTER" ? "kVA" : null;
}

/** The quantity, unit power and note of an equipment chosen. */
function EquipmentDialog({
  tenderId,
  item,
  planeModules,
  onClose,
}: {
  tenderId: number;
  item: ChosenEquipment;
  /** How many modules the roof planes hold, offered as the quantity of the only module chosen. */
  planeModules: number | null;
  onClose: () => void;
}) {
  const unit = unitOf(item);
  return (
    <FormDialog
      title={item.sheet.reference}
      onClose={onClose}
      onSave={async (form) => {
        await detailEquipment(tenderId, item.sheet.id, {
          quantity: numberOf(form, "quantity"),
          unitPower: numberOf(form, "unitPower"),
          note: textOf(form, "note"),
        });
        refresh(tenderId);
      }}
    >
      <label className="wide">
        Quantité
        <input name="quantity" inputMode="decimal" defaultValue={shown(item.quantity ?? planeModules)} />
        {planeModules !== null && item.quantity !== planeModules && (
          <span className="hint">Les pans de toiture comptent {planeModules} modules.</span>
        )}
      </label>
      {unit && (
        <label className="wide">
          Puissance unitaire ({unit})
          <input name="unitPower" inputMode="decimal" defaultValue={shown(item.unitPower)} />
          {item.powerGuessed && <span className="hint">Lue dans la référence, à confirmer.</span>}
        </label>
      )}
      <label className="wide">
        Remarque
        <input name="note" defaultValue={item.note ?? ""} />
      </label>
    </FormDialog>
  );
}

function Sizing({ view }: { view: TechnicalView }) {
  const sizing = view.sizing;
  return (
    <div>
      {(sizing.installedKwc !== null || sizing.inverterKva !== null) && (
        <dl className="facts rows">
          {sizing.installedKwc !== null && (
            <div className="key-fact">
              <dt>Puissance installée</dt>
              <dd>
                {decimal.format(sizing.installedKwc)} kWc (
                {decimal.format(sizing.modules)} modules)
                {sizing.gapPercent !== null && (
                  <span className="muted">
                    {" "}
                    · {sizing.gapPercent > 0 ? "+" : ""}
                    {decimal.format(sizing.gapPercent)} % par rapport à la
                    puissance demandée
                  </span>
                )}
              </dd>
            </div>
          )}
          {sizing.inverterKva !== null && (
            <div className="key-fact">
              <dt>Onduleurs</dt>
              <dd>
                {decimal.format(sizing.inverterKva)} kVA
                {sizing.dcAcRatio !== null && (
                  <span className="muted">
                    {" "}
                    · ratio DC/AC {decimal.format(sizing.dcAcRatio)}
                  </span>
                )}
              </dd>
            </div>
          )}
          {sizing.expectedMwh !== null && (
            <div className="key-fact">
              <dt>Production attendue</dt>
              <dd>
                {decimal.format(sizing.expectedMwh)} MWh/an (puissance ×
                productible)
              </dd>
            </div>
          )}
        </dl>
      )}
      {sizing.warnings.map((warning) => (
        <p key={warning} className="banner info">
          {warning}
        </p>
      ))}
    </div>
  );
}

/**
 * The technical choices of GPE for a tender, between its analysis and its
 * estimate, for every kind of work: the equipment and its quantities, the
 * requirements of the file and GPE's answer, the questions to the buyer, the key
 * quantities and the site; for PV, the use of the energy, the roof, its planes,
 * the sizing. Everything is read as text, one part open at a time, and changed
 * in a window; any change takes the validation back. The analysis of the file
 * proposes what it read, with its source.
 */
export function TechnicalSection({ tenderId }: { tenderId: number }) {
  const loaded = useLoader(() => getTechnicalChoices(tenderId), `technical-${tenderId}`);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [detailed, setDetailed] = useState<number | null>(null);
  const view = loaded.data;

  if (!view) {
    return loaded.error ? <p className="banner error">{loaded.error}</p> : <p className="muted">Chargement…</p>;
  }
  const { sizing, choices } = view;
  const pv = view.domains.length === 0 || view.domains.includes("PHOTOVOLTAIC");
  const byId = new Map(view.equipment.map((item) => [item.sheet.id, item]));
  const modules = view.equipment.filter((item) => item.sheet.category === "MODULE");
  const detailedItem = detailed === null ? undefined : byId.get(detailed);
  const toCheck = view.requirements.filter((line) => line.status === "TO_CHECK").length;
  const toAsk = view.questions.filter((line) => line.status === "TO_ASK").length;
  const cited = [choices.notes, ...view.requirements.map((line) => line.text)].join("\n");

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      refresh(tenderId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action impossible.");
    } finally {
      setBusy(false);
    }
  };
  const lines = (kind: LineKind, list: TechnicalLine[]) => (
    <Lines tenderId={tenderId} kind={kind} lines={list} onError={setError} />
  );
  const part = (title: string, count: string, todo: boolean, children: ReactNode, open = false) => (
    <Fold className={todo ? "tech-part todo" : "tech-part"} group="tech-part" title={title} count={count} open={open}>
      {children}
    </Fold>
  );

  return (
    <div className="tech-choices">
      <div className="card-head">
        <span>
          {view.validatedAt ? (
            <span className="badge verified">
              Validés par {view.validatedBy} le {formatDateTime(view.validatedAt)}
            </span>
          ) : (
            <span className="muted">
              {view.analysisDone
                ? "Rempli depuis le DCE : vérifiez, complétez, puis validez. ✓ montre la page lue."
                : "Remplissez chaque partie, puis validez."}
            </span>
          )}
        </span>
        <span className="tech-actions">
          {view.analysisDone && (
            <button
              type="button"
              className="secondary"
              disabled={busy}
              title="Remplit les champs vides depuis la fiche IA. Gratuit, et rien de ce que vous avez écrit n'est changé."
              onClick={() =>
                run(async () => {
                  const { added } = await prefillTechnicalChoices(tenderId);
                  setNotice(
                    added > 0 ? `${added} élément(s) repris de la fiche IA, à vérifier.` : "Rien de nouveau dans la fiche IA.",
                  );
                })
              }
            >
              Reprendre la fiche IA
            </button>
          )}
          {view.saved && !view.validatedAt && (
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => run(() => validateTechnicalChoices(tenderId))}
            >
              Valider les choix techniques
            </button>
          )}
        </span>
      </div>
      {!view.hasFile && <p className="banner info">Pas de DCE déposé : renseignez les choix à la main.</p>}
      {notice && <p className="banner info">{notice}</p>}
      {error && <ActionError message={error} />}

      {part(
        pv ? "Installation et quantités" : "Quantités clés",
        !pv
          ? view.quantities.length === 0
            ? "à renseigner"
            : `${view.quantities.length}`
          : choices.requestedKwc !== null
            ? `${decimal.format(choices.requestedKwc)} kWc demandés`
            : view.powers.length > 1
              ? "puissance à choisir"
              : "puissance à renseigner",
        pv ? choices.requestedKwc === null : view.quantities.length === 0,
        <>
          {pv && (
            <>
              <Choices
                tenderId={tenderId}
                view={view}
                title="Installation"
                fields={INSTALLATION}
                empty={{
                  requestedKwc: view.powers.length > 0 && (
                    <span className="tech-picks">
                      <span className="muted">Le DCE en donne {view.powers.length}, choisissez :</span>
                      {view.powers.map((power) => (
                        <button
                          key={power.kwc}
                          type="button"
                          className="filter-chip"
                          title={power.source}
                          disabled={busy}
                          onClick={() => run(() => saveChoices(tenderId, { requestedKwc: power.kwc }))}
                        >
                          {decimal.format(power.kwc)}
                        </button>
                      ))}
                    </span>
                  ),
                }}
              />
              <h4>Pans de toiture</h4>
              {lines("PLANE", view.planes)}
              <h4>Quantités clés</h4>
            </>
          )}
          {lines("QUANTITY", view.quantities)}
        </>,
        true,
      )}

      {part(
        "Matériel retenu",
        view.equipment.length === 0
          ? "à choisir"
          : [
              `${view.equipment.length} référence${view.equipment.length > 1 ? "s" : ""}`,
              sizing.installedKwc !== null && `${decimal.format(sizing.installedKwc)} kWc`,
              sizing.warnings.length > 0 && `${sizing.warnings.length} point${sizing.warnings.length > 1 ? "s" : ""} à voir`,
            ]
              .filter(Boolean)
              .join(" · "),
        view.equipment.length === 0 || sizing.warnings.length > 0,
        <>
          <EquipmentSection
            tenderId={tenderId}
            cited={cited}
            details={(sheetId) => {
              const item = byId.get(sheetId);
              const unit = item && unitOf(item);
              return (
                <>
                  <td className="number">{item?.quantity ? decimal.format(item.quantity) : <span className="muted">À renseigner</span>}</td>
                  <td className="number">{unit && item.unitPower !== null ? `${decimal.format(item.unitPower)} ${unit}` : <span className="muted">—</span>}</td>
                  <td>{item?.note ?? <span className="muted">—</span>}</td>
                  <td className="row-actions">
                    <button type="button" className="secondary" disabled={!item} onClick={() => setDetailed(sheetId)}>
                      Modifier
                    </button>
                  </td>
                </>
              );
            }}
          />
          {detailedItem && (
            <EquipmentDialog
              tenderId={tenderId}
              item={detailedItem}
              planeModules={modules.length === 1 && modules[0] === detailedItem ? sizing.planeModules : null}
              onClose={() => setDetailed(null)}
            />
          )}
          {pv && <Sizing view={view} />}
          <Choices tenderId={tenderId} view={view} title="Remarques" fields={[]} copied="notes" />
        </>,
      )}

      <TechnicalItems tenderId={tenderId} title="Prestations du DPGF" />

      {part(
        "Exigences du DCE",
        view.requirements.length === 0
          ? "aucune"
          : toCheck > 0
            ? `${toCheck} à vérifier sur ${view.requirements.length}`
            : `${view.requirements.length} vérifiée${view.requirements.length > 1 ? "s" : ""}`,
        toCheck > 0,
        <>
          <p className="hint">Votre matériel la respecte ? L&apos;état et la réponse servent au mémoire et à la demande d&apos;agrément.</p>
          {lines("REQUIREMENT", view.requirements)}
        </>,
      )}

      {part(
        "Chantier",
        `${SITE.filter((field) => choices[field] !== null).length} sur ${SITE.length} renseignés`,
        SITE.every((field) => choices[field] === null),
        <Choices tenderId={tenderId} view={view} title="Organisation prévue par GPE" fields={SITE} copied="constraints" />,
      )}

      {part(
        "Questions à l'acheteur",
        view.questions.length === 0 ? "aucune" : toAsk > 0 ? `${toAsk} à poser` : `${view.questions.length} posée${view.questions.length > 1 ? "s" : ""}`,
        toAsk > 0,
        lines("QUESTION", view.questions),
      )}
    </div>
  );
}
