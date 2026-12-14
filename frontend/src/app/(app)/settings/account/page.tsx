"use client";

import { useState, type FormEvent } from "react";

import { useAuth } from "@/components/AuthProvider";
import { PageHead, SettingsCard } from "@/components/PageNav";
import { ROLE_LABELS } from "@/components/settings/UsersPanel";
import { changePassword } from "@/services/authApi";

const MIN_LENGTH = 12;

/** The account of the signed-in user: who he is, and his password. */
export default function AccountPage() {
  const { user } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const current = String(data.get("current") ?? "");
    const next = String(data.get("next") ?? "");
    setSaved(false);
    if (next.length < MIN_LENGTH) {
      setError(`Le nouveau mot de passe doit contenir au moins ${MIN_LENGTH} caractères.`);
      return;
    }
    if (next !== data.get("confirmation")) {
      setError("La confirmation ne correspond pas au nouveau mot de passe.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await changePassword(current, next);
      form.reset();
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Changement impossible.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHead title="Mon compte" lead="Vos informations de connexion et votre mot de passe." />

      <SettingsCard title="Profil" lead="Le nom et le rôle sont modifiés par un administrateur, dans Utilisateurs et droits.">
        <dl className="settings-rows">
          <dt>Nom</dt>
          <dd>{user.displayName}</dd>
          <dt>E-mail</dt>
          <dd>
            {user.email}
            <span className="hint">Sert d&apos;identifiant de connexion</span>
          </dd>
          <dt>Rôle</dt>
          <dd>{ROLE_LABELS[user.role]}</dd>
        </dl>
      </SettingsCard>

      <form onSubmit={submit}>
        <SettingsCard
          title="Mot de passe"
          lead={`Au moins ${MIN_LENGTH} caractères. Le mot de passe actuel est demandé pour confirmer que c'est bien vous.`}
          footer={
            <>
              {saved && <span className="settings-saved">Mot de passe changé</span>}
              {error && <span className="error">{error}</span>}
              <button type="submit" className="primary" disabled={saving}>
                {saving ? "Changement…" : "Changer le mot de passe"}
              </button>
            </>
          }
        >
          <div className="settings-fields">
            <label>
              Mot de passe actuel
              <input type="password" name="current" autoComplete="current-password" required />
            </label>
            <label>
              Nouveau mot de passe
              <input type="password" name="next" autoComplete="new-password" minLength={MIN_LENGTH} required />
            </label>
            <label>
              Confirmation
              <input type="password" name="confirmation" autoComplete="new-password" required />
            </label>
          </div>
        </SettingsCard>
      </form>
    </>
  );
}
