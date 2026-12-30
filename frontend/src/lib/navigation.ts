/**
 * Links between the lists and the details of a tender: the details page
 * receives the address of the list it was opened from, with its search,
 * filters, sort and page, to go back to it.
 */

export function tenderHref(id: number, from?: string): string {
  return from ? `/tenders/${id}?from=${encodeURIComponent(from)}` : `/tenders/${id}`;
}

/** Results of a saved search, the newest first. */
export function alertResultsHref(alertId: number): string {
  // All that matches, as counted on the saved search, whatever the criteria of the company.
  return `/tenders?tab=ALL&sort=-published&outsideCriteria=true&alert=${alertId}`;
}

const BACK_LABELS: Record<string, string> = {
  "/tenders": "Retour aux résultats",
  "/follows": "Retour à Mes suivis",
  "/archives": "Retour aux archives",
  "/awards": "Retour aux marchés attribués",
  "/alerts": "Retour à Mes veilles",
  "/administrative": "Retour à l'administratif",
  "/responses": "Retour aux dossiers de réponse",
  "/": "Retour au tableau de bord",
};

/**
 * The page to go back to. Only the sections of the application are accepted,
 * never another site; without one, a past tender goes back to the archives.
 */
export function backLink(from: string | null, past: boolean): { href: string; label: string } {
  const path = from?.split("?")[0] ?? "";
  if (from && path in BACK_LABELS) {
    return { href: from, label: BACK_LABELS[path] };
  }
  return past
    ? { href: "/archives", label: "Retour aux archives" }
    : { href: "/tenders", label: "Retour aux appels d'offres" };
}
