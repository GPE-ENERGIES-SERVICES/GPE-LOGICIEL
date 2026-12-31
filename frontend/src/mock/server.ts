/**
 * Simulated backend: answers the URLs of the Spring Boot API with the same
 * JSON, from the demo data. It also describes the search parameters the
 * backend will have to accept. Decisions taken by the user are kept in the
 * browser so that they survive a reload.
 */

import { ACTIVITY_LABELS, formatAmount, MARKET_TYPE_LABELS, normalizeText, TENDER_TAB_LABELS } from "@/lib/format";
import { REGIONS } from "@/lib/regions";
import { ApiError } from "@/services/http";
import type { Alert, AlertInput, AlertSummary } from "@/types/alert";
import type { AwardedContract, AwardRequest, AwardSearch } from "@/types/award";
import type { AnalysisConfiguration, AnalysisQuality, TenderAnalysis } from "@/types/analysis";
import type { Page } from "@/types/common";
import type { DceLink, DceSummary, DocumentHit, DocumentInfo, PieceType } from "@/types/document";
import type { PricingSettings } from "@/types/estimate";
import type { CollectJournal, CollectRun, CollectSource } from "@/types/settings";
import type {
  FollowUpStatus,
  TenderDetail,
  TenderSummary,
  TenderTab,
} from "@/types/tender";
import type { CurrentUser } from "@/types/user";

import { MOCK_ALERTS } from "./alerts";
import { MOCK_AWARDS } from "./awardedContracts";
import { MOCK_DOSSIERS, MOCK_PAGES } from "./documents";
import { SEARCH_SYNONYMS } from "./reference";
import { MOCK_TENDERS } from "./tenders";

const MOCK_USER: CurrentUser = {
  id: 1,
  email: "demo@gpefrance.eu",
  displayName: "Houssem Arbia",
  role: "ADMIN",
};

// Versioned: decisions saved for an older demo data set no longer apply.
const STORAGE_KEY = "gpe-demo-state-v2";
const LATENCY_MS = 150;

type FollowUp = Pick<TenderDetail, "followUpStatus" | "followUpComment" | "followUpBy" | "followUpAt">;

type SavedState = {
  followUps: Record<number, FollowUp>;
  followed: Record<number, boolean>;
  /** Saved searches, once the user changed them. */
  alerts?: Alert[];
};

function loadState(): SavedState {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (saved?.followUps && saved?.followed) {
      return saved;
    }
  } catch {
    // unavailable storage or unreadable value: start from the demo data
  }
  return { followUps: {}, followed: {} };
}

const state = loadState();

const tenders: TenderDetail[] = MOCK_TENDERS.map((tender) => ({
  ...tender,
  ...state.followUps[tender.id],
  followed: state.followed[tender.id] ?? tender.followed,
}));

const alerts: Alert[] = state.alerts ?? structuredClone(MOCK_ALERTS);

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // the change only lasts until the next reload
  }
}

function find(id: string): TenderDetail {
  const tender = tenders.find((candidate) => candidate.id === Number(id));
  if (!tender) {
    throw new ApiError(404, "Élément introuvable.");
  }
  return tender;
}

function toSummary(tender: TenderDetail): TenderSummary {
  return {
    id: tender.id,
    title: tender.title,
    buyer: tender.buyer,
    location: tender.location,
    departments: tender.departments,
    marketTypes: tender.marketTypes,
    estimatedAmount: tender.estimatedAmount,
    publishedAt: tender.publishedAt,
    deadline: tender.deadline,
    status: tender.status,
    followUpStatus: tender.followUpStatus,
    retained: tender.retained,
    filterReason: tender.filterReason,
    reference: tender.reference,
    procedureType: tender.procedureType,
    source: tender.source,
    lotCount: tender.lots.length,
    activities: tender.activities,
    distanceKm: tender.distanceKm,
    relevanceScore: tender.relevanceScore,
    followed: tender.followed,
    documentCount: MOCK_DOSSIERS[tender.id]?.[0]?.documents.length ?? 0,
    postalCode: tender.postalCode,
    result: tender.result,
    ...awardSummary(tender.id),
  };
}

/** Winners of a past consultation and the total awarded. */
function awardSummary(tenderId: number): Pick<TenderSummary, "winners" | "awardedAmount"> {
  const awards = MOCK_AWARDS.filter((award) => award.tenderId === tenderId);
  if (!awards.length) {
    return {};
  }
  const amounts = awards.map((award) => award.amount);
  return {
    winners: [...new Set(awards.map((award) => award.winner))],
    awardedAmount: amounts.includes(null) ? null : amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0),
  };
}

/** The details, with the award notice completed from the awarded contracts. */
function toDetail(tender: TenderDetail): TenderDetail {
  const awarded = MOCK_AWARDS.filter((award) => award.tenderId === tender.id)
    .map((award) => `${award.lot ? `${award.lot} : ` : ""}${award.winner} (${formatAmount(award.amount)})`)
    .join(" ; ");
  return {
    ...tender,
    ...toSummary(tender),
    notices: tender.notices.map((notice) =>
      notice.kind === "AWARD" && !notice.details && awarded ? { ...notice, details: `Attribution — ${awarded}.` } : notice,
    ),
  };
}

