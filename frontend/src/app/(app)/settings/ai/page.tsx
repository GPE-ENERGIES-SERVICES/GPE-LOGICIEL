"use client";

import { AdminOnly } from "@/components/AdminOnly";
import { PageHead } from "@/components/PageNav";
import { AiSettingsPanel } from "@/components/settings/AiSettingsPanel";

/** How the AI runs: on or in pause, its ceiling, its key; what it spends is in Supervision. */
export default function AiSettingsPage() {
  return (
    <AdminOnly>
      <PageHead title="Intelligence artificielle" lead="La mettre en marche ou en pause, et fixer ce qu'elle peut coûter." />
      <AiSettingsPanel />
    </AdminOnly>
  );
}
