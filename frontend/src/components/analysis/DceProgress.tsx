import { AiProgress } from "@/components/AiProgress";
import { ProgressBar } from "@/components/ProgressBar";
import type { TenderAnalysis } from "@/types/analysis";

/** What an analysis takes before any has been measured on this server. */
export const DEFAULT_SUMMARY_SECONDS = 180;

/** Whether the analysis of the DCE is waiting or with the AI. */
export function isAnalysing(data: TenderAnalysis | null): boolean {
  const status = data?.latest?.status;
  return status === "PENDING" || status === "PROCESSING" || status === "RETRY_WAITING";
}

/** The progress of the one analysis that fills the fiche IA, the RC / CCAP and the CCTP, shown in each of them. */
export function DceProgress({ data, finished }: { data: TenderAnalysis; finished: boolean }) {
  const analysis = data.latest;
  if (!analysis) {
    return null;
  }
  if (!finished && analysis.status !== "PROCESSING") {
    return <ProgressBar value={0} label="Analyse du DCE en attente d'envoi à l'IA" />;
  }
  return (
    <AiProgress
      since={analysis.startedAt ?? analysis.createdAt}
      running={!finished}
      finished={finished}
      typicalSeconds={data.typicalSeconds ?? DEFAULT_SUMMARY_SECONDS}
      label="L'IA lit le DCE : fiche, RC / CCAP et CCTP"
    />
  );
}
