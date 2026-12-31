"use client";

import { useState, type ReactNode } from "react";

import { ActionError } from "@/components/ActionError";
import { Fold } from "@/components/Fold";
import { formatDateTime } from "@/lib/format";
import { refreshData, useLoader } from "@/lib/useLoader";
import { getTenderAnalysis } from "@/services/analysisApi";
import { updateFollowUp } from "@/services/tenderApi";
import type {
  Analysis,
  DecisionCheck,
  DecisionPoint,
  ObstacleKind,
  Verdict,
} from "@/types/analysis";
import type { FollowUpStatus } from "@/types/tender";
import { KeyValues, PartTitle, type Tone } from "@/components/analysis/PartTitle";
import { Icon } from "@/components/Icon";
import { SourceMark } from "@/components/SourceMark";
import { sourceHref } from "@/lib/source";

/** The colour of a verdict; the former verdicts keep theirs. */
const BLOCK_TONES: Record<Verdict, Tone> = {
  GO: "success",
  GO_CONDITIONS: "warning",
  NO_GO: "danger",
  INSUFFICIENT: "muted",
  PRIORITY: "success",
  EXAMINE: "warning",
  POOR_FIT: "danger",
};

const SHORT_VERDICTS: Record<Verdict, string> = {
  GO: "GO",
  GO_CONDITIONS: "GO sous conditions",
  NO_GO: "NO-GO",
  INSUFFICIENT: "Infos insuffisantes",
  PRIORITY: "À étudier en priorité",
  EXAMINE: "À examiner",
  POOR_FIT: "Peu adapté",
};

const OBSTACLE_LABELS: Record<ObstacleKind, string> = {
  CONFIRMED: "Confirmé",
  TO_CHECK: "À vérifier",
  MISSING: "Information manquante",
};

