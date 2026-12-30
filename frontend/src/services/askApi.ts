import { searchParams, type Question } from "@/lib/ask";
import { ESTIMATE_STATUS_LABELS, formatMoney } from "@/lib/estimate";
import { FOLLOW_UP_LABELS, formatAmount, formatDate, formatDateTime, formatDaysLeft, normalizeText } from "@/lib/format";
import type { FollowUpStatus, TenderSummary } from "@/types/tender";

import { getAwardedContracts } from "./awardApi";
import { getOverview } from "./companyApi";
import { getRecentEstimates, searchOffers } from "./estimateApi";
import { ApiError } from "./http";
import { getMemoirs } from "./memoirApi";
import { getPriceLibraryImports, searchPriceLibrary, type PriceLibraryItem } from "./priceLibraryApi";
import { getResponse, getResponses } from "./responseApi";
import { getTenders } from "./tenderApi";

export type AnswerRow = { key: string; title: string; detail: string; href: string };

/** One list answering a question: its count, its first lines and the page with all of them. */
export type AnswerPart = { text: string; rows: AnswerRow[]; more?: { label: string; href: string } };

const SHOWN = 5;

/** What is left to do, for how many answers at most: each one is read apart. */
const SHOWN_ANSWERS = 3;
const SHOWN_LEFT = 8;

/** The most the server lists at once. */
const ALL_ESTIMATES = 500;

/** The statuses given by a person, so everything but NEW. */
const DECIDED = (Object.keys(FOLLOW_UP_LABELS) as FollowUpStatus[]).filter((status) => status !== "NEW");

const plural = (count: number, one: string, many: string) =>
  count === 0 ? `Aucun ${one}` : `${count.toLocaleString("fr-FR")} ${count === 1 ? one : many}`;

const details = (...parts: (string | number | null | undefined | false)[]) => parts.filter(Boolean).join(" · ");

/** The lines holding every word, among those of a short list. */
function holding<T>(items: T[], words: string[], text: (item: T) => string): T[] {
  return items.filter((item) => {
    const found = normalizeText(text(item));
    return words.every((word) => found.includes(word));
  });
}

function tenderRow(tender: TenderSummary): AnswerRow {
  return {
    key: `tender-${tender.id}`,
    title: tender.title,
    detail: details(
      tender.buyer,
      tender.departments.join(", "),
      tender.deadline && `${formatDateTime(tender.deadline)} (${formatDaysLeft(tender.deadline).toLowerCase()})`,
      tender.estimatedAmount !== null && formatAmount(tender.estimatedAmount),
    ),
    href: `/tenders/${tender.id}`,
  };
}

/** Answers still marked in preparation though their deadline has passed: said, or « none » would be wrong. */
async function overdue(): Promise<AnswerPart[]> {
  const list = await getTenders(`tab=ARCHIVED&status=RESPONDING&size=${SHOWN}`);
  return list.totalElements === 0
    ? []
    : [
        {
          text: `${plural(list.totalElements, "dossier encore marqué", "dossiers encore marqués")} « En préparation » alors que la consultation est close :`,
          rows: list.content.map(tenderRow),
          more: list.totalElements > SHOWN ? { label: "Voir toute la liste", href: "/archives?status=RESPONDING" } : undefined,
        },
      ];
}

