/**
 * The notices of the computer (Windows), seen while working in another
 * window. The browser asks once for the permission; turning them off here
 * keeps that permission. Browsers refuse them outside HTTPS, but on localhost.
 */
export type DesktopNotice = "unsupported" | "blocked" | "off" | "never-asked" | "on";

const KEY = "gpe-desktop-notice";
const CHANGED = "gpe:desktop-notice";

export function readDesktopNotice(): DesktopNotice {
  if (typeof window === "undefined" || !("Notification" in window) || !window.isSecureContext) {
    return "unsupported";
  }
  if (Notification.permission === "denied") {
    return "blocked";
  }
  let choice: string | null = null;
  try {
    choice = localStorage.getItem(KEY);
  } catch {
    // not kept: as if never chosen
  }
  if (choice === "off") {
    return "off";
  }
  return Notification.permission === "granted" ? "on" : "never-asked";
}

export function subscribeDesktopNotice(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** On the click of the user only: browsers ignore the request otherwise. */
export async function chooseDesktopNotice(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // not kept: the permission of the browser decides
  }
  if (on && Notification.permission === "default") {
    await Notification.requestPermission();
  }
  window.dispatchEvent(new Event(CHANGED));
}

/** @param tag one notice per event, even with the software open in several tabs */
export function showDesktopNotice(title: string, body: string, tag: string, onOpen: () => void) {
  if (readDesktopNotice() !== "on") {
    return;
  }
  try {
    const notice = new Notification(title, { body, tag });
    notice.onclick = () => {
      window.focus();
      notice.close();
      onOpen();
    };
  } catch {
    // some mobile browsers have the permission without the notices
  }
}
