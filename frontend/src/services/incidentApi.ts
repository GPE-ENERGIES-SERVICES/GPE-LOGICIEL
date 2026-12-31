import type { Incident } from "@/types/incident";

import { api } from "./http";

/** The loader key of the failures, shared by the menu, the overview and their page. */
export const INCIDENTS = "incidents";

export function getIncidents(): Promise<Incident[]> {
  return api("/api/incidents");
}

export function resolveIncident(id: number): Promise<void> {
  return api(`/api/incidents/${id}/resolve`, { method: "POST" });
}

/** A page crashed: told to the administrators. */
export function reportCrash(page: string, detail: string): Promise<void> {
  return api("/api/incidents", { method: "POST", body: { page: page.slice(0, 300), detail: detail.slice(0, 4000) } });
}
