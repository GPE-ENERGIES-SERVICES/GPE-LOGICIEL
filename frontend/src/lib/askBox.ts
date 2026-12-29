/** Whether the question box shows, kept in this browser. */
const KEY = "gpe-question-box";

export function readAskBox(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function chooseAskBox(shown: boolean) {
  try {
    localStorage.setItem(KEY, shown ? "on" : "off");
  } catch {
    // not kept: the box stays as it is
  }
  // Heard by the pages of this tab; the browser tells the other ones.
  window.dispatchEvent(new Event("storage"));
}

export function subscribeAskBox(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}
