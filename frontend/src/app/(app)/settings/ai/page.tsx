"use client";

import Link from "next/link";

import { AdminOnly } from "@/components/AdminOnly";
import { PageHead, SettingsCard } from "@/components/PageNav";
import { AnalysisConfigurationPanel } from "@/components/settings/AnalysisJournal";

/** How the AI is set up: provider, limits, budget; what it spends is in Supervision. */
export default function AiSettingsPage() {
  return (
    <AdminOnly>
      <PageHead
        title="Intelligence artificielle"
        lead={
          <>
            La configuration des analyses par IA. Ce qu&apos;elle consomme est suivi dans{" "}
            <Link href="/settings/supervision/ai">Supervision › Consommation IA</Link>.
          </>
        }
      />
      <SettingsCard title="Configuration" lead="Fournisseur, modèle, limites et budget, lus dans la configuration du serveur.">
        <AnalysisConfigurationPanel />
      </SettingsCard>
    </AdminOnly>
  );
}
