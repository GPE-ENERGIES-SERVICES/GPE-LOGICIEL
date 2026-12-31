"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { Icon } from "@/components/Icon";
import { ActionError } from "@/components/ActionError";
import { useAiRun } from "@/components/AiProgress";
import { Fold } from "@/components/Fold";
import { ReadText } from "@/components/ReadText";
import { FormDialog } from "@/components/settings/FormDialog";
import { SourceMark } from "@/components/SourceMark";
import { ImportForm } from "@/components/estimate/EstimateEditor";
import { formatMoney, formatNumber } from "@/lib/estimate";
import { formatDateTime } from "@/lib/format";
import { refreshData, useLoader } from "@/lib/useLoader";
import {
  createEstimate,
  getAssistant,
  getEstimate,
  getEstimates,
  proposeTechnicalSolutions,
  validateItemTechnical,
  writeItemTechnical,
} from "@/services/estimateApi";
import type { EstimateItem, TechnicalStatus } from "@/types/estimate";
import { sourceHref } from "@/lib/source";

const STATUS_LABELS: Record<TechnicalStatus, string> = {
  COMPLETE: "Complète",
  TO_CONFIRM: "À confirmer",
  INSUFFICIENT: "Insuffisante",
};

function StatusText({ item }: { item: EstimateItem }) {
  const { status, validatedAt } = item.technical;
  if (validatedAt) {
    return <span className="badge verified">Validée</span>;
  }
  return (
    <span className={status === "INSUFFICIENT" ? "badge urgent" : undefined}>
      {status ? STATUS_LABELS[status] : "Non étudiée"}
    </span>
  );
}

function Part({ title, count, todo, children }: { title: string; count?: string; todo?: boolean; children: ReactNode }) {
  return (
    <Fold className={todo ? "tech-part todo" : "tech-part"} group="tech-part" title={title} count={count}>
      {children}
    </Fold>
  );
}

/**
 * The lines of the price schedule of a tender, studied one by one: what the
 * documents say and the technical solution retained. They are the items of the
 * draft estimate: what is decided here is what the estimate prices, in its tab.
 */
export function TechnicalItems({ tenderId, title }: { tenderId: number; title: string }) {
  const list = useLoader(() => getEstimates(tenderId), String(tenderId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!list.data) {
    return (
      <Part title={title}>
        {list.error ? <p className="banner error">{list.error}</p> : <p className="muted">Chargement…</p>}
      </Part>
    );
  }
  const draft = list.data
    .filter((estimate) => estimate.status === "DRAFT")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  if (draft) {
    return <ItemsWorkspace estimateId={draft.id} tenderId={tenderId} title={title} />;
  }
  if (list.data.length > 0) {
    return (
      <Part title={title} count="chiffrage validé">
        <p className="muted">
          Pour changer ses choix techniques, créez une nouvelle version du
          chiffrage dans l&apos;onglet « Étude du chiffrage ».
        </p>
      </Part>
    );
  }
  return (
    <Part title={title} count="DPGF à importer" todo>
      <p className="muted">
        Les prestations viennent du DPGF : créez le chiffrage, puis importez-le.
        Les choix faits ici sont ceux que le chiffrage calcule.
      </p>
      {error && <ActionError message={error} />}
      <button
        type="button"
        className="primary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await createEstimate(tenderId, {
              label: null,
              vatRate: null,
              coefficients: {},
            });
            refreshData(String(tenderId));
          } catch (err) {
            setError(
              err instanceof Error ? err.message : "Création impossible.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        Créer le chiffrage
      </button>
    </Part>
  );
}

