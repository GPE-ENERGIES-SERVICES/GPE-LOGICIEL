"use client";

import { useState } from "react";

import { ConfirmDialog } from "@/components/settings/ConfirmDialog";
import { formatDateTime } from "@/lib/format";
import { refreshData, useLoader } from "@/lib/useLoader";
import { getCollectSources, switchCollectSource } from "@/services/settingsApi";
import type { CollectSource, SourceAccess } from "@/types/settings";

const ACCESS_LABELS: Record<SourceAccess, string> = {
  AUTOMATED: "Accès libre",
  AUTHENTICATED: "Accès avec compte",
  MANUAL: "Saisie à la main",
  NOT_AUTOMATABLE: "Non automatisable",
};

/** The sources of the notices, switched off and on one by one. */
export function SourcesPanel() {
  const sources = useLoader(getCollectSources, "settings-sources");
  const [changing, setChanging] = useState<CollectSource | null>(null);
  return (
    <>
      {sources.error && <p className="error">{sources.error}</p>}
      {sources.data && (
        <table className="settings-table">
          <thead>
            <tr>
              <th>Source</th>
              <th>État</th>
              <th>Dernière collecte réussie</th>
              <th>Prochaine collecte</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {sources.data.map((source) => (
              <tr key={source.source}>
                <td>
                  <strong>{source.source}</strong>
                  <div className="small muted">{ACCESS_LABELS[source.access]}</div>
                </td>
                <td>
                  <span className={source.active ? "badge verified" : "badge"}>
                    {source.active ? "Active" : "Coupée"}
                  </span>
                </td>
                <td>
                  {source.lastSuccess
                    ? formatDateTime(source.lastSuccess.finishedAt ?? source.lastSuccess.startedAt)
                    : "–"}
                </td>
                <td>{source.nextRun ? formatDateTime(source.nextRun) : "–"}</td>
                <td className="row-actions">
                  {source.switchable && (
                    <button type="button" className="secondary" onClick={() => setChanging(source)}>
                      {source.active ? "Couper" : "Activer"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {changing && (
        <ConfirmDialog
          title={changing.active ? `Couper ${changing.source}` : `Activer ${changing.source}`}
          action={changing.active ? "Couper la source" : "Activer la source"}
          danger={changing.active}
          onConfirm={async () => {
            await switchCollectSource(changing.source, !changing.active);
            refreshData("settings-sources", "last-run");
          }}
          onClose={() => setChanging(null)}
        >
          <p>
            {changing.active
              ? `Les nouveaux avis de ${changing.source} n'arriveront plus dans le logiciel. Ceux déjà récupérés restent.`
              : `La collecte de ${changing.source} reprendra là où elle s'était arrêtée.`}
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
