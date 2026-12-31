import type { NoticeDetails } from "@/types/notice";
import type { Page } from "@/types/common";
import type { FollowUpStatus, TenderDetail, TenderSummary, TenderTab } from "@/types/tender";

import { api } from "./http";

/**
 * Search parameters of the tender list (tab, text, filters, sort, page), as
 * kept in the page URL. See docs/contrat-api-interface.md.
 */
type SearchParams = URLSearchParams | string;

export function getTenders(params: SearchParams): Promise<Page<TenderSummary>> {
  return api(`/api/tenders?${params}`);
}

/** Number of tenders of each tab matching the same search and filters. */
export function getTenderCounts(params: SearchParams = ""): Promise<Record<TenderTab, number>> {
  return api(`/api/tenders/counts?${params}`);
}

/** Number of tenders of each status in a tab, with the same search and filters except the status. */
export function getStatusCounts(params: SearchParams): Promise<Record<FollowUpStatus, number>> {
  return api(`/api/tenders/status-counts?${params}`);
}

/** The source of the tenders added by a user. */
export const MANUAL_SOURCE = "MANUAL";

/** Adds a tender found in no source followed. */
export function createManualTender(body: { title: string; buyer: string | null; deadline: string | null }): Promise<TenderDetail> {
  return api("/api/tenders", { method: "POST", body });
}

export function getTender(id: number | string): Promise<TenderDetail> {
  return api(`/api/tenders/${id}`);
}

/** What its notice says beyond the summary: contacts, criteria, visit, conditions. */
export function getNoticeDetails(id: number | string): Promise<NoticeDetails> {
  return api(`/api/tenders/${id}/notice`);
}

/** Domains chosen by a user (ELECTRICITY, PHOTOVOLTAIC, IRVE; none for none of them): they win over the rules and the AI. */
export function setTenderActivities(id: number, activities: string[]): Promise<TenderDetail> {
  return api(`/api/tenders/${id}/activities`, { method: "PUT", body: { activities } });
}

/** Status shared by the team, with a comment; a missing comment keeps the previous one. */
export function updateFollowUp(id: number, status: FollowUpStatus, comment?: string): Promise<TenderDetail> {
  return api(`/api/tenders/${id}/follow-up`, { method: "PUT", body: { status, comment } });
}

/** Personal follow of the logged-in user. */
export function setFollowed(id: number, followed: boolean): Promise<void> {
  return api(`/api/tenders/${id}/follow`, { method: followed ? "PUT" : "DELETE" });
}
