import type { Analysis, ExtractedField, GridField, TenderAnalysis } from "@/types/analysis";

/** The field of the fiche IA a value comes from: its ✓ opens the same source and actions. */
export type ReadSource = {
  field: ExtractedField;
  analysis: Analysis;
  grid: GridField | undefined;
  readable: boolean;
  tenderId: number;
};

/** A point read in a piece of the DCE, with where it was found ("CCAP art. 10.2", "RC p. 4"). */
export type ReadPoint = {
  label: string;
  text: string;
  source: ReadSource | null;
  /** For a point of vigilance: how much it weighs on the price or the risk. */
  level?: "HIGH" | "MEDIUM" | "LOW";
};

export type ReadPart = { title: string; points: ReadPoint[] };

/** The RC and the CCAP read as a costing reader does: how to answer, then what the contract costs. */
export type RcCcapAnalysis = {
  /** Whether the analysis of the DCE has answers to show. */
  done: boolean;
  /** The analysis they are read from, to follow it while it runs. */
  analysis: TenderAnalysis;
  rc: ReadPart[];
  ccap: ReadPart[];
};

export type EquipmentLine = {
  designation: string;
  /** Brand, reference or "ou équivalent" required by the CCTP. */
  requirement: string | null;
  quantity: string | null;
  source: ReadSource | null;
  /** Where the quantity was read, when it is another place than the equipment. */
  quantitySource?: ReadSource | null;
};

export type PowerLine = { item: string; power: string; source: ReadSource | null };

/** The CCTP read for the costing, in the order a costing reader works. */
export type CctpAnalysis = {
  /** Whether the analysis of the DCE has answers to show. */
  done: boolean;
  /** The analysis they are read from, to follow it while it runs. */
  analysis: TenderAnalysis;
  equipment: EquipmentLine[];
  choices: ReadPoint[];
  power: PowerLine[];
  totalPower: string | null;
  site: ReadPoint[];
  vigilance: ReadPoint[];
};
