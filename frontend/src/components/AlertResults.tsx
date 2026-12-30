import Link from "next/link";

import { useLoader } from "@/lib/useLoader";
import { getAlerts } from "@/services/alertApi";

/** Which saved search the list shows the results of, and how to leave it. */
export function AlertResults({ alertId, onLeave }: { alertId: string; onLeave: () => void }) {
  const alerts = useLoader(() => getAlerts(), alertId);
  const alert = alerts.data?.find((candidate) => String(candidate.id) === alertId);
  return (
    <p className="banner info">
      {alerts.data && !alert ? "Cette veille n'existe plus." : `Résultats de la veille « ${alert?.name ?? "…"} ».`}{" "}
      <Link href="/alerts">Mes veilles</Link>
      {" · "}
      <button type="button" className="link-button" onClick={onLeave}>
        Quitter la veille
      </button>
    </p>
  );
}
