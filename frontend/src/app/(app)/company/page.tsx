"use client";

import Link from "next/link";

import { ValidityBadge } from "@/components/company/RecordTable";
import { usePaged } from "@/components/Pager";
import { EXPIRY_KIND_LABELS } from "@/lib/company";
import { formatDate } from "@/lib/format";
import { useLoader } from "@/lib/useLoader";
import { getOverview } from "@/services/companyApi";

/** What expires or has expired: documents, certifications, habilitations, checks. */
export default function CompanyOverviewPage() {
  const overview = useLoader(() => getOverview(), "company-overview");
  const paged = usePaged(overview.data?.expiries ?? [], "Pages des échéances");

  if (overview.error) {
    return <p className="banner error">{overview.error}</p>;
  }
  if (!overview.data) {
    return <p className="page-message">Chargement…</p>;
  }
  const { expiries, warningDays, documentsWithoutFile } = overview.data;

  return (
    <>
      <section className="card">
        <h2>Échéances</h2>
        <p className="muted">Ce qui a expiré ou expire dans les {warningDays} prochains jours.</p>
        {documentsWithoutFile > 0 && (
          <p className="banner warning">
            {documentsWithoutFile} document(s) sans fichier : <Link href="/company/documents">les compléter</Link>.
          </p>
        )}
        {expiries.length === 0 ? (
          <p>Rien n&apos;arrive à échéance.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Nature</th>
                <th>Élément</th>
                <th>Échéance</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {paged.rows.map((expiry) => (
                <tr key={`${expiry.kind}-${expiry.id}`}>
                  <td>
                    <Link href={EXPIRY_KIND_LABELS[expiry.kind].href}>{EXPIRY_KIND_LABELS[expiry.kind].label}</Link>
                  </td>
                  <td>
                    {expiry.title}
                    {expiry.detail && expiry.kind === "CREDENTIAL" && <span className="muted"> · {expiry.detail}</span>}
                  </td>
                  <td>{formatDate(expiry.endsOn)}</td>
                  <td>
                    <ValidityBadge validity={expiry.validity} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {paged.pager}
      </section>
    </>
  );
}
