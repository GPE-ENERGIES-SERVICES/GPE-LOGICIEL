import { formatValue } from "@/lib/analysis";
import type { GridField, TenderAnalysis } from "@/types/analysis";
import type {
  CctpAnalysis,
  EquipmentLine,
  PowerLine,
  RcCcapAnalysis,
  ReadPart,
  ReadPoint,
  ReadSource,
} from "@/types/specialAnalysis";

import { getTenderAnalysis } from "./analysisApi";

/*
 * The RC / CCAP and the CCTP are read by the same analysis as the fiche IA:
 * their tabs regroup the fields of its grid, by piece, without another call to the AI.
 */

type Reader = {
  done: boolean;
  /** The answers of a field, corrections applied, rejected and absent ones left out. */
  values: (key: string) => { text: string; source: ReadSource | null }[];
  label: (key: string) => string;
};

function reader(analysis: TenderAnalysis, tenderId: number): Reader {
  const fields = analysis.latest?.fields ?? [];
  const labels = new Map(analysis.grid.map((field) => [field.key, field.label]));
  const grids = new Map(analysis.grid.map((field) => [field.key, field]));
  const readable = new Set((analysis.latest?.documents ?? []).filter((d) => d.readable).map((d) => d.id));
  return {
    done: fields.length > 0,
    values: (key) =>
      fields
        .filter((field) => field.key === key && field.state !== "NOT_INDICATED" && field.decision !== "REJECTED")
        .map((field) => ({
          text: shown(grids.get(key)?.kind, (field.correctedValue ?? field.value ?? "").trim()),
          source: { field, grid: grids.get(key), readable: field.documentId !== null && readable.has(field.documentId), tenderId },
        }))
        .filter((value) => value.text !== ""),
    label: (key) => labels.get(key) ?? key,
  };
}

