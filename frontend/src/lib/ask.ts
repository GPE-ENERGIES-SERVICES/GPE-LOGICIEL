import { DEPARTMENTS } from "./departments.ts";
import { ACTIVITY_LABELS, formatDate, normalizeText } from "./format.ts";
import { REGIONS } from "./regions.ts";

/**
 * Understands a question typed in the question box, by rules and without AI. What is
 * recognised becomes the filters of the real lists; every other word stays a word to
 * find. Nothing is guessed: what was understood is given back, to be shown.
 */
export type Topic =
  | "tenders"
  | "prices"
  | "estimates"
  | "memoirs"
  | "responses"
  | "awards"
  | "expiries"
  /** What is left to do before an answer can be sent. */
  | "progress"
  /** Estimates with lines to complete or still in draft. */
  | "unfinished"
  /** Answers being prepared without any estimate. */
  | "unestimated"
  /** What the team already did with a buyer. */
  | "history"
  | "help"
  /** Words without any subject: looked for everywhere. */
  | "search"
  | "empty";

/** One thing understood; two filters of the same kind never add up. */
type Filter = { params: Record<string, string>; label: string };
export type FilterKind = "tab" | "where" | "activity" | "marketType" | "deadline" | "published" | "minAmount" | "maxAmount";

export type HelpEntry = { words: RegExp; title: string; answer: string; href: string };

export type Question = {
  topic: Topic;
  filters: Partial<Record<FilterKind, Filter>>;
  /** Words to find in the results, all of them. */
  words: string[];
  help: HelpEntry | null;
};

