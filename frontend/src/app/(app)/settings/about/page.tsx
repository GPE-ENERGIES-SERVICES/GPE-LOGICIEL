"use client";

import { PageHead, SettingsCard } from "@/components/PageNav";

/** What the software is, and the data it relies on. */
export default function AboutPage() {
  return (
    <>
      <PageHead title="À propos" lead="Le logiciel et les données publiques qu'il utilise." />
      <SettingsCard title="GPE Logiciel">
        <dl className="settings-rows">
          <dt>Usage</dt>
          <dd>Veille des appels d&apos;offres, analyse des DCE, chiffrage et réponse de GPE.</dd>
          <dt>Version</dt>
          <dd>{process.env.NEXT_PUBLIC_APP_VERSION ?? "Développement"}</dd>
        </dl>
      </SettingsCard>
      <SettingsCard title="Données utilisées" lead="Sources publiques et leurs licences.">
        <dl className="settings-rows">
          <dt>Avis de marchés</dt>
          <dd>BOAMP (DILA), TED (Office des publications de l&apos;UE), marches-publics.info, APProch</dd>
          <dt>Carte des départements</dt>
          <dd>Admin Express (IGN), via france-geojson, sous Licence ouverte Etalab</dd>
        </dl>
      </SettingsCard>
    </>
  );
}
