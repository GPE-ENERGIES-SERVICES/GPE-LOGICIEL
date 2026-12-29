import type { Analysis, ExtractedField } from "@/types/analysis";

/** Each entry states a difference by itself (« 162 kWc au CCTP ou 179 kWc au plan ? »): the others are other subjects. */
const SELF_EXPLAINED = "tech_inconsistencies";

/** Why a value is « Contradictoire » or « Ambiguë », with the other values read; null when nothing is to be explained. */
export function doubt(
  field: ExtractedField,
  analysis: Pick<Analysis, "fields" | "noticeDeadline">,
): { why: string; others: ExtractedField[]; notice: string | null } | null {
  if (field.decision !== null || field.key === SELF_EXPLAINED) {
    return null;
  }
  if (field.state === "AMBIGUOUS") {
    return {
      why: "Le passage peut se lire de plusieurs façons : l'IA a gardé la valeur la plus probable.",
      others: [],
      notice: null,
    };
  }
  if (field.state !== "CONTRADICTORY") {
    return null;
  }
  const others = analysis.fields.filter(
    (other) =>
      other.key === field.key &&
      other.id !== field.id &&
      other.state === "CONTRADICTORY" &&
      other.decision !== "REJECTED" &&
      other.value !== field.value,
  );
  const notice = field.key === "deadline" && others.length === 0 ? analysis.noticeDeadline : null;
  return {
    why:
      others.length > 0
        ? "Les documents ne donnent pas la même valeur. On lit aussi :"
        : notice
          ? "L'avis publié donne une autre date :"
          : "L'IA a relevé une valeur différente dans le DCE, sans la citer : à vérifier dans le document.",
    others,
    notice,
  };
}
