"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * A part of a page alone on the whole screen, for a wide table or a long
 * text; Échap leaves it. Give the class to the part, the button beside its
 * title: nothing is drawn again, what is being typed stays.
 */
export function useFullScreen(): { className: string; button: ReactNode } {
  const [fullScreen, setFullScreen] = useState(false);
  const scroll = useRef(0);

  useEffect(() => {
    if (!fullScreen) {
      return;
    }
    const left = () => {
      if (!document.fullscreenElement) {
        setFullScreen(false);
      }
    };
    // Échap first closes a window opened over it.
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) {
        setFullScreen(false);
      }
    };
    document.addEventListener("fullscreenchange", left);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("fullscreenchange", left);
      document.removeEventListener("keydown", key);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => undefined);
      }
      // The page was shorter meanwhile: back where the reader was.
      window.scrollTo(0, scroll.current);
    };
  }, [fullScreen]);

  return {
    className: fullScreen ? " full-screen" : "",
    button: (
      <button
        type="button"
        className="secondary full-screen-button"
        aria-pressed={fullScreen}
        onClick={() => {
          if (!fullScreen) {
            scroll.current = window.scrollY;
            // Refused by the browser, the part still fills its window.
            document.documentElement.requestFullscreen?.().catch(() => undefined);
          }
          setFullScreen(!fullScreen);
        }}
      >
        {fullScreen ? "Quitter le plein écran" : "Plein écran"}
      </button>
    ),
  };
}
