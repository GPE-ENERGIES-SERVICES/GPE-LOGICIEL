"use client";

import { usePaged } from "@/components/Pager";
import { formatMoney, formatNumber } from "@/lib/estimate";
import { useLoader } from "@/lib/useLoader";
import { getCostReferences } from "@/services/priceLibraryApi";

/** What each family of works usually costs in the quotes of the library, computed again as they are added. */
export function CostReferences() {
  const table = useLoader(() => getCostReferences(), "cost-references");
  const paged = usePaged(table.data?.references ?? [], "Pages des ouvrages");
  if (table.error) {
    return <p className="banner error">{table.error}</p>;
  }
  if (!table.data) {
    return <p className="muted">Chargement…</p>;
  }
  if (table.data.references.length === 0) {
    return <p className="muted">Ajoutez au moins deux devis Esabora dans la bibliothèque de prix.</p>;
  }
  return (
    <>
    <table>
      <thead>
        <tr>
          <th>Ouvrage</th>
          <th>Compté</th>
          <th className="number">Devis</th>
          <th className="number">Achat habituel</th>
          <th className="number">De … à</th>
          <th className="number">Heures</th>
        </tr>
      </thead>
      <tbody>
        {paged.rows.map((row) => (
          <tr key={`${row.family} ${row.basis}`}>
            <td>{row.family}</td>
            <td>{row.basis}</td>
            <td className="number">{row.jobs}</td>
            <td className="number nowrap">{formatMoney(row.cost)}</td>
            <td className="number nowrap">
              {row.cost === null ? "—" : `${formatMoney(row.costLow)} … ${formatMoney(row.costHigh)}`}
            </td>
            <td className="number">{formatNumber(row.hours)}</td>
          </tr>
        ))}
      </tbody>
    </table>
    {paged.pager}
    </>
  );
}