/** « Reseaux_indA.pdf, page 1 », without the folders of the DCE. */
function documentOf(source: ReadSource | null): string | null {
  const name = source?.field.documentName?.replace(/^.*\//, "");
  return name ? `${name}, page ${source?.field.pageNumber}` : null;
}

/** A value as the fiche IA shows it: a date as « 07/08/2026 à 12:00 », an amount in euros. */
function shown(kind: GridField["kind"] | undefined, text: string): string {
  return text === "" ? "" : formatValue(kind, text);
}


/** « Sujet : valeur » read as its subject and its value; otherwise the label of the field. */
function split(text: string, fallback: string): { label: string; text: string } {
  const at = text.indexOf(" : ");
  return at > 0 && at <= 60 ? { label: text.slice(0, at), text: text.slice(at + 3) } : { label: fallback, text };
}

/** « Modules photovoltaïques » as its words, without accents nor plural, to compare two names of an equipment. */
function words(label: string): string[] {
  return label
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((word) => word.replace(/s$/, ""));
}

function sameEquipment(one: string, other: string): boolean {
  const [short, long] = [words(one), words(other)].sort((a, b) => a.length - b.length);
  return short.length > 0 && short.every((word, index) => word === long[index]);
}

/**
 * The equipment then the quantities, a number of units going on the line of
 * its equipment when a single one of each fits: « 2 onduleurs » for two models
 * does not say how many of each, so it keeps its own line.
 */
function withQuantities(equipment: EquipmentLine[], quantities: EquipmentLine[]): EquipmentLine[] {
  const units = quantities.filter((line) => /^\d[\d\s]*u\b/.test(line.quantity ?? ""));
  const placed = new Set<EquipmentLine>();
  const lines = equipment.map((line) => {
    const fitting = units.filter((unit) => sameEquipment(line.designation, unit.designation));
    const alone = equipment.filter((other) => fitting.some((unit) => sameEquipment(other.designation, unit.designation)));
    if (fitting.length !== 1 || alone.length !== 1) {
      return line;
    }
    placed.add(fitting[0]);
    return { ...line, quantity: fitting[0].quantity, quantitySource: fitting[0].source };
  });
  return [...lines, ...quantities.filter((line) => !placed.has(line))];
}

/** One point per answer; the answers of a list after the first keep the label empty, so it reads as a list. */
function points(read: Reader, key: string, level?: ReadPoint["level"]): ReadPoint[] {
  return read.values(key).map((value, index) => ({
    label: index === 0 ? read.label(key) : "",
    text: value.text,
    source: value.source,
    ...(level ? { level } : {}),
  }));
}

function part(read: Reader, title: string, keys: string[]): ReadPart {
  return { title, points: keys.flatMap((key) => points(read, key)) };
}

function nonEmpty(parts: ReadPart[]): ReadPart[] {
  return parts.filter((p) => p.points.length > 0);
}

export async function getRcCcapAnalysis(tenderId: number): Promise<RcCcapAnalysis> {
  const analysis = await getTenderAnalysis(tenderId);
  const read = reader(analysis, tenderId);
  return {
    done: read.done,
    analysis,
    rc: nonEmpty([
      part(read, "Procédure", ["procedure", "contract_type", "groupement"]),
      part(read, "Remise de l'offre", [
        "deadline",
        "questions_deadline",
        "submission_platform",
        "offer_validity",
        "site_visit",
        "site_visit_details",
      ]),
      part(read, "Lots, variantes et options", ["lots", "variants", "tranches_options"]),
      part(read, "Jugement des offres", ["award_criteria"]),
      part(read, "Pièces à fournir", [
        "application_documents",
        "offer_documents",
        "references_required",
        "financial_capacity",
      ]),
    ]),
    ccap: nonEmpty([
      part(read, "Délais", ["duration", "preparation_period", "renewals"]),
      part(read, "Prix et paiement", ["price_form", "payment_terms"]),
      { title: "Pénalités", points: points(read, "late_penalties", "HIGH") },
      part(read, "Garanties et assurances", ["guarantees", "insurance"]),
      part(read, "Sous-traitance et clauses", ["subcontracting", "environmental_social_clauses"]),
    ]),
  };
}

export async function getCctpAnalysis(tenderId: number): Promise<CctpAnalysis> {
  const analysis = await getTenderAnalysis(tenderId);
  const read = reader(analysis, tenderId);
  const equipment: EquipmentLine[] = read.values("tech_designer_equipment").map((value) => {
    const { label, text } = split(value.text, "Matériel");
    return {
      designation: label,
      requirement: text,
      quantity: null,
      source: value.source,
    };
  });
  const quantities: EquipmentLine[] = read.values("tech_quantities").map((value) => {
    const { label, text } = split(value.text, "Quantité");
    return {
      designation: label,
      requirement: null,
      quantity: text,
      source: value.source,
    };
  });
  // As written in the pieces, never added up: several values mean the pieces differ.
  const line = (key: string, item: string): PowerLine[] =>
    read.values(key).map((value) => ({
      item,
      power: value.text,
      document: documentOf(value.source),
      source: value.source,
    }));
  const power = [
    ...line("tech_power", "Puissance crête"),
    ...line("tech_yield", "Productible"),
    ...line("tech_production", "Production annuelle"),
  ];
  const subject = (key: string): ReadPoint[] =>
    read.values(key).map((value) => ({
      ...split(value.text, read.label(key)),
      source: value.source,
    }));
  return {
    done: read.done,
    analysis,
    equipment: withQuantities(equipment, quantities),
    choices: [
      ...subject("tech_requirements"),
      ...points(read, "tech_valorisation"),
      ...points(read, "tech_roof"),
      ...points(read, "tech_planes"),
      ...points(read, "technical_standards"),
    ],
    power,
    totalPower: null,
    site: subject("tech_site"),
    vigilance: read.values("tech_inconsistencies").map((value) => ({
      label: "Incohérence",
      text: value.text,
      source: value.source,
      level: "HIGH" as const,
    })),
  };
}
