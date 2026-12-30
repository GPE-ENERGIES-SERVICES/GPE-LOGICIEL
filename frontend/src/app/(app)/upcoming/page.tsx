"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { AlertResults } from "@/components/AlertResults";
import { ListToolbar } from "@/components/ListToolbar";
import { Pagination } from "@/components/Pagination";
import { SearchForm } from "@/components/SearchForm";
import { TenderItem } from "@/components/TenderCard";
import { TenderFilters, type FilterKey } from "@/components/TenderFilters";
import { CriteriaToggle } from "@/components/CriteriaToggle";
import { formatDate } from "@/lib/format";
import { tenderHref } from "@/lib/navigation";
import { useLoader } from "@/lib/useLoader";
import { useUrlParams } from "@/lib/useUrlParams";
import { getCollectSources } from "@/services/settingsApi";
import { getTenders } from "@/services/tenderApi";

/** A project gives no deadline nor amount, only a range written in its description. */
const UPCOMING_FILTERS: FilterKey[] = ["activity", "marketType", "department", "city", "buyer", "publishedWithinDays"];

const SORT_OPTIONS = [
  { value: "", label: "Publication prévue la plus proche" },
  { value: "-forecast", label: "Publication prévue la plus lointaine" },
  { value: "-published", label: "Ajoutés récemment" },
];

/** Purchase projects announced on APProch before any call for tenders. */
function UpcomingList() {
  const [searchParams, navigate] = useUrlParams();
  const pathname = usePathname();
  const text = searchParams.get("q") ?? "";
  const alertId = searchParams.get("alert");
  const filtered = Boolean(text || alertId) || UPCOMING_FILTERS.some((key) => searchParams.get(key));
  const page = Number(searchParams.get("page") ?? "0");
  const query = searchParams.toString();
  const from = query ? `${pathname}?${query}` : pathname;

  const params = new URLSearchParams(searchParams);
  params.set("tab", "UPCOMING");
  if (!params.get("sort")) {
    params.set("sort", "forecast");
  }
  const list = useLoader(() => getTenders(params), params.toString());
  const sources = useLoader(() => getCollectSources(), "");
  const approch = sources.data?.find((source) => source.source === "APPROCH");
  const updatedAt = approch?.lastSuccess?.finishedAt ?? null;
  const total = list.data?.totalElements ?? 0;

  return (
    <>
      <h1>Appels d&apos;offres à venir</h1>
      <p className="muted">
        Projets d&apos;achat annoncés par les acheteurs publics avant de lancer leur appel d&apos;offres. Ce ne sont pas
        des avis de marché : dates et montants sont prévisionnels et peuvent changer.
      </p>
      {/* Licence Ouverte 2.0: the producer and the date of the last update must be shown. */}
      <p className="hint">
        Source : APProch, Direction des Achats de l&apos;État (
        <a href="https://data.economie.gouv.fr/explore/dataset/projets-dachats-publics/" target="_blank" rel="noopener noreferrer">
          data.economie.gouv.fr
        </a>
        ), sous{" "}
        <a href="https://www.etalab.gouv.fr/licence-ouverte-open-licence/" target="_blank" rel="noopener noreferrer">
          Licence Ouverte 2.0
        </a>
        {updatedAt ? ` · mis à jour le ${formatDate(updatedAt)}` : approch && !approch.active ? " · collecte désactivée" : ""}.
      </p>

      <SearchForm
        value={text}
        placeholder="Rechercher un projet : objet, acheteur, ville, type de travaux, CPV…"
        onSearch={(value) => navigate({ q: value, page: null })}
      />
      {alertId && <AlertResults alertId={alertId} onLeave={() => navigate({ alert: null, page: null })} />}
      <TenderFilters params={searchParams} onApply={navigate} fields={UPCOMING_FILTERS} />
      <CriteriaToggle params={searchParams} onNavigate={navigate} what="les projets d'achat" />

      {list.error && <p className="banner error">{list.error}</p>}
      {list.loading && !list.data && <p className="page-message">Chargement…</p>}

      {list.data && (
        <>
          <ListToolbar
            summary={
              <>
                {total} projet{total > 1 ? "s" : ""} d&apos;achat
                {text && <> pour « {text} »</>}
                {list.loading && " · chargement…"}
              </>
            }
            sortOptions={SORT_OPTIONS}
            params={searchParams}
            onNavigate={navigate}
          />
          {list.data.content.length === 0 ? (
            <p className="page-message">
              {filtered
                ? "Aucun projet d'achat ne correspond à la recherche et aux filtres."
                : "Aucun projet d'achat pour l'instant."}
            </p>
          ) : (
            <div className="tender-list">
              {list.data.content.map((tender) => (
                <TenderItem key={tender.id} tender={tender} href={tenderHref(tender.id, from)} />
              ))}
            </div>
          )}
          <Pagination page={page} totalPages={list.data.totalPages} onNavigate={navigate} />
        </>
      )}
    </>
  );
}

export default function UpcomingPage() {
  return (
    <Suspense>
      <UpcomingList />
    </Suspense>
  );
}
