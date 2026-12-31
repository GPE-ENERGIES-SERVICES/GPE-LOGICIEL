"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { ActionError } from "@/components/ActionError";
import {
  DOCUMENT_STATE_LABELS,
  DOSSIER_STATUS_LABELS,
  formatDateTime,
  PIECE_TYPE_LABELS,
} from "@/lib/format";
import { readingProgress } from "@/lib/progress";
import { refreshData, useLoader } from "@/lib/useLoader";
import {
  changeAiChoice,
  changePieceType,
  deleteDossier,
  getDossiers,
  retryDossier,
  uploadDossier,
} from "@/services/documentApi";
import { available, DEMO_DATA } from "@/services/http";
import type { AiChoice, AiUse, DocumentInfo, Dossier, PieceType } from "@/types/document";

import { Fold } from "./Fold";
import { usePaged } from "./Pager";
import { ProgressBar } from "./ProgressBar";
import { DocumentSearch } from "./DocumentSearch";

const ACCEPTED = ".zip,.pdf,.doc,.docx,.odt,.rtf,.xls,.xlsx,.xlsm,.ods,.csv,.dwg,.dxf,.jpg,.jpeg,.png,.tif,.tiff,.bmp,.gif,.heic,.heif";

const AI_USE_LABELS: Record<AiUse, string> = {
  SUMMARY: "Envoyé à l'IA",
  IF_ROOM: "Si la place le permet",
  FINANCIAL: "Analyse financière",
  EXCLUDED: "Non envoyé",
};

/** What is sent to the AI, why, and the choice of the user that prevails over the rules. */
function AiCell({ document, onChanged }: { document: DocumentInfo; onChanged: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!document.aiUse) {
    return <>–</>;
  }

  const choose = async (choice: AiChoice | null) => {
    setSaving(true);
    setError(null);
    try {
      await changeAiChoice(document.id, choice);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Modification impossible.");
    } finally {
      setSaving(false);
    }
  };

  const sent = document.aiUse !== "EXCLUDED";
  return (
    <>
      <span className={document.aiUse === "SUMMARY" ? "badge verified" : sent ? "badge" : "badge muted-badge"}>
        {AI_USE_LABELS[document.aiUse]}
      </span>
      {document.aiReason && <p className="hint">{document.aiReason}</p>}
      {!DEMO_DATA && (
        <div className="field-actions">
          {document.aiChoice ? (
            <button type="button" className="link-button" onClick={() => choose(null)} disabled={saving}>
              Revenir au choix automatique
            </button>
          ) : sent ? (
            <button type="button" className="link-button" onClick={() => choose("EXCLUDE")} disabled={saving}>
              Exclure
            </button>
          ) : (
            <button type="button" className="link-button" onClick={() => choose("INCLUDE")} disabled={saving}>
              Forcer l&apos;envoi
            </button>
          )}
        </div>
      )}
      {error && <ActionError message={error} />}
    </>
  );
}

