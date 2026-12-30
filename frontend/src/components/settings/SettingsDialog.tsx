"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { Icon } from "@/components/Icon";

/** A window over the page for one thing to do; closed with Échap, the cross or its own buttons. */
export function SettingsDialog({
  title,
  onClose,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  /** For a form with several columns. */
  wide?: boolean;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    // Without this, the cross has the focus and Entrée closes the window.
    dialog.current?.querySelector<HTMLElement>(".settings-dialog-body :is(input:not([type=hidden]), textarea, select), .settings-card-foot button")?.focus();
  }, []);
  return (
    <dialog ref={dialog} className={`map-dialog settings-dialog${wide ? " wide" : ""}`} aria-label={title}
      // React also passes on the closing of a window opened from this one, the map: only its own counts.
      onClose={(event) => event.target === event.currentTarget && onClose()}
    >
      <header className="map-dialog-head">
        <h2>{title}</h2>
        <button type="button" className="icon-button" aria-label="Fermer" onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>
      {children}
    </dialog>
  );
}
