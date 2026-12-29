"use client";

import { useState } from "react";

import { formatDate } from "@/lib/format";
import { useLoader } from "@/lib/useLoader";
import { getGuideNote, saveGuideNote } from "@/services/memoirApi";

/** What GPE writes itself in a guide: used by the AI as soon as it is saved, without reading anything again. */
export function GuideNote({ code, label, rows, readOnly }: { code: string; label: string; rows: number; readOnly?: boolean }) {
  const note = useLoader(() => getGuideNote(code), `guide-note-${code}`);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await saveGuideNote(code, draft ?? "");
      note.reload();
      setDraft(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {(error || note.error) && <p className="banner error">{error ?? note.error}</p>}
      <div className="form-grid">
        <label className="span-all">
          {label}
          <textarea
            rows={rows}
            maxLength={10000}
            readOnly={readOnly}
            disabled={!note.data || busy}
            value={draft ?? note.data?.text ?? ""}
            onChange={(event) => setDraft(event.target.value)}
          />
        </label>
      </div>
      <div className="form-actions">
        {!readOnly && (
          <button type="button" className="primary" disabled={busy || draft === null} onClick={save}>
            {busy ? "Enregistrement…" : "Enregistrer"}
          </button>
        )}
        {note.data?.updatedAt && (
          <span className="muted">
            Modifié le {formatDate(note.data.updatedAt)}
            {note.data.updatedBy && ` · ${note.data.updatedBy}`}
          </span>
        )}
      </div>
    </div>
  );
}
