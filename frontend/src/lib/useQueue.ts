import { useCallback, useRef } from "react";

/** Runs the savings of a form one after the other: the last one typed is the last one kept. */
export function useQueue() {
  const last = useRef<Promise<unknown>>(Promise.resolve());
  return useCallback(<T,>(action: () => Promise<T>): Promise<T> => {
    const next = last.current.then(action, action);
    last.current = next;
    return next;
  }, []);
}
