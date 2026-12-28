import type { Dossier } from "@/types/document";

export type Progress = { value: number | null; label: string; detail?: string };

/** The reading of a dossier: files read out of all, while it goes on; null once read. */
export function readingProgress(dossier: Dossier): Progress | null {
  if (dossier.status !== "PENDING" && dossier.status !== "PROCESSING") {
    return null;
  }
  const total = dossier.documents.length;
  const read = dossier.documents.filter((document) => document.state !== "PENDING").length;
  return {
    value: total === 0 ? null : read / total,
    label: total === 0 ? "Lecture du dossier…" : `Lecture du dossier : ${read} / ${total} fichiers lus`,
    detail: "Les pages scannées des pièces utiles sont lues par OCR : quelques secondes par page.",
  };
}

/**
 * The share done of a call to the AI, which never says where it stands:
 * estimated from how long it usually takes. Past 90 % it slows down without
 * ever stopping nor reaching the end before the answer.
 * @param elapsed and expected in seconds
 */
export function estimatedShare(elapsed: number, expected: number): number {
  const share = Math.max(0, elapsed) / Math.max(1, expected);
  return share <= 0.9 ? share : 0.9 + 0.09 * (1 - Math.exp(-(share - 0.9) * 2));
}