async function tenders(question: Question): Promise<AnswerPart[]> {
  const params = searchParams(question);
  const tab = params.get("tab") ?? "ALL";
  params.set("tab", tab);
  // What the team picked itself counts, whatever the criteria of the company say.
  if (params.has("status")) {
    params.set("outsideCriteria", "true");
  }
  const list = await getTenders(`${params}&size=${SHOWN}`);
  const sections: Record<string, string> = { FOLLOWED: "/follows", ARCHIVED: "/archives", UPCOMING: "/upcoming" };
  const page = (query: URLSearchParams) => {
    const own = new URLSearchParams(query);
    if (sections[tab]) own.delete("tab");
    return `${sections[tab] ?? "/tenders"}?${own}`;
  };
  const parts: AnswerPart[] = [
    {
      text: `${plural(list.totalElements, "appel d'offres", "appels d'offres")}.`,
      rows: list.content.map(tenderRow),
      more: list.totalElements > SHOWN ? { label: "Voir toute la liste", href: page(params) } : undefined,
    },
  ];
  if (params.get("status") === "RESPONDING" && tab === "ALL") {
    parts.push(...(await overdue()));
  }
  // Nothing found: said when the criteria of the company are what hides them.
  if (list.totalElements === 0 && tab === "ALL" && !params.has("status")) {
    params.set("outsideCriteria", "true");
    const outside = await getTenders(`${params}&size=${SHOWN}`);
    if (outside.totalElements > 0) {
      parts.push({
        text: `${plural(outside.totalElements, "autre existe", "autres existent")} en dehors des critères de l'entreprise :`,
        rows: outside.content.map(tenderRow),
        more: outside.totalElements > SHOWN ? { label: "Voir toute la liste", href: page(params) } : undefined,
      });
    }
  }
  return parts;
}

/** The lowest and highest prices already sold, by unit: a price per metre never compares to one per piece. */
function soldBetween(items: PriceLibraryItem[]): string {
  const units = new Map<string, PriceLibraryItem[]>();
  for (const item of items.filter(({ unitPrice }) => unitPrice > 0)) {
    const unit = (item.unit ?? "").trim().toLowerCase();
    units.set(unit, [...(units.get(unit) ?? []), item]);
  }
  return [...units]
    .sort(([, a], [, b]) => b.length - a.length)
    .slice(0, 3)
    .map(([unit, same]) => {
      const values = same.map(({ unitPrice }) => unitPrice);
      const years = same.flatMap(({ priceYear }) => priceYear ?? []);
      const [low, high] = [Math.min(...values), Math.max(...values)];
      const [first, last] = [Math.min(...years), Math.max(...years)];
      const when = years.length === 0 ? "" : first === last ? ` en ${first}` : ` entre ${first} et ${last}`;
      return `${low === high ? formatMoney(low) : `de ${formatMoney(low)} à ${formatMoney(high)}`}${unit ? ` / ${unit}` : ""}${when} (${plural(same.length, "ligne", "lignes")})`;
    })
    .join(" ; ");
}

async function prices(words: string[]): Promise<AnswerPart[]> {
  if (words.length === 0) {
    return [{ text: "Le prix de quoi ? Écrivez l'article, par exemple « prix prise RJ45 ».", rows: [] }];
  }
  const query = words.join(" ");
  // Someone who does not see the purchase prices is refused the offers: the sold prices still answer.
  const refused = (error: unknown) => {
    if (error instanceof ApiError && error.status === 403) {
      return null;
    }
    throw error;
  };
  const [offers, items] = await Promise.all([searchOffers(query).catch(refused), searchPriceLibrary(query, "")]);
  return [
    {
      text:
        offers === null
          ? "Les prix d'achat ne sont pas ouverts à votre compte."
          : offers.length > 0
            ? "Prix d'achat chez les fournisseurs :"
            : "Aucun tarif fournisseur ne correspond.",
      rows: (offers ?? []).slice(0, SHOWN).map((offer) => ({
        key: `offer-${offer.id}`,
        title: offer.designation,
        detail: details(
          `${formatMoney(offer.netPrice)} net HT${offer.packQuantity > 1 ? ` les ${offer.packQuantity}` : ""}${offer.purchaseUnit ? ` / ${offer.purchaseUnit}` : ""}`,
          offer.supplierName,
          `réf. ${offer.supplierRef}`,
          `tarif du ${formatDate(offer.validFrom ?? offer.importedAt)}`,
        ),
        href: "/suppliers",
      })),
    },
    {
      text: items.length > 0 ? `Déjà vendu ${soldBetween(items)}. Prix de nos anciens DPGF, à prendre comme repères :` : "Aucune ligne d'ancien DPGF ne correspond.",
      rows: items.slice(0, SHOWN).map((item) => ({
        key: `item-${item.id}`,
        title: item.designation,
        detail: details(`${formatMoney(item.unitPrice)} HT${item.unit ? ` / ${item.unit}` : ""}`, item.label, item.priceYear && String(item.priceYear)),
        href: "/price-library",
      })),
      more: items.length > SHOWN ? { label: "Ouvrir la bibliothèque de prix", href: "/price-library" } : undefined,
    },
  ];
}

