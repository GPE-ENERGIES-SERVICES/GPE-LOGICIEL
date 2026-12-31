"use client";

import { useEffect, useState } from "react";

import { ActionError } from "@/components/ActionError";
import { AiCostHint } from "@/components/AiProgress";
import { DceProgress, isAnalysing } from "@/components/analysis/DceProgress";
import { Arguments, Choice, Conclusion, ToSettle, type FollowUp } from "@/components/analysis/DecisionSection";
import { FieldItem } from "@/components/analysis/FieldItem";
import { KeyValues } from "@/components/analysis/PartTitle";
import { Block } from "@/components/analysis/SpecialAnalyses";
import { SubSteps } from "@/components/SubSteps";
import { Icon } from "@/components/Icon";
import { ProgressBar } from "@/components/ProgressBar";
import {
  ANALYSIS_STATUS_LABELS,
  attentionPoints,
  checkReason,
  effectiveValue,
  fieldsByKey,
  formatValue,
  NOT_IN_DOCUMENTS,
} from "@/lib/analysis";
import { formatCost } from "@/lib/aiServices";
import { formatDateTime } from "@/lib/format";
import { readingProgress } from "@/lib/progress";
import { useFinishing } from "@/lib/useFinishing";
import { refreshData, useLoader } from "@/lib/useLoader";
import {
  cancelAnalysis,
  getTenderAnalysis,
  sendAnalysisNow,
  startAnalysis,
  validateAnalysis,
} from "@/services/analysisApi";
import { allowAutoAnalysis, getDossiers } from "@/services/documentApi";
import type {
  Analysis,
  ExtractedField,
  GridField,
  SummarySection,
  TenderAnalysis,
} from "@/types/analysis";

/** A value long enough to need the whole width of the grid. */
const LONG_VALUE = 60;

/**
 * The answers detailed in the RC / CCAP and CCTP tabs, with their source and
 * correction there: the fiche only keeps what is essential, never twice.
 */
const DETAILED_ELSEWHERE = new Set([
  "site_visit_details",
  "preparation_period",
  "renewals",
  "tranches_options",
  "late_penalties",
  "environmental_social_clauses",
  "contract_type",
  "price_form",
  "technical_standards",
  "procedure",
  "variants",
  "insurance",
  "references_required",
  "financial_capacity",
  "subcontracting",
  "groupement",
  "guarantees",
  "payment_terms",
  "offer_validity",
  "application_documents",
  "offer_documents",
  "submission_platform",
  "questions_deadline",
]);

/** Whether another tab shows every answer: a rejected one, or one given by hand, only appears in the fiche. */
function detailedElsewhere(grid: GridField, fields: ExtractedField[]): boolean {
  return (
    DETAILED_ELSEWHERE.has(grid.key) &&
    fields.length > 0 &&
    fields.every(
      (field) => field.state !== "NOT_INDICATED" && field.decision !== "REJECTED" && Boolean(effectiveValue(field)),
    )
  );
}

/** Several short values read on one line; a long one keeps its own. */
const SHORT_ITEM = 45;

function isFound(fields: ExtractedField[]): boolean {
  return fields.some(
    (field) => field.state !== "NOT_INDICATED" || field.decision !== null,
  );
}

/** What the documents do not say, on one line: each name opens the form that gives its value. */
function MissingFields({
  grids,
  analysis,
  onChanged,
}: {
  grids: GridField[];
  analysis: Analysis;
  onChanged: (analysis: TenderAnalysis) => void;
}) {
  const [filling, setFilling] = useState<string | null>(null);
  const groups = fieldsByKey(analysis);
  if (grids.length === 0) {
    return null;
  }
  const chosen = grids.find((grid) => grid.key === filling);
  const field = chosen ? groups.get(chosen.key)?.[0] : undefined;
  return (
    <div className="field-missing">
      <span className="muted">Non indiqué dans les documents : </span>
      {grids.map((grid, index) => (
        <span key={grid.key}>
          {index > 0 && <span className="muted"> · </span>}
          {groups.get(grid.key)?.length ? (
            <button
              type="button"
              className="link-button"
              title="Renseigner cette valeur"
              aria-expanded={filling === grid.key}
              onClick={() => setFilling(filling === grid.key ? null : grid.key)}
            >
              {grid.label}
            </button>
          ) : (
            <span className="muted">{grid.label}</span>
          )}
        </span>
      ))}
      {chosen && field && (
        <div className="field-filling">
          <strong>{chosen.label}</strong>
          <FieldItem
            key={field.id}
            field={field}
            analysis={analysis}
            grid={chosen}
            readable={false}
            onChanged={onChanged}
            filling
          />
        </div>
      )}
    </div>
  );
}

