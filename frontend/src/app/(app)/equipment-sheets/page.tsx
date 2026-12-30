"use client";

import { useState, type FormEvent } from "react";

import { Pager, pageOf } from "@/components/Pager";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { normalizeText } from "@/lib/format";
import { useLoader } from "@/lib/useLoader";
import {
  addEquipmentSheet,
  deleteEquipmentSheet,
  EQUIPMENT_CATEGORY_LABELS,
  equipmentSheetUrl,
  getEquipmentSheets,
  updateEquipmentSheet,
  type EquipmentSheet,
} from "@/services/equipmentApi";

function CategorySelect({
  value,
  onChange,
  all,
}: {
  value: string;
  onChange: (value: string) => void;
  all?: boolean;
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label="Catégorie"
    >
      {all && <option value="">Toutes</option>}
      {Object.entries(EQUIPMENT_CATEGORY_LABELS).map(([code, label]) => (
        <option key={code} value={code}>
          {label}
        </option>
      ))}
    </select>
  );
}

/** What a sheet is, in a window: corrected, or the sheet removed. */
function SheetDialog({
  sheet,
  onClose,
  onChanged,
}: {
  sheet: EquipmentSheet;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [category, setCategory] = useState(sheet.category);
  const [brand, setBrand] = useState(sheet.brand ?? "");
  const [reference, setReference] = useState(sheet.reference);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<unknown>, failure: string) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onClose();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : failure);
      setBusy(false);
    }
  };

  return (
    <SettingsDialog title="Modifier la fiche" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          run(
            () => updateEquipmentSheet(sheet.id, { category, brand: brand.trim() || null, reference: reference.trim() }),
            "Enregistrement impossible.",
          );
        }}
      >
        <div className="settings-dialog-body">
          <label>
            Matériel
            <CategorySelect value={category} onChange={setCategory} />
          </label>
          <label>
            Marque
            <input value={brand} maxLength={100} onChange={(event) => setBrand(event.target.value)} />
          </label>
          <label>
            Référence
            <input value={reference} maxLength={200} required onChange={(event) => setReference(event.target.value)} />
          </label>
        </div>
        <footer className="settings-card-foot">
          {error && <p className="error">{error}</p>}
          <button
            type="button"
            className="secondary danger"
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  `Retirer « ${sheet.reference} » ? Elle sera aussi retirée des appels d'offres qui l'utilisent.`,
                )
              ) {
                run(() => deleteEquipmentSheet(sheet.id), "Suppression impossible.");
              }
            }}
          >
            Retirer
          </button>
          <button type="submit" className="primary" disabled={busy || !reference.trim()}>
            Enregistrer
          </button>
        </footer>
      </form>
    </SettingsDialog>
  );
}

/**
 * The technical sheets of the equipment GPE installs: chosen for a tender,
 * they go with its offer and make its equipment table. Laid out as the other
 * libraries; read and filled by every user.
 */
export default function EquipmentSheetsPage() {
  const sheets = useLoader(() => getEquipmentSheets(), "equipment-sheets");
  const [category, setCategory] = useState("");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(0);
  const [adding, setAdding] = useState(false);
  const [edited, setEdited] = useState<EquipmentSheet | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const words = normalizeText(filter).split(/\s+/).filter(Boolean);
  const listed = (sheets.data ?? []).filter(
    (sheet) =>
      (!category || sheet.category === category) &&
      words.every((word) =>
        normalizeText(
          `${sheet.brand ?? ""} ${sheet.reference} ${sheet.fileName}`,
        ).includes(word),
      ),
  );

  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    const files = form
      .getAll("file")
      .filter((file): file is File => file instanceof File && file.size > 0);
    if (files.length === 0) {
      setError("Choisissez au moins une fiche technique (PDF).");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // Several sheets at once: what each one is comes from its file name, to correct after.
      for (const file of files) {
        await addEquipmentSheet(file, {});
      }
      target.reset();
      setAdding(false);
      sheets.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ajout impossible.");
      sheets.reload();
    } finally {
      setBusy(false);
    }
  };

  const addForm = (
    <form className="inline-form" onSubmit={add}>
      <label>
        Fiches techniques (PDF)
        <input type="file" name="file" accept=".pdf" multiple required />
      </label>
      <button type="submit" className="primary" disabled={busy}>
        {busy ? "Ajout…" : "Ajouter"}
      </button>
      <p className="hint">
        La catégorie, la marque et la référence sont déduites du nom du fichier : corrigez-les ensuite si besoin. Une
        fiche déjà présente n&apos;est pas ajoutée deux fois.
      </p>
    </form>
  );

  return (
    <div>
      <h1>Fiches techniques</h1>
      {((error && !adding) || sheets.error) && (
        <p className="banner error">{error ?? sheets.error}</p>
      )}

      <section className="card">
        <h2>Fiches de la bibliothèque</h2>
        <p className="muted">
          Le matériel retenu pour un appel d&apos;offres (onglet « Dossier de
          réponse ») joint ses fiches à l&apos;offre, dans 06-Fiches techniques,
          et fait le tableau matériel du mémoire.
        </p>
        {sheets.data && sheets.data.length > 0 && (
          <div className="inline-form">
            <label>
              Catégorie{" "}
              <CategorySelect
                value={category}
                all
                onChange={(value) => {
                  setCategory(value);
                  setPage(0);
                }}
              />
            </label>
            <input
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value);
                setPage(0);
              }}
              placeholder="Marque, référence, fichier…"
              aria-label="Filtrer les fiches"
            />
            <span className="muted">
              {listed.length} fiche{listed.length > 1 ? "s" : ""}
            </span>
            <button
              type="button"
              className="primary"
              onClick={() => {
                setError(null);
                setAdding(true);
              }}
            >
              Ajouter des fiches
            </button>
          </div>
        )}
        {sheets.data?.length === 0 && addForm}
        {adding && (
          <SettingsDialog title="Ajouter des fiches" onClose={() => setAdding(false)}>
            <div className="settings-dialog-body">
              {error && <p className="banner error">{error}</p>}
              {addForm}
            </div>
          </SettingsDialog>
        )}
        {edited && <SheetDialog sheet={edited} onClose={() => setEdited(null)} onChanged={sheets.reload} />}
        {sheets.data && listed.length === 0 && (
          <p className="muted">
            {sheets.data.length === 0
              ? "Aucune fiche pour l'instant."
              : "Aucune fiche ne correspond à ce filtre."}
          </p>
        )}
        {listed.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Matériel</th>
                <th>Marque</th>
                <th>Référence</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pageOf(listed, page).map((sheet) => (
                <tr key={sheet.id}>
                  <td>{EQUIPMENT_CATEGORY_LABELS[sheet.category] ?? sheet.category}</td>
                  <td>{sheet.brand ?? "–"}</td>
                  <td>
                    <a href={equipmentSheetUrl(sheet.id)} target="_blank" rel="noopener noreferrer" title={sheet.fileName}>
                      {sheet.reference}
                    </a>
                  </td>
                  <td className="row-actions">
                    <button type="button" className="secondary" onClick={() => setEdited(sheet)}>
                      Modifier
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pager
          page={page}
          total={listed.length}
          label="Pages des fiches techniques"
          onChange={setPage}
        />
      </section>
    </div>
  );
}
