import { formatMoney, formatNumber } from "@/lib/estimate";
import type { PriceLibraryItem } from "@/services/priceLibraryApi";

/** Under the sale price of a line of the library, what it costs, when a quote says it. */
export function LibraryCost({ line }: { line: PriceLibraryItem }) {
  if (!line.unitCost && !line.laborHours) {
    return null;
  }
  return (
    <div className="small muted">
      achat {formatMoney(line.unitCost ?? 0)}
      {line.laborHours ? ` + ${formatNumber(line.laborHours)} h` : ""}
    </div>
  );
}
