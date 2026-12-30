"use client";

import { useState, type FormEvent } from "react";

import { useSeesCosts } from "@/components/CostsOnly";
import { DomainFilter } from "@/components/DomainFilter";
import { LibraryCost } from "@/components/LibraryCost";
import { Pager, pageOf } from "@/components/Pager";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { formatMoney } from "@/lib/estimate";
import { ACTIVITY_LABELS, normalizeText } from "@/lib/format";
import { useLoader } from "@/lib/useLoader";
import {
  deletePriceLibraryImport,
  getPriceLibraryImports,
  importPriceSchedule,
  priceLibraryFileUrl,
  searchPriceLibrary,
  type PriceLibraryItem,
} from "@/services/priceLibraryApi";

/**
 * The prices GPE already gave: the price schedules it filled and sent, and its
 * quotes with what each line costs, searched line by line. Read and filled by every user.
 */
export default function PriceLibraryPage() {
  const seesCosts = useSeesCosts();
  const imports = useLoader(() => getPriceLibraryImports(), "price-library-imports");
  const [results, setResults] = useState<PriceLibraryItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [domain, setDomain] = useState("");
  const [listDomain, setListDomain] = useState("");
  const [listFilter, setListFilter] = useState("");
  const [listPage, setListPage] = useState(0);
  const listWords = normalizeText(listFilter).split(/\s+/).filter(Boolean);
  const listed = (imports.data ?? []).filter(
    (entry) =>
      (!listDomain || entry.domain === listDomain) &&
      listWords.every((word) => normalizeText(`${entry.label} ${entry.fileName}`).includes(word)),
  );

  const search = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);
    try {
      setResults(await searchPriceLibrary(String(form.get("q") ?? ""), String(form.get("unit") ?? ""), domain));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Recherche impossible.");
    }
  };

  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const files = form.getAll("file").filter((file): file is File => file instanceof File && file.size > 0);
    if (files.length === 0) {
      setError("Choisissez au moins un fichier.");
      return;
    }
    setBusy(true);
    setError(null);
    const year = Number(form.get("year"));
    // One name for several jobs would mix them: each quote then takes its own number.
    const label = files.length === 1 ? String(form.get("label")).trim() : "";
    const refused: string[] = [];
    for (const [index, file] of files.entries()) {
      setProgress(files.length > 1 ? `${index + 1} sur ${files.length}` : "");
      try {
        await importPriceSchedule(file, label, year || null, String(form.get("domain")) || null);
      } catch (err) {
        refused.push(`${file.name} : ${err instanceof Error ? err.message : "import impossible."}`);
      }
    }
    setBusy(false);
    imports.reload();
    if (refused.length === 0) {
      setAdding(false);
    } else {
      const added = files.length - refused.length;
      setError(`${added > 0 ? `${added} fichier(s) ajouté(s). ` : ""}${refused.join(" ")}`);
    }
  };

  const remove = async (id: number, label: string) => {
    if (!window.confirm(`Retirer « ${label} » de la bibliothèque ? Ses prix ne seront plus proposés.`)) {
      return;
    }
    try {
      await deletePriceLibraryImport(id);
      imports.reload();
      setResults(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Suppression impossible.");
    }
  };

  return (
    <div>
      <h1>Bibliothèque de prix</h1>
      {((error && !adding) || imports.error) && <p className="banner error">{error ?? imports.error}</p>}

      <section className="card">
        <h2>Rechercher un prix</h2>
        <form className="inline-form" onSubmit={search}>
          <label>
            Ouvrage
            <input name="q" required minLength={2} placeholder="ex. PC encastrée, câble 3x1,5, TGBT" />
          </label>
          <label>
            Unité
            <input name="unit" maxLength={30} size={6} placeholder="U, ml…" />
          </label>
          <DomainFilter value={domain} onChange={setDomain} />
          <button type="submit" className="primary">
            Rechercher
          </button>
        </form>
        {results && results.length === 0 && <p className="muted">Aucun ouvrage trouvé.</p>}
        {results && results.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Ouvrage</th>
                <th>U</th>
                <th className="number">P.U. HT</th>
                <th>Affaire</th>
              </tr>
            </thead>
            <tbody>
              {results.map((item) => (
                <tr key={item.id}>
                  <td>
                    {item.designation}
                    {item.chapter && <div className="small muted">{item.chapter}</div>}
                  </td>
                  <td>{item.unit ?? "–"}</td>
                  <td className="number nowrap">
                    {formatMoney(item.unitPrice)}
                    <LibraryCost line={item} />
                  </td>
                  <td>
                    {item.label}
                    {item.priceYear && <span className="muted"> · {item.priceYear}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>DPGF et devis de la bibliothèque</h2>
          <button
            type="button"
            className="primary"
            onClick={() => {
              setError(null);
              setAdding(true);
            }}
          >
            Ajouter des fichiers
          </button>
        </div>
        {imports.data && imports.data.length > 0 && (
          <div className="inline-form">
            <DomainFilter
              value={listDomain}
              onChange={(value) => {
                setListDomain(value);
                setListPage(0);
              }}
            />
            <input
              value={listFilter}
              onChange={(event) => {
                setListFilter(event.target.value);
                setListPage(0);
              }}
              placeholder="Affaire, fichier…"
              aria-label="Filtrer les fichiers"
            />
            <span className="muted">
              {listed.length} fichiers · {listed.reduce((sum, entry) => sum + entry.itemCount, 0).toLocaleString("fr-FR")} lignes de prix
            </span>
          </div>
        )}
        {imports.data && listed.length === 0 && (
          <p className="muted">
            {imports.data.length === 0 ? "Aucun fichier pour l'instant." : "Aucun fichier ne correspond à ce filtre."}
          </p>
        )}
        {listed.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Affaire</th>
                <th>Domaine</th>
                <th className="number" title="Ouvrages avec un prix unitaire lus dans ce fichier, réutilisables dans les chiffrages">
                  Lignes de prix
                </th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pageOf(listed, listPage).map((entry) => (
                <tr key={entry.id}>
                  <td>
                    {entry.hasFile && (seesCosts || !entry.quoteNumber) ? (
                      <a href={priceLibraryFileUrl(entry.id)} target="_blank" rel="noopener noreferrer" title={entry.fileName}>
                        {entry.label}
                      </a>
                    ) : (
                      <span
                        title={
                          entry.hasFile
                            ? "Ce devis montre des prix d'achat : demandez l'accès à un administrateur"
                            : "Ajouté avant que les fichiers ne soient gardés : réimportez-le pour pouvoir l'ouvrir"
                        }
                      >
                        {entry.label}
                      </span>
                    )}
                    {entry.priceYear && <span className="muted"> · {entry.priceYear}</span>}
                  </td>
                  <td>{entry.domain ? ACTIVITY_LABELS[entry.domain] : "–"}</td>
                  <td className="number">{entry.itemCount}</td>
                  <td className="row-actions">
                    <button type="button" className="secondary danger" onClick={() => remove(entry.id, entry.label)}>
                      Retirer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pager page={listPage} total={listed.length} label="Pages des fichiers" onChange={setListPage} />
      </section>

      {adding && (
        <SettingsDialog title="Ajouter des DPGF ou des devis" onClose={() => setAdding(false)}>
          <div className="settings-dialog-body">
            {error && <p className="banner error">{error}</p>}
            <form onSubmit={add}>
              <div className="form-grid">
              <label className="wide">
                DPGF remplis ou devis exportés d&apos;Esabora
                <input type="file" name="file" accept=".xlsx,.xls,.xlsm,.ods,.csv" multiple required />
              </label>
              <label className="wide">
                Affaire
                <input name="label" maxLength={200} placeholder="ex. Chambre funéraire Istres" />
                <span className="hint">
                  Obligatoire pour un DPGF, à ajouter un par un. Un devis Esabora prend son numéro : choisissez-en plusieurs
                  d&apos;un coup.
                </span>
              </label>
              <label>
                Année des prix
                <input name="year" type="number" min={1990} max={2100} size={6} />
              </label>
              <label>
                Domaine
                <select name="domain" defaultValue="">
                  <option value="">–</option>
                  {Object.entries(ACTIVITY_LABELS).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              </div>
              <div className="form-actions">
                <button type="submit" className="primary" disabled={busy}>
                  {busy ? `Import ${progress}…` : "Ajouter"}
                </button>
                <button type="button" className="secondary" onClick={() => setAdding(false)} disabled={busy}>
                  Annuler
                </button>
              </div>
            </form>
          </div>
        </SettingsDialog>
      )}
    </div>
  );
}