function FieldGroup({
  grid,
  analysis,
  onChanged,
}: {
  grid: GridField;
  analysis: Analysis;
  onChanged: (analysis: TenderAnalysis) => void;
}) {
  const fields = fieldsByKey(analysis).get(grid.key) ?? [];
  const readable = new Set(
    analysis.documents
      .filter((document) => document.readable)
      .map((document) => document.id),
  );
  const lengths = fields.map(
    (field) => (effectiveValue(field) ?? field.value ?? "").length,
  );
  const classes = ["field-group"];
  if (fields.length > 2 || lengths.some((length) => length > LONG_VALUE)) {
    classes.push("wide");
  }
  if (fields.length > 1 && lengths.every((length) => length <= SHORT_ITEM)) {
    classes.push("short-values");
  }
  return (
    <div className={classes.join(" ")}>
      <h4>{grid.label}</h4>
      {grid.key === "deadline" && analysis.noticeDeadline && (
        <p className="hint">
          Date limite publiée dans l&apos;avis :{" "}
          {formatDateTime(analysis.noticeDeadline)}
        </p>
      )}
      {fields.length === 0 && <p className="muted">{NOT_IN_DOCUMENTS}</p>}
      <div className="field-values">
        {fields.map((field) => (
          <FieldItem
            key={field.id}
            field={field}
            analysis={analysis}
            grid={grid}
            readable={
              field.documentId !== null && readable.has(field.documentId)
            }
            onChanged={onChanged}
          />
        ))}
      </div>
    </div>
  );
}

