"use client";

import { useId, useState, type ReactNode } from "react";

import { EquipmentSection } from "@/components/EquipmentSection";
import { Fold } from "@/components/Fold";
import { SourceMark } from "@/components/SourceMark";
import { TechnicalItems } from "@/components/estimate/TechnicalItems";
import { useQueue } from "@/lib/useQueue";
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

/** A number as typed in French (« 162,84 »), empty when nothing usable. */
function number(text: string): number | null {
  const value = Number(text.trim().replace(/\s/g, "").replace(",", "."));
  return text.trim() === "" || !Number.isFinite(value) ? null : value;
}

function shown(value: number | null | undefined): string {
  return value === null || value === undefined
    ? ""
    : String(value).replace(".", ",");
}

/** What the AI read in the file and nobody changed yet: a discreet mark, and where it was read. */
function AiMark({ source }: { source: TechnicalSource | null | undefined }) {
  if (!source) {
    return null;
  }
  return (
    <>
      <span className="ai-mark" title={source.quote ?? "Lu par l'IA dans le DCE, à vérifier"}>
        IA
      </span>
      {source.fileName && (
        // shortcut: linked without checking the piece has a PDF; a piece that has none opens an error.
        <SourceMark
          name={source.fileName}
          page={source.page}
          href={source.documentId !== null && source.page ? sourceHref(source.documentId, source.page, source.quote) : null}
        />
      )}
    </>
  );
}

/** The tab, the memoir and the estimate read the choices again. */
function refresh(tenderId: number) {
  refreshData(`technical-${tenderId}`, `equipment-${tenderId}`);
}

/** The quantity, unit power and note of an equipment chosen, saved when a field is left. */
function EquipmentDetail({
  tenderId,
  item,
  planeModules,
  onError,
}: {
  tenderId: number;
  item: ChosenEquipment;
  /** How many modules the roof planes hold, offered as the quantity of the only module chosen. */
  planeModules: number | null;
  onError: (message: string) => void;
}) {
  const [quantity, setQuantity] = useState(shown(item.quantity));
  const [power, setPower] = useState(
    item.powerGuessed ? "" : shown(item.unitPower),
  );
  const [note, setNote] = useState(item.note ?? "");
  const unit =
    item.sheet.category === "MODULE"
      ? "Wc"
      : item.sheet.category === "INVERTER"
        ? "kVA"
        : null;

  const save = async (counted = quantity) => {
    if (counted.trim() && number(counted) === null) {
      onError(`« ${counted} » n'est pas une quantité.`);
      return;
    }
    try {
      await detailEquipment(tenderId, item.sheet.id, {
        quantity: number(counted),
        unitPower: number(power),
        note: note.trim() || null,
      });
      refresh(tenderId);
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "Enregistrement impossible.",
      );
    }
  };

  return (
    <div className="inline-form">
      <input
        inputMode="decimal"
        size={6}
        value={quantity}
        placeholder="Qté"
        aria-label="Quantité"
        onChange={(event) => setQuantity(event.target.value)}
        onBlur={() => save()}
      />
      {planeModules !== null && number(quantity) !== planeModules && (
        <button
          type="button"
          className="link-button"
          title="Le nombre de modules des pans de toiture"
          onClick={() => {
            setQuantity(shown(planeModules));
            save(shown(planeModules));
          }}
        >
          Prendre {planeModules} (pans)
        </button>
      )}
      {unit && (
        <>
          <input
            inputMode="decimal"
            size={6}
            value={power}
            placeholder={
              item.powerGuessed && item.unitPower !== null
                ? shown(item.unitPower)
                : unit
            }
            aria-label={`Puissance unitaire (${unit})`}
            title={
              item.powerGuessed
                ? "Lue dans la référence : saisissez-la pour la confirmer ou la changer"
                : undefined
            }
            onChange={(event) => setPower(event.target.value)}
            onBlur={() => save()}
          />
          <span className="muted">
            {unit}
            {item.powerGuessed && " (lue dans la référence)"}
          </span>
        </>
      )}
      <input
        size={24}
        value={note}
        placeholder="Remarque"
        aria-label="Remarque"
        onChange={(event) => setNote(event.target.value)}
        onBlur={() => save()}
      />
    </div>
  );
}

type ChoiceField = keyof TechnicalChoices;

const NUMBERS: ChoiceField[] = ["requestedKwc", "yieldKwhKwc", "productionMwh"];