// --- Search -----------------------------------------------------------------

/**
 * Views of the tenders. The tender list shows the open ones (NEW to
 * FILTERED_OUT); followed and past tenders have their own sections. A tender
 * excluded by the filter stays out of the other views until a user takes a
 * decision on it.
 */
function inTab(tender: TenderDetail, tab: TenderTab, outsideCriteria = false): boolean {
  const active = tender.status === "ACTIVE";
  const status = tender.followUpStatus;
  const excluded = tender.retained === false && status === "NEW";
  const filteredOut = excluded && !(outsideCriteria && (tab === "ALL" || tab === "UPCOMING"));
  switch (tab) {
    case "NEW":
      return tender.retained === true && status === "NEW" && active;
    case "TO_PROCESS":
      return (status === "TO_STUDY" || status === "RESPONDING") && active;
    case "FOLLOWED":
      return tender.followed === true;
    case "ALL":
      return !filteredOut && active;
    case "DISMISSED":
      return status === "DISMISSED" && active;
    case "ARCHIVED":
      return !active;
    case "FILTERED_OUT":
      return excluded && active;
    case "UPCOMING":
      return tender.procedureType === "PURCHASE_PROJECT" && !filteredOut && active;
  }
}

const normalize = normalizeText;

function searchedText(tender: TenderDetail): string {
  return normalize(
    [
      tender.title,
      tender.reference,
      tender.externalId,
      tender.buyer,
      tender.description,
      tender.location,
      tender.postalCode,
      ...tender.marketTypes.map((type) => MARKET_TYPE_LABELS[type]),
      ...(tender.activities ?? []).map((code) => ACTIVITY_LABELS[code] ?? code),
      ...tender.cpvCodes,
      ...(tender.cpv ?? []).map((cpv) => cpv.label),
    ]
      .filter(Boolean)
      .join(" "),
  );
}

/** Expressions of several words of the trade vocabulary, the longest first. */
const EXPRESSIONS = Object.keys(SEARCH_SYNONYMS)
  .filter((term) => term.includes(" "))
  .sort((a, b) => b.length - a.length);

/**
 * Terms of a search, each one with the words that satisfy it: the
 * expressions of the trade vocabulary first, then the remaining words.
 */
function searchTerms(text: string): string[][] {
  let rest = ` ${normalize(text)} `;
  const terms: string[][] = [];
  for (const expression of EXPRESSIONS) {
    if (rest.includes(` ${expression} `)) {
      terms.push([expression, ...SEARCH_SYNONYMS[expression]]);
      rest = rest.replace(` ${expression} `, " ");
    }
  }
  for (const word of rest.split(/\s+/).filter(Boolean)) {
    terms.push([word, ...(SEARCH_SYNONYMS[word] ?? [])]);
  }
  return terms;
}