function ItemsWorkspace({
  estimateId,
  tenderId,
  title,
}: {
  estimateId: number;
  tenderId: number;
  title: string;
}) {
  const loaded = useLoader(() => getEstimate(estimateId), String(estimateId));
  const assistant = useLoader(() => getAssistant(), "assistant");
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; notSent: string[] } | null>(null);
  const solutionsAi = useAiRun(
    "ESTIMATE_TECHNICAL",
    "L'IA étudie chaque prestation à partir du DPGF et du DCE…",
  );
  const estimate = loaded.data;

  if (!estimate) {
    return (
      <Part title={title}>
        {loaded.error ? <p className="banner error">{loaded.error}</p> : <p className="muted">Chargement…</p>}
      </Part>
    );
  }
  const editable = estimate.status === "DRAFT";
  const aiAvailable = editable && assistant.data?.available === true;
  // The tab of the estimate shows the same data: it is read again at once.
  const changed = () => {
    refreshData(String(estimateId), String(tenderId));
  };
  const propose = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { proposed, notSent } = await solutionsAi.track(() => proposeTechnicalSolutions(estimate.id));
      setNotice({ text: `${proposed} solution(s) proposée(s), à vérifier.`, notSent });
      changed();
    } catch (err) {
      setError(err instanceof Error ? err.message : "L'étude n'a pas abouti.");
    } finally {
      setBusy(false);
    }
  };

  const items = estimate.items.filter((item) => item.priceMode !== "TEXT");
  if (items.length === 0) {
    return (
      <Part title={title} count="DPGF à importer" todo>
        <ImportForm estimate={estimate} onImported={changed} />
      </Part>
    );
  }
  const current = items.find((item) => item.id === selected) ?? items[0];
  const left = items.filter((item) => !item.technical.validatedAt);
  const studied = items.some((item) => item.technical.status !== null);

  return (
    <Part title={title} count={left.length > 0 ? `${left.length} à valider sur ${items.length}` : `${items.length} validée${items.length > 1 ? "s" : ""}`} todo={left.length > 0}>
      {editable && (
        <div className="card-head">
          <span className="muted">
            L&apos;IA lit le DPGF, le CCTP et votre matériel retenu. Ce que vous avez écrit ou validé n&apos;est jamais remplacé.
          </span>
          <button
            type="button"
            className={studied ? "ai-button" : "primary ai-button"}
            disabled={busy || !aiAvailable}
            title={aiAvailable ? undefined : assistant.data?.message}
            onClick={propose}
          >
            <Icon name="sparkle" size={15} />
            {studied ? "Refaire l'étude avec l'IA" : "Étudier les prestations avec l'IA"}
          </button>
        </div>
      )}
      {solutionsAi.view}
      {notice && (
        <div className="banner info">
          {notice.text}
          {notice.notSent.length > 0 && (
            <Fold title={`${notice.notSent.length} document(s) non relu(s), trop longs pour cette étude`}>
              <ul>
                {notice.notSent.map((name) => (
                  <li key={name}>{name.replace(/^.*\//, "")}</li>
                ))}
              </ul>
            </Fold>
          )}
        </div>
      )}
      {error && <ActionError message={error} />}

      <div className="tech-items">
        <ul className="tech-items-list" aria-label="Prestations du DPGF">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                aria-current={item.id === current.id ? "true" : undefined}
                onClick={() => setSelected(item.id)}
              >
                <span className="tech-item-name">
                  {item.reference && <strong>{item.reference} </strong>}
                  {item.designation}
                </span>
                <span className="tech-item-meta">
                  {item.quantity !== null ? formatNumber(item.quantity) : "–"}{" "}
                  {item.unit ?? ""} · <StatusText item={item} />
                </span>
              </button>
            </li>
          ))}
        </ul>
        <ItemDetail
          key={current.id}
          item={current}
          estimateId={estimate.id}
          editable={editable}
          onChanged={changed}
          onValidated={() => {
            // The next line to look at, after this one then from the top.
            const index = items.indexOf(current);
            const next = [...items.slice(index + 1), ...items.slice(0, index)].find(
              (item) => !item.technical.validatedAt,
            );
            if (next) {
              setSelected(next.id);
            }
          }}
        />
      </div>
    </Part>
  );
}