/** One value of the choices, kept when its field is left. */
function Choice({
  field,
  label,
  view,
  placeholder,
  options,
  onSave,
  children,
}: {
  field: ChoiceField;
  label: string;
  view: TechnicalView;
  placeholder?: string;
  options?: Record<string, string>;
  onSave: (field: ChoiceField, value: string) => void;
  /** Under the field; receives how to fill it. */
  children?: (fill: (value: string) => void) => ReactNode;
}) {
  const id = useId();
  const current = view.choices[field];
  const saved = typeof current === "number" ? shown(current) : (current ?? "");
  const [value, setValue] = useState(saved);
  const keep = (next: string) => {
    if (next.trim() !== saved) {
      onSave(field, next);
    }
  };
  const isNumber = NUMBERS.includes(field);
  return (
    <div className={options || isNumber ? "tech-field" : "tech-field tech-field-wide"}>
      <div className="tech-label">
        <label htmlFor={id}>{label}</label>
        <AiMark source={view.aiSources[field]} />
      </div>
      {options ? (
        <select
          id={id}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            keep(event.target.value);
          }}
        >
          <option value="">À choisir</option>
          {Object.entries(options).map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      ) : isNumber ? (
        <input
          id={id}
          inputMode="decimal"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onBlur={() => keep(value)}
        />
      ) : (
        <textarea
          id={id}
          rows={2}
          maxLength={8000}
          value={value}
          placeholder={placeholder}
          onChange={(event) => setValue(event.target.value)}
          onBlur={() => keep(value)}
        />
      )}
      {children?.((next) => {
        setValue(next);
        keep(next);
      })}
    </div>
  );
}

const COLUMNS: Record<LineKind, string[]> = {
  REQUIREMENT: ["Ce que le DCE impose", "État", "Réponse de GPE"],
  QUESTION: ["Question", "État", "Réponse de l'acheteur"],
  QUANTITY: ["Quantité", "Valeur", "Unité"],
  PLANE: ["Pan", "Modules", "Orientation", "Inclinaison (°)"],
};

const ADD_LABELS: Record<LineKind, string> = {
  REQUIREMENT: "Ajouter une exigence…",
  QUESTION: "Ajouter une question…",
  QUANTITY: "Ajouter une quantité…",
  PLANE: "Ajouter un pan…",
};

/** « Modules : garantie 15 ans » belongs to « Modules »: the same subject is written once, above its lines. */
function subjectOf(line: TechnicalLine): string | null {
  const [, subject] = /^([^:]{2,40}?)\s*:\s+\S/.exec(line.text) ?? [];
  return line.kind === "REQUIREMENT" && subject ? subject : null;
}

function inputOf(line: TechnicalLine): LineInput {
  return {
    text: line.text,
    answer: line.answer,
    status: line.status,
    value: line.value,
    unit: line.unit,
    moduleCount: line.moduleCount,
    orientation: line.orientation,
    tilt: line.tilt,
  };
}

