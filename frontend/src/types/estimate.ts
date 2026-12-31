/** Kind of cost of an item, each with its own sale coefficient. */
export type ComponentType =
  | "SUPPLY"
  | "LABOR"
  | "SERVICE"
  | "TRAVEL"
  | "RENTAL"
  | "SUBCONTRACT"
  | "LUMP_SUM"
  | "OTHER";

/** COMPOSED: price from the costs; FIXED: price entered; TEXT: PM, inclus... */
export type PriceMode = "COMPOSED" | "FIXED" | "TEXT";

export type EstimateStatus = "DRAFT" | "VALIDATED" | "SUPERSEDED";

export type EstimateComponent = {
  id: number;
  position: number;
  type: ComponentType;
  label: string;
  /** Quantity for one unit of the item. */
  quantity: number;
  unit: string | null;
  unitCost: number | null;
  wasteRate: number;
  /** Its own coefficient, or null for that of the estimate. */
  coefficient: number | null;
  supplierName: string | null;
  supplierRef: string | null;
  manufacturerRef: string | null;
  costDate: string | null;
  /** The rate of GPE its cost was copied from. */
  rateCode: string | null;
  /** The offer of a supplier its cost was copied from. */
  offerId: number | null;
  /** On the whole quantity of the item, computed by the backend; no sale when the price of the item was typed. */
  total: { quantity: number | null; cost: number | null; sale: number | null; gain: number | null };
};

export type EstimateItem = {
  id: number;
  position: number;
  chapter: string | null;
  reference: string | null;
  designation: string;
  unit: string | null;
  quantity: number | null;
  priceMode: PriceMode;
  fixedUnitPrice: number | null;
  textPrice: string | null;
  option: boolean;
  /** Computed by the backend. */
  unitCost: number | null;
  unitPrice: number | null;
  amount: number | null;
  sourceDocumentId: number | null;
  sourceSheet: string | null;
  sourceRow: number | null;
  toCheck: boolean;
  components: EstimateComponent[];
  /** The solution decided in the technical choices; its resources are the components. */
  technical: TechnicalSolution;
  /** The item as a costing reader reads it, computed by the backend: supplies (every cost but labour), then labour. */
  supplyUnitCost: number | null;
  supplyCoefficient: number | null;
  supplyAmount: number | null;
  laborHours: number | null;
  laborRate: number | null;
  laborCoefficient: number | null;
  laborAmount: number | null;
  /** GREEN from a rate or a supplier, ORANGE estimated, old or to check, RED without price. */
  priceLevel: PriceLevel;
  /** Its cost for the whole quantity, and what its sale leaves; null when a cost is not known. */
  totalCost: number | null;
  gain: number | null;
};

export type PriceLevel = "GREEN" | "ORANGE" | "RED";

/** The estimate by family, options excluded; a price entered has no cost split. */
export type Breakdown = {
  supplyCost: number;
  supplySale: number;
  laborCost: number;
  laborSale: number;
  laborHours: number;
  undetailedSale: number;
};

export type MarginTarget = "SUPPLIES" | "LABOR" | "BOTH";

export type TechnicalStatus = "COMPLETE" | "TO_CONFIRM" | "INSUFFICIENT";

/** What a document says of an item, with the words found on its page. */
export type TechnicalFact = {
  text: string;
  documentId: number | null;
  fileName: string | null;
  page: number | null;
  quote: string | null;
};

export type TechnicalSolution = {
  type: string | null;
  characteristics: string | null;
  method: string | null;
  status: TechnicalStatus | null;
  facts: TechnicalFact[];
  /** What is missing, and each supposition to confirm. */
  missing: string[];
  /** AI while a user did not change it. */
  origin: "AI" | "USER" | null;
  validatedBy: string | null;
  validatedAt: string | null;
};

