"use client";

import { PageHead } from "@/components/PageNav";
import { DuplicatesPanel } from "@/components/settings/DuplicatesPanel";

/** The same consultation received from several sources, to merge or to keep apart. */
export default function DuplicatesPage() {
  return (
    <>
      <PageHead
        title="Doublons"
        lead="Le même appel d'offres reçu de plusieurs sources : fusionnez-les, ou indiquez qu'ils sont différents."
      />
      <section className="card">
        <DuplicatesPanel />
      </section>
    </>
  );
}
