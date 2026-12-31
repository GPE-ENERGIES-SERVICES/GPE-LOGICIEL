"use client";

import Link from "next/link";
import { useState } from "react";

import { ActionError } from "@/components/ActionError";
import { SettingsCard } from "@/components/PageNav";
import { ConfirmDialog } from "@/components/settings/ConfirmDialog";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { formatCost } from "@/lib/aiServices";
import { formatDateTime } from "@/lib/format";
import { refreshData, useLoader } from "@/lib/useLoader";
import { saveAiSettings, testAiConnection } from "@/services/aiUsageApi";
import { getAnalysisConfiguration } from "@/services/analysisApi";
import type { AnalysisConfiguration, AnalysisState } from "@/types/analysis";

const STATES: Record<AnalysisState, { label: string; badge: string }> = {
  READY: { label: "En marche", badge: "badge verified" },
  PAUSED: { label: "En pause", badge: "badge" },
  BUDGET_REACHED: { label: "Plafond atteint", badge: "badge urgent" },
  DISABLED: { label: "Coupée sur le serveur", badge: "badge" },
  MISCONFIGURED: { label: "Mal configurée", badge: "badge urgent" },
  NOT_CONFIGURED: { label: "Clé manquante", badge: "badge urgent" },
  TRANSMISSION_NOT_ALLOWED: { label: "Envoi des documents interdit", badge: "badge urgent" },
};

function BudgetDialog({ configuration, onClose }: { configuration: AnalysisConfiguration; onClose: () => void }) {
  const saved = configuration.limits.monthlyBudget;
  const [value, setValue] = useState(saved === null ? "" : String(saved));
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const spent = configuration.monthToDate.estimatedCost ?? 0;
  return (
    <SettingsDialog title="Plafond de l'IA" onClose={onClose}>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setWorking(true);
          setError(null);
          try {
            await saveAiSettings(configuration.paused, Number(value));
            refreshData("configuration");
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Enregistrement impossible.");
            setWorking(false);
          }
        }}
      >
        <div className="settings-dialog-body">
          <label>
            Plafond par mois pour toute l&apos;entreprise ($)
            <input
              type="number"
              min={0}
              max={999999}
              step="0.01"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              required
            />
            <span className="hint">
              Déjà dépensé ce mois : {formatCost(spent)}. Le plafond de chaque personne se règle dans Utilisateurs et
              droits.
            </span>
          </label>
          {value !== "" && Number(value) <= spent && (
            <p className="hint">Avec ce plafond, l&apos;IA s&apos;arrête tout de suite, jusqu&apos;au 1er du mois.</p>
          )}
          {error && <ActionError message={error} />}
        </div>
        <footer className="settings-card-foot">
          <button type="button" className="secondary" onClick={onClose}>
            Annuler
          </button>
          <button
            type="submit"
            className="primary"
            disabled={working || value === "" || Number(value) === saved}
            aria-busy={working}
          >
            Enregistrer
          </button>
        </footer>
      </form>
    </SettingsDialog>
  );
}

