"use client";

import { AdminOnly } from "@/components/AdminOnly";
import { PageHead, SettingsCard } from "@/components/PageNav";
import { UsersPanel } from "@/components/settings/UsersPanel";

/** The accounts of the software and what each may do. */
export default function UsersSettingsPage() {
  return (
    <AdminOnly>
      <PageHead title="Utilisateurs et droits" lead="Les comptes qui accèdent au logiciel et leur rôle." />
      <SettingsCard
        title="Comptes"
        lead="Un administrateur règle le logiciel, l'entreprise et les tarifs ; un utilisateur consulte, répond et chiffre. Un compte désactivé ne peut plus se connecter."
      >
        <UsersPanel />
      </SettingsCard>
    </AdminOnly>
  );
}
