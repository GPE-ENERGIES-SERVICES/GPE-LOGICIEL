"use client";

import { useFullScreen } from "@/components/FullScreen";
import { releaseScroll, smoothly } from "@/lib/smoothly";
import { useEffect, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";

/**
 * @param step where this part of the way of a tender stands; without it, a plain tab
 * @param processing what runs in the background for this tab, seen from the others, or failed
 */
export type Tab = {
  id: string;
  label: string;
  content: ReactNode;
  step?: "done" | "current" | "todo";
  processing?: "running" | "failed" | null;
};

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

const hash = () => window.location.hash;

/** Opens a tab: it is kept in the address, so that a link "#fiche" opens it too. */
function open(id: string) {
  smoothly(() => {
    window.history.replaceState(null, "", `#${id}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

/**
 * Parts of a page shown one at a time. The open tab is the one named in the
 * address ("#dce"), the first one otherwise; arrows move between tabs.
 * @param wide what they hold is dense: they can be shown alone on the whole screen
 */
export function Tabs({ label, tabs, wide = false }: { label: string; tabs: Tab[]; wide?: boolean }) {
  const fullScreen = useFullScreen();
  const current = useSyncExternalStore(subscribe, hash, () => "");
  const active = tabs.find((tab) => `#${tab.id}` === current) ?? tabs[0];

  useEffect(() => releaseScroll, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") {
      return;
    }
    const index = tabs.indexOf(active);
    const next = tabs[(index + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    open(next.id);
    document.getElementById(next.id)?.focus();
  };

  return (
    <div className={`tender-tabs${wide ? " wide" : ""}${fullScreen.className}`}>
      {wide && <div className="tabs-tools">{fullScreen.button}</div>}
      {/* On a phone, instead of the row of tabs. */}
      {wide && (
        <label className="tabs-select">
          Étape
          <select value={active.id} onChange={(event) => open(event.target.value)}>
            {tabs.map((tab, index) => (
              <option key={tab.id} value={tab.id}>
                {tab.step ? `${index + 1}. ` : ""}
                {tab.label}
                {tab.processing === "running" ? " (en cours)" : tab.processing === "failed" ? " (à reprendre)" : tab.step === "done" ? " ✓" : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className={tabs.some((tab) => tab.step) ? "tabs journey" : "tabs"} role="tablist" aria-label={label} onKeyDown={onKeyDown}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            id={tab.id}
            type="button"
            role="tab"
            className={tab === active ? "tab active" : "tab"}
            aria-selected={tab === active}
            aria-controls={`${tab.id}-panneau`}
            tabIndex={tab === active ? 0 : -1}
            onClick={() => open(tab.id)}
          >
            {tab.step && (
              <span className={`journey-mark journey-${tab.processing ?? tab.step}`} aria-hidden="true">
                {tab.processing === "running" ? null : tab.processing === "failed" ? "!" : tab.step === "done" ? "✓" : tabs.indexOf(tab) + 1}
              </span>
            )}
            {tab.label}
            {tab.processing && (
              <span className="visually-hidden">{tab.processing === "running" ? " : en cours" : " : à reprendre"}</span>
            )}
          </button>
        ))}
      </div>
      <div className="tab-panel" role="tabpanel" id={`${active.id}-panneau`} aria-labelledby={active.id}>
        {active.content}
      </div>
    </div>
  );
}