function DocumentRow({ document, onChanged }: { document: DocumentInfo; onChanged: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const analysed = document.state === "READ" || document.state === "SCANNED";

  const changeType = async (pieceType: PieceType) => {
    setError(null);
    try {
      await changePieceType(document.id, pieceType);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Modification impossible.");
    }
  };

  return (
    <tr className={analysed ? "" : "row-muted"}>
      <td className="file-name">
        {document.readable && !DEMO_DATA ? (
          <a href={`/api/documents/${document.id}/pdf`} target="_blank" rel="noopener noreferrer">
            {document.fileName}
          </a>
        ) : (
          document.fileName
        )}
      </td>
      <td>
        <select
          value={document.pieceType}
          onChange={(e) => changeType(e.target.value as PieceType)}
          aria-label="Type de pièce"
        >
          {(Object.keys(PIECE_TYPE_LABELS) as PieceType[]).map((type) => (
            <option key={type} value={type}>
              {PIECE_TYPE_LABELS[type]}
            </option>
          ))}
        </select>
        {error && <ActionError message={error} />}
      </td>
      <td>
        <span className={analysed ? "badge" : "badge urgent"}>{DOCUMENT_STATE_LABELS[document.state]}</span>
        {document.stateDetail && <p className="hint">{document.stateDetail}</p>}
      </td>
      <td className="ai-cell">
        <AiCell document={document} onChanged={onChanged} />
      </td>
      <td className="number">{document.pageCount ?? "–"}</td>
      <td className="actions">
        {!DEMO_DATA && <a href={`/api/documents/${document.id}/file`}>Télécharger</a>}
      </td>
    </tr>
  );
}

/** The files grouped by nature, as a costing reader looks for them. */
const NATURES: { title: string; types: PieceType[] }[] = [
  { title: "Pièces administratives", types: ["RC", "CCAP", "AE", "NOTICE"] },
  { title: "Pièces techniques", types: ["CCTP"] },
  { title: "Pièces financières", types: ["DPGF", "BPU", "DQE"] },
  { title: "Plans", types: ["PLAN"] },
  { title: "Autres pièces", types: ["OTHER"] },
];

function DocumentTable({ documents, onChanged }: { documents: DocumentInfo[]; onChanged: () => void }) {
  const paged = usePaged(documents, "Pages des fichiers");
  return (
    <>
      <table>
        <thead>
          <tr>
            <th>Fichier</th>
            <th>Type de pièce</th>
            <th>État</th>
            <th>Envoi à l&apos;IA</th>
            <th className="number">Pages</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {paged.rows.map((document) => (
            <DocumentRow key={document.id} document={document} onChanged={onChanged} />
          ))}
        </tbody>
      </table>
      {paged.pager}
    </>
  );
}

function DossierView({ dossier, onChanged }: { dossier: Dossier; onChanged: () => void }) {
  const [retrying, setRetrying] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const failed = dossier.documents.filter((document) => document.state === "FAILED").length;
  const notAnalysed = dossier.documents.filter(
    (document) => document.state === "FAILED" || document.state === "NOT_ANALYZED",
  ).length;
  const read = dossier.documents.filter((document) => document.state === "READ" || document.state === "SCANNED").length;

  const retry = async () => {
    setRetrying(true);
    try {
      await retryDossier(dossier.id);
      onChanged();
    } finally {
      setRetrying(false);
    }
  };

  const remove = async () => {
    if (
      !window.confirm(
        `Supprimer la version ${dossier.version} du DCE, ses ${dossier.documents.length} fichiers et ses analyses ? Cette suppression est définitive. Les chiffrages déjà commencés sont gardés.`,
      )
    ) {
      return;
    }
    setRemoveError(null);
    try {
      await deleteDossier(dossier.id);
      onChanged();
    } catch (err) {
      setRemoveError(err instanceof Error ? err.message : "Suppression impossible.");
    }
  };

  const progress = readingProgress(dossier);

  return (
    <div className="dossier">
      {progress && <ProgressBar {...progress} />}
      <p>
        <strong>Version {dossier.version}</strong>{" "}
        {dossier.origin === "RETRIEVED"
          ? `récupérée sur la plateforme le ${formatDateTime(dossier.uploadedAt)}`
          : `déposée le ${formatDateTime(dossier.uploadedAt)}${dossier.uploadedBy ? ` par ${dossier.uploadedBy}` : ""}`}
        <span className={dossier.status === "FAILED" ? "badge urgent" : "badge"}>
          {DOSSIER_STATUS_LABELS[dossier.status]}
        </span>{" "}
        {dossier.status !== "PROCESSING" && (
          <button type="button" className="link-button danger" onClick={remove}>
            Supprimer ce DCE
          </button>
        )}
      </p>
      {dossier.errorMessage && <p className="error">{dossier.errorMessage}</p>}
      {removeError && <ActionError message={removeError} />}
      {notAnalysed > 0 && (
        <p className="hint">
          {notAnalysed} document{notAnalysed > 1 ? "s" : ""} non analysé{notAnalysed > 1 ? "s" : ""} : les
          informations qu&apos;ils contiennent ne seront pas prises en compte.
        </p>
      )}
      {DEMO_DATA && (
        <p className="hint">
          Données de démonstration : les fichiers eux-mêmes ne sont pas disponibles. Les liens Ouvrir et
          Télécharger apparaîtront avec le backend.
        </p>
      )}
      {failed > 0 && dossier.status === "DONE" && (
        <button type="button" onClick={retry} disabled={retrying}>
          Relancer la lecture des documents en échec
        </button>
      )}
      <p className="hint">
        {read} fichier{read > 1 ? "s" : ""} lu{read > 1 ? "s" : ""} sur {dossier.documents.length}
      </p>
      <div className="dossier-natures">
        {NATURES.map((nature) => {
          const documents = dossier.documents.filter((document) => nature.types.includes(document.pieceType));
          if (documents.length === 0) {
            return null;
          }
          return (
            <Fold
              key={nature.title}
              title={nature.title}
              count={`${documents.length} fichier${documents.length > 1 ? "s" : ""}`}
              className="dossier-files"
            >
              <DocumentTable documents={documents} onChanged={onChanged} />
            </Fold>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Consultation file (DCE) of a tender: upload, versions and reading state
 * of each document.
 *
 * @param manual added by a user: no notice gives a link to retrieve the file
 */
export function DocumentsSection({ tenderId, manual = false }: { tenderId: number; manual?: boolean }) {
  const { data, error, reload } = useLoader(() => getDossiers(tenderId), String(tenderId));
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // What is about to be uploaded, shown before sending; files dropped on the zone count too.
  const [chosen, setChosen] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const reading = data?.some((dossier) => dossier.status === "PENDING" || dossier.status === "PROCESSING") ?? false;

  // Documents are read in the background: refresh until it is over.
  useEffect(() => {
    if (!reading) {
      return;
    }
    const timer = window.setInterval(reload, 3000);
    return () => window.clearInterval(timer);
  }, [reading, reload]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const files = fileInput.current?.files;
    if (!files || files.length === 0) {
      setUploadError("Choisissez au moins un fichier.");
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      await uploadDossier(tenderId, files);
      if (fileInput.current) {
        fileInput.current.value = "";
      }
      setChosen([]);
      refreshData(String(tenderId));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Dépôt impossible.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <h3>Déposer le DCE</h3>
      <form
        className={dragging ? "upload dropping" : "upload"}
        onSubmit={submit}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (fileInput.current && event.dataTransfer.files.length) {
            fileInput.current.files = event.dataTransfer.files;
            setChosen(Array.from(event.dataTransfer.files, (file) => file.name));
          }
        }}
      >
        <p className="upload-title">Glissez le DCE ici (archive ZIP ou fichiers), ou choisissez-le</p>
        <p className="hint">
          Chaque dépôt crée une nouvelle version du dossier ; les versions précédentes sont conservées.
        </p>
        <div className="upload-row">
          <input
            ref={fileInput}
            id="dce-files"
            className="file-input"
            type="file"
            multiple
            accept={ACCEPTED}
            onChange={(event) => setChosen(Array.from(event.target.files ?? [], (file) => file.name))}
          />
          <label htmlFor="dce-files" className="button">
            Choisir des fichiers
          </label>
          <span className="hint">
            {chosen.length === 0
              ? "Aucun fichier choisi"
              : chosen.length === 1
                ? chosen[0]
                : `${chosen.length} fichiers choisis`}
          </span>
          <button type="submit" className="primary" disabled={uploading || chosen.length === 0}>
            {uploading ? "Dépôt en cours…" : "Déposer le dossier"}
          </button>
        </div>
        {uploadError && <ActionError message={uploadError} />}
      </form>
      <h3>Dossier déposé et ses fichiers</h3>
      {error && <ActionError message={error} />}
      {data && data.length === 0 && <p className="muted">Aucun dossier déposé.</p>}
      {data?.[0]?.status === "DONE" && available("documentSearch") && <DocumentSearch tenderId={tenderId} />}
      {data?.map((dossier, index) =>
        index === 0 ? (
          <DossierView key={dossier.id} dossier={dossier} onChanged={() => refreshData(String(tenderId))} />
        ) : (
          <details key={dossier.id} className="previous-dossier">
            <summary>
              Version {dossier.version} du {formatDateTime(dossier.uploadedAt)} ({dossier.documents.length} fichiers)
            </summary>
            <DossierView dossier={dossier} onChanged={() => refreshData(String(tenderId))} />
          </details>
        ),
      )}
    </div>
  );
}
