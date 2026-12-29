"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { Icon } from "@/components/Icon";

/** A window over the page for one thing to do; closed with Échap, the cross or its own buttons. */
export function SettingsDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    // Without this, the cross has the focus and Entrée closes the window.
    dialog.current?.querySelector<HTMLElement>(".settings-dialog-body input, .settings-card-foot button")?.focus();
  }, []);
  return (
    <dialog ref={dialog} className="map-dialog settings-dialog" aria-label={title} onClose={onClose}>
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
