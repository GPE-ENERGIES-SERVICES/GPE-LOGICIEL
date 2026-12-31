import type {
  AssistantAvailability,
  CatalogueFilling,
  ComponentInput,
  Estimate,
  EstimateEvent,
  EstimateInput,
  EstimateSummary,
  ExtraCost,
  FeeRates,
  ItemInput,
  ListedEstimate,
  ManualOffer,
  OfferAvailability,
  OfferImport,
  PricingRate,
  PriceUpdate,
  PricingSettings,
  RateInput,
  RefreshedOffer,
  Suggestion,
  Supplier,
  SupplierConnector,
  SupplierOffer,
  SupplierOfferPage,
  SupplierPriceLine,
  MarginTarget,
  PriceStance,
} from "@/types/estimate";

import { api, upload } from "./http";

// Estimates: every change answers the whole estimate, computed again by the backend.

/** The estimates of every tender, the last changed first. */
export function getRecentEstimates(limit = 100): Promise<ListedEstimate[]> {
  return api(`/api/estimates?limit=${limit}`);
}

export function getEstimates(tenderId: number): Promise<EstimateSummary[]> {
  return api(`/api/tenders/${tenderId}/estimates`);
}

export function createEstimate(
  tenderId: number,
  input: EstimateInput,
): Promise<Estimate> {
  return api(`/api/tenders/${tenderId}/estimates`, {
    method: "POST",
    body: input,
  });
}

export function getEstimate(id: number): Promise<Estimate> {
  return api(`/api/estimates/${id}`);
}

export function updateEstimate(
  id: number,
  input: EstimateInput,
): Promise<Estimate> {
  return api(`/api/estimates/${id}`, { method: "PUT", body: input });
}

export function deleteEstimate(id: number): Promise<void> {
  return api(`/api/estimates/${id}`, { method: "DELETE" });
}

export function validateEstimate(id: number): Promise<Estimate> {
  return api(`/api/estimates/${id}/validation`, { method: "POST" });
}

/** The prices were checked against the technical choices, changed since. */
export function technicalCheck(id: number): Promise<Estimate> {
  return api(`/api/estimates/${id}/technical-check`, { method: "POST" });
}

export function newEstimateVersion(id: number): Promise<Estimate> {
  return api(`/api/estimates/${id}/versions`, { method: "POST" });
}

export function copyRatesAgain(id: number): Promise<Estimate> {
  return api(`/api/estimates/${id}/rates-copy`, { method: "POST" });
}

export function getEstimateEvents(id: number): Promise<EstimateEvent[]> {
  return api(`/api/estimates/${id}/events`);
}

export function importPriceSchedule(
  id: number,
  documentId: number,
): Promise<Estimate> {
  return api(`/api/estimates/${id}/imports`, {
    method: "POST",
    body: { documentId },
  });
}

/** The spreadsheet of the estimate, downloaded by the browser. */
export function estimateExportUrl(id: number): string {
  return `/api/estimates/${id}/export`;
}

export function addItem(
  estimateId: number,
  item: ItemInput,
): Promise<Estimate> {
  return api(`/api/estimates/${estimateId}/items`, {
    method: "POST",
    body: item,
  });
}

/** Several lines at once (pasted from a spreadsheet): changed when they have an id, added otherwise. */
export function saveItems(
  estimateId: number,
  rows: { id: number | null; item: ItemInput }[],
): Promise<Estimate> {
  return api(`/api/estimates/${estimateId}/items/batch`, {
    method: "POST",
    body: { rows },
  });
}

export function updateItem(itemId: number, item: ItemInput): Promise<Estimate> {
  return api(`/api/estimate-items/${itemId}`, { method: "PUT", body: item });
}

export function deleteItem(itemId: number): Promise<Estimate> {
  return api(`/api/estimate-items/${itemId}`, { method: "DELETE" });
}

export function reorderItems(
  estimateId: number,
  itemIds: number[],
): Promise<Estimate> {
  return api(`/api/estimates/${estimateId}/items/order`, {
    method: "PUT",
    body: { itemIds },
  });
}

export function addComponent(
  itemId: number,
  component: ComponentInput,
): Promise<Estimate> {
  return api(`/api/estimate-items/${itemId}/components`, {
    method: "POST",
    body: component,
  });
}

export function updateComponent(
  componentId: number,
  component: ComponentInput,
): Promise<Estimate> {
  return api(`/api/estimate-components/${componentId}`, {
    method: "PUT",
    body: component,
  });
}

export function deleteComponent(componentId: number): Promise<Estimate> {
  return api(`/api/estimate-components/${componentId}`, { method: "DELETE" });
}

// Settings of GPE: read by every user, changed by an administrator.

export function getPricingSettings(): Promise<PricingSettings> {
  return api("/api/pricing-settings");
}

