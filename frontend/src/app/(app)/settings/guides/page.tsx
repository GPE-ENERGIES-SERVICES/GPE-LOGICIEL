"use client";

import { useEffect } from "react";

import { CostReferences } from "@/components/CostReferences";
import { useSeesCosts } from "@/components/CostsOnly";
import { GuideNote } from "@/components/GuideNote";
import { PageHead, SettingsCard } from "@/components/PageNav";
import { Tabs } from "@/components/Tabs";
import { WritingGuidePanel } from "@/components/WritingGuidePanel";
import { ACTIVITY_LABELS } from "@/lib/format";
import { useLoader } from "@/lib/useLoader";
import { getMemoirGuide } from "@/services/memoirApi";

/** Every guide the AI follows: the equipment, then one per domain of the former memoirs. */
export default function GuidesPage() {
  const guide = useLoader(() => getMemoirGuide(), "memoir-guide");
  const status = guide.data;
  const running = status?.progress.running ?? false;
  const seesCosts = useSeesCosts();

  // The reading runs in the background: its progress is read again until it ends.
  useEffect(() => {
    if (!running) {
      return;
    }
    const timer = window.setTimeout(guide.reload, 3000);
    return () => window.clearTimeout(timer);
  }, [running, status, guide.reload]);

  return (
    <>
      <PageHead
        title="Guides de l'IA"
        lead="Ce que l'IA suit pour travailler comme GPE. Modifiez, puis « Mettre à jour » : elle en tient compte aussitôt, sans frais."
      />
      {guide.error && <p className="banner error">{guide.error}</p>}
      <Tabs
        label="Guides"
        tabs={[
          {
            id: "materiel",
            label: "Matériel",
            content: (
              <SettingsCard
                title="Ce que GPE pose d'habitude"
                lead="Pour proposer le matériel d'un chiffrage quand le DCE n'impose rien, toujours à confirmer."
              >
                <GuideNote code="EQUIPMENT" rows={24} />
              </SettingsCard>
            ),
          },
          ...(seesCosts
            ? [
                {
                  id: "chiffrage",
                  label: "Chiffrage",
                  content: (
                    <>
                      <SettingsCard
                        title="Comment GPE chiffre"
                        lead="Ce que chaque prix comprend et ce qu'on oublie souvent. Une ligne avec un montant, un taux ou une marge reste ici : elle n'est jamais envoyée à l'IA."
                      >
                        <GuideNote code="PRICING" rows={24} />
                      </SettingsCard>
                      <SettingsCard
                        title="Coûts habituels"
                        lead="Calculés par le logiciel sur les devis de la bibliothèque de prix. Thomas s'en sert pour chiffrer ; ils se mettent à jour à chaque devis ajouté."
                      >
                        <CostReferences />
                      </SettingsCard>
                    </>
                  ),
                },
              ]
            : []),
          ...(status?.domains ?? []).map((domain) => ({
            id: `memoires-${domain.activityCode.toLowerCase()}`,
            label: `Mémoires ${ACTIVITY_LABELS[domain.activityCode] ?? "sans domaine"}`,
            content: <WritingGuidePanel key={domain.activityCode} domain={domain} progress={status!.progress} onChange={guide.reload} />,
          })),
        ]}
      />
    </>
  );
}
