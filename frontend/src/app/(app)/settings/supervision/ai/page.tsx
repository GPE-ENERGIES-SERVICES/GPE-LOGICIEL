"use client";

import Link from "next/link";
import { Suspense } from "react";

import { PageHead } from "@/components/PageNav";
import { AiBudgetCard, AiHealth, AiUsagePanel } from "@/components/supervision/AiUsage";
import { useLoader } from "@/lib/useLoader";
import { useUrlParams } from "@/lib/useUrlParams";
import { getAiUsage } from "@/services/aiUsageApi";

const VIEWS = ["services", "people", "tenders", "history"] as const;
type View = (typeof VIEWS)[number];

/** What the AI spends, by service, by person, by tender and call by call; the view stays in the URL. */
function AiConsumption() {
  const [params, navigate] = useUrlParams();
  const usage = useLoader(() => getAiUsage(), "supervision-ai-usage");
  const asked = params.get("view") as View | null;
  const view: View = asked && VIEWS.includes(asked) ? asked : "services";
  const status = params.get("status") ?? "";

  return (
    <>
      <PageHead
        title="Consommation IA"
        lead={
          <>
            Ce que coûtent les analyses par IA. Le fournisseur et les limites se règlent dans{" "}
            <Link href="/settings/ai">Paramètres › Intelligence artificielle</Link>.
          </>
        }
      />
      {usage.error && <p className="banner error">{usage.error}</p>}
      <div className="supervision-status">
        <AiHealth overview={usage.data} onShowErrors={() => navigate({ view: "history", status: "FAILED" })} />
      </div>
      <div className="stats">
        <AiBudgetCard overview={usage.data} />
      </div>
      {usage.data && (
        <AiUsagePanel
          overview={usage.data}
          view={view}
          historyStatus={status}
          onView={(next) => navigate({ view: next, status: null })}
        />
      )}
    </>
  );
}

export default function AiConsumptionPage() {
  return (
    <Suspense>
      <AiConsumption />
    </Suspense>
  );
}
