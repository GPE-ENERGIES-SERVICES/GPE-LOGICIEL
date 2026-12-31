"use client";

import { useEffect, useState } from "react";

import { reportCrash } from "@/services/incidentApi";

/** The software was updated while the page was open: its former files are gone, nothing is broken. */
function outdated(error: unknown): boolean {
  return error instanceof Error && (error.name === "ChunkLoadError" || /loading (css )?chunk|load chunk/i.test(error.message));
}

/** Shown in place of a page that crashed; the administrators are told, and whether they were is said. */
export function PageError({ error }: { error: unknown }) {
  const update = outdated(error);
  const [told, setTold] = useState(false);

  useEffect(() => {
    if (update) {
      return;
    }
    const detail = error instanceof Error ? `${error.name}: ${error.message}\n${error.stack ?? ""}` : String(error);
    // Not told: the page says so by asking to do it.
    reportCrash(window.location.pathname, detail).then(
      () => setTold(true),
      () => undefined,
    );
  }, [error, update]);

  return (
    <section className="card page-error" role="alert">
      <h1>{update ? "Le logiciel a été mis à jour" : "Cette page n'a pas pu s'afficher"}</h1>
      <p>
        {update
          ? "Rechargez la page pour continuer avec la nouvelle version."
          : `Ce qui était déjà enregistré est conservé. ${
              told ? "Les administrateurs sont prévenus." : "Si ça continue, prévenez un administrateur."
            }`}
      </p>
      <div className="page-error-actions">
        <button type="button" className="primary" onClick={() => window.location.reload()}>
          Recharger la page
        </button>
        {!update && (
          <button
            type="button"
            className="secondary"
            // A full load: what crashed may still be in memory.
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            onClick={() => window.location.assign("/")}
          >
            Tableau de bord
          </button>
        )}
      </div>
    </section>
  );
}
