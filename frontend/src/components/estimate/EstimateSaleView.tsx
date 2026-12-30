import Link from "next/link";

import { ESTIMATE_STATUS_LABELS, formatMoney, formatNumber } from "@/lib/estimate";
import type { Estimate } from "@/types/estimate";

/** An estimate for someone who does not see the purchase prices nor the margins: what is sold, to read. */
export function EstimateSaleView({ estimate }: { estimate: Estimate }) {
  return (
    <article className="estimate-page">
      <p>
        <Link href={`/tenders/${estimate.tenderId}#chiffrage`}>← Retour au marché</Link>
      </p>
      <div className="sheet-header">
        <h1>
          Chiffrage v{estimate.version}
          {estimate.lotNumber && ` · lot ${estimate.lotNumber}`}
          {estimate.label && ` · ${estimate.label}`}
        </h1>
        <span className={estimate.status === "VALIDATED" ? "badge verified" : "badge"}>
          {ESTIMATE_STATUS_LABELS[estimate.status]}
        </span>
      </div>
      <p className="muted">Prix de vente seulement : les prix d&apos;achat et les marges sont réservés.</p>
      <section className="card">
        <table>
          <thead>
            <tr>
              <th>N°</th>
              <th>Désignation</th>
              <th>U</th>
              <th className="number">Quantité</th>
              <th className="number">P.U. HT</th>
              <th className="number">Montant HT</th>
            </tr>
          </thead>
          <tbody>
            {estimate.items.map((item) => (
              <tr key={item.id}>
                <td>{item.reference ?? ""}</td>
                <td>{item.designation}</td>
                <td>{item.unit ?? ""}</td>
                <td className="number">{formatNumber(item.quantity)}</td>
                <td className="number nowrap">{item.textPrice ?? formatMoney(item.unitPrice)}</td>
                <td className="number nowrap">{formatMoney(item.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={5}>Total HT</th>
              <td className="number nowrap">
                <strong>{formatMoney(estimate.totalHt)}</strong>
              </td>
            </tr>
          </tfoot>
        </table>
      </section>
    </article>
  );
}