async function schedules(words: string[]): Promise<AnswerPart> {
  const found = holding(await getPriceLibraryImports(), words, (schedule) => `${schedule.label} ${schedule.fileName}`);
  return {
    text: `${plural(found.length, "ancien DPGF", "anciens DPGF")} dans la bibliothèque de prix.`,
    rows: found.slice(0, SHOWN).map((schedule) => ({
      key: `schedule-${schedule.id}`,
      title: schedule.label,
      detail: details(schedule.fileName, `${schedule.itemCount} lignes de prix`),
      href: "/price-library",
    })),
  };
}

async function estimates(words: string[]): Promise<AnswerPart> {
  const found = holding(await getRecentEstimates(), words, ({ tenderTitle, estimate }) =>
    [tenderTitle, estimate.label, ESTIMATE_STATUS_LABELS[estimate.status]].join(" "),
  );
  return {
    text: `${plural(found.length, "chiffrage", "chiffrages")}.`,
    rows: found.slice(0, SHOWN).map(({ tenderTitle, estimate }) => ({
      key: `estimate-${estimate.id}`,
      title: tenderTitle ?? estimate.label ?? "Chiffrage",
      detail: details(
        estimate.lotNumber && `lot ${estimate.lotNumber}`,
        ESTIMATE_STATUS_LABELS[estimate.status],
        `${formatMoney(estimate.totalHt)} HT`,
        estimate.incompleteItems > 0 && `${estimate.incompleteItems} lignes incomplètes`,
      ),
      href: `/estimates/${estimate.id}`,
    })),
    more: found.length > SHOWN ? { label: "Voir les chiffrages", href: "/estimates" } : undefined,
  };
}

/** The current version of each estimate still to finish. */
async function unfinished(words: string[]): Promise<AnswerPart> {
  const found = holding(
    (await getRecentEstimates(ALL_ESTIMATES)).filter(({ estimate }) => estimate.status === "DRAFT"),
    words,
    ({ tenderTitle, estimate }) => `${tenderTitle ?? ""} ${estimate.label ?? ""}`,
  );
  return {
    text: `${plural(found.length, "chiffrage en brouillon", "chiffrages en brouillon")}.`,
    rows: found.slice(0, SHOWN).map(({ tenderTitle, estimate }) => ({
      key: `estimate-${estimate.id}`,
      title: tenderTitle ?? estimate.label ?? "Chiffrage",
      detail: details(
        estimate.incompleteItems > 0
          ? plural(estimate.incompleteItems, "ligne à compléter", "lignes à compléter")
          : estimate.totalHt ? "toutes les lignes sont complètes, reste à valider" : "encore vide",
        `${formatMoney(estimate.totalHt)} HT`,
      ),
      href: `/estimates/${estimate.id}`,
    })),
    more: found.length > SHOWN ? { label: "Voir les chiffrages", href: "/estimates" } : undefined,
  };
}

