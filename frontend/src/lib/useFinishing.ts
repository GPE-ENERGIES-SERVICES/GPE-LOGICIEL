import { useEffect, useState } from "react";

import { smoothly } from "@/lib/smoothly";

/** How long a full bar stays before the result takes its place. */
export const FINISH_MS = 900;

/**
 * True for a moment after a treatment ends well: the time to fill its bar to
 * the end, then the result fades in instead of appearing at once.
 * @param succeeded whether it ended well: a failure shows at once
 */
export function useFinishing(running: boolean, succeeded: boolean): boolean {
  const [was, setWas] = useState(running);
  const [finishing, setFinishing] = useState(false);
  if (was !== running) {
    setWas(running);
    setFinishing(was && succeeded);
  }
  useEffect(() => {
    if (!finishing) {
      return;
    }
    const timer = window.setTimeout(() => smoothly(() => setFinishing(false)), FINISH_MS);
    return () => window.clearTimeout(timer);
  }, [finishing]);
  return finishing;
}
