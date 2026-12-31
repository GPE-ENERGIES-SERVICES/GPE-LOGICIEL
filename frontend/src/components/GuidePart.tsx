"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import { ActionError } from "@/components/ActionError";
import { SettingsDialog } from "@/components/settings/SettingsDialog";

/** A field of a part of a guide; a list has one entry per line. */
export type GuideField = { name: string; label: string; value: string; rows: number; maxLength?: number; required?: boolean };

/**
 * A part of a guide: read first, changed on request. « Mettre à jour » saves
 * it, and the AI follows it from its next proposal.
 */
export function GuidePart({
  fields,
  hint,
  onSave,
  children,
}: {
  fields: GuideField[];
  hint?: string;
  onSave: (values: Record<string, string>) => Promise<void>;
  children: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await onSave(Object.fromEntries(fields.map((field) => [field.name, String(form.get(field.name) ?? "").replace(/\r\n/g, "\n").trim()])));
      setEditing(false);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mise à jour impossible.");
    } finally {
      setBusy(false);
    }
  };

  return (
      <>
        {children}
        {saved && (
          <p className="banner success" role="status">
            Guide à jour : l&apos;IA en tient compte dès maintenant.
          </p>
        )}
        <div className="form-actions">
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setError(null);
              setSaved(false);
              setEditing(true);
            }}
          >
            Modifier
          </button>
        </div>
        {editing && (
          <SettingsDialog title="Modifier le guide" onClose={() => setEditing(false)} wide>
            <div className="settings-dialog-body">
    <form onSubmit={save}>
      {error && <ActionError message={error} />}
      <div className="form-grid">
        {fields.map((field) => (
          <label key={field.name} className="span-all">
            {field.label}
            <textarea
              name={field.name}
              rows={field.rows}
              maxLength={field.maxLength}
              required={field.required}
              defaultValue={field.value}
              disabled={busy}
            />
          </label>
        ))}
      </div>
      {hint && <p className="hint">{hint}</p>}
      <div className="form-actions">
        <button type="submit" className="primary" disabled={busy}>
          {busy ? "Mise à jour…" : "Mettre à jour"}
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={() => setEditing(false)}>
          Annuler
        </button>
      </div>
    </form>
            </div>
          </SettingsDialog>
        )}
      </>
  );
}

/** The text as it is typed: lines with a dash make a list, the line just before it is its title. */
export function GuideText({ text }: { text: string }) {
  const lines = text.split("\n").filter((line) => line.trim());
  const isPoint = (line?: string) => line?.startsWith("- ") ?? false;
  return lines.map((line, index) => {
    if (!isPoint(line)) {
      return isPoint(lines[index + 1]) ? <h4 key={index}>{line}</h4> : <p key={index}>{line}</p>;
    }
    if (isPoint(lines[index - 1])) {
      return null;
    }
    const end = lines.findIndex((next, at) => at > index && !isPoint(next));
    return (
      <ul key={index}>
        {lines.slice(index, end < 0 ? undefined : end).map((point, at) => (
          <li key={at}>{point.slice(2)}</li>
        ))}
      </ul>
    );
  });
}