async function unestimated(): Promise<AnswerPart> {
  const [list, estimated] = await Promise.all([
    getTenders("tab=ALL&status=RESPONDING&outsideCriteria=true&size=100"),
    getRecentEstimates(ALL_ESTIMATES),
  ]);
  const done = new Set(estimated.map(({ tenderId }) => tenderId));
  const found = list.content.filter((tender) => !done.has(tender.id));
  return {
    text:
      list.totalElements === 0
        ? "Aucun appel d'offres n'est en préparation."
        : `${plural(found.length, "appel d'offres en préparation n'a", "appels d'offres en préparation n'ont")} pas de chiffrage, sur ${list.totalElements}.`,
    rows: found.slice(0, SHOWN).map(tenderRow),
    more: found.length > SHOWN ? { label: "Voir les AO en préparation", href: "/tenders?tab=ALL&status=RESPONDING&outsideCriteria=true" } : undefined,
  };
}

/** What the page of the answer shows as not ready, for the answers being prepared or the one named. */
async function progress(words: string[]): Promise<AnswerPart[]> {
  const titles = new Map<number, string>();
  const params = new URLSearchParams(
    words.length > 0
      ? { status: DECIDED.join(","), q: words.join(" "), outsideCriteria: "true" }
      : { status: "RESPONDING", outsideCriteria: "true" },
  );
  const [tendersFound, listed] = await Promise.all([
    getTenders(`${params}&tab=ALL&size=${SHOWN}`),
    words.length > 0 ? getResponses() : Promise.resolve([]),
  ]);
  tendersFound.content.forEach((tender) => titles.set(tender.id, tender.title));
  const dismissed = new Set(
    tendersFound.content.filter(({ followUpStatus }) => followUpStatus === "DISMISSED").map(({ id }) => id),
  );
  holding(listed, words, (response) => `${response.title} ${response.buyer ?? ""}`).forEach((response) =>
    titles.set(response.tenderId, response.title),
  );
  if (titles.size === 0) {
    return [
      {
        text: words.length > 0 ? "Aucune réponse commencée ne contient ces mots." : "Aucune réponse n'est en préparation.",
        rows: [],
      },
      ...(words.length > 0 ? [] : await overdue()),
    ];
  }
  const parts = await Promise.all(
    [...titles].slice(0, SHOWN_ANSWERS).map(async ([id, title]): Promise<AnswerPart> => {
      const { steps, pieces } = await getResponse(id);
      const needed = pieces.filter((piece) => piece.state !== "NOT_NEEDED");
      const href = `/tenders/${id}`;
      const left = [
        ...steps.filter((step) => !step.ready).map((step) => ({ key: `${id}-${step.title}`, title: step.title, detail: step.detail, href })),
        ...needed.filter((piece) => piece.state !== "READY").map((piece) => ({ key: `${id}-${piece.id}`, title: piece.label, detail: piece.detail, href })),
      ];
      const known = needed.length === 0 ? " La liste des pièces à fournir n'est pas encore faite." : "";
      return {
        text: left.length === 0 ? `« ${title} »${dismissed.has(id) ? " (écarté)" : ""} : ${known ? "les étapes sont prêtes." : "tout est prêt."}${known}` : `« ${title} »${dismissed.has(id) ? " (écarté)" : ""} : il reste ${plural(left.length, "point", "points")}.${known}`,
        rows: left.slice(0, SHOWN_LEFT),
        more: { label: "Ouvrir le dossier", href },
      };
    }),
  );
  if (titles.size > SHOWN_ANSWERS) {
    parts.push({ text: "D'autres réponses correspondent : précisez le nom de l'affaire.", rows: [], more: { label: "Voir les dossiers", href: "/responses" } });
  }
  return parts;
}

