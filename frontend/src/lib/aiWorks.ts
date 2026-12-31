import { isRunShown } from "./aiRuns.ts";
import { serviceLabel } from "./aiServices.ts";
import type { AiWork } from "@/types/aiWork";

const SEEN_KEY = "gpe-ai-works-seen";
/** Those kept in memory: far more than a day of work. */
const SEEN_MAX = 200;

/** The ends already told or closed, kept in this browser. */
export function readSeen(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(kept) ? kept.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function rememberSeen(ids: string[]): string[] {
  const all = [...new Set([...readSeen(), ...ids])].slice(-SEEN_MAX);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(all));
  } catch {
    // not kept: told again at the next page
  }
  return all;
}

/** A whole memoir is written part by part: its parts are its steps. */
export function workLabel(work: AiWork): string {
  if (work.kind === "DCE_READING") {
    return "Lecture du DCE";
  }
  return work.kind === "MEMOIR_SECTION" && work.total ? "Rédaction du mémoire" : serviceLabel(work.kind);
}

/** The tab of a tender where the result of a call shows. */
const TABS: Record<string, string> = {
  ESTIMATE_TECHNICAL: "#cctp",
  RESPONSE_FORM: "#administratif",
  RESPONSE_PIECE: "#reponse",
};

export function workLink(work: AiWork): string {
  return work.page.startsWith("/tenders/") && !work.page.includes("#") ? work.page + (TABS[work.kind] ?? "") : work.page;
}

/** The tabs that show the analysis of the DCE, besides its own. */
const SUMMARY_TABS = ["#fiche", "#rc-ccap", "#cctp"];

/**
 * Whether the page open shows this work itself. A call a page waited for is
 * shown by that page only until it is left; the works of the server are shown
 * by their page while they run, then by the tab of their result.
 */
export function isOnItsPage(work: AiWork, open: { pathname: string; hash: string }): boolean {
  if (work.id.startsWith("call-")) {
    return isRunShown(work.kind, work.page);
  }
  const [path, tab] = work.page.split("#");
  if (path !== open.pathname) {
    return false;
  }
  return (
    !tab ||
    work.state === "RUNNING" ||
    work.state === "WAITING" ||
    open.hash === `#${tab}` ||
    // The first tab of a tender, open without being named.
    (tab === "dce" && open.hash === "") ||
    (work.kind === "DCE_SUMMARY" && SUMMARY_TABS.includes(open.hash))
  );
}
