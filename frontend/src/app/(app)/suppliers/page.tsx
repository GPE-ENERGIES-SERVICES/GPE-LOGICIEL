"use client";

import { CostsOnly } from "@/components/CostsOnly";
import { SuppliersPanel } from "@/components/settings/SuppliersPanel";

/** The suppliers and their price files, used when estimating. */
export default function SuppliersPage() {
  return (
    <div>
      <h1>Tarifs fournisseurs</h1>
      <section className="card">
        <CostsOnly>
          <SuppliersPanel />
        </CostsOnly>
      </section>
    </div>
  );
}
