"use client";

import type { ReactNode } from "react";

import { AdminOnly } from "@/components/AdminOnly";
import { PageWithNav } from "@/components/PageNav";
import { useLoader } from "@/lib/useLoader";
import { getDuplicateGroups } from "@/services/duplicateApi";

/** What an administrator checks, one page per subject; the settings are in Paramètres. */
export default function SupervisionLayout({ children }: { children: ReactNode }) {
  const duplicates = useLoader(() => getDuplicateGroups(), "supervision-duplicates");
  const count = duplicates.data?.length ?? 0;
  return (
    <AdminOnly>
      <PageWithNav
        title="Supervision"
        groups={[
          {
            items: [
              { href: "/supervision", label: "Vue d'ensemble", icon: "dashboard" },
              { href: "/supervision/collect", label: "Collecte", icon: "refresh" },
              { href: "/supervision/ai", label: "Consommation IA", icon: "sparkle" },
              { href: "/supervision/duplicates", label: "Doublons", icon: "copy", badge: count > 0 ? count : undefined },
            ],
          },
        ]}
      >
        {children}
      </PageWithNav>
    </AdminOnly>
  );
}
