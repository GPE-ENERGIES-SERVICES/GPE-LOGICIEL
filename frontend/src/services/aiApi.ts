import { launchAi } from "@/lib/launchAi";
import type { AiWork } from "@/types/aiWork";

import { api, fromPage } from "./http";

/** What the AI is doing for the user, and what it ended in the last hours. */
export function getAiWorks(): Promise<AiWork[]> {
  return api("/api/ai-works");
}

/** Takes up a work where it was cut. */
export function resumeAiWork(work: AiWork): Promise<unknown> {
  return launchAi(() => fromPage(work.page.split("#")[0], () => api(work.resumePath!, { method: "POST" })));
}

/**
 * The calls of a kind a user made since a moment, and how long such a call
 * usually takes.
 * @property typicalSeconds the middle duration of the last calls of the kind, null before any
 * @property cost in euros, null when the prices of the AI are not set
 */
export type AiCallSummary = {
  typicalSeconds: number | null;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  cost: number | null;
  seconds: number | null;
  /** The middle cost of the last calls of the kind, null before any or when not priced. */
  typicalCost: number | null;
  /** What the calls of the kind cost since the start of the month, all users. */
  monthCost: number | null;
};

/** @param since the moment the user asked; without it, only the typical duration */
export function getAiCallSummary(kind: string, since?: string): Promise<AiCallSummary> {
  const query = new URLSearchParams({ kind });
  if (since) query.set("since", since);
  return api(`/api/ai-calls/summary?${query}`);
}