/** What the team already did with a name, read in the buyer and in the title: a buyer often goes through an agency. */
async function history(words: string[]): Promise<AnswerPart[]> {
  if (words.length === 0) {
    return [{ text: "Avec qui ? Écrivez le nom de l'acheteur, par exemple « déjà travaillé avec Miramas ».", rows: [] }];
  }
  // The server wants the name of the buyer in one piece: its longest word there, the others checked here.
  const longest = words.reduce((a, b) => (b.length > a.length ? b : a));
  const buyer = new URLSearchParams({ q: words.join(" "), buyer: longest, outsideCriteria: "true" });
  const decided = new URLSearchParams({ q: words.join(" "), status: DECIDED.join(","), outsideCriteria: "true" });
  // shortcut: the first 100 of each list are read, filter on the server if a buyer has more.
  const [open, past, openDecided, pastDecided, estimated, written] = await Promise.all([
    getTenders(`${buyer}&tab=ALL&size=100`),
    getTenders(`${buyer}&tab=ARCHIVED&size=100`),
    getTenders(`${decided}&tab=ALL&size=100`),
    getTenders(`${decided}&tab=ARCHIVED&size=100`),
    getRecentEstimates(ALL_ESTIMATES),
    getMemoirs(),
  ]);
  const priced = new Set(estimated.map(({ tenderId }) => tenderId));
  const described = new Set(written.map(({ tenderId }) => tenderId));
  const work = (id: number) =>
    details(priced.has(id) && "chiffrage fait ou commencé", described.has(id) && "mémoire fait ou commencé");
  const ofBuyer = [open, past].map((list) => holding(list.content, words, (tender) => tender.buyer ?? ""));
  const known = new Map<number, AnswerRow>();
  for (const { tenderId, tenderTitle } of holding([...estimated, ...written], words, (item) => item.tenderTitle ?? "")) {
    if (tenderId === null) {
      continue;
    }
    known.set(tenderId, { key: `tender-${tenderId}`, title: tenderTitle ?? "", detail: work(tenderId), href: `/tenders/${tenderId}` });
  }
  for (const tender of [
    ...ofBuyer.flat().filter(({ id }) => priced.has(id) || described.has(id)),
    ...holding([...openDecided.content, ...pastDecided.content], words, ({ title, buyer: name }) => `${title} ${name ?? ""}`),
  ]) {
    known.set(tender.id, {
      ...tenderRow(tender),
      detail: details(tender.buyer, FOLLOW_UP_LABELS[tender.followUpStatus], work(tender.id)),
    });
  }
  const name = `« ${words.join(" ")} »`;
  const [current, passed] = ofBuyer.map((list) => list.length);
  return [
    {
      text:
        known.size > 0
          ? `Oui : ${plural(known.size, "appel d'offres déjà vu", "appels d'offres déjà vus")} par l'équipe.`
          : `Non : aucun appel d'offres avec ${name} n'a de décision, de chiffrage ni de mémoire dans le logiciel.`,
      rows: [...known.values()].slice(0, SHOWN),
    },
    {
      text:
        current + passed > 0
          ? `Cet acheteur a publié ${current} appels d'offres en cours et ${passed} passés.`
          : `Aucun acheteur ne porte le nom ${name} dans les appels d'offres.`,
      rows: [],
      more:
        current > 0
          ? { label: "Voir ceux en cours", href: `/tenders?tab=ALL&${buyer}` }
          : passed > 0
            ? { label: "Voir les archives", href: `/archives?${buyer}` }
            : undefined,
    },
  ];
}

async function memoirs(words: string[]): Promise<AnswerPart> {
  const found = holding(await getMemoirs(), words, (memoir) => `${memoir.title} ${memoir.tenderTitle ?? ""}`);
  return {
    text: `${plural(found.length, "mémoire", "mémoires")}.`,
    rows: found.slice(0, SHOWN).map((memoir) => ({
      key: `memoir-${memoir.id}`,
      title: memoir.title,
      detail: details(`${memoir.written} parties écrites sur ${memoir.sections}`, `modifié le ${formatDate(memoir.updatedAt)}`),
      href: `/memoirs/${memoir.id}`,
    })),
    more: found.length > SHOWN ? { label: "Voir les mémoires", href: "/memoirs" } : undefined,
  };
}

