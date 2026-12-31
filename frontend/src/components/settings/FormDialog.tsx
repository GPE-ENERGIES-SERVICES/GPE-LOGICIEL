"use client";

import { useState, type ReactNode } from "react";

import { ActionError } from "@/components/ActionError";
import { SettingsDialog } from "@/components/settings/SettingsDialog";

/** A form in a window: kept with « Enregistrer », closed once saved, its error shown inside. */
export function FormDialog({
  title,
  wide,
  saveLabel = "Enregistrer",
  onClose,
  onSave,
  onDelete,
  children,
}: {
  title: string;
  wide?: boolean;
  saveLabel?: string;
  onClose: () => void;
  /** Throws an Error whose message is shown when the values cannot be kept. */
  onSave: (form: FormData) => Promise<unknown>;
  onDelete?: () => Promise<unknown>;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
      setBusy(false);
    }
  };
  return (
    <SettingsDialog title={title} onClose={onClose} wide={wide}>
      <div className="settings-dialog-body">
        {error && <ActionError message={error} />}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            run(async () => onSave(form));
          }}
        >
          <div className="form-grid">{children}</div>
          <div className="form-actions">
            <button type="submit" className="primary" disabled={busy}>
              {saveLabel}
            </button>
            <button type="button" className="secondary" onClick={onClose} disabled={busy}>
              Annuler
            </button>
            {onDelete && (
              <button type="button" className="secondary danger" onClick={() => run(onDelete)} disabled={busy}>
                Retirer
              </button>
            )}
          </div>
        </form>
      </div>
    </SettingsDialog>
  );
}
