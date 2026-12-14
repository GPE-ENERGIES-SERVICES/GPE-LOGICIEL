"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { CollectStatus } from "@/components/CollectStatus";
import { Icon } from "@/components/Icon";
import { PageHead } from "@/components/PageNav";
import { CollectButton } from "@/components/settings/CollectButton";
import { AiBudgetCard, AiHealth } from "@/components/supervision/AiUsage";
import { formatCost } from "@/lib/aiServices";
import { useLoader } from "@/lib/useLoader";
import { getAiUsage } from "@/services/aiUsageApi";
import { getDuplicateGroups } from "@/services/duplicateApi";
import { getTenderCounts } from "@/services/tenderApi";

/** Consultations published since yesterday. */
const RECENT_QUERY = "publishedWithinDays=1";

/**
 * The state of the software at a glance: the collect and the AI are running,
 * what the AI costs, the new consultations and the duplicates to decide.
 */
export default function SupervisionOverviewPage() {
  const router = useRouter();
  // shortcut: the counts read again what the other pages read; one more small request each.
  const duplicates = useLoader(() => getDuplicateGroups(), "supervision-duplicates");
  const recent = useLoader(() => getTenderCounts(RECENT_QUERY), "supervision-recent");
  const usage = useLoader(() => getAiUsage(), "supervision-ai-usage");

  const duplicateCount = duplicates.data?.length ?? 0;
  const newCount = recent.data ? recent.data.ALL + recent.data.FILTERED_OUT : undefined;
  const finished = usage.data?.perTender.finished;
  const ongoing = usage.data?.perTender.ongoing;
  const error = [recent, usage, duplicates].find((loader) => loader.error)?.error;

  return (
    <>
      <PageHead title="Vue d'ensemble" lead="L'état du logiciel aujourd'hui. Les réglages sont dans Paramètres.">
        <CollectButton />
      </PageHead>
      <div className="supervision-status">
        <CollectStatus />
        <AiHealth overview={usage.data} onShowErrors={() => router.push("/supervision/ai?view=history&status=FAILED")} />
      </div>
      {error && <p className="banner error">{error}</p>}
      <div className="stats">
        <AiBudgetCard overview={usage.data} />
        <Link href="/supervision/ai?view=tenders" className="card stat tone-violet">
          <span className="stat-head">
            <Icon name="file" size={18} />
            <strong>{finished ? formatCost(finished.average) : "–"}</strong>
          </span>
          <span>coût IA moyen complet par AO terminé</span>
          {finished && ongoing && (
            <span className="small muted">
              {finished.tenders} AO terminé{finished.tenders > 1 ? "s" : ""} · {ongoing.tenders} en cours (
              {formatCost(ongoing.average)}, provisoire)
            </span>
          )}
        </Link>
        <Link href={`/tenders?tab=ALL&${RECENT_QUERY}`} className={`card stat tone-${newCount ? "info" : "warning"}`}>
          <span className="stat-head">
            <Icon name="tenders" size={18} />
            <strong>{newCount ?? "–"}</strong>
          </span>
          <span>nouvelles consultations depuis hier</span>
        </Link>
        <Link href="/supervision/duplicates" className={`card stat tone-${duplicateCount ? "warning" : "success"}`}>
          <span className="stat-head">
            <Icon name="warning" size={18} />
            <strong>{duplicates.data ? duplicateCount : "–"}</strong>
          </span>
          <span>groupes de doublons à vérifier</span>
        </Link>
      </div>
    </>
  );
}