/** A line: its text is read in full, changed on request; its answer or value is saved when the field is left. */
function LineRow({
  tenderId,
  line,
  subject,
  onError,
}: {
  tenderId: number;
  line: TechnicalLine;
  subject: string | null;
  onError: (message: string) => void;
}) {
  const [input, setInput] = useState<LineInput>(inputOf(line));
  const [editing, setEditing] = useState(false);
  const statuses =
    line.kind === "REQUIREMENT"
      ? REQUIREMENT_STATUS_LABELS
      : line.kind === "QUESTION"
        ? QUESTION_STATUS_LABELS
        : null;

  const save = async (next: LineInput) => {
    setInput(next);
    if (!next.text.trim()) {
      setInput({ ...next, text: line.text });
      onError("Une ligne ne peut pas être vide : retirez-la si elle ne sert plus.");
      return;
    }
    try {
      await updateTechnicalLine(tenderId, line.id, next);
      refresh(tenderId);
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "Enregistrement impossible.",
      );
    }
  };
  const changed = (next: Partial<LineInput>) =>
    setInput((current) => ({ ...current, ...next }));
  const leave = () => {
    if (JSON.stringify(input) !== JSON.stringify(inputOf(line))) {
      save(input);
    }
  };

  return (
    <tr>
      <td className="tech-line-text">
        {editing ? (
          <textarea
            autoFocus
            rows={2}
            value={input.text}
            maxLength={4000}
            aria-label="Texte"
            onChange={(event) => changed({ text: event.target.value })}
            onBlur={() => {
              setEditing(false);
              leave();
            }}
          />
        ) : subject ? (
          input.text.slice(input.text.indexOf(":") + 1).trim().replace(/^\p{Ll}/u, (letter) => letter.toUpperCase())
        ) : (
          input.text
        )}{" "}
        {line.origin === "AI" && (
          <AiMark
            source={
              line.source ?? {
                documentId: null,
                fileName: null,
                page: null,
                quote: null,
              }
            }
          />
        )}
      </td>
      {statuses && (
        <td>
          <select
            value={input.status ?? ""}
            aria-label="État"
            onChange={(event) => save({ ...input, status: event.target.value })}
          >
            {Object.entries(statuses).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </td>
      )}
      {statuses && (
        <td className="tech-line-answer">
          <textarea
            rows={1}
            value={input.answer ?? ""}
            maxLength={4000}
            placeholder={
              line.kind === "REQUIREMENT"
                ? "Réponse de GPE (matériel, valeur…)"
                : "Réponse de l'acheteur"
            }
            aria-label="Réponse"
            onChange={(event) =>
              changed({ answer: event.target.value || null })
            }
            onBlur={leave}
          />
        </td>
      )}
      {line.kind === "QUANTITY" && (
        <>
        <td>
          <input
            inputMode="decimal"
            size={8}
            value={shown(input.value)}
            aria-label="Valeur"
            onChange={(event) => changed({ value: number(event.target.value) })}
            onBlur={leave}
          />
        </td>
        <td>
          <input
            size={22}
            value={input.unit ?? ""}
            maxLength={20}
            placeholder="unité"
            aria-label="Unité"
            onChange={(event) => changed({ unit: event.target.value || null })}
            onBlur={leave}
          />
        </td>
        </>
      )}
      {line.kind === "PLANE" && (
        <>
        <td>
          <input
            inputMode="numeric"
            size={5}
            value={shown(input.moduleCount)}
            aria-label="Modules"
            onChange={(event) =>
              changed({ moduleCount: number(event.target.value) })
            }
            onBlur={leave}
          />
        </td>
        <td>
          <input
            size={14}
            value={input.orientation ?? ""}
            maxLength={60}
            aria-label="Orientation"
            onChange={(event) =>
              changed({ orientation: event.target.value || null })
            }
            onBlur={leave}
          />
        </td>
        <td>
          <input
            inputMode="decimal"
            size={4}
            value={shown(input.tilt)}
            aria-label="Inclinaison"
            onChange={(event) => changed({ tilt: number(event.target.value) })}
            onBlur={leave}
          />
        </td>
        </>
      )}
      <td className="row-actions">
        <button type="button" className="link-button" onClick={() => setEditing(true)}>
          Modifier
        </button>
        <button
          type="button"
          className="link-button"
          onClick={async () => {
            try {
              await deleteTechnicalLine(tenderId, line.id);
              refresh(tenderId);
            } catch (err) {
              onError(
                err instanceof Error ? err.message : "Suppression impossible.",
              );
            }
          }}
        >
          Retirer
        </button>
      </td>
    </tr>
  );
}

function Lines({
  tenderId,
  kind,
  lines,
  onError,
}: {
  tenderId: number;
  kind: LineKind;
  lines: TechnicalLine[];
  onError: (message: string) => void;
}) {
  const [text, setText] = useState("");
  // The lines of a subject together, in the order the subjects first come.
  const groups = [...Map.groupBy(lines, subjectOf)];
  return (
    <div>
      {lines.length > 0 && (
        <table className="tech-lines">
          <thead>
            <tr>
              {COLUMNS[kind].map((column) => (
                <th key={column}>{column}</th>
              ))}
              <th />
            </tr>
          </thead>
          {groups.map(([subject, group]) => (
            <tbody key={group[0].id}>
              {subject && (
                <tr>
                  <th colSpan={4} scope="rowgroup" className="tech-line-subject">
                    {subject}
                  </th>
                </tr>
              )}
              {group.map((line) => (
                <LineRow key={line.id} tenderId={tenderId} line={line} subject={subject} onError={onError} />
              ))}
            </tbody>
          ))}
        </table>
      )}
      <form
        className="inline-form tech-add"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!text.trim()) {
            return;
          }
          try {
            await addTechnicalLine(tenderId, kind, { text: text.trim() });
            setText("");
            refresh(tenderId);
          } catch (err) {
            onError(err instanceof Error ? err.message : "Ajout impossible.");
          }
        }}
      >
        <input
          value={text}
          maxLength={4000}
          placeholder={ADD_LABELS[kind]}
          aria-label={ADD_LABELS[kind]}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" disabled={!text.trim()}>
          Ajouter
        </button>
      </form>
    </div>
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
 * the sizing. The analysis of the file proposes what it read (marked « IA »
 * with its source); with or without a file, everything is written and changed
 * by hand, and any change takes the validation back.
 */