/** Every figure is computed by the backend; the screens compute none. */
export type Estimate = {
  id: number;
  tenderId: number;
  lotNumber: string | null;
  version: number;
  status: EstimateStatus;
  label: string | null;
  vatRate: number;
  coefficients: Record<ComponentType, number>;
  totalCost: number | null;
  totalHt: number;
  totalVat: number;
  totalTtc: number;
  optionsHt: number;
  margin: number | null;
  incompleteItems: number;
  itemsToCheck: number;
  createdBy: string | null;
  createdAt: string;
  updatedBy: string | null;
  updatedAt: string;
  validatedBy: string | null;
  validatedAt: string | null;
  /** The technical choices changed after this may no longer be those priced. */
  technicalSeenAt: string;
  breakdown: Breakdown;
  items: EstimateItem[];
  /** Total of the items before the site costs. */
  baseHt: number;
  /** Site costs, spread over the unit prices sent: totalHt is the total after them. */
  siteCostsHt: number;
  siteCosts: ExtraCost[];
  /** Fixed charges of this estimate, besides those of the company. */
  fixedCharges: ExtraCost[];
};

/** A cost of the whole estimate typed by the estimator: euros, or a rate (0.05 for 5 %). */
export type ExtraCost = {
  code: string | null;
  label: string;
  mode: "AMOUNT" | "PERCENT";
  amount: number;
};

export type EstimateSummary = Pick<
  Estimate,
  | "id"
  | "lotNumber"
  | "version"
  | "status"
  | "label"
  | "totalHt"
  | "totalTtc"
  | "incompleteItems"
  | "updatedBy"
  | "updatedAt"
>;

export type EstimateInput = {
  lotNumber?: string | null;
  label: string | null;
  vatRate: number | null;
  coefficients: Partial<Record<ComponentType, number>>;
};

export type ItemInput = {
  chapter: string | null;
  reference: string | null;
  designation: string;
  unit: string | null;
  quantity: number | null;
  priceMode: PriceMode;
  fixedUnitPrice: number | null;
  textPrice: string | null;
  option: boolean;
  toCheck: boolean;
};

export type ComponentInput = {
  type: ComponentType;
  label: string;
  quantity: number;
  unit: string | null;
  unitCost: number | null;
  wasteRate: number | null;
  coefficient: number | null;
  supplierName: string | null;
  supplierRef: string | null;
  manufacturerRef: string | null;
  costDate: string | null;
  rateCode: string | null;
  offerId: number | null;
};

export type EstimateEvent = {
  id: number;
  kind:
    | "CREATED"
    | "NEW_VERSION"
    | "IMPORTED"
    | "RATES_COPIED"
    | "SUPPLIER_PRICES_COPIED"
    | "VALIDATED"
    | "SUPERSEDED"
    | "SUGGESTION_ACCEPTED"
    | "MARGIN_REVISED"
    | "EXTRA_COSTS_CHANGED";
  detail: string | null;
  createdBy: string | null;
  createdAt: string;
};

/** Fee rates are shares of the sale price (0.05 for 5 %): they give the net margin of the export. */
export type FeeRates = {
  agencyFeeRate: number;
  overheadRate: number;
  serviceFeeRate: number;
};

export type PricingSettings = FeeRates & {
  vatRate: number;
  /** Annual rate updating the prices of the library from their year: 0.03 for 3 % a year. */
  priceIndexRate: number;
  /** The change of the prices at the aggressive and cautious levels: -0.1 for 10 % below. */
  aggressiveRate: number;
  cautiousRate: number;
  /** Gross margin under which the aggressive level is refused. */
  minMarginRate: number;
  coefficients: Record<ComponentType, number>;
  updatedBy: string | null;
  updatedAt: string;
};

export type PricingRate = {
  id: number;
  code: string;
  label: string;
  type: ComponentType;
  unit: string;
  cost: number;
  active: boolean;
  updatedBy: string | null;
  updatedAt: string;
};

export type RateInput = Pick<
  PricingRate,
  "code" | "label" | "type" | "unit" | "cost" | "active"
>;

export type Supplier = {
  id: number;
  code: string;
  name: string;
  offers: number;
  lastImport: string | null;
};