export function updatePricingSettings(
  input: Pick<EstimateInput, "vatRate" | "coefficients"> &
    FeeRates &
    Pick<PricingSettings, "priceIndexRate" | "aggressiveRate" | "cautiousRate" | "minMarginRate">,
): Promise<PricingSettings> {
  return api("/api/pricing-settings", { method: "PUT", body: input });
}

export function getRates(): Promise<PricingRate[]> {
  return api("/api/pricing-rates");
}

export function createRate(rate: RateInput): Promise<PricingRate> {
  return api("/api/pricing-rates", { method: "POST", body: rate });
}

export function updateRate(id: number, rate: RateInput): Promise<PricingRate> {
  return api(`/api/pricing-rates/${id}`, { method: "PUT", body: rate });
}

export function deleteRate(id: number): Promise<void> {
  return api(`/api/pricing-rates/${id}`, { method: "DELETE" });
}

// Suppliers and their prices, imported from their files.

export function getSuppliers(): Promise<Supplier[]> {
  return api("/api/suppliers");
}

/** A supplier and all its prices; the estimates keep the prices copied into them. */
export function deleteSupplier(id: number): Promise<void> {
  return api(`/api/suppliers/${id}`, { method: "DELETE" });
}

export function deleteOffer(id: number): Promise<void> {
  return api(`/api/suppliers/offers/${id}`, { method: "DELETE" });
}

export function createSupplier(code: string, name: string): Promise<Supplier> {
  return api("/api/suppliers", { method: "POST", body: { code, name } });
}

export function importOffers(
  supplierId: number,
  file: File,
  validFrom: string | null,
): Promise<OfferImport> {
  const form = new FormData();
  form.append("file", file);
  const query = validFrom ? `?validFrom=${encodeURIComponent(validFrom)}` : "";
  return upload(`/api/suppliers/${supplierId}/offers${query}`, form);
}

/** A page of every price, of one supplier or all, by designation (administrators). */
export function getOfferPage(params: {
  supplierId: number | null;
  q: string;
  page: number;
}): Promise<SupplierOfferPage> {
  const query = new URLSearchParams({
    page: String(params.page),
    size: String(OFFER_PAGE_SIZE),
  });
  if (params.supplierId) query.set("supplierId", String(params.supplierId));
  if (params.q.trim()) query.set("q", params.q.trim());
  return api(`/api/suppliers/offers?${query}`);
}

export const OFFER_PAGE_SIZE = 50;

/** A price entered by hand: it replaces the price of the same reference, the former one stays in the history. */
export function addOffer(
  supplierId: number,
  body: ManualOffer,
): Promise<SupplierOffer> {
  return api(`/api/suppliers/${supplierId}/offers/manual`, {
    method: "POST",
    body,
  });
}

export function searchOffers(query: string): Promise<SupplierOffer[]> {
  return api(`/api/supplier-offers?q=${encodeURIComponent(query)}`);
}

/** Asks the suppliers the prices of the offers of a draft: its costs stay as they are. */
export function checkSupplierPrices(
  estimateId: number,
): Promise<SupplierPriceLine[]> {
  return api(`/api/estimates/${estimateId}/supplier-prices/check`, {
    method: "POST",
  });
}

export function copySupplierPrices(estimateId: number): Promise<Estimate> {
  return api(`/api/estimates/${estimateId}/supplier-prices/copy`, {
    method: "POST",
  });
}

/** Fills the catalogue from the past orders, in the background (administrators). */
export function fillCatalogue(supplierCode: string): Promise<CatalogueFilling> {
  return api(`/api/suppliers/connectors/${supplierCode}/catalogue`, {
    method: "POST",
  });
}

export function getCatalogueFilling(
  supplierCode: string,
): Promise<CatalogueFilling> {
  return api(`/api/suppliers/connectors/${supplierCode}/catalogue`);
}

/** Asks the supplier again every price of its catalogue, in the background (administrators). */
export function startPriceUpdate(supplierCode: string): Promise<PriceUpdate> {
  return api(`/api/suppliers/connectors/${supplierCode}/prices`, {
    method: "POST",
  });
}

export function getPriceUpdate(supplierCode: string): Promise<PriceUpdate> {
  return api(`/api/suppliers/connectors/${supplierCode}/prices`);
}

export function getSupplierConnectors(): Promise<SupplierConnector[]> {
  return api("/api/supplier-connectors");
}

export function refreshOffers(
  offerIds: number[],
  quantity: number,
): Promise<RefreshedOffer[]> {
  return api("/api/supplier-offers/refresh", {
    method: "POST",
    body: { offerIds, quantity },
  });
}

