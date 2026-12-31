"use client";

import Link from "next/link";
import { useState } from "react";

import { DeadlineBadge } from "@/components/DeadlineBadge";
import { usePaged } from "@/components/Pager";
import { FORM_STATUS_CLASSES, FORM_STATUS_LABELS } from "@/components/FormPanel";
import { formatDateTime } from "@/lib/format";
import { useLoader } from "@/lib/useLoader";
import { getAdministrativeForms } from "@/services/responseApi";
import type { FormStatus } from "@/types/response";

/** The forms to fill of every answer begun, tender by tender: each one is filled and validated on the page of its tender. */
export default function AdministrativePage() {
  const forms = useLoader(() => getAdministrativeForms(), "administrative");
  const [status, setStatus] = useState<FormStatus | "">("");
  const list = (forms.data ?? []).filter((form) => !status || form.status === status);
  const tenders = Map.groupBy(list, (form) => form.tenderId);
  const paged = usePaged([...tenders.values()], "Pages des appels d'offres", status, 10);
  const count = (wanted: FormStatus) => (forms.data ?? []).filter((form) => form.status === wanted).length;

  return (
    <div>
      <h1>Administratif</h1>
      <p className="muted">
        Formulaires des DCE (DC1, DC2, acte d&apos;engagement, attestations…) des appels d&apos;offres en réponse. Chacun se remplit dans l&apos;onglet « Administratif » de son appel d&apos;offres, à la main ou par l&apos;IA avec votre validation.
      </p>
      <section className="card">
        {forms.error && <p className="banner error">{forms.error}</p>}
        <div className="inline-form">
          <label>
            État{" "}
            <select value={status} onChange={(event) => setStatus(event.target.value as FormStatus | "")}>
              <option value="">Tous</option>
              {(Object.keys(FORM_STATUS_LABELS) as FormStatus[]).map((code) => (
                <option key={code} value={code}>
                  {FORM_STATUS_LABELS[code]} ({count(code)})
                </option>
              ))}
            </select>
          </label>
        </div>
        {forms.data && list.length === 0 && (
          <p className="muted">
            {status ? "Aucun formulaire dans cet état." : "Aucun formulaire : ils apparaissent quand un dossier de réponse est préparé."}
          </p>
        )}
      </section>
      {paged.rows.map((own) => {
        const { tenderId, tenderTitle, buyer, deadline } = own[0];
        const all = (forms.data ?? []).filter((form) => form.tenderId === tenderId);
        const done = all.filter((form) => form.status === "VALIDATED").length;
        return (
          <section key={tenderId} className="card">
            <h2>
              <Link href={`/tenders/${tenderId}?from=/administrative#administratif`}>{tenderTitle}</Link>
            </h2>
            <p className="badges">
              {buyer && <span className="muted">{buyer}</span>}
              <span className={done === all.length ? "badge verified" : "badge"}>
                {done}/{all.length} validé{done > 1 ? "s" : ""}
              </span>
              {deadline && (
                <>
                  <DeadlineBadge deadline={deadline} />
                  <span className="muted">Limite : {formatDateTime(deadline)}</span>
                </>
              )}
            </p>
            <table>
              <tbody>
                {own.map((form) => (
                  <tr key={form.pieceId} className="row-link">
                    <td>
                      <Link href={`/tenders/${tenderId}?from=/administrative&form=${form.pieceId}#administratif`}>{form.label}</Link>
                    </td>
                    <td className="number">
                      {form.status !== "TODO" && form.status !== "VALIDATED" && (form.missing > 0 || form.toCheck > 0) && (
                        <span className="muted">
                          {form.missing} manquant{form.missing > 1 ? "s" : ""} · {form.toCheck} à vérifier{" "}
                        </span>
                      )}
                      {form.status === "VALIDATED" && form.reviewedBy && <span className="muted">par {form.reviewedBy} </span>}
                      <span className={FORM_STATUS_CLASSES[form.status]}>{FORM_STATUS_LABELS[form.status]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
      {paged.pager}
    </div>
  );
}
