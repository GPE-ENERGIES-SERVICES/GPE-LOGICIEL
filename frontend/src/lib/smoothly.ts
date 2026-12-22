import { flushSync } from "react-dom";

/**
 * Applies a change of screen as a cross-fade, the old view melting into the
 * new one (colours, sizes, positions); at once where the browser cannot, or
 * when less motion is asked for.
 */
export function smoothly(update: () => void) {
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    update();
    return;
  }
  document.startViewTransition(() => flushSync(update));
}
