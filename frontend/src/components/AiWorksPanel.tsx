"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { AiProgress } from "@/components/AiProgress";
import { Icon } from "@/components/Icon";
import { ProgressBar } from "@/components/ProgressBar";
import { anyRun, subscribeRuns } from "@/lib/aiRuns";
import { isOnItsPage, readSeen, rememberSeen, workLabel, workLink } from "@/lib/aiWorks";
import {
  chooseDesktopNotice,
  readDesktopNotice,
  showDesktopNotice,
  subscribeDesktopNotice,
} from "@/lib/desktopNotice";
import { refreshData } from "@/lib/useLoader";
import { getAiWorks, resumeAiWork } from "@/services/aiApi";
import { ApiError } from "@/services/http";
import type { AiWork } from "@/types/aiWork";

const POLL_MS = 3000;

const isOver = (work: AiWork) => work.state === "DONE" || work.state === "FAILED";

/**
 * What the AI does for the user, kept in view when they leave the page it was
 * asked from: how far it is, then that it is done, or why it stopped and the
 * button that takes it up again. Nothing shows for what the page shows itself.
 */
export function AiWorksPanel() {
  const pathname = usePathname();
  const router = useRouter();
  const desktop = useSyncExternalStore(subscribeDesktopNotice, readDesktopNotice, () => "unsupported" as const);
  const [works, setWorks] = useState<AiWork[]>([]);
  const [seen, setSeen] = useState<string[]>([]);
  // Bars put away while they run: their end is still told.
  const [folded, setFolded] = useState<string[]>([]);
  const [cut, setCut] = useState<string | null>(null);
  const [resuming, setResuming] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // A late answer never replaces a newer one.
  const asked = useRef(0);
  // What was going on at the last reading, by kind and page: a new try has another id.
  const ongoing = useRef(new Set<string>());

  const load = useCallback(async (told?: (work: AiWork) => boolean) => {
    const turn = ++asked.current;
    try {
      const next = await getAiWorks();
      if (turn !== asked.current && !told) {
        return;
      }
      for (const work of next) {
        // The user is in another window: the computer tells them.
        if (isOver(work) && ongoing.current.has(work.kind + work.page) && !document.hasFocus()) {
          showDesktopNotice(
            `${workLabel(work)} : ${work.state === "DONE" ? "terminé" : "arrêté"}`,
            work.title ?? "",
            work.id,
            () => {
              if (work.page.split("#")[0] !== window.location.pathname) {
                router.push(workLink(work));
              }
            },
          );
        }
      }
      ongoing.current = new Set(next.filter((work) => !isOver(work)).map((work) => work.kind + work.page));
      const over = next.filter((work) => isOver(work) && (told?.(work) || isOnItsPage(work, window.location)));
      setSeen(over.length > 0 ? rememberSeen(over.map((work) => work.id)) : readSeen());
      setWorks(next);
      setCut(null);
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      setCut(
        status === 401
          ? null
          : status === 0
            ? "Connexion coupée : le travail continue sur le serveur, son avancement revient avec la connexion."
            : "Le serveur ne répond pas pour le moment : l'avancement revient dès son retour.",
      );
    }
  }, [router]);

  // Nothing is asked while no work is known: an idle page never keeps the session open.
  useEffect(() => {
    const first = window.setTimeout(load, 0);
    const stop = subscribeRuns((run) =>
      load(run ? (work) => work.kind === run.kind && work.page === run.page : undefined),
    );
    return () => {
      window.clearTimeout(first);
      stop();
    };
  }, [pathname, load]);

  const working = works.some((work) => !isOver(work)) || resuming !== null;
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (working || anyRun()) {
        load();
      }
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [working, load]);

  const shown = works.filter((work) =>
    isOver(work)
      ? !seen.includes(work.id) && !isOnItsPage(work, window.location)
      : !folded.includes(work.id) && (cut !== null || !isOnItsPage(work, window.location)),
  );
  if (shown.length === 0) {
    return null;
  }

  const close = (work: AiWork) =>
    isOver(work) ? setSeen(rememberSeen([work.id])) : setFolded((ids) => [...ids, work.id]);

  const resume = async (work: AiWork) => {
    setResuming(work.id);
    setErrors({});
    try {
      await resumeAiWork(work);
      // Its page, open on another tab, reads it again.
      refreshData(work.page.split("/")[2]?.split("#")[0] ?? "");
    } catch (err) {
      setErrors({ [work.id]: err instanceof Error ? err.message : "Reprise impossible." });
    } finally {
      setResuming(null);
      load();
    }
  };

  return (
    <section className="ai-works" aria-label="Travaux de l'IA">
      {cut && working && <p className="hint">{cut}</p>}
      <ul>
        {shown.map((work) => {
          const label = workLabel(work);
          return (
            <li key={work.id}>
              <div className="ai-work-head">
                <Link href={work.page}>{work.title ?? label}</Link>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={isOver(work) ? "Fermer" : "Masquer jusqu'à la fin"}
                  title={isOver(work) ? "Fermer" : "Masquer jusqu'à la fin"}
                  onClick={() => close(work)}
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
              {work.state === "RUNNING" && (
                <AiProgress
                  kind={work.kind}
                  since={work.startedAt}
                  running
                  steps={work.total ? { done: work.done ?? 0, total: work.total } : undefined}
                  label={label}
                />
              )}
              {work.state === "WAITING" && (
                <ProgressBar value={0} label={`${label} : en attente`} detail={work.message ?? undefined} />
              )}
              {isOver(work) && (
                <p role="status" className={work.state === "FAILED" ? "error" : undefined}>
                  {label} : {work.state === "DONE" ? "terminé." : `arrêté. ${work.message ?? ""}`}
                </p>
              )}
              {errors[work.id] && (
                <p role="alert" className="error">
                  {errors[work.id]}
                </p>
              )}
              {(isOver(work) || work.resumePath) && (
                <div className="ai-work-actions">
                  {work.resumePath && (
                    <button type="button" className="primary ai-button" disabled={resuming !== null} onClick={() => resume(work)}>
                      <Icon name="sparkle" size={15} />
                      Reprendre
                    </button>
                  )}
                  {isOver(work) && (
                    <Link
                      className="button"
                      href={workLink(work)}
                      onClick={(event) => {
                        setSeen(rememberSeen([work.id]));
                        // Already on the page, which may not have got the answer: read again whole.
                        const [path, tab] = workLink(work).split("#");
                        if (path === window.location.pathname) {
                          event.preventDefault();
                          if (tab) {
                            window.history.replaceState(null, "", `#${tab}`);
                          }
                          window.location.reload();
                        }
                      }}
                    >
                      {work.state === "DONE" ? "Voir le résultat" : "Ouvrir la page"}
                    </Link>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {desktop === "never-asked" && (
        <button type="button" className="link-button" onClick={() => chooseDesktopNotice(true)}>
          Me prévenir aussi hors du logiciel
        </button>
      )}
    </section>
  );
}
