"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { currentCountdown, subscribeCountdown, type Countdown } from "@/lib/aiCountdown";

/** « L'IA démarre dans 3 s », with what cancels it, wherever the AI was launched from. */
export function AiCountdown() {
  const countdown = useSyncExternalStore(subscribeCountdown, currentCountdown, () => null);
  return countdown && <Remaining key={countdown.until} countdown={countdown} />;
}

function Remaining({ countdown }: { countdown: Countdown }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, []);
  // An open window blocks all that is outside of it: the button must be inside.
  const holder = [...document.querySelectorAll("dialog:modal")].at(-1) ?? document.body;
  return createPortal(
    <div ref={show} popover="manual" className="ai-countdown">
      <span role="status">L&apos;IA va démarrer</span>
      <strong aria-hidden="true">{Math.max(1, Math.ceil((countdown.until - now) / 1000))} s</strong>
      <button type="button" onClick={countdown.cancel}>
        Annuler
      </button>
    </div>,
    holder,
  );
}

function show(element: HTMLElement | null) {
  element?.showPopover();
}