function SummarySheet({
  data,
  analysis,
  tenderId,
  followUp,
  onChanged,
}: {
  tenderId: number;
  data: TenderAnalysis;
  analysis: Analysis;
  followUp: FollowUp;
  onChanged: (analysis: TenderAnalysis) => void;
}) {
  // A point the arguments already quote is not listed a second time.
  const quoted = new Set(analysis.decision?.obstacles.map((point) => point.quote).filter(Boolean));
  const shown: Analysis = {
    ...analysis,
    fields: analysis.fields.filter((field) => field.key !== "attention_points" || !quoted.has(field.quote)),
  };
  const groups = fieldsByKey(shown);
  const points = attentionPoints(analysis, data.grid);
  const toCheck = data.grid.flatMap((grid) => {
    const items = (groups.get(grid.key) ?? [])
      .map((field) => ({ field, reason: checkReason(field) }))
      // What the documents do not say is listed at the foot of its own part, never twice.
      .filter((item) => item.reason !== null && (item.field.state !== "NOT_INDICATED" || grid.section === "TECHNICAL"));
    // Several answers of a list on one line: they are read one by one in their tab.
    if (grid.multiple && items.length > 1) {
      const reasons = [...new Set(items.map((item) => item.reason))].join(", ");
      return [{ id: items[0].field.id, text: `${grid.label} (${items.length})`, reason: reasons }];
    }
    return items.map(({ field, reason }) => ({
      id: field.id,
      text: grid.multiple && field.value ? `${grid.label} : ${formatValue(grid.kind, field.value)}` : grid.label,
      reason,
    }));
  });
  const notAnalysed = analysis.documents.filter(
    (document) => !document.analysed,
  );
  const checks = analysis.decision?.checks.length ?? 0;
  const nothingLeft = checks === 0 && toCheck.length === 0 && notAnalysed.length === 0;


  const essential = (name: SummarySection) =>
    data.grid.filter((grid) => grid.section === name && !detailedElsewhere(grid, groups.get(grid.key) ?? []));

  const section = (name: SummarySection) => {
    const grids = essential(name);
    return (
      <>
        <div
          className={
            name === "AT_A_GLANCE" ? "field-grid glance" : "field-grid"
          }
        >
          {grids
            .filter((grid) => isFound(groups.get(grid.key) ?? []))
            .map((grid) => (
              <FieldGroup
                key={grid.key}
                grid={grid}
                analysis={shown}
                onChanged={onChanged}
              />
            ))}
        </div>
        <MissingFields
          grids={grids.filter((grid) => !isFound(groups.get(grid.key) ?? []))}
          analysis={analysis}
          onChanged={onChanged}
        />
      </>
    );
  };

  /** How many questions of a part found an answer in the documents. */
  const found = (name: SummarySection) => {
    const grids = essential(name);
    const answered = grids.filter((grid) =>
      (groups.get(grid.key) ?? []).some(
        (field) => field.state !== "NOT_INDICATED" || field.decision !== null,
      ),
    ).length;
    return `${answered} sur ${grids.length} renseignée${grids.length > 1 ? "s" : ""}`;
  };
  const risks =
    points.length + (analysis.decision?.obstacles.length ?? 0) + essential("ATTENTION").reduce((sum, grid) => sum + (isFound(groups.get(grid.key) ?? []) ? groups.get(grid.key)!.length : 0), 0);
  const plural = (count: number, word: string) =>
    `${count} ${word}${count > 1 ? "s" : ""}`;

  return (
    <div className="summary">

      <SubSteps
        label="Parties de la fiche IA"
        steps={[
          {
            id: "glance",
            label: "En un coup d'œil",
            tone: "accent",
            content: (
              <Block icon="eye" tone="accent" title="En un coup d'œil" count={found("AT_A_GLANCE")}>
                <Conclusion analysis={analysis} />
                {section("AT_A_GLANCE")}
                <Choice tenderId={tenderId} followUp={followUp} />
              </Block>
            ),
          },
          {
            id: "attention",
            label: "Atouts et risques",
            tone: "danger",
            content: (
              <Block
                icon="warning"
                tone="danger"
                title="Atouts et risques"
                count={
                  [
                    analysis.decision && plural(analysis.decision.strengths.length, "atout"),
                    risks > 0 ? plural(risks, "risque") : "aucun risque relevé",
                  ]
                    .filter(Boolean)
                    .join(" · ")
                }
              >
                <Arguments analysis={analysis} />
                {points.length > 0 && (
                  <ul className="attention">
                    {points.map((point) => (
                      <li key={point}>
                        <KeyValues text={point} />
                      </li>
                    ))}
                  </ul>
                )}
                {section("ATTENTION")}
                <p className="hint">
                  Pénalités et clauses environnementales : <a href="#rc-ccap">Analyse RC / CCAP</a>.
                </p>
              </Block>
            ),
          },
          {
            id: "check",
            label: "À régler",
            tone: nothingLeft ? "muted" : "warning",
            content: (
              <Block
                icon="warning"
                tone={nothingLeft ? "muted" : "warning"}
                title="À régler"
                count={nothingLeft ? "rien à signaler" : plural(checks + toCheck.length, "point")}
              >
                <ToSettle analysis={analysis} />
                {checks > 0 && (
                  <p className="hint">
                    Les questions à envoyer et leurs réponses se notent dans <a href="#cctp">CCTP et choix techniques</a>.
                  </p>
                )}
                {nothingLeft && <p className="muted">Rien à signaler.</p>}
                {(toCheck.length > 0 || notAnalysed.length > 0) && (
                  <div className="read-part">
                  <h4>À vérifier dans le DCE</h4>
                  <ul className="to-check">
                    {toCheck.map((item) => (
                      <li key={item.id}>
                        <strong>{item.text}</strong> : {item.reason}
                      </li>
                    ))}
                    {notAnalysed.length > 0 && (
                      <li>
                        <strong>
                          {notAnalysed.length} document{notAnalysed.length > 1 ? "s" : ""} non analysé
                          {notAnalysed.length > 1 ? "s" : ""}
                        </strong>{" "}
                        : une information « non indiquée » peut s&apos;y trouver.
                      </li>
                    )}
                  </ul>
                  </div>
                )}
              </Block>
            ),
          },
          {
            id: "requested",
            label: "Ce qui est demandé",
            tone: "accent",
            content: (
              <Block icon="file" tone="accent" title="Ce qui est demandé" count={found("REQUESTED")}>
                {section("REQUESTED")}
                <p className="hint">
                  Procédure, prix et variantes : <a href="#rc-ccap">Analyse RC / CCAP</a>. Normes et matériel :{" "}
                  <a href="#cctp">CCTP et choix techniques</a>.
                </p>
              </Block>
            ),
          },
          {
            id: "answer",
            label: "Pour répondre",
            tone: "success",
            content: (
              <Block icon="clipboard" tone="success" title="Pour répondre" count={found("TO_ANSWER")}>
                {section("TO_ANSWER")}
                <p className="hint">
                  Pièces à fournir, garanties, assurances et dépôt : <a href="#rc-ccap">Analyse RC / CCAP</a>.
                </p>
              </Block>
            ),
          },
        ]}
      />


    </div>
  );
}

