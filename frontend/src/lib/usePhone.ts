"use client";

import { useSyncExternalStore } from "react";

/** The width under which the application takes its phone layout; the same as in globals.css. */
export const PHONE = "(max-width: 700px)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(PHONE);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/** On a phone: to read and decide; only for what the style sheet cannot do. */
export function usePhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
}
