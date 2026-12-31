/** A work of the AI the user asked for, followed on every page. */
export type AiWork = {
  id: string;
  kind: string;
  state: "WAITING" | "RUNNING" | "DONE" | "FAILED";
  /** What it works on. */
  title: string | null;
  /** Where its result shows. */
  page: string;
  startedAt: string;
  /** Its steps, when they are counted. */
  done: number | null;
  total: number | null;
  message: string | null;
  /** The request that takes it up again; null when it must be asked again from its page. */
  resumePath: string | null;
};
