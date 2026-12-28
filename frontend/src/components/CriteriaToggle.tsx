"use client";

import Link from "next/link";

type Props = {
  params: URLSearchParams;
  onNavigate: (changes: Record<string, string | null>) => void;
  /** What the list shows by default, such as « les consultations ». */
  what: string;
};

/**
 * Above a list pre-filtered by the criteria of the company (Paramètres > Collecte): says so, and lets the user see
 * everything, to narrow again with the filters of the page.
 */
export function CriteriaToggle({ params, onNavigate, what }: Props) {
  const all = params.get("outsideCriteria") === "true";
  return (
    <p className="hint">
      {all ? `Toutes ${what}, y compris hors critères de l'entreprise. ` : `Seules ${what} qui correspondent aux critères de l'entreprise sont affichées (`}
      {!all && (
        <>
          <Link href="/settings/collect">Paramètres &gt; Collecte</Link>).{" "}
        </>
      )}
      <label className="inline">
        <input
          type="checkbox"
          checked={all}
          onChange={(e) => onNavigate({ outsideCriteria: e.target.checked ? "true" : null, page: null })}
        />{" "}
        Voir aussi les hors critères
      </label>
    </p>
  );
}
