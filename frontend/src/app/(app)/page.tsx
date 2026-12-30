"use client";

import Link from "next/link";

import { useAuth } from "@/components/AuthProvider";
import { DeadlineBadge } from "@/components/DeadlineBadge";
import { Icon } from "@/components/Icon";
import { alertResultsHref, tenderHref } from "@/lib/navigation";
import { useLoader } from "@/lib/useLoader";
import { getAlerts, markAlertViewed } from "@/services/alertApi";
import { getOverview } from "@/services/companyApi";
import { getRecentEstimates } from "@/services/estimateApi";
import { available } from "@/services/http";
import { getMemoirs } from "@/services/memoirApi";
import { getResponses } from "@/services/responseApi";
import { getTenderCounts, getTenders } from "@/services/tenderApi";
import type { ListedEstimate } from "@/types/estimate";
import type { Memoir } from "@/types/memoir";
import type { ResponseSummary } from "@/types/response";
import type { TenderSummary } from "@/types/tender";

/** The open consultations the team chose (to study or answered), the nearest deadline first. */
const DEADLINES_QUERY = "tab=TO_PROCESS";
const LIST_SIZE = 5;

type Badge = { label: string; className: string; href: string };

/** Where a tender the team chose stands; each badge opens what it speaks of. */
function progress(
  tender: TenderSummary,
  estimates: ListedEstimate[],
  memoirs: Memoir[],
  responses: ResponseSummary[],
): Badge[] {
  const page = tenderHref(tender.id, "/");
  const answering = tender.followUpStatus === "RESPONDING";
  const estimate = estimates.find((listed) => listed.tenderId === tender.id && listed.estimate.status !== "SUPERSEDED")?.estimate;
  const memoir = memoirs.find((item) => item.tenderId === tender.id);
  const response = responses.find((item) => item.tenderId === tender.id);
  const badges: (Badge | false)[] = [
    !answering && { label: "Réponse à décider", className: "badge urgent", href: `${page}#fiche` },
    estimate
      ? {
          label:
            estimate.status === "VALIDATED"
              ? "Chiffrage validé"
              : estimate.incompleteItems > 0
                ? `Chiffrage : ${estimate.incompleteItems} postes sans prix`
                : "Chiffrage en brouillon",
          className: estimate.status === "VALIDATED" ? "badge verified" : "badge info",
          href: `/estimates/${estimate.id}`,
        }
      : answering && { label: "Chiffrage à faire", className: "badge urgent", href: `${page}#chiffrage` },
    memoir
      ? {
          label: memoir.status === "DONE" ? "Mémoire terminé" : "Mémoire en cours",
          className: memoir.status === "DONE" ? "badge verified" : "badge info",
          href: `/memoirs/${memoir.id}`,
        }
      : answering && { label: "Mémoire à faire", className: "badge urgent", href: `${page}#memoire` },
    answering &&
      (response && response.total > 0
        ? {
            label: `Pièces ${response.ready}/${response.total}`,
            className: response.ready === response.total ? "badge verified" : "badge info",
            href: `${page}#reponse`,
          }
        : { label: "Pièces à préparer", className: "badge urgent", href: `${page}#reponse` }),
  ];
  return badges.filter((badge) => badge !== false);
}

