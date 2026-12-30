"use client";

import { AdminOnly } from "@/components/AdminOnly";
import { PageHead, SettingsCard } from "@/components/PageNav";
import { UsersPanel } from "@/components/settings/UsersPanel";

/** What each role may do, as the server applies it (SecurityConfiguration). */
const RIGHTS: { what: string; user: boolean | string }[] = [
  { what: "Appels d'offres, analyses des DCE, chiffrages, mémoires et réponses", user: true },
  { what: "Bibliothèque de prix", user: true },
  {
    what: "Prix d'achat et marges : modifier un chiffrage, tarifs fournisseurs, paramètres du chiffrage",
    user: "Au choix, par personne",
  },
  { what: "Informations de l'entreprise et fiches techniques", user: true },
  { what: "Comptes, rôles et plafonds IA", user: false },
  { what: "Sources, critères de filtrage et réglages de l'IA", user: false },
  { what: "Supervision : collectes, coûts de l'IA, doublons", user: false },
];

/** The accounts of the software and what each may do. */
export default function UsersSettingsPage() {
  return (
    <AdminOnly>
      <PageHead title="Utilisateurs et droits" lead="Qui peut entrer dans le logiciel, et pour y faire quoi." />
      <SettingsCard title="Comptes">
        <UsersPanel />
      </SettingsCard>
      <SettingsCard title="Ce que permet chaque rôle">
        <table className="settings-table">
          <thead>
            <tr>
              <th>Accès</th>
              <th>Utilisateur</th>
              <th>Administrateur</th>
            </tr>
          </thead>
          <tbody>
            {RIGHTS.map((right) => (
              <tr key={right.what}>
                <td>{right.what}</td>
                <td>{right.user === true ? "Oui" : right.user || <span className="muted">Non</span>}</td>
                <td>Oui</td>
              </tr>
            ))}
          </tbody>
        </table>
      </SettingsCard>
    </AdminOnly>
  );
}
