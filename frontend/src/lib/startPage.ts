/** The page the software opens on after signing in, kept in this browser. */
const KEY = "gpe-start-page";

export const START_PAGES = [
  { href: "/", label: "Tableau de bord" },
  { href: "/tenders", label: "Tous les AO" },
  { href: "/follows", label: "Mes suivis" },
  { href: "/estimates", label: "Chiffrages" },
  { href: "/memoirs", label: "Mémoires" },
];

export function readStartPage(): string {
  try {
    const stored = localStorage.getItem(KEY);
    return START_PAGES.some((page) => page.href === stored) ? (stored as string) : "/";
  } catch {
    return "/";
  }
}

export function chooseStartPage(href: string) {
  try {
    localStorage.setItem(KEY, href);
  } catch {
    // not kept: the software opens on the dashboard
  }
  // Heard by the pages of this tab; the browser tells the other ones.
  window.dispatchEvent(new Event("storage"));
}

export function subscribeStartPage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}
