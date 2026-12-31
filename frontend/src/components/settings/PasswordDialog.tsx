"use client";

import { useState, type FormEvent } from "react";

import { ActionError } from "@/components/ActionError";
import { NewPasswordFields, newPasswordValid } from "@/components/settings/NewPasswordFields";
import { PasswordField } from "@/components/settings/PasswordField";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { changePassword, checkPassword } from "@/services/authApi";

type Step = "current" | "next" | "done";

/** Changing its own password, one step at a time: who you are, then the new one, typed twice. */
export function PasswordDialog({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const [step, setStep] = useState<Step>("current");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const run = async (event: FormEvent, action: () => Promise<void>, then: Step) => {
    event.preventDefault();
    setWorking(true);
    setError(null);
    try {
      await action();
      setStep(then);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue.");
    } finally {
      setWorking(false);
    }
  };

  return (
    <SettingsDialog title="Changer le mot de passe" onClose={onClose}>
      {step === "current" && (
        <form onSubmit={(event) => run(event, () => checkPassword(current), "next")}>
          <div className="settings-dialog-body">
            <p className="muted">Étape 1 sur 2 : confirmez que c&apos;est bien vous.</p>
            <PasswordField label="Mot de passe actuel" value={current} onChange={setCurrent} current />
            {error && <ActionError message={error} />}
            <p className="hint">Oublié ? Déconnectez-vous, puis « Mot de passe oublié ? ».</p>
          </div>
          <footer className="settings-card-foot">
            <button type="button" className="secondary" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" className="primary" disabled={working || current === ""} aria-busy={working}>
              Continuer
            </button>
          </footer>
        </form>
      )}
      {step === "next" && (
        <form
          onSubmit={(event) =>
            run(
              event,
              async () => {
                await changePassword(current, next);
                onChanged();
              },
              "done",
            )
          }
        >
          <div className="settings-dialog-body">
            <p className="muted">Étape 2 sur 2 : choisissez le nouveau mot de passe.</p>
            <NewPasswordFields
              value={next}
              onChange={setNext}
              confirmation={confirmation}
              onConfirmation={setConfirmation}
              current={current}
            />
            {error && <ActionError message={error} />}
          </div>
          <footer className="settings-card-foot">
            <button type="button" className="secondary" onClick={onClose}>
              Annuler
            </button>
            <button
              type="submit"
              className="primary"
              disabled={working || !newPasswordValid(next, confirmation, current)}
              aria-busy={working}
            >
              Changer le mot de passe
            </button>
          </footer>
        </form>
      )}
      {step === "done" && (
        <>
          <div className="settings-dialog-body" role="status">
            <p className="settings-saved">Mot de passe changé</p>
            <p>Vous restez connecté ici. Les autres ordinateurs ouverts sur votre compte sont déconnectés.</p>
          </div>
          <footer className="settings-card-foot">
            <button type="button" className="primary" onClick={onClose} autoFocus>
              Terminer
            </button>
          </footer>
        </>
      )}
    </SettingsDialog>
  );
}
