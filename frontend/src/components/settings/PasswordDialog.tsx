"use client";

import { useState, type FormEvent } from "react";

import { PasswordField } from "@/components/settings/PasswordField";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { PASSWORD_MIN_LENGTH } from "@/lib/password";
import { changePassword, checkPassword } from "@/services/authApi";

type Step = "current" | "next" | "done";

function Rule({ met, children }: { met: boolean; children: string }) {
  return (
    <li className={met ? "met" : ""}>
      <span className="visually-hidden">{met ? "Respecté : " : "À respecter : "}</span>
      {children}
    </li>
  );
}

/** Changing its own password, one step at a time: who you are, then the new one, typed twice. */
export function PasswordDialog({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const [step, setStep] = useState<Step>("current");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const longEnough = next.length >= PASSWORD_MIN_LENGTH;
  const different = next !== "" && next !== current;
  const same = next !== "" && next === confirmation;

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
            {error && <p className="error">{error}</p>}
            <p className="hint">Oublié ? Un administrateur peut vous en donner un nouveau.</p>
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
            <PasswordField label="Nouveau mot de passe" value={next} onChange={setNext} autoFocus />
            <PasswordField label="Retapez-le" value={confirmation} onChange={setConfirmation} />
            <ul className="password-rules">
              <Rule met={longEnough}>{`Au moins ${PASSWORD_MIN_LENGTH} caractères`}</Rule>
              <Rule met={different}>{"Différent de l'actuel"}</Rule>
              <Rule met={same}>Les deux saisies sont identiques</Rule>
            </ul>
            {error && <p className="error">{error}</p>}
          </div>
          <footer className="settings-card-foot">
            <button type="button" className="secondary" onClick={onClose}>
              Annuler
            </button>
            <button
              type="submit"
              className="primary"
              disabled={working || !longEnough || !different || !same}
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
