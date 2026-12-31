"use client";

import { useState } from "react";

import { Icon } from "@/components/Icon";

/** Over the page, whatever holds it; in a window the message stays with what was typed there. */
function float(element: HTMLElement | null) {
  if (element && !element.closest("dialog") && !element.popover) {
    element.popover = "manual";
    element.showPopover();
  }
}

/**
 * Why an action failed. Shown over the page, so that nothing moves around the
 * button just pressed, until it is closed or the action tried again.
 */
export function ActionError({ message }: { message: string | null }) {
  const [closed, setClosed] = useState<string | null>(null);
  if (!message || closed === message) {
    return null;
  }
  return (
    <span ref={float} className="action-error" role="alert">
      <span>{message}</span>
      <button type="button" className="icon-button" aria-label="Fermer le message" onClick={() => setClosed(message)}>
        <Icon name="close" size={16} />
      </button>
    </span>
  );
}