/** What there is to do today: the tenders the team chose and where they stand, what is new in the saved searches. */
export default function DashboardPage() {
  const { user } = useAuth();
  const company = useLoader(() => getOverview(), "company-overview");
  const counts = useLoader(() => getTenderCounts(), "counts");
  const deadlines = useLoader(() => getTenders(`${DEADLINES_QUERY}&size=${LIST_SIZE}`), "deadlines");
  const alerts = useLoader(() => (available("alerts") ? getAlerts() : Promise.resolve([])), "alerts");
  const watched = (alerts.data ?? []).filter((alert) => alert.active);
  const estimates = useLoader(() => getRecentEstimates(), "estimates");
  const memoirs = useLoader(() => getMemoirs(), "memoirs");
  const responses = useLoader(() => getResponses(), "responses");
  const error = [counts, deadlines, alerts, estimates, memoirs, responses, company].find((loader) => loader.error)?.error;

  // The icons are those of the menu, for the same things.
  const figures = [
    { value: deadlines.data?.totalElements, label: "AO à traiter", href: `/tenders?${DEADLINES_QUERY}`, icon: "tenders" as const },
    { value: counts.data?.FOLLOWED, label: "AO suivis", href: "/follows", icon: "star" as const },
    {
      value: estimates.data?.filter((listed) => listed.estimate.status === "DRAFT").length,
      label: "chiffrages en brouillon",
      href: "/estimates",
      icon: "calculator" as const,
    },
    {
      value: memoirs.data?.filter((memoir) => memoir.status !== "DONE").length,
      label: "mémoires en cours",
      href: "/memoirs",
      icon: "file" as const,
    },
    { value: company.data?.expiries.length, label: "documents à renouveler", href: "/company", icon: "building" as const },
  ];

  return (
    <>
      <h1>Bonjour {user.displayName.split(" ")[0]}</h1>
      {error && <p className="banner error">{error}</p>}

      <div className="stats">
        {figures.map((figure) => (
          <Link key={figure.href} href={figure.href} className="card stat">
            <span className="stat-head">
              <Icon name={figure.icon} size={18} />
              <strong>{figure.value ?? "–"}</strong>
            </span>
            <span>{figure.label}</span>
          </Link>
        ))}
      </div>

      <div className="dashboard-main dashboard-grid">
        <section className="card">
          <h2 className="card-title">
            <Icon name="tenders" /> AO à traiter
          </h2>
          {deadlines.data?.content.length === 0 && (
            <p className="muted">Aucun appel d&apos;offres choisi : passez-en un « À analyser » pour le voir ici.</p>
          )}
          {deadlines.data && deadlines.data.content.length > 0 && (
            <table>
              <tbody>
                {deadlines.data.content.map((tender) => (
                  <tr key={tender.id}>
                    <td>
                      <Link href={tenderHref(tender.id, "/")}>{tender.title}</Link>
                      <div className="badges">
                        {progress(tender, estimates.data ?? [], memoirs.data ?? [], responses.data ?? []).map((badge) => (
                          <Link key={badge.label} href={badge.href} className={badge.className}>
                            {badge.label}
                          </Link>
                        ))}
                      </div>
                    </td>
                    <td className="nowrap">
                      {tender.deadline ? <DeadlineBadge deadline={tender.deadline} /> : <span className="small muted">Sans date limite</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {(deadlines.data?.totalElements ?? 0) > LIST_SIZE && (
            <p>
              <Link href={`/tenders?${DEADLINES_QUERY}`}>Tout voir →</Link>
            </p>
          )}
        </section>

        <section className="card">
          <h2 className="card-title">
            <Icon name="alerts" /> Nouveautés de mes veilles
          </h2>
          {alerts.data && watched.length === 0 && (
            <p className="muted">
              Aucune veille active. <Link href="/alerts">Créer une veille</Link>
            </p>
          )}
          {watched.length > 0 && (
            <table>
              <tbody>
                {watched.map((alert) => (
                  <tr key={alert.id}>
                    <td>
                      {/* Seen once opened, as from « Mes veilles »; the results show even if that fails. */}
                      <Link href={alertResultsHref(alert.id)} onClick={() => markAlertViewed(alert.id).catch(() => undefined)}>
                        {alert.name}
                      </Link>
                    </td>
                    <td className="nowrap">
                      {alert.newCount > 0 ? (
                        <span className="badge info">
                          {alert.newCount} nouveau{alert.newCount > 1 ? "x" : ""}
                        </span>
                      ) : (
                        <span className="muted">Rien de nouveau</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </>
  );
}