/**
 * Summary sheet of the consultation file: state of the AI analysis, the
 * extracted information with their sources, and the human validation.
 */
export function AnalysisSection({
  tenderId,
  retained,
  followUp,
}: {
  tenderId: number;
  /** Within the criteria of the company: its file is analysed by itself once read. */
  retained: boolean;
  followUp: FollowUp;
}) {
  const loaded = useLoader(() => getTenderAnalysis(tenderId), String(tenderId));
  const dossiers = useLoader(() => getDossiers(tenderId), String(tenderId));
  // The analysis as returned by the last decision, until the next reload.
  const [saved, setSaved] = useState<TenderAnalysis | null>(null);
  const [starting, setStarting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The time shown with an analysis in progress, refreshed with the data.
  const [now, setNow] = useState(() => Date.now());
  const data = saved ?? loaded.data;
  const analysis = data?.latest ?? null;
  const latestDossier = dossiers.data?.[0] ?? null;
  const finishing = useFinishing(isAnalysing(data), analysis?.status === "DONE");
  const analysing =
    analysis?.status === "PENDING" || analysis?.status === "PROCESSING";
  // Not sent to the provider yet: can still be cancelled.
  const waiting =
    analysis?.status === "PENDING" || analysis?.status === "RETRY_WAITING";
  const reading =
    latestDossier?.status === "PENDING" ||
    latestDossier?.status === "PROCESSING";
  const { reload: reloadAnalysis } = loaded;
  const { reload: reloadDossiers } = dossiers;

  // Reading and analysis run in the background: refresh until they are over.
  useEffect(() => {
    if (!analysing && !reading) {
      return;
    }
    const timer = window.setInterval(() => {
      setSaved(null);
      setNow(Date.now());
      reloadAnalysis();
      reloadDossiers();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [analysing, reading, reloadAnalysis, reloadDossiers]);

  const start = async () => {
    if (!latestDossier) {
      return;
    }
    setStarting(true);
    setStartError(null);
    // Content already analysed is analysed again only on an explicit request (RM9).
    const force = analysis?.dossierId === latestDossier.id;
    try {
      await startAnalysis(latestDossier.id, force);
      setSaved(null);
      refreshData(String(tenderId));
    } catch (err) {
      setStartError(
        err instanceof Error ? err.message : "Impossible de lancer l'analyse.",
      );
    } finally {
      setStarting(false);
    }
  };

  const cancel = async () => {
    if (!analysis) {
      return;
    }
    setCancelling(true);
    setStartError(null);
    try {
      setSaved(await cancelAnalysis(analysis.id));
      refreshData(String(tenderId));
    } catch (err) {
      setStartError(
        err instanceof Error ? err.message : "Impossible d'annuler l'analyse.",
      );
    } finally {
      setCancelling(false);
    }
  };

  if (loaded.error) {
    return <p className="error">{loaded.error}</p>;
  }
  if (!data) {
    return <p className="muted">Chargement…</p>;
  }
  const readingNow =
    reading && latestDossier ? readingProgress(latestDossier) : null;
  const validate = async () => {
    setValidating(true);
    setError(null);
    try {
      if (analysis) {
        setSaved(await validateAnalysis(analysis.id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Validation impossible.");
    } finally {
      setValidating(false);
    }
  };
  const canStart = data.configured && latestDossier?.status === "DONE" && !analysing && !waiting;

  return (
    <div>
      {/* What acts on the whole sheet, at the top right of its block. */}
      {(canStart || analysis?.status === "DONE") && (
        <div className="analysis-toolbar">
          {analysis?.status === "DONE" &&
            (analysis.validatedBy ? (
              <span className="badge verified">
                Fiche validée par {analysis.validatedBy} le {formatDateTime(analysis.validatedAt)}
              </span>
            ) : (
              <>
                <span className="badge urgent">Analysée, non vérifiée</span>
                <button type="button" className="primary" onClick={validate} disabled={validating}>
                  Valider la fiche
                </button>
              </>
            ))}
          {canStart && (
            <button type="button" className={analysis && analysis.status !== "FAILED" ? "ai-button" : "primary ai-button"} onClick={start} disabled={starting}>
              <Icon name="sparkle" size={15} />
              {analysis?.status === "FAILED" ? "Reprendre l'analyse" : analysis ? "Relancer l'analyse" : "Lancer l'analyse"}
            </button>
          )}
          {canStart && <AiCostHint kinds={["DCE_SUMMARY"]} />}
          {analysis?.status === "DONE" && (
            <span
              className="toolbar-hint"
              title="✓ : extrait retrouvé dans le document ; l'interprétation reste à confirmer en le lisant."
              aria-label="✓ : extrait retrouvé dans le document ; l'interprétation reste à confirmer en le lisant."
            >
              <Icon name="info" size={16} />
            </span>
          )}
        </div>
      )}
      {error && <ActionError message={error} />}
      {!data.configured && (
        <p className="banner info">
          Analyse par IA indisponible :{" "}
          {data.unavailableReason ?? "aucun fournisseur d'IA n'est configuré."}{" "}
          Les documents déposés restent consultables.
        </p>
      )}

      {!latestDossier && (
        <p className="muted">
          Déposez le DCE ci-dessus pour obtenir la fiche de synthèse.
        </p>
      )}
      {readingNow && <ProgressBar {...readingNow} />}
      {reading && latestDossier && retained && data.configured && (
        <p className="hint">
          {latestDossier.autoAnalysis !== false
            ? "L'analyse partira toute seule 2 minutes après la lecture ; vous pourrez encore l'annuler. "
            : "Lancement automatique arrêté : vous lancerez l'analyse ici, une fois la lecture finie. "}
          <button
            type="button"
            className="link-button"
            onClick={async () => {
              setStartError(null);
              try {
                await allowAutoAnalysis(latestDossier.id, latestDossier.autoAnalysis === false);
                refreshData(String(tenderId));
              } catch (err) {
                setStartError(err instanceof Error ? err.message : "Changement impossible.");
              }
            }}
          >
            {latestDossier.autoAnalysis !== false ? "Ne pas lancer automatiquement" : "Relancer automatiquement"}
          </button>
        </p>
      )}

      {analysis && (
        <p className="analysis-meta">
          <span
            className={analysis.status === "FAILED" ? "badge urgent" : "badge"}
          >
            {ANALYSIS_STATUS_LABELS[analysis.status]}
          </span>{" "}
          Dossier version {analysis.dossierVersion}, analyse du{" "}
          {formatDateTime(analysis.createdAt)}
          {analysis.cost !== null && (
            <> — coût {formatCost(analysis.cost)}</>
          )}
          {data.history.length > 1 && (
            <span className="muted">
              {" "}
              ({data.history.length - 1} analyse
              {data.history.length > 2 ? "s" : ""} précédente
              {data.history.length > 2 ? "s" : ""} conservée
              {data.history.length > 2 ? "s" : ""})
            </span>
          )}
        </p>
      )}
      {(isAnalysing(data) || finishing) && <DceProgress data={data} finished={finishing} />}
      {analysis?.errorMessage && (
        <p className={analysis.status === "CANCELLED" ? "muted" : "error"}>
          {analysis.errorMessage}
        </p>
      )}
      {analysis?.status === "RETRY_WAITING" && analysis.nextAttemptAt && (
        <p className="hint">
          Tentative {analysis.attempts} échouée ; nouvelle tentative automatique
          après {formatDateTime(analysis.nextAttemptAt)}.
        </p>
      )}
      {waiting && (
        <div className="form-actions">
          {analysis?.nextAttemptAt &&
            new Date(analysis.nextAttemptAt).getTime() > now && (
              <button
                type="button"
                className="primary ai-button"
                onClick={async () => {
                  setStartError(null);
                  try {
                    setSaved(await sendAnalysisNow(analysis.id));
                    refreshData(String(tenderId));
                  } catch (err) {
                    setStartError(
                      err instanceof Error ? err.message : "Envoi impossible.",
                    );
                  }
                }}
              >
                <Icon name="sparkle" size={15} />
                Lancer maintenant
              </button>
            )}
          <button
            type="button"
            className="secondary"
            onClick={cancel}
            disabled={cancelling}
          >
            Annuler l&apos;analyse
          </button>
        </div>
      )}

      {canStart && analysis && analysis.dossierId !== latestDossier?.id && (
        <p className="hint">Une version plus récente du dossier a été déposée.</p>
      )}
      {startError && <ActionError message={startError} />}

      {analysis?.status === "DONE" && !finishing && (
        <SummarySheet
          data={data}
          analysis={analysis}
          tenderId={tenderId}
          followUp={followUp}
          onChanged={setSaved}
        />
      )}
    </div>
  );
}
