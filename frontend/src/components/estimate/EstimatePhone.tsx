import Link from "next/link";

import { TechnicalChanged } from "@/components/TechnicalGuard";
import { ESTIMATE_STATUS_LABELS, formatMoney } from "@/lib/estimate";
import { workTotals } from "@/lib/estimateWork";
import type { Estimate } from "@/types/estimate";

import { EstimateWork } from "./EstimateWork";

/** An estimate on a phone: what it sells, costs and leaves, then line by line, to read. */
export function EstimatePhone({ estimate }: { estimate: Estimate }) {
  const totals = workTotals(estimate.items);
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
      <TechnicalChanged estimate={estimate} />
      <div className="stats">
        <p className="card stat">
          <span className="stat-head">
            <strong>{formatMoney(estimate.totalHt)}</strong>
          </span>
          <span>Total HT</span>
        </p>
        <p className="card stat">
          <span className="stat-head">
            <strong>{formatMoney(totals.gain)}</strong>
          </span>
          <span>Gain aux coûts connus</span>
        </p>
      </div>
      <p className="hint">Sur téléphone, le chiffrage se consulte. Pour le modifier, ouvrez-le sur un ordinateur.</p>
      <EstimateWork estimate={estimate} />
    </article>
  );
}
