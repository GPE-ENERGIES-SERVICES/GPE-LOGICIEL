"use client";

import { CostsOnly } from "@/components/CostsOnly";
import { PricingPanel } from "@/components/settings/PricingPanel";

/**
 * The defaults of the estimates of GPE: the costs of labour by profile, the
 * VAT, the coefficients and the fees. One source: a new estimate takes them
 * and keeps the values it took.
 */
export default function EstimateSettingsPage() {
  return (
    <div>
      <h1>Paramètres du chiffrage</h1>
      <CostsOnly>
        <PricingPanel />
      </CostsOnly>
    </div>
  );
}
