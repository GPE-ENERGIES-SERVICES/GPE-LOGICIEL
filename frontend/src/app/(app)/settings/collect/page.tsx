"use client";

import { AdminOnly } from "@/components/AdminOnly";
import { PageHead, SettingsCard } from "@/components/PageNav";
import { CriteriaForm } from "@/components/settings/CriteriaForm";
import { formatDateTime } from "@/lib/format";
import { useLoader } from "@/lib/useLoader";
import { getCollectSources } from "@/services/settingsApi";
import type { SourceAccess } from "@/types/settings";

const ACCESS_LABELS: Record<SourceAccess, string> = {
  AUTOMATED: "Accès libre",
  AUTHENTICATED: "Accès avec compte",
  MANUAL: "Saisie à la main",
  NOT_AUTOMATABLE: "Non automatisable",
};

/** Where the notices come from, and which ones the company keeps. */
export default function CollectSettingsPage() {
  const sources = useLoader(getCollectSources, "settings-sources");
  return (
    <AdminOnly>
      <PageHead title="Collecte" lead="Les sources des avis et les critères qui trient les appels d'offres de l'entreprise." />

      <SettingsCard
        title="Sources"
        lead="Collectées automatiquement en semaine, avec un rattrapage automatique après un échec. Activer ou couper une source se fait aujourd'hui dans la configuration du serveur."
      >
        {sources.error && <p className="error">{sources.error}</p>}
        {sources.data && (
          <table className="settings-table">
            <thead>
              <tr>
                <th>Source</th>
                <th>État</th>
                <th>Accès</th>
                <th>Dernière collecte réussie</th>
                <th>Prochaine collecte</th>
              </tr>
            </thead>
            <tbody>
              {sources.data.map((source) => (
                <tr key={source.source}>
                  <td>
                    <strong>{source.source}</strong>
                  </td>
                  <td>
                    <span className={source.active ? (source.overdue ? "badge urgent" : "badge verified") : "badge"}>
                      {source.active ? (source.overdue ? "En retard" : "Active") : "Coupée"}
                    </span>
                  </td>
                  <td className="muted">{ACCESS_LABELS[source.access]}</td>
                  <td>{source.lastSuccess ? formatDateTime(source.lastSuccess.finishedAt ?? source.lastSuccess.startedAt) : "–"}</td>
                  <td>{source.nextRun ? formatDateTime(source.nextRun) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SettingsCard>

      <SettingsCard
        title="Critères de filtrage"
        lead="Un avis qui ne les remplit pas va dans « Hors critères » au lieu de la liste. Toute la base est triée à nouveau à l'enregistrement."
      >
        <CriteriaForm />
      </SettingsCard>
    </AdminOnly>
  );
}
