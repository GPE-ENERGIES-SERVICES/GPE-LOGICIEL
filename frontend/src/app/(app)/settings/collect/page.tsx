"use client";

import { AdminOnly } from "@/components/AdminOnly";
import { PageHead, SettingsCard } from "@/components/PageNav";
import { CriteriaForm } from "@/components/settings/CriteriaForm";
import { SourcesPanel } from "@/components/settings/SourcesPanel";

/** Where the notices come from, and which ones the company keeps. */
export default function CollectSettingsPage() {
  return (
    <AdminOnly>
      <PageHead title="Collecte" lead="D'où viennent les avis, et lesquels l'entreprise garde." />
      <SettingsCard title="Sources" lead="Lues automatiquement en semaine ; une collecte manquée est rattrapée toute seule.">
        <SourcesPanel />
      </SettingsCard>
      <SettingsCard
        title="Critères de filtrage"
        lead="Un avis qui ne les remplit pas va dans « Hors critères » au lieu de la liste."
      >
        <CriteriaForm />
      </SettingsCard>
    </AdminOnly>
  );
}
