"use client";

import { useState, type ReactNode } from "react";

import { ActionError } from "@/components/ActionError";
import { SettingsDialog } from "@/components/settings/SettingsDialog";

/** Asks before something that matters, saying what it changes; stays open with the reason when it fails. */
export function ConfirmDialog({
  title,
  action,
  danger = false,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  /** What the button does, in its own words. */
  action: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
  onClose: () => void;
  children: ReactNode;
}) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirm = async () => {
    setWorking(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue.");
      setWorking(false);
    }
  };
  return (
    <SettingsDialog title={title} onClose={onClose}>
      <div className="settings-dialog-body">
        {children}
        {error && <ActionError message={error} />}
      </div>
      <footer className="settings-card-foot">
        <button type="button" className="secondary" onClick={onClose}>
          Annuler
        </button>
        <button
          type="button"
          className={danger ? "secondary danger" : "primary"}
          disabled={working}
          aria-busy={working}
          onClick={confirm}
        >
          {action}
        </button>
      </footer>
    </SettingsDialog>
  );
}
