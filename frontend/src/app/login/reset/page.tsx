"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { NewPasswordFields, newPasswordValid } from "@/components/settings/NewPasswordFields";
import { resetPassword } from "@/services/authApi";

/** Opened from the link of the mail; its token stays after the #, never sent with the address. */
export default function ResetPasswordPage() {
  const [next, setNext] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setWorking(true);
    setError(null);
    try {
      const token = window.location.hash.slice(1);
      if (!token) {
        throw new Error("Ce lien est incomplet : ouvrez-le de nouveau depuis le mail.");
      }
      await resetPassword(token, next);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue.");
    } finally {
      setWorking(false);
    }
  };

  if (done) {
    return (
      <div className="login-card" role="status">
        <div className="login-brand">
          <h1>Mot de passe changé</h1>
          <p className="muted">Votre compte a été déconnecté partout. Connectez-vous avec le nouveau.</p>
        </div>
        <Link href="/login" className="button primary">
          Se connecter
        </Link>
      </div>
    );
  }

  return (
    <form className="login-card" onSubmit={submit}>
      <div className="login-brand">
        <h1>Nouveau mot de passe</h1>
        <p className="muted">Il remplace l&apos;ancien tout de suite.</p>
      </div>
      <NewPasswordFields value={next} onChange={setNext} confirmation={confirmation} onConfirmation={setConfirmation} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="primary" disabled={working || !newPasswordValid(next, confirmation)}>
        {working ? "Enregistrement…" : "Enregistrer"}
      </button>
      <Link href="/login">Retour à la connexion</Link>
    </form>
  );
}