/** The source of an argument or an obstacle: shown on request when its quote was found, flagged otherwise. */
function PointSource({
  point,
  analysis,
}: {
  point: DecisionPoint;
  analysis: Analysis;
}) {
  const [shown, setShown] = useState(false);
  const document = analysis.documents.find(
    (item) => item.id === point.documentId,
  );
  if (!point.verified) {
    return point.documentId !== null ? (
      <span
        className="badge urgent"
        title="L'extrait cité par l'IA n'a pas été retrouvé dans le document."
      >
        Source non retrouvée
      </span>
    ) : null;
  }
  return (
    <>
      <button
        type="button"
        className="field-toggle quiet"
        aria-expanded={shown}
        aria-label={`Source vérifiée : ${shown ? "masquer" : "afficher"} la source et l'extrait cité`}
        title={
          shown ? "Masquer la source" : "Afficher la source et l'extrait cité"
        }
        onClick={() => setShown(!shown)}
      >
        ✓
        <span className="badge-chevron">
          <Icon name={shown ? "chevronUp" : "chevronDown"} size={12} />
        </span>
      </button>
      {shown && (
        <span className="decision-source">
          {document && (
            <span className="source">
              {document.readable ? (
                <a
                  href={sourceHref(document.id, point.page, point.quote)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {shortName(document.fileName)}, page {point.page}
                </a>
              ) : (
                <>
                  {shortName(document.fileName)}, page {point.page}
                </>
              )}
            </span>
          )}
          <span className="quote">« {point.quote} »</span>
        </span>
      )}
    </>
  );
}

function Points({
  points,
  analysis,
  empty,
}: {
  points: DecisionPoint[];
  analysis: Analysis;
  empty: string;
}) {
  if (points.length === 0) {
    return <p className="muted">{empty}</p>;
  }
  return (
    <ul className={points.some((point) => point.kind) ? "decision-points with-kind" : "decision-points"}>
      {points.map((point, index) => (
        <li key={index}>
          <span className="decision-point-text">
            {point.kind && (
              <span
                className={`decision-kind kind-${point.kind.toLowerCase().replace("_", "-")}`}
              >
                {OBSTACLE_LABELS[point.kind]}
              </span>
            )}
            <span>
              <Lead text={point.text} max={90} />
              {point.deduced && (
                <span
                  className="decision-deduced"
                  title="Déduit de plusieurs éléments, non écrit tel quel dans le DCE"
                >
                  {" "}
                  (déduction)
                </span>
              )}
            </span>
          </span>
          <PointSource point={point} analysis={analysis} />
        </li>
      ))}
    </ul>
  );
}

/** The file name without the folders of the archive it came from. */
function shortName(name: string | undefined): string | undefined {
  return name?.replace(/^.*\//, "");
}

/**
 * A text of the AI read at a glance: its subject (before « : », or its first sentence) in bold,
 * then the rest, dates, amounts and percentages in bold too.
 */
function Lead({ text, max }: { text: string; max: number }) {
  const colon = text.indexOf(" : ");
  const dot = text.search(/\.\s/);
  const at = colon > 0 && colon <= max ? colon : dot > 0 && dot <= max ? dot + 1 : -1;
  if (at < 0) {
    return <KeyValues text={text} />;
  }
  const rest = text.slice(at).replace(/^ : |^\s+/, "");
  return (
    <>
      <strong className="decision-lead">{text.slice(0, at)}</strong>
      {colon === at ? " : " : " "}
      <KeyValues text={rest} />
    </>
  );
}

/** What weighs most is read at once; an analysis made before the short decision may hold more, folded. */
const SHOWN = 3;

function More({ count, children }: { count: number; children: ReactNode }) {
  return count > 0 ? <Fold title={`Voir ${count} de plus`}>{children}</Fold> : null;
}

/** The opinion of the AI in one sentence; its verdict is on the head of the tender. */
export function Conclusion({ analysis }: { analysis: Analysis }) {
  const conclusion = analysis.decision?.conclusion;
  return conclusion ? (
    <div className="decision">
      <p className="decision-conclusion">
        <Lead text={conclusion} max={160} />
      </p>
    </div>
  ) : null;
}

/** Why go, and what may make GPE give up. */
export function Arguments({ analysis }: { analysis: Analysis }) {
  const decision = analysis.decision;
  if (!decision) {
    return null;
  }
  return (
    <div className="decision">
      <div className="read-grid decision-columns">
        <div className="read-part tone-success">
          <h4>
            <PartTitle icon="valid" tone="success">
              Pourquoi y aller
            </PartTitle>
          </h4>
          <Points points={decision.strengths} analysis={analysis} empty="Aucun argument favorable identifié." />
        </div>
        <div className="read-part tone-danger">
          <h4>
            <PartTitle icon="warning" tone="danger">
              Ce qui peut nous faire renoncer
            </PartTitle>
          </h4>
          <Points points={decision.obstacles.slice(0, SHOWN)} analysis={analysis} empty="Aucun obstacle identifié." />
          <More count={decision.obstacles.length - SHOWN}>
            <Points points={decision.obstacles.slice(SHOWN)} analysis={analysis} empty="" />
          </More>
        </div>
      </div>
    </div>
  );
}

/** What GPE must settle before it decides. */
export function ToSettle({ analysis }: { analysis: Analysis }) {
  const checks = analysis.decision?.checks ?? [];
  const list = (items: DecisionCheck[]) => (
    <ul className="decision-checks">
      {items.map((check, index) => {
        const document = analysis.documents.find((item) => item.id === check.documentId);
        return (
          <li key={index}>
            {check.action}
            {(check.reason || document) && (
              <span className="decision-check-why">
                {check.reason}{" "}
                {document && (
                  <SourceMark
                    name={shortName(document.fileName)!}
                    href={document.readable ? `/api/documents/${document.id}/pdf` : null}
                  />
                )}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
  return checks.length > 0 ? (
    <div className="decision read-part">
      <h4>À trancher avant de décider</h4>
      {list(checks.slice(0, SHOWN))}
      <More count={checks.length - SHOWN}>{list(checks.slice(SHOWN))}</More>
    </div>
  ) : null;
}

/** Where the tender stands for GPE, as its follow-up says. */
export type FollowUp = {
  status: FollowUpStatus;
  by: string | null;
  at: string | null;
};

/** The decision of GPE, recorded in the follow-up of the tender: the AI only advises. */
export function Choice({
  tenderId,
  followUp,
}: {
  tenderId: number;
  followUp: FollowUp;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const decide = async (status: FollowUpStatus) => {
    const comment =
      status === "DISMISSED"
        ? window.prompt("Pourquoi on passe ? (facultatif)")
        : null;
    if (status === "DISMISSED" && comment === null) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateFollowUp(tenderId, status, comment ?? undefined);
      refreshData(String(tenderId));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Décision non enregistrée.",
      );
    } finally {
      setBusy(false);
    }
  };
  // An answer prepared, sent or with its result: the decision was GO.
  const answered = ["RESPONDING", "SUBMITTED", "AWARDED", "SIGNED", "REJECTED"].includes(followUp.status);
  const decided = answered
      ? "GO"
      : followUp.status === "DISMISSED"
        ? "NO-GO"
        : null;
  return (
    <div className="form-actions">
      {decided ? (
        <span className={decided === "GO" ? "badge verified decision-badge" : "badge status-dismissed decision-badge"}>
          Décision : {decided}
          {followUp.by
            ? ` (${followUp.by}${followUp.at ? `, ${formatDateTime(followUp.at)}` : ""})`
            : ""}
        </span>
      ) : (
        <span className="hint">Votre décision :</span>
      )}
      {(!answered || followUp.status === "RESPONDING") && (
        <>
          <button
            type="button"
            className={decided === "GO" ? "" : "primary"}
            disabled={busy || decided === "GO"}
            onClick={() => decide("RESPONDING")}
          >
            On y va (GO)
          </button>
          <button
            type="button"
            disabled={busy || decided === "NO-GO"}
            onClick={() => decide("DISMISSED")}
          >
            On passe (NO-GO)
          </button>
        </>
      )}
      {error && <ActionError message={error} />}
    </div>
  );
}

/** The verdict of the AI on the head of a tender, leading to the summary sheet that explains it. */
export function VerdictBadge({ tenderId }: { tenderId: number }) {
  const { data } = useLoader(() => getTenderAnalysis(tenderId), String(tenderId));
  const decision = data?.latest?.status === "DONE" ? data.latest.decision : null;
  return (
    <a href="#fiche" className="badge-link" title="Avis de l'IA : voir la fiche IA">
      <span className={`badge verdict-badge tone-${decision ? BLOCK_TONES[decision.verdict] : "muted"}`}>
        {decision ? SHORT_VERDICTS[decision.verdict] : "Pas encore analysé"}
      </span>
    </a>
  );
}
