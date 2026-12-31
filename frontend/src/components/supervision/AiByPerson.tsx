"use client";

import Link from "next/link";

import { usePaged } from "@/components/Pager";
import { formatCost } from "@/lib/aiServices";
import { useLoader } from "@/lib/useLoader";
import { getAiUsageByPerson } from "@/services/aiUsageApi";

/** What each account spent on the AI this month, against the ceiling an administrator gives it. */
export function AiByPerson() {
  const { data, error } = useLoader(() => getAiUsageByPerson(), "ai-people");
  const paged = usePaged(data ?? [], "Pages des personnes");
  return (
    <>
      {error && <p className="banner error">{error}</p>}
      {data && (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Personne</th>
                <th>Dépensé ce mois</th>
                <th className="number">Plafond par mois</th>
                <th className="number">Appels ce mois</th>
                <th className="number">Depuis le début</th>
              </tr>
            </thead>
            <tbody>
              {paged.rows.map((person) => {
                const spent = person.monthCost ?? 0;
                const ratio = person.budget === null ? null : person.budget === 0 ? 1 : Math.min(1, spent / person.budget);
                const tone = ratio === null ? "" : ratio >= 0.9 ? "tone-danger" : ratio >= 0.6 ? "tone-warning" : "tone-success";
                return (
                  <tr key={person.id} className={person.id !== null && !person.enabled ? "row-muted" : ""}>
                    <td>
                      {person.name ?? "Sans compte"}
                      {person.id === null && <div className="small muted">DCE récupérés automatiquement</div>}
                      {person.id !== null && !person.enabled && <div className="small muted">Compte désactivé</div>}
                    </td>
                    <td>
                      <span className={`share ${tone}`}>
                        <strong className="nowrap">{formatCost(spent)}</strong>
                        {ratio !== null && (
                          <>
                            <span className="gauge small" aria-hidden="true">
                              <span style={{ width: `${Math.max(2, ratio * 100)}%` }} />
                            </span>
                            <span className="nowrap">{ratio >= 1 ? "Plafond atteint" : `${Math.round(ratio * 100)} %`}</span>
                          </>
                        )}
                      </span>
                    </td>
                    <td className="number">{person.id === null ? "—" : person.budget === null ? "Sans plafond" : formatCost(person.budget)}</td>
                    <td className="number">{person.monthCalls}</td>
                    <td className="number">{formatCost(person.cost)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {paged.pager}
      <p className="hint">
        Une fois le plafond atteint, la personne garde tout le logiciel sauf l&apos;IA, jusqu&apos;au 1er du mois suivant.
        L&apos;analyse qui part seule après un dépôt compte pour qui a déposé le DCE.
        Les plafonds se règlent dans <Link href="/settings/users">Utilisateurs et droits</Link>.
      </p>
    </>
  );
}
