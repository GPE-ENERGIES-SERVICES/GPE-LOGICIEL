import { api, upload } from "./http";

/** A price schedule GPE filled and sent, or one of its quotes with what it costs, kept in the price library. */
export type PriceLibraryImport = {
  id: number;
  label: string;
  fileName: string;
  priceYear: number | null;
  domain: string | null;
  itemCount: number;
  importedBy: string | null;
  importedAt: string;
  /** Its price schedule can be opened; not for the imports made before it was kept. */
  hasFile: boolean;
  /** The number of the Esabora quote; null for a price schedule. */
  quoteNumber?: string | null;
};

export function priceLibraryFileUrl(id: number): string {
  return `/api/price-library/imports/${id}/file`;
}

/** A line of a schedule or of a quote: its sale price, and what it costs GPE when the quote says it. */
export type PriceLibraryItem = {
  id: number;
  designation: string;
  unit: string | null;
  unitPrice: number;
  quantity: number | null;
  chapter: string | null;
  reference: string | null;
  importId: number;
  label: string;
  priceYear: number | null;
  /** Purchase price, hours for one unit and cost of an hour; null when unknown, or hidden from this person. */
  unitCost?: number | null;
  laborHours?: number | null;
  laborCost?: number | null;
};

/** What a family of works usually costs in the quotes. */
export type CostReference = {
  family: string;
  /** « par kWc », « forfait », « par u », « par ml » */
  basis: string;
  jobs: number;
  /** Null when only the hours are known (quotes for the labour alone). */
  costLow: number | null;
  cost: number | null;
  costHigh: number | null;
  hours: number;
};

export type CostReferenceTable = {
  quotes: number;
  supplyCoefficient: number | null;
  laborCoefficient: number | null;
  hourlyCost: number | null;
  references: CostReference[];
};

export function getCostReferences(): Promise<CostReferenceTable> {
  return api("/api/price-library/cost-references");
}

export function getPriceLibraryImports(): Promise<PriceLibraryImport[]> {
  return api("/api/price-library/imports");
}

export function importPriceSchedule(
  file: File,
  label: string,
  priceYear: number | null,
  domain: string | null,
): Promise<PriceLibraryImport> {
  const form = new FormData();
  form.append("file", file);
  const query = new URLSearchParams({ label });
  if (priceYear) query.set("priceYear", String(priceYear));
  if (domain) query.set("domain", domain);
  return upload(`/api/price-library/imports?${query}`, form);
}

export function deletePriceLibraryImport(id: number): Promise<void> {
  return api(`/api/price-library/imports/${id}`, { method: "DELETE" });
}

/** @param domain ELECTRICITY or PHOTOVOLTAIC, empty for every domain */
export function searchPriceLibrary(query: string, unit: string, domain = ""): Promise<PriceLibraryItem[]> {
  const params = new URLSearchParams({ q: query });
  if (unit) params.set("unit", unit);
  if (domain) params.set("domain", domain);
  return api(`/api/price-library?${params}`);
}
