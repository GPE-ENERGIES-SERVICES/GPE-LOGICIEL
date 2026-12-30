/** Key of the chosen theme in the browser ("light" or "dark"; absent: the theme of the system). */
export const THEME_STORAGE_KEY = "gpe-theme";

/**
 * Applies the chosen theme before the first paint, so that a page never
 * flashes in the other theme. Run inline in the head of every page.
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export type Theme = "light" | "dark" | "system";

const CHANGE_EVENT = "gpe-theme-change";

export function readTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

export function subscribeTheme(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Keeps the choice in this browser and applies it to the page at once. */
export function chooseTheme(value: Theme) {
  try {
    if (value === "system") {
      localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      localStorage.setItem(THEME_STORAGE_KEY, value);
    }
  } catch {
    // not kept: the choice applies to this page only
  }
  const root = document.documentElement;
  if (value === "system") {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = value;
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
