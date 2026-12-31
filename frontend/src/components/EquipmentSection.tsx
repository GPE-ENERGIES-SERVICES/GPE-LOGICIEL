"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import { ActionError } from "@/components/ActionError";
import { Fold } from "@/components/Fold";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { normalizeText } from "@/lib/format";
import { refreshData, useLoader } from "@/lib/useLoader";
import {
  addEquipmentSheet,
  chooseTenderEquipment,
  EQUIPMENT_CATEGORY_LABELS,
  equipmentSheetUrl,
  equipmentTableUrl,
  getEquipmentSheets,
  getTenderEquipment,
  type EquipmentSheet,
} from "@/services/equipmentApi";

/**
 * Whether a text names the model of a sheet: a code of its reference (« SUN2000-100KTL »), without
 * its last parts when they are not written (« WebdynSun-Gateway-datasheet » for « WebdynSun »).
 */
function isCited(sheet: EquipmentSheet, text: string): boolean {
  return normalizeText(sheet.reference)
    .split(/[\s_()]+/)
    .filter((word) => /[\d-]/.test(word))
    .some((word) => {
      for (let code = word; code.length >= 8; code = code.slice(0, code.lastIndexOf("-"))) {
        if (text.includes(code)) {
          return true;
        }
        if (!code.includes("-")) {
          return false;
        }
      }
      return false;
    });
}

/** Another equipment than those of the library: its technical sheet, which goes with the offer, joins it. */
function NewSheet({ onAdded }: { onAdded: (sheet: EquipmentSheet) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    const text = (name: string) => String(form.get(name) ?? "").trim() || undefined;
    setBusy(true);
    setError(null);
    try {
      const sheet = await addEquipmentSheet(form.get("file") as File, {
        category: text("category"),
        brand: text("brand"),
        reference: text("reference"),
      });
      target.reset();
      refreshData("equipment-sheets");
      onAdded(sheet);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ajout impossible.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Fold title="Le matériel voulu n'est pas dans la liste ?">
      <p className="hint">
        Ajoutez sa fiche technique : il est coché tout de suite et reste dans votre bibliothèque.
      </p>
      <form className="inline-form" onSubmit={add}>
        <label>
          Fiche technique (PDF)
          <input name="file" type="file" accept=".pdf" required />
        </label>
        <label>
          Type
          <select name="category" defaultValue="">
            <option value="">Reconnu tout seul</option>
            {Object.entries(EQUIPMENT_CATEGORY_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Marque
          <input name="brand" maxLength={100} placeholder="Reconnue toute seule" />
        </label>
        <label>
          Référence
          <input name="reference" maxLength={200} placeholder="Nom du fichier" />
        </label>
        <button type="submit" disabled={busy}>
          {busy ? "Ajout…" : "Ajouter"}
        </button>
      </form>
      {error && <ActionError message={error} />}
    </Fold>
  );
}

/** The sheets of the library to tick, by category in the order of the equipment table. */
function Chooser({
  chosen,
  error,
  onSave,
  onCancel,
}: {
  chosen: EquipmentSheet[];
  error: string | null;
  onSave: (ids: number[]) => Promise<void>;
  onCancel: () => void;
}) {
  const library = useLoader(() => getEquipmentSheets(), "equipment-sheets");
  const [ticked, setTicked] = useState<Set<number>>(
    () => new Set(chosen.map((sheet) => sheet.id)),
  );
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const words = normalizeText(filter).split(/\s+/).filter(Boolean);
  const shown = (library.data ?? []).filter((sheet) =>
    words.every((word) =>
      normalizeText(
        `${sheet.brand ?? ""} ${sheet.reference} ${sheet.fileName}`,
      ).includes(word),
    ),
  );

  const toggle = (id: number) => {
    const next = new Set(ticked);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setTicked(next);
  };

  return (
    <SettingsDialog title="Matériel retenu" onClose={onCancel} wide>
      <div className="settings-dialog-body">
        {error && <ActionError message={error} />}
        <input
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Marque, référence…"
          aria-label="Filtrer le matériel"
        />
      {Object.entries(EQUIPMENT_CATEGORY_LABELS).map(([code, label]) => {
        const sheets = shown.filter((sheet) => sheet.category === code);
        if (sheets.length === 0) {
          return null;
        }
        return (
          <fieldset key={code} className="equipment-group">
            <legend>{label}</legend>
            {sheets.map((sheet) => (
              <label key={sheet.id} className="equipment-choice">
                <input
                  type="checkbox"
                  checked={ticked.has(sheet.id)}
                  onChange={() => toggle(sheet.id)}
                />{" "}
                {sheet.brand && !sheet.reference.toLowerCase().startsWith(sheet.brand.toLowerCase()) && <strong>{sheet.brand} </strong>}
                {sheet.reference}
              </label>
            ))}
          </fieldset>
        );
      })}
      {library.data && shown.length === 0 && (
        <p className="muted">
          {words.length > 0 ? "Aucun matériel ne contient ces mots." : "La bibliothèque est vide."}
        </p>
      )}
      <NewSheet onAdded={(sheet) => setTicked((current) => new Set(current).add(sheet.id))} />
        <div className="form-actions">
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onSave([...ticked]);
              } finally {
                setBusy(false);
              }
            }}
          >
            Enregistrer
          </button>
          <button type="button" className="secondary" onClick={onCancel} disabled={busy}>
            Annuler
          </button>
          <span className="muted">
            {ticked.size} retenu{ticked.size > 1 ? "s" : ""}
          </span>
        </div>
      </div>
    </SettingsDialog>
  );
}

