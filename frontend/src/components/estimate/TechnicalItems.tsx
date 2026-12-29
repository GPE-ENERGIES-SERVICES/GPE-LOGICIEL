"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { useAiRun } from "@/components/AiProgress";
import { Fold } from "@/components/Fold";
import { SourceMark } from "@/components/SourceMark";
import { ImportForm } from "@/components/estimate/EstimateEditor";
import { formatMoney, formatNumber } from "@/lib/estimate";
import { formatDateTime } from "@/lib/format";
import { refreshData, useLoader } from "@/lib/useLoader";
import { useQueue } from "@/lib/useQueue";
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

function Part({ title, count, children }: { title: string; count?: string; children: ReactNode }) {
  return (
    <Fold className="tech-part" title={title} count={count}>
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
    <Part title={title} count="DPGF à importer">
      <p className="muted">
        Les prestations viennent du DPGF : créez le chiffrage, puis importez-le.
        Les choix faits ici sont ceux que le chiffrage calcule.
      </p>
      {error && <p className="banner error">{error}</p>}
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
  // The fields start again from what the AI has just proposed.
  const [proposals, setProposals] = useState(0);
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
      setProposals((value) => value + 1);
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
      <Part title={title} count="DPGF à importer">
        <ImportForm estimate={estimate} onImported={changed} />
      </Part>
    );
  }
  const current = items.find((item) => item.id === selected) ?? items[0];
  const left = items.filter((item) => !item.technical.validatedAt);
  const studied = items.some((item) => item.technical.status !== null);

  return (
    <Part title={title} count={`${items.length} dont ${left.length} à valider`}>
      <p className="hint">
        Ce que vous allez poser pour chaque ligne du DPGF. Le coût (articles,
        main-d&apos;œuvre) se fait ensuite dans l&apos;étude du chiffrage.
      </p>
      {editable && (
        <>
          <div className="inline-form">
            <button
              type="button"
              className={studied ? "" : "primary"}
              disabled={busy || !aiAvailable}
              title={aiAvailable ? undefined : assistant.data?.message}
              onClick={propose}
            >
              {studied ? "Refaire l'étude avec l'IA" : "Étudier les prestations avec l'IA"}
            </button>
          </div>
          <p className="hint">
            L&apos;IA lit le DPGF, le CCTP, votre matériel retenu et vos choix
            ci-dessus : remplissez-les d&apos;abord. Ce que vous avez écrit ou
            validé n&apos;est jamais remplacé.
          </p>
        </>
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
      {error && <p className="banner error">{error}</p>}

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
          key={`${current.id}#${proposals}`}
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
  const [type, setType] = useState(solution.type ?? "");
  const [characteristics, setCharacteristics] = useState(solution.characteristics ?? "");
  const [method, setMethod] = useState(solution.method ?? "");
  const [status, setStatus] = useState<string>(solution.status ?? "");
  const [missing, setMissing] = useState(solution.missing.join("\n"));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enqueue = useQueue();
  const edit = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setDirty(true);
  };

  const act = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await enqueue(action);
      onChanged();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
      return false;
    }
  };
  /** Kept when a field is left, as everywhere on this page. */
  const save = async (nextStatus = status) => {
    setDirty(false);
    const saved = await act(() =>
      writeItemTechnical(item.id, {
        type: type.trim() || null,
        characteristics: characteristics.trim() || null,
        method: method.trim() || null,
        status: nextStatus || null,
        missing: missing
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
      }),
    );
    if (!saved) {
      setDirty(true);
    }
  };
  const leave = () => {
    if (dirty) {
      save();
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

      <h4>
        Solution retenue{" "}
        {solution.origin === "AI" && (
          <span className="ai-mark" title="Proposée par l'IA, à vérifier">
            IA
          </span>
        )}
      </h4>
      <div className="tech-solution">
        <label>
          Ce qu&apos;on pose
          <textarea
            rows={1}
            maxLength={300}
            value={type}
            disabled={!editable}
            onChange={(event) => edit(setType)(event.target.value)}
            onBlur={leave}
          />
        </label>
        <label>
          Caractéristiques techniques
          <textarea
            rows={2}
            value={characteristics}
            disabled={!editable}
            onChange={(event) => edit(setCharacteristics)(event.target.value)}
            onBlur={leave}
          />
        </label>
        <label>
          Comment on le pose
          <textarea
            rows={2}
            value={method}
            disabled={!editable}
            onChange={(event) => edit(setMethod)(event.target.value)}
            onBlur={leave}
          />
        </label>
        <label>
          Reste à confirmer (un point par ligne)
          <textarea
            rows={1}
            value={missing}
            disabled={!editable}
            onChange={(event) => edit(setMissing)(event.target.value)}
            onBlur={leave}
          />
        </label>
        <label>
          État
          <select
            value={status}
            disabled={!editable}
            onChange={(event) => {
              setStatus(event.target.value);
              save(event.target.value);
            }}
          >
            <option value="">Non étudiée</option>
            {Object.entries(STATUS_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && <p className="banner error">{error}</p>}
      <div className="form-actions">
        {editable && !solution.validatedAt && (
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              if (await act(() => validateItemTechnical(item.id))) {
                onValidated();
              }
              setBusy(false);
            }}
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