async function responses(words: string[]): Promise<AnswerPart> {
  const found = holding(await getResponses(), words, (response) => `${response.title} ${response.buyer ?? ""}`);
  return {
    text: `${plural(found.length, "dossier de réponse", "dossiers de réponse")}.`,
    rows: found.slice(0, SHOWN).map((response) => ({
      key: `response-${response.tenderId}`,
      title: response.title,
      detail: details(
        `${response.ready} pièces prêtes sur ${response.total}`,
        response.deadline && `à rendre le ${formatDateTime(response.deadline)}`,
      ),
      href: `/tenders/${response.tenderId}`,
    })),
    more: found.length > SHOWN ? { label: "Voir les dossiers", href: "/responses" } : undefined,
  };
}

async function awards(question: Question): Promise<AnswerPart> {
  const params = searchParams(question);
  const list = await getAwardedContracts(`${params}&size=${SHOWN}`);
  return {
    text: `${plural(list.totalElements, "marché attribué", "marchés attribués")}.`,
    rows: list.content.map((award) => ({
      key: `award-${award.id}-${award.source ?? ""}`,
      title: award.title,
      detail: details(`gagné par ${award.winner}`, award.amount !== null && formatAmount(award.amount), award.buyer, formatDate(award.awardedAt)),
      href: award.tenderId ? `/tenders/${award.tenderId}` : `/awards?${params}`,
    })),
    more: list.totalElements > SHOWN ? { label: "Voir toute la liste", href: `/awards?${params}` } : undefined,
  };
}

async function expiries(): Promise<AnswerPart[]> {
  const { expiries: found, warningDays } = await getOverview();
  const part = (text: string, validity: string): AnswerPart => {
    const same = found.filter((expiry) => expiry.validity === validity);
    return {
      text: `${text} : ${same.length}`,
      rows: same.slice(0, SHOWN).map((expiry) => ({
        key: `${expiry.kind}-${expiry.id}`,
        title: expiry.title,
        detail: details(expiry.detail, `jusqu'au ${formatDate(expiry.endsOn)}`),
        href: "/company",
      })),
      more: same.length > SHOWN ? { label: "Voir tout", href: "/company" } : undefined,
    };
  };
  const parts = [part("Expirés", "EXPIRED"), part(`Expirent dans les ${warningDays} jours`, "EXPIRING")].filter(({ rows }) => rows.length > 0);
  // Without a date entered, nothing can be said: not the same as being up to date.
  return parts.length > 0
    ? parts
    : [{ text: `Rien d'expiré, et rien n'expire dans les ${warningDays} jours, parmi ce qui a une date de fin dans Entreprise.`, rows: [], more: { label: "Vérifier dans Entreprise", href: "/company" } }];
}

/** Looks for what was understood in the real lists: the same results as their pages. */
export async function answer(question: Question): Promise<AnswerPart[]> {
  switch (question.topic) {
    case "tenders":
      return tenders(question);
    case "prices":
      return prices(question.words);
    case "estimates":
      return [await estimates(question.words)];
    case "memoirs":
      return [await memoirs(question.words)];
    case "responses":
      return [await responses(question.words)];
    case "awards":
      return [await awards(question)];
    case "expiries":
      return expiries();
    case "progress":
      return progress(question.words);
    case "unfinished":
      return [await unfinished(question.words)];
    case "unestimated":
      return [await unestimated(), ...(await overdue())];
    case "history":
      return history(question.words);
    case "help":
      return question.help
        ? [{ text: question.help.answer, rows: [], more: { label: "Ouvrir la page", href: question.help.href } }]
        : [];
    case "search": {
      const parts = (
        await Promise.all([
          tenders(question),
          estimates(question.words),
          memoirs(question.words),
          schedules(question.words),
          prices(question.words),
        ])
      ).flat();
      const found = parts.filter((part) => part.rows.length > 0);
      return found.length > 0 ? found : [{ text: "Je n'ai rien trouvé avec ces mots, ni dans les appels d'offres, ni dans les chiffrages, les mémoires ou les prix.", rows: [] }];
    }
    case "empty":
      return [{ text: "Je n'ai pas compris ce que vous cherchez. Essayez avec un lieu, un domaine, une date ou un article.", rows: [] }];
  }
}