/** How to do things, and where; the most words found wins. */
export const HELP: HelpEntry[] = [
  { words: /double|verification|authentification|code par mail/g, title: "Activer la double vérification", answer: "Dans Paramètres › Mon compte, « Double vérification » : un code envoyé par mail sera demandé après votre mot de passe.", href: "/settings/account" },
  { words: /mots? de passe/g, title: "Changer son mot de passe", answer: "Dans Paramètres › Mon compte, cliquez sur « Changer » : le mot de passe actuel est vérifié, puis vous choisissez le nouveau.", href: "/settings/account" },
  { words: /utilisateurs?|collegues?|comptes?|droits/g, title: "Ajouter ou modifier un utilisateur", answer: "Un administrateur le fait dans Paramètres › Utilisateurs et droits : le bouton « Ajouter un utilisateur » donne un mot de passe provisoire.", href: "/settings/users" },
  { words: /theme|sombre|clair|preferences?|boite de questions?|page d ouverture/g, title: "Changer l'affichage", answer: "Le thème, le menu, la page d'ouverture et la boîte de questions se règlent dans Paramètres › Préférences.", href: "/settings/preferences" },
  { words: /criteres?|filtrage|hors criteres|sources?|collecte|boamp|ted/g, title: "Régler la collecte et les critères", answer: "Un administrateur choisit les sources et les critères dans Paramètres › Collecte. L'effet est montré avant d'enregistrer.", href: "/settings/collect" },
  { words: /\bia\b|cle|intelligence artificielle|consommation|plafond/g, title: "Régler l'IA", answer: "Un administrateur met l'IA en pause, change son plafond et teste sa clé dans Paramètres › Intelligence artificielle.", href: "/settings/ai" },
  { words: /doublons?/g, title: "Traiter les doublons", answer: "Les appels d'offres publiés deux fois se fusionnent dans Paramètres › Doublons.", href: "/settings/supervision/duplicates" },
  { words: /veilles?|alertes?/g, title: "Créer une veille", answer: "Cherchez dans « Tous les AO », puis cliquez sur « Enregistrer comme veille ». Vos veilles sont dans « Mes veilles ».", href: "/alerts" },
  { words: /(ajouter|creer|saisir|nouvel|nouveau).*(ao|appels? d offres?|marche)/g, title: "Ajouter un appel d'offres à la main", answer: "Pour une consultation absente des sources suivies, utilisez « Nouvel AO ».", href: "/tenders/new" },
  { words: /dce|dossier de consultation/g, title: "Déposer un DCE", answer: "Ouvrez l'appel d'offres, puis déposez l'archive ZIP ou les fichiers dans la partie « Documents (DCE) ».", href: "/tenders" },
  { words: /analys\w+/g, title: "Lancer une analyse", answer: "Ouvrez l'appel d'offres, déposez son DCE, puis lancez l'analyse depuis sa fiche.", href: "/tenders" },
  { words: /suivre|suivis?|etoile/g, title: "Suivre un appel d'offres", answer: "Cliquez sur l'étoile de l'appel d'offres : il apparaît dans « Mes suivis ».", href: "/follows" },
  { words: /chiffrages?|devis|chiffrer/g, title: "Faire un chiffrage", answer: "Ouvrez l'appel d'offres et créez son chiffrage. Ils sont tous rangés dans « Chiffrages ».", href: "/estimates" },
  { words: /marges?|coefficients?|tva|taux horaires?|main d oeuvre/g, title: "Régler les marges et les coûts horaires", answer: "Les coefficients, la TVA et les coûts horaires sont dans « Paramètres du chiffrage ».", href: "/estimate-settings" },
  { words: /bibliotheque de prix|dpgf/g, title: "Ajouter un DPGF à la bibliothèque de prix", answer: "Déposez-le dans « Bibliothèque de prix » : ses lignes servent ensuite de repères.", href: "/price-library" },
  { words: /tarifs?|fournisseurs?|rexel/g, title: "Ajouter un tarif fournisseur", answer: "Les fournisseurs et leurs fichiers de prix sont dans « Tarifs fournisseurs ».", href: "/suppliers" },
  { words: /memoires?/g, title: "Rédiger un mémoire technique", answer: "Créez-le dans « Mémoires ». Les anciens mémoires sont dans « Bibliothèque ».", href: "/memoirs" },
  { words: /guides?/g, title: "Modifier les guides de l'IA", answer: "Le guide matériel et le guide de rédaction se modifient dans Paramètres › Guides de l'IA.", href: "/settings/guides" },
  { words: /anciens? memoires?/g, title: "Ajouter un ancien mémoire", answer: "Importez-le dans Mémoire technique › Bibliothèque, puis mettez à jour le guide dans Paramètres › Guides de l'IA.", href: "/memoirs/library" },
  { words: /fiches? techniques?|materiels?/g, title: "Ajouter une fiche technique", answer: "Déposez-la dans « Fiches techniques » : elle peut ensuite être jointe à une réponse.", href: "/equipment-sheets" },
  { words: /administratifs?|dc1|dc2|acte d engagement|formulaires?/g, title: "Remplir les pièces administratives", answer: "Les formulaires à vérifier sont dans « Administratif ».", href: "/administrative" },
  { words: /(dossiers? de )?reponses?/g, title: "Préparer un dossier de réponse", answer: "Les pièces à fournir et leur avancement sont dans « Dossiers de réponse ».", href: "/responses" },
  { words: /entreprise|logo|siret|assurances?|qualifications?|qualifelec|certifications?|habilitations?|kbis|references?|personnel|salaries?/g, title: "Modifier les informations de l'entreprise", answer: "Identité, personnel, habilitations, certifications, références et documents sont dans « Entreprise ».", href: "/company" },
  { words: /archives?/g, title: "Retrouver une consultation passée", answer: "Les consultations terminées sont dans « Archives ».", href: "/archives" },
];

const HELP_ASKED =
  /\b(comment|aide|ouvre|ouvrir|ou (est|sont|se|je|on|trouver|voir|puis|peut)|changer|modifier|regler|reglage|parametres?|activer|desactiver|ajouter|creer|supprimer|importer|deposer|exporter)\b/;

const MONTHS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
const MONTH = `(${MONTHS.join("|")})`;
const NUMBERS: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, dix: 10, quinze: 15 };

