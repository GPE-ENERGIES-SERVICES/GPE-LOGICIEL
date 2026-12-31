/**
 * The calls to the AI a page waits for. They go on when the user leaves the
 * page: it then stops showing them, and the panel of the works does.
 */
export type AiRun = { kind: string; page: string; shown: boolean };

const runs = new Set<AiRun>();
const CHANGED = "gpe:ai-run";

function changed(ended: AiRun | null) {
  window.dispatchEvent(new CustomEvent<AiRun | null>(CHANGED, { detail: ended }));
}

export function startRun(kind: string, page: string, shown: boolean): AiRun {
  const run = { kind, page, shown };
  runs.add(run);
  if (!shown) {
    changed(null);
  }
  return run;
}

/** A work just given to the server: the panel follows it from now on. */
export async function followed<T>(request: Promise<T>): Promise<T> {
  const answer = await request;
  changed(null);
  return answer;
}

/** @param told the page showed how it ended: nothing more to say */
export function endRun(run: AiRun, told: boolean) {
  runs.delete(run);
  changed(told ? run : null);
}

/** Its page was left: someone else must show it. */
export function hideRun(run: AiRun) {
  if (runs.has(run)) {
    run.shown = false;
    changed(null);
  }
}

export function anyRun(): boolean {
  return runs.size > 0;
}

/** Whether a page is showing this work right now. */
export function isRunShown(kind: string, page: string): boolean {
  return [...runs].some((run) => run.shown && run.kind === kind && run.page === page);
}

/** @param onChange given the run that just ended and was told by its page, if any */
export function subscribeRuns(onChange: (told: AiRun | null) => void) {
  const listen = (event: Event) => onChange((event as CustomEvent<AiRun | null>).detail);
  window.addEventListener(CHANGED, listen);
  return () => window.removeEventListener(CHANGED, listen);
}
