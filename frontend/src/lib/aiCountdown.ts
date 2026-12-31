/** The time left to change one's mind before the AI starts, nothing being sent nor paid until then. */
export const COUNTDOWN_MS = 3000;

export type Countdown = { until: number; cancel: () => void };

let current: Countdown | null = null;
const listeners = new Set<() => void>();

function set(countdown: Countdown | null) {
  current = countdown;
  listeners.forEach((listener) => listener());
}

export function currentCountdown(): Countdown | null {
  return current;
}

export function subscribeCountdown(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Resolves when the AI may start; rejected without a message when cancelled: there is nothing to report. */
export function countdown(): Promise<void> {
  if (current) {
    return Promise.reject(new Error("Un traitement de l'IA va déjà démarrer : attendez ou annulez-le d'abord."));
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      set(null);
      resolve();
    }, COUNTDOWN_MS);
    set({
      until: Date.now() + COUNTDOWN_MS,
      cancel: () => {
        clearTimeout(timer);
        set(null);
        reject(new Error(""));
      },
    });
  });
}
