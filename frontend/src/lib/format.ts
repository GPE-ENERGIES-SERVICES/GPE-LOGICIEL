import type { DocumentState, DossierStatus, PieceType } from "@/types/document";
import type {
  FollowUpStatus,
  MarketType,
  NoticeKind,
  ProcedureType,
  TenderStatus,
  TenderTab,
} from "@/types/tender";

export const NOT_INDICATED = "Non indiqué";

/** Text in lower case and without accents, to compare words as a search does. */
export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

const TIME_ZONE = "Europe/Paris";

const dateTimeFormat = new Intl.DateTimeFormat("fr-FR", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const amountFormat = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

/** An instant shown in Paris time, for example "15/11/2026 à 12:00". */
export function formatDateTime(value: string | null): string {
  if (!value) {
    return NOT_INDICATED;
  }
  const parts = Object.fromEntries(dateTimeFormat.formatToParts(new Date(value)).map((p) => [p.type, p.value]));
  return `${parts.day}/${parts.month}/${parts.year} à ${parts.hour}:${parts.minute}`;
}

const longDateTimeFormat = new Intl.DateTimeFormat("fr-FR", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** An instant shown in full in Paris time, for example "15 novembre 2026 à 12:00". */
export function formatLongDateTime(value: string | null): string {
  if (!value) {
    return NOT_INDICATED;
  }
  const parts = Object.fromEntries(longDateTimeFormat.formatToParts(new Date(value)).map((p) => [p.type, p.value]));
  return `${parts.day} ${parts.month} ${parts.year} à ${parts.hour}:${parts.minute}`;
}

/** A calendar date (yyyy-MM-dd), shown as dd/MM/yyyy. */
export function formatDate(value: string | null): string {
  if (!value) {
    return NOT_INDICATED;
  }
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

/** A place without the European code of its area: « FRK23 - Drôme, Valence » reads « Valence », « FRL05 - Var » reads « Var ». */
export function formatPlace(location: string): string {
  const coded = /^FR[A-Z0-9]* - ([^,]+)(?:,\s*([\s\S]+))?$/.exec(location);
  return coded ? (coded[2] ?? coded[1]) : location;
}

export function formatAmount(value: number | null): string {
  return value === null ? NOT_INDICATED : `${amountFormat.format(value)} HT`;
}

export function formatDaysLeft(deadline: string | null, now: Date = new Date()): string {
  if (!deadline) {
    return "Date limite non indiquée";
  }
  const remaining = new Date(deadline).getTime() - now.getTime();
  if (remaining < 0) {
    return "Date limite dépassée";
  }
  // Days of the calendar: tomorrow at noon is « Demain », even less than 24 hours away.
  const days = Math.round((new Date(deadline).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days < 2) {
    return days === 0 ? "Aujourd'hui" : "Demain";
  }
  return `${days} jours restants`;
}

export type DeadlineLevel = "unknown" | "passed" | "critical" | "close" | "normal";

/** A deadline in less than 3 days is critical, in less than a week it is close. */
export function deadlineLevel(deadline: string | null, now: Date = new Date()): DeadlineLevel {
  if (!deadline) {
    return "unknown";
  }
  const remaining = new Date(deadline).getTime() - now.getTime();
  if (remaining < 0) {
    return "passed";
  }
  if (remaining < 3 * 86_400_000) {
    return "critical";
  }
  return remaining < 7 * 86_400_000 ? "close" : "normal";
}

export function orNotIndicated(value: string | null | undefined): string {
  return value && value.trim() ? value : NOT_INDICATED;
}

/**
 * Title of a lot as read: simplified BOAMP notices write "2 : Bardage. Bardage"
 * (number, title, then a description repeating it), shown "Bardage". Any
 * other wording is kept as published.
 */
export function lotTitle(number: string, title: string | null): string | null {
  if (!title) {
    return title;
  }
  const prefix = `${number} : `;
  if (!title.startsWith(prefix)) {
    return title;
  }
  const text = title.slice(prefix.length).trim();
  const repeated = text.match(/^([\s\S]+?)\.\s+([\s\S]+?)\.?$/);
  return repeated && repeated[1].trim() === repeated[2].trim() ? repeated[1].trim() : text;
}

export const MARKET_TYPE_LABELS: Record<MarketType, string> = {
  WORKS: "Travaux",
  SERVICES: "Services",
  SUPPLIES: "Fournitures",
};

export const PROCEDURE_LABELS: Record<ProcedureType, string> = {
  OPEN: "Appel d'offres ouvert",
  RESTRICTED: "Appel d'offres restreint",
  NEGOTIATED: "Procédure négociée",
  COMPETITIVE_DIALOGUE: "Dialogue compétitif",
  ADAPTED: "Procédure adaptée (MAPA)",
  CONCESSION: "Concession / DSP",
  QUALIFICATION_SYSTEM: "Système de qualification",
  PRIOR_INFORMATION_CALL: "Préinformation valant mise en concurrence",
  PURCHASE_PROJECT: "Projet d'achat (prévisionnel)",
  OTHER: "Autre procédure",
};

export const STATUS_LABELS: Record<TenderStatus, string> = {
  ACTIVE: "Actif",
  CLOSED: "Clos",
  CANCELLED: "Annulé",
  UNSUCCESSFUL: "Sans suite",
};

/** The statuses in the order of the life of a tender, as listed everywhere; « NO GO » is only said in the decision. */
export const FOLLOW_UP_LABELS: Record<FollowUpStatus, string> = {
  NEW: "Nouveau",
  TO_STUDY: "À analyser",
  RESPONDING: "En préparation",
  SUBMITTED: "Réponse envoyée",
  AWARDED: "Attribué",
  SIGNED: "Signé",
  REJECTED: "Refusé",
  DISMISSED: "Écarté",
};

const BEFORE_RESULT: FollowUpStatus[] = ["NEW", "TO_STUDY", "RESPONDING", "SUBMITTED", "DISMISSED"];

/**
 * Statuses a tender may take next, the same rules as FollowUpStatus.canBecome
 * on the server: free before the answer, then the result. AWARDED adds the
 * tender to « Marchés attribués ».
 */
export const FOLLOW_UP_NEXT: Record<FollowUpStatus, FollowUpStatus[]> = {
  NEW: BEFORE_RESULT,
  TO_STUDY: BEFORE_RESULT,
  RESPONDING: [...BEFORE_RESULT, "AWARDED", "REJECTED"],
  DISMISSED: BEFORE_RESULT,
  SUBMITTED: [...BEFORE_RESULT, "AWARDED", "REJECTED"],
  AWARDED: ["AWARDED", "SIGNED", "REJECTED", "SUBMITTED"],
  REJECTED: ["REJECTED", "AWARDED", "SUBMITTED"],
  SIGNED: ["SIGNED", "AWARDED"],
};

/**
 * Every status, in display order, with why it cannot be chosen from the
 * current one: the choice shows them all, those not allowed greyed.
 */
export function followUpChoices(current: FollowUpStatus): { status: FollowUpStatus; blocked: string | null }[] {
  return (Object.keys(FOLLOW_UP_LABELS) as FollowUpStatus[]).map((status) => {
    const allowed = status === current || FOLLOW_UP_NEXT[current].includes(status);
    const blocked =
      status === "SIGNED" ? "après Attribué" : ["AWARDED", "REJECTED"].includes(status) ? "après la préparation" : "résultat déjà connu";
    return { status, blocked: allowed ? null : blocked };
  });
}

/** Class of the colour of a status, "status-to-study" for TO_STUDY. */
export function followUpClass(status: FollowUpStatus): string {
  return `status-${status.toLowerCase().replace("_", "-")}`;
}

/** Tabs of the tender list, in display order. */
export const TENDER_TAB_LABELS: Record<TenderTab, string> = {
  NEW: "Nouveaux",
  TO_PROCESS: "À traiter",
  FOLLOWED: "Mes suivis",
  ALL: "Tous",
  DISMISSED: "Écartés",
  ARCHIVED: "Archivés",
  FILTERED_OUT: "Hors critères",
  UPCOMING: "À venir",
};

/** The domains of GPE; the same codes as AlertService.ACTIVITIES on the server. */
export const ACTIVITY_LABELS: Record<string, string> = {
  ELECTRICITY: "CFO / CFA",
  PHOTOVOLTAIC: "Photovoltaïque (PV)",
  IRVE: "IRVE (bornes de recharge)",
};

/** Short name of a domain, for a badge. */
export const ACTIVITY_SHORT: Record<string, string> = {
  ELECTRICITY: "CFO / CFA",
  PHOTOVOLTAIC: "PV",
  IRVE: "IRVE",
};

export const NOTICE_KIND_LABELS: Record<NoticeKind, string> = {
  INITIAL: "Avis initial",
  RECTIFICATION: "Rectificatif",
  AWARD: "Avis d'attribution",
  CANCELLATION: "Avis d'annulation",
};

export const PIECE_TYPE_LABELS: Record<PieceType, string> = {
  RC: "Règlement de consultation (RC)",
  CCAP: "CCAP",
  CCTP: "CCTP",
  AE: "Acte d'engagement (AE)",
  DPGF: "DPGF",
  BPU: "BPU",
  DQE: "DQE",
  PLAN: "Plan",
  NOTICE: "Avis",
  OTHER: "Autre pièce",
};

export const DOCUMENT_STATE_LABELS: Record<DocumentState, string> = {
  PENDING: "En attente de lecture",
  READ: "Lu",
  SCANNED: "Lu en partie (scan)",
  FAILED: "Non analysé (échec)",
  NOT_ANALYZED: "Non analysé",
};

export const DOSSIER_STATUS_LABELS: Record<DossierStatus, string> = {
  PENDING: "En attente",
  PROCESSING: "Lecture en cours",
  DONE: "Lecture terminée",
  FAILED: "Échec de la lecture",
};

export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}

const FILE_FORMATS: Record<string, string> = {
  pdf: "PDF",
  doc: "Word",
  docx: "Word",
  odt: "Texte",
  rtf: "Texte",
  xls: "Excel",
  xlsx: "Excel",
  xlsm: "Excel",
  ods: "Tableur",
  csv: "CSV",
  dwg: "Plan DWG",
  dxf: "Plan DXF",
  jpg: "Image",
  jpeg: "Image",
  png: "Image",
  tif: "Image",
  tiff: "Image",
  zip: "Archive",
};

/** Format of a file, from its extension: "PDF", "Excel"… */
export function fileFormat(fileName: string): string {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  return FILE_FORMATS[extension] ?? extension.toUpperCase();
}
