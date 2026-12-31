"use client";

import { DceProgress, isAnalysing } from "@/components/analysis/DceProgress";
import { KeyValues, PartTitle, type Tone } from "@/components/analysis/PartTitle";
import { Icon, type IconName } from "@/components/Icon";
import { usePaged } from "@/components/Pager";
import { SubSteps } from "@/components/SubSteps";
import { useFinishing } from "@/lib/useFinishing";
import { refreshData, useLoader } from "@/lib/useLoader";
import { getCctpAnalysis, getRcCcapAnalysis } from "@/services/specialAnalysisApi";
import { FieldCheck } from "@/components/analysis/FieldItem";
import type { ReadPart, ReadPoint, ReadSource } from "@/types/specialAnalysis";

const LEVELS = {
  HIGH: { label: "Fort", className: "badge critical" },
  MEDIUM: { label: "Moyen", className: "badge urgent" },
  LOW: { label: "Faible", className: "badge" },
} as const;

/** Before the analysis: the tabs are filled by the same run as the fiche IA. */
function NotAnalysed() {
  return (
    <p className="banner info">
      Pas encore d&apos;analyse. Lancez l&apos;analyse depuis la <a href="#fiche">fiche IA</a> : un seul lancement lit
      le DCE et remplit la fiche, le RC / CCAP et le CCTP.
    </p>
  );
}

/** A tab with nothing read in the DCE. */
function Empty() {
  return <p className="muted">Rien de relevé dans le DCE pour cette partie.</p>;
}

function Source({ source }: { source: ReadSource | null }) {
  return source ? (
    <FieldCheck
      field={source.field}
      analysis={source.analysis}
      grid={source.grid}
      readable={source.readable}
      onChanged={() => refreshData(String(source.tenderId))}
    />
  ) : null;
}