function ItemDetail({
  item,
  estimateId,
  editable,
  onChanged,
  onValidated,
}: {
  item: EstimateItem;
  estimateId: number;
  editable: boolean;
  onChanged: () => void;
  onValidated: () => void;
}) {
  const solution = item.technical;
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validate = async () => {
    setBusy(true);
    setError(null);
    try {
      await validateItemTechnical(item.id);
      onChanged();
      onValidated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Validation impossible.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      className="tech-item-detail"
      aria-label={`Prestation ${item.designation}`}
    >
      <h3>
        {item.reference && `${item.reference} · `}
        {item.designation}
      </h3>
      <p className="muted">
        {item.quantity !== null
          ? formatNumber(item.quantity)
          : "Quantité non indiquée"}{" "}
        {item.unit ?? ""}
        {item.chapter && ` · ${item.chapter}`}
        {item.sourceRow !== null &&
          ` · ligne ${item.sourceRow}${item.sourceSheet ? ` de « ${item.sourceSheet} »` : ""}`}
      </p>

      <h4>Ce que disent les documents</h4>
      {solution.facts.length === 0 ? (
        <p className="muted">
          Aucune information sourcée : la désignation du DPGF seule.
        </p>
      ) : (
        <ul>
          {solution.facts.map((fact) => (
            <li key={`${fact.text}#${fact.page}`}>
              {fact.text}{" "}
              {fact.fileName && (
                // shortcut: linked without checking the piece has a PDF; a piece that has none opens an error.
                <SourceMark
                  name={fact.fileName}
                  page={fact.page}
                  href={fact.documentId !== null && fact.page ? sourceHref(fact.documentId, fact.page, fact.quote) : null}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="card-head">
        <h4>Solution retenue</h4>
        {editable && (
          <button type="button" onClick={() => setEditing(true)}>
            Modifier
          </button>
        )}
      </div>
      <dl className="facts rows">
        {[
          ["Ce qu'on pose", solution.type],
          ["Caractéristiques", solution.characteristics],
          ["Comment on le pose", solution.method],
          ["Reste à confirmer", solution.missing.join("\n")],
        ].map(([label, text]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{text ? <ReadText text={text} /> : <span className="muted">—</span>}</dd>
          </div>
        ))}
        <div>
          <dt>État</dt>
          <dd>
            <StatusText item={item} />
          </dd>
        </div>
      </dl>
      {editing && (
        <FormDialog
          title={`${item.reference ? `${item.reference} · ` : ""}${item.designation}`}
          wide
          onClose={() => setEditing(false)}
          onSave={async (form) => {
            const text = (name: string) => String(form.get(name) ?? "").trim() || null;
            await writeItemTechnical(item.id, {
              type: text("type"),
              characteristics: text("characteristics"),
              method: text("method"),
              status: text("status"),
              missing: (text("missing") ?? "")
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean),
            });
            onChanged();
          }}
        >
          <label className="wide">
            Ce qu&apos;on pose
            <input name="type" maxLength={300} defaultValue={solution.type ?? ""} />
          </label>
          <label className="wide">
            Caractéristiques
            <textarea name="characteristics" rows={2} defaultValue={solution.characteristics ?? ""} />
          </label>
          <label className="wide">
            Comment on le pose
            <textarea name="method" rows={2} defaultValue={solution.method ?? ""} />
          </label>
          <label className="wide">
            Reste à confirmer (un point par ligne)
            <textarea name="missing" rows={1} defaultValue={solution.missing.join("\n")} />
          </label>
          <label>
            État
            <select name="status" defaultValue={solution.status ?? ""}>
              <option value="">Non étudiée</option>
              {Object.entries(STATUS_LABELS).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </FormDialog>
      )}
      {error && <ActionError message={error} />}
      <div className="form-actions">
        {editable && !solution.validatedAt && (
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={validate}
          >
            Valider et passer à la suivante
          </button>
        )}
        {solution.validatedAt && (
          <span className="hint">
            Validée par {solution.validatedBy} le {formatDateTime(solution.validatedAt)}.
          </span>
        )}
        <span className="hint">
          {item.components.length === 0
            ? "Pas encore de coût. "
            : `Coût : ${item.components.length} ressource(s)${item.unitPrice !== null ? `, ${formatMoney(item.unitPrice)} HT l'unité` : ""}. `}
          <Link href={`/estimates/${estimateId}`}>Ouvrir le chiffrage</Link>
        </span>
      </div>
    </section>
  );
}
