import type { Journey } from "@/lib/useJourney";
import type { FollowUpStatus } from "@/types/tender";

/** @param tab the tab of the tender where it is done */
export type NextStep = { label: string; tab: string };

/**
 * What is left to do on an open tender, in the order of the work: the first is
 * the next step. Nothing once it is dismissed or the answer is sent.
 */
export function nextSteps(journey: Journey, status: FollowUpStatus): NextStep[] {
  if (!["NEW", "TO_STUDY", "RESPONDING"].includes(status)) {
    return [];
  }
  const pieces = journey.missingPieces;
  const steps: [boolean, NextStep][] = [
    [journey.dce === "todo", { label: "Déposer le DCE", tab: "dce" }],
    [journey.summary !== "done", { label: "Analyser le DCE", tab: "fiche" }],
    [status !== "RESPONDING", { label: "Décider si on répond", tab: "fiche" }],
    [journey.technical !== "done", { label: "Valider les choix techniques", tab: "cctp" }],
    [journey.estimate !== "done", { label: journey.estimate === "current" ? "Finir le chiffrage" : "Chiffrer", tab: "chiffrage" }],
    [journey.memoir !== "done", { label: journey.memoir === "current" ? "Finir le mémoire" : "Rédiger le mémoire", tab: "memoire" }],
    [journey.administrative === "current", { label: "Remplir les formulaires", tab: "administratif" }],
    [
      journey.response !== "done",
      { label: `Préparer le dossier${pieces ? ` (${pieces} pièce${pieces > 1 ? "s" : ""} à fournir)` : ""}`, tab: "reponse" },
    ],
  ];
  return steps.filter(([left]) => left).map(([, step]) => step);
}
