import { flushSync } from "react-dom";

/**
 * Keeps the page as tall as what is seen of it: with a shorter view, or one
 * still loading, the browser would scroll up on its own and the page jump.
 * Held on the shell, not the body: the menu sticks only as far as the shell goes.
 */
function holdScroll() {
  const shell = document.querySelector<HTMLElement>(".app-shell");
  if (shell) {
    shell.style.minHeight = window.scrollY > 0 ? `${window.scrollY + window.innerHeight}px` : "";
  }
}

/** The height held for the tabs is not for the next page. */
export function releaseScroll() {
  document.querySelector<HTMLElement>(".app-shell")?.style.removeProperty("min-height");
}

/**
 * Applies a change of screen as a cross-fade, the old view melting into the
 * new one (colours, sizes, positions); at once where the browser cannot, or
 * when less motion is asked for.
 */
export function smoothly(update: () => void) {
  holdScroll();
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    update();
    return;
  }
  document.startViewTransition(() => flushSync(update));
}