/** Whether the AI runs, its ceiling and its key; the provider and the key itself are set on the server, never here. */
export function AiSettingsPanel() {
  const loaded = useLoader(() => getAnalysisConfiguration(), "configuration");
  const [open, setOpen] = useState<"pause" | "budget" | null>(null);
  const [test, setTest] = useState<{ ok: boolean; message: string } | "running" | null>(null);

  if (loaded.error) {
    return <p className="banner error">{loaded.error}</p>;
  }
  const configuration = loaded.data;
  if (!configuration) {
    return <p className="muted">Chargement…</p>;
  }
  const { limits, queue, monthToDate, paused } = configuration;
  const state = STATES[configuration.state];
  const waiting = queue.PENDING + queue.RETRY_WAITING;

  const runTest = async () => {
    setTest("running");
    setTest(
      await testAiConnection().catch((err: unknown) => ({
        ok: false,
        message: err instanceof Error ? err.message : "Le test n'a pas abouti.",
      })),
    );
  };

  return (
    <>
      <SettingsCard title="Fonctionnement">
        <ul className="setting-lines">
          <li>
            <div>
              <strong>
                État <span className={state.badge}>{state.label}</span>
              </strong>
              <span className="muted">{configuration.message}</span>
              {configuration.problems.map((problem) => (
                <span key={problem} className="error">
                  {problem}
                </span>
              ))}
            </div>
            <button type="button" className={paused ? "primary" : ""} onClick={() => setOpen("pause")}>
              {paused ? "Remettre en marche" : "Mettre en pause"}
            </button>
          </li>
          <li>
            <div>
              <strong>Plafond du mois</strong>
              <span className="muted">
                {formatCost(monthToDate.estimatedCost ?? 0)} dépensés
                {limits.monthlyBudget === null ? ", sans plafond" : ` sur ${formatCost(limits.monthlyBudget)}`}
              </span>
              {configuration.settingsUpdatedAt && (
                <span className="small muted">
                  Réglages changés le {formatDateTime(configuration.settingsUpdatedAt)} par{" "}
                  {configuration.settingsUpdatedBy}
                </span>
              )}
            </div>
            <button type="button" onClick={() => setOpen("budget")}>
              Modifier
            </button>
          </li>
          <li>
            <div>
              <strong>Connexion au fournisseur</strong>
              <span
                className={test === null || test === "running" ? "muted" : test.ok ? "settings-saved" : "error"}
                role="status"
              >
                {test === null
                  ? "Vérifie que la clé marche, sans rien dépenser ni envoyer"
                  : test === "running"
                    ? "Vérification…"
                    : test.message}
              </span>
            </div>
            <button type="button" onClick={runTest} disabled={test === "running"} aria-busy={test === "running"}>
              Tester la clé
            </button>
          </li>
        </ul>
      </SettingsCard>

      <SettingsCard
        title="Réglé sur le serveur"
        lead="Le fournisseur, sa clé et l'autorisation d'envoyer les documents se changent sur le serveur, jamais depuis un écran."
      >
        <dl className="settings-rows">
          <dt>Fournisseur</dt>
          <dd>
            {configuration.provider}
            {configuration.model && <span className="muted"> · {configuration.model}</span>}
          </dd>
          <dt>Envoi des documents</dt>
          <dd>{configuration.externalTransmissionAllowed ? "Autorisé" : "Interdit"}</dd>
          <dt>Taille d&apos;une analyse</dt>
          <dd>
            {limits.maxDocumentsPerTender} documents et {limits.maxCharacters.toLocaleString("fr-FR")} caractères au plus
          </dd>
          <dt>Analyses en attente</dt>
          <dd>
            {waiting}
            {queue.PROCESSING > 0 && `, ${queue.PROCESSING} en cours`}
          </dd>
        </dl>
        <p className="hint">
          Les coûts sont en dollars, hors taxes : c&apos;est ce que facture le fournisseur. Le détail est dans{" "}
          <Link href="/settings/supervision/ai">Consommation IA</Link>.
        </p>
      </SettingsCard>

      {open === "budget" && <BudgetDialog configuration={configuration} onClose={() => setOpen(null)} />}
      {open === "pause" &&
        (limits.monthlyBudget === null ? (
          // The two are saved together, and the server wants a ceiling.
          <BudgetDialog configuration={configuration} onClose={() => setOpen(null)} />
        ) : (
          <ConfirmDialog
            title={paused ? "Remettre l'IA en marche" : "Mettre l'IA en pause"}
            action={paused ? "Remettre en marche" : "Mettre en pause"}
            onConfirm={async () => {
              await saveAiSettings(!paused, limits.monthlyBudget as number);
              refreshData("configuration");
            }}
            onClose={() => setOpen(null)}
          >
            <p>
              {paused
                ? "Tout le monde pourra de nouveau lancer des analyses, et celles qui attendent partiront."
                : "Plus personne ne pourra lancer l'IA. Une analyse déjà commencée se termine ; celles qui attendent repartiront à la remise en marche."}
            </p>
          </ConfirmDialog>
        ))}
    </>
  );
}