export function getOfferAvailability(
  offerIds: number[],
  quantity: number,
): Promise<OfferAvailability[]> {
  return api("/api/supplier-offers/availability", {
    method: "POST",
    body: { offerIds, quantity },
  });
}

/** A reference given by hand: the offer exists only if the supplier answers with a price. */
export function lookupOffer(
  supplierCode: string,
  manufacturerCode: string,
  manufacturerRef: string,
  quantity: number,
  packQuantity: number,
): Promise<SupplierOffer> {
  return api("/api/supplier-offers/lookup", {
    method: "POST",
    body: {
      supplierCode,
      manufacturerCode,
      manufacturerRef,
      quantity,
      packQuantity,
    },
  });
}

// Assistance of the AI: proposals only, each decided by a user.

export function getAssistant(): Promise<AssistantAvailability> {
  return api("/api/estimate-assistant");
}

export function getSuggestions(estimateId: number): Promise<Suggestion[]> {
  return api(`/api/estimates/${estimateId}/suggestions`);
}

export function suggestSupplies(itemId: number): Promise<Suggestion[]> {
  return api(`/api/estimate-items/${itemId}/supply-suggestions`, {
    method: "POST",
  });
}

/** For every item without price, the same work in the price library, chosen by the AI. */
export function suggestLibraryPrices(
  estimateId: number,
): Promise<Suggestion[]> {
  return api(`/api/estimates/${estimateId}/library-price-suggestions`, {
    method: "POST",
  });
}

/** A line of the price library picked by hand: its price, brought to this year, becomes the item's. */
export function pickLibraryPrice(
  itemId: number,
  libraryItemId: number,
): Promise<Estimate> {
  return api(`/api/estimate-items/${itemId}/library-price`, {
    method: "POST",
    body: { libraryItemId },
  });
}

/** A first estimate by the AI of the items without cost: supplies and labour, each proposal to accept. */
export function draftEstimateWithAi(estimateId: number): Promise<Suggestion[]> {
  return api(`/api/estimates/${estimateId}/ai-draft`, { method: "POST" });
}

export function reviewEstimate(estimateId: number): Promise<Suggestion[]> {
  return api(`/api/estimates/${estimateId}/review`, { method: "POST" });
}

export function acceptSuggestion(id: number): Promise<Estimate> {
  return api(`/api/estimate-suggestions/${id}/acceptance`, { method: "POST" });
}

export function rejectSuggestion(id: number): Promise<void> {
  return api(`/api/estimate-suggestions/${id}/rejection`, { method: "POST" });
}

/** What to check in the filled price schedule before sending it, and its total excluding tax. */
export function checkFilledSchedule(
  estimateId: number,
  documentId: number,
): Promise<{ problems: string[]; total: number | null }> {
  return api(`/api/estimates/${estimateId}/schedules/${documentId}/check`);
}

// Technical choices: the solution of each item; its resources are its components.

export function writeItemTechnical(
  itemId: number,
  body: {
    type: string | null;
    characteristics: string | null;
    method: string | null;
    status: string | null;
    missing: string[];
  },
): Promise<Estimate> {
  return api(`/api/estimate-items/${itemId}/technical`, {
    method: "PUT",
    body,
  });
}

export function validateItemTechnical(itemId: number): Promise<Estimate> {
  return api(`/api/estimate-items/${itemId}/technical/validation`, {
    method: "POST",
  });
}

/** The solution of each item not decided by a user, proposed by the AI from the file. */
export function proposeTechnicalSolutions(
  estimateId: number,
): Promise<{ proposed: number; notSent: string[]; estimate: Estimate }> {
  return api(`/api/estimates/${estimateId}/technical-proposals`, {
    method: "POST",
  });
}

/** Brings the margin of the detailed items to a target (0.223 for 22.3 %) by the coefficient of the families chosen. */
/** The site costs and the fixed charges of a draft, replaced as a whole. */
export function saveExtraCosts(estimateId: number, siteCosts: ExtraCost[], fixedCharges: ExtraCost[]): Promise<Estimate> {
  return api(`/api/estimates/${estimateId}/extra-costs`, { method: "PUT", body: { siteCosts, fixedCharges } });
}

export function getPriceLevels(estimateId: number): Promise<PriceStance[]> {
  return api(`/api/estimates/${estimateId}/price-levels`);
}

/** @param rate the change against the normal level, for CUSTOM only: -0.05 for 5 % below */
export function applyPriceLevel(estimateId: number, level: PriceStance["level"], rate?: number): Promise<Estimate> {
  return api(`/api/estimates/${estimateId}/price-level`, { method: "POST", body: { level, rate } });
}

export function reviseMargin(estimateId: number, target: MarginTarget, margin: number, net: boolean): Promise<Estimate> {
  return api(`/api/estimates/${estimateId}/margin-revision`, { method: "POST", body: { target, margin, net } });
}
