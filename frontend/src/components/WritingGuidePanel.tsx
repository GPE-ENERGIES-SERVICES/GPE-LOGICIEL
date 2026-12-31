"use client";

import Link from "next/link";
import { useState } from "react";

import { Icon } from "@/components/Icon";
import { ActionError } from "@/components/ActionError";
import { AiCostHint } from "@/components/AiProgress";
import { GuideNote } from "@/components/GuideNote";
import { GuidePart } from "@/components/GuidePart";
import { SettingsCard } from "@/components/PageNav";
import { ProgressBar } from "@/components/ProgressBar";
import { formatDate } from "@/lib/format";
import { useFinishing } from "@/lib/useFinishing";
import { correctMemoirGuide, updateMemoirGuide } from "@/services/memoirApi";
import type { GuideTheme, MemoirGuideStatus, WritingGuide } from "@/types/memoir";

const lines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** The writing guide of a domain: what the AI learned from the former memoirs, every part changed by GPE as it wants. */
export function WritingGuidePanel({
  domain,
  progress,
  onChange,
}: {
  domain: MemoirGuideStatus["domains"][number];
  progress: MemoirGuideStatus["progress"];
  onChange: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const finishing = useFinishing(progress.running, !progress.error);
  const { guide, activityCode: code } = domain;

  const change = async (part: Partial<WritingGuide>) => {
    if (guide) {
      await correctMemoirGuide(code, { ...guide, ...part });
      onChange();
    }
  };

  const changeTheme = (changed: GuideTheme) =>
    change({ themes: guide?.themes.map((theme) => (theme.theme === changed.theme ? changed : theme)) });

  return (
    <>
      <SettingsCard
        title="Mémoires lus"
        lead={
          <>
            L&apos;IA tire ce guide des mémoires de la <Link href="/memoirs/library">bibliothèque</Link>, lus une seule fois.
          </>
        }
      >
        {(error || progress.error) && !progress.running && <ActionError message={error ?? progress.error} />}
        <p>
          {domain.memoirs} mémoire{domain.memoirs > 1 ? "s" : ""}
          {domain.builtAt && ` · lus le ${formatDate(domain.builtAt)}`}
          {domain.correctedAt && ` · corrigé par ${domain.correctedBy} le ${formatDate(domain.correctedAt)}`}
          {domain.upToDate && <span className="badge verified">À jour</span>}
        </p>
        {(progress.running || finishing) && (
          <ProgressBar
            value={finishing ? 1 : progress.done / Math.max(1, progress.total)}
            label={finishing ? "Guide à jour" : `L'IA lit les mémoires et complète le guide : étape ${progress.done} / ${progress.total}`}
          />
        )}
        {!domain.upToDate && (
          <div className="form-actions">
            <button
              type="button"
              className="primary ai-button"
              disabled={progress.running}
              aria-busy={progress.running}
              onClick={async () => {
                setError(null);
                try {
                  await updateMemoirGuide();
                  onChange();
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Mise à jour impossible.");
                }
              }}
            >
              <Icon name="sparkle" size={15} />
              {progress.running
                ? "Lecture en cours…"
                : domain.toRead > 0
                  ? `Lire les nouveaux mémoires (${domain.toRead})`
                  : "Refaire le guide sans les mémoires retirés"}
            </button>
            <AiCostHint kinds={["MEMOIR_DIGEST", "MEMOIR_GUIDE"]} />
          </div>
        )}
      </SettingsCard>

      <SettingsCard title="Consignes générales" lead="Valables dans toutes les sections ; l'IA les suit en priorité.">
        <GuideNote code={code} rows={8} />
      </SettingsCard>

      {guide && (
        <>
          <SettingsCard title="Ton">
            <GuidePart
              fields={[{ name: "ton", label: "Ton", value: guide.ton, rows: 6, maxLength: 4000, required: true }]}
              onSave={(values) => change({ ton: values.ton })}
            >
              <p>{guide.ton}</p>
            </GuidePart>
          </SettingsCard>
          <SettingsCard title="Plan habituel">
            <GuidePart
              fields={[{ name: "plan", label: "Plan", value: guide.plan_habituel.join("\n"), rows: 20 }]}
              hint="Un titre par ligne."
              onSave={(values) => change({ plan_habituel: lines(values.plan) })}
            >
              <p className="description">{guide.plan_habituel.join("\n")}</p>
            </GuidePart>
          </SettingsCard>
          {guide.themes.map((theme) => (
            <details key={theme.theme} className="card fold">
              <summary>
                <span className="fold-title">{theme.theme}</span>
                <span className="fold-count">
                  {theme.a_dire.length} point{theme.a_dire.length > 1 ? "s" : ""}
                </span>
              </summary>
              <div className="fold-body">
                <GuidePart
                  fields={[
                    { name: "dire", label: "Ce que GPE dit", value: theme.a_dire.join("\n"), rows: 12 },
                    { name: "phrases", label: "Phrases types", value: theme.formulations.join("\n"), rows: 6 },
                    { name: "structure", label: "Présentation", value: theme.structure, rows: 3, maxLength: 2000 },
                  ]}
                  hint="Un point ou une phrase par ligne."
                  onSave={(values) =>
                    changeTheme({
                      theme: theme.theme,
                      a_dire: lines(values.dire),
                      formulations: lines(values.phrases),
                      structure: values.structure,
                    })
                  }
                >
                  <h4>Ce que GPE dit</h4>
                  <ul>
                    {theme.a_dire.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  {theme.formulations.length > 0 && <h4>Phrases types</h4>}
                  {theme.formulations.map((line) => (
                    <p key={line} className="muted">
                      « {line} »
                    </p>
                  ))}
                  {theme.structure && (
                    <>
                      <h4>Présentation</h4>
                      <p>{theme.structure}</p>
                    </>
                  )}
                </GuidePart>
              </div>
            </details>
          ))}
        </>
      )}
    </>
  );
}