export function TechnicalSection({ tenderId }: { tenderId: number }) {
  const loaded = useLoader(
    () => getTechnicalChoices(tenderId),
    `technical-${tenderId}`,
  );
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const enqueue = useQueue();
  const view = loaded.data;

  if (!view) {
    return loaded.error ? (
      <p className="banner error">{loaded.error}</p>
    ) : (
      <p className="muted">Chargement…</p>
    );
  }
  const pv = view.domains.length === 0 || view.domains.includes("PHOTOVOLTAIC");
  const byId = new Map(view.equipment.map((item) => [item.sheet.id, item]));

  const saveChoice = (field: ChoiceField, value: string) => {
    if (NUMBERS.includes(field) && value.trim() && number(value) === null) {
      setError(`« ${value} » n'est pas un nombre.`);
      return;
    }
    setError(null);
    const next = NUMBERS.includes(field) ? number(value) : value.trim() || null;
    enqueue(async () => {
      try {
        // The choices are sent whole: read again first, so that nothing saved meanwhile is lost.
        const { choices: latest } = await getTechnicalChoices(tenderId);
        await saveTechnicalChoices(tenderId, { ...latest, [field]: next });
        refresh(tenderId);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Enregistrement impossible.");
      }
    });
  };

  const prefill = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { added } = await prefillTechnicalChoices(tenderId);
      setNotice(
        added > 0
          ? `${added} élément(s) repris de la fiche IA, à vérifier.`
          : "Rien de nouveau dans la fiche IA.",
      );
      refresh(tenderId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reprise impossible.");
    } finally {
      setBusy(false);
    }
  };

  const validate = async () => {
    setBusy(true);
    setError(null);
    try {
      await enqueue(() => validateTechnicalChoices(tenderId));
      refresh(tenderId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Validation impossible.");
    } finally {
      setBusy(false);
    }
  };

  const choice = (
    field: ChoiceField,
    label: string,
    more: Partial<Parameters<typeof Choice>[0]> = {},
  ) => (
    <Choice key={`${field}#${view.prefilledAt}`} field={field} label={label} view={view} onSave={saveChoice} {...more} />
  );
  const lines = (kind: LineKind, list: TechnicalLine[]) => (
    <Lines tenderId={tenderId} kind={kind} lines={list} onError={setError} />
  );
  const { sizing, choices } = view;
  const modules = view.equipment.filter((item) => item.sheet.category === "MODULE");
  const toCheck = view.requirements.filter((line) => line.status === "TO_CHECK").length;
  const toAsk = view.questions.filter((line) => line.status === "TO_ASK").length;
  const site: ChoiceField[] = ["constraints", "siteAccess", "safety", "subcontracting", "planning"];
  const cited = [choices.notes, ...view.requirements.map((line) => line.text)].join("\n");

  return (
    <div className="tech-choices">
      <p className="tech-state">
        {view.validatedAt ? (
          <span className="badge verified">
            Validés par {view.validatedBy} le {formatDateTime(view.validatedAt)}
          </span>
        ) : (
          <strong>{view.saved ? "À valider" : "À renseigner"}</strong>
        )}
        <span className="muted">
          Tout s&apos;enregistre quand vous quittez un champ.
          {view.updatedAt &&
            ` Dernière modification : ${view.updatedBy}, le ${formatDateTime(view.updatedAt)}.`}
        </span>
      </p>
      {!view.hasFile && (
        <p className="banner info">
          Pas de DCE déposé : renseignez les choix à la main. Ils se modifient à
          tout moment.
        </p>
      )}
      {view.analysisDone && (
        <p className="hint">
          <span className="ai-mark">IA</span> marque ce qui a été lu dans le DCE
          et reste à vérifier ; ✓ montre la page.{" "}
          <button
            type="button"
            className="link-button"
            disabled={busy}
            title="Sans nouvel appel à l'IA, donc gratuit. Rien de ce que vous avez écrit n'est changé."
            onClick={prefill}
          >
            Remplir les champs vides depuis la fiche IA
          </button>
        </p>
      )}
      {notice && <p className="banner info">{notice}</p>}
      {error && <p className="banner error">{error}</p>}

      <Fold
        className="tech-part"
        open
        title={pv ? "1. Installation et quantités" : "1. Quantités clés"}
        count={
          pv &&
          (choices.requestedKwc !== null
            ? `${decimal.format(choices.requestedKwc)} kWc demandés`
            : view.powers.length > 1
              ? `puissance à trancher : ${view.powers.length} valeurs dans le DCE`
              : "puissance à renseigner")
        }
      >
        {pv && (
          <>
            <div className="tech-grid">
              {choice("requestedKwc", "Puissance demandée (kWc)", {
                children: (fill) =>
                  view.powers.length > 0 && (
                    <div className="tech-picks">
                      <span className="muted">Dans le DCE :</span>
                      {view.powers.map((power) => (
                        <button
                          key={power.kwc}
                          type="button"
                          className="filter-chip"
                          title={power.source}
                          onClick={() => fill(shown(power.kwc))}
                        >
                          {decimal.format(power.kwc)}
                        </button>
                      ))}
                    </div>
                  ),
              })}
              {choice("yieldKwhKwc", "Productible (kWh/kWc/an)")}
              {choice("productionMwh", "Production annoncée (MWh/an)")}
              {choice("valorisation", "Valorisation de l'énergie", { options: VALORISATION_LABELS })}
              {choice("roof", "Toiture et support", {
                placeholder: "Bac acier, toiture terrasse, ombrière ; pose, avis technique…",
              })}
            </div>
            <h4>Pans de toiture</h4>
            {lines("PLANE", view.planes)}
            <h4>Quantités clés</h4>
          </>
        )}
        <p className="hint">Ce qui fait le chiffrage : longueurs de câbles, nombre de points, surfaces…</p>
        {lines("QUANTITY", view.quantities)}
      </Fold>

      <Fold
        className="tech-part"
        title="2. Matériel retenu"
        count={
          view.equipment.length === 0
            ? "rien de choisi"
            : [
                `${view.equipment.length} référence${view.equipment.length > 1 ? "s" : ""}`,
                sizing.installedKwc !== null && `${decimal.format(sizing.installedKwc)} kWc`,
                sizing.warnings.length > 0 && `${sizing.warnings.length} point${sizing.warnings.length > 1 ? "s" : ""} à voir`,
              ]
                .filter(Boolean)
                .join(" · ")
        }
      >
        <div className="tech-grid">{choice("notes", "Matériel étudié dans le DCE et remarques de GPE")}</div>
        <EquipmentSection
          tenderId={tenderId}
          cited={cited}
          details={{
            of: (sheetId) => {
              const item = byId.get(sheetId);
              return item ? (
                <EquipmentDetail
                  key={sheetId}
                  tenderId={tenderId}
                  item={item}
                  planeModules={modules.length === 1 && modules[0] === item ? sizing.planeModules : null}
                  onError={setError}
                />
              ) : null;
            },
          }}
        />
        {pv && <Sizing view={view} />}
      </Fold>

      <TechnicalItems tenderId={tenderId} title="3. Prestations du DPGF" />

      <Fold
        className="tech-part"
        title="4. Exigences du DCE"
        count={
          view.requirements.length === 0 ? "aucune" : `${view.requirements.length} dont ${toCheck} à vérifier`
        }
      >
        <p className="hint">
          Dites pour chacune si votre matériel la respecte : la réponse sert au
          mémoire et à la demande d&apos;agrément.
        </p>
        {lines("REQUIREMENT", view.requirements)}
      </Fold>

      <Fold
        className="tech-part"
        title="5. Chantier"
        count={`${site.filter((field) => choices[field] !== null).length} rubrique(s) remplie(s) sur ${site.length}`}
      >
        <div className="tech-grid">
          {choice("constraints", "Contraintes du projet", {
            placeholder: "Site en exploitation, emplacement imposé, coupures…",
          })}
          {choice("siteAccess", "Site et accès", { placeholder: "Horaires, accès des véhicules, stockage…" })}
          {choice("safety", "Sécurité et levage", {
            placeholder: "Travaux en hauteur, ligne de vie, nacelle, consignation…",
          })}
          {choice("subcontracting", "Sous-traitance", {
            placeholder: "Lots ou tâches sous-traités, qualifications exigées…",
          })}
          {choice("planning", "Hypothèses de planning", { placeholder: "Durées, période, phasage…" })}
        </div>
      </Fold>

      <Fold
        className="tech-part"
        title="6. Questions à l'acheteur"
        count={view.questions.length === 0 ? "aucune" : `${toAsk} à poser`}
      >
        <p className="hint">À poser avant la date limite des questions ; notez la réponse reçue.</p>
        {lines("QUESTION", view.questions)}
      </Fold>

      {view.saved && !view.validatedAt && (
        <div className="form-actions">
          <button type="button" className="primary" disabled={busy} onClick={validate}>
            Valider les choix techniques
          </button>
        </div>
      )}
    </div>
  );
}