/** The word starts a word of the text: "college" finds "colleges", not "decollege". */
function startsWord(text: string, word: string): boolean {
  return new RegExp(`(^|[^a-z0-9])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(text);
}

/**
 * Every term must be found in the searched fields, ignoring case and accents;
 * a synonym of the trade vocabulary counts as the term.
 */
function matchesText(tender: TenderDetail, text: string): boolean {
  const searched = searchedText(tender);
  return searchTerms(text).every((words) => words.some((word) => startsWord(searched, word)));
}

function list(value: string | null): string[] {
  return value ? value.split(",").map((item) => item.trim()).filter(Boolean) : [];
}

function number(value: string | null): number | null {
  return value === null || value === "" || Number.isNaN(Number(value)) ? null : Number(value);
}

function time(value: string | null | undefined): number | null {
  return value ? new Date(value).getTime() : null;
}

/**
 * Filters accepted by GET /api/tenders, all combinable. Lists are comma
 * separated. As in the backend, an unknown amount never hides a tender; use
 * amountKnown=true to hide them.
 */
function matches(tender: TenderDetail, params: URLSearchParams): boolean {
  const tab = (params.get("tab") as TenderTab | null) ?? "NEW";
  return inTab(tender, tab, params.get("outsideCriteria") === "true") && matchesFilters(tender, params);
}

/** The filters of GET /api/tenders, without the tab. */
function matchesFilters(tender: TenderDetail, params: URLSearchParams): boolean {
  const q = params.get("q")?.trim();
  const alertId = number(params.get("alert"));
  const alert = alerts.find((candidate) => candidate.id === alertId);
  const departments = list(params.get("department"));
  const region = params.get("region");
  const city = params.get("city")?.trim();
  const maxDistanceKm = number(params.get("maxDistanceKm"));
  const activities = list(params.get("activity"));
  const marketTypes = list(params.get("marketType"));
  const year = params.get("year");
  const result = params.get("result");
  const buyer = params.get("buyer")?.trim();
  const publishedWithinDays = number(params.get("publishedWithinDays"));
  const publishedFrom =
    publishedWithinDays === null
      ? params.get("publishedFrom")
      : new Date(Date.now() - publishedWithinDays * 86_400_000).toLocaleDateString("sv-SE");
  const publishedTo = params.get("publishedTo");
  const deadlineFrom = time(params.get("deadlineFrom") && `${params.get("deadlineFrom")}T00:00:00`);
  const deadlineTo = time(params.get("deadlineTo") && `${params.get("deadlineTo")}T23:59:59`);
  const minDaysLeft = number(params.get("minDaysLeft"));
  const maxDaysLeft = number(params.get("maxDaysLeft"));
  const minAmount = number(params.get("minAmount"));
  const maxAmount = number(params.get("maxAmount"));
  const amountKnown = params.get("amountKnown");
  const procedures = list(params.get("procedure"));
  const hasLots = params.get("hasLots");
  const minLots = number(params.get("minLots"));
  const statuses = list(params.get("status"));

  const deadline = time(tender.deadline);
  const daysLeft = deadline === null ? null : (deadline - Date.now()) / 86_400_000;
  const amount = tender.estimatedAmount;
  const lotCount = tender.lots.length;

  return (
    (!q || matchesText(tender, q)) &&
    (alertId === null || (alert !== undefined && matchesAlert(tender, alert))) &&
    (departments.length === 0 || tender.departments.some((code) => departments.includes(code))) &&
    (!region || tender.departments.some((code) => REGIONS[region]?.includes(code))) &&
    (!city || normalize(tender.location ?? "").includes(normalize(city)) || (tender.postalCode ?? "").startsWith(city)) &&
    (maxDistanceKm === null || (tender.distanceKm != null && tender.distanceKm <= maxDistanceKm)) &&
    (activities.length === 0 || (tender.activities ?? []).some((code) => activities.includes(code))) &&
    (marketTypes.length === 0 || tender.marketTypes.some((type) => marketTypes.includes(type))) &&
    (!year || (tender.publishedAt ?? "").startsWith(year)) &&
    (!result || (tender.result?.kind ?? "UNKNOWN") === result) &&
    (!buyer || normalize(tender.buyer ?? "").includes(normalize(buyer))) &&
    (!publishedFrom || (tender.publishedAt !== null && tender.publishedAt >= publishedFrom)) &&
    (!publishedTo || (tender.publishedAt !== null && tender.publishedAt <= publishedTo)) &&
    (deadlineFrom === null || (deadline !== null && deadline >= deadlineFrom)) &&
    (deadlineTo === null || (deadline !== null && deadline <= deadlineTo)) &&
    (minDaysLeft === null || (daysLeft !== null && daysLeft >= minDaysLeft)) &&
    (maxDaysLeft === null || (daysLeft !== null && daysLeft >= 0 && daysLeft <= maxDaysLeft)) &&
    (minAmount === null || amount === null || amount >= minAmount) &&
    (maxAmount === null || amount === null || amount <= maxAmount) &&
    (amountKnown === null || (amountKnown === "true") === (amount !== null)) &&
    (procedures.length === 0 || (tender.procedureType != null && procedures.includes(tender.procedureType))) &&
    (hasLots === null || (hasLots === "true") === lotCount > 0) &&
    (minLots === null || lotCount >= minLots) &&
    (statuses.length === 0 || statuses.includes(tender.followUpStatus)) &&
    (params.get("followed") !== "true" || tender.followed === true)
  );
}

/** Sort keys accepted by GET /api/tenders; "-" sorts in descending order. */
const SORT_VALUES: Record<string, (tender: TenderDetail) => number | null> = {
  deadline: (tender) => time(tender.deadline),
  published: (tender) => time(tender.publishedAt),
  amount: (tender) => tender.estimatedAmount,
  relevance: (tender) => tender.relevanceScore ?? null,
  distance: (tender) => tender.distanceKm ?? null,
};

/**
 * Closest deadline first by default; missing values always last. With the
 * closest deadline first, passed deadlines come after the open ones, the most
 * recent first: they no longer call for an action.
 */
function sort(found: TenderDetail[], sortParam: string | null): TenderDetail[] {
  const key = sortParam?.replace(/^-/, "") ?? "";
  const descending = sortParam?.startsWith("-") ?? false;
  const value = SORT_VALUES[key] ?? SORT_VALUES.deadline;
  const closestDeadlineFirst = value === SORT_VALUES.deadline && !descending;
  const now = Date.now();
  const passed = (tender: TenderDetail) => (time(tender.deadline) ?? Infinity) < now;

  return [...found].sort((a, b) => {
    let direction = descending ? -1 : 1;
    if (closestDeadlineFirst) {
      if (passed(a) !== passed(b)) {
        return passed(a) ? 1 : -1;
      }
      direction = passed(a) ? -1 : 1;
    }
    const left = value(a);
    const right = value(b);
    if (left === right) {
      return b.id - a.id;
    }
    if (left === null || right === null) {
      return left === null ? 1 : -1;
    }
    return (left - right) * direction;
  });
}

/** The page asked by the page and size parameters, 20 lines by default and 100 at most. */
function paginate<T>(found: T[], params: URLSearchParams): Page<T> {
  const page = Math.max(0, number(params.get("page")) ?? 0);
  const size = Math.min(100, Math.max(1, number(params.get("size")) ?? 20));
  return {
    content: found.slice(page * size, (page + 1) * size),
    page,
    size,
    totalElements: found.length,
    totalPages: Math.ceil(found.length / size),
  };
}

function search(params: URLSearchParams): Page<TenderSummary> {
  const found = sort(
    tenders.filter((tender) => matches(tender, params)),
    params.get("sort"),
  );
  const result = paginate(found, params);
  return { ...result, content: result.content.map(toSummary) };
}

/** Number of tenders of each tab matching the search and filters. */
function counts(params: URLSearchParams): Record<TenderTab, number> {
  return Object.fromEntries(
    (Object.keys(TENDER_TAB_LABELS) as TenderTab[]).map((tab) => {
      const tabParams = new URLSearchParams(params);
      tabParams.set("tab", tab);
      return [tab, tenders.filter((tender) => matches(tender, tabParams)).length];
    }),
  ) as Record<TenderTab, number>;
}

/** Number of tenders of each status matching the search and filters, whatever the status filter. */
function statusCounts(params: URLSearchParams): Record<FollowUpStatus, number> {
  const others = new URLSearchParams(params);
  others.delete("status");
  const counts: Record<FollowUpStatus, number> = {
    NEW: 0,
    TO_STUDY: 0,
    RESPONDING: 0,
    SUBMITTED: 0,
    DISMISSED: 0,
    AWARDED: 0,
    SIGNED: 0,
    REJECTED: 0,
  };
  for (const tender of tenders.filter((candidate) => matches(candidate, others))) {
    counts[tender.followUpStatus] += 1;
  }
  return counts;
}

// --- Awarded contracts ------------------------------------------------------

/** Filters of GET /api/awards, all combinable; an unknown amount never hides a contract. */
function matchesAward(award: AwardedContract, params: URLSearchParams): boolean {
  const q = params.get("q")?.trim();
  const text = (key: string) => normalize(params.get(key)?.trim() ?? "");
  const departments = list(params.get("department"));
  const activities = list(params.get("activity"));
  const marketTypes = list(params.get("marketType"));
  const region = params.get("region");
  const city = params.get("city")?.trim();
  const minAmount = number(params.get("minAmount"));
  const maxAmount = number(params.get("maxAmount"));
  const searched = normalize(
    [
      award.title,
      award.lot,
      award.buyer,
      award.winner,
      award.location,
      award.postalCode,
      ...award.activities.map((code) => ACTIVITY_LABELS[code] ?? code),
    ]
      .filter(Boolean)
      .join(" "),
  );
  return (
    (!q || searchTerms(q).every((words) => words.some((word) => startsWord(searched, word)))) &&
    normalize(award.winner).includes(text("winner")) &&
    normalize(award.buyer).includes(text("buyer")) &&
    (!params.get("year") || award.awardedAt.startsWith(params.get("year") ?? "")) &&
    (departments.length === 0 || (award.department !== null && departments.includes(award.department))) &&
    (!region || (award.department !== null && REGIONS[region]?.includes(award.department))) &&
    (!city || normalize(award.location ?? "").includes(normalize(city)) || (award.postalCode ?? "").startsWith(city)) &&
    (activities.length === 0 || award.activities.some((code) => activities.includes(code))) &&
    (marketTypes.length === 0 || marketTypes.includes(award.marketType)) &&
    (minAmount === null || award.amount === null || award.amount >= minAmount) &&
    (maxAmount === null || award.amount === null || award.amount <= maxAmount)
  );
}

/** The most recent first by default; "amount" and "awardedAt", "-" for descending. Unknown amounts last. */
function searchAwards(params: URLSearchParams): AwardSearch {
  const sortParam = params.get("sort") || "-awardedAt";
  const descending = sortParam.startsWith("-");
  const byAmount = sortParam.replace(/^-/, "") === "amount";
  const found = MOCK_AWARDS.filter((award) => matchesAward(award, params)).sort((a, b) => {
    if (byAmount && (a.amount === null || b.amount === null)) {
      return a.amount === b.amount ? 0 : a.amount === null ? 1 : -1;
    }
    const order = byAmount ? (a.amount ?? 0) - (b.amount ?? 0) : a.awardedAt.localeCompare(b.awardedAt);
    return descending ? -order : order;
  });
  return {
    ...paginate(found, params),
    winnerCount: new Set(found.map((award) => award.winner)).size,
    totalAmount: found.reduce((sum, award) => sum + (award.amount ?? 0), 0),
  };
}

// --- Saved searches ---------------------------------------------------------

/**
 * Criteria of a saved search, all combined. Its keywords are alternatives:
 * one of them is enough, with the synonyms of the trade.
 */
function matchesAlert(tender: TenderDetail, alert: Alert): boolean {
  const params = new URLSearchParams();
  const set = (key: string, value: string | number | null) => {
    if (value !== null && value !== "") {
      params.set(key, String(value));
    }
  };
  set("region", alert.region);
  set("department", alert.departments.join(","));
  set("marketType", alert.marketTypes.join(","));
  set("activity", alert.activities.join(","));
  set("minAmount", alert.minAmount);
  set("maxAmount", alert.maxAmount);
  return (
    matchesFilters(tender, params) &&
    (alert.keywords.length === 0 || alert.keywords.some((keyword) => matchesText(tender, keyword))) &&
    (alert.cpvPrefixes.length === 0 ||
      tender.cpvCodes.some((code) => alert.cpvPrefixes.some((prefix) => code.startsWith(prefix))))
  );
}

/** Results among the open consultations; those published after the day of the last visit are new. */
function alertSummary(alert: Alert): AlertSummary {
  const found = tenders.filter((tender) => inTab(tender, "ALL") && matchesAlert(tender, alert));
  const lastVisit = alert.lastViewedAt ? new Date(alert.lastViewedAt).toLocaleDateString("sv-SE") : "";
  return {
    ...alert,
    matchCount: found.length,
    newCount: found.filter((tender) => (tender.publishedAt ?? "") > lastVisit).length,
  };
}

function findAlert(id: string): Alert {
  const alert = alerts.find((candidate) => candidate.id === Number(id));
  if (!alert) {
    throw new ApiError(404, "Élément introuvable.");
  }
  return alert;
}

function alertInput(body: unknown): AlertInput {
  const input = body as AlertInput;
  if (!input.name?.trim()) {
    throw new ApiError(400, "Le nom de la veille est obligatoire.");
  }
  return { ...input, name: input.name.trim() };
}

function saveAlerts() {
  state.alerts = alerts;
  saveState();
}

function createAlert(body: unknown): AlertSummary {
  const alert: Alert = {
    ...alertInput(body),
    id: Math.max(0, ...alerts.map((candidate) => candidate.id)) + 1,
    createdAt: new Date().toISOString(),
    lastViewedAt: null,
  };
  alerts.push(alert);
  saveAlerts();
  return alertSummary(alert);
}

function updateAlert(id: string, body: unknown): AlertSummary {
  const alert = Object.assign(findAlert(id), alertInput(body));
  saveAlerts();
  return alertSummary(alert);
}

function deleteAlert(id: string): undefined {
  alerts.splice(alerts.indexOf(findAlert(id)), 1);
  saveAlerts();
  return undefined;
}

function markAlertViewed(id: string): AlertSummary {
  const alert = findAlert(id);
  alert.lastViewedAt = new Date().toISOString();
  saveAlerts();
  return alertSummary(alert);
}

// --- Decisions --------------------------------------------------------------

function followUp(id: string, body: unknown): TenderDetail {
  const tender = find(id);
  const { status, comment } = body as { status: FollowUpStatus; comment?: string | null };
  const change: FollowUp = {
    followUpStatus: status,
    // As in the backend, a missing comment keeps the previous one.
    followUpComment: comment === undefined || comment === null ? tender.followUpComment : comment.trim() || null,
    followUpBy: MOCK_USER.displayName,
    followUpAt: new Date().toISOString(),
  };
  Object.assign(tender, change);
  state.followUps[tender.id] = change;
  saveState();
  // As in the backend, « Attribué » adds the tender to the awarded contracts, won by the company.
  if (status === "AWARDED" && !MOCK_AWARDS.some((award) => award.tenderId === tender.id && award.won)) {
    recordAward(id, {
      won: true,
      winner: "GPE Énergies & Services",
      amount: null,
      awardedAt: new Date().toISOString().slice(0, 10),
      source: "MANUAL",
      lotNumber: null,
      reason: null,
    });
  }
  return tender;
}

/** The result of a tender, as the backend records it: once per lot; won makes it AWARDED, lost after an answer REJECTED. */
function recordAward(id: string, body: unknown): TenderDetail {
  const tender = find(id);
  const request = body as AwardRequest;
  const lot = tender.lots.find((candidate) => candidate.number === request.lotNumber);
  const award: AwardedContract = {
    id: Math.max(0, ...MOCK_AWARDS.map((item) => item.id)) + 1,
    tenderId: tender.id,
    title: tender.title,
    buyer: tender.buyer ?? "Acheteur non indiqué",
    location: tender.location,
    postalCode: tender.postalCode ?? null,
    department: tender.departments[0] ?? null,
    marketType: tender.marketTypes[0] ?? "WORKS",
    activities: tender.activities ?? [],
    lotNumber: request.lotNumber,
    lot: lot ? `Lot ${lot.number} – ${lot.title ?? "sans intitulé"}` : null,
    winner: request.winner,
    winnerCity: null,
    amount: request.amount,
    awardedAt: request.awardedAt,
    offersReceived: null,
    source: request.source,
    won: request.won,
  };
  const existing = MOCK_AWARDS.findIndex((item) => item.tenderId === tender.id && item.lotNumber === request.lotNumber);
  MOCK_AWARDS.splice(existing < 0 ? MOCK_AWARDS.length : existing, existing < 0 ? 0 : 1, award);
  const status = tender.followUpStatus;
  if (request.won && status !== "AWARDED" && status !== "SIGNED") {
    return followUp(id, { status: "AWARDED" });
  }
  return !request.won && status === "SUBMITTED" ? followUp(id, { status: "REJECTED", comment: request.reason }) : tender;
}

function follow(id: string, followed: boolean): undefined {
  const tender = find(id);
  tender.followed = followed;
  state.followed[tender.id] = followed;
  saveState();
  return undefined;
}

/** Correction of the type of a piece; kept until the next reload. */
function changePieceType(id: string, body: unknown): DocumentInfo {
  const document = Object.values(MOCK_DOSSIERS)
    .flat()
    .flatMap((dossier) => dossier.documents)
    .find((candidate) => candidate.id === Number(id));
  if (!document) {
    throw new ApiError(404, "Élément introuvable.");
  }
  document.pieceType = (body as { pieceType: PieceType }).pieceType;
  document.pieceTypeCorrected = true;
  return document;
}

/**
 * Pages of the latest consultation file containing every searched term,
 * synonyms of the trade included, in the order of the documents.
 */
function searchDocuments(id: string, url: URL): DocumentHit[] {
  const tender = find(id);
  const text = url.searchParams.get("q")?.trim();
  if (!text) {
    return [];
  }
  const terms = searchTerms(text);
  const documents = MOCK_DOSSIERS[tender.id]?.[0]?.documents ?? [];
  return documents.flatMap((document) =>
    (MOCK_PAGES[document.id] ?? [])
      .filter((page) => terms.every((words) => words.some((word) => startsWord(normalize(page.text), word))))
      .map((page) => ({
        documentId: document.id,
        fileName: document.fileName,
        pieceType: document.pieceType,
        pageNumber: page.pageNumber,
        excerpt: page.text,
        readable: document.readable,
      })),
  );
}

// --- Other screens ----------------------------------------------------------

function lastBoampRun(): CollectRun {
  const start = new Date();
  start.setHours(start.getHours() >= 13 ? 13 : 7, 0, 0, 0);
  const today = start.toISOString().slice(0, 10);
  const noticesNew = tenders.filter((tender) => tender.publishedAt === today).length;
  return {
    id: 1,
    source: "BOAMP",
    trigger: "SCHEDULED",
    status: "SUCCESS",
    sinceDate: today,
    untilDate: today,
    startedAt: start.toISOString(),
    finishedAt: new Date(start.getTime() + 95_000).toISOString(),
    noticesReceived: 214,
    noticesNew,
    noticesKnown: 214 - noticesNew,
    noticesRejected: 0,
    tendersCreated: noticesNew,
    tendersUpdated: 0,
    noticesIgnored: 0,
    noticeErrors: 0,
    errorMessage: null,
  };
}

/** The address of the platform given by the notice of the tender: a link to open by hand. */
function dceLinks(tender: TenderDetail): DceLink[] {
  if (!tender.platformUrl) {
    return [];
  }
  const seen = `${tender.publishedAt ?? new Date().toISOString().slice(0, 10)}T07:00:00Z`;
  // No platform is allowed in the demo either: an eligible file is to be obtained by hand.
  const matching = alerts.filter((alert) => alert.active && matchesAlert(tender, alert));
  const eligible = matching.length > 0 && inTab(tender, "ALL");
  return [
    {
      id: tender.id,
      source: tender.source,
      url: tender.platformUrl,
      platform: new URL(tender.platformUrl).hostname.replace(/^www./, ""),
      status: eligible ? "AUTOMATED_ACCESS_NOT_AUTHORIZED" : "NOT_ELIGIBLE",
      statusDetail: eligible
        ? "Accès automatisé non autorisé : aucune plateforme n'est autorisée. Le lien reste disponible pour une action manuelle autorisée."
        : "Ne correspond à aucune veille active",
      firstSeenAt: seen,
      lastSeenAt: seen,
      checkedAt: null,
      attempts: 0,
      nextAttemptAt: null,
      fetchedAt: null,
      fileCount: null,
      eligibility: eligible ? "ELIGIBLE" : "NOT_ELIGIBLE",
      eligibilityReason: eligible
        ? `Correspond à ${matching.length} ${matching.length > 1 ? "veilles actives" : "veille active"}`
        : "Ne correspond à aucune veille active",
      yourAlerts: matching.map((alert) => alert.name),
      platformAllowed: false,
      actionRequired: eligible,
    },
  ];
}

/** No file is retrieved in the demo: no platform is allowed. */
function dceSummary(): DceSummary {
  const links = tenders.flatMap((tender) => dceLinks(tender));
  const eligible = links.filter((link) => link.eligibility === "ELIGIBLE").length;
  return {
    eligibility: { ELIGIBLE: eligible, NOT_ELIGIBLE: links.length - eligible, INDETERMINATE: 0 },
    links: { AUTOMATED_ACCESS_NOT_AUTHORIZED: eligible, NOT_ELIGIBLE: links.length - eligible },
    outOfDate: 0,
    evaluating: false,
    usedBytes: 0,
    reservedBytes: 0,
    quotaBytes: 3_000_000_000,
    allowedPlatforms: [],
    workerEnabled: false,
    concurrency: 2,
    maxAttempts: 5,
    maxFileSizeBytes: 524_288_000,
  };
}

function refuseRetry(): never {
  throw new ApiError(409, "Accès automatisé non autorisé : aucune plateforme n'est autorisée.");
}

function collectJournal(): CollectJournal {
  return { running: false, runs: [lastBoampRun()] };
}

function collectSources(): CollectSource[] {
  const run = lastBoampRun();
  const next = new Date(run.startedAt);
  next.setHours(next.getHours() === 7 ? 13 : 31, 0, 0, 0);
  return [
    {
      source: "BOAMP",
      access: "AUTOMATED",
      active: true,
      running: false,
      lastRun: run,
      lastSuccess: run,
      lastFailure: null,
      nextRun: next.toISOString(),
      workingHoursSinceSuccess: 0,
      overdue: false,
      catchingUp: false,
      switchable: true,
    },
  ];
}

const NOT_ENABLED =
  "L'analyse par IA est préparée mais désactivée sur ce serveur (analysis.enabled=false) : aucun document n'est envoyé.";

// No simulated analysis: the demo shows the AI analysis as it is delivered, disabled.
const NO_ANALYSIS: TenderAnalysis = { configured: false, unavailableReason: NOT_ENABLED, grid: [], latest: null, history: [] };

const ANALYSIS_CONFIGURATION: AnalysisConfiguration = {
  state: "DISABLED",
  message: NOT_ENABLED,
  enabled: false,
  provider: "none",
  model: null,
  externalTransmissionAllowed: false,
  availableProviders: [],
  problems: [],
  paused: false,
  settingsUpdatedAt: null,
  settingsUpdatedBy: null,
  limits: {
    maxCharacters: 400000,
    maxDocumentsPerTender: 10,
    maxOutputTokens: 8000,
    maxConcurrentRequests: 1,
    maxAttempts: 3,
    requestTimeoutSeconds: 300,
    monthlyBudget: null,
    pricesSet: false,
  },
  queue: { PENDING: 0, PROCESSING: 0, DONE: 0, FAILED: 0, RETRY_WAITING: 0, CANCELLED: 0 },
  monthToDate: { inputTokens: 0, outputTokens: 0, estimatedCost: null, byUse: [] },
};

const NO_QUALITY: AnalysisQuality = { done: 0, failed: 0, totalCost: null, averageCost: null, fields: [] };

const PRICING_SETTINGS: PricingSettings = {
  vatRate: 0.2,
  coefficients: { SUPPLY: 1, LABOR: 1, SERVICE: 1, TRAVEL: 1, RENTAL: 1, SUBCONTRACT: 1, LUMP_SUM: 1, OTHER: 1 },
  agencyFeeRate: 0.05,
  overheadRate: 0.05,
  serviceFeeRate: 0.05,
  priceIndexRate: 0.03,
  aggressiveRate: -0.1,
  cautiousRate: 0.08,
  minMarginRate: 0.15,
  updatedBy: null,
  updatedAt: "2026-10-01T08:00:00Z",
};

// --- Routing ----------------------------------------------------------------

type Route = [method: string, path: RegExp, handle: (id: string, url: URL, body: unknown) => unknown];

const ROUTES: Route[] = [
  ["GET", /^\/api\/auth\/me$/, () => MOCK_USER],
  ["POST", /^\/api\/auth\/login$/, () => MOCK_USER],
  ["POST", /^\/api\/auth\/logout$/, () => undefined],
  ["GET", /^\/api\/collect-runs$/, () => collectJournal()],
  ["GET", /^\/api\/collect-runs\/sources$/, () => collectSources()],
  // The demo data has no duplicates.
  ["GET", /^\/api\/duplicates$/, () => []],
  ["GET", /^\/api\/duplicates\/decisions$/, () => []],
  ["GET", /^\/api\/duplicates\/batch$/, () => ({ token: "", merges: [], leftForReview: 0 })],
  ["GET", /^\/api\/tenders$/, (_, url) => search(url.searchParams)],
  ["GET", /^\/api\/tenders\/counts$/, (_, url) => counts(url.searchParams)],
  ["GET", /^\/api\/tenders\/status-counts$/, (_, url) => statusCounts(url.searchParams)],
  ["GET", /^\/api\/tenders\/(\d+)$/, (id) => toDetail(find(id))],
  ["PUT", /^\/api\/tenders\/(\d+)\/follow-up$/, (id, _, body) => toDetail(followUp(id, body))],
  ["PUT", /^\/api\/tenders\/(\d+)\/award$/, (id, _, body) => toDetail(recordAward(id, body))],
  // The demo keeps no history of the statuses.
  ["GET", /^\/api\/tenders\/(\d+)\/history$/, (id) => find(id) && []],
  ["PUT", /^\/api\/tenders\/(\d+)\/follow$/, (id) => follow(id, true)],
  ["DELETE", /^\/api\/tenders\/(\d+)\/follow$/, (id) => follow(id, false)],
  ["GET", /^\/api\/tenders\/(\d+)\/dossiers$/, (id) => MOCK_DOSSIERS[find(id).id] ?? []],
  ["GET", /^\/api\/tenders\/(\d+)\/dce-links$/, (id) => dceLinks(find(id))],
  ["GET", /^\/api\/dce-links\/(\d+)\/events$/, () => []],
  ["GET", /^\/api\/dce\/summary$/, () => dceSummary()],
  ["GET", /^\/api\/dce\/events$/, () => []],
  ["POST", /^\/api\/dce-links\/(\d+)\/retry$/, () => refuseRetry()],
  ["GET", /^\/api\/tenders\/(\d+)\/analysis$/, (id) => find(id) && NO_ANALYSIS],
  ["GET", /^\/api\/analyses\/configuration$/, () => ANALYSIS_CONFIGURATION],
  ["GET", /^\/api\/analyses\/quality$/, () => NO_QUALITY],
  ["GET", /^\/api\/analyses$/, () => []],
  ["GET", /^\/api\/tenders\/(\d+)\/documents\/search$/, (id, url) => searchDocuments(id, url)],
  ["GET", /^\/api\/tenders\/(\d+)\/awards$/, (id) => MOCK_AWARDS.filter((award) => award.tenderId === find(id).id)],
  ["PUT", /^\/api\/documents\/(\d+)\/piece-type$/, (id, _, body) => changePieceType(id, body)],
  ["GET", /^\/api\/awards$/, (_, url) => searchAwards(url.searchParams)],
  ["GET", /^\/api\/alerts$/, () => alerts.map(alertSummary)],
  ["POST", /^\/api\/alerts$/, (_, __, body) => createAlert(body)],
  ["PUT", /^\/api\/alerts\/(\d+)$/, (id, _, body) => updateAlert(id, body)],
  ["DELETE", /^\/api\/alerts\/(\d+)$/, (id) => deleteAlert(id)],
  ["POST", /^\/api\/alerts\/(\d+)\/viewed$/, (id) => markAlertViewed(id)],
  // Estimates: none in the demonstration; their changes answer « indisponible ».
  ["GET", /^\/api\/tenders\/(\d+)\/estimates$/, (id) => find(id) && []],
  ["GET", /^\/api\/estimates$/, () => []],
  ["GET", /^\/api\/pricing-settings$/, () => PRICING_SETTINGS],
  ["GET", /^\/api\/pricing-rates$/, () => []],
  ["GET", /^\/api\/suppliers$/, () => []],
  ["GET", /^\/api\/suppliers\/offers$/, () => ({ content: [], total: 0, page: 0, size: 50 })],
  ["GET", /^\/api\/estimate-assistant$/, () => ({ available: false, message: NOT_ENABLED })],
  // Memoirs: none in the demonstration; their changes answer « indisponible ».
  ["GET", /^\/api\/memoirs$/, () => []],
  // Answers: none in the demonstration; their changes answer « indisponible ».
  ["GET", /^\/api\/responses$/, () => []],
  ["GET", /^\/api\/administrative-forms$/, () => []],
  ["GET", /^\/api\/equipment-sheets$/, () => []],
  ["GET", /^\/api\/tenders\/(\d+)\/equipment$/, () => []],
  [
    "GET",
    /^\/api\/tenders\/(\d+)\/technical-choices$/,
    () => ({
      saved: false,
      choices: {
        valorisation: null,
        roof: null,
        requestedKwc: null,
        yieldKwhKwc: null,
        productionMwh: null,
        constraints: null,
        siteAccess: null,
        safety: null,
        subcontracting: null,
        planning: null,
        notes: null,
      },
      aiSources: {},
      equipment: [],
      requirements: [],
      questions: [],
      quantities: [],
      planes: [],
      sizing: {
        modules: 0,
        installedKwc: null,
        gapPercent: null,
        inverterKva: null,
        dcAcRatio: null,
        planeModules: null,
        expectedMwh: null,
        warnings: [],
      },
      prefilledAt: null,
      domains: [],
      analysisDone: false,
      updatedBy: null,
      updatedAt: null,
      validatedBy: null,
      validatedAt: null,
      powers: [],
      hasFile: false,
    }),
  ],
  ["GET", /^\/api\/ai-works$/, () => []],
  ["GET", /^\/api\/incidents$/, () => []],
  ["GET", /^\/api\/tenders\/\d+\/notice$/, () => ({ contacts: [], visit: null, criteria: [], facts: [], lotContents: {} })],
  [
    "GET",
    /^\/api\/ai-calls\/summary$/,
    () => ({ typicalSeconds: null, calls: 0, inputTokens: 0, outputTokens: 0, cost: null, seconds: null, typicalCost: null, monthCost: null }),
  ],
  [
    "GET",
    /^\/api\/tenders\/(\d+)\/response$/,
    (id) => find(id) && { steps: [], analysisDone: false, pieces: [], documents: [] },
  ],
  ["GET", /^\/api\/memoir-library$/, () => []],
  ["GET", /^\/api\/memoir-library\/guide$/, () => ({ progress: { running: false, done: 0, total: 0, error: null }, domains: [] })],
  // The company: empty in the demonstration; its changes answer « indisponible ».
  ["GET", /^\/api\/company\/profile$/, () => ({ interventionDepartments: [], logo: null, updatedAt: "2026-10-01T08:00:00Z" })],
  ["GET", /^\/api\/company\/overview$/, () => ({ counts: {}, expiries: [], warningDays: 60, documentsWithoutFile: 0 })],
  ["GET", /^\/api\/company\/[a-z-]+$/, () => []],
];

export async function mockApi<T>(method: string, path: string, body?: unknown): Promise<T> {
  await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
  const url = new URL(path, window.location.origin);
  for (const [routeMethod, pattern, handle] of ROUTES) {
    const match = url.pathname.match(pattern);
    if (match && routeMethod === method) {
      // A copy, as a response parsed from JSON would be.
      const result = handle(match[1], url, body);
      return (result === undefined ? undefined : structuredClone(result)) as T;
    }
  }
  throw new ApiError(501, "Fonction indisponible avec les données de démonstration.");
}
