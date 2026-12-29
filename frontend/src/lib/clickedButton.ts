/** How long after a click a request is still taken as its effect. */
const EFFECT_MS = 500;
/** A quicker answer shows no spinner: it would only blink. */
const SHOW_MS = 120;

let clicked: HTMLButtonElement | null = null;
let forget = 0;

function remember(button: HTMLButtonElement | null) {
  clicked = button;
  window.clearTimeout(forget);
  forget = window.setTimeout(() => (clicked = null), EFFECT_MS);
}

if (typeof window !== "undefined") {
  window.addEventListener(
    "click",
    (event) => remember(event.target instanceof Element ? event.target.closest("button") : null),
    true,
  );
}

/**
 * Shows the button that caused a request as working until the answer comes:
 * only that one, even when the others of the form are disabled with it.
 */
export async function whileWorking<T>(request: () => Promise<T>): Promise<T> {
  const button = clicked;
  if (!button) {
    return request();
  }
  const show = window.setTimeout(() => (button.dataset.working = ""), SHOW_MS);
  try {
    return await request();
  } finally {
    window.clearTimeout(show);
    delete button.dataset.working;
    // The next request of the same action, if any, keeps it working.
    if (!clicked) {
      remember(button);
    }
  }
}