export type SupplierOffer = {
  id: number;
  supplierId: number;
  supplierName: string;
  supplierRef: string;
  manufacturerRef: string | null;
  ean: string | null;
  designation: string;
  purchaseUnit: string | null;
  /** Units sold for the price (100 for a reel of 100 m). */
  packQuantity: number;
  listPrice: number | null;
  discountRate: number | null;
  netPrice: number;
  validFrom: string | null;
  validUntil: string | null;
  importedAt: string;
  /** Code of the manufacturer at the supplier (three letters at Rexel). */
  manufacturerCode: string | null;
  /** Not part of the cost. */
  ecoTax: number | null;
  /** IMPORT, MANUAL (entered by hand), or the service read: REXEL_TEST, REXEL_PROD. */
  priceSource: string;
};

export type SupplierOfferPage = {
  content: SupplierOffer[];
  total: number;
  page: number;
  size: number;
};

/** @property discountRate share deducted, 0.35 for 35 % */
export type ManualOffer = {
  supplierRef: string;
  manufacturerRef: string | null;
  designation: string;
  unit: string | null;
  packQuantity: number | null;
  listPrice: number | null;
  discountRate: number | null;
  netPrice: number;
  validFrom: string | null;
};

/** A service of a supplier; a test environment is always shown as such. */
export type SupplierConnector = {
  supplierCode: string;
  supplierName: string;
  available: boolean;
  environment: string | null;
};

export type RefreshedOffer = {
  offerId: number;
  status: "UPDATED" | "FRESH" | "NOT_PRICED" | "NOT_CONNECTED";
  offer: SupplierOffer | null;
  /** What the price stands for, as said by the supplier: « Prix unitaire € HT ». */
  priceLabel: string | null;
};

/** The values of the supplier as it gives them. */
export type Availability = {
  branchStock: string | null;
  branchDelay: string | null;
  warehouseStock: string | null;
  warehouseDelay: string | null;
  warehouseInfo: string | null;
  deliveryDate: string | null;
};

/** Where the filling of the catalogue from the past orders stands. */
export type CatalogueFilling = {
  running: boolean;
  ordersRead: number;
  ordersFailed: number;
  products: number;
  imported: number;
  notPriced: number;
  error: string | null;
  finishedAt: string | null;
};

/** The prices of a supplier asked again to its service, in the background. */
export type PriceUpdate = {
  running: boolean;
  offers: number;
  updated: number;
  /** Read recently: not asked again. */
  fresh: number;
  /** No price given, or no manufacturer code: they keep the one they had. */
  notPriced: number;
  error: string | null;
  finishedAt: string | null;
};

export type OfferAvailability = {
  offerId: number;
  availability: Availability | null;
};

/** A cost of a draft against the price of its offer read from the supplier. */
export type SupplierPriceLine = {
  componentId: number;
  itemReference: string | null;
  itemDesignation: string;
  label: string;
  offerId: number;
  /** For the whole estimate, in units sold. */
  quantityToBuy: number;
  currentCost: number | null;
  newCost: number | null;
  status: RefreshedOffer["status"];
  priceLabel: string | null;
  priceSource: string | null;
  availability: Availability | null;
};

export type OfferImport = {
  imported: number;
  rejected: number;
  columns: Record<string, string>;
  warnings: string[];
};

export type Suggestion = {
  id: number;
  itemId: number | null;
  kind: "SUPPLY" | "LABOR" | "CHECK" | "PRICE" | "COST";
  /** LABOR: the rate of GPE the hours per unit (quantity) are counted at. */
  rateCode?: string | null;
  offerId: number | null;
  quantity: number | null;
  /** PRICE: the line of the price library and its price brought to this year. COST: its purchase price (hours in quantity). */
  libraryItemId?: number | null;
  price?: number | null;
  text: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  model: string | null;
  createdAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
};

/** The estimate at a level of prices; its margin is null while no line has a known cost. */
export type PriceStance = {
  level: "AGGRESSIVE" | "NORMAL" | "CAUTIOUS" | "CUSTOM";
  /** Against the normal level; null when the coefficients set by hand do not all move alike. */
  rate: number | null;
  totalHt: number;
  marginRate: number | null;
  belowMinimum: boolean;
  current: boolean;
};

export type AssistantAvailability = { available: boolean; message: string };

/** An estimate of any tender, in the list of all estimates. */
export type ListedEstimate = {
  tenderId: number;
  tenderTitle: string | null;
  estimate: EstimateSummary;
};
