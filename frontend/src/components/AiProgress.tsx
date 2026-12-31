"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { endRun, hideRun, startRun, type AiRun } from "@/lib/aiRuns";
import { formatCost } from "@/lib/aiServices";
import { launchAi } from "@/lib/launchAi";
import { estimatedShare } from "@/lib/progress";
import { FINISH_MS } from "@/lib/useFinishing";
import { getAiCallSummary } from "@/services/aiApi";
import { ApiError, fromPage } from "@/services/http";

/** What a finished treatment took. */
export type AiResult = { seconds: number | null; cost: number | null };

function duration(seconds: number): string {
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, "0")} s`;
}

/**
 * What a service of the AI costs, written beside its button before it is
 * used: the usual cost of one launch and what it cost this month. Several
 * kinds are added up (a treatment made of several calls).
 */
export function AiCostHint({ kinds, name }: { kinds: string[]; name?: string }) {
  const key = kinds.join(",");
  const [costs, setCosts] = useState<{ typical: number | null; month: number | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all(key.split(",").map((kind) => getAiCallSummary(kind)))
      .then((summaries) => {
        const sum = (values: (number | null)[]) =>
          values.some((value) => value !== null) ? values.reduce<number>((total, value) => total + (value ?? 0), 0) : null;
        if (!cancelled) {
          setCosts({ typical: sum(summaries.map((s) => s.typicalCost)), month: sum(summaries.map((s) => s.monthCost)) });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [key]);

  if (!costs || (costs.typical === null && costs.month === null)) {
    return null;
  }
  return (
    <p className="hint ai-cost">
      {name && `${name} : `}
      {costs.typical !== null && <>≈ {formatCost(costs.typical)} par lancement</>}
      {costs.typical !== null && costs.month !== null && " · "}
      {costs.month !== null && <>{formatCost(costs.month)} ce mois</>}
    </p>
  );
}

/** What a call takes before any of its kind has been measured. */
const DEFAULT_SECONDS = 60;

// The clock of the browser and the one of the server may differ by a few seconds.
const CLOCK_MARGIN_MS = 10_000;

/**
 * The progress of a treatment by the AI, shown beside the button that started
 * it, then what it took and cost. The progress is real when the steps are
 * counted (sections written); otherwise it is estimated from how long the last
 * calls of the same kind took, and said so, never full before the answer.
 * @param kind the kind of the calls (MEMOIR_SECTION...), to read their cost once done
 * @param since when it started (ISO); nothing shown before
 * @param finished over: the bar is full, just before the result shows (see useFinishing)
 * @param result what it took, when the caller knows it (an analysis); read from the calls otherwise
 */
export function AiProgress({
  kind,
  since,
  running,
  finished = false,
  steps,
  typicalSeconds,
  result,
  label = "L'IA travaille…",
  name,
}: {
  kind?: string;
  since: string | null;
  running: boolean;
  finished?: boolean;
  steps?: { done: number; total: number };
  typicalSeconds?: number | null;
  result?: AiResult | null;
  label?: string;
  name?: string;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [typical, setTypical] = useState<number | null>(typicalSeconds ?? null);
  const [read, setRead] = useState<AiResult | null>(null);

  useEffect(() => {
    if (!running) {
      return;
    }
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [running]);

  // The typical duration, once, when the caller does not give it.
  useEffect(() => {
    if (!running || typicalSeconds !== undefined || !kind) {
      return;
    }
    let cancelled = false;
    getAiCallSummary(kind)
      .then((summary) => !cancelled && setTypical(summary.typicalSeconds))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [running, typicalSeconds, kind]);

  // What the calls cost, once over, when the caller does not know it.
  useEffect(() => {
    if (running || !since || result !== undefined || !kind) {
      return;
    }
    let cancelled = false;
    getAiCallSummary(kind, new Date(new Date(since).getTime() - CLOCK_MARGIN_MS).toISOString())
      .then((summary) => !cancelled && setRead(summary.calls > 0 ? { seconds: summary.seconds, cost: summary.cost } : null))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [running, since, result, kind]);

  if (!since) {
    return kind ? <AiCostHint kinds={[kind]} name={name} /> : null;
  }

  if (running || finished) {
    const elapsed = Math.max(0, Math.round((now - new Date(since).getTime()) / 1000));
    const expected = typicalSeconds ?? typical ?? DEFAULT_SECONDS;
    const counted = steps && steps.total > 0;
    const value = finished ? 1 : counted ? steps.done / steps.total : estimatedShare(elapsed, expected);
    const percent = Math.round(value * 100);
    const detail = finished
      ? "terminé"
      : counted
        ? `${steps.done} / ${steps.total}`
        : elapsed < expected
          ? `≈ ${duration(expected - elapsed)} restantes (estimation)`
          : `${duration(elapsed)}, un peu plus long que d'habitude`;
    return (
      <div className="progress ai-progress">
        <div className="progress-text">
          <span>{label}</span>
          <span className="progress-percent">
            {percent} % · {detail}
          </span>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div className="progress-fill" style={{ width: `${percent}%` }} />
        </div>
      </div>
    );
  }

  const done = result === undefined ? read : result;
  if (!done) {
    return null;
  }
  return (
    <p className="hint ai-done">
      IA : fait{done.seconds !== null ? ` en ${duration(done.seconds)}` : ""}
      {done.cost !== null ? ` · ${formatCost(done.cost)}` : ""}
    </p>
  );
}

/**
 * Follows a call to the AI the page waits for: wrap the call in track, and
 * show view beside its button. The answer is given once the bar is full.
 * track leaves a few seconds to cancel first; follow does not, for the next
 * call of a treatment already started.
 * @param name what the cost is of, where several are shown together
 */
export function useAiRun(kind: string, label?: string, name?: string) {
  const [since, setSince] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [finished, setFinished] = useState(false);
  const page = usePathname();
  const mounted = useRef(false);
  const current = useRef<AiRun | null>(null);
  // The page left, the call goes on: the panel of the works shows it.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (current.current) {
        hideRun(current.current);
      }
    };
  }, []);
  const follow = async <T,>(action: () => Promise<T>): Promise<T> => {
    setSince(new Date().toISOString());
    setRunning(true);
    const run = startRun(kind, page, mounted.current);
    current.current = run;
    // The page tells how it ended, unless it was left or lost the server.
    let told = true;
    try {
      const answer = await fromPage(page, action);
      setFinished(true);
      await new Promise((resolve) => window.setTimeout(resolve, FINISH_MS));
      return answer;
    } catch (err) {
      told = !(err instanceof ApiError && err.lost);
      throw err;
    } finally {
      current.current = null;
      endRun(run, told && run.shown);
      setRunning(false);
      setFinished(false);
    }
  };
  const track = async <T,>(action: () => Promise<T>): Promise<T> => {
    setWaiting(true);
    try {
      return await launchAi(() => {
        setWaiting(false);
        return follow(action);
      });
    } finally {
      setWaiting(false);
    }
  };
  return { track, follow, running: running || waiting, view: <AiProgress kind={kind} since={since} running={running} finished={finished} label={label} name={name} /> };
}