/**
 * The equipment chosen for a tender: its sheets go with the offer (06-Fiches
 * techniques), it makes the equipment table of GPE and the AI writes the memoir
 * with it, beginning from the template memoir of its mounting system.
 */
export function EquipmentSection({
  tenderId,
  cited,
  details,
}: {
  tenderId: number;
  /** What the consultation file says of the equipment: the sheets it names are offered first. */
  cited: string;
  /** The cells of a line: its quantity, its unit power, its note, and how to change them. */
  details: (sheetId: number) => ReactNode;
}) {
  const equipment = useLoader(
    () => getTenderEquipment(tenderId),
    `equipment-${tenderId}`,
  );
  const library = useLoader(() => getEquipmentSheets(), "equipment-sheets");
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chosen = equipment.data ?? [];
  const text = normalizeText(cited);
  const offered = (library.data ?? []).filter(
    (sheet) => isCited(sheet, text) && !chosen.some((other) => other.id === sheet.id),
  );

  const save = async (ids: number[]) => {
    setError(null);
    try {
      await chooseTenderEquipment(tenderId, ids);
      setChoosing(false);
      refreshData(
        `equipment-${tenderId}`,
        `response-${tenderId}`,
        `technical-${tenderId}`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Enregistrement impossible.",
      );
    }
  };

  return (
    <div>
      {error && !choosing && <ActionError message={error} />}
      {equipment.data && chosen.length === 0 && (
        <p className="muted">Aucun matériel retenu pour l&apos;instant.</p>
      )}
      {equipment.data && offered.length > 0 && (
        <div className="tech-picks">
          <span className="muted">Cité dans le DCE et dans votre bibliothèque :</span>
          {offered.map((sheet) => (
            <button
              key={sheet.id}
              type="button"
              className="filter-chip"
              title="Retenir ce matériel"
              onClick={() => save([...chosen.map((other) => other.id), sheet.id])}
            >
              + {sheet.reference}
            </button>
          ))}
        </div>
      )}
      {chosen.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Matériel</th>
              <th>Marque</th>
              <th>Référence</th>
              <th className="number">Quantité</th>
              <th className="number">Puissance unitaire</th>
              <th>Remarque</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {chosen.map((sheet) => (
              <tr key={sheet.id}>
                <td>
                  {EQUIPMENT_CATEGORY_LABELS[sheet.category] ?? sheet.category}
                </td>
                <td>{sheet.brand ?? "–"}</td>
                <td>
                  <a
                    href={equipmentSheetUrl(sheet.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Ouvrir la fiche technique"
                  >
                    {sheet.reference}
                  </a>
                </td>
                {details(sheet.id)}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="form-actions">
        <button
          type="button"
          className={chosen.length === 0 ? "primary" : ""}
          onClick={() => {
            setError(null);
            setChoosing(true);
          }}
        >
          {chosen.length === 0 ? "Choisir le matériel" : "Changer le matériel"}
        </button>
        {chosen.length > 0 && (
          <a className="button" href={equipmentTableUrl(tenderId)} download>
            Tableau matériel (Excel)
          </a>
        )}
      </div>
      {choosing && <Chooser chosen={chosen} error={error} onSave={save} onCancel={() => setChoosing(false)} />}
    </div>
  );
}