function Points({ points }: { points: ReadPoint[] }) {
  if (points.length === 0) {
    return <Empty />;
  }
  // A label is written once, then the list of what was read under it.
  const groups = [...Map.groupBy(points, (point) => `${point.level ?? ""}#${point.label}`).values()];
  return (
    <dl className="read-points">
      {groups.map(([first, ...others]) => (
        <div key={`${first.level}#${first.label}`}>
          <dt>
            {first.level && <span className={LEVELS[first.level].className}>{LEVELS[first.level].label}</span>}
            {first.label}
          </dt>
          <dd>
            {others.length === 0 ? (
              <>
                <KeyValues text={first.text} /> <Source source={first.source} />
              </>
            ) : (
              <ul>
                {[first, ...others].map((point, index) => (
                  <li key={index}>
                    <KeyValues text={point.text} /> <Source source={point.source} />
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** A part read in the DCE, folded by a click on its title: a solid band of its colour, with what it holds on the right. */
export function Block({
  icon,
  tone,
  title,
  count,
  children,
}: {
  icon: IconName;
  tone: Tone;
  title: string;
  count?: string;
  children: React.ReactNode;
}) {
  return (
    <details className={`read-block tone-${tone}`} open>
      <summary className="read-band">
        <PartTitle icon={icon} tone={tone}>
          {title}
        </PartTitle>
        {count && <span className="read-count">{count}</span>}
        <span className="read-chevron" aria-hidden="true">
          <Icon name="chevronDown" size={14} />
        </span>
      </summary>
      <div className="read-body">{children}</div>
    </details>
  );
}

function Parts({ parts }: { parts: ReadPart[] }) {
  if (parts.length === 0) {
    return <Empty />;
  }
  return parts.map((part) => (
    <div key={part.title} className="read-part">
      <h4>{part.title}</h4>
      <Points points={part.points} />
    </div>
  ));
}

/** The RC (how to answer) then the CCAP (what the contract costs), read for the costing. */
export function RcCcapSection({ tenderId }: { tenderId: number }) {
  const { data, error } = useLoader(() => getRcCcapAnalysis(tenderId), String(tenderId));
  const running = isAnalysing(data?.analysis ?? null);
  const finishing = useFinishing(running, data?.analysis.latest?.status === "DONE");
  if (error) {
    return <p className="error">{error}</p>;
  }
  if (!data) {
    return <p className="muted">Chargement…</p>;
  }
  if (running || finishing) {
    return <DceProgress data={data.analysis} finished={finishing} />;
  }
  if (!data.done) {
    return <NotAnalysed />;
  }
  return (
    <SubSteps
      label="Parties de l'analyse RC / CCAP"
      steps={[
        {
          id: "rc",
          label: "Règlement de consultation (RC)",
          tone: "accent",
          content: (
            <Block icon="clipboard" tone="accent" title="Règlement de consultation (RC)">
              <Parts parts={data.rc} />
            </Block>
          ),
        },
        {
          id: "ccap",
          label: "Clauses administratives (CCAP)",
          tone: "warning",
          content: (
            <Block icon="file" tone="warning" title="Clauses administratives (CCAP)">
              <Parts parts={data.ccap} />
            </Block>
          ),
        },
      ]}
    />
  );
}

/** The CCTP read for the costing: equipment, choices imposed, power, site, what to watch, then the choices of GPE. */
export function CctpSection({ tenderId, choices }: { tenderId: number; choices?: React.ReactNode }) {
  const { data, error } = useLoader(() => getCctpAnalysis(tenderId), String(tenderId));
  const pagedEquipment = usePaged(data?.equipment ?? [], "Pages du matériel");
  const pagedPower = usePaged(data?.power ?? [], "Pages des puissances");
  const running = isAnalysing(data?.analysis ?? null);
  const finishing = useFinishing(running, data?.analysis.latest?.status === "DONE");
  if (error) {
    return <p className="error">{error}</p>;
  }
  if (!data) {
    return <p className="muted">Chargement…</p>;
  }
  if (running || finishing) {
    return <DceProgress data={data.analysis} finished={finishing} />;
  }
  const ownChoices = choices && (
    <Block icon="star" tone="success" title="Nos choix techniques (décision GPE)">
      {choices}
    </Block>
  );
  if (!data.done) {
    return (
      <>
        <NotAnalysed />
        {ownChoices}
      </>
    );
  }
  return (
    <SubSteps
      label="Parties de l'analyse du CCTP"
      steps={[
        {
          id: "materiel",
          label: "Liste du matériel",
          tone: "accent",
          content: (
            <Block icon="tag" tone="accent" title="Liste du matériel">
              {data.equipment.length === 0 ? (
                <Empty />
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Désignation</th>
                      <th>Exigence du CCTP</th>
                      <th className="number">Quantité</th>
                      <th>Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedEquipment.rows.map((line, index) => (
                      <tr key={index}>
                        <td>
                          {line.designation !== pagedEquipment.rows[index - 1]?.designation && <strong>{line.designation}</strong>}
                        </td>
                        <td>{line.requirement ?? <span className="muted">Libre</span>}</td>
                        <td className="number nowrap">
                          <Source source={line.quantitySource ?? null} /> {line.quantity ?? "—"}
                        </td>
                        <td>
                          <Source source={line.source} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {pagedEquipment.pager}
            </Block>
          ),
        },
        {
          id: "imposes",
          label: "Choix imposés",
          tone: "accent",
          content: (
            <Block icon="settings" tone="accent" title="Choix techniques imposés">
              <Points points={data.choices} />
            </Block>
          ),
        },
        {
          id: "puissance",
          label: "Analyse de puissance",
          tone: "success",
          content: (
            <Block icon="calculator" tone="success" title="Analyse de puissance">
              {data.power.length === 0 ? (
                <Empty />
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Poste</th>
                      <th className="number">Puissance</th>
                      <th>Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedPower.rows.map((line, index) => (
                      <tr key={index}>
                        <td>{line.item !== pagedPower.rows[index - 1]?.item && line.item}</td>
                        <td className="number nowrap">
                          <strong>{line.power}</strong>
                        </td>
                        <td>
                          <Source source={line.source} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {pagedPower.pager}
              {data.totalPower && (
                <p className="read-total">
                  Total : <KeyValues text={data.totalPower} />
                </p>
              )}
            </Block>
          ),
        },
        {
          id: "chantier",
          label: "Analyse du chantier",
          tone: "muted",
          content: (
            <Block icon="building" tone="muted" title="Analyse du chantier">
              <Points points={data.site} />
            </Block>
          ),
        },
        {
          id: "vigilance",
          label: "Points de vigilance",
          tone: "danger",
          content: (
            <Block icon="warning" tone="danger" title="Points de vigilance">
              <Points points={data.vigilance} />
            </Block>
          ),
        },
        ...(choices
          ? [
              {
                id: "choix",
                label: "Nos choix techniques",
                tone: "success" as const,
                content: ownChoices,
              },
            ]
          : []),
      ]}
    />
  );
}
