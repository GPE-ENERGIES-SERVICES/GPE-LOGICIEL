import { useLoader } from "@/lib/useLoader";
import { getFinancialAnalysis, getTenderAnalysis } from "@/services/analysisApi";
import { getDossiers } from "@/services/documentApi";
import { getEstimates } from "@/services/estimateApi";
import { getMemoirs } from "@/services/memoirApi";
import { getResponse } from "@/services/responseApi";
import { getTechnicalChoices } from "@/services/technicalApi";
import type { Analysis } from "@/types/analysis";

export type JourneyStep = "done" | "current" | "todo";

export type Journey = {
  /** Not all read yet: what is left to do is not known. */
  loading: boolean;
  /** Pieces of the answer not ready. */
  missingPieces: number;
  dce: JourneyStep;
  summary: JourneyStep;
  financial: JourneyStep;
  technical: JourneyStep;
  estimate: JourneyStep;
  memoir: JourneyStep;
  administrative: JourneyStep;
  response: JourneyStep;
};

function analysisStep(analysis: Analysis | null | undefined): JourneyStep {
  if (!analysis || analysis.status === "FAILED" || analysis.status === "CANCELLED") {
    return "todo";
  }
  return analysis.status === "DONE" ? "done" : "current";
}

/**
 * Where each step of the way of a tender stands, read from what each of them
 * holds. Nothing is decided here: a step not done never blocks the next one.
 */
export function useJourney(tenderId: number): Journey {
  const key = String(tenderId);
  // shortcut: read when the page opens, not after each change in a tab; a reload updates it.
  const dossiers = useLoader(() => getDossiers(tenderId), key);
  const summary = useLoader(() => getTenderAnalysis(tenderId), key);
  const financial = useLoader(() => getFinancialAnalysis(tenderId), key);
  const estimates = useLoader(() => getEstimates(tenderId), key);
  const memoirs = useLoader(() => getMemoirs(), key);
  const response = useLoader(() => getResponse(tenderId), key);
  const technical = useLoader(() => getTechnicalChoices(tenderId), `technical-${tenderId}`);

  const dossier = dossiers.data?.[0];
  const mine = (memoirs.data ?? []).filter((memoir) => memoir.tenderId === tenderId);
  const needed = (response.data?.pieces ?? []).filter((piece) => piece.state !== "NOT_NEEDED");

  return {
    loading: [dossiers, summary, estimates, memoirs, response, technical].some((loader) => loader.loading),
    missingPieces: needed.filter((piece) => piece.state !== "READY").length,
    dce: !dossier ? "todo" : dossier.status === "DONE" ? "done" : "current",
    summary: analysisStep(summary.data?.latest),
    financial: analysisStep(financial.data?.latest),
    technical: technical.data?.validatedAt ? "done" : technical.data?.saved ? "current" : "todo",
    estimate: estimates.data?.some((estimate) => estimate.status === "VALIDATED")
      ? "done"
      : estimates.data?.length
        ? "current"
        : "todo",
    memoir: mine.some((memoir) => memoir.status === "DONE") ? "done" : mine.length ? "current" : "todo",
    // The forms of the DCE, filled in Administratif.
    administrative: !needed.some((piece) => piece.fill === "FORM")
      ? "todo"
      : needed.filter((piece) => piece.fill === "FORM").every((piece) => piece.state === "READY")
        ? "done"
        : "current",
    response:
      needed.length === 0 ? "todo" : needed.every((piece) => piece.state === "READY") ? "done" : "current",
  };
}
