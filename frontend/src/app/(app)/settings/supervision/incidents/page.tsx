"use client";

import Link from "next/link";
import { useState } from "react";

import { Fold } from "@/components/Fold";
import { PageHead } from "@/components/PageNav";
import { usePaged } from "@/components/Pager";
import { formatDateTime } from "@/lib/format";
import { refreshData, useLoader } from "@/lib/useLoader";
import { getIncidents, INCIDENTS, resolveIncident } from "@/services/incidentApi";

/** What broke in the software, until someone has dealt with it. */
export default function IncidentsPage() {
  const incidents = useLoader(getIncidents, INCIDENTS);
  const paged = usePaged(incidents.data ?? [], "Pages des pannes", undefined, 10);
  const [error, setError] = useState<string | null>(null);
  const failure = error ?? incidents.error;

  const resolve = async (id: number) => {
    setError(null);
    try {
      await resolveIncident(id);
      refreshData(INCIDENTS);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action impossible.");
    }
  };

  return (
    <>
      <PageHead title="Pannes" lead="Ce qui n'a pas marché dans le logiciel. Une panne marquée réglée revient si elle se reproduit." />
      {failure && <p className="banner error">{failure}</p>}
      <section className="card">
        {incidents.data?.length === 0 && <p className="muted">Aucune panne : tout fonctionne.</p>}
        <ul className="plain-list incident-list">
          {paged.rows.map((incident) => (
            <li key={incident.id}>
              <div>
                <strong>{incident.area}</strong>
                {incident.page && (
                  <>
                    {" "}
                    <Link href={incident.page}>{incident.page}</Link>
                  </>
                )}
                <div className="small muted">
                  {formatDateTime(incident.lastAt)}
                  {incident.userName && ` · ${incident.userName}`}
                  {incident.occurrences > 1 && ` · ${incident.occurrences} fois`}
                </div>
                <Fold title="Détail technique">
                  <pre className="incident-detail">{incident.detail}</pre>
                </Fold>
              </div>
              <button type="button" className="secondary" onClick={() => resolve(incident.id)}>
                Réglé
              </button>
            </li>
          ))}
        </ul>
        {paged.pager}
      </section>
    </>
  );
}
