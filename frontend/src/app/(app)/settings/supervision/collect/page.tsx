"use client";

import Link from "next/link";

import { PageHead } from "@/components/PageNav";
import { usePaged } from "@/components/Pager";
import { CollectButton } from "@/components/settings/CollectButton";
import { formatDate, formatDateTime } from "@/lib/format";
import { useLoader } from "@/lib/useLoader";
import { getCollectJournal } from "@/services/settingsApi";
import type { CollectRun } from "@/types/settings";

const HISTORY = 50;

const TRIGGER_LABELS: Record<CollectRun["trigger"], string> = {
  SCHEDULED: "Planifiée",
  MANUAL: "À la main",
  CATCH_UP: "Rattrapage",
};

const STATUS: Record<CollectRun["status"], { label: string; className: string }> = {
  RUNNING: { label: "En cours", className: "badge" },
  SUCCESS: { label: "Réussie", className: "badge verified" },
  FAILED: { label: "Échec", className: "badge urgent" },
};

/** The last collections of every source, the latest first; the error of a failure is in the server logs. */
export default function CollectHistoryPage() {
  const journal = useLoader(() => getCollectJournal(HISTORY), "supervision-collect-history");
  const paged = usePaged(journal.data?.runs ?? [], "Pages des collectes");
  return (
    <>
      <PageHead
        title="Suivi de la collecte"
        lead={
          <>
            Les {HISTORY} dernières collectes. Les sources et les critères se règlent dans{" "}
            <Link href="/settings/collect">Paramètres › Collecte</Link>.
          </>
        }
      >
        <CollectButton />
      </PageHead>
      {journal.error && <p className="banner error">{journal.error}</p>}
      {journal.data && (
        <section className="card">
          {journal.data.runs.length === 0 ? (
            <p className="muted">Aucune collecte n&apos;a encore été effectuée.</p>
          ) : (
            <table className="settings-table">
              <thead>
                <tr>
                  <th>Début</th>
                  <th>Source</th>
                  <th>Déclenchement</th>
                  <th>Période</th>
                  <th className="number">Avis reçus</th>
                  <th className="number">Nouveaux</th>
                  <th>État</th>
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((run) => (
                  <tr key={run.id}>
                    <td>{formatDateTime(run.startedAt)}</td>
                    <td>
                      <strong>{run.source}</strong>
                    </td>
                    <td className="muted">{TRIGGER_LABELS[run.trigger]}</td>
                    <td className="muted">
                      {formatDate(run.sinceDate)}
                      {run.untilDate && run.untilDate !== run.sinceDate ? ` → ${formatDate(run.untilDate)}` : ""}
                    </td>
                    <td className="number">{run.noticesReceived.toLocaleString("fr-FR")}</td>
                    <td className="number">{run.noticesNew.toLocaleString("fr-FR")}</td>
                    <td>
                      <span className={STATUS[run.status].className}>{STATUS[run.status].label}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {paged.pager}
        </section>
      )}
    </>
  );
}
