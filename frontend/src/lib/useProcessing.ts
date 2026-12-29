import { useEffect, useRef } from "react";

import { refreshData, useLoader } from "@/lib/useLoader";
import { getFinancialAnalysis, getTenderAnalysis } from "@/services/analysisApi";
import { getDossiers } from "@/services/documentApi";

export type Processing = "running" | "failed" | null;

const RUNNING = ["PENDING", "PROCESSING", "RETRY_WAITING"];

function stateOf(status: string | undefined): Processing {
  return status === undefined ? null : RUNNING.includes(status) ? "running" : status === "FAILED" ? "failed" : null;
}

/**
 * What runs in the background for a tender: the reading of its file, the
 * analysis of the file and the one of the prices. While something does, every
 * part of the page is read again, whichever tab is open, and once more at the end.
 */
export function useProcessing(tenderId: number): { reading: Processing; summary: Processing; financial: Processing } {
  const dossiers = useLoader(() => getDossiers(tenderId), String(tenderId));
  const summary = useLoader(() => getTenderAnalysis(tenderId), String(tenderId));
  const financial = useLoader(() => getFinancialAnalysis(tenderId), String(tenderId));
  const states = {
    reading: stateOf(dossiers.data?.[0]?.status),
    summary: stateOf(summary.data?.latest?.status),
    financial: stateOf(financial.data?.latest?.status),
  };
  const working = Object.values(states).includes("running");

  const wasWorking = useRef(false);
  useEffect(() => {
    if (!working) {
      if (wasWorking.current) {
        wasWorking.current = false;
        refreshData(
          String(tenderId),
          `technical-${tenderId}`,
          `response-${tenderId}`,
          `administrative-${tenderId}`,
          "nav-administrative",
        );
      }
      return;
    }
    wasWorking.current = true;
    const timer = window.setInterval(() => refreshData(String(tenderId)), 3000);
    return () => window.clearInterval(timer);
  }, [working, tenderId]);

  return states;
}
