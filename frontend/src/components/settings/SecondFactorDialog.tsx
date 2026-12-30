"use client";

import { useState, type FormEvent } from "react";

import { CodeField } from "@/components/settings/CodeField";
import { PasswordField } from "@/components/settings/PasswordField";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { confirmSecondFactor, startSecondFactor, stopSecondFactor } from "@/services/authApi";

/** Turning the code by mail on or off; on, only once a code has really arrived. */
export function SecondFactorDialog({
  on,
  email,
  onClose,
  onChanged,
}: {
  on: boolean;
  email: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [codeSent, setCodeSent] = useState(false);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setWorking(true);
    setError(null);
    try {
      if (!on && !codeSent) {
        await startSecondFactor(password);
        setCodeSent(true);
        return;
      }
      await (on ? stopSecondFactor(password) : confirmSecondFactor(code));
      onChanged();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue.");
    } finally {
      setWorking(false);
    }
  };

  return (
    <SettingsDialog title={on ? "Désactiver la double vérification" : "Activer la double vérification"} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="settings-dialog-body">
          {codeSent ? (
            <>
              <p className="muted">Un code a été envoyé à {email}. Il est valable 10 minutes.</p>
              <CodeField value={code} onChange={setCode} />
            </>
          ) : (
            <>
              <p className="muted">
                {on
                  ? "Votre mot de passe suffira de nouveau pour vous connecter."
                  : `À chaque connexion, un code sera envoyé à ${email}, à taper après votre mot de passe.`}
              </p>
              <PasswordField label="Mot de passe actuel" value={password} onChange={setPassword} current autoFocus />
            </>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className="settings-card-foot">
          <button type="button" className="secondary" onClick={codeSent ? () => { setCodeSent(false); setCode(""); setError(null); } : onClose}>
            {codeSent ? "Retour" : "Annuler"}
          </button>
          <button
            type="submit"
            className="primary"
            disabled={working || (codeSent ? code.length !== 6 : password === "")}
            aria-busy={working}
          >
            {on ? "Désactiver" : codeSent ? "Activer" : "Recevoir un code"}
          </button>
        </footer>
      </form>
    </SettingsDialog>
  );
}