/** Departments whose name is also a common word: only after « dans », « en » or « département ». */
const COMMON_WORDS = new Set(["ain", "aube", "cher", "creuse", "eure", "indre", "landes", "loire", "lot", "manche", "marne", "nord", "orne", "somme", "var", "vienne", "la reunion"]);

const REGION_ALIASES: Record<string, string> = {
  paca: "Provence-Alpes-Côte d'Azur",
  "region sud": "Provence-Alpes-Côte d'Azur",
  idf: "Île-de-France",
  "region parisienne": "Île-de-France",
  aura: "Auvergne-Rhône-Alpes",
  "rhone alpes": "Auvergne-Rhône-Alpes",
};

/** Words that say nothing of what is looked for. */
const EMPTY_WORDS = new Set(
  ("manque manquent repondre reste faut deja vendu vendue vendus vend vendre bientot rien decide a ai ait au aux avec avez avoir avons bonjour c ce cela ces cet cette ceux chez combien comme concernant cours d dans de des donne donner dont du elle elles en encore entre es est et etre eux fait faire faut il ils j jai je l la le les leur liste lister ma me merci mes moi mon montre montrer n ne nos notre nous on ont or ou par pas peut peux plus pour pouvez puis qu quand que quel quelle quelles quels qui quoi recherche rechercher s sa salut se sera ses si soit son sont stp sur sous svp t ta te tes toi ton tous tout toute toutes trouve trouver tu un une veux voir vois voudrais vous y actuellement actuels disponibles existe existent liees lies ouverts ouvertes travaux type types date dates limite limites echeance echeances delai fin se termine terminent finit finissent rendre cloture region departement departements montant montants budget estime estimes superieur superieurs inferieur inferieurs " +
    "ao aos appel appels offre offres consultation consultations marche marches avis projet projets prix tarif tarifs coute coutent cout couts vaut metre unite chiffrage chiffrages devis memoire memoires reponse reponses dossier dossiers attribue attribues attribuee attribuees gagne gagnes gagnee remporte remportes attributaire attributaires publie publies parus paru parution nouveau nouveaux nouvelle nouvelles expire expirent expires")
    .split(" "),
);

