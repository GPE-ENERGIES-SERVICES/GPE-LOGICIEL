"use client";

import { formatDateTime } from "@/lib/format";
import { useLoader } from "@/lib/useLoader";
import { getCollectJournal } from "@/services/settingsApi";

/**
 * The last successful collection, shown above the list. A failed one is
 * caught up on its own and only appears in the history of the supervision.
 */
export function CollectStatus() {
  const { data } = useLoader(() => getCollectJournal(50), "last-run");
  if (!data) {
    return null;
  }
  const last = data.runs.find((run) => run.status === "SUCCESS");
  if (data.running) {
    return <p className="banner info">Collecte en cours…</p>;
  }
  if (data.runs.length === 0) {
    return <p className="banner warning">Aucune collecte n&apos;a encore été effectuée.</p>;
  }
  if (!last) {
    return null;
  }
  const received = `${last.noticesReceived.toLocaleString("fr-FR")} avis reçus`;
  const newNotices =
    last.noticesNew === 0
      ? "aucun nouveau"
      : `dont ${last.noticesNew.toLocaleString("fr-FR")} ${last.noticesNew > 1 ? "nouveaux" : "nouveau"}`;
  return (
    <p className="banner muted">
      Dernière collecte {last.source} le {formatDateTime(last.finishedAt ?? last.startedAt)} : {received},{" "}
      {newNotices}.
    </p>
  );
}
