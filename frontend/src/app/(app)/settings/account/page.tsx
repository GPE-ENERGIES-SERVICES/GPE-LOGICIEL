"use client";

import Link from "next/link";
import { useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import { PageHead, SettingsCard } from "@/components/PageNav";
import { ConfirmDialog } from "@/components/settings/ConfirmDialog";
import { PasswordDialog } from "@/components/settings/PasswordDialog";
import { ROLE_LABELS } from "@/components/settings/UsersPanel";
import { formatDateTime } from "@/lib/format";
import { useLoader } from "@/lib/useLoader";
import { endOtherSessions, getAccount } from "@/services/authApi";

/** The account of the signed-in user: who he is, and what protects it; nothing opens before it is asked. */
export default function AccountPage() {
  const { user, logout } = useAuth();
  const account = useLoader(() => getAccount(), "account");
  const [open, setOpen] = useState<"password" | "sessions" | null>(null);
  const [ended, setEnded] = useState(false);
  const data = account.data;

  return (
    <>
      <PageHead title="Mon compte" lead="Qui vous êtes dans le logiciel, et ce qui protège votre accès." />
      {account.error && <p className="banner error">{account.error}</p>}

      <SettingsCard
        title="Profil"
        lead={
          user.role === "ADMIN" ? (
            <>
              Votre nom se change dans <Link href="/settings/users">Utilisateurs et droits</Link>.
            </>
          ) : (
            "Votre nom et votre rôle sont tenus par un administrateur."
          )
        }
      >
        <dl className="settings-rows">
          <dt>Nom</dt>
          <dd>{data?.displayName ?? user.displayName}</dd>
          <dt>E-mail</dt>
          <dd>
            {user.email}
            <span className="hint">Sert d&apos;identifiant de connexion</span>
          </dd>
          <dt>Rôle</dt>
          <dd>{ROLE_LABELS[user.role]}</dd>
          <dt>Compte créé</dt>
          <dd>{data ? formatDateTime(data.createdAt) : "–"}</dd>
        </dl>
      </SettingsCard>

      <SettingsCard title="Sécurité">
        <ul className="setting-lines">
          <li>
            <div>
              <strong>Mot de passe</strong>
              <span className="muted">
                {!data
                  ? "–"
                  : data.passwordChangedAt
                    ? `Changé par vous le ${formatDateTime(data.passwordChangedAt)}`
                    : "Aucun changement de votre part enregistré"}
              </span>
            </div>
            <button type="button" onClick={() => setOpen("password")}>
              Changer
            </button>
          </li>
          <li>
            <div>
              <strong>Autres ordinateurs</strong>
              <span className="muted">
                {ended
                  ? "Déconnectés : seul cet ordinateur reste ouvert sur votre compte"
                  : "Si vous avez laissé votre compte ouvert ailleurs"}
              </span>
            </div>
            <button type="button" onClick={() => setOpen("sessions")}>
              Déconnecter
            </button>
          </li>
          <li>
            <div>
              <strong>Cet ordinateur</strong>
              <span className="muted">
                {data?.lastLoginAt ? `Dernière connexion le ${formatDateTime(data.lastLoginAt)}` : "Connecté"}
              </span>
            </div>
            <button type="button" onClick={logout}>
              Se déconnecter
            </button>
          </li>
        </ul>
      </SettingsCard>

      {open === "password" && <PasswordDialog onClose={() => setOpen(null)} onChanged={account.reload} />}
      {open === "sessions" && (
        <ConfirmDialog
          title="Déconnecter les autres ordinateurs"
          action="Déconnecter les autres"
          onConfirm={async () => {
            await endOtherSessions();
            setEnded(true);
          }}
          onClose={() => setOpen(null)}
        >
          <p>
            Votre compte sera fermé partout sauf ici. Ce qui n&apos;est pas enregistré sur les autres ordinateurs sera
            perdu.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