const words = (text: string) => normalizeText(text).replace(/['’\-–]/g, " ").replace(/\s+/g, " ").trim();
const day = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const iso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const count = (text: string) => NUMBERS[text] ?? Number(text);
const amount = (value: number) => `${value.toLocaleString("fr-FR")} €`;

/** The text still to understand: each rule removes what it recognised. */
class Reader {
  text: string;

  constructor(text: string) {
    this.text = ` ${words(text).replace(/[?!;:()«»"]/g, " ").replace(/[.,](?=\s|$)/g, " ").replace(/\s+/g, " ").trim()} `;
  }

  /** The groups of the first match, removed from the text; null without one. */
  take(pattern: string): string[] | null {
    const match = new RegExp(`(?<= )(?:${pattern})(?= )`).exec(this.text);
    if (!match) {
      return null;
    }
    this.text = `${this.text.slice(0, match.index)} ${this.text.slice(match.index + match[0].length)}`.replace(/\s+/g, " ");
    return match.map((group) => group ?? "");
  }

  has(pattern: string): boolean {
    return new RegExp(`(?<= )(?:${pattern})(?= )`).test(this.text);
  }
}

type Period = { from: Date; to: Date };

/** The day of a date without its year: the next one to come; null when it does not exist. */
function nextDate(today: Date, dayOfMonth: number, month: number, year: string): Date | null {
  const wanted = year ? Number(year.length === 2 ? `20${year}` : year) : today.getFullYear();
  let date = new Date(wanted, month, dayOfMonth);
  if (!year && date < day(today, 0)) {
    date = new Date(wanted + 1, month, dayOfMonth);
  }
  return date.getMonth() === month && date.getDate() === dayOfMonth ? date : null;
}

function readDay(reader: Reader, before: string, today: Date): Date | null {
  const written = reader.take(`${before}(?:le )?(\\d{1,2})(?:er)? ${MONTH}(?: (\\d{4}))?`);
  if (written) {
    return nextDate(today, Number(written[1]), MONTHS.indexOf(written[2]), written[3]);
  }
  const numeric = reader.take(`${before}(?:le )?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?`);
  return numeric ? nextDate(today, Number(numeric[1]), Number(numeric[2]) - 1, numeric[3]) : null;
}

const FAR = new Date(9999, 0, 1);

/** A period to come, for the deadlines. */
function readPeriod(reader: Reader, today: Date): Period | null {
  const start = day(today, 0);
  // Monday first.
  const weekday = (today.getDay() + 6) % 7;
  const monthEnd = (offset: number) => new Date(today.getFullYear(), today.getMonth() + offset + 1, 0);

  if (reader.take("apres demain")) return { from: day(today, 2), to: day(today, 2) };
  if (reader.take("(?:d ici |avant )demain(?: soir)?")) return { from: start, to: day(today, 1) };
  if (reader.take("demain")) return { from: day(today, 1), to: day(today, 1) };
  if (reader.take("aujourd hui|ce jour|ce soir")) return { from: start, to: start };
  if (reader.take("(?:la )?semaine prochaine")) return { from: day(today, 7 - weekday), to: day(today, 13 - weekday) };
  if (reader.take("(?:avant la |d ici la )?(?:fin de (?:la )?semaine|cette semaine)")) return { from: start, to: day(today, 6 - weekday) };
  if (reader.take("(?:le )?mois prochain")) return { from: day(monthEnd(0), 1), to: monthEnd(1) };
  if (reader.take("(?:avant la |d ici la )?(?:fin du mois|ce mois(?: ci)?)")) return { from: start, to: monthEnd(0) };
  if (reader.take("urgente?s?|bientot|prochainement")) return { from: start, to: day(today, 7) };

  const within = reader.take(
    `(?:dans (?:les |moins de |moins d )?|sous |d ici |moins de |moins d |les )?(\\d{1,3}|${Object.keys(NUMBERS).join("|")}) (?:prochaine?s )?(jours?|j|semaines?|mois)(?: prochaine?s| a venir)?`,
  );
  if (within) {
    const length = count(within[1]);
    const to = within[2] === "mois" ? new Date(today.getFullYear(), today.getMonth() + length, today.getDate()) : day(today, length * (within[2].startsWith("semaine") ? 7 : 1));
    return { from: start, to };
  }

  const between = reader.take(`(?:entre le|du) (\\d{1,2})(?:er)?(?: ${MONTH})? (?:et le|au) (\\d{1,2})(?:er)? ${MONTH}(?: (\\d{4}))?`);
  if (between) {
    const to = nextDate(today, Number(between[3]), MONTHS.indexOf(between[4]), between[5]);
    const from = to && new Date(to.getFullYear(), between[2] ? MONTHS.indexOf(between[2]) : to.getMonth(), Number(between[1]));
    return from && to ? { from: from > to ? new Date(from.getFullYear() - 1, from.getMonth(), from.getDate()) : from, to } : null;
  }

  const after = readDay(reader, "apres ", today);
  if (after) return { from: day(after, 1), to: FAR };
  const until = readDay(reader, "(?:avant|jusqu au|d ici|d ici au|au plus tard) ", today);
  if (until) return { from: start, to: until };
  const exact = readDay(reader, "", today);
  if (exact) return { from: exact, to: exact };

  const month = reader.take(`(avant |jusqu a |d ici |apres )?(?:(?:la )?(fin|mi|debut) |en |pour |courant |le mois de |mois de )?${MONTH}(?: (\\d{4}))?`);
  if (month) {
    const index = MONTHS.indexOf(month[3]);
    let year = month[4] ? Number(month[4]) : today.getFullYear();
    if (!month[4] && index < today.getMonth()) {
      year++;
    }
    const first = new Date(year, index, 1);
    const last = new Date(year, index + 1, 0);
    const middle = new Date(year, index, 15);
    if (month[1] === "apres ") return { from: month[2] === "mi" ? day(middle, 1) : day(last, 1), to: FAR };
    if (month[1]) {
      const end = month[2] === "fin" ? last : month[2] === "mi" ? middle : month[2] === "debut" || month[1] === "avant " ? day(first, -1) : last;
      return { from: start, to: end };
    }
    return { from: month[2] === "fin" ? day(middle, 1) : first, to: month[2] === "debut" || month[2] === "mi" ? middle : last };
  }
  return null;
}

/** Since when the notices were published, in days. */
function readPublished(reader: Reader, today: Date): number | null {
  if (reader.take("(?:publies?|parus?|recus?|sortis?)? ?(?:aujourd hui|ce jour)")) return 0;
  if (reader.take("(?:depuis )?hier")) return 1;
  if (reader.take("(?:depuis )?(?:lundi|cette semaine)")) return (today.getDay() + 6) % 7;
  if (reader.take("ce mois(?: ci)?")) return today.getDate() - 1;
  if (reader.take("(?:la )?semaine (?:derniere|passee)")) return 7;
  const since = reader.take(
    `(?:depuis |il y a |dans |ces |les |des )*(?:moins de )?(\\d{1,3}|${Object.keys(NUMBERS).join("|")}) (?:derniers? |dernieres? )?(jours?|j|semaines?|mois)(?: derniers?| dernieres?)?`,
  );
  return since ? count(since[1]) * (since[2] === "mois" ? 30 : since[2].startsWith("semaine") ? 7 : 1) : null;
}

const VALUE = "(\\d+(?: \\d{3})*(?:[.,]\\d+)?) ?(k€|ke|k|m€|millions?|mille|m)? ?(€|e|euros?)?(?: ht)?";

function readValue(number: string, scale: string, currency: string): number | null {
  const value = Number(number.replace(/ /g, "").replace(",", "."));
  const factor = /^(k|mille)/.test(scale) ? 1_000 : /^m/.test(scale) ? 1_000_000 : 1;
  // « plus de 3 » alone is not an amount.
  return factor > 1 || currency || value >= 1_000 ? value * factor : null;
}

function readAmounts(reader: Reader): { min: number | null; max: number | null } {
  const between = reader.take(`(?:entre|de) ${VALUE} (?:et|a) ${VALUE}`);
  if (between) {
    const max = readValue(between[4], between[5], between[6]);
    // « entre 50 et 200 k€ »: the unit said once counts for both.
    const min = readValue(between[1], between[2] || (between[3] ? "" : between[5]), between[3] || between[6]);
    return { min, max };
  }
  const least = reader.take(`(?:de )?(?:plus de|plus d|superieure?s? a|au dessus de|au moins|minimum|a partir de|>) ${VALUE}`);
  const most = reader.take(`(?:de )?(?:moins de|moins d|inferieure?s? a|en dessous de|au plus|maximum|jusqu a|<) ${VALUE}`);
  return {
    min: least && readValue(least[1], least[2], least[3]),
    max: most && readValue(most[1], most[2], most[3]),
  };
}

const CODE = "0[1-9]|[1-8]\\d|9[0-5]|2a|2b|97[1-46]";

/** The departments of a question: names, codes, postal codes and regions. */
function readPlaces(reader: Reader): { codes: string[]; label: string } | null {
  const codes: string[] = [];
  const labels: string[] = [];
  const add = (code: string) => {
    const name = DEPARTMENTS.find(([known]) => known === code)?.[1];
    if (name && !codes.includes(code)) {
      codes.push(code);
      labels.push(`${name} (${code})`);
    }
  };
  const before = "(?:(?:dans|en|sur) )?(?:(?:le |la |les |l )?(?:region |departement )(?:de |du |des |d )?)?(?:le |la |les |l )?";

  for (const [name, region] of [...Object.keys(REGIONS).map((key) => [words(key), key]), ...Object.entries(REGION_ALIASES)]) {
    if (reader.take(before + name)) {
      codes.push(...REGIONS[region].filter((code) => !codes.includes(code)));
      labels.push(region);
    }
  }
  // The longest names first: « Haute-Savoie » before « Savoie ».
  for (const [code, name] of [...DEPARTMENTS].sort((a, b) => b[1].length - a[1].length)) {
    const plain = words(name);
    const asked = COMMON_WORDS.has(plain)
      ? `(?:dans |en |departement (?:de |du |d )?)(?:le |la |les |l )?${plain}(?! \\d)`
      : before + plain;
    if (reader.take(asked)) {
      add(code);
    }
  }
  const postal = reader.take(`(?:a |au |code postal )?(\\d{2})\\d{3}`);
  if (postal) {
    add(postal[1] === "20" ? "2A" : postal[1]);
  }
  const list = reader.take(
    `(?:dans |en |sur |departements? |dept |dpt |du |le |les )+(?:${CODE})(?:(?: et| ou)?(?: dans)?(?: le| du)? (?:${CODE}))*`,
  );
  // A number alone, as in « AO pv 13 », unless it counts or numbers something.
  const alone = list ?? reader.take(`(?<!(?:lot|lots|n|no|numero|article|phase|tranche|batiment|annee) )(?:${CODE})(?! \\w+€)`);
  if (alone) {
    for (const [code] of alone[0].matchAll(new RegExp(`(?:${CODE})\\b`, "g"))) {
      add(code.toUpperCase());
    }
  }
  return codes.length > 0 ? { codes, label: labels.join(", ") } : null;
}

const ACTIVITIES: [string, string][] = [
  ["IRVE", "(?:irve|(?:bornes?|infrastructures?)(?: de recharges?)?(?: (?:pour |de )?(?:vehicules? )?electriques?)?|recharge)"],
  ["PHOTOVOLTAIC", "(?:pv|(?:panneaux? |centrales? |ombrieres? )?(?:photovoltaiques?|solaires?))"],
  ["ELECTRICITY", "(?:cfo(?: ?/ ?cfa| cfa)?|cfa|electricites?|electriques?|courants? (?:forts?|faibles?)(?: (?:et )?(?:courants? )?(?:forts?|faibles?))?)"],
];

const TABS: [string, string, string][] = [
  ["FOLLOWED", "(?:mes |que je )?suivis?|que je suis", "mes suivis"],
  ["TO_PROCESS", "(?:a|en) (?:traiter|analyser|etudier|preparation)", "à traiter"],
  ["DISMISSED", "ecartes?|no go|refuses?", "écartés"],
  ["ARCHIVED", "archives?|archivee?s?|passes?|closes?|termines", "archivés"],
  ["FILTERED_OUT", "hors criteres?", "hors critères"],
  ["UPCOMING", "a venir", "à venir"],
];

function readFilters(reader: Reader, today: Date): Question["filters"] {
  const filters: Question["filters"] = {};
  if (reader.take("(?:on|nous|je|j) (?:dois|doit|devons|a|ai|avons)(?: a)? (?:rendre|deposer|remettre|envoyer|repondre(?: a)?)")) {
    filters.tab = { params: { status: "RESPONDING" }, label: "réponses en préparation" };
  } else if (reader.take("(?:rien|pas encore|pas)(?: ete)? (?:decidee?s?|tranchee?s?)|sans decision|a trancher|a decider")) {
    filters.tab = { params: { tab: "NEW" }, label: "sans décision" };
  }
  const news = reader.take("quoi de neuf") !== null;
  for (const [tab, pattern, label] of filters.tab ? [] : TABS) {
    if (reader.take(pattern)) {
      filters.tab = { params: { tab }, label };
      break;
    }
  }
  const { min, max } = readAmounts(reader);
  if (news || reader.has("publiee?s?|parue?s?|parution|sortis?|recus?|depuis|derniere?s?|nouveaux?|nouvelles?|hier")) {
    const days = readPublished(reader, today) ?? (news ? 1 : null);
    if (days !== null) {
      filters.published = {
        params: { publishedWithinDays: String(days) },
        label: days === 0 ? "publiés aujourd'hui" : `publiés depuis le ${formatDate(iso(day(today, -days)))}`,
      };
    } else if (reader.has("nouveaux?|nouvelles?") && !filters.tab) {
      filters.tab = { params: { tab: "NEW" }, label: "nouveaux, sans décision" };
    }
  }
  const period = readPeriod(reader, today);
  if (period) {
    const { from, to } = period;
    const params: Record<string, string> = {};
    if (from > day(today, 0)) params.deadlineFrom = iso(from);
    if (to < FAR) params.deadlineTo = iso(to);
    const [first, last] = [formatDate(iso(from)), formatDate(iso(to))];
    filters.deadline = {
      params,
      label: !params.deadlineTo ? `date limite à partir du ${first}` : first === last ? `date limite le ${first}` : params.deadlineFrom ? `date limite du ${first} au ${last}` : `date limite jusqu'au ${last} inclus`,
    };
  }
  if (min !== null) {
    filters.minAmount = { params: { minAmount: String(min) }, label: `au moins ${amount(min)}, ou montant non indiqué` };
  }
  if (max !== null) {
    filters.maxAmount = { params: { maxAmount: String(max) }, label: `au plus ${amount(max)}, ou montant non indiqué` };
  }
  const market = reader.take("(?:ao|marches?|appels? d offres?|consultations?) (?:publics? )?(?:de |d )?(travaux|services?|fournitures?)");
  if (market) {
    const [type, label] = market[1] === "travaux" ? ["WORKS", "travaux"] : market[1].startsWith("service") ? ["SERVICES", "services"] : ["SUPPLIES", "fournitures"];
    filters.marketType = { params: { marketType: type }, label: `marchés de ${label}` };
  }
  const activities = ACTIVITIES.filter(([, pattern]) => reader.take(pattern)).map(([code]) => code);
  if (activities.length > 0) {
    filters.activity = {
      params: { activity: activities.join(",") },
      label: activities.map((code) => ACTIVITY_LABELS[code]).join(" ou "),
    };
  }
  const places = readPlaces(reader);
  if (places) {
    filters.where = { params: { department: places.codes.join(",") }, label: places.label };
  }
  return filters;
}

/** What remains: the words to find, without the plural that would hide the singular. */
function remaining(reader: Reader, plural: boolean): string[] {
  const left = reader.text
    .trim()
    .split(" ")
    .filter((word) => word.length > 1 && !EMPTY_WORDS.has(word));
  return [...new Set(left.map((word) => (plural && /^[a-z]{5,}[sx]$/.test(word) ? word.slice(0, -1) : word)))];
}

function findHelp(text: string): HelpEntry | null {
  const scored = HELP.map((entry) => ({
    entry,
    score: [...text.matchAll(entry.words)].reduce((sum, [found]) => sum + found.length, 0),
  })).filter(({ score }) => score > 0);
  return scored.sort((a, b) => b.score - a.score)[0]?.entry ?? null;
}

/** @param previous the question before, completed by one starting with « et » */
export function understand(text: string, today: Date = new Date(), previous: Question | null = null): Question {
  const reader = new Reader(text);
  const nothing = { filters: {}, help: null };
  const help = HELP_ASKED.test(reader.text) ? findHelp(reader.text) : null;
  if (help) {
    return { topic: "help", filters: {}, words: [], help };
  }

  const follows = previous !== null && reader.text.startsWith(" et ");
  const tenders = reader.has("aos?|appels? d offres?|consultations?|marches?|avis");
  if (reader.has("prix|tarifs?|coute|coutent|cout|couts|vaut|vendue?s?") || (follows && previous.topic === "prices" && !tenders)) {
    return { ...nothing, topic: "prices", words: remaining(reader, true) };
  }
  const papers = "(?:attestations?|habilitations?|certifications?|qualifications?|assurances?|documents?|papiers?|kbis)";
  if (reader.has("expiree?s?|expirent|perimee?s?|a renouveler|se perime") || (reader.has(papers) && reader.has("a jour|valables?|valides?"))) {
    return { ...nothing, topic: "expiries", words: [] };
  }
  if (reader.take("deja (?:eu affaire|travaille|repondu|bosse)|eu affaire|travaille (?:avec|pour)")) {
    // The buyer is « Commune de Miramas » or « Ville de Miramas »: its name alone finds both.
    reader.take("mairie|commune|ville");
    return { ...nothing, topic: "history", words: remaining(reader, false) };
  }
  if (reader.take("(?:sans|pas (?:encore )?(?:de|d)) (?:chiffrages?|devis)")) {
    return { ...nothing, topic: "unestimated", words: [] };
  }
  if (reader.has("chiffrages?|devis") && reader.take("(?:pas|non) (?:encore )?(?:finis?|termines?|complets?|valides?)|incomplets?|brouillons?|a (?:finir|terminer|completer)|en cours")) {
    return { ...nothing, topic: "unfinished", words: remaining(reader, true) };
  }
  if (!reader.has("chiffrages?|devis|memoires?") && reader.take("manque(?:nt)?|reste a faire|ou en (?:est|sont|suis)(?: on)?")) {
    return { ...nothing, topic: "progress", words: remaining(reader, true) };
  }
  const documents: [Topic, string][] = [
    ["estimates", "chiffrages?|devis"],
    ["memoirs", "memoires?"],
    ["responses", "dossiers? de reponses?|reponses?"],
  ];
  const document = documents.find(([, pattern]) => reader.has(pattern));
  if (document) {
    return { ...nothing, topic: document[0], words: remaining(reader, true) };
  }
  if (reader.has("attribuee?s?|attributaires?|gagnee?s?|remportee?s?")) {
    const winner = reader.take("(?:gagnee?s?|remportee?s?|attribuee?s?) (?:par|a) (.+)");
    if (winner) {
      return { topic: "awards", help: null, words: [], filters: { tab: { params: { winner: winner[1] }, label: `attributaire « ${winner[1]} »` } } };
    }
    const { where, activity } = readFilters(reader, today);
    return { topic: "awards", help: null, words: remaining(reader, true), filters: { ...(where && { where }), ...(activity && { activity }) } };
  }

  const filters = readFilters(reader, today);
  const left = remaining(reader, true);
  const found = Object.keys(filters).length > 0;
  if (follows && previous.topic === "tenders" && (found || left.length > 0)) {
    return { topic: "tenders", help: null, filters: { ...previous.filters, ...filters }, words: left.length > 0 ? left : previous.words };
  }
  const topic = tenders || found ? "tenders" : left.length > 0 ? "search" : "empty";
  return { topic, help: null, filters, words: left };
}

/** The parameters of the list of tenders or awards for a question. */
export function searchParams(question: Question): URLSearchParams {
  const params = new URLSearchParams();
  for (const filter of Object.values(question.filters)) {
    Object.entries(filter.params).forEach(([key, value]) => params.set(key, value));
  }
  if (question.words.length > 0) {
    params.set("q", question.words.join(" "));
  }
  return params;
}

/** What was understood, in words; empty when the whole list is asked. */
export function understood(question: Question): string[] {
  return [
    ...Object.values(question.filters).map((filter) => filter.label),
    ...(question.words.length > 0 ? [`contient ${question.words.map((word) => `« ${word} »`).join(" et ")}`] : []),
  ];
}
