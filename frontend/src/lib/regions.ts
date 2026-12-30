/** Departments of each region of France. */
export const REGIONS: Record<string, string[]> = {
  "Auvergne-Rhône-Alpes": ["01", "03", "07", "15", "26", "38", "42", "43", "63", "69", "73", "74"],
  "Bourgogne-Franche-Comté": ["21", "25", "39", "58", "70", "71", "89", "90"],
  Bretagne: ["22", "29", "35", "56"],
  "Centre-Val de Loire": ["18", "28", "36", "37", "41", "45"],
  Corse: ["2A", "2B"],
  "Grand Est": ["08", "10", "51", "52", "54", "55", "57", "67", "68", "88"],
  "Hauts-de-France": ["02", "59", "60", "62", "80"],
  "Île-de-France": ["75", "77", "78", "91", "92", "93", "94", "95"],
  Normandie: ["14", "27", "50", "61", "76"],
  "Nouvelle-Aquitaine": ["16", "17", "19", "23", "24", "33", "40", "47", "64", "79", "86", "87"],
  Occitanie: ["09", "11", "12", "30", "31", "32", "34", "46", "48", "65", "66", "81", "82"],
  "Pays de la Loire": ["44", "49", "53", "72", "85"],
  "Provence-Alpes-Côte d'Azur": ["04", "05", "06", "13", "83", "84"],
  "Outre-mer": ["971", "972", "973", "974", "976"],
};

/** Above this many names, only their count is shown: a long list of numbers tells nothing. */
const MAX_LISTED = 6;

/** Departments in a few words: « Bretagne, 13, 83 », « 79 départements », « France entière ». */
export function describeDepartments(codes: string[]): string {
  const chosen = new Set(codes);
  if (chosen.size >= 90) {
    return "France entière";
  }
  const regions = Object.entries(REGIONS).filter(([, members]) => members.every((code) => chosen.has(code)));
  const covered = new Set(regions.flatMap(([, members]) => members));
  const names = [...regions.map(([name]) => name), ...codes.filter((code) => !covered.has(code))];
  return names.length > MAX_LISTED ? `${chosen.size} départements` : names.join(", ");
}
