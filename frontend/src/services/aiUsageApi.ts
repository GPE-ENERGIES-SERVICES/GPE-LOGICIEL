import type { Page } from "@/types/common";
import type { AiCallPage, AiUsageOverview, PersonUse, TenderCost } from "@/types/aiUsage";

import { api } from "./http";

/** @param since start of the period of the services (ISO); all the calls without it */
export function getAiUsage(since?: string): Promise<AiUsageOverview> {
  return api(`/api/ai-usage${since ? `?since=${encodeURIComponent(since)}` : ""}`);
}

export function getAiUsageByTender(page: number, size: number): Promise<Page<TenderCost>> {
  return api(`/api/ai-usage/tenders?page=${page}&size=${size}`);
}

export function getAiUsageByPerson(): Promise<PersonUse[]> {
  return api("/api/ai-usage/users");
}

/** @param monthlyBudget in US dollars, for the whole company */
export function saveAiSettings(paused: boolean, monthlyBudget: number): Promise<void> {
  return api("/api/ai-usage/settings", { method: "PUT", body: { paused, monthlyBudget } });
}

/** Asks the provider whether it accepts the key: free. */
export function testAiConnection(): Promise<{ ok: boolean; message: string }> {
  return api("/api/ai-usage/connection-test", { method: "POST" });
}

/** @param monthly in US dollars, null for no ceiling */
export function saveAiBudget(userId: number, monthly: number | null): Promise<void> {
  return api(`/api/ai-usage/users/${userId}/budget`, { method: "PUT", body: { monthly } });
}

/** @param params kind, status, tenderId, from, to, sort, page, size */
export function getAiCalls(params: URLSearchParams): Promise<AiCallPage> {
  return api(`/api/ai-usage/calls?${params}`);
}
