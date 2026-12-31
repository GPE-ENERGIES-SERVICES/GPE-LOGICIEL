import { whileWorking } from "@/lib/clickedButton";

/**
 * Calls the backend through the same-origin proxy. The session travels in a
 * cookie; requests that change data carry the CSRF token read from the
 * XSRF-TOKEN cookie.
 *
 * With NEXT_PUBLIC_DATA_SOURCE=mock, the calls are answered by the simulated
 * backend (src/mock) instead: same URLs, same responses. The services call
 * these functions and never know where the data comes from.
 */

/** True when the screens run on the demo data of src/mock. */
export const DEMO_DATA = process.env.NEXT_PUBLIC_DATA_SOURCE === "mock";

/**
 * What the screens offer and the backend does not provide yet. With the real
 * backend they are hidden rather than failing; the demo data provides them
 * all. See docs/contrat-api-interface.md.
 */
export type Feature =
  /** Saved searches: Mes veilles. */
  | "alerts"
  /** Awarded contracts and winners. */
  | "awards"
  /** Search in the text of the documents of a consultation. */
  | "documentSearch"
  /** Domain filter (CFO / CFA, PV, IRVE), classified by rules at the collect and confirmed by the AI. */
  | "activity"
  /** Distance from the headquarters: filter and sort. */
  | "distance"
  /** Relevance score: sort. */
  | "relevance"
  /** Award criteria and key information read in the notice. */
  | "noticeDetails";

const NOT_IN_BACKEND = new Set<Feature>([
  "documentSearch",
  "distance",
  "relevance",
  "noticeDetails",
]);

export function available(feature: Feature): boolean {
  return DEMO_DATA || !NOT_IN_BACKEND.has(feature);
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** No answer of the application itself: what was asked may still be going on. */
    readonly lost = false,
  ) {
    super(message);
  }
}

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function csrfToken(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

async function ensureCsrfToken(): Promise<string | null> {
  const token = csrfToken();
  if (token) {
    return token;
  }
  await send("/api/auth/csrf", { credentials: "same-origin" });
  return csrfToken();
}

/** The server cannot be reached: the browser only says « Failed to fetch ». */
function send(path: string, init: RequestInit): Promise<Response> {
  return fetch(path, init).catch(() => {
    throw new ApiError(0, "Le logiciel est injoignable : vérifiez votre connexion internet, puis réessayez.", true);
  });
}

/** An error of the proxy, not of the application: the server did not answer. */
function isLost(response: Response): boolean {
  return response.status >= 500 && !response.headers.get("Content-Type")?.includes("json");
}

/** Why it failed, in plain words: never a code. */
async function errorMessage(response: Response): Promise<string> {
  let answered = false;
  try {
    const problem = await response.json();
    answered = true;
    // Said by the framework in English when the server is older than the screens.
    if (problem?.detail?.startsWith?.("No static resource")) {
      return "Cette fonction n'est pas encore en service sur le serveur : il faut le mettre à jour.";
    }
    if (typeof problem?.detail === "string" && problem.detail) {
      return problem.detail;
    }
  } catch {
    // no JSON body
  }
  switch (response.status) {
    case 401:
      return "Votre session a expiré. Veuillez vous reconnecter.";
    case 403:
      return "Vous n'avez pas les droits pour cette action.";
    case 404:
      return "Cet élément n'existe plus : il a peut-être été supprimé.";
    case 413:
      return "Le fichier est trop volumineux pour être envoyé.";
    default:
      // Without an answer of the application, it is the proxy speaking: the server is off.
      return answered
        ? "Le logiciel a rencontré un problème interne. Réessayez, et prévenez un administrateur si ça continue."
        : "Le serveur du logiciel ne répond pas : il redémarre peut-être. Réessayez dans une minute.";
  }
}

/**
 * Sends files as multipart form data.
 */
export function upload<T>(path: string, form: FormData): Promise<T> {
  return whileWorking(() => sendFiles<T>(path, form));
}

async function sendFiles<T>(path: string, form: FormData): Promise<T> {
  if (DEMO_DATA) {
    throw new ApiError(501, "Le dépôt de fichiers n'est pas disponible avec les données de démonstration.");
  }
  const token = await ensureCsrfToken();
  const response = await send(path, {
    method: "POST",
    headers: token ? { "X-XSRF-TOKEN": token, Accept: "application/json" } : { Accept: "application/json" },
    credentials: "same-origin",
    body: form,
  });
  if (!response.ok) {
    throw new ApiError(response.status, await errorMessage(response), isLost(response));
  }
  return (await response.json()) as T;
}

let askingPage: string | null = null;

/**
 * Says to the server which page a call to the AI comes from, so that its
 * progress and its end can be told on the others. The request must be sent
 * by the action at once, not after a wait.
 */
export function fromPage<T>(page: string, action: () => Promise<T>): Promise<T> {
  askingPage = page;
  try {
    return action();
  } finally {
    askingPage = null;
  }
}

type Options = { method?: string; body?: unknown };

export function api<T>(path: string, options: Options = {}): Promise<T> {
  // Reading data is not the work of a button: only what changes something shows on it.
  return UNSAFE_METHODS.has(options.method ?? "GET") ? whileWorking(() => call<T>(path, options)) : call<T>(path, options);
}

async function call<T>(path: string, options: Options): Promise<T> {
  const method = options.method ?? "GET";
  if (DEMO_DATA) {
    // Loaded on demand: the demo data is never downloaded with the real backend.
    const { mockApi } = await import("@/mock/server");
    return mockApi<T>(method, path, options.body);
  }
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (askingPage) {
    headers["X-Page"] = askingPage;
  }
  if (UNSAFE_METHODS.has(method)) {
    const token = await ensureCsrfToken();
    if (token) {
      headers["X-XSRF-TOKEN"] = token;
    }
  }

  const response = await send(path, {
    method,
    headers,
    credentials: "same-origin",
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  if (!response.ok) {
    throw new ApiError(response.status, await errorMessage(response), isLost(response));
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
