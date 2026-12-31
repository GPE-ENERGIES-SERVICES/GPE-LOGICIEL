"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { ActionError } from "@/components/ActionError";
import { ConfirmDialog } from "@/components/settings/ConfirmDialog";
import { formatDateTime } from "@/lib/format";
import { useLoader } from "@/lib/useLoader";
import { technicalCheck } from "@/services/estimateApi";
import { getTechnicalChoices } from "@/services/technicalApi";
import type { Estimate } from "@/types/estimate";

/** The tenders whose warning was passed: said once until the page is reloaded, not at each click. */
const passed = new Set<number>();

/**
 * Warns before a work that starts from the technical choices while they are
 * not validated, and never blocks it.
 * @param tenderId null when the work belongs to no tender: nothing to check
 * @param work « le chiffrage », « le mémoire »
 * @param anyway what the button that goes on does: « Chiffrer quand même »
 */
export function useTechnicalGuard(
  tenderId: number | null,
  work: string,
  anyway: string,
): { guard: (action: () => void) => void; dialog: ReactNode } {
  const [waiting, setWaiting] = useState<(() => void) | null>(null);

  const guard = async (action: () => void) => {
    if (tenderId === null || passed.has(tenderId)) {
      action();
      return;
    }
    // Read at the click: they may just have been validated. Unreadable, they never stop the work.
    const choices = await getTechnicalChoices(tenderId).catch(() => null);
    if (!choices || choices.validatedAt) {
      action();
    } else {
      setWaiting(() => action);
    }
  };

  const dialog = waiting && tenderId !== null && (
    <ConfirmDialog
      title="Choix techniques non validés"
      action={anyway}
      first={
        <Link className="button primary" href={`/tenders/${tenderId}#cctp`}>
          Valider les choix techniques
        </Link>
      }
      onClose={() => setWaiting(null)}
      onConfirm={async () => {
        passed.add(tenderId);
        waiting();
      }}
    >
      <p>
        Le matériel et les quantités peuvent encore changer : {work} serait alors à reprendre.
      </p>
    </ConfirmDialog>
  );

  return { guard, dialog };
}

/** Says that the technical choices changed since the estimate was priced, until a user has checked the prices. */
export function TechnicalChanged({
  estimate,
  onChecked,
}: {
  estimate: Estimate;
  /** Absent where the estimate is only read. */
  onChecked?: (estimate: Estimate) => void;
}) {
  const choices = useLoader(
    () => getTechnicalChoices(estimate.tenderId),
    `technical-${estimate.tenderId}`,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const updatedAt = choices.data?.updatedAt;
  if (
    !updatedAt ||
    estimate.status === "SUPERSEDED" ||
    estimate.totalHt === 0 ||
    new Date(updatedAt) <= new Date(estimate.technicalSeenAt)
  ) {
    return null;
  }

  const check = async () => {
    setBusy(true);
    setError(null);
    try {
      onChecked?.(await technicalCheck(estimate.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <p className="banner warning">
      Les <Link href={`/tenders/${estimate.tenderId}#cctp`}>choix techniques</Link> ont changé le{" "}
      {formatDateTime(updatedAt)}, après ce chiffrage : vérifiez les lignes concernées.{" "}
      {onChecked && estimate.status === "DRAFT" && (
        <button type="button" className="secondary" disabled={busy} onClick={check}>
          C&apos;est vérifié
        </button>
      )}
      {estimate.status === "VALIDATED" && "Pour les corriger, créez une nouvelle version."}
      {error && <ActionError message={error} />}
    </p>
  );
}
